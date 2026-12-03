import { collection, deleteDoc, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { OrderRecord, VerifiedNumberRecord } from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { normalizeGhana10Digit } from './momoLookup';

const STORAGE_KEY = 'bundlebay_verified_mtn_numbers_v1';
const VERIFIED_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const EXCLUDED_TEST_NUMBERS = new Set(['0240000000', '0559233850']);

const memoryStore = new Map<string, VerifiedNumberRecord>();
let storageHydrated = false;

function isValidMtnEligibleStorageCandidate(normalized: string): boolean {
  return /^0[235][0-9]{8}$/.test(normalized) && !EXCLUDED_TEST_NUMBERS.has(normalized);
}

function hydrateFromLocalStorage() {
  if (storageHydrated || typeof window === 'undefined') return;
  storageHydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    let changed = false;
    for (const [key, val] of Object.entries(parsed)) {
      const rec = val as VerifiedNumberRecord;
      const norm = normalizeGhana10Digit(rec?.normalizedNumber || key);
      if (!norm || !isValidMtnEligibleStorageCandidate(norm) || !rec?.accepted) {
        changed = true;
        continue;
      }
      const expiresMs = rec.expiresAt ? new Date(rec.expiresAt).getTime() : 0;
      if (!Number.isFinite(expiresMs) || expiresMs <= now) {
        changed = true;
        continue;
      }
      memoryStore.set(norm, {
        ...rec,
        normalizedNumber: norm,
        network: 'MTN',
        accepted: true
      });
    }
    if (changed) {
      flushToLocalStorage();
    }
  } catch {
    // Ignore storage read errors
  }
}

function flushToLocalStorage() {
  if (typeof window === 'undefined') return;
  try {
    const now = Date.now();
    const out: Record<string, VerifiedNumberRecord> = {};
    for (const [key, rec] of memoryStore.entries()) {
      const exp = rec.expiresAt ? new Date(rec.expiresAt).getTime() : 0;
      if (Number.isFinite(exp) && exp > now) {
        out[key] = rec;
      } else {
        memoryStore.delete(key);
      }
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  } catch {
    // Ignore quota/storage errors
  }
}

export function getStoredVerifiedMtnNumber(phoneInput: string): VerifiedNumberRecord | null {
  hydrateFromLocalStorage();
  const norm = normalizeGhana10Digit(phoneInput);
  if (!norm || !isValidMtnEligibleStorageCandidate(norm)) return null;
  const rec = memoryStore.get(norm);
  if (!rec) return null;
  const expiresMs = rec.expiresAt ? new Date(rec.expiresAt).getTime() : 0;
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    memoryStore.delete(norm);
    flushToLocalStorage();
    return null;
  }
  return rec;
}

export function listStoredVerifiedMtnNumbers(): VerifiedNumberRecord[] {
  hydrateFromLocalStorage();
  const now = Date.now();
  const list: VerifiedNumberRecord[] = [];
  for (const [k, rec] of memoryStore.entries()) {
    const exp = rec.expiresAt ? new Date(rec.expiresAt).getTime() : 0;
    if (Number.isFinite(exp) && exp > now) {
      list.push(rec);
    } else {
      memoryStore.delete(k);
    }
  }
  return list.sort((a, b) => {
    const tA = new Date(a.lastUsedAt || a.verifiedAt).getTime();
    const tB = new Date(b.lastUsedAt || b.verifiedAt).getTime();
    return tB - tA;
  });
}

