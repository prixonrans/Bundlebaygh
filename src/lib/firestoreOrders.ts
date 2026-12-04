import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { OrderRecord } from '../types';

export function normalizeGhanaPhone(raw?: string | null): string {
  if (!raw) return '';
  let clean = String(raw).replace(/[\s\-()]/g, '');
  if (clean.startsWith('+233')) {
    clean = '0' + clean.slice(4);
  } else if (clean.startsWith('233')) {
    clean = '0' + clean.slice(3);
  }
  return clean;
}

export function isValidGhanaPhone(phone: string): boolean {
  return /^0[235][0-9]{8}$/.test(phone);
}

export function isValidBundleBayOrderId(id: string): boolean {
  return /^BB-([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{3}|[0-9]{4}-[0-9]{4})$/i.test(id.trim());
}

const VALID_LIFECYCLE = new Set([
  'awaiting_payment',
  'payment_processing',
  'payment_verified',
  'fulfillment_pending',
  'processing',
  'completed',
  'failed',
  'refunded',
  'manual_review'
]);

const VALID_PAYMENT = new Set(['unpaid', 'verified', 'failed', 'refunded']);
const VALID_FULFILLMENT = new Set(['pending', 'processing', 'delivered', 'failed', 'manual_review']);

export interface TrackingOrderDocument {
  id: string;
  network: 'MTN' | 'Telecel' | 'AT';
  bundleId: string;
  bundleName: string;
  bundleSize: string;
  recipientPhone: string;
  normalizedNumber: string;
  priceGhs: number;
  originalPriceGhs?: number;
  promoCode?: string;
  discountGhs?: number;
  paymentReference: string;
  paymentChannel?: string;
  paymentStatus: 'unpaid' | 'verified' | 'failed' | 'refunded';
  fulfillmentStatus: 'pending' | 'processing' | 'delivered' | 'failed' | 'manual_review';
  lifecycleStatus: OrderRecord['lifecycleStatus'];
  providerEta?: string;
  providerOrderReference?: string;
  providerFulfillmentStatus?: string;
  cancellationReason?: string;
  bulkBatchId?: string;
  isGuest: boolean;
  createdAt: string;
  updatedAt: string;
}

function clip(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function toTrackingPayload(order: OrderRecord): TrackingOrderDocument | null {
  const cleanId = clip(order.id, 32).toUpperCase();
  if (!isValidBundleBayOrderId(cleanId)) return null;

  const normalized = normalizeGhanaPhone(order.normalizedNumber || order.recipientPhone);
  if (!isValidGhanaPhone(normalized)) return null;

  const network = order.network === 'MTN' || order.network === 'Telecel' || order.network === 'AT'
    ? order.network
    : null;
  if (!network) return null;

  const nowIso = new Date().toISOString();
  const payload: TrackingOrderDocument = {
    id: cleanId,
    network,
    bundleId: clip(order.bundleId || 'bundle', 64) || 'bundle',
    bundleName: clip(order.bundleName || 'Data Bundle', 100) || 'Data Bundle',
    bundleSize: clip(order.bundleSize || 'Data', 32) || 'Data',
    recipientPhone: clip(order.recipientPhone || normalized, 20) || normalized,
    normalizedNumber: normalized,
    priceGhs: Math.max(0, Math.min(100000, Number(order.priceGhs) || 0)),
    paymentReference: clip(order.paymentReference || cleanId, 128) || cleanId,
    paymentStatus: VALID_PAYMENT.has(order.paymentStatus)
      ? (order.paymentStatus as TrackingOrderDocument['paymentStatus'])
      : 'unpaid',
    fulfillmentStatus: VALID_FULFILLMENT.has(order.fulfillmentStatus) ? order.fulfillmentStatus : 'pending',
    lifecycleStatus: VALID_LIFECYCLE.has(order.lifecycleStatus) ? order.lifecycleStatus : 'awaiting_payment',
    isGuest: !order.userId,
    createdAt: clip(order.createdAt || nowIso, 64),
    updatedAt: clip(order.updatedAt || order.createdAt || nowIso, 64)
  };

  if (typeof order.originalPriceGhs === 'number' && Number.isFinite(order.originalPriceGhs) && order.originalPriceGhs >= 0) {
    payload.originalPriceGhs = Math.min(100000, order.originalPriceGhs);
  }
  if (order.promoCode) {
    payload.promoCode = clip(order.promoCode, 32);
  }
  if (typeof order.discountGhs === 'number' && Number.isFinite(order.discountGhs) && order.discountGhs >= 0) {
    payload.discountGhs = Math.min(100000, order.discountGhs);
  }
  if (order.paymentChannel) {
    payload.paymentChannel = clip(order.paymentChannel, 64);
  }
  if (order.providerEta) {
    payload.providerEta = clip(order.providerEta, 64);
  }
  if (order.providerOrderReference) {
    payload.providerOrderReference = clip(order.providerOrderReference, 128);
  }
  if (order.providerFulfillmentStatus) {
    payload.providerFulfillmentStatus = clip(order.providerFulfillmentStatus, 64);
  }
  if (order.cancellationReason) {
    payload.cancellationReason = clip(order.cancellationReason, 300);
  }
  if (order.bulkBatchId) {
    payload.bulkBatchId = clip(order.bulkBatchId, 64);
  }

  return payload;
}

const syncedSignatures = new Map<string, string>();

/**
 * Persists an order (guest OR signed-in) into Firebase Firestore:
 * - /order_tracking/{orderId} (cross-device lookup by Order ID)
 * - /tracking_by_phone/{normalizedNumber}/orders/{orderId} (cross-device lookup by phone)
 * - /orders/{orderId} (when authenticated with matching userId)
 */
export async function saveOrderToFirestore(order: OrderRecord): Promise<void> {
  const trackingDoc = toTrackingPayload(order);
  if (!trackingDoc) return;

  const signature = `${trackingDoc.paymentStatus}|${trackingDoc.fulfillmentStatus}|${trackingDoc.lifecycleStatus}|${trackingDoc.updatedAt}|${trackingDoc.providerOrderReference || ''}|${auth.currentUser?.uid || ''}`;
  if (syncedSignatures.get(trackingDoc.id) === signature) {
    return;
  }

  // 1. Save PII-free cross-device tracking record by Order ID
  try {
    await setDoc(doc(db, 'order_tracking', trackingDoc.id), trackingDoc, { merge: true });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, `order_tracking/${trackingDoc.id}`);
    } catch {
      // Non-blocking after structured diagnostic log
    }
  }

  // 2. Save PII-free phone index for cross-device tracking by 10-digit Ghanaian number
  const phonePath = `tracking_by_phone/${trackingDoc.normalizedNumber}/orders/${trackingDoc.id}`;
  try {
    await setDoc(
      doc(db, 'tracking_by_phone', trackingDoc.normalizedNumber, 'orders', trackingDoc.id),
      trackingDoc,
      { merge: true }
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, phonePath);
    } catch {
      // Non-blocking after structured diagnostic log
    }
  }

  // 3. If user is signed in with Firebase Auth, save full owner record under /orders/{orderId}
  const activeUid = auth.currentUser?.uid;
  if (activeUid && (!order.userId || order.userId === activeUid)) {
    const privatePayload: Record<string, unknown> = {
      ...trackingDoc,
      userId: activeUid
    };
    delete privatePayload.isGuest;
    if (order.userEmail || auth.currentUser?.email) {
      privatePayload.userEmail = clip(order.userEmail || auth.currentUser?.email, 150);
    }
    if (order.idempotencyKey) {
      privatePayload.idempotencyKey = clip(order.idempotencyKey, 128);
    }

    try {
      await setDoc(doc(db, 'orders', trackingDoc.id), privatePayload, { merge: true });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `orders/${trackingDoc.id}`);
      } catch {
        // Non-blocking after structured diagnostic log
      }
    }
  }

  syncedSignatures.set(trackingDoc.id, signature);
}

