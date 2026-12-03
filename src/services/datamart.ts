/**
 * DataMartGH Carrier Integration Service
 * Documented API Integration for MTN Number Verification, Purchases & Order Tracking
 * 
 * Base URLs:
 * - Developer endpoints: https://api.datamartgh.shop/api/developer
 * - Purchase endpoint: https://api.datamartgh.shop/api/purchase
 */

import { MobileNetwork, VerifiedNumberRecord } from '../types';

export interface DataMartVerifyResult {
  number: string;
  normalized: string;
  accepted: boolean;
  reason: string | null;
}

export interface DataMartVerifyResponse {
  status: 'success' | 'error' | 'unavailable';
  summary?: {
    total: number;
    accepted: number;
    rejected: number;
  };
  results?: DataMartVerifyResult[];
  error?: string;
  cached?: boolean;
}

export interface DataMartPurchaseParams {
  phoneNumber: string;
  network: MobileNetwork;
  capacityGb: number | string;
  idempotencyKey: string;
  bundleCategory?: 'data' | 'mashup';
  comboCost?: number;
  reference?: string;
  planCode?: string;
}

export interface MashupPackageSpec {
  comboCost: number;
  price: number;
  title: string;
  mb: number;
  capacity: number;
  onnetMins: number;
  offnetMins: number;
  sms: number;
  validityDays: number;
}

export interface MashupCatalogueResponse {
  success: boolean;
  enabled: boolean;
  open: boolean;
  pricingTier?: string;
  packages: MashupPackageSpec[];
  errorCode?: string;
  error?: string;
}

export interface DataMartPurchaseResponse {
  success: boolean;
  status: 'DELIVERED' | 'PROCESSING' | 'PENDING' | 'FAILED' | 'REQUEST_IN_PROGRESS';
  orderReference?: string;
  alternateReferences?: string[];
  rawResponse?: any;
  error?: string;
  statusCode?: number;
}

export interface DataMartOrderStatusResponse {
  success: boolean;
  status: 'DELIVERED' | 'PROCESSING' | 'PENDING' | 'FAILED' | 'UNKNOWN';
  orderReference: string;
  rawResponse?: any;
  error?: string;
}

// Persistent verified-number store (90-day TTL for accepted MTN Up2U numbers; 15-min TTL for explicit rejections)
const verificationCache = new Map<string, { result: DataMartVerifyResult; timestamp: number; expiresAtMs: number; source: 'live_gateway' | 'order_verified' }>();
const persistentVerifiedStore = new Map<string, VerifiedNumberRecord>();
const ACCEPTED_VERIFIED_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const REJECTED_CACHE_TTL_MS = 15 * 60 * 1000;
let verifiedPersistHook: ((records: VerifiedNumberRecord[]) => void) | null = null;

export function registerVerifiedNumberPersistHook(hook: (records: VerifiedNumberRecord[]) => void) {
  verifiedPersistHook = hook;
}

export function seedVerifiedNumbersStore(records: VerifiedNumberRecord[]) {
  if (!Array.isArray(records)) return;
  const now = Date.now();
  for (const rec of records) {
    const norm = normalizeGhanaPhoneNumber(String(rec?.normalizedNumber || ''));
    if (!/^0[235][0-9]{8}$/.test(norm) || !rec?.accepted) continue;
    const expiresMs = rec.expiresAt ? new Date(rec.expiresAt).getTime() : now + ACCEPTED_VERIFIED_TTL_MS;
    if (!Number.isFinite(expiresMs) || expiresMs <= now) continue;

    const existing = persistentVerifiedStore.get(norm);
    const verifiedTs = rec.verifiedAt ? new Date(rec.verifiedAt).getTime() : now;
    const existingTs = existing?.verifiedAt ? new Date(existing.verifiedAt).getTime() : 0;
    if (!existing || verifiedTs >= existingTs) {
      persistentVerifiedStore.set(norm, {
        ...rec,
        normalizedNumber: norm,
        network: 'MTN',
        accepted: true
      });
    }

    verificationCache.set(norm, {
      result: {
        number: norm,
        normalized: norm,
        accepted: true,
        reason: null
      },
      timestamp: Number.isFinite(verifiedTs) ? verifiedTs : now,
      expiresAtMs: expiresMs,
      source: rec.source || 'live_gateway'
    });
  }
}

export function getVerifiedNumbersSnapshot(): VerifiedNumberRecord[] {
  return Array.from(persistentVerifiedStore.values());
}

function persistAcceptedResults(results: DataMartVerifyResult[]) {
  const now = Date.now();
  const verifiedAt = new Date(now).toISOString();
  const expiresAt = new Date(now + ACCEPTED_VERIFIED_TTL_MS).toISOString();
  const updated: VerifiedNumberRecord[] = [];

  for (const r of results) {
    if (!r.accepted) continue;
    const norm = normalizeGhanaPhoneNumber(r.normalized || r.number);
    if (!/^0[235][0-9]{8}$/.test(norm)) continue;
    const prev = persistentVerifiedStore.get(norm);
    const rec: VerifiedNumberRecord = {
      normalizedNumber: norm,
      network: 'MTN',
      accepted: true,
      source: 'live_gateway',
      verifiedAt,
      expiresAt,
      lastUsedAt: verifiedAt,
      hitCount: (prev?.hitCount || 0) + 1
    };
    persistentVerifiedStore.set(norm, rec);
    updated.push(rec);
  }

  if (updated.length > 0 && verifiedPersistHook) {
    try {
      verifiedPersistHook(updated);
    } catch (e) {
      console.warn('[BundleBay] Verified numbers persist hook error:', e);
    }
  }
}

export function sanitizeGatewayText(text?: string | null): string {
  if (!text) return '';
  return String(text)
    .replace(/https?:\/\/[^\s]*datamart[^\s]*/gi, 'carrier gateway')
    .replace(/api\.datamartgh\.shop/gi, 'carrier gateway')
    .replace(/datamart\s*ghana/gi, 'carrier network')
    .replace(/datamart(?:gh)?(?:\.shop|\.store|\.site)?/gi, 'carrier gateway');
}

