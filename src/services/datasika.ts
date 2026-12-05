/**
 * DataSika Developer API v2 Integration Service
 * ---------------------------------------------
 * Server-side upstream carrier gateway for:
 * - Wallet Balance & Key Spend Cap (GET /api-wallet)
 * - Live Catalogue & Unavailable Networks (GET /api-catalog)
 * - MTN Up2U Recipient Eligibility Verification (GET /api-eligibility)
 * - Idempotent Data Bundle Purchase Dispatch (POST /api-buy-data)
 * - Real-Time Order Status Polling (GET /api-order-status)
 *
 * Security & White-Label Guarantees:
 * - Uses DATASIKA_API_KEY exclusively on the server (never exposed to clients).
 * - Sanitizes any upstream branding/URLs before messages ever reach storefronts.
 */

import { INITIAL_PRODUCTS } from '../data/initialProducts';
import {
  MobileNetwork,
  ProviderCatalogSnapshot,
  ProviderWalletSnapshot,
  VerifiedNumberRecord
} from '../types';

export interface DataSikaVerifyResult {
  phone: string;
  normalized: string;
  accepted: boolean;
  reason: string | null;
  rateLimited?: boolean;
  captured?: boolean;
}

export interface DataSikaVerifyResponse {
  status: 'success' | 'unavailable';
  count?: number;
  cached?: boolean;
  cachedCount?: number;
  results?: DataSikaVerifyResult[];
  error?: string;
  retryAfterSec?: number;
}

export interface DataSikaPurchaseParams {
  phoneNumber: string;
  network: MobileNetwork;
  capacityGb: number;
  bundleCategory?: 'data' | 'mashup';
  comboCost?: number;
  reference: string;
  planCode?: string;
  productId?: string;
  datasikaProductId?: string;
  idempotencyKey?: string;
  correlationId?: string;
}

export interface DataSikaPurchaseResponse {
  success: boolean;
  orderReference?: string;
  supplierReference?: string;
  correlationId?: string;
  alternateReferences?: string[];
  status: 'PENDING' | 'PROCESSING' | 'DELIVERED' | 'FAILED' | 'REQUEST_IN_PROGRESS';
  heldForReview?: boolean;
  supplierRefunded?: boolean;
  amountCharged?: number;
  providerWalletBalance?: number;
  idempotentReplay?: boolean;
  message?: string;
  errorCode?: string;
  error?: string;
  rawResponse?: any;
}

export interface DataSikaOrderStatusResponse {
  success: boolean;
  status: 'PENDING' | 'PROCESSING' | 'DELIVERED' | 'FAILED' | 'REFUNDED' | 'HOLD';
  terminal?: boolean;
  heldForReview?: boolean;
  supplierRefunded?: boolean;
  supplierReference?: string;
  amountCharged?: number;
  orderReference?: string;
  rateLimited?: boolean;
  retryAfterSec?: number;
  error?: string;
  rawResponse?: any;
}

export interface DataSikaCatalogItem {
  productId: string;
  network: MobileNetwork;
  rawNetwork: string;
  bundleGb: number;
  wholesalePriceGhs: number;
  currency: string;
  validity: string;
}

// Persistent 90-day server cache for verified eligible MTN numbers (instant repeat lookups)
const VERIFY_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const verificationCache = new Map<
  string,
  {
    result: DataSikaVerifyResult;
    timestamp: number;
    expiresAtMs: number;
    source: 'live_gateway' | 'order_verified';
  }
>();

let persistVerifiedNumbersHook: ((records: VerifiedNumberRecord[]) => void) | null = null;

export function registerVerifiedNumberPersistHook(hook: (records: VerifiedNumberRecord[]) => void) {
  persistVerifiedNumbersHook = hook;
}

export function seedVerifiedNumbersStore(records: VerifiedNumberRecord[]) {
  const now = Date.now();
  for (const r of records) {
    if (!r || !r.normalizedNumber || !r.accepted) continue;
    const exp = r.expiresAt ? new Date(r.expiresAt).getTime() : now + VERIFY_TTL_MS;
    if (exp <= now) continue;
    const verifiedAtMs = r.verifiedAt ? new Date(r.verifiedAt).getTime() : now;
    verificationCache.set(r.normalizedNumber, {
      result: {
        phone: r.normalizedNumber,
        normalized: r.normalizedNumber,
        accepted: true,
        reason: null
      },
      timestamp: Number.isFinite(verifiedAtMs) ? verifiedAtMs : now,
      expiresAtMs: exp,
      source: r.source === 'order_verified' ? 'order_verified' : 'live_gateway'
    });
  }
}

export function isNumberCachedVerified(phone: string): boolean {
  const clean = normalizeGhanaNumberForGateway(phone);
  const entry = verificationCache.get(clean);
  if (!entry) return false;
  if (entry.expiresAtMs <= Date.now()) {
    verificationCache.delete(clean);
    return false;
  }
  return entry.result.accepted;
}

export function getVerifiedCacheEntry(phone: string): DataSikaVerifyResult | null {
  const clean = normalizeGhanaNumberForGateway(phone);
  const entry = verificationCache.get(clean);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    verificationCache.delete(clean);
    return null;
  }
  return entry.result;
}