export async function syncOrdersToFirestore(orderList: OrderRecord[]): Promise<void> {
  if (!Array.isArray(orderList) || orderList.length === 0) return;
  for (const ord of orderList) {
    await saveOrderToFirestore(ord);
  }
}

/**
 * Queries Firestore directly from ANY device by Order Reference (BB-XXXX-XXXX-XXX or legacy BB-XXXX-XXXX)
 * or 10-digit Ghanaian recipient phone number. Works cleanly for both guests and signed-in users.
 */
export async function lookupOrdersInFirestore(rawQuery: string): Promise<OrderRecord[]> {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const results: OrderRecord[] = [];
  const seen = new Set<string>();

  const upperId = trimmed.toUpperCase();
  if (isValidBundleBayOrderId(upperId)) {
    const docPath = `order_tracking/${upperId}`;
    try {
      const snap = await getDoc(doc(db, 'order_tracking', upperId));
      if (snap.exists()) {
        const data = snap.data() as OrderRecord;
        results.push(data);
        seen.add(data.id.toUpperCase());
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, docPath);
      } catch {
        // Continue
      }
    }
  }

  const normalizedPhone = normalizeGhanaPhone(trimmed);
  if (isValidGhanaPhone(normalizedPhone)) {
    const listPath = `tracking_by_phone/${normalizedPhone}/orders`;
    try {
      const snap = await getDocs(collection(db, 'tracking_by_phone', normalizedPhone, 'orders'));
      snap.forEach((docSnap) => {
        const data = docSnap.data() as OrderRecord;
        const key = (data.id || docSnap.id).toUpperCase();
        if (!seen.has(key)) {
          seen.add(key);
          results.push(data);
        }
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, listPath);
      } catch {
        // Continue
      }
    }
  }

  results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return results;
}

/**
 * Loads all private /orders belonging to the currently signed-in user across devices.
 */
export async function loadSignedInUserOrdersFromFirestore(uid: string): Promise<OrderRecord[]> {
  if (!uid || auth.currentUser?.uid !== uid) return [];
  try {
    const q = query(collection(db, 'orders'), where('userId', '==', uid));
    const snap = await getDocs(q);
    const list: OrderRecord[] = [];
    snap.forEach((d) => {
      list.push(d.data() as OrderRecord);
    });
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, 'orders');
    } catch {
      // Non-blocking fallback
    }
    return [];
  }
}