// Rate-limiting tracker: 10 requests per 60 seconds
const requestTimestamps: number[] = [];
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;

function checkRateLimit(): boolean {
  const now = Date.now();
  // Clear timestamps older than 60s
  while (requestTimestamps.length > 0 && requestTimestamps[0] < now - RATE_LIMIT_WINDOW_MS) {
    requestTimestamps.shift();
  }
  if (requestTimestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    return false; // Rate limit reached
  }
  requestTimestamps.push(now);
  return true;
}

// Deduplicate concurrent identical single-number checks so rapid UI clicks share one upstream fetch
const inFlightVerifyCalls = new Map<string, Promise<DataMartVerifyResponse>>();

// Serialize live verify-number upstream HTTP requests with minimal spacing
let verifyQueueTail: Promise<void> = Promise.resolve();
let lastVerifyRequestAt = 0;
const MIN_VERIFY_SPACING_MS = 150;

async function runSerializedVerifyCall<T>(fn: () => Promise<T>): Promise<T> {
  const prev = verifyQueueTail;
  let release!: () => void;
  verifyQueueTail = new Promise<void>(resolve => {
    release = resolve;
  });
  await prev;
  try {
    const elapsed = Date.now() - lastVerifyRequestAt;
    if (lastVerifyRequestAt > 0 && elapsed < MIN_VERIFY_SPACING_MS) {
      await new Promise(resolve => setTimeout(resolve, MIN_VERIFY_SPACING_MS - elapsed));
    }
    lastVerifyRequestAt = Date.now();
    return await fn();
  } finally {
    release();
  }
}

/**
 * Normalizes any Ghanaian mobile number to standard local 10-digit format (e.g. 0244100459)
 */
export function normalizeGhanaPhoneNumber(rawInput: string): string {
  let clean = rawInput.replace(/[\s\-()]/g, '');
  if (clean.startsWith('+233')) {
    clean = '0' + clean.slice(4);
  } else if (clean.startsWith('233')) {
    clean = '0' + clean.slice(3);
  }
  return clean;
}

/**
 * Maps BundleBay network enum to DataMartGH network code
 */
export function getDatamartNetworkCode(network: MobileNetwork): 'YELLO' | 'TELECEL' | 'AT_PREMIUM' {
  switch (network) {
    case 'MTN':
      return 'YELLO';
    case 'Telecel':
      return 'TELECEL';
    case 'AT':
      return 'AT_PREMIUM';
    default:
      return 'YELLO';
  }
}

/**
 * Section 2 & 3: MTN Up2U Number Verification
 * Endpoint: POST https://api.datamartgh.shop/api/developer/verify-number/bulk
 * Respects 10 req/min and 100 numbers/req limits.
 */
function getDeveloperBaseUrl(): string {
  let url = (process.env.DATAMART_DEVELOPER_BASE_URL || '').trim();
  if (!url || url.toLowerCase() === 'datamartgh.shop') {
    return 'https://api.datamartgh.shop/api/developer';
  }
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  if (!url.includes('/api/developer')) {
    url = url.replace(/\/+$/, '') + '/api/developer';
  }
  return url;
}

function getPurchaseUrl(): string {
  let url = (process.env.DATAMART_PURCHASE_URL || '').trim();
  const lower = url.toLowerCase();
  if (
    !url ||
    lower === 'datamartgh.shop' ||
    lower.endsWith('/api/purchase') ||
    lower.includes('www.datamartgh.shop') ||
    lower.includes('/mtnup2u')
  ) {
    return 'https://api.datamartgh.shop/api/developer/purchase';
  }
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  if (!url.includes('/api/developer/purchase')) {
    url = url.replace(/\/+$/, '') + '/api/developer/purchase';
  }
  return url;
}

function isTransientUnavailableReason(reason: string | null | undefined): boolean {
  if (!reason) return false;
  const lower = reason.toLowerCase();
  return lower === 'check_unavailable' || lower.includes('unavailable') || lower.includes('timeout') || lower.includes('busy');
}