export function saveVerifiedMtnNumber(
  phoneInput: string,
  source: 'live_gateway' | 'order_verified' = 'live_gateway',
  userUid?: string,
  verifiedAtOverride?: string
): VerifiedNumberRecord | null {
  hydrateFromLocalStorage();
  const norm = normalizeGhana10Digit(phoneInput);
  if (!norm || !isValidMtnEligibleStorageCandidate(norm)) return null;

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const verifiedAt = verifiedAtOverride && !Number.isNaN(new Date(verifiedAtOverride).getTime())
    ? verifiedAtOverride
    : nowIso;
  const verifiedTs = new Date(verifiedAt).getTime();
  const expiresAt = new Date((Number.isFinite(verifiedTs) ? verifiedTs : now) + VERIFIED_TTL_MS).toISOString();

  const existing = memoryStore.get(norm);
  const record: VerifiedNumberRecord = {
    normalizedNumber: norm,
    network: 'MTN',
    accepted: true,
    source: existing?.source === 'live_gateway' ? 'live_gateway' : source,
    verifiedAt: existing?.verifiedAt || verifiedAt,
    expiresAt: existing?.expiresAt && new Date(existing.expiresAt).getTime() > new Date(expiresAt).getTime()
      ? existing.expiresAt
      : expiresAt,
    lastUsedAt: nowIso,
    hitCount: (existing?.hitCount || 0) + 1
  };

  memoryStore.set(norm, record);
  flushToLocalStorage();

  const activeUid = auth.currentUser?.uid;
  if (activeUid && (!userUid || userUid === activeUid)) {
    const docPath = `customers/${activeUid}/verified_numbers/${norm}`;
    setDoc(doc(db, 'customers', activeUid, 'verified_numbers', norm), {
      userId: activeUid,
      normalizedNumber: norm,
      network: 'MTN',
      accepted: true,
      source: record.source,
      verifiedAt: record.verifiedAt,
      expiresAt: record.expiresAt,
      updatedAt: nowIso
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      } catch {
        // Non-blocking background persistence
      }
    });
  }

  return record;
}

export function removeStoredVerifiedMtnNumber(phoneInput: string): void {
  hydrateFromLocalStorage();
  const norm = normalizeGhana10Digit(phoneInput);
  if (!norm) return;
  if (memoryStore.delete(norm)) {
    flushToLocalStorage();
  }
  const activeUid = auth.currentUser?.uid;
  if (activeUid && /^0[235][0-9]{8}$/.test(norm)) {
    const docPath = `customers/${activeUid}/verified_numbers/${norm}`;
    deleteDoc(doc(db, 'customers', activeUid, 'verified_numbers', norm)).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      } catch {
        // Ignore cleanup failure
      }
    });
  }
}

export async function loadVerifiedMtnNumbersFromFirestore(userId: string): Promise<VerifiedNumberRecord[]> {
  hydrateFromLocalStorage();
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) {
    return listStoredVerifiedMtnNumbers();
  }

  const colPath = `customers/${userId}/verified_numbers`;
  try {
    const snap = await getDocs(
      query(collection(db, 'customers', userId, 'verified_numbers'), where('userId', '==', userId))
    );
    const now = Date.now();
    let added = false;

    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, any>;
      const norm = normalizeGhana10Digit(String(data?.normalizedNumber || docSnap.id));
      if (!norm || !isValidMtnEligibleStorageCandidate(norm) || data?.accepted !== true) return;
      const expiresMs = data?.expiresAt ? new Date(String(data.expiresAt)).getTime() : 0;
      if (!Number.isFinite(expiresMs) || expiresMs <= now) return;

      const existing = memoryStore.get(norm);
      const incomingVerified = String(data.verifiedAt || new Date(now).toISOString());
      if (!existing || new Date(incomingVerified).getTime() >= new Date(existing.verifiedAt).getTime()) {
        memoryStore.set(norm, {
          normalizedNumber: norm,
          network: 'MTN',
          accepted: true,
          source: data.source === 'order_verified' ? 'order_verified' : 'live_gateway',
          verifiedAt: incomingVerified,
          expiresAt: String(data.expiresAt),
          lastUsedAt: String(data.updatedAt || incomingVerified),
          hitCount: existing?.hitCount || 1
        });
        added = true;
      }
    });

    if (added) {
      flushToLocalStorage();
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, colPath);
    } catch {
      // Non-blocking initial load
    }
  }

  return listStoredVerifiedMtnNumbers();
}

export function seedVerifiedNumbersFromOrders(orders: OrderRecord[], userUid?: string): void {
  if (!Array.isArray(orders) || orders.length === 0) return;
  for (const ord of orders) {
    if (ord.network !== 'MTN' || String(ord.bundleId || '').toLowerCase().includes('mashup')) continue;
    if (ord.verificationResult?.apiStatus !== 'success' || !ord.verificationResult?.accepted) continue;
    const phone = ord.normalizedNumber || ord.recipientPhone;
    saveVerifiedMtnNumber(phone, 'order_verified', userUid, ord.verificationResult.verifiedAt || ord.createdAt);
  }
}