function persistAcceptedResults(results: DataSikaVerifyResult[], source: 'live_gateway' | 'order_verified' = 'live_gateway') {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + VERIFY_TTL_MS).toISOString();
  const toSave: VerifiedNumberRecord[] = [];
  for (const r of results) {
    if (!r.accepted || !r.normalized) continue;
    verificationCache.set(r.normalized, {
      result: { ...r, accepted: true, reason: null },
      timestamp: now,
      expiresAtMs: now + VERIFY_TTL_MS,
      source
    });
    toSave.push({
      normalizedNumber: r.normalized,
      network: 'MTN',
      accepted: true,
      source,
      verifiedAt: nowIso,
      expiresAt: expiresIso,
      lastUsedAt: nowIso,
      hitCount: 1
    });
  }
  if (toSave.length > 0 && persistVerifiedNumbersHook) {
    try {
      persistVerifiedNumbersHook(toSave);
    } catch {
      // Non-fatal
    }
  }
}

export function markNumberVerifiedFromOrder(phone: string, network: MobileNetwork) {
  if (network !== 'MTN') return;
  const clean = normalizeGhanaNumberForGateway(phone);
  if (!/^0[235][0-9]{8}$/.test(clean)) return;
  const existing = verificationCache.get(clean);
  if (existing && existing.expiresAtMs > Date.now() && existing.result.accepted) return;
  persistAcceptedResults(
    [{ phone: clean, normalized: clean, accepted: true, reason: null }],
    'order_verified'
  );
}

/**
 * Strips any upstream gateway/supplier names or domains before any message reaches storefront users.
 */
export function sanitizeGatewayText(raw: string | undefined | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(/https?:\/\/[^\s]*(?:datasika|datamart|supabase\.co)[^\s]*/gi, 'carrier gateway')
    .replace(/api\.datamartgh\.shop/gi, 'carrier gateway')
    .replace(/datamart\s*ghana/gi, 'carrier network')
    .replace(/datamart(?:gh)?(?:\.shop|\.store|\.site|\.com)?/gi, 'carrier gateway')
    .replace(/datasika(?:\.com|\.gh)?/gi, 'carrier gateway')
    .trim();
}

export function isDataSikaConfigured(): boolean {
  const key = String(process.env.DATASIKA_API_KEY || '').trim();
  return Boolean(
    key &&
      key !== 'MY_DATASIKA_API_KEY' &&
      key !== 'YOUR_DATASIKA_SECRET_API_KEY' &&
      key.length > 8
  );
}

export function getDataSikaBaseUrl(): string {
  const raw = String(process.env.DATASIKA_BASE_URL || '').trim();
  if (!raw || raw === 'MY_DATASIKA_BASE_URL') {
    return 'https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1';
  }
  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return normalized.replace(/\/+$/, '');
}

/**
 * Normalizes DataSika network labels ("MTN", "Telecel", "AirtelTigo") to BundleBay's canonical MobileNetwork.
 */
export function normalizeToBundleBayNetwork(network: string): MobileNetwork {
  const upper = String(network || '').trim().toUpperCase();
  if (upper.includes('TELECEL') || upper.includes('VODAFONE') || upper === 'TEL') {
    return 'Telecel';
  }
  if (upper.includes('AIRTEL') || upper === 'AT' || upper.startsWith('AT_')) {
    return 'AT';
  }
  return 'MTN';
}

export function normalizeGhanaNumberForGateway(raw: string): string {
  const cleaned = String(raw || '').replace(/[\s\-()+]/g, '');
  if (/^233[235][0-9]{8}$/.test(cleaned)) {
    return `0${cleaned.slice(3)}`;
  }
  if (/^00233[235][0-9]{8}$/.test(cleaned)) {
    return `0${cleaned.slice(5)}`;
  }
  return cleaned;
}