export async function verifyMtnNumbersBulk(
  rawNumbers: string[],
  isTestMode?: boolean,
  options?: { forceRefresh?: boolean; maxWaitMs?: number }
): Promise<DataMartVerifyResponse> {
  const apiKey = process.env.DATAMART_API_KEY;
  const baseUrl = getDeveloperBaseUrl();
  const isTest = Boolean(isTestMode || process.env.NODE_ENV === 'test' || process.env.TEST_MODE === 'true');
  const forceRefresh = Boolean(options?.forceRefresh);

  // Normalize and deduplicate numbers while preserving order
  const normalizedList: string[] = Array.from(
    new Set(
      rawNumbers
        .map(n => normalizeGhanaPhoneNumber(n))
        .filter(n => /^0[235][0-9]{8}$/.test(n))
    )
  );

  if (normalizedList.length === 0) {
    return {
      status: 'error',
      error: 'No valid 10-digit Ghanaian mobile numbers provided for verification.'
    };
  }

  // Section 10: In test environment, provide deterministic sandbox handling
  if (isTest) {
    const results: DataMartVerifyResult[] = normalizedList.map(num => {
      if (num === '0559233850') {
        return {
          number: num,
          normalized: num,
          accepted: false,
          reason: 'The beneficiary phone number 0559233850 is not allowed.'
        };
      }
      if (num === '0240000000') {
        return {
          number: num,
          normalized: num,
          accepted: false,
          reason: 'Number is barred from receiving MTN Up2U flexi data.'
        };
      }
      return {
        number: num,
        normalized: num,
        accepted: true,
        reason: null
      };
    });
    return {
      status: 'success',
      summary: {
        total: results.length,
        accepted: results.filter(r => r.accepted).length,
        rejected: results.filter(r => !r.accepted).length
      },
      results
    };
  }

  // Verify API Key presence
  if (!apiKey || apiKey === 'MY_DATAMART_KEY' || apiKey.trim() === '') {
    // Live mode without key: honest unavailable state. Never automatically approve!
    return {
      status: 'unavailable',
      error: 'Carrier verification service is not configured on the server. Recipient eligibility check is unavailable.'
    };
  }

  // Check persistent verified-number cache first (works for both single & bulk verification in < 1ms)
  const resolvedMap = new Map<string, DataMartVerifyResult>();
  const uncachedList: string[] = [];
  const now = Date.now();

  if (!forceRefresh) {
    for (const num of normalizedList) {
      const cachedEntry = verificationCache.get(num);
      if (cachedEntry && now < cachedEntry.expiresAtMs) {
        resolvedMap.set(num, cachedEntry.result);
        const storedRec = persistentVerifiedStore.get(num);
        if (storedRec && cachedEntry.result.accepted) {
          storedRec.hitCount = (storedRec.hitCount || 0) + 1;
          storedRec.lastUsedAt = new Date(now).toISOString();
        }
      } else {
        uncachedList.push(num);
      }
    }
  } else {
    uncachedList.push(...normalizedList);
  }

  if (uncachedList.length === 0) {
    const orderedResults = normalizedList.map(n => resolvedMap.get(n)!).filter(Boolean);
    return {
      status: 'success',
      cached: true,
      summary: {
        total: orderedResults.length,
        accepted: orderedResults.filter(r => r.accepted).length,
        rejected: orderedResults.filter(r => !r.accepted).length
      },
      results: orderedResults
    };
  }

  // Coalesce concurrent single-number live verification calls for the exact same phone number
  const singleUncachedKey = !forceRefresh && uncachedList.length === 1 && normalizedList.length === 1
    ? uncachedList[0]
    : null;
  if (singleUncachedKey) {
    const activePromise = inFlightVerifyCalls.get(singleUncachedKey);
    if (activePromise) {
      return activePromise;
    }
  }

  const startTime = Date.now();
  const isInteractiveBatch = normalizedList.length <= 3;
  const totalBudgetMs = options?.maxWaitMs ?? (isInteractiveBatch ? 12500 : 18000);
  const remainingBudgetMs = () => Math.max(0, totalBudgetMs - (Date.now() - startTime));

  const runLiveVerification = async (): Promise<DataMartVerifyResponse> => {
    const queryChunk = async (chunkNumbers: string[], perAttemptMaxMs: number): Promise<{
      ok: boolean;
      results?: DataMartVerifyResult[];
      error?: string;
      retryable?: boolean;
      elapsedMs: number;
    }> => {
      return runSerializedVerifyCall(async () => {
        const callStarted = Date.now();
        if (!checkRateLimit()) {
          return {
            ok: false,
            retryable: true,
            elapsedMs: Date.now() - callStarted,
            error: 'Carrier verification rate limit reached (10 requests/minute). Please wait a moment and try again.'
          };
        }

        const timeoutMs = Math.max(1500, Math.min(perAttemptMaxMs, isInteractiveBatch ? 7000 : 10000));
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);

        try {
          const response = await fetch(`${baseUrl}/verify-number/bulk`, {
            method: 'POST',
            headers: {
              'X-API-Key': apiKey,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              numbers: chunkNumbers.slice(0, 100)
            }),
            signal: controller.signal
          });

          clearTimeout(timeout);
          const elapsedMs = Date.now() - callStarted;

          if (!response.ok) {
            const errText = await response.text();
            let parsedErr: any = null;
            try { parsedErr = JSON.parse(errText); } catch {}
            const retryable = response.status === 429 || response.status >= 500;
            return {
              ok: false,
              retryable,
              elapsedMs,
              error: sanitizeGatewayText(parsedErr?.message || parsedErr?.error) || `Carrier verification gateway responded with status ${response.status}.`
            };
          }

          const data: any = await response.json();
          const rawResults: DataMartVerifyResult[] = Array.isArray(data?.results)
            ? data.results
            : Array.isArray(data?.data?.results)
            ? data.data.results
            : [];

          const normalizedResults: DataMartVerifyResult[] = rawResults.map(r => {
            const norm = normalizeGhanaPhoneNumber(String(r.normalized || r.number || ''));
            return {
              number: String(r.number || norm),
              normalized: norm,
              accepted: Boolean(r.accepted),
              reason: r.reason ? sanitizeGatewayText(r.reason) : null
            };
          });

          return { ok: true, results: normalizedResults, elapsedMs };
        } catch (err: any) {
          clearTimeout(timeout);
          const elapsedMs = Date.now() - callStarted;
          console.error('Carrier verify-number API call error:', err);
          return {
            ok: false,
            retryable: true,
            elapsedMs,
            error: err.name === 'AbortError'
              ? `Carrier eligibility verification exceeded ${Math.round(timeoutMs / 1000)}s limit. Please retry.`
              : `Network error connecting to carrier verification gateway: ${err.message}`
          };
        }
      });
    };

    const chunkSize = uncachedList.length <= 5 ? uncachedList.length : Math.min(10, Math.ceil(uncachedList.length / 2));
    const chunks: string[][] = [];
    for (let i = 0; i < uncachedList.length; i += chunkSize) {
      chunks.push(uncachedList.slice(i, i + chunkSize));
    }

    const unavailableToRetry = new Set<string>();
    const newlyAccepted: DataMartVerifyResult[] = [];

    for (const chunk of chunks) {
      const budgetLeft = remainingBudgetMs();
      if (budgetLeft < 900) {
        return {
          status: 'unavailable',
          error: 'Carrier eligibility verification took too long. Please tap Retry.'
        };
      }

      const firstAttemptCap = isInteractiveBatch ? Math.min(budgetLeft - 150, 7000) : Math.min(budgetLeft - 150, 10000);
      let chunkRes = await queryChunk(chunk, firstAttemptCap);
      // Automatically retry within remaining interactive budget (~7s first attempt -> auto-retry inside 12.5s window)
      if (!chunkRes.ok && chunkRes.retryable && remainingBudgetMs() >= 1800) {
        await new Promise(resolve => setTimeout(resolve, 200));
        chunkRes = await queryChunk(chunk, remainingBudgetMs() - 150);
      }

      if (!chunkRes.ok || !chunkRes.results) {
        return {
          status: 'unavailable',
          error: chunkRes.error || 'Carrier verification gateway is temporarily unavailable. Please retry.'
        };
      }

      for (const r of chunkRes.results) {
        const key = r.normalized;
        if (!key) continue;
        if (!r.accepted && isTransientUnavailableReason(r.reason)) {
          unavailableToRetry.add(key);
          resolvedMap.set(key, r);
        } else {
          resolvedMap.set(key, r);
          const verifiedNow = Date.now();
          verificationCache.set(key, {
            result: r,
            timestamp: verifiedNow,
            expiresAtMs: verifiedNow + (r.accepted ? ACCEPTED_VERIFIED_TTL_MS : REJECTED_CACHE_TTL_MS),
            source: 'live_gateway'
          });
          if (r.accepted) newlyAccepted.push(r);
        }
      }

      for (const reqNum of chunk) {
        if (!resolvedMap.has(reqNum)) {
          unavailableToRetry.add(reqNum);
        }
      }
    }

    // Only run one fast fallback retry for transient "check_unavailable" if enough budget remains (<5s safe)
    const pendingRetry = Array.from(unavailableToRetry);
    if (pendingRetry.length > 0 && pendingRetry.length <= 10 && remainingBudgetMs() >= 1800) {
      await new Promise(resolve => setTimeout(resolve, 250));
      const retryRes = await queryChunk(pendingRetry, remainingBudgetMs() - 150);
      if (retryRes.ok && retryRes.results) {
        for (const r of retryRes.results) {
          const key = r.normalized;
          if (!key) continue;
          resolvedMap.set(key, r);
          if (r.accepted || !isTransientUnavailableReason(r.reason)) {
            unavailableToRetry.delete(key);
            const verifiedNow = Date.now();
            verificationCache.set(key, {
              result: r,
              timestamp: verifiedNow,
              expiresAtMs: verifiedNow + (r.accepted ? ACCEPTED_VERIFIED_TTL_MS : REJECTED_CACHE_TTL_MS),
              source: 'live_gateway'
            });
            if (r.accepted) newlyAccepted.push(r);
          }
        }
      }
    }

    if (newlyAccepted.length > 0) {
      persistAcceptedResults(newlyAccepted);
    }

    const finalResults = normalizedList
      .map(n => resolvedMap.get(n))
      .filter((r): r is DataMartVerifyResult => Boolean(r));

    if (finalResults.length === 0) {
      return {
        status: 'unavailable',
        error: 'Carrier verification gateway returned an empty result set. Please retry.'
      };
    }

    return {
      status: 'success',
      summary: {
        total: finalResults.length,
        accepted: finalResults.filter(r => r.accepted).length,
        rejected: finalResults.filter(r => !r.accepted).length
      },
      results: finalResults
    };
  };

  if (singleUncachedKey) {
    const p = runLiveVerification().finally(() => {
      inFlightVerifyCalls.delete(singleUncachedKey);
    });
    inFlightVerifyCalls.set(singleUncachedKey, p);
    return p;
  }

  return runLiveVerification();
}

