import { MobileNetwork, MomoLookupResult } from '../types';

const MOMO_CLIENT_CACHE = new Map<string, { result: MomoLookupResult; expiresAt: number }>();
const MOMO_IN_FLIGHT = new Map<string, Promise<MomoLookupResult | null>>();
const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;

export function normalizeGhana10Digit(raw: string): string | null {
  let cleaned = String(raw || '').replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+233')) cleaned = '0' + cleaned.slice(4);
  else if (cleaned.startsWith('233')) cleaned = '0' + cleaned.slice(3);
  if (/^0[235]\d{8}$/.test(cleaned)) return cleaned;
  return null;
}

export function detectGhanaNetworkFast(phone10: string): MobileNetwork | 'Unknown' {
  const clean = normalizeGhana10Digit(phone10);
  if (!clean) return 'Unknown';
  const p = clean.slice(0, 3);
  if (['024', '025', '053', '054', '055', '059'].includes(p)) return 'MTN';
  if (['020', '050'].includes(p)) return 'Telecel';
  if (['026', '027', '056', '057'].includes(p)) return 'AT';
  return 'Unknown';
}

export function getCachedMomoName(
  phone10: string,
  preferredNetwork?: MobileNetwork | 'Unknown'
): MomoLookupResult | null {
  const clean = normalizeGhana10Digit(phone10);
  if (!clean) return null;
  const detected = detectGhanaNetworkFast(clean);
  const net =
    detected !== 'Unknown'
      ? detected
      : preferredNetwork && preferredNetwork !== 'Unknown'
      ? preferredNetwork
      : 'Unknown';

  const keys = [`${net}:${clean}`, `ANY:${clean}`];
  for (const key of keys) {
    const entry = MOMO_CLIENT_CACHE.get(key);
    if (entry && Date.now() < entry.expiresAt) {
      return entry.result;
    }
  }
  return null;
}

export async function fetchMomoNameFast(
  phoneInput: string,
  preferredNetwork?: MobileNetwork | 'Unknown'
): Promise<MomoLookupResult | null> {
  const clean = normalizeGhana10Digit(phoneInput);
  if (!clean) return null;

  const detected = detectGhanaNetworkFast(clean);
  const net =
    detected !== 'Unknown'
      ? detected
      : preferredNetwork && preferredNetwork !== 'Unknown'
      ? preferredNetwork
      : undefined;

  const cached = getCachedMomoName(clean, net);
  if (cached) return cached;

  const key = `${net || 'ANY'}:${clean}`;
  const existing = MOMO_IN_FLIGHT.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<MomoLookupResult | null> => {
    try {
      const res = await fetch('/api/lookup-momo-name', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: clean, network: net })
      });
      if (!res.ok) return null;
      const data: MomoLookupResult = await res.json();
      if (data && (data.status === 'registered' || data.status === 'not_registered')) {
        const entry = { result: data, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS };
        MOMO_CLIENT_CACHE.set(key, entry);
        MOMO_CLIENT_CACHE.set(`ANY:${clean}`, entry);
      }
      return data;
    } catch {
      return null;
    } finally {
      MOMO_IN_FLIGHT.delete(key);
    }
  })();

  MOMO_IN_FLIGHT.set(key, promise);
  return promise;
}