function sanitizeIdempotencyKey(raw?: string): string {
  const fallback = `BB-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const cleaned = String(raw || fallback).replace(/[^A-Za-z0-9._:-]/g, '');
  if (cleaned.length >= 8 && cleaned.length <= 200) return cleaned;
  return `${cleaned}--------`.slice(0, Math.max(8, Math.min(200, cleaned.length + 8)));
}

// ============================================================================
// 1. LIVE CATALOGUE CACHE & PRODUCT_ID RESOLUTION (GET /api-catalog)
// ============================================================================

interface CachedCatalogState {
  fetchedAtMs: number;
  snapshot: ProviderCatalogSnapshot;
  items: DataSikaCatalogItem[];
  byKey: Map<string, DataSikaCatalogItem>;
}

const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
let catalogCache: CachedCatalogState | null = null;
let inFlightCatalogPromise: Promise<CachedCatalogState> | null = null;

function buildFallbackCatalogItems(): DataSikaCatalogItem[] {
  return INITIAL_PRODUCTS.map(p => ({
    productId: p.datasikaProductId || `fallback-${p.id}`,
    network: p.network,
    rawNetwork: p.network === 'AT' ? 'AirtelTigo' : p.network,
    bundleGb: p.volumeGb,
    wholesalePriceGhs: Number((p.wholesalePriceGhs ?? p.priceGhs).toFixed(2)),
    currency: 'GHS',
    validity: 'non-expiry'
  }));
}

export async function fetchDataSikaCatalog(
  forceRefresh = false,
  isTestMode = false
): Promise<{ snapshot: ProviderCatalogSnapshot; items: DataSikaCatalogItem[]; byKey: Map<string, DataSikaCatalogItem> }> {
  if (isTestMode) {
    const items = buildFallbackCatalogItems();
    const byKey = new Map(items.map(i => [`${i.network}:${i.bundleGb}`, i]));
    return {
      snapshot: {
        configured: true,
        ok: true,
        available: true,
        unavailableNetworks: [],
        reason: null,
        enabledServices: ['data_bundles'],
        bundlesCount: items.length,
        syncedAt: new Date().toISOString()
      },
      items,
      byKey
    };
  }

  const now = Date.now();
  if (!forceRefresh && catalogCache && now - catalogCache.fetchedAtMs < CATALOG_CACHE_TTL_MS) {
    return {
      snapshot: catalogCache.snapshot,
      items: catalogCache.items,
      byKey: catalogCache.byKey
    };
  }

  if (!forceRefresh && inFlightCatalogPromise) {
    const res = await inFlightCatalogPromise;
    return { snapshot: res.snapshot, items: res.items, byKey: res.byKey };
  }

  const loadPromise = (async (): Promise<CachedCatalogState> => {
    const apiKey = String(process.env.DATASIKA_API_KEY || '').trim();
    if (!isDataSikaConfigured()) {
      const items = buildFallbackCatalogItems();
      const byKey = new Map(items.map(i => [`${i.network}:${i.bundleGb}`, i]));
      return {
        fetchedAtMs: Date.now(),
        snapshot: {
          configured: false,
          ok: false,
          available: true,
          unavailableNetworks: [],
          reason: 'DATASIKA_API_KEY is not linked in server environment.',
          bundlesCount: items.length,
          syncedAt: new Date().toISOString(),
          error: 'API key not linked'
        },
        items,
        byKey
      };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      const response = await fetch(`${getDataSikaBaseUrl()}/api-catalog`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        const items = catalogCache?.items || buildFallbackCatalogItems();
        const byKey = new Map(items.map(i => [`${i.network}:${i.bundleGb}`, i]));
        const errMsg = sanitizeGatewayText(json?.message || json?.error) || `HTTP ${response.status}`;
        return {
          fetchedAtMs: Date.now() - CATALOG_CACHE_TTL_MS + 30000, // retry again in 30s
          snapshot: {
            configured: true,
            ok: false,
            available: true,
            unavailableNetworks: [],
            bundlesCount: items.length,
            syncedAt: new Date().toISOString(),
            error: errMsg
          },
          items,
          byKey
        };
      }

      const dataBundles = json?.services?.data_bundles || {};
      const rawItems: any[] = Array.isArray(dataBundles.items) ? dataBundles.items : [];
      const items: DataSikaCatalogItem[] = rawItems
        .filter(item => item && item.product_id)
        .map(item => {
          const bbNetwork = normalizeToBundleBayNetwork(String(item.network || 'MTN'));
          return {
            productId: String(item.product_id),
            network: bbNetwork,
            rawNetwork: String(item.network || bbNetwork),
            bundleGb: Number(item.bundle_gb),
            wholesalePriceGhs: Number(Number(item.price || 0).toFixed(2)),
            currency: String(item.currency || 'GHS'),
            validity: String(item.validity || 'non-expiry')
          };
        });

      const byKey = new Map<string, DataSikaCatalogItem>();
      for (const item of items) {
        byKey.set(`${item.network}:${item.bundleGb}`, item);
      }

      const unavailableRaw: string[] = Array.isArray(dataBundles.unavailable_networks)
        ? dataBundles.unavailable_networks
        : [];
      const unavailableNetworks = Array.from(
        new Set(unavailableRaw.map(n => normalizeToBundleBayNetwork(String(n))))
      );

      const nextState: CachedCatalogState = {
        fetchedAtMs: Date.now(),
        snapshot: {
          configured: true,
          ok: true,
          available: dataBundles.available !== false,
          unavailableNetworks,
          reason: dataBundles.reason || null,
          enabledServices: Array.isArray(json?.enabled_services) ? json.enabled_services : ['data_bundles'],
          bundlesCount: items.length,
          syncedAt: new Date().toISOString()
        },
        items: items.length > 0 ? items : buildFallbackCatalogItems(),
        byKey
      };
      catalogCache = nextState;
      return nextState;
    } catch (err: any) {
      const items = catalogCache?.items || buildFallbackCatalogItems();
      const byKey = new Map(items.map(i => [`${i.network}:${i.bundleGb}`, i]));
      return {
        fetchedAtMs: Date.now() - CATALOG_CACHE_TTL_MS + 30000,
        snapshot: {
          configured: true,
          ok: false,
          available: true,
          unavailableNetworks: [],
          bundlesCount: items.length,
          syncedAt: new Date().toISOString(),
          error: err?.name === 'AbortError' ? 'Catalog sync timed out.' : sanitizeGatewayText(err?.message)
        },
        items,
        byKey
      };
    } finally {
      inFlightCatalogPromise = null;
    }
  })();

  if (!forceRefresh) {
    inFlightCatalogPromise = loadPromise;
  }

  const resolved = await loadPromise;
  return { snapshot: resolved.snapshot, items: resolved.items, byKey: resolved.byKey };
}

export async function resolveDataSikaProductId(
  network: MobileNetwork,
  volumeGb: number,
  forceRefresh = false,
  isTestMode = false
): Promise<DataSikaCatalogItem | null> {
  const { byKey } = await fetchDataSikaCatalog(forceRefresh, isTestMode);
  return byKey.get(`${network}:${volumeGb}`) || null;
}

// ============================================================================
// 2. LIVE WALLET & SPEND CAP (GET /api-wallet)
// ============================================================================

export async function fetchDataSikaWallet(isTestMode = false): Promise<ProviderWalletSnapshot> {
  if (isTestMode) {
    return {
      configured: true,
      ok: true,
      balanceGhs: 1250.0,
      currency: 'GHS',
      spendCapGhs: 5000.0,
      spentGhs: 320.0,
      capRemainingGhs: 4680.0,
      spendableBalanceGhs: 1250.0,
      asOf: new Date().toISOString()
    };
  }

  const apiKey = String(process.env.DATASIKA_API_KEY || '').trim();
  if (!isDataSikaConfigured()) {
    return {
      configured: false,
      ok: false,
      balanceGhs: 0,
      currency: 'GHS',
      spendCapGhs: null,
      spentGhs: null,
      capRemainingGhs: null,
      spendableBalanceGhs: 0,
      error: 'DATASIKA_API_KEY is not linked in server environment.'
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    const response = await fetch(`${getDataSikaBaseUrl()}/api-wallet`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        configured: true,
        ok: false,
        balanceGhs: 0,
        currency: 'GHS',
        spendCapGhs: null,
        spentGhs: null,
        capRemainingGhs: null,
        spendableBalanceGhs: 0,
        error: sanitizeGatewayText(json?.message || json?.error) || `Wallet check returned HTTP ${response.status}`
      };
    }

    const balanceGhs = Number(json?.balance ?? 0);
    const spendCapGhs = json?.spend_cap === null || json?.spend_cap === undefined ? null : Number(json.spend_cap);
    const spentGhs = json?.spent === null || json?.spent === undefined ? null : Number(json.spent);
    const capRemainingGhs =
      json?.cap_remaining === null || json?.cap_remaining === undefined ? null : Number(json.cap_remaining);
    const spendableBalanceGhs =
      capRemainingGhs !== null && Number.isFinite(capRemainingGhs)
        ? Number(Math.min(balanceGhs, capRemainingGhs).toFixed(2))
        : Number(balanceGhs.toFixed(2));

    return {
      configured: true,
      ok: true,
      balanceGhs: Number(balanceGhs.toFixed(2)),
      currency: String(json?.currency || 'GHS'),
      spendCapGhs,
      spentGhs,
      capRemainingGhs,
      spendableBalanceGhs,
      asOf: String(json?.as_of || new Date().toISOString())
    };
  } catch (err: any) {
    return {
      configured: true,
      ok: false,
      balanceGhs: 0,
      currency: 'GHS',
      spendCapGhs: null,
      spentGhs: null,
      capRemainingGhs: null,
      spendableBalanceGhs: 0,
      error: err?.name === 'AbortError' ? 'Carrier wallet query timed out.' : sanitizeGatewayText(err?.message)
    };
  }
}

// ============================================================================
// 3. MTN UP2U ELIGIBILITY CHECK (GET /api-eligibility)
//    - Primary 90-day stored verified-number cache (0ms repeat check, saves
//      DataSika's 2 checks/hour per-recipient quota)
//    - 7s primary timeout + instant retry inside 12.4s customer budget
//    - Graceful handling of 429 number_checked_too_often per DataSika spec
// ============================================================================

const inFlightVerifyCalls = new Map<string, Promise<DataSikaVerifyResponse>>();

export async function verifyMtnNumbersBulk(
  rawNumbers: string[],
  isTestMode = false,
  options?: { forceRefresh?: boolean; maxWaitMs?: number }
): Promise<DataSikaVerifyResponse> {
  const apiKey = String(process.env.DATASIKA_API_KEY || '').trim();
  const forceRefresh = Boolean(options?.forceRefresh);
  const overallBudgetMs = Math.max(4500, Math.min(13000, Number(options?.maxWaitMs || 12400)));
  const normalizedList = Array.from(new Set(rawNumbers.map(normalizeGhanaNumberForGateway))).slice(0, 50);

  if (normalizedList.length === 0) {
    return {
      status: 'unavailable',
      error: 'No valid Ghanaian phone numbers provided.'
    };
  }

  // Test mode simulation for automated & local testing
  if (isTestMode) {
    await new Promise(resolve => setTimeout(resolve, 60));
    const results: DataSikaVerifyResult[] = normalizedList.map(num => {
      if (num === '0559233850') {
        return {
          phone: num,
          normalized: num,
          accepted: false,
          reason: 'The beneficiary phone number is not allowed for MTN Up2U.'
        };
      }
      if (num === '0240000000') {
        return {
          phone: num,
          normalized: num,
          accepted: false,
          reason: 'Barred / ineligible beneficiary SIM.'
        };
      }
      return {
        phone: num,
        normalized: num,
        accepted: true,
        reason: null
      };
    });
    return {
      status: 'success',
      count: results.length,
      results
    };
  }

  if (!isDataSikaConfigured()) {
    return {
      status: 'unavailable',
      error: 'Carrier MTN eligibility verification is unavailable because DATASIKA_API_KEY is not configured.'
    };
  }

  // Resolve cached stored verified numbers first (automatic instant check without consuming quota)
  const now = Date.now();
  const resolvedMap = new Map<string, DataSikaVerifyResult>();
  const numbersToQuery: string[] = [];

  for (const num of normalizedList) {
    const cached = verificationCache.get(num);
    if (!forceRefresh && cached && cached.expiresAtMs > now && cached.result.accepted) {
      resolvedMap.set(num, cached.result);
    } else {
      numbersToQuery.push(num);
    }
  }

  if (numbersToQuery.length === 0) {
    return {
      status: 'success',
      count: normalizedList.length,
      cached: true,
      cachedCount: normalizedList.length,
      results: normalizedList.map(n => resolvedMap.get(n)!)
    };
  }

  const checkSingleNumber = async (num: string): Promise<{
    result?: DataSikaVerifyResult;
    unavailable?: boolean;
    error?: string;
    retryAfterSec?: number;
  }> => {
    const baseUrl = getDataSikaBaseUrl();
    const requestOnce = async (timeoutMs: number): Promise<{
      done: boolean;
      result?: DataSikaVerifyResult;
      retryable?: boolean;
      error?: string;
      retryAfterSec?: number;
    }> => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        const url = `${baseUrl}/api-eligibility?recipient=${encodeURIComponent(num)}&service=data_bundles`;
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        const data = await response.json().catch(() => ({}));
        const code = String(data?.error || data?.code || '').trim().toLowerCase();

        if (response.ok) {
          // Support canonical { eligible: boolean } as well as accepted/status variants
          const isEligible =
            data?.eligible === true ||
            data?.accepted === true ||
            ['eligible', 'verified', 'accepted', 'ok'].includes(String(data?.status || '').toLowerCase()) ||
            (data?.eligible === undefined && data?.accepted === undefined && data?.valid !== false);

          return {
            done: true,
            result: {
              phone: num,
              normalized: String(data?.recipient || data?.normalized || num),
              accepted: isEligible,
              reason: isEligible
                ? null
                : sanitizeGatewayText(data?.detail || data?.message || data?.reason) ||
                  'The beneficiary phone number is not eligible for MTN Up2U.'
            }
          };
        }

        // DataSika rate-limit: 2 live checks per hour per recipient.
        // Docs: "This is a limit on checking, never a verdict on the number. Use the answer you already have, or just place the order."
        if (response.status === 429 || code === 'number_checked_too_often') {
          const prev = verificationCache.get(num);
          if (prev && prev.result.accepted) {
            return { done: true, result: prev.result };
          }
          return {
            done: false,
            retryable: false,
            error: 'check_unavailable',
            retryAfterSec: Number(data?.retry_after || 60)
          };
        }

        if (code === 'number_not_verified' || code === 'number_not_eligible' || code === 'ineligible') {
          return {
            done: true,
            result: {
              phone: num,
              normalized: num,
              accepted: false,
              captured: typeof data?.captured === 'boolean' ? data.captured : undefined,
              reason:
                sanitizeGatewayText(data?.detail || data?.message) ||
                'The beneficiary phone number is not allowed for MTN Up2U.'
            }
          };
        }

        if (
          code === 'number_check_unavailable' ||
          response.status === 403 ||
          response.status >= 500
        ) {
          return {
            done: false,
            retryable: true,
            error: sanitizeGatewayText(data?.detail || data?.message || code) || 'check_unavailable',
            retryAfterSec: Number(data?.retry_after_sec || 0) || undefined
          };
        }

        if (response.status === 400 && code === 'unsupported_service') {
          // Non-MTN network checked by mistake -> pass through
          return {
            done: true,
            result: {
              phone: num,
              normalized: num,
              accepted: true,
              reason: null
            }
          };
        }

        return {
          done: false,
          retryable: response.status >= 500,
          error: sanitizeGatewayText(data?.detail || data?.message || code) || `HTTP ${response.status}`
        };
      } catch (err: any) {
        return {
          done: false,
          retryable: true,
          error: err?.name === 'AbortError' ? 'Verification timed out at 7s.' : sanitizeGatewayText(err?.message)
        };
      }
    };

    const callStart = Date.now();
    // Attempt 1 (7s hard cap)
    const first = await requestOnce(Math.min(7000, overallBudgetMs));
    if (first.done && first.result) {
      return { result: first.result };
    }

    // Immediate auto-retry within overall ~12.4s budget if transient
    const elapsed = Date.now() - callStart;
    const remainingBudget = overallBudgetMs - elapsed;
    if (first.retryable && remainingBudget >= 3200) {
      await new Promise(resolve => setTimeout(resolve, 250));
      const secondBudget = Math.max(2800, overallBudgetMs - (Date.now() - callStart) - 150);
      const second = await requestOnce(Math.min(5400, secondBudget));
      if (second.done && second.result) {
        return { result: second.result };
      }
      return {
        unavailable: true,
        error: second.error || first.error || 'Carrier verification unavailable after auto-retry.',
        retryAfterSec: second.retryAfterSec
      };
    }

    return {
      unavailable: true,
      error: first.error || 'Carrier verification unavailable.',
      retryAfterSec: first.retryAfterSec
    };
  };

  const singleKey = !forceRefresh && numbersToQuery.length === 1 ? numbersToQuery[0] : '';
  if (singleKey && inFlightVerifyCalls.has(singleKey)) {
    const pendingRes = await inFlightVerifyCalls.get(singleKey)!;
    if (pendingRes.status === 'success' && pendingRes.results?.[0]) {
      resolvedMap.set(singleKey, pendingRes.results[0]);
      return {
        status: 'success',
        count: normalizedList.length,
        cachedCount: normalizedList.length - 1,
        results: normalizedList.map(n => resolvedMap.get(n)!).filter(Boolean)
      };
    }
    return pendingRes;
  }

  const runLiveVerification = async (): Promise<DataSikaVerifyResponse> => {
    const outcomes = await Promise.all(numbersToQuery.map(num => checkSingleNumber(num)));
    const newlyAccepted: DataSikaVerifyResult[] = [];
    let firstUnavailableError: string | undefined;
    let firstRetryAfter: number | undefined;

    outcomes.forEach((out, idx) => {
      const num = numbersToQuery[idx];
      if (out.result) {
        resolvedMap.set(num, out.result);
        if (out.result.accepted) newlyAccepted.push(out.result);
      } else {
        if (!firstUnavailableError) {
          firstUnavailableError = out.error;
          firstRetryAfter = out.retryAfterSec;
        }
        resolvedMap.set(num, {
          phone: num,
          normalized: num,
          accepted: false,
          reason: 'check_unavailable',
          rateLimited: out.error === 'check_unavailable' && Boolean(out.retryAfterSec)
        });
      }
    });

    if (newlyAccepted.length > 0) {
      persistAcceptedResults(newlyAccepted, 'live_gateway');
    }

    const orderedResults = normalizedList.map(n => resolvedMap.get(n)).filter((r): r is DataSikaVerifyResult => Boolean(r));
    const allUnavailable =
      outcomes.length > 0 && outcomes.every(o => o.unavailable || !o.result);

    if (allUnavailable && newlyAccepted.length === 0 && resolvedMap.size === numbersToQuery.length) {
      return {
        status: 'unavailable',
        error: firstUnavailableError || 'Carrier MTN verification is currently unavailable.',
        retryAfterSec: firstRetryAfter
      };
    }

    return {
      status: 'success',
      count: orderedResults.length,
      cached: false,
      cachedCount: normalizedList.length - numbersToQuery.length,
      results: orderedResults
    };
  };

  if (singleKey) {
    const promise = runLiveVerification().finally(() => {
      inFlightVerifyCalls.delete(singleKey);
    });
    inFlightVerifyCalls.set(singleKey, promise);
    return promise;
  }

  return runLiveVerification();
}

// ============================================================================
// 4. DATA BUNDLE PURCHASE DISPATCH (POST /api-buy-data)
// ============================================================================

const sandboxPurchases = new Map<string, DataSikaPurchaseResponse>();

export async function executeDataSikaPurchase(
  params: DataSikaPurchaseParams,
  isTestMode = false
): Promise<DataSikaPurchaseResponse> {
  const apiKey = String(process.env.DATASIKA_API_KEY || '').trim();
  const cleanRecipient = normalizeGhanaNumberForGateway(params.phoneNumber);
  const idemKey = sanitizeIdempotencyKey(params.idempotencyKey || params.reference);

  // Test mode simulation for automated & local testing
  if (isTestMode) {
    if (params.reference.includes('timeout-test')) {
      const res: DataSikaPurchaseResponse = {
        success: true,
        orderReference: `API-SIM-TIMEOUT-${Date.now().toString().slice(-6)}`,
        status: 'PROCESSING',
        heldForReview: false,
        message: 'Transaction in progress after gateway timeout recovery.'
      };
      sandboxPurchases.set(idemKey, res);
      return res;
    }

    if (params.idempotencyKey && sandboxPurchases.has(idemKey)) {
      return { ...sandboxPurchases.get(idemKey)!, idempotentReplay: true };
    }

    await new Promise(resolve => setTimeout(resolve, 90));

    if (cleanRecipient === '0240000000') {
      return {
        success: false,
        status: 'FAILED',
        errorCode: 'number_not_eligible',
        error: 'Carrier rejected recipient number (barred or invalid destination SIM).'
      };
    }

    const catalogItem = await resolveDataSikaProductId(params.network, params.capacityGb, false, true);
    const result: DataSikaPurchaseResponse = {
      success: true,
      orderReference: `API-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
      status: 'PROCESSING',
      heldForReview: false,
      amountCharged: catalogItem?.wholesalePriceGhs ?? undefined,
      message: 'Transaction submitted to carrier dispatch queue.'
    };
    sandboxPurchases.set(idemKey, result);
    return result;
  }

  if (!isDataSikaConfigured()) {
    return {
      success: false,
      status: 'FAILED',
      errorCode: 'unconfigured_api_key',
      error: 'Carrier dispatch service is not configured on server. Live purchase cannot be executed.'
    };
  }

  const sendPurchaseRequest = async (productId: string): Promise<{ httpStatus: number; data: any }> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    const response = await fetch(`${getDataSikaBaseUrl()}/api-buy-data`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Idempotency-Key': idemKey,
        'X-Correlation-Id': String(params.reference || idemKey).slice(0, 128),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        product_id: productId,
        recipient: cleanRecipient
      }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    const data = await response.json().catch(() => ({}));
    return { httpStatus: response.status, data };
  };

  try {
    const requestedProductId = params.datasikaProductId || params.productId;
    let productId =
      requestedProductId && !requestedProductId.startsWith('fallback-')
        ? requestedProductId
        : undefined;

    if (!productId) {
      const matched = await resolveDataSikaProductId(params.network, params.capacityGb, false, false);
      productId = matched && !matched.productId.startsWith('fallback-') ? matched.productId : undefined;
    }

    if (!productId) {
      const refreshed = await resolveDataSikaProductId(params.network, params.capacityGb, true, false);
      productId = refreshed && !refreshed.productId.startsWith('fallback-') ? refreshed.productId : undefined;
    }

    if (!productId) {
      return {
        success: false,
        status: 'FAILED',
        errorCode: 'product_not_in_catalog',
        error: `Selected bundle (${params.network} ${params.capacityGb}GB) is not active in the carrier catalog right now.`
      };
    }

    let { httpStatus, data } = await sendPurchaseRequest(productId);
    const firstErrCode = String(data?.error || data?.code || '').trim().toLowerCase();

    // If cached product_id rotated upstream, refresh catalog once and retry with same Idempotency-Key
    if (
      (httpStatus === 400 || httpStatus === 404) &&
      ['product_unavailable', 'product_not_found', 'invalid_product'].includes(firstErrCode)
    ) {
      const refreshed = await resolveDataSikaProductId(params.network, params.capacityGb, true, false);
      if (refreshed && !refreshed.productId.startsWith('fallback-') && refreshed.productId !== productId) {
        productId = refreshed.productId;
        ({ httpStatus, data } = await sendPurchaseRequest(productId));
      }
    }

    const errCode = String(data?.error || data?.code || '').trim().toLowerCase();

    if (httpStatus === 200 || httpStatus === 202 || data?.order_id) {
      const rawStatus = String(data?.status || '').trim().toLowerCase();
      const mappedStatus: DataSikaPurchaseResponse['status'] =
        rawStatus === 'delivered' || rawStatus === 'completed'
          ? 'DELIVERED'
          : rawStatus === 'failed'
          ? 'FAILED'
          : 'PROCESSING';

      if (mappedStatus !== 'FAILED') {
        markNumberVerifiedFromOrder(cleanRecipient, params.network);
      }

      const orderIdStr = data?.order_id ? String(data.order_id) : undefined;
      return {
        success: mappedStatus !== 'FAILED',
        orderReference: orderIdStr,
        supplierReference: data?.supplier_reference ? String(data.supplier_reference) : undefined,
        correlationId: data?.correlation_id ? String(data.correlation_id) : params.correlationId,
        alternateReferences: orderIdStr ? [orderIdStr] : undefined,
        status: mappedStatus,
        heldForReview: Boolean(data?.held_for_review),
        amountCharged:
          data?.amount_charged !== undefined && data?.amount_charged !== null
            ? Number(data.amount_charged)
            : undefined,
        providerWalletBalance:
          data?.new_balance !== undefined && data?.new_balance !== null
            ? Number(data.new_balance)
            : undefined,
        idempotentReplay: Boolean(data?.idempotent_replay),
        message: data?.held_for_review
          ? 'Order paid and accepted — carrier safety check in progress.'
          : sanitizeGatewayText(data?.message) || 'Bundle dispatch initiated.',
        rawResponse: data
      };
    }

    // Specific DataSika error handling (strictly white-labeled for customer messages)
    let friendlyMsg = sanitizeGatewayText(data?.message || data?.detail || data?.error || '');

    if (errCode === 'insufficient_balance' || errCode === 'spend_cap_exceeded' || httpStatus === 402) {
      friendlyMsg =
        errCode === 'spend_cap_exceeded'
          ? 'API key monthly/daily spend cap reached on merchant settlement wallet. Top up or raise cap in Control Centre.'
          : 'Merchant carrier settlement wallet balance is insufficient to dispatch order right now.';
    } else if (errCode === 'number_not_verified') {
      friendlyMsg = 'Beneficiary MTN number failed carrier Up2U eligibility verification and was not charged.';
    } else if (errCode === 'number_check_unavailable') {
      friendlyMsg = 'Carrier MTN number verification service is temporarily busy. Queued for retry/admin review.';
    } else if (errCode === 'number_not_eligible') {
      friendlyMsg = 'Recipient phone number is not eligible to receive this bundle.';
    } else if (
      errCode === 'team_service_off' ||
      errCode === 'service_unavailable' ||
      errCode === 'network_not_allowed_for_key' ||
      errCode === 'service_not_allowed_for_key'
    ) {
      friendlyMsg = `Carrier lane for ${params.network} is temporarily paused or disabled for this API key.`;
    } else if (errCode === 'duplicate_in_flight' || errCode === 'request_in_progress' || httpStatus === 409) {
      return {
        success: true,
        status: 'REQUEST_IN_PROGRESS',
        errorCode: errCode || 'duplicate_in_flight',
        message: 'A matching order is already being processed in carrier dispatch queue.',
        rawResponse: data
      };
    } else if (errCode === 'dispatch_failed' || httpStatus === 502) {
      const isAutoRefunded = Boolean(data?.refunded);
      return {
        success: false,
        status: 'FAILED',
        supplierRefunded: isAutoRefunded,
        errorCode: errCode || 'dispatch_failed',
        error: isAutoRefunded
          ? 'Carrier upstream dispatch could not accept this bundle and automatically refunded merchant balance. Queued for admin review.'
          : 'Carrier upstream dispatch failed (HTTP 502). Queued for admin reconciliation.',
        rawResponse: data
      };
    }

    return {
      success: false,
      status: 'FAILED',
      errorCode: errCode || `http_${httpStatus}`,
      error: friendlyMsg || `Carrier dispatch request rejected (HTTP ${httpStatus}).`,
      rawResponse: data
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        success: false,
        status: 'PROCESSING',
        errorCode: 'request_timeout',
        error: 'Carrier gateway timed out awaiting response; check order status before retrying.'
      };
    }
    return {
      success: false,
      status: 'FAILED',
      errorCode: 'network_exception',
      error: `Carrier dispatch connection error: ${sanitizeGatewayText(err?.message)}`
    };
  }
}