/**
 * Section 4 & 5: Real Purchase Integration with Idempotency
 * Endpoint: POST https://api.datamartgh.shop/api/purchase
 * Headers:
 * - X-API-Key: DATAMART_API_KEY
 * - Content-Type: application/json
 * - X-Idempotency-Key: UNIQUE_PURCHASE_KEY
 */
// Sandbox store for idempotency testing in test mode
const sandboxPurchases = new Map<string, DataMartPurchaseResponse>();

/**
 * MTN MashUp Catalogue (Official API: GET /api/developer/mashup/packages)
 * Falls back cleanly to public MTN_COMBO pricing tiers from /api/developer/data-packages
 */
export async function fetchMashupCatalogue(): Promise<MashupCatalogueResponse> {
  const apiKey = process.env.DATAMART_API_KEY;
  const baseUrl = getDeveloperBaseUrl();

  if (apiKey && apiKey !== 'MY_DATAMART_KEY' && apiKey.trim() !== '') {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(`${baseUrl}/mashup/packages`, {
        method: 'GET',
        headers: {
          'X-API-Key': apiKey,
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });
      clearTimeout(timeout);
      const json: any = await res.json().catch(() => ({}));

      if (res.status === 403 || json?.code === 'MASHUP_NOT_ENABLED' || json?.error === 'MASHUP_NOT_ENABLED') {
        return {
          success: false,
          enabled: false,
          open: false,
          packages: [],
          errorCode: 'MASHUP_NOT_ENABLED',
          error: 'MTN MashUp is not yet enabled on this carrier API account. Ask carrier support to activate MashUp access.'
        };
      }

      if (res.ok && Array.isArray(json?.data)) {
        return {
          success: true,
          enabled: true,
          open: json.open !== false,
          pricingTier: String(json.pricingTier || 'official'),
          packages: json.data.map((item: any) => ({
            comboCost: Number(item.comboCost || 0),
            price: Number(item.price || item.comboCost || 0),
            title: String(item.title || `MTN MashUp ₵${item.price || item.comboCost}`),
            mb: Number(item.mb || 0),
            capacity: Number(item.capacity || (item.mb ? Number((item.mb / 1024).toFixed(2)) : 0)),
            onnetMins: Number(item.onnetMins || 0),
            offnetMins: Number(item.offnetMins || 0),
            sms: Number(item.sms || 0),
            validityDays: Number(item.validityDays || 30)
          }))
        };
      }

      return {
        success: false,
        enabled: res.status !== 403,
        open: false,
        packages: [],
        errorCode: String(json?.code || res.status),
        error: sanitizeGatewayText(json?.message || json?.error) || `MashUp catalogue responded with HTTP ${res.status}`
      };
    } catch (err: any) {
      return {
        success: false,
        enabled: true,
        open: false,
        packages: [],
        error: err?.name === 'AbortError' ? 'Carrier MashUp catalogue timed out.' : sanitizeGatewayText(err?.message)
      };
    }
  }

  // Without API key: read public MTN_COMBO tiers from /data-packages so pricing aligns
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(`${baseUrl}/data-packages?network=MTN_COMBO`, {
      method: 'GET',
      signal: controller.signal
    });
    clearTimeout(timeout);
    const json: any = await res.json().catch(() => ({}));
    const list: any[] = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.MTN_COMBO) ? json.data.MTN_COMBO : [];
    return {
      success: res.ok && list.length > 0,
      enabled: true,
      open: true,
      pricingTier: String(json?.pricingTier || 'reseller'),
      packages: list.map((item: any) => ({
        comboCost: Number(item.capacity || 0),
        price: Number(item.price || item.capacity || 0),
        title: `MTN MashUp ₵${item.price || item.capacity}`,
        mb: Number(item.mb || 0),
        capacity: Number(item.capacity || 0),
        onnetMins: 0,
        offnetMins: 0,
        sms: 0,
        validityDays: 30
      }))
    };
  } catch {
    return {
      success: false,
      enabled: false,
      open: false,
      packages: [],
      error: 'Could not reach carrier package catalogue.'
    };
  }
}

