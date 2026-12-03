import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { Firestore, getFirestore } from 'firebase-admin/firestore';

export interface FirestoreHealthState {
  initialized: boolean;
  connected: boolean;
  databaseId: string;
  hydratedAt?: string;
  lastError?: string;
  collectionsLoaded: number;
}

let firestoreInstance: Firestore | null = null;
let configuredSettings = false;

const healthState: FirestoreHealthState = {
  initialized: false,
  connected: false,
  databaseId: '(default)',
  collectionsLoaded: 0
};

export function sanitizeForFirestore<T = any>(value: T): T {
  if (value === null || value === undefined) {
    return null as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map(item => (item === undefined ? null : sanitizeForFirestore(item))) as unknown as T;
  }
  if (typeof value === 'object') {
    if (value instanceof Date) {
      return value.toISOString() as unknown as T;
    }
    const clean: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        clean[k] = sanitizeForFirestore(v);
      }
    }
    return clean as T;
  }
  return value;
}

export function initFirestoreAdmin(projectId: string, databaseId?: string): Firestore | null {
  const dbId = databaseId && databaseId.trim() ? databaseId.trim() : '(default)';
  healthState.databaseId = dbId;
  if (firestoreInstance) return firestoreInstance;

  try {
    const app = getApps().length > 0 ? getApp() : initializeApp({ projectId });
    const db = dbId === '(default)' ? getFirestore(app) : getFirestore(app, dbId);
    if (!configuredSettings) {
      try {
        db.settings({ ignoreUndefinedProperties: true });
      } catch {
        // Ignore if settings were already applied during hot reload
      }
      configuredSettings = true;
    }
    firestoreInstance = db;
    healthState.initialized = true;
    return db;
  } catch (err: any) {
    healthState.initialized = false;
    healthState.connected = false;
    healthState.lastError = err?.message || 'Could not initialize Firebase Admin SDK.';
    console.warn('[BundleBay Firestore] Init notice:', healthState.lastError);
    return null;
  }
}

export function getFirestoreHealth(): FirestoreHealthState {
  return { ...healthState };
}

export function markFirestoreHydrated(collectionsLoaded: number) {
  healthState.hydratedAt = new Date().toISOString();
  healthState.collectionsLoaded = collectionsLoaded;
}

function recordFirestoreError(err: any) {
  const msg = String(err?.message || err || 'Firestore access error');
  healthState.lastError = msg;
  if (/PERMISSION_DENIED|Could not load the default credentials|UNAUTHENTICATED/i.test(msg)) {
    healthState.connected = false;
  }
}

export async function fsCheckConnectivity(db: Firestore | null): Promise<boolean> {
  if (!db) return false;
  try {
    await db.collection('system_configuration').limit(1).get();
    healthState.connected = true;
    healthState.lastError = undefined;
    return true;
  } catch (err: any) {
    recordFirestoreError(err);
    return false;
  }
}

export async function fsGetCollection<T = Record<string, any>>(
  db: Firestore | null,
  collectionName: string,
  limitCount = 1500
): Promise<T[] | null> {
  if (!db) return null;
  try {
    const snap = await db.collection(collectionName).limit(limitCount).get();
    healthState.connected = true;
    healthState.lastError = undefined;
    const rows: T[] = [];
    snap.forEach(doc => {
      const data = doc.data();
      if (data) {
        rows.push(data as T);
      }
    });
    return rows;
  } catch (err: any) {
    recordFirestoreError(err);
    return null;
  }
}

export async function fsGetDoc<T = Record<string, any>>(
  db: Firestore | null,
  collectionName: string,
  docId: string
): Promise<T | null> {
  if (!db || !docId) return null;
  try {
    const snap = await db.collection(collectionName).doc(docId).get();
    healthState.connected = true;
    healthState.lastError = undefined;
    if (!snap.exists) return null;
    return (snap.data() as T) || null;
  } catch (err: any) {
    recordFirestoreError(err);
    return null;
  }
}

export async function fsSetDoc(
  db: Firestore | null,
  collectionName: string,
  docId: string,
  data: Record<string, any>,
  merge = true
): Promise<boolean> {
  if (!db || !docId) return false;
  try {
    const clean = sanitizeForFirestore(data);
    await db.collection(collectionName).doc(docId).set(clean, { merge });
    healthState.connected = true;
    healthState.lastError = undefined;
    return true;
  } catch (err: any) {
    recordFirestoreError(err);
    return false;
  }
}

export async function fsDeleteDoc(
  db: Firestore | null,
  collectionName: string,
  docId: string
): Promise<boolean> {
  if (!db || !docId) return false;
  try {
    await db.collection(collectionName).doc(docId).delete();
    healthState.connected = true;
    healthState.lastError = undefined;
    return true;
  } catch (err: any) {
    recordFirestoreError(err);
    return false;
  }
}

export async function fsBatchUpsert(
  db: Firestore | null,
  collectionName: string,
  items: Array<{ id: string; data: Record<string, any> }>,
  merge = true
): Promise<boolean> {
  if (!db || items.length === 0) return false;
  try {
    const CHUNK = 350;
    for (let i = 0; i < items.length; i += CHUNK) {
      const slice = items.slice(i, i + CHUNK);
      const batch = db.batch();
      for (const item of slice) {
        if (!item.id) continue;
        const ref = db.collection(collectionName).doc(String(item.id));
        batch.set(ref, sanitizeForFirestore(item.data), { merge });
      }
      await batch.commit();
    }
    healthState.connected = true;
    healthState.lastError = undefined;
    return true;
  } catch (err: any) {
    recordFirestoreError(err);
    return false;
  }
}