// ============================================================================
// 5. LIVE ORDER STATUS TRACKING (GET /api-order-status?order_id=...)
// ============================================================================

export async function trackDataSikaOrderStatus(
  orderReference: string,
  isTestMode = false,
  context?: {
    alternateReferences?: string[];
    phoneNumber?: string;
    network?: MobileNetwork;
    capacityGb?: number;
    createdAt?: string;
  }
): Promise<DataSikaOrderStatusResponse> {
  const apiKey = String(process.env.DATASIKA_API_KEY || '').trim();

  if (isTestMode) {
    if (orderReference.includes('FAIL')) {
      return { success: true, status: 'FAILED', terminal: true, orderReference, error: 'Carrier delivery failed' };
    }
    if (orderReference.includes('DELIVERED')) {
      return { success: true, status: 'DELIVERED', terminal: true, orderReference };
    }
    const sandboxEntry = Array.from(sandboxPurchases.values()).find(p => p.orderReference === orderReference);
    if (sandboxEntry) {
      return {
        success: true,
        status: sandboxEntry.status === 'DELIVERED' ? 'DELIVERED' : 'PROCESSING',
        terminal: sandboxEntry.status === 'DELIVERED',
        orderReference
      };
    }
    return { success: true, status: 'DELIVERED', terminal: true, orderReference };
  }

  if (!isDataSikaConfigured() || !orderReference) {
    return {
      success: false,
      status: 'PENDING',
      error: 'Order tracking unavailable or missing API credentials.'
    };
  }

  const candidateRefs = Array.from(
    new Set(
      [orderReference, ...(context?.alternateReferences || [])]
        .map(v => String(v || '').trim())
        .filter(Boolean)
    )
  );

  let lastError: string | undefined;

  for (const ref of candidateRefs) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      const url = `${getDataSikaBaseUrl()}/api-order-status?order_id=${encodeURIComponent(ref)}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      const json = await response.json().catch(() => ({}));
      if (response.status === 429) {
        const retryHeader = Number(response.headers.get('retry-after') || 0);
        const retryBody = Number(json?.retry_after || 0);
        const retryAfterSec = Math.max(5, retryBody || retryHeader || 15);
        return {
          success: false,
          status: 'PROCESSING',
          rateLimited: true,
          retryAfterSec,
          error: 'Carrier status rate limit reached; backing off briefly.',
          rawResponse: json
        };
      }
      if (!response.ok) {
        lastError = sanitizeGatewayText(json?.message || json?.error) || `HTTP ${response.status}`;
        continue;
      }

      const rawStatus = String(json?.status || '').trim().toLowerCase();
      const isTerminal = Boolean(json?.terminal);
      const heldForReview = Boolean(json?.held_for_review);
      const supplierReference = json?.supplier_reference ? String(json.supplier_reference) : undefined;
      const amountCharged =
        json?.amount_charged !== undefined && json?.amount_charged !== null
          ? Number(json.amount_charged)
          : undefined;

      if (rawStatus === 'delivered' || rawStatus === 'completed') {
        return {
          success: true,
          status: 'DELIVERED',
          terminal: true,
          heldForReview: false,
          supplierReference,
          amountCharged,
          orderReference: String(json?.order_id || ref),
          rawResponse: json
        };
      }

      if (rawStatus === 'refunded') {
        return {
          success: true,
          status: 'REFUNDED',
          terminal: true,
          supplierRefunded: true,
          supplierReference,
          amountCharged,
          orderReference: String(json?.order_id || ref),
          error: 'Supplier could not fulfill; upstream merchant balance refunded automatically.',
          rawResponse: json
        };
      }

      if (rawStatus === 'refund_processing') {
        return {
          success: true,
          status: 'PROCESSING',
          terminal: false,
          supplierRefunded: false,
          supplierReference,
          amountCharged,
          orderReference: String(json?.order_id || ref),
          rawResponse: json
        };
      }

      if (rawStatus === 'failed' || (isTerminal && !['delivered', 'completed', 'refunded'].includes(rawStatus))) {
        return {
          success: true,
          status: 'FAILED',
          terminal: true,
          supplierReference,
          amountCharged,
          orderReference: String(json?.order_id || ref),
          error: sanitizeGatewayText(json?.message || json?.error) || 'Carrier failed to deliver bundle.',
          rawResponse: json
        };
      }

      if (heldForReview) {
        return {
          success: true,
          status: 'HOLD',
          terminal: false,
          heldForReview: true,
          supplierReference,
          amountCharged,
          orderReference: String(json?.order_id || ref),
          rawResponse: json
        };
      }

      return {
        success: true,
        status: rawStatus === 'pending' ? 'PENDING' : 'PROCESSING',
        terminal: isTerminal,
        heldForReview: false,
        supplierReference,
        amountCharged,
        orderReference: String(json?.order_id || ref),
        rawResponse: json
      };
    } catch (err: any) {
      lastError = err?.name === 'AbortError' ? 'Tracking lookup timed out.' : sanitizeGatewayText(err?.message);
    }
  }

  return {
    success: false,
    status: 'PENDING',
    error: lastError || 'Tracking lookup failed.'
  };
}