/**
 * MTN MashUp Purchase Integration (Official API: POST /api/developer/mashup/purchase)
 * Payload: { phoneNumber, comboCost, ref }
 */
export async function executeMashupPurchase(
  params: {
    phoneNumber: string;
    comboCost: number;
    reference: string;
    idempotencyKey: string;
  },
  isTestMode?: boolean
): Promise<DataMartPurchaseResponse> {
  const apiKey = process.env.DATAMART_API_KEY;
  const baseUrl = getDeveloperBaseUrl();
  const isTest = Boolean(isTestMode || process.env.NODE_ENV === 'test' || process.env.TEST_MODE === 'true');
  const normalizedPhone = normalizeGhanaPhoneNumber(params.phoneNumber);
  const comboCost = Number(params.comboCost);
  const ref = String(params.reference || params.idempotencyKey).trim();

  if (isTest) {
    if (sandboxPurchases.has(params.idempotencyKey)) {
      return sandboxPurchases.get(params.idempotencyKey)!;
    }
    const testRef = ref || `MASHUP_TEST_${Date.now()}`;
    const result: DataMartPurchaseResponse = {
      success: true,
      status: 'PENDING',
      orderReference: testRef,
      statusCode: 200,
      rawResponse: {
        status: 'success',
        data: {
          orderId: testRef,
          reference: testRef,
          phoneNumber: normalizedPhone,
          network: 'MTN_COMBO',
          orderStatus: 'pending',
          comboCost
        }
      }
    };
    sandboxPurchases.set(params.idempotencyKey, result);
    return result;
  }

  if (!apiKey || apiKey === 'MY_DATAMART_KEY' || apiKey.trim() === '') {
    return {
      success: false,
      status: 'FAILED',
      error: 'Carrier dispatch service is not configured on server. Live MashUp purchase cannot be executed.'
    };
  }

  if (!Number.isFinite(comboCost) || comboCost <= 0) {
    return {
      success: false,
      status: 'FAILED',
      error: 'Invalid MTN MashUp comboCost package value.'
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14000);

    const response = await fetch(`${baseUrl}/mashup/purchase`, {
      method: 'POST',
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': params.idempotencyKey
      },
      body: JSON.stringify({
        phoneNumber: normalizedPhone,
        comboCost,
        ref
      }),
      signal: controller.signal
    });
    clearTimeout(timeout);

    const statusCode = response.status;
    const rawText = await response.text();
    let data: any = {};
    try { data = JSON.parse(rawText); } catch {}

    const errCode = String(data?.code || data?.error || '').toUpperCase();
    if (!response.ok || data?.status === 'error') {
      let friendlyMsg = sanitizeGatewayText(data?.message || data?.error);
      if (statusCode === 403 || errCode === 'MASHUP_NOT_ENABLED') {
        friendlyMsg = 'MTN MashUp is not yet enabled on the carrier API account. Ask carrier support to enable MashUp access.';
      } else if (statusCode === 503 || errCode === 'MASHUP_UNAVAILABLE') {
        friendlyMsg = 'MTN MashUp lane is currently closed (nothing charged). Please retry later.';
      } else if (errCode === 'UNKNOWN_PACKAGE') {
        friendlyMsg = `MashUp package (comboCost ${comboCost}) was not recognized by carrier catalogue.`;
      } else if (errCode === 'INVALID_PHONE') {
        friendlyMsg = 'Recipient must be a valid 10-digit MTN Ghana phone number.';
      } else if (errCode === 'DUPLICATE_REFERENCE') {
        friendlyMsg = 'Duplicate MashUp order reference detected. Retry with a fresh order reference.';
      } else if (errCode === 'INSUFFICIENT_BALANCE') {
        friendlyMsg = 'Merchant carrier wallet balance is insufficient for MashUp dispatch (nothing charged to carrier).';
      }
      return {
        success: false,
        status: 'FAILED',
        error: friendlyMsg || `MashUp purchase failed (HTTP ${statusCode})`,
        rawResponse: data,
        statusCode
      };
    }

    const inner = data?.data || data;
    const primaryRef = String(inner?.reference || inner?.orderReference || ref || inner?.orderId || '').trim();
    const altRefs = [inner?.orderId, inner?.reference, inner?.orderReference, ref]
      .map(v => String(v || '').trim())
      .filter(v => v && v !== primaryRef);

    const rawState = String(inner?.orderStatus || inner?.status || 'pending').trim().toUpperCase();
    const mappedStatus: DataMartPurchaseResponse['status'] =
      ['DELIVERED', 'COMPLETED', 'SUCCESSFUL', 'FULFILLED'].includes(rawState)
        ? 'DELIVERED'
        : ['PENDING', 'QUEUED'].includes(rawState)
        ? 'PENDING'
        : 'PROCESSING';

    return {
      success: true,
      status: mappedStatus,
      orderReference: primaryRef,
      alternateReferences: altRefs,
      rawResponse: data,
      statusCode
    };
  } catch (err: any) {
    console.error('Carrier mashup/purchase call exception:', err);
    return {
      success: false,
      status: 'FAILED',
      error: err.name === 'AbortError'
        ? 'MashUp purchase submission timed out. Check order status before retrying.'
        : `Network connection to MashUp gateway failed: ${sanitizeGatewayText(err?.message)}`
    };
  }
}

export async function executeDataMartPurchase(
  params: DataMartPurchaseParams,
  isTestMode?: boolean
): Promise<DataMartPurchaseResponse> {
  const isMashup =
    params.bundleCategory === 'mashup' ||
    (Number.isFinite(Number(params.comboCost)) && Number(params.comboCost) > 0) ||
    /^MTN_(COMBO|MASHUP)/i.test(String(params.planCode || ''));

  if (isMashup) {
    const resolvedComboCost = Number(params.comboCost) || Number(params.capacityGb) || 10;
    return executeMashupPurchase(
      {
        phoneNumber: params.phoneNumber,
        comboCost: resolvedComboCost,
        reference: params.reference || params.idempotencyKey,
        idempotencyKey: params.idempotencyKey
      },
      isTestMode
    );
  }

  const apiKey = process.env.DATAMART_API_KEY;
  const purchaseUrl = getPurchaseUrl();
  const isTest = Boolean(isTestMode || process.env.NODE_ENV === 'test' || process.env.TEST_MODE === 'true');

  // Section 10: In test mode, provide deterministic sandbox handling for all 12 criteria
  if (isTest) {
    // Check idempotency replay: same key within 24h returns original response
    if (sandboxPurchases.has(params.idempotencyKey)) {
      return sandboxPurchases.get(params.idempotencyKey)!;
    }

    if (params.idempotencyKey.includes('timeout-test')) {
      return {
        success: false,
        status: 'FAILED',
        error: 'Purchase submission timed out. Do not submit duplicate; use order tracking to reconcile.'
      };
    }

    if (params.idempotencyKey.includes('progress-test')) {
      const res: DataMartPurchaseResponse = {
        success: true,
        status: 'REQUEST_IN_PROGRESS',
        orderReference: `CARRIER_PROG_${Date.now()}`,
        statusCode: 409
      };
      sandboxPurchases.set(params.idempotencyKey, res);
      return res;
    }

    if (params.phoneNumber === '0240000000' || params.idempotencyKey.includes('provider-error')) {
      return {
        success: false,
        status: 'FAILED',
        error: 'Provider wallet balance insufficient or recipient barred',
        statusCode: 400
      };
    }

    const testRef = `CARRIER_TEST_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
    const result: DataMartPurchaseResponse = {
      success: true,
      status: 'PROCESSING',
      orderReference: testRef,
      statusCode: 200,
      rawResponse: {
        status: 'PROCESSING',
        orderReference: testRef,
        message: 'Order accepted into carrier dispatch queue'
      }
    };
    sandboxPurchases.set(params.idempotencyKey, result);
    return result;
  }

  if (!apiKey || apiKey === 'MY_DATAMART_KEY' || apiKey.trim() === '') {
    return {
      success: false,
      status: 'FAILED',
      error: 'Carrier dispatch service is not configured on server. Live carrier purchase cannot be executed.'
    };
  }

  const networkCode = getDatamartNetworkCode(params.network);
  const normalizedPhone = normalizeGhanaPhoneNumber(params.phoneNumber);

  const payload = {
    phoneNumber: normalizedPhone,
    network: networkCode,
    capacity: String(params.capacityGb),
    gateway: 'wallet'
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const response = await fetch(purchaseUrl, {
      method: 'POST',
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': params.idempotencyKey
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    clearTimeout(timeout);

    const statusCode = response.status;
    const rawText = await response.text();
    let data: any = {};
    try { data = JSON.parse(rawText); } catch {}

    const unwrapDataMartPayload = (payload: any): any => {
      let curr = payload;
      for (let depth = 0; depth < 3; depth++) {
        if (!curr || typeof curr !== 'object') break;
        const next =
          (curr.order && typeof curr.order === 'object' && !Array.isArray(curr.order) && curr.order) ||
          (curr.purchase && typeof curr.purchase === 'object' && !Array.isArray(curr.purchase) && curr.purchase) ||
          (curr.transaction && typeof curr.transaction === 'object' && !Array.isArray(curr.transaction) && curr.transaction) ||
          (curr.data && typeof curr.data === 'object' && !Array.isArray(curr.data) && curr.data) ||
          (Array.isArray(curr.data) && curr.data[0] && typeof curr.data[0] === 'object' && curr.data[0]) ||
          (curr.result && typeof curr.result === 'object' && !Array.isArray(curr.result) && curr.result) ||
          null;
        if (!next || next === curr) break;
        curr = next;
      }
      return curr;
    };

    const extractOrderRefs = (payload: any): { primary?: string; alternates: string[] } => {
      const inner = unwrapDataMartPayload(payload);
      const mid =
        (payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data) && payload.data) ||
        payload;
      const orderedKeys = [
        'orderReference',
        'order_reference',
        'orderRef',
        'order_ref',
        'trackingReference',
        'trackingId',
        'tracking_id',
        'orderId',
        'order_id',
        'purchaseId',
        'purchase_id',
        'geonetechReference',
        'transactionReference',
        'reference',
        'transactionId',
        '_id',
        'id'
      ];
      const candidates: string[] = [];
      for (const obj of [inner, mid, payload]) {
        if (!obj || typeof obj !== 'object') continue;
        for (const k of orderedKeys) {
          const val = obj[k];
          if (typeof val === 'string' && val.trim()) {
            const clean = val.trim();
            if (!candidates.includes(clean)) candidates.push(clean);
          }
        }
      }
      // Prefer a real order reference (not TRX- wallet ref) as primary if both exist
      const nonTrx = candidates.find(c => !/^TRX-/i.test(c));
      const primary = nonTrx || candidates[0];
      const alternates = candidates.filter(c => c !== primary);
      return { primary, alternates };
    };

    // Section 5: Handle 409 REQUEST_IN_PROGRESS
    if (statusCode === 409 || data.status === 'REQUEST_IN_PROGRESS') {
      const refs = extractOrderRefs(data);
      return {
        success: true,
        status: 'REQUEST_IN_PROGRESS',
        orderReference: refs.primary,
        alternateReferences: refs.alternates,
        rawResponse: data,
        statusCode
      };
    }

    if (!response.ok) {
      return {
        success: false,
        status: 'FAILED',
        error: sanitizeGatewayText(data.message || data.error) || `Carrier gateway purchase failed (HTTP ${statusCode})`,
        rawResponse: data,
        statusCode
      };
    }

    // Success response parsing (supports flat and multi-level nested payloads)
    const inner = unwrapDataMartPayload(data);
    const refs = extractOrderRefs(data);

    const rawProviderState = String(
      inner?.deliveryStatus ||
        inner?.delivery_status ||
        inner?.orderStatus ||
        inner?.order_status ||
        inner?.fulfillmentStatus ||
        inner?.fulfillment_status ||
        inner?.deliveryState ||
        inner?.orderState ||
        inner?.state ||
        (inner !== data ? inner?.status : '') ||
        data.orderStatus ||
        data.deliveryStatus ||
        (inner === data ? data.status : '') ||
        'PROCESSING'
    )
      .trim()
      .toUpperCase();

    const isImmediatelyDelivered =
      inner?.delivered === true ||
      inner?.isDelivered === true ||
      inner?.completed === true ||
      inner?.isCompleted === true ||
      ['DELIVERED', 'COMPLETED', 'COMPLETE', 'SUCCESSFUL', 'FULFILLED', 'SENT', 'DONE', 'DISPENSED'].includes(rawProviderState) ||
      (inner === data && rawProviderState === 'SUCCESS' && Boolean(inner?.deliveredAt || inner?.completedAt));

    return {
      success: true,
      status: isImmediatelyDelivered ? 'DELIVERED' : 'PROCESSING',
      orderReference: refs.primary,
      alternateReferences: refs.alternates,
      rawResponse: data,
      statusCode
    };
  } catch (err: any) {
    console.error('Carrier purchase call exception:', err);
    return {
      success: false,
      status: 'FAILED',
      error: err.name === 'AbortError'
        ? 'Purchase submission timed out. Do not submit duplicate; use order tracking to reconcile.'
        : `Network connection to purchase gateway failed: ${err.message}`
    };
  }
}

export interface TrackOrderContext {
  alternateReferences?: string[];
  phoneNumber?: string;
  network?: MobileNetwork;
  capacityGb?: number | string;
  createdAt?: string;
}

/**
 * Section 6: Order Status Tracking
 * Endpoint: GET https://api.datamartgh.shop/api/developer/order-status/{orderReference}
 */
export async function trackDataMartOrderStatus(
  orderReference: string,
  isTestMode?: boolean,
  context?: TrackOrderContext
): Promise<DataMartOrderStatusResponse> {
  const apiKey = process.env.DATAMART_API_KEY;
  const baseUrl = getDeveloperBaseUrl();
  const isTest = Boolean(isTestMode || process.env.NODE_ENV === 'test' || process.env.TEST_MODE === 'true');

  // Section 10: In test mode, support status checks
  if (isTest) {
    if (orderReference.includes('DELIVERED')) {
      return {
        success: true,
        status: 'DELIVERED',
        orderReference,
        rawResponse: { status: 'DELIVERED', deliveryTime: new Date().toISOString() }
      };
    }
    if (orderReference.includes('FAIL')) {
      return {
        success: true,
        status: 'FAILED',
        orderReference,
        error: 'Carrier rejected transaction due to network timeout'
      };
    }
    return {
      success: true,
      status: 'PROCESSING',
      orderReference,
      rawResponse: { status: 'PROCESSING', queuePosition: 3 }
    };
  }

  if (!apiKey || apiKey === 'MY_DATAMART_KEY' || !orderReference) {
    return {
      success: false,
      status: 'UNKNOWN',
      orderReference,
      error: 'API key or order reference missing for provider status check.'
    };
  }

  const candidateRefs = Array.from(
    new Set([orderReference, ...(context?.alternateReferences || [])].map(s => String(s || '').trim()).filter(Boolean))
  );

  const unwrapStatusPayload = (payload: any): any => {
    let curr = payload;
    for (let depth = 0; depth < 3; depth++) {
      if (!curr || typeof curr !== 'object') break;
      const next =
        (curr.order && typeof curr.order === 'object' && !Array.isArray(curr.order) && curr.order) ||
        (curr.purchase && typeof curr.purchase === 'object' && !Array.isArray(curr.purchase) && curr.purchase) ||
        (curr.transaction && typeof curr.transaction === 'object' && !Array.isArray(curr.transaction) && curr.transaction) ||
        (curr.data && typeof curr.data === 'object' && !Array.isArray(curr.data) && curr.data) ||
        (Array.isArray(curr.data) && curr.data[0] && typeof curr.data[0] === 'object' && curr.data[0]) ||
        (curr.result && typeof curr.result === 'object' && !Array.isArray(curr.result) && curr.result) ||
        null;
      if (!next || next === curr) break;
      curr = next;
    }
    return curr;
  };

  try {
    let resolvedResponse: globalThis.Response | null = null;
    let resolvedRef = orderReference;

    for (const ref of candidateRefs) {
      const candidateUrls = [
        `${baseUrl}/order-status/${encodeURIComponent(ref)}`,
        `${baseUrl}/orders/${encodeURIComponent(ref)}`,
        `${baseUrl}/order-status?orderReference=${encodeURIComponent(ref)}`
      ];
      for (const url of candidateUrls) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);
        try {
          const res = await fetch(url, {
            method: 'GET',
            headers: {
              'X-API-Key': apiKey,
              'Content-Type': 'application/json'
            },
            signal: controller.signal
          });
          clearTimeout(timeout);
          resolvedResponse = res;
          resolvedRef = ref;
          if (res.status !== 404) break;
        } catch (e) {
          clearTimeout(timeout);
          if (ref === candidateRefs[candidateRefs.length - 1] && url === candidateUrls[candidateUrls.length - 1]) {
            throw e;
          }
        }
      }
      if (resolvedResponse && resolvedResponse.ok) break;
    }

    if (!resolvedResponse || !resolvedResponse.ok) {
      // Fallback: check DataMartGH transaction ledger for an explicit carrier refund on this order
      if (context?.phoneNumber && context?.createdAt) {
        try {
          const normPhone = normalizeGhanaPhoneNumber(context.phoneNumber);
          const netCode = context.network ? getDatamartNetworkCode(context.network) : undefined;
          const capNum = Number(String(context.capacityGb || '').replace(/[^0-9.]/g, ''));
          const createdTs = new Date(context.createdAt).getTime();
          const txController = new AbortController();
          const txTimer = setTimeout(() => txController.abort(), 6000);
          const txRes = await fetch(`${baseUrl}/transactions?limit=30`, {
            method: 'GET',
            headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' },
            signal: txController.signal
          });
          clearTimeout(txTimer);
          if (txRes.ok) {
            const txJson: any = await txRes.json();
            const txList: any[] = txJson?.data?.transactions || [];
            const refundMatch = txList.find(t => {
              const tType = String(t?.type || '').toLowerCase();
              if (!tType.includes('refund')) return false;
              const rel = t?.relatedPurchase;
              if (!rel) return false;
              const relPhone = normalizeGhanaPhoneNumber(String(rel.phoneNumber || ''));
              const relNet = String(rel.network || '');
              const relCap = Number(rel.capacity || 0);
              const txTs = t?.createdAt ? new Date(t.createdAt).getTime() : 0;
              return (
                relPhone === normPhone &&
                (!netCode || relNet === netCode) &&
                (!capNum || relCap === capNum) &&
                txTs >= createdTs - 60000
              );
            });
            if (refundMatch) {
              return {
                success: true,
                status: 'FAILED',
                orderReference: resolvedRef,
                error: sanitizeGatewayText(refundMatch.description) || 'Carrier refunded this order.',
                rawResponse: refundMatch
              };
            }
          }
        } catch {
          // Non-fatal fallback
        }
      }

      return {
        success: false,
        status: 'UNKNOWN',
        orderReference: resolvedRef,
        error: `Provider status check returned HTTP ${resolvedResponse ? resolvedResponse.status : 'NO_RESPONSE'}`
      };
    }

    const data: any = await resolvedResponse.json();
    const inner = unwrapStatusPayload(data);
    const hasInnerOrderFields = Boolean(
      inner &&
      inner !== data &&
      (inner.orderReference || inner.reference || inner.phoneNumber || inner.network || inner._id || inner.deliveredAt || inner.completedAt)
    );

    const rawStatus = String(
      inner?.deliveryStatus ||
        inner?.delivery_status ||
        inner?.orderStatus ||
        inner?.order_status ||
        inner?.fulfillmentStatus ||
        inner?.fulfillment_status ||
        inner?.deliveryState ||
        inner?.orderState ||
        inner?.state ||
        inner?.statusText ||
        inner?.transactionStatus ||
        (inner !== data ? inner?.status : '') ||
        data?.orderStatus ||
        data?.deliveryStatus ||
        data?.fulfillmentStatus ||
        (inner === data ? data?.status : '') ||
        ''
    )
      .trim()
      .toUpperCase();

    let status: 'DELIVERED' | 'PROCESSING' | 'PENDING' | 'FAILED' | 'UNKNOWN' = 'UNKNOWN';
    if (
      inner?.delivered === true ||
      inner?.isDelivered === true ||
      inner?.completed === true ||
      inner?.isCompleted === true ||
      ['DELIVERED', 'COMPLETED', 'COMPLETE', 'SUCCESSFUL', 'FULFILLED', 'SENT', 'DONE', 'APPROVED', 'DISPENSED'].includes(rawStatus) ||
      (rawStatus === 'SUCCESS' && (inner === data || hasInnerOrderFields))
    ) {
      status = 'DELIVERED';
    } else if (
      ['PROCESSING', 'IN_PROGRESS', 'IN PROGRESS', 'REQUEST_IN_PROGRESS', 'DISPATCHED', 'SENDING', 'QUEUED_AT_TELCO'].includes(rawStatus)
    ) {
      status = 'PROCESSING';
    } else if (['PENDING', 'QUEUED', 'WAITING', 'INITIATED', 'CREATED'].includes(rawStatus)) {
      status = 'PENDING';
    } else if (
      ['FAILED', 'FAIL', 'REJECTED', 'CANCELLED', 'CANCELED', 'ERROR', 'REVERSED', 'REFUNDED'].includes(rawStatus)
    ) {
      status = 'FAILED';
    }

    return {
      success: true,
      status,
      orderReference: resolvedRef,
      rawResponse: data
    };
  } catch (err: any) {
    console.error('Carrier order-status check error:', err);
    return {
      success: false,
      status: 'UNKNOWN',
      orderReference,
      error: err.message
    };
  }
}
