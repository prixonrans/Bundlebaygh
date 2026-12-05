import express, { Request, Response } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  INITIAL_PRODUCTS,
  CANONICAL_SUPPORTED_BUNDLE_IDS,
  CANONICAL_SUPPORTED_KEYS
} from './src/data/initialProducts';
import {
  DataBundle,
  MobileNetwork,
  OrderRecord,
  TransactionRecord,
  AdminAuditLog,
  AdminInvitation,
  SystemConfiguration,
  UserAccount,
  CustomerRecord,
  AdminPermissions,
  NumberVerificationResult,
  PriceAlert,
  SupportTicket,
  TicketMessage,
  TicketCategory,
  TicketStatus,
  AppNotification,
  VerificationLogEntry,
  PromoCodeRecord,
  PublicPromoSummary,
  SystemHealthReport,
  MomoLookupResult,
  AssistantAction,
  WalletTransactionRecord,
  WalletTransactionType,
  AdminAiRequestNotification,
  AdminAiRequestCategory,
  AdminAiRequestPriority,
  AgentSite,
  AgentCustomerRecord,
  GiftVoucherRecord,
  PersistedAiChatMessage,
  VerifiedNumberRecord,
  DeferredVerificationState,
  ReferralRecord,
  ReferralSummary,
  ReferralMaskedFriend
} from './src/types';
import {
  verifyMtnNumbersBulk,
  executeDataSikaPurchase,
  trackDataSikaOrderStatus,
  fetchDataSikaCatalog,
  fetchDataSikaWallet,
  isDataSikaConfigured,
  normalizeGhanaNumberForGateway,
  sanitizeGatewayText,
  registerVerifiedNumberPersistHook,
  seedVerifiedNumbersStore
} from './src/services/datasika';

const normalizeGhanaPhoneNumber = normalizeGhanaNumberForGateway;
import {
  parseBulkOrderInput,
  ParsedBulkRow
} from './src/lib/bulkParser';
import {
  initFirestoreAdmin,
  getFirestoreHealth,
  markFirestoreHydrated,
  fsCheckConnectivity,
  fsGetCollection,
  fsGetDoc,
  fsSetDoc,
  fsDeleteDoc,
  fsBatchUpsert
} from './src/services/firestoreState';

const SERVER_FILENAME =
  typeof import.meta !== 'undefined' && import.meta.url
    ? fileURLToPath(import.meta.url)
    : typeof __filename !== 'undefined'
    ? __filename
    : path.resolve(process.cwd(), 'server.ts');
const SERVER_DIRNAME =
  typeof __dirname !== 'undefined' ? __dirname : path.dirname(SERVER_FILENAME);

// Resolve project root reliably both when running `tsx server.ts` and `node dist/server.js`
const APP_ROOT =
  path.basename(SERVER_DIRNAME) === 'dist' && fs.existsSync(path.resolve(SERVER_DIRNAME, '..', 'package.json'))
    ? path.resolve(SERVER_DIRNAME, '..')
    : fs.existsSync(path.resolve(SERVER_DIRNAME, 'package.json'))
    ? SERVER_DIRNAME
    : process.cwd();

// Load .env from explicit ENV_FILE, Render Secret Files (/etc/secrets/.env), APP_ROOT, or cwd
const envCandidates = [
  process.env.ENV_FILE ? path.resolve(process.env.ENV_FILE) : '',
  '/etc/secrets/.env',
  path.resolve(APP_ROOT, '.env'),
  path.resolve(process.cwd(), '.env')
].filter(Boolean);

for (const candidate of envCandidates) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate, override: true });
    break;
  }
}

// Optional single-var base64 .env injection for hosts without file upload (e.g. BUNDLEBAY_ENV_B64)
if (process.env.BUNDLEBAY_ENV_B64) {
  try {
    const decodedEnv = Buffer.from(process.env.BUNDLEBAY_ENV_B64.trim(), 'base64').toString('utf-8');
    const parsedEnv = dotenv.parse(decodedEnv);
    for (const [k, v] of Object.entries(parsedEnv)) {
      if (!process.env[k] && v) {
        process.env[k] = v;
      }
    }
  } catch {
    // Ignore malformed BUNDLEBAY_ENV_B64
  }
}

// Safe non-secret defaults so pushed/exported code boots cleanly on any host
if (!process.env.DATASIKA_BASE_URL) {
  process.env.DATASIKA_BASE_URL = 'https://nrsfvhztpzwkadwciizp.supabase.co/functions/v1';
}
if (!process.env.SUPER_ADMIN_EMAIL) {
  process.env.SUPER_ADMIN_EMAIL = 'coverup812@gmail.com';
}

const IS_SERVERLESS = Boolean(
  process.env.BUNDLEBAY_SERVERLESS ||
  process.env.VERCEL ||
  process.env.NETLIFY ||
  process.env.NETLIFY_DEV ||
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.LAMBDA_TASK_ROOT ||
  process.env.FUNCTION_TARGET
);

const DIST_DIR = path.resolve(APP_ROOT, 'dist');
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : IS_SERVERLESS
  ? '/tmp/bundlebay-data'
  : APP_ROOT;

try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
} catch (err) {
  console.warn('[BundleBay] Could not ensure DATA_DIR:', err);
}

// Load Firebase Web config so backend can verify Firebase ID tokens and mirror orders to Firestore
let FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'bundlebay';
let FIREBASE_DATABASE_ID = 'ai-studio-bundlebayx-9cafc797-72a4-4bad-96d6-8b27f681eb48';
let FIREBASE_API_KEY = '';
try {
  const cfgCandidates = [
    path.resolve(APP_ROOT, 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(SERVER_DIRNAME, '..', 'firebase-applet-config.json')
  ];
  const fbCfgPath = cfgCandidates.find(p => fs.existsSync(p));
  if (fbCfgPath) {
    const fbCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf-8'));
    if (fbCfg?.projectId) {
      FIREBASE_PROJECT_ID = String(fbCfg.projectId);
    }
    if (fbCfg?.firestoreDatabaseId) {
      FIREBASE_DATABASE_ID = String(fbCfg.firestoreDatabaseId);
    }
    if (fbCfg?.apiKey) {
      FIREBASE_API_KEY = String(fbCfg.apiKey);
    }
  }
} catch {
  // Fallback to bundlebay
}

function cleanEnvSecret(val?: string | null): string {
  let s = String(val || '').trim();
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

// Normalize env secrets on startup in case hosting dashboards saved wrapping quotes
for (const envKey of [
  'PAYSTACK_PUBLIC_KEY',
  'PAYSTACK_SECRET_KEY',
  'DATASIKA_API_KEY',
  'DATASIKA_BASE_URL',
  'GEMINI_API_KEY',
  'ADMIN_ACCESS_KEY',
  'ADMIN_DEV_PASSWORD',
  'ADMIN_DEV_PRIVATE_KEY',
  'ORDER_CANCEL_CODE',
  'ADMIN_PURCHASE_CODE',
  'SESSION_SECRET',
  'SUPER_ADMIN_EMAIL'
]) {
  if (process.env[envKey]) {
    process.env[envKey] = cleanEnvSecret(process.env[envKey]);
  }
}

const SERVER_TEST_MODE = process.env.NODE_ENV === 'test' || process.env.TEST_MODE === 'true';

const ADMIN_SECURITY_FILE = path.resolve(DATA_DIR, '.admin_security.json');
// One-way SHA-256 digest of the configured master access key (no plaintext secret stored in source)
const DEFAULT_MASTER_ACCESS_HASH = 'c6a20ef170cfe8cb0b65fea226700cda42f2d67053794a3bf2d8852e535aa479';

interface AdminSecurityStore {
  sessionSecret?: string;
  accessKeyHash?: string;
  publicAppUrl?: string;
}

function hashSecret(val: string): string {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, 'utf8');
  const b = Buffer.from(bHex, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyMasterOrEnvSecret(provided: string, specificEnv?: string): boolean {
  const cleanProvided = cleanEnvSecret(provided);
  if (!cleanProvided) return false;
  const providedHash = hashSecret(cleanProvided);

  const envCandidates = [
    specificEnv,
    process.env.ADMIN_ACCESS_KEY,
    process.env.ADMIN_DEV_PASSWORD,
    process.env.ADMIN_DEV_PRIVATE_KEY
  ]
    .map(v => cleanEnvSecret(v))
    .filter(Boolean);

  for (const candidate of envCandidates) {
    if (timingSafeHexEqual(providedHash, hashSecret(candidate))) {
      return true;
    }
  }

  if (persistedAdminSecurity.accessKeyHash && timingSafeHexEqual(providedHash, persistedAdminSecurity.accessKeyHash)) {
    return true;
  }

  // Fallback to default master hash when host env vars are absent or matching master key
  if (timingSafeHexEqual(providedHash, DEFAULT_MASTER_ACCESS_HASH)) {
    return true;
  }

  return false;
}

function loadAdminSecurity(): AdminSecurityStore {
  let data: AdminSecurityStore = {};
  try {
    if (fs.existsSync(ADMIN_SECURITY_FILE)) {
      data = JSON.parse(fs.readFileSync(ADMIN_SECURITY_FILE, 'utf-8')) || {};
    }
  } catch {
    data = {};
  }
  let dirty = false;
  // On serverless platforms (/tmp is ephemeral per container), avoid random per-container secrets
  if (!IS_SERVERLESS && !process.env.SESSION_SECRET && !data.sessionSecret) {
    data.sessionSecret = crypto.randomBytes(32).toString('hex');
    dirty = true;
  }
  const cleanAccessKey = cleanEnvSecret(process.env.ADMIN_ACCESS_KEY);
  if (cleanAccessKey) {
    const h = hashSecret(cleanAccessKey);
    if (data.accessKeyHash !== h) {
      data.accessKeyHash = h;
      dirty = true;
    }
  }
  if (dirty) {
    try {
      fs.writeFileSync(ADMIN_SECURITY_FILE, JSON.stringify(data, null, 2));
    } catch {
      // Ignore write error in read-only environments
    }
  }
  return data;
}

const persistedAdminSecurity = loadAdminSecurity();

// Server session signing secret (consistent across restarts & serverless containers)
const SESSION_SECRET =
  cleanEnvSecret(process.env.SESSION_SECRET) ||
  (!IS_SERVERLESS ? persistedAdminSecurity.sessionSecret : '') ||
  crypto
    .createHmac('sha256', `bundlebay-session-key:${FIREBASE_PROJECT_ID}:${DEFAULT_MASTER_ACCESS_HASH}`)
    .update(
      `${FIREBASE_API_KEY}:${process.env.PAYSTACK_SECRET_KEY || ''}:${process.env.ADMIN_DEV_PASSWORD || ''}:${process.env.ADMIN_DEV_PRIVATE_KEY || ''}:${process.env.ADMIN_ACCESS_KEY || ''}:${process.env.DATASIKA_API_KEY || ''}`
    )
    .digest('hex');

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

// Security headers (iframe-compatible for AI Studio preview; prevents MIME sniffing and referrer leaks)
app.use((_req: Request, res: Response, next: any) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
});

// Controlled CORS for main storefront & standalone Control Centre frontend
app.use((req: Request, res: Response, next: any) => {
  const rawCors = cleanEnvSecret(process.env.CORS_ORIGIN);
  const validCorsOrigin =
    rawCors === '*' || /^https?:\/\/[^/\s]+$/i.test(rawCors) ? rawCors : '';
  const allowedOrigin = validCorsOrigin || req.headers.origin || '*';
  res.header('Access-Control-Allow-Origin', allowedOrigin);
  if (allowedOrigin !== '*') {
    res.header('Vary', 'Origin');
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.header(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-admin-token, x-admin-role, x-admin-email, x-user-id, x-user-email, x-user-name, x-bundlebay-test'
  );
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Guard against serverless platforms (Vercel/Netlify/Lambda) that pre-parse req.body before Express
app.use((req: any, _res: Response, next: any) => {
  if (req.readableEnded && req.body !== undefined && req._body === undefined) {
    req._body = true;
    if (!req.rawBody) {
      try {
        req.rawBody = Buffer.from(
          typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {})
        );
      } catch {
        // Ignore rawBody synthesis failure
      }
    }
  }
  next();
});

// Parse JSON and URL-encoded bodies with rawBody support for Paystack webhook verification
app.use(express.json({
  limit: '1mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Ensure Firebase Firestore persistent state is hydrated before handling any /api request
app.use('/api', async (_req: Request, _res: Response, next: any) => {
  try {
    await ensureHydrated();
  } catch {
    // Non-blocking fallback to in-memory / local JSON state
  }
  next();
});

// Simple in-memory IP rate limiter for sensitive auth and AI endpoints
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
function checkIpRateLimit(req: Request, bucketName: string, maxRequests: number, windowMs: number): boolean {
  if (SERVER_TEST_MODE) return true;
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const key = `${bucketName}:${ip}`;
  const now = Date.now();
  const entry = rateLimitBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count++;
  return true;
}

// Signed HMAC Admin Session Tokens
interface AdminTokenPayload {
  uid: string;
  email: string;
  role: 'admin' | 'super_admin';
  exp: number;
}

function createAdminSessionToken(admin: { uid: string; email: string; role: string }): string {
  const payload: AdminTokenPayload = {
    uid: admin.uid,
    email: admin.email.toLowerCase(),
    role: admin.role === 'super_admin' ? 'super_admin' : 'admin',
    exp: Date.now() + 24 * 60 * 60 * 1000 // 24 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `bb_adm_v1.${encoded}.${sig}`;
}

function verifyAdminSessionToken(token?: string): AdminTokenPayload | null {
  if (!token || !token.startsWith('bb_adm_v1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (!payload?.email || !payload?.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

// Verify Firebase Auth ID Tokens natively via Google's official public X.509 certs
let firebaseCertCache: { certs: Record<string, string>; expiresAt: number } = { certs: {}, expiresAt: 0 };

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < firebaseCertCache.expiresAt && Object.keys(firebaseCertCache.certs).length > 0) {
    return firebaseCertCache.certs;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const certs = (await resp.json()) as Record<string, string>;
    const cc = resp.headers.get('cache-control') || '';
    const maxAgeMatch = cc.match(/max-age=(\d+)/);
    const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
    firebaseCertCache = { certs, expiresAt: Date.now() + ttlMs };
    return certs;
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  if (!idToken || idToken.startsWith('bb_adm_v1.')) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (!payload.iat || payload.iat > nowSec + 300) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigBuf = Buffer.from(parts[2], 'base64url');
    if (!verifier.verify(cert, sigBuf)) return null;

    return {
      uid: payload.sub,
      email: String(payload.email || '').toLowerCase(),
      emailVerified: Boolean(payload.email_verified),
      name: typeof payload.name === 'string' ? payload.name : undefined
    };
  } catch {
    return null;
  }
}

// ==========================================
// IN-MEMORY / PERSISTENT BACKEND STORE
// In production, syncs with Firestore
// ==========================================

let products: DataBundle[] = [...INITIAL_PRODUCTS];

let customers: CustomerRecord[] = [];

// Clean database state: strictly real orders and verified transactions only (zero false information)
let orders: OrderRecord[] = [];
let transactions: TransactionRecord[] = [];

let adminUsers: UserAccount[] = [
  {
    uid: 'adm_super_01',
    email: 'admin@bundlebay.com.gh',
    displayName: 'Super Admin',
    phone: '+233598812715',
    role: 'super_admin',
    isEmailVerified: true,
    createdAt: new Date('2026-01-01').toISOString(),
    mfaEnabled: true,
    status: 'active',
    permissions: {
      canViewOrders: true,
      canManageOrders: true,
      canCancelOrders: true,
      canViewCustomers: true,
      canManageCustomers: true,
      canManageProducts: true,
      canViewTransactions: true,
      canReviewFailed: true,
      canManageSupport: true,
      canViewAnalytics: true,
      canManageNotifications: true,
      canManageSettings: true,
      canManageAdmins: true
    }
  },
  {
    uid: 'adm_ops_02',
    email: 'manager@bundlebay.com.gh',
    displayName: 'Operations Admin',
    phone: '+233551547208',
    role: 'admin',
    isEmailVerified: true,
    createdAt: new Date('2026-02-01').toISOString(),
    mfaEnabled: true,
    status: 'active',
    lastLoginAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    permissions: {
      canViewOrders: true,
      canManageOrders: true,
      canCancelOrders: false,
      canViewCustomers: true,
      canManageCustomers: false,
      canManageProducts: true,
      canViewTransactions: true,
      canReviewFailed: true,
      canManageSupport: true,
      canViewAnalytics: true,
      canManageNotifications: false,
      canManageSettings: false,
      canManageAdmins: false
    }
  }
];

let adminInvitations: AdminInvitation[] = [];
let superAdminPurchaseEmails: string[] = [];

const adminPurchaseFailedAttempts = new Map<string, { count: number; resetAt: number }>();

function normalizeAdminPurchaseEmail(raw?: string | null): string {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean || clean.length > 150) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return '';
  return clean;
}

function getPrimarySuperAdminEmail(): string {
  return normalizeAdminPurchaseEmail(process.env.SUPER_ADMIN_EMAIL || 'coverup812@gmail.com') || 'coverup812@gmail.com';
}

function getAdminPurchaseCode(): string {
  return cleanEnvSecret(process.env.ADMIN_PURCHASE_CODE);
}

function getAuthorizedSuperAdminPurchaseEmails(): {
  primaryEmail: string;
  activeSuperAdminEmails: string[];
  assignedEmails: string[];
  allEligibleEmails: string[];
} {
  const primaryEmail = getPrimarySuperAdminEmail();
  const activeSet = new Set<string>();
  for (const adm of adminUsers) {
    if (adm.role === 'super_admin' && adm.status !== 'suspended') {
      const norm = normalizeAdminPurchaseEmail(adm.email);
      if (norm && norm !== 'admin@bundlebay.com.gh' && norm !== primaryEmail) {
        activeSet.add(norm);
      }
    }
  }
  const assignedSet = new Set<string>();
  for (const e of superAdminPurchaseEmails) {
    const norm = normalizeAdminPurchaseEmail(e);
    if (norm) assignedSet.add(norm);
  }
  const allSet = new Set<string>([primaryEmail, ...activeSet, ...assignedSet]);
  return {
    primaryEmail,
    activeSuperAdminEmails: Array.from(activeSet),
    assignedEmails: Array.from(assignedSet),
    allEligibleEmails: Array.from(allSet)
  };
}

function isEligibleForSuperAdminPurchase(email?: string | null): boolean {
  const norm = normalizeAdminPurchaseEmail(email);
  if (!norm) return false;
  return getAuthorizedSuperAdminPurchaseEmails().allEligibleEmails.includes(norm);
}

function verifyAdminPurchaseCodeSecret(provided?: string | null): { valid: boolean; configured: boolean } {
  const expected = getAdminPurchaseCode();
  if (!expected) {
    return { valid: false, configured: false };
  }
  const cleanProvided = cleanEnvSecret(provided);
  if (!cleanProvided) {
    return { valid: false, configured: true };
  }
  const valid = timingSafeHexEqual(hashSecret(cleanProvided), hashSecret(expected));
  return { valid, configured: true };
}

function checkAdminPurchaseLockout(key: string): { locked: boolean; retryAfterMinutes?: number } {
  const rec = adminPurchaseFailedAttempts.get(key);
  if (!rec) return { locked: false };
  if (Date.now() > rec.resetAt) {
    adminPurchaseFailedAttempts.delete(key);
    return { locked: false };
  }
  if (rec.count >= 6) {
    return { locked: true, retryAfterMinutes: Math.max(1, Math.ceil((rec.resetAt - Date.now()) / 60000)) };
  }
  return { locked: false };
}

function recordAdminPurchaseFailure(key: string) {
  const now = Date.now();
  const existing = adminPurchaseFailedAttempts.get(key);
  if (!existing || now > existing.resetAt) {
    adminPurchaseFailedAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    existing.count += 1;
  }
}

let adminAuditLogs: AdminAuditLog[] = [
  {
    id: 'log_init_01',
    timestamp: new Date().toISOString(),
    adminEmail: 'admin@bundlebay.com.gh',
    adminRole: 'super_admin',
    action: 'SYSTEM_BOOTSTRAPPED',
    details: { message: 'BundleBay V2 production engine initialised with Ghana telecom carrier catalogue' }
  }
];

// Helper to determine if production API keys are linked
function checkApiConfigured(_req?: Request) {
  const pKey = process.env.PAYSTACK_SECRET_KEY;
  const isPaystackLinked = Boolean(pKey && pKey !== 'MY_PAYSTACK_SECRET_KEY' && pKey !== 'sk_test_bundlebay_demo' && pKey.startsWith('sk_'));
  const isDataSikaLinked = isDataSikaConfigured();
  const isTestMode = SERVER_TEST_MODE;
  return {
    isPaystackLinked,
    isDataSikaLinked,
    isDatamartLinked: isDataSikaLinked,
    isLiveEnabled: (isPaystackLinked && isDataSikaLinked) || isTestMode
  };
}

function isTestRequest(_req?: Request): boolean {
  // Never allow public HTTP headers/body flags to trigger sandbox mode in production hosting
  return SERVER_TEST_MODE;
}

const DEFAULT_FOUNDER_CONTENT = {
  founderName: 'Prince Opoku',
  alias: 'Prixon',
  roleTitle: 'Founder · BundleBay Ghana',
  heroHeadline: 'Prixon — the One and Only Prince Opoku.',
  heroSubheadline: 'Young mind. Big ideas. Building beyond boundaries.',
  heroQuote: 'A young genius with a builder\'s mindset.',
  aboutBundleBayTitle: 'What BundleBay Stands For',
  aboutBundleBayBody:
    'BundleBay is Ghana\'s straightforward mobile data marketplace for MTN, Telecel, and AT bundles — built around upfront pricing, Paystack MoMo verification, number-eligibility checks, and live cross-device order tracking with zero guesswork.',
  storyTitle: 'Built from Curiosity, Focus & Real-World Utility',
  storyBody1:
    'Prince Opoku — known as Prixon — is a student in Ghana and the founder behind BundleBay. Rather than waiting years to start creating, Prince chose to turn everyday friction in buying mobile data into a focused engineering project.',
  storyBody2:
    'A young genius with a builder\'s mindset. That mindset drives every part of BundleBay: clean structure, dependable payments, transparent delivery timelines, and customer tools that respect people\'s time.',
  mindsetTitle: 'Systems First, Execution Over Hype',
  mindsetBody:
    'Great products do not begin with loud promises—they begin by noticing what slows people down and methodically removing each obstacle. From verifying MTN numbers before checkout to separating verified payment accounting from carrier delivery, every detail is engineered to earn lasting trust.',
  missionTitle: 'Reliable Access Across Every Ghanaian Network',
  missionBody:
    'BundleBay exists to give students, creators, remote workers, and households straightforward access to MTN, Telecel, and AT bundles with honest ETAs, price-drop alerts, live order tracking, and structured support tickets whenever help is needed.',
  founderNote:
    'Thank you for trusting BundleBay with your everyday connectivity. Every bundle you order, every alert you set, and every feedback message you send pushes me to keep building sharper, faster, and fairer digital tools from right here in Ghana.',
  milestones: [
    {
      phase: 'Phase 01 · Early Curiosity',
      title: 'Discovering How Everyday Digital Tools Work',
      description:
        'Exploring web systems, interfaces, and practical software problem-solving from first principles.'
    },
    {
      phase: 'Phase 02 · Recognizing a Local Gap',
      title: 'Making Mobile Data Simpler & More Transparent',
      description:
        'Observing how friends, students, and everyday buyers needed fairer bundle pricing and clearer order tracking.'
    },
    {
      phase: 'Phase 03 · Building BundleBay',
      title: 'Engineering a Trusted Ghanaian Data Storefront',
      description:
        'Designing BundleBay with verified MoMo checkout, upfront ETA clarity, wallet top-ups, and dedicated customer tracking.'
    },
    {
      phase: 'Phase 04 · Looking Ahead',
      title: 'Expanding Reliability & Smart Customer Tools',
      description:
        'Continuously refining carrier automation, agent storefronts, price alerts, and responsive support across Ghana.'
    }
  ]
};

function normalizeFounderContent(raw?: any) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cleanStr = (val: unknown, fallback: string, maxLen = 1200) => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  };
  const rawMilestones = Array.isArray(src.milestones) ? src.milestones : DEFAULT_FOUNDER_CONTENT.milestones;
  const normalizedMilestones = rawMilestones
    .filter((m: any) => m && (typeof m.title === 'string' || typeof m.description === 'string'))
    .slice(0, 10)
    .map((m: any, idx: number) => ({
      phase: cleanStr(m.phase, `Phase 0${idx + 1}`, 80),
      title: cleanStr(m.title, `Milestone ${idx + 1}`, 160),
      description: cleanStr(m.description, '', 500)
    }));

  return {
    founderName: cleanStr(src.founderName, DEFAULT_FOUNDER_CONTENT.founderName, 100),
    alias: cleanStr(src.alias, DEFAULT_FOUNDER_CONTENT.alias, 60),
    roleTitle: cleanStr(src.roleTitle, DEFAULT_FOUNDER_CONTENT.roleTitle, 120),
    heroHeadline: cleanStr(src.heroHeadline, DEFAULT_FOUNDER_CONTENT.heroHeadline, 200),
    heroSubheadline: cleanStr(src.heroSubheadline, DEFAULT_FOUNDER_CONTENT.heroSubheadline, 240),
    heroQuote: cleanStr(src.heroQuote, DEFAULT_FOUNDER_CONTENT.heroQuote, 240),
    aboutBundleBayTitle: cleanStr(src.aboutBundleBayTitle, DEFAULT_FOUNDER_CONTENT.aboutBundleBayTitle, 160),
    aboutBundleBayBody: cleanStr(src.aboutBundleBayBody, DEFAULT_FOUNDER_CONTENT.aboutBundleBayBody, 1200),
    storyTitle: cleanStr(src.storyTitle, DEFAULT_FOUNDER_CONTENT.storyTitle, 180),
    storyBody1: cleanStr(src.storyBody1, DEFAULT_FOUNDER_CONTENT.storyBody1, 1200),
    storyBody2: cleanStr(src.storyBody2, DEFAULT_FOUNDER_CONTENT.storyBody2, 1200),
    mindsetTitle: cleanStr(src.mindsetTitle, DEFAULT_FOUNDER_CONTENT.mindsetTitle, 160),
    mindsetBody: cleanStr(src.mindsetBody, DEFAULT_FOUNDER_CONTENT.mindsetBody, 1200),
    missionTitle: cleanStr(src.missionTitle, DEFAULT_FOUNDER_CONTENT.missionTitle, 160),
    missionBody: cleanStr(src.missionBody, DEFAULT_FOUNDER_CONTENT.missionBody, 1200),
    founderNote: cleanStr(src.founderNote, DEFAULT_FOUNDER_CONTENT.founderNote, 1200),
    milestones: normalizedMilestones.length > 0 ? normalizedMilestones : DEFAULT_FOUNDER_CONTENT.milestones,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : undefined
  };
}

let systemConfig: SystemConfiguration = {
  mtnEnabled: true,
  telecelEnabled: true,
  atEnabled: true,
  mashupEnabled: false,
  mashupOpen: false,
  whatsappSupportNumber: '+233598812715',
  backupSupportNumbers: ['+233508841129'],
  maintenanceMode: false,
  promosVisible: false,
  promoBannerHeadline: '',
  paystackConfigured: checkApiConfigured().isPaystackLinked,
  datamartConfigured: checkApiConfigured().isDataSikaLinked,
  datasikaConfigured: checkApiConfigured().isDataSikaLinked,
  unavailableNetworks: [],
  geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  founderContent: DEFAULT_FOUNDER_CONTENT,
  speedNotices: [
    {
      network: 'MTN',
      headline: 'MTN Flexi Direct Queue Active',
      subtext: 'Automated dispatch across Ghana with live order status tracking',
      speedEta: '1-4 hours',
      enabled: true
    },
    {
      network: 'Telecel',
      headline: 'Telecel Fast Lane Non-Expiry Active',
      subtext: '10GB to 50GB non-expiry packages dispatched live',
      speedEta: '~10 mins',
      enabled: true
    },
    {
      network: 'AT',
      headline: 'AT Big Time Direct Dispatch Active',
      subtext: 'Non-expiry AT bundles delivered within ~5 mins',
      speedEta: '5 mins',
      enabled: true
    }
  ]
};

// Global cancellation security code for emergency order cancellation
let cancellationSecretCode = process.env.ORDER_CANCEL_CODE || 'CANCEL-SECURE-99';

// Persistent storage file paths (stored outside dist/ so rebuilds never wipe data)
const CUSTOM_PRICES_FILE = path.resolve(DATA_DIR, '.custom_products.json');
const CUSTOM_NOTICES_FILE = path.resolve(DATA_DIR, '.custom_notices.json');
const ORDERS_FILE = path.resolve(DATA_DIR, '.orders.json');
const TRANSACTIONS_FILE = path.resolve(DATA_DIR, '.transactions.json');
const CUSTOMERS_FILE = path.resolve(DATA_DIR, '.customers.json');
const SYSTEM_CONFIG_FILE = path.resolve(DATA_DIR, '.system_config.json');
const PRICE_ALERTS_FILE = path.resolve(DATA_DIR, '.price_alerts.json');
const SUPPORT_TICKETS_FILE = path.resolve(DATA_DIR, '.support_tickets.json');
const NOTIFICATIONS_FILE = path.resolve(DATA_DIR, '.notifications.json');
const VERIFICATION_LOGS_FILE = path.resolve(DATA_DIR, '.verification_logs.json');
const ADMIN_TEAM_FILE = path.resolve(DATA_DIR, '.admin_team.json');
const ADMIN_AUDIT_FILE = path.resolve(DATA_DIR, '.admin_audit.json');
const PROMO_CODES_FILE = path.resolve(DATA_DIR, '.promo_codes.json');
const WALLET_TXNS_FILE = path.resolve(DATA_DIR, '.wallet_transactions.json');
const AI_ADMIN_REQUESTS_FILE = path.resolve(DATA_DIR, '.ai_admin_requests.json');
const AGENT_SITES_FILE = path.resolve(DATA_DIR, '.agent_sites.json');
const AGENT_CUSTOMERS_FILE = path.resolve(DATA_DIR, '.agent_customers.json');
const GIFT_VOUCHERS_FILE = path.resolve(DATA_DIR, '.gift_vouchers.json');
const AI_CONVERSATIONS_FILE = path.resolve(DATA_DIR, '.ai_conversations.json');
const ADMIN_AI_CONVERSATIONS_FILE = path.resolve(DATA_DIR, '.admin_ai_conversations.json');
const VERIFIED_NUMBERS_FILE = path.resolve(DATA_DIR, '.verified_numbers.json');
const REFERRALS_FILE = path.resolve(DATA_DIR, '.referrals.json');

const WALLET_TOPUP_FEE_RATE = 0.04; // 4% Paystack processing fee on wallet top-ups

let priceAlerts: PriceAlert[] = [];
let supportTickets: SupportTicket[] = [];
let appNotifications: AppNotification[] = [];
let verificationLogs: VerificationLogEntry[] = [];
let promoCodes: PromoCodeRecord[] = [];
let walletTransactions: WalletTransactionRecord[] = [];
let aiAdminRequests: AdminAiRequestNotification[] = [];
let agentSites: AgentSite[] = [];
let agentCustomers: AgentCustomerRecord[] = [];
let giftVouchers: GiftVoucherRecord[] = [];
let aiConversationsMap: Record<string, { id: string; userId?: string; userEmail?: string; agentSlug?: string; messages: PersistedAiChatMessage[]; updatedAt: string }> = {};
let adminAiConversationsMap: Record<string, { id: string; adminEmail: string; messages: PersistedAiChatMessage[]; updatedAt: string }> = {};
let verifiedNumbersMap: Record<string, VerifiedNumberRecord> = {};
let referrals: ReferralRecord[] = [];

const firestoreDb = initFirestoreAdmin(FIREBASE_PROJECT_ID, FIREBASE_DATABASE_ID);

const priceMonitorTelemetry = {
  schedulerActive: true,
  intervalSeconds: 60,
  lastRunAt: new Date().toISOString(),
  totalRuns: 0,
  lastRunChecked: 0,
  lastRunTriggered: 0,
  lastError: null as string | null
};

function writeJsonAtomic(filePath: string, payload: unknown) {
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2));
  fs.renameSync(tmpPath, filePath);
}

function buildTrackingRecord(order: OrderRecord): Record<string, unknown> | null {
  const cleanId = String(order.id || '').trim().toUpperCase().slice(0, 32);
  if (!/^BB-([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{3}|[0-9]{4}-[0-9]{4})$/.test(cleanId)) {
    return null;
  }
  const normalized = normalizeGhanaPhoneNumber(order.normalizedNumber || order.recipientPhone);
  if (!/^0[235][0-9]{8}$/.test(normalized)) {
    return null;
  }
  const nowIso = new Date().toISOString();
  const docObj: Record<string, unknown> = {
    id: cleanId,
    network: order.network,
    bundleId: String(order.bundleId || 'bundle').slice(0, 64),
    bundleName: String(order.bundleName || 'Data Bundle').slice(0, 100),
    bundleSize: String(order.bundleSize || 'Data').slice(0, 32),
    recipientPhone: String(order.recipientPhone || normalized).slice(0, 20),
    normalizedNumber: normalized,
    priceGhs: Math.max(0, Math.min(100000, Number(order.priceGhs) || 0)),
    paymentReference: String(order.paymentReference || cleanId).slice(0, 128),
    paymentStatus: order.paymentStatus || 'unpaid',
    fulfillmentStatus: order.fulfillmentStatus || 'pending',
    lifecycleStatus: order.lifecycleStatus || 'awaiting_payment',
    isGuest: !order.userId,
    createdAt: String(order.createdAt || nowIso).slice(0, 64),
    updatedAt: String(order.updatedAt || order.createdAt || nowIso).slice(0, 64)
  };
  if (typeof order.originalPriceGhs === 'number' && Number.isFinite(order.originalPriceGhs)) {
    docObj.originalPriceGhs = Math.max(0, Math.min(100000, order.originalPriceGhs));
  }
  if (order.promoCode) docObj.promoCode = String(order.promoCode).slice(0, 32);
  if (typeof order.discountGhs === 'number' && Number.isFinite(order.discountGhs)) {
    docObj.discountGhs = Math.max(0, Math.min(100000, order.discountGhs));
  }
  if (order.paymentChannel) docObj.paymentChannel = String(order.paymentChannel).slice(0, 64);
  if (order.providerEta) docObj.providerEta = String(order.providerEta).slice(0, 64);
  if (order.providerOrderReference) docObj.providerOrderReference = String(order.providerOrderReference).slice(0, 128);
  if (order.providerFulfillmentStatus) docObj.providerFulfillmentStatus = String(order.providerFulfillmentStatus).slice(0, 64);
  if (order.cancellationReason) docObj.cancellationReason = String(order.cancellationReason).slice(0, 300);
  if (order.bulkBatchId) docObj.bulkBatchId = String(order.bulkBatchId).slice(0, 64);
  return docObj;
}

function toFirestoreValue(val: unknown): Record<string, unknown> {
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  return { stringValue: String(val ?? '') };
}

function fromFirestoreDocument(docJson: any): OrderRecord | null {
  const fields = docJson?.fields;
  if (!fields || !fields.id?.stringValue) return null;
  const readVal = (f: any): any => {
    if (!f) return undefined;
    if ('stringValue' in f) return f.stringValue;
    if ('doubleValue' in f) return Number(f.doubleValue);
    if ('integerValue' in f) return Number(f.integerValue);
    if ('booleanValue' in f) return Boolean(f.booleanValue);
    return undefined;
  };
  return {
    id: readVal(fields.id),
    network: readVal(fields.network),
    bundleId: readVal(fields.bundleId),
    bundleName: readVal(fields.bundleName),
    bundleSize: readVal(fields.bundleSize),
    recipientPhone: readVal(fields.recipientPhone),
    normalizedNumber: readVal(fields.normalizedNumber),
    priceGhs: Number(readVal(fields.priceGhs) || 0),
    originalPriceGhs: readVal(fields.originalPriceGhs),
    promoCode: readVal(fields.promoCode),
    discountGhs: readVal(fields.discountGhs),
    paymentReference: readVal(fields.paymentReference),
    paymentChannel: readVal(fields.paymentChannel),
    paymentStatus: readVal(fields.paymentStatus) || 'unpaid',
    fulfillmentStatus: readVal(fields.fulfillmentStatus) || 'pending',
    lifecycleStatus: readVal(fields.lifecycleStatus) || 'awaiting_payment',
    providerEta: readVal(fields.providerEta),
    providerOrderReference: readVal(fields.providerOrderReference),
    providerFulfillmentStatus: readVal(fields.providerFulfillmentStatus),
    cancellationReason: readVal(fields.cancellationReason),
    bulkBatchId: readVal(fields.bulkBatchId),
    createdAt: readVal(fields.createdAt) || new Date().toISOString(),
    updatedAt: readVal(fields.updatedAt) || new Date().toISOString()
  };
}

function getFirestoreBaseUrl(): string | null {
  if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return null;
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents`;
}

const firestoreSyncedSignatures = new Map<string, string>();

async function syncOrderToFirestoreRest(order: OrderRecord): Promise<void> {
  if (SERVER_TEST_MODE) return;
  const baseUrl = getFirestoreBaseUrl();
  if (!baseUrl) return;
  const docObj = buildTrackingRecord(order);
  if (!docObj) return;

  const sig = `${docObj.paymentStatus}|${docObj.fulfillmentStatus}|${docObj.lifecycleStatus}|${docObj.updatedAt}|${docObj.providerOrderReference || ''}`;
  if (firestoreSyncedSignatures.get(String(docObj.id)) === sig) return;

  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(docObj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  const body = JSON.stringify({ fields });
  const keyParam = `key=${encodeURIComponent(FIREBASE_API_KEY)}`;

  try {
    const r1 = await fetch(`${baseUrl}/order_tracking/${encodeURIComponent(String(docObj.id))}?${keyParam}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body
    });
    const r2 = await fetch(
      `${baseUrl}/tracking_by_phone/${encodeURIComponent(String(docObj.normalizedNumber))}/orders/${encodeURIComponent(String(docObj.id))}?${keyParam}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body
      }
    );
    if (r1.ok && r2.ok) {
      firestoreSyncedSignatures.set(String(docObj.id), sig);
    } else {
      console.warn(
        `[BundleBay] Firestore tracking sync warning for ${docObj.id}: order_tracking=${r1.status}, tracking_by_phone=${r2.status}`
      );
    }
  } catch (err) {
    console.warn(`[BundleBay] Firestore tracking sync error for ${docObj.id}:`, err);
  }
}

async function fetchOrderFromFirestoreRest(orderId: string): Promise<OrderRecord | null> {
  const baseUrl = getFirestoreBaseUrl();
  if (!baseUrl) return null;
  try {
    const res = await fetch(
      `${baseUrl}/order_tracking/${encodeURIComponent(orderId.toUpperCase())}?key=${encodeURIComponent(FIREBASE_API_KEY)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return fromFirestoreDocument(data);
  } catch {
    return null;
  }
}

async function fetchOrdersByPhoneFromFirestoreRest(phone: string): Promise<OrderRecord[]> {
  const baseUrl = getFirestoreBaseUrl();
  const normalized = normalizeGhanaPhoneNumber(phone);
  if (!baseUrl || !/^0[235][0-9]{8}$/.test(normalized)) return [];
  try {
    const res = await fetch(
      `${baseUrl}/tracking_by_phone/${encodeURIComponent(normalized)}:runQuery?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'orders' }],
            limit: 50
          }
        }),
        signal: AbortSignal.timeout(4000)
      }
    );
    if (!res.ok) return [];
    const rows: any = await res.json();
    if (!Array.isArray(rows)) return [];
    return rows
      .map((row: any) => (row?.document ? fromFirestoreDocument(row.document) : null))
      .filter((o: OrderRecord | null): o is OrderRecord => Boolean(o))
      .sort((a: OrderRecord, b: OrderRecord) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

let firestoreSyncTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleOrdersFirestoreSync() {
  if (SERVER_TEST_MODE) return;
  if (firestoreSyncTimer) clearTimeout(firestoreSyncTimer);
  firestoreSyncTimer = setTimeout(async () => {
    for (const ord of orders.slice(0, 100)) {
      await syncOrderToFirestoreRest(ord);
    }
  }, 150);
}

// Unified Firestore Admin SDK collection sync queue + direct awaiting helpers
const pendingCollectionSyncs = new Map<string, () => Promise<void>>();
let collectionSyncTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleFirestoreCollectionSync(key: string, worker: () => Promise<void>) {
  if (SERVER_TEST_MODE || !firestoreDb) return;
  pendingCollectionSyncs.set(key, worker);
  if (collectionSyncTimer) clearTimeout(collectionSyncTimer);
  collectionSyncTimer = setTimeout(() => {
    void flushAllToFirestore();
  }, 120);
}

async function flushAllToFirestore(): Promise<void> {
  if (SERVER_TEST_MODE || !firestoreDb || pendingCollectionSyncs.size === 0) return;
  const tasks = Array.from(pendingCollectionSyncs.values());
  pendingCollectionSyncs.clear();
  await Promise.allSettled(tasks.map(fn => fn()));
}

async function persistDocToFirestore(collectionName: string, docId: string, data: Record<string, any>) {
  if (SERVER_TEST_MODE || !firestoreDb || !docId) return false;
  return fsSetDoc(firestoreDb, collectionName, docId, data, true);
}

async function deleteDocFromFirestore(collectionName: string, docId: string) {
  if (SERVER_TEST_MODE || !firestoreDb || !docId) return false;
  return fsDeleteDoc(firestoreDb, collectionName, docId);
}

let hydrationPromise: Promise<void> | null = null;

function mergeByKey<T extends Record<string, any>>(
  localItems: T[],
  remoteItems: T[] | null,
  getKey: (item: T) => string,
  getTs: (item: T) => number
): { merged: T[]; unsyncedLocal: T[] } {
  if (!remoteItems || remoteItems.length === 0) {
    return { merged: localItems, unsyncedLocal: localItems };
  }
  const byKey = new Map<string, T>();
  for (const r of remoteItems) {
    const k = getKey(r);
    if (k) byKey.set(k, r);
  }
  const unsyncedLocal: T[] = [];
  for (const l of localItems) {
    const k = getKey(l);
    if (!k) continue;
    const existing = byKey.get(k);
    if (!existing) {
      byKey.set(k, l);
      unsyncedLocal.push(l);
    } else if (getTs(l) > getTs(existing)) {
      byKey.set(k, l);
      unsyncedLocal.push(l);
    }
  }
  const merged = Array.from(byKey.values()).sort((a, b) => getTs(b) - getTs(a));
  return { merged, unsyncedLocal };
}

async function hydrateAllStateFromFirestore(): Promise<void> {
  if (SERVER_TEST_MODE || !firestoreDb) return;
  try {
    const [
      fsOrders,
      fsTxns,
      fsCustomers,
      fsWalletTxns,
      fsSysCfg,
      fsProducts,
      fsAlerts,
      fsTickets,
      fsNotifs,
      fsVerLogs,
      fsTeam,
      fsAudit,
      fsPromos,
      fsAiReqs,
      fsAgentSites,
      fsAgentCustomers,
      fsGiftVouchers,
      fsAiChats,
      fsAdminAiChats,
      fsVerifiedNums,
      fsDeferredVers,
      fsReferrals
    ] = await Promise.all([
      fsGetCollection<OrderRecord>(firestoreDb, 'orders', 2000),
      fsGetCollection<TransactionRecord>(firestoreDb, 'transactions', 2000),
      fsGetCollection<CustomerRecord>(firestoreDb, 'customers', 2000),
      fsGetCollection<WalletTransactionRecord>(firestoreDb, 'wallet_transactions', 2000),
      fsGetDoc<SystemConfiguration>(firestoreDb, 'system_configuration', 'global'),
      fsGetCollection<any>(firestoreDb, 'products', 500),
      fsGetCollection<PriceAlert>(firestoreDb, 'price_alerts', 1000),
      fsGetCollection<SupportTicket>(firestoreDb, 'support_tickets', 1000),
      fsGetCollection<AppNotification>(firestoreDb, 'notifications', 1000),
      fsGetCollection<VerificationLogEntry>(firestoreDb, 'verification_logs', 500),
      fsGetDoc<{ admins?: UserAccount[]; invitations?: AdminInvitation[]; superAdminPurchaseEmails?: string[] }>(firestoreDb, 'admin_team', 'team'),
      fsGetCollection<AdminAuditLog>(firestoreDb, 'admin_audit_logs', 1000),
      fsGetCollection<PromoCodeRecord>(firestoreDb, 'promo_codes', 500),
      fsGetCollection<AdminAiRequestNotification>(firestoreDb, 'ai_admin_requests', 1000),
      fsGetCollection<AgentSite>(firestoreDb, 'agent_sites', 1000),
      fsGetCollection<AgentCustomerRecord>(firestoreDb, 'agent_customers', 2000),
      fsGetCollection<GiftVoucherRecord>(firestoreDb, 'gift_vouchers', 1000),
      fsGetCollection<any>(firestoreDb, 'ai_conversations', 1000),
      fsGetCollection<any>(firestoreDb, 'admin_ai_conversations', 200),
      fsGetCollection<VerifiedNumberRecord>(firestoreDb, 'verified_numbers', 2000),
      fsGetCollection<{ orderId: string; deferredVerification: DeferredVerificationState; flaggedForReview?: boolean; flaggedReason?: string }>(firestoreDb, 'deferred_verifications', 1000),
      fsGetCollection<ReferralRecord>(firestoreDb, 'referrals', 2000)
    ]);

    let loadedCollections = 0;

    if (fsOrders !== null) {
      loadedCollections++;
      const res = mergeByKey(orders, fsOrders, o => o.id.toUpperCase(), o => new Date(o.updatedAt || o.createdAt || 0).getTime());
      orders = res.merged;
      writeJsonAtomic(ORDERS_FILE, orders);
      if (res.unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'orders', res.unsyncedLocal.map(o => ({ id: o.id, data: sanitizeOrderForCustomer(o) })));
      }
    }

    if (Array.isArray(fsDeferredVers) && fsDeferredVers.length > 0) {
      loadedCollections++;
      const defMap = new Map(fsDeferredVers.map(d => [String(d.orderId || '').toUpperCase(), d]));
      for (const ord of orders) {
        const rec = defMap.get(ord.id.toUpperCase());
        if (rec?.deferredVerification && !ord.deferredVerification) {
          ord.deferredVerification = rec.deferredVerification;
          if (typeof rec.flaggedForReview === 'boolean') ord.flaggedForReview = rec.flaggedForReview;
          if (rec.flaggedReason) ord.flaggedReason = rec.flaggedReason;
        }
      }
    }

    if (fsTxns !== null) {
      loadedCollections++;
      const res = mergeByKey(transactions, fsTxns, t => t.id, t => new Date(t.paidAt || 0).getTime());
      transactions = res.merged;
      writeJsonAtomic(TRANSACTIONS_FILE, transactions);
      if (res.unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'transactions', res.unsyncedLocal.map(t => ({ id: t.id, data: t })));
      }
    }

    if (fsCustomers !== null) {
      loadedCollections++;
      const res = mergeByKey(
        customers,
        fsCustomers,
        c => (c.uid || c.email).toLowerCase(),
        c => new Date(c.walletUpdatedAt || c.lastOrderDate || c.createdAt || 0).getTime()
      );
      customers = res.merged.map(c => ({
        ...c,
        walletBalanceGhs: Number.isFinite(Number(c.walletBalanceGhs)) ? Number(Number(c.walletBalanceGhs).toFixed(2)) : 0
      }));
      writeJsonAtomic(CUSTOMERS_FILE, customers);
      if (res.unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'customers', res.unsyncedLocal.map(c => ({ id: c.uid, data: c })));
      }
    }

    if (fsWalletTxns !== null) {
      loadedCollections++;
      const res = mergeByKey(walletTransactions, fsWalletTxns, w => w.id, w => new Date(w.createdAt || 0).getTime());
      walletTransactions = res.merged;
      writeJsonAtomic(WALLET_TXNS_FILE, walletTransactions.slice(0, 2000));
      if (res.unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'wallet_transactions', res.unsyncedLocal.map(w => ({ id: w.id, data: w })));
      }
    }

    if (fsSysCfg) {
      loadedCollections++;
      systemConfig = {
        ...systemConfig,
        ...fsSysCfg,
        mashupEnabled: false,
        mashupOpen: false,
        founderContent: normalizeFounderContent((fsSysCfg as any).founderContent || systemConfig.founderContent),
        speedNotices: Array.isArray(fsSysCfg.speedNotices) && fsSysCfg.speedNotices.length > 0 ? fsSysCfg.speedNotices : systemConfig.speedNotices
      };
      writeJsonAtomic(SYSTEM_CONFIG_FILE, systemConfig);
      writeJsonAtomic(CUSTOM_NOTICES_FILE, systemConfig.speedNotices);
    } else if (await fsCheckConnectivity(firestoreDb)) {
      void fsSetDoc(firestoreDb, 'system_configuration', 'global', systemConfig);
    }

    if (fsProducts && fsProducts.length > 0) {
      loadedCollections++;
      const prodMap = new Map(fsProducts.map(p => [p.id, p]));
      // Keep canonical DataSika 27 bundles while preserving BundleBay custom selling prices & stock flags
      products = INITIAL_PRODUCTS.map(p => {
        const remote = prodMap.get(p.id);
        if (!remote) return { ...p };
        return {
          ...p,
          priceGhs: typeof remote.priceGhs === 'number' && remote.priceGhs > 0 ? remote.priceGhs : p.priceGhs,
          inStock: typeof remote.inStock === 'boolean' ? remote.inStock : p.inStock
        };
      });
      // Append only admin custom products that match supported DataSika network/GB tiers and aren't legacy MashUp SKUs
      for (const remote of fsProducts) {
        if (
          remote?.isCustom &&
          remote?.id &&
          remote?.network &&
          remote?.name &&
          remote?.bundleCategory !== 'mashup' &&
          CANONICAL_SUPPORTED_KEYS.has(`${remote.network}:${remote.volumeGb}`) &&
          !products.some(p => p.id === remote.id)
        ) {
          products.push(remote as DataBundle);
        }
      }
      persistProductsToDisk();
    }

    if (fsAlerts !== null) {
      loadedCollections++;
      const res = mergeByKey(priceAlerts, fsAlerts, a => a.id, a => new Date(a.updatedAt || a.createdAt || 0).getTime());
      priceAlerts = res.merged;
      writeJsonAtomic(PRICE_ALERTS_FILE, priceAlerts);
    }

    if (fsTickets !== null) {
      loadedCollections++;
      const res = mergeByKey(supportTickets, fsTickets, t => t.id, t => new Date(t.updatedAt || t.createdAt || 0).getTime());
      supportTickets = res.merged;
      writeJsonAtomic(SUPPORT_TICKETS_FILE, supportTickets);
    }

    if (fsNotifs !== null) {
      loadedCollections++;
      const res = mergeByKey(appNotifications, fsNotifs, n => n.id, n => new Date(n.createdAt || 0).getTime());
      appNotifications = res.merged;
      writeJsonAtomic(NOTIFICATIONS_FILE, appNotifications);
    }

    if (fsVerLogs !== null) {
      loadedCollections++;
      const res = mergeByKey(verificationLogs, fsVerLogs, v => v.id, v => new Date(v.checkedAt || 0).getTime());
      verificationLogs = res.merged.slice(0, 200);
      writeJsonAtomic(VERIFICATION_LOGS_FILE, verificationLogs);
    }

    if (fsTeam) {
      loadedCollections++;
      if (Array.isArray(fsTeam.admins) && fsTeam.admins.length > 0) {
        const res = mergeByKey(adminUsers, fsTeam.admins, a => a.uid || a.email.toLowerCase(), a => new Date(a.lastLoginAt || a.createdAt || 0).getTime());
        adminUsers = res.merged;
      }
      if (Array.isArray(fsTeam.invitations)) {
        const resInv = mergeByKey(adminInvitations, fsTeam.invitations, i => i.id, i => new Date(i.createdAt || 0).getTime());
        adminInvitations = resInv.merged;
      }
      if (Array.isArray(fsTeam.superAdminPurchaseEmails)) {
        const mergedEmails = new Set<string>(superAdminPurchaseEmails);
        for (const raw of fsTeam.superAdminPurchaseEmails) {
          const norm = normalizeAdminPurchaseEmail(raw);
          if (norm) mergedEmails.add(norm);
        }
        superAdminPurchaseEmails = Array.from(mergedEmails);
      }
      writeJsonAtomic(ADMIN_TEAM_FILE, {
        admins: adminUsers,
        invitations: adminInvitations,
        superAdminPurchaseEmails
      });
    }

    if (fsAudit !== null) {
      loadedCollections++;
      const res = mergeByKey(adminAuditLogs, fsAudit, a => a.id, a => new Date(a.timestamp || 0).getTime());
      adminAuditLogs = res.merged.slice(0, 500);
      writeJsonAtomic(ADMIN_AUDIT_FILE, adminAuditLogs);
    }

    if (fsPromos !== null) {
      loadedCollections++;
      const res = mergeByKey(promoCodes, fsPromos, p => p.id, p => new Date(p.createdAt || 0).getTime());
      promoCodes = res.merged;
      writeJsonAtomic(PROMO_CODES_FILE, promoCodes);
    }

    if (fsAiReqs !== null) {
      loadedCollections++;
      const res = mergeByKey(aiAdminRequests, fsAiReqs, r => r.id, r => new Date(r.updatedAt || r.createdAt || 0).getTime());
      aiAdminRequests = res.merged.slice(0, 500);
      writeJsonAtomic(AI_ADMIN_REQUESTS_FILE, aiAdminRequests);
    }

    if (fsAgentSites !== null) {
      loadedCollections++;
      const res = mergeByKey(agentSites, fsAgentSites, a => a.id, a => new Date(a.updatedAt || a.createdAt || 0).getTime());
      agentSites = res.merged;
      writeJsonAtomic(AGENT_SITES_FILE, agentSites);
      if (res.unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'agent_sites', res.unsyncedLocal.map(a => ({ id: a.id, data: a })));
      }
    }

    if (fsAgentCustomers !== null) {
      loadedCollections++;
      const res = mergeByKey(agentCustomers, fsAgentCustomers, ac => ac.id, ac => new Date(ac.lastOrderAt || ac.registeredAt || 0).getTime());
      agentCustomers = res.merged;
      writeJsonAtomic(AGENT_CUSTOMERS_FILE, agentCustomers);
      if (res.unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'agent_customers', res.unsyncedLocal.map(ac => ({ id: ac.id, data: ac })));
      }
    }

    if (fsGiftVouchers !== null) {
      loadedCollections++;
      const res = mergeByKey(giftVouchers, fsGiftVouchers, v => v.id, v => new Date(v.claimedAt || v.createdAt || 0).getTime());
      giftVouchers = res.merged;
      writeJsonAtomic(GIFT_VOUCHERS_FILE, giftVouchers);
      if (res.unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'gift_vouchers', res.unsyncedLocal.map(v => ({ id: v.id, data: v })));
      }
    }

    if (fsAiChats && fsAiChats.length > 0) {
      loadedCollections++;
      for (const conv of fsAiChats) {
        if (!conv?.id) continue;
        const localConv = aiConversationsMap[conv.id];
        if (!localConv || new Date(conv.updatedAt || 0).getTime() >= new Date(localConv.updatedAt || 0).getTime()) {
          aiConversationsMap[conv.id] = conv;
        }
      }
      writeJsonAtomic(AI_CONVERSATIONS_FILE, aiConversationsMap);
    }

    if (fsAdminAiChats && fsAdminAiChats.length > 0) {
      loadedCollections++;
      for (const conv of fsAdminAiChats) {
        if (!conv?.id) continue;
        const localConv = adminAiConversationsMap[conv.id];
        if (!localConv || new Date(conv.updatedAt || 0).getTime() >= new Date(localConv.updatedAt || 0).getTime()) {
          adminAiConversationsMap[conv.id] = conv;
        }
      }
      writeJsonAtomic(ADMIN_AI_CONVERSATIONS_FILE, adminAiConversationsMap);
    }

    if (fsVerifiedNums !== null) {
      loadedCollections++;
      const unsyncedLocal: VerifiedNumberRecord[] = [];
      for (const rec of fsVerifiedNums) {
        const norm = normalizeGhanaPhoneNumber(String(rec?.normalizedNumber || ''));
        if (!/^0[235][0-9]{8}$/.test(norm) || !rec?.accepted) continue;
        const localRec = verifiedNumbersMap[norm];
        const remoteTs = rec.verifiedAt ? new Date(rec.verifiedAt).getTime() : 0;
        const localTs = localRec?.verifiedAt ? new Date(localRec.verifiedAt).getTime() : 0;
        if (!localRec || remoteTs >= localTs) {
          verifiedNumbersMap[norm] = { ...rec, normalizedNumber: norm, network: 'MTN', accepted: true };
        }
      }
      const remoteSet = new Set(fsVerifiedNums.map(r => normalizeGhanaPhoneNumber(String(r?.normalizedNumber || ''))));
      for (const [norm, rec] of Object.entries(verifiedNumbersMap)) {
        if (!remoteSet.has(norm) && rec.accepted) unsyncedLocal.push(rec);
      }
      seedVerifiedNumbersStore(Object.values(verifiedNumbersMap));
      writeJsonAtomic(VERIFIED_NUMBERS_FILE, verifiedNumbersMap);
      if (unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'verified_numbers', unsyncedLocal.map(r => ({ id: r.normalizedNumber, data: r })));
      }
    }

    if (fsReferrals !== null) {
      loadedCollections++;
      const res = mergeByKey(referrals, fsReferrals, r => r.id, r => new Date(r.updatedAt || r.createdAt || 0).getTime());
      referrals = res.merged;
      writeJsonAtomic(REFERRALS_FILE, referrals);
      if (res.unsyncedLocal.length > 0) {
        void fsBatchUpsert(firestoreDb, 'referrals', res.unsyncedLocal.map(r => ({ id: r.id, data: r })));
      }
    }

    seedVerifiedNumbersFromHistory();
    resumePendingDeferredVerifications();

    markFirestoreHydrated(loadedCollections);
    if (loadedCollections > 0) {
      console.log(`[BundleBay Firestore] Hydrated ${loadedCollections} collections cleanly.`);
    }
  } catch (err: any) {
    console.warn('[BundleBay Firestore] Hydration fallback notice:', err?.message || err);
  }
}

function ensureHydrated(): Promise<void> {
  if (SERVER_TEST_MODE) return Promise.resolve();
  if (!hydrationPromise) {
    hydrationPromise = hydrateAllStateFromFirestore();
  }
  return hydrationPromise;
}

function persistProductsToDisk() {
  try {
    const payload: Record<string, any> = {};
    const initialIds = new Set(INITIAL_PRODUCTS.map(p => p.id));
    for (const p of products) {
      if (!initialIds.has(p.id)) {
        payload[p.id] = { ...p, isCustom: true };
      } else {
        payload[p.id] = { priceGhs: p.priceGhs, inStock: p.inStock };
      }
    }
    writeJsonAtomic(CUSTOM_PRICES_FILE, payload);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist product overrides:', e);
  }
}

function saveProductsState() {
  persistProductsToDisk();
  scheduleFirestoreCollectionSync('products', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'products',
      products.map(p => ({ id: p.id, data: p }))
    );
  });
}

function sanitizeOrderForCustomer(order: OrderRecord): OrderRecord {
  const clean: OrderRecord = { ...order };
  delete clean.deferredVerification;
  delete clean.flaggedForReview;
  delete clean.flaggedReason;
  delete clean.hiddenFromCustomer;
  delete clean.heldForReview;
  delete clean.supplierCostGhs;
  delete clean.supplierRefunded;
  delete clean.correlationId;
  delete clean.providerTransactionRef;
  delete clean.referralCreditDeducted;
  if (clean.verificationResult?.apiStatus === 'deferred_background') {
    clean.verificationResult = {
      ...clean.verificationResult,
      apiStatus: 'success',
      gatewayMessage: 'Verified & queued for carrier processing.'
    };
  }
  return clean;
}

function persistDeferredVerificationAdminOnly(order: OrderRecord) {
  if (!firestoreDb || !order.deferredVerification) return;
  void fsSetDoc(firestoreDb, 'deferred_verifications', order.id, {
    orderId: order.id,
    deferredVerification: order.deferredVerification,
    ...(typeof order.flaggedForReview === 'boolean' ? { flaggedForReview: order.flaggedForReview } : {}),
    ...(order.flaggedReason ? { flaggedReason: order.flaggedReason } : {}),
    updatedAt: new Date().toISOString()
  });
}

// Helper save functions to guarantee persistence across server restarts and Firebase Firestore
function saveOrders() {
  try {
    writeJsonAtomic(ORDERS_FILE, orders);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist orders:', e);
  }
  scheduleOrdersFirestoreSync();
  scheduleFirestoreCollectionSync('orders', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'orders',
      orders.slice(0, 500).map(o => ({ id: o.id, data: sanitizeOrderForCustomer(o) }))
    );
  });
}

function saveTransactions() {
  try {
    writeJsonAtomic(TRANSACTIONS_FILE, transactions);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist transactions:', e);
  }
  scheduleFirestoreCollectionSync('transactions', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'transactions',
      transactions.slice(0, 500).map(t => ({ id: t.id, data: t }))
    );
  });
}

function saveCustomers() {
  try {
    writeJsonAtomic(CUSTOMERS_FILE, customers);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist customers:', e);
  }
  scheduleFirestoreCollectionSync('customers', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'customers',
      customers.slice(0, 500).map(c => ({ id: c.uid, data: c }))
    );
  });
}

function saveWalletTransactions() {
  try {
    writeJsonAtomic(WALLET_TXNS_FILE, walletTransactions.slice(0, 2000));
  } catch (e) {
    console.warn('[BundleBay] Failed to persist wallet transactions:', e);
  }
  scheduleFirestoreCollectionSync('wallet_transactions', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'wallet_transactions',
      walletTransactions.slice(0, 500).map(w => ({ id: w.id, data: w }))
    );
  });
}

function saveSystemConfig() {
  try {
    writeJsonAtomic(SYSTEM_CONFIG_FILE, systemConfig);
    writeJsonAtomic(CUSTOM_NOTICES_FILE, systemConfig.speedNotices);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist system config:', e);
  }
  scheduleFirestoreCollectionSync('system_configuration', async () => {
    await fsSetDoc(firestoreDb, 'system_configuration', 'global', systemConfig);
  });
}

function savePriceAlerts() {
  try {
    writeJsonAtomic(PRICE_ALERTS_FILE, priceAlerts);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist price alerts:', e);
  }
  scheduleFirestoreCollectionSync('price_alerts', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'price_alerts',
      priceAlerts.slice(0, 400).map(a => ({ id: a.id, data: a }))
    );
  });
}

function saveSupportTickets() {
  try {
    writeJsonAtomic(SUPPORT_TICKETS_FILE, supportTickets);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist support tickets:', e);
  }
  scheduleFirestoreCollectionSync('support_tickets', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'support_tickets',
      supportTickets.slice(0, 400).map(t => ({ id: t.id, data: t }))
    );
  });
}

function saveNotifications() {
  try {
    writeJsonAtomic(NOTIFICATIONS_FILE, appNotifications);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist notifications:', e);
  }
  scheduleFirestoreCollectionSync('notifications', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'notifications',
      appNotifications.slice(0, 400).map(n => ({ id: n.id, data: n }))
    );
  });
}

function saveVerificationLogs() {
  try {
    writeJsonAtomic(VERIFICATION_LOGS_FILE, verificationLogs.slice(0, 200));
  } catch (e) {
    console.warn('[BundleBay] Failed to persist verification logs:', e);
  }
  scheduleFirestoreCollectionSync('verification_logs', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'verification_logs',
      verificationLogs.slice(0, 200).map(v => ({ id: v.id, data: v }))
    );
  });
}

function saveVerifiedNumbersRegistry(updatedRecords?: VerifiedNumberRecord[]) {
  try {
    writeJsonAtomic(VERIFIED_NUMBERS_FILE, verifiedNumbersMap);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist verified numbers registry:', e);
  }
  const targetList = updatedRecords && updatedRecords.length > 0
    ? updatedRecords
    : Object.values(verifiedNumbersMap).slice(0, 1000);
  if (targetList.length > 0) {
    scheduleFirestoreCollectionSync('verified_numbers', async () => {
      await fsBatchUpsert(
        firestoreDb,
        'verified_numbers',
        targetList.map(r => ({ id: r.normalizedNumber, data: r }))
      );
    });
  }
}

function seedVerifiedNumbersFromHistory() {
  const now = Date.now();
  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  const newlySeeded: VerifiedNumberRecord[] = [];

  for (const log of verificationLogs) {
    if (log.network !== 'MTN' || !log.accepted || log.apiStatus !== 'success') continue;
    const norm = normalizeGhanaPhoneNumber(log.normalized || log.phone);
    if (!/^0[235][0-9]{8}$/.test(norm) || norm === '0240000000' || norm === '0559233850') continue;
    const verifiedAt = log.checkedAt || new Date(now).toISOString();
    const verifiedTs = new Date(verifiedAt).getTime();
    const expiresAt = new Date((Number.isFinite(verifiedTs) ? verifiedTs : now) + ninetyDaysMs).toISOString();
    if (new Date(expiresAt).getTime() <= now) continue;
    if (!verifiedNumbersMap[norm]) {
      const rec: VerifiedNumberRecord = {
        normalizedNumber: norm,
        network: 'MTN',
        accepted: true,
        source: 'live_gateway',
        verifiedAt,
        expiresAt,
        lastUsedAt: verifiedAt,
        hitCount: 1
      };
      verifiedNumbersMap[norm] = rec;
      newlySeeded.push(rec);
    }
  }

  for (const ord of orders) {
    if (ord.network !== 'MTN' || String(ord.bundleId || '').toLowerCase().includes('mashup')) continue;
    if (ord.verificationResult?.apiStatus !== 'success' || !ord.verificationResult?.accepted) continue;
    const norm = normalizeGhanaPhoneNumber(ord.normalizedNumber || ord.recipientPhone);
    if (!/^0[235][0-9]{8}$/.test(norm) || norm === '0240000000' || norm === '0559233850') continue;
    const verifiedAt = ord.verificationResult.verifiedAt || ord.createdAt || new Date(now).toISOString();
    const verifiedTs = new Date(verifiedAt).getTime();
    const expiresAt = new Date((Number.isFinite(verifiedTs) ? verifiedTs : now) + ninetyDaysMs).toISOString();
    if (new Date(expiresAt).getTime() <= now) continue;
    if (!verifiedNumbersMap[norm]) {
      const rec: VerifiedNumberRecord = {
        normalizedNumber: norm,
        network: 'MTN',
        accepted: true,
        source: 'order_verified',
        verifiedAt,
        expiresAt,
        lastUsedAt: ord.createdAt || verifiedAt,
        hitCount: 1
      };
      verifiedNumbersMap[norm] = rec;
      newlySeeded.push(rec);
    }
  }

  seedVerifiedNumbersStore(Object.values(verifiedNumbersMap));
  if (newlySeeded.length > 0 && !SERVER_TEST_MODE) {
    saveVerifiedNumbersRegistry(newlySeeded);
  }
}

registerVerifiedNumberPersistHook((records) => {
  if (SERVER_TEST_MODE) return;
  for (const rec of records) {
    verifiedNumbersMap[rec.normalizedNumber] = rec;
  }
  saveVerifiedNumbersRegistry(records);
});

function markNumberVerifiedFromOrder(rawPhone: string, network: string) {
  const norm = normalizeGhanaPhoneNumber(rawPhone || '');
  if (!norm || network !== 'MTN' || !/^0[235][0-9]{8}$/.test(norm)) return;
  const nowIso = new Date().toISOString();
  const existing = verifiedNumbersMap[norm];
  const rec: VerifiedNumberRecord = {
    normalizedNumber: norm,
    network: 'MTN',
    accepted: true,
    source: existing?.source || 'order_verified',
    verifiedAt: existing?.verifiedAt || nowIso,
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
    lastUsedAt: nowIso,
    hitCount: (existing?.hitCount || 0) + 1
  };
  verifiedNumbersMap[norm] = rec;
  seedVerifiedNumbersStore([rec]);
  if (!SERVER_TEST_MODE) {
    saveVerifiedNumbersRegistry([rec]);
  }
}

function saveAdminTeam() {
  try {
    writeJsonAtomic(ADMIN_TEAM_FILE, {
      admins: adminUsers,
      invitations: adminInvitations,
      superAdminPurchaseEmails
    });
  } catch (e) {
    console.warn('[BundleBay] Failed to persist admin team:', e);
  }
  scheduleFirestoreCollectionSync('admin_team', async () => {
    await fsSetDoc(firestoreDb, 'admin_team', 'team', {
      admins: adminUsers,
      invitations: adminInvitations,
      superAdminPurchaseEmails,
      updatedAt: new Date().toISOString()
    });
  });
}

function saveAdminAudit() {
  try {
    writeJsonAtomic(ADMIN_AUDIT_FILE, adminAuditLogs.slice(0, 500));
  } catch (e) {
    console.warn('[BundleBay] Failed to persist admin audit logs:', e);
  }
  scheduleFirestoreCollectionSync('admin_audit_logs', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'admin_audit_logs',
      adminAuditLogs.slice(0, 300).map(l => ({ id: l.id, data: l }))
    );
  });
}

function savePromoCodes() {
  try {
    writeJsonAtomic(PROMO_CODES_FILE, promoCodes);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist promo codes:', e);
  }
  scheduleFirestoreCollectionSync('promo_codes', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'promo_codes',
      promoCodes.map(p => ({ id: p.id, data: p }))
    );
  });
}

function saveAiAdminRequests() {
  try {
    writeJsonAtomic(AI_ADMIN_REQUESTS_FILE, aiAdminRequests.slice(0, 500));
  } catch (e) {
    console.warn('[BundleBay] Failed to persist AI admin request notifications:', e);
  }
  scheduleFirestoreCollectionSync('ai_admin_requests', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'ai_admin_requests',
      aiAdminRequests.slice(0, 300).map(r => ({ id: r.id, data: r }))
    );
  });
}

function saveAgentSites() {
  try {
    writeJsonAtomic(AGENT_SITES_FILE, agentSites);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist agent sites:', e);
  }
  scheduleFirestoreCollectionSync('agent_sites', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'agent_sites',
      agentSites.map(a => ({ id: a.id, data: a }))
    );
  });
}

function saveAgentCustomers() {
  try {
    writeJsonAtomic(AGENT_CUSTOMERS_FILE, agentCustomers);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist agent customers:', e);
  }
  scheduleFirestoreCollectionSync('agent_customers', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'agent_customers',
      agentCustomers.slice(0, 1000).map(ac => ({ id: ac.id, data: ac }))
    );
  });
}

function saveGiftVouchers() {
  try {
    writeJsonAtomic(GIFT_VOUCHERS_FILE, giftVouchers);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist gift vouchers:', e);
  }
  scheduleFirestoreCollectionSync('gift_vouchers', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'gift_vouchers',
      giftVouchers.slice(0, 1000).map(v => ({ id: v.id, data: v }))
    );
  });
}

function saveAiConversations(changedId?: string) {
  try {
    writeJsonAtomic(AI_CONVERSATIONS_FILE, aiConversationsMap);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist customer AI conversations:', e);
  }
  if (changedId && aiConversationsMap[changedId]) {
    void persistDocToFirestore('ai_conversations', changedId, aiConversationsMap[changedId]);
  }
}

function saveAdminAiConversations(changedId?: string) {
  try {
    writeJsonAtomic(ADMIN_AI_CONVERSATIONS_FILE, adminAiConversationsMap);
  } catch (e) {
    console.warn('[BundleBay] Failed to persist admin AI conversations:', e);
  }
  if (changedId && adminAiConversationsMap[changedId]) {
    void persistDocToFirestore('admin_ai_conversations', changedId, adminAiConversationsMap[changedId]);
  }
}

function computeAgentProductPrice(basePriceGhs: number, agent?: AgentSite | null): { finalPriceGhs: number; markupGhs: number } {
  const cleanBase = Number(Number(basePriceGhs).toFixed(2));
  if (!agent) return { finalPriceGhs: cleanBase, markupGhs: 0 };
  const pct = Math.max(0, Number(agent.markupPercent || 0));
  const fixed = Math.max(0, Number(agent.markupFixedGhs || 0));
  const markup = Number(((cleanBase * pct) / 100 + fixed).toFixed(2));
  return {
    finalPriceGhs: Number((cleanBase + markup).toFixed(2)),
    markupGhs: markup
  };
}

function findAgentSiteBySlug(slug?: string | null): AgentSite | undefined {
  const cleanSlug = String(slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!cleanSlug) return undefined;
  return agentSites.find(a => a.slug.toLowerCase() === cleanSlug);
}

function createAiAdminRequest(params: {
  category?: AdminAiRequestCategory;
  priority?: AdminAiRequestPriority;
  title: string;
  summary: string;
  customerMessage: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  relatedOrderId?: string;
  agentId?: string;
  agentSlug?: string;
  skipPersist?: boolean;
}): AdminAiRequestNotification {
  const validCategories: AdminAiRequestCategory[] = [
    'order_issue',
    'custom_bulk_quote',
    'wallet_billing',
    'network_outage',
    'feature_request',
    'general_escalation'
  ];
  const validPriorities: AdminAiRequestPriority[] = ['low', 'normal', 'high', 'urgent'];
  const nowIso = new Date().toISOString();
  const item: AdminAiRequestNotification = {
    id: `REQ-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    category: validCategories.includes(params.category as AdminAiRequestCategory)
      ? (params.category as AdminAiRequestCategory)
      : 'general_escalation',
    priority: validPriorities.includes(params.priority as AdminAiRequestPriority)
      ? (params.priority as AdminAiRequestPriority)
      : 'normal',
    title: String(params.title || 'Customer Request via AI').trim().slice(0, 140),
    summary: String(params.summary || params.customerMessage).trim().slice(0, 600),
    customerMessage: String(params.customerMessage || '').trim().slice(0, 1200),
    customerName: params.customerName ? String(params.customerName).trim().slice(0, 80) : undefined,
    customerEmail: params.customerEmail ? String(params.customerEmail).trim().slice(0, 120) : undefined,
    customerPhone: params.customerPhone ? String(params.customerPhone).trim().slice(0, 24) : undefined,
    relatedOrderId: params.relatedOrderId ? String(params.relatedOrderId).trim().toUpperCase().slice(0, 32) : undefined,
    agentId: params.agentId,
    agentSlug: params.agentSlug,
    status: 'new',
    createdAt: nowIso,
    updatedAt: nowIso
  };
  aiAdminRequests.unshift(item);
  if (aiAdminRequests.length > 500) aiAdminRequests.pop();
  if (!params.skipPersist) {
    saveAiAdminRequests();
  }
  return item;
}

function saveReferrals() {
  try {
    writeJsonAtomic(REFERRALS_FILE, referrals.slice(0, 2000));
  } catch (e) {
    console.warn('[BundleBay] Failed to persist referrals:', e);
  }
  scheduleFirestoreCollectionSync('referrals', async () => {
    await fsBatchUpsert(
      firestoreDb,
      'referrals',
      referrals.slice(0, 1000).map(r => ({ id: r.id, data: r }))
    );
  });
}

function normalizeReferralCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 20);
}

function generateUniqueReferralCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `BB-${suffix}`;
    if (!customers.some(c => (c.referralCode || '').toUpperCase() === candidate)) {
      return candidate;
    }
  }
  return `BB-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function ensureCustomerReferralCode(customer: CustomerRecord): string {
  if (customer.referralCode && /^BB-[A-Z0-9]{4,12}$/.test(customer.referralCode)) {
    return customer.referralCode;
  }
  customer.referralCode = generateUniqueReferralCode();
  if (typeof customer.referralCreditsGhs !== 'number') customer.referralCreditsGhs = 0;
  if (typeof customer.referralQualifiedCount !== 'number') customer.referralQualifiedCount = 0;
  if (typeof customer.referralCycleProgress !== 'number') customer.referralCycleProgress = 0;
  if (typeof customer.referralTotalEarnedGhs !== 'number') customer.referralTotalEarnedGhs = 0;
  if (!SERVER_TEST_MODE) {
    saveCustomers();
    void persistDocToFirestore('customers', customer.uid, customer);
  }
  return customer.referralCode;
}

function maskReferralFriendName(r: ReferralRecord): string {
  const rawName = String(r.referredDisplayName || '').trim();
  if (rawName && !rawName.includes('@')) {
    const parts = rawName.split(/\s+/);
    if (parts.length > 1) return `${parts[0]} ${parts[1][0]}.`;
    return parts[0].length > 3 ? `${parts[0].slice(0, 3)}***` : `${parts[0]}*`;
  }
  const email = String(r.referredEmail || '').trim();
  if (email.includes('@')) {
    const [local, dom] = email.split('@');
    return `${local.slice(0, 2)}***@${dom}`;
  }
  return 'Invited Friend';
}

function hasCustomerPlacedVerifiedOrder(customer: CustomerRecord): boolean {
  const cleanEmail = (customer.email || '').toLowerCase();
  return orders.some(
    o =>
      o.paymentStatus === 'verified' &&
      ((customer.uid && o.userId === customer.uid) || (cleanEmail && o.userEmail?.toLowerCase() === cleanEmail))
  );
}

function buildReferralSummaryForCustomer(customer: CustomerRecord, reqOrigin?: string): ReferralSummary {
  const referralCode = ensureCustomerReferralCode(customer);
  const baseOrigin =
    reqOrigin ||
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.replace(/\/+$/, '') : 'https://bundlebaygh.com');
  const shareUrl = `${baseOrigin}/?ref=${encodeURIComponent(referralCode)}`;
  const myRefs = referrals.filter(r => r.referrerUid === customer.uid);
  const maskedRefs: ReferralMaskedFriend[] = myRefs
    .slice(0, 50)
    .map(r => ({
      id: r.id,
      displayName: maskReferralFriendName(r),
      status: r.status,
      createdAt: r.createdAt,
      qualifiedAt: r.qualifiedAt
    }));

  return {
    referralCode,
    shareUrl,
    creditsGhs: Number((customer.referralCreditsGhs || 0).toFixed(2)),
    cycleProgress: Math.max(0, Math.min(4, Number(customer.referralCycleProgress || 0))),
    cycleTarget: 5,
    totalQualifiedFriends: Number(customer.referralQualifiedCount || myRefs.filter(r => r.status === 'qualified').length),
    totalInvitedFriends: myRefs.length,
    totalEarnedGhs: Number((customer.referralTotalEarnedGhs || 0).toFixed(2)),
    referredByCode: customer.referredByCode,
    hasPlacedFirstOrder: hasCustomerPlacedVerifiedOrder(customer),
    referrals: maskedRefs
  };
}

function attributeReferralForCustomer(
  customer: CustomerRecord,
  rawCode: string,
  options?: { phoneHint?: string; skipPersist?: boolean }
): { ok: boolean; error?: string; referral?: ReferralRecord } {
  const cleanCode = normalizeReferralCode(rawCode);
  if (!cleanCode) {
    return { ok: false, error: 'Please enter a valid referral code.' };
  }

  const referrer = customers.find(c => (c.referralCode || '').toUpperCase() === cleanCode);
  if (!referrer) {
    return { ok: false, error: 'Referral code not found. Double-check the code with your friend.' };
  }

  // Strict self-referral prevention across UID, email, and normalized phone
  const custEmail = (customer.email || '').trim().toLowerCase();
  const refEmail = (referrer.email || '').trim().toLowerCase();
  const custPhone = normalizeGhanaPhoneNumber(options?.phoneHint || customer.phone || '');
  const refPhone = normalizeGhanaPhoneNumber(referrer.phone || '');

  if (
    referrer.uid === customer.uid ||
    (custEmail && refEmail && custEmail === refEmail) ||
    (/^0[235][0-9]{8}$/.test(custPhone) && /^0[235][0-9]{8}$/.test(refPhone) && custPhone === refPhone)
  ) {
    return { ok: false, error: 'You cannot apply your own referral code.' };
  }

  if (customer.referredByUid) {
    if (customer.referredByUid === referrer.uid) {
      const existingSame = referrals.find(r => r.referredUid === customer.uid && r.referrerUid === referrer.uid);
      return { ok: true, referral: existingSame };
    }
    return { ok: false, error: 'A referral code is already linked to your account.' };
  }

  if (hasCustomerPlacedVerifiedOrder(customer)) {
    return { ok: false, error: 'Referral codes can only be applied before your first paid order.' };
  }

  const nowIso = new Date().toISOString();
  const newRef: ReferralRecord = {
    id: `REF-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
    referrerUid: referrer.uid,
    referrerCode: referrer.referralCode || cleanCode,
    referredUid: customer.uid,
    referredEmail: customer.email,
    referredDisplayName: customer.displayName,
    referredPhone: /^0[235][0-9]{8}$/.test(custPhone) ? custPhone : undefined,
    status: 'joined',
    createdAt: nowIso,
    updatedAt: nowIso
  };

  referrals.unshift(newRef);
  customer.referredByUid = referrer.uid;
  customer.referredByCode = referrer.referralCode || cleanCode;

  if (!options?.skipPersist && !SERVER_TEST_MODE) {
    saveReferrals();
    saveCustomers();
    void Promise.all([
      persistDocToFirestore('referrals', newRef.id, newRef),
      persistDocToFirestore('customers', customer.uid, customer)
    ]);
  }

  return { ok: true, referral: newRef };
}

function notifyAdminOfUnverifiedMtnOrder(order: OrderRecord, reasonText?: string, skipPersist = false) {
  const alreadyNotified = aiAdminRequests.some(
    r => r.relatedOrderId === order.id && r.title.startsWith('Unverified MTN Order')
  );
  if (alreadyNotified) return;

  const cleanReason = reasonText || order.unverifiedMtnReason || 'Number not verified under MTN Up2U';
  createAiAdminRequest({
    category: 'order_issue',
    priority: 'high',
    title: `Unverified MTN Order (${order.recipientPhone})`,
    summary: `Order ${order.id} (${order.bundleName}, GH₵ ${Number(order.priceGhs).toFixed(2)}) was placed for unverified MTN number ${order.recipientPhone}. Early delivery is not guaranteed — admin review/handling needed. Details: ${cleanReason}.`,
    customerMessage: `Customer placed unverified MTN order ${order.id} for ${order.recipientPhone} after delivery-delay notice.`,
    customerName: order.customerName,
    customerEmail: order.userEmail,
    customerPhone: order.recipientPhone,
    relatedOrderId: order.id,
    agentId: order.agentId,
    agentSlug: order.agentSlug,
    skipPersist
  });
}

function evaluatePromoCode(rawCode: string, basePriceGhs: number): {
  valid: boolean;
  promo?: PromoCodeRecord;
  discountGhs: number;
  finalPriceGhs: number;
  error?: string;
} {
  if (!systemConfig.promosVisible) {
    return { valid: false, discountGhs: 0, finalPriceGhs: basePriceGhs, error: 'Promotions are currently closed on the storefront.' };
  }
  const cleanCode = String(rawCode || '').trim().toUpperCase();
  if (!cleanCode) {
    return { valid: false, discountGhs: 0, finalPriceGhs: basePriceGhs, error: 'Please enter a promo code.' };
  }
  const promo = promoCodes.find(p => p.code.toUpperCase() === cleanCode);
  if (!promo || !promo.active) {
    return { valid: false, discountGhs: 0, finalPriceGhs: basePriceGhs, error: 'Invalid or inactive promo code.' };
  }
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now()) {
    return { valid: false, discountGhs: 0, finalPriceGhs: basePriceGhs, error: 'This promo code has expired.' };
  }
  if (typeof promo.maxUses === 'number' && promo.maxUses > 0 && promo.usedCount >= promo.maxUses) {
    return { valid: false, discountGhs: 0, finalPriceGhs: basePriceGhs, error: 'This promo code has reached its redemption limit.' };
  }
  if (typeof promo.minOrderGhs === 'number' && basePriceGhs < promo.minOrderGhs) {
    return {
      valid: false,
      discountGhs: 0,
      finalPriceGhs: basePriceGhs,
      error: `Minimum order of GH₵ ${promo.minOrderGhs.toFixed(2)} required for code ${promo.code}.`
    };
  }
  let discount = promo.discountType === 'percent'
    ? (basePriceGhs * promo.discountValue) / 100
    : promo.discountValue;
  discount = Math.max(0, Math.min(discount, Math.max(0, basePriceGhs - 0.5)));
  discount = Number(discount.toFixed(2));
  const finalPrice = Number(Math.max(0.5, basePriceGhs - discount).toFixed(2));
  return {
    valid: true,
    promo,
    discountGhs: discount,
    finalPriceGhs: finalPrice
  };
}

function pushNotification(params: {
  userId?: string;
  userEmail: string;
  type: AppNotification['type'];
  title: string;
  message: string;
  linkView?: string;
  referenceId?: string;
}) {
  const notif: AppNotification = {
    id: `NTF-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
    userId: params.userId || params.userEmail,
    userEmail: params.userEmail,
    type: params.type,
    title: params.title,
    message: params.message,
    read: false,
    createdAt: new Date().toISOString(),
    linkView: params.linkView,
    referenceId: params.referenceId
  };
  appNotifications.unshift(notif);
  if (appNotifications.length > 500) appNotifications.pop();
  saveNotifications();
  return notif;
}

// Scheduled Server-Side Price Alert Monitor
function runPriceAlertMonitor(): { checked: number; triggered: number } {
  const now = new Date().toISOString();
  let checked = 0;
  let triggered = 0;

  try {
    for (const alert of priceAlerts) {
      if (alert.status !== 'active') continue;
      checked++;
      alert.lastCheckedAt = now;

      const product = products.find(p => p.id === alert.bundleId);
      if (!product) continue;

      // Confirm product and network availability
      const netOpen =
        (product.network === 'MTN' && systemConfig.mtnEnabled) ||
        (product.network === 'Telecel' && systemConfig.telecelEnabled) ||
        (product.network === 'AT' && systemConfig.atEnabled);

      alert.currentPriceGhs = product.priceGhs;

      if (!product.inStock || !netOpen) continue;

      if (product.priceGhs <= alert.targetPriceGhs) {
        // Prevent duplicate notification for the exact same unchanged price
        if (alert.lastNotifiedPrice !== product.priceGhs) {
          alert.status = 'triggered';
          alert.triggeredAt = now;
          alert.triggeredPriceGhs = product.priceGhs;
          alert.lastNotifiedPrice = product.priceGhs;
          alert.updatedAt = now;
          alert.notificationChannelMessage = 'In-app notification delivered (external email/push service not configured)';
          triggered++;

          pushNotification({
            userId: alert.userId,
            userEmail: alert.userEmail,
            type: 'price_alert',
            title: `Price Drop Alert: ${product.name}`,
            message: `${product.network} ${product.volumeGb}GB is now GH₵ ${product.priceGhs.toFixed(2)} — at or below your target of GH₵ ${alert.targetPriceGhs.toFixed(2)}!`,
            linkView: 'price-alerts',
            referenceId: alert.id
          });
        }
      }
    }

    if (checked > 0 || triggered > 0) {
      savePriceAlerts();
    }

    priceMonitorTelemetry.lastRunAt = now;
    priceMonitorTelemetry.totalRuns++;
    priceMonitorTelemetry.lastRunChecked = checked;
    priceMonitorTelemetry.lastRunTriggered = triggered;
    priceMonitorTelemetry.lastError = null;
  } catch (err: any) {
    priceMonitorTelemetry.lastError = err?.message || 'Monitor execution error';
  }

  return { checked, triggered };
}

// Hydrate V4 persistent files on startup
try {
  if (fs.existsSync(PRICE_ALERTS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(PRICE_ALERTS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) priceAlerts = parsed;
  }
  if (fs.existsSync(SUPPORT_TICKETS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(SUPPORT_TICKETS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) supportTickets = parsed;
  }
  if (fs.existsSync(NOTIFICATIONS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(NOTIFICATIONS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) appNotifications = parsed;
  }
  if (fs.existsSync(VERIFICATION_LOGS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(VERIFICATION_LOGS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) verificationLogs = parsed;
  }
  if (fs.existsSync(ADMIN_TEAM_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(ADMIN_TEAM_FILE, 'utf-8'));
    if (Array.isArray(parsed?.admins) && parsed.admins.length > 0) {
      adminUsers = parsed.admins;
    }
    if (Array.isArray(parsed?.invitations)) {
      adminInvitations = parsed.invitations;
    }
    if (Array.isArray(parsed?.superAdminPurchaseEmails)) {
      superAdminPurchaseEmails = Array.from(
        new Set(
          parsed.superAdminPurchaseEmails
            .map((e: any) => normalizeAdminPurchaseEmail(e))
            .filter(Boolean)
        )
      );
    }
  }
  if (fs.existsSync(ADMIN_AUDIT_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(ADMIN_AUDIT_FILE, 'utf-8'));
    if (Array.isArray(parsed)) adminAuditLogs = parsed;
  }
  if (fs.existsSync(PROMO_CODES_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(PROMO_CODES_FILE, 'utf-8'));
    if (Array.isArray(parsed)) promoCodes = parsed;
  }
  if (fs.existsSync(AI_ADMIN_REQUESTS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(AI_ADMIN_REQUESTS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) aiAdminRequests = parsed;
  }
  if (fs.existsSync(AGENT_SITES_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(AGENT_SITES_FILE, 'utf-8'));
    if (Array.isArray(parsed)) agentSites = parsed;
  }
  if (fs.existsSync(AGENT_CUSTOMERS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(AGENT_CUSTOMERS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) agentCustomers = parsed;
  }
  if (fs.existsSync(GIFT_VOUCHERS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(GIFT_VOUCHERS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) giftVouchers = parsed;
  }
  if (fs.existsSync(AI_CONVERSATIONS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(AI_CONVERSATIONS_FILE, 'utf-8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) aiConversationsMap = parsed;
  }
  if (fs.existsSync(ADMIN_AI_CONVERSATIONS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(ADMIN_AI_CONVERSATIONS_FILE, 'utf-8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) adminAiConversationsMap = parsed;
  }
  if (fs.existsSync(VERIFIED_NUMBERS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(VERIFIED_NUMBERS_FILE, 'utf-8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) verifiedNumbersMap = parsed;
  }
  if (fs.existsSync(REFERRALS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(REFERRALS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) referrals = parsed;
  }
  seedVerifiedNumbersFromHistory();
  setTimeout(() => resumePendingDeferredVerifications(), 1200).unref?.();
} catch (e) {
  console.warn('[BundleBay] V4 persistent state hydration notice:', e);
}

if (!IS_SERVERLESS) {
  // Start reliable background price monitoring every 60 seconds (independent of open browsers)
  setInterval(() => {
    runPriceAlertMonitor();
  }, 60000).unref();

  // Periodic rate-limit bucket pruning & background in-flight carrier status sync (every 3 mins)
  setInterval(async () => {
    const now = Date.now();
    for (const [k, entry] of rateLimitBuckets.entries()) {
      if (now > entry.resetAt) rateLimitBuckets.delete(k);
    }
  if (!checkApiConfigured().isDataSikaLinked || SERVER_TEST_MODE) return;
  const activeOrders = orders.filter(
    o =>
      o.paymentStatus === 'verified' &&
      o.providerOrderReference &&
      o.fulfillmentStatus !== 'delivered' &&
      o.lifecycleStatus !== 'completed' &&
      o.lifecycleStatus !== 'refunded'
  );
  let dirty = false;
  for (const ord of activeOrders.slice(0, 15)) {
    try {
      const prevStatus = ord.fulfillmentStatus;
      const statusRes = await trackDataSikaOrderStatus(ord.providerOrderReference!, false, {
        alternateReferences: ord.providerAltReferences,
        phoneNumber: ord.normalizedNumber || ord.recipientPhone,
        network: ord.network,
        capacityGb: Number(String(ord.bundleSize || '').replace(/[^\d.]/g, '')) || undefined,
        createdAt: ord.createdAt
      });
      if (!statusRes.success) continue;
      if (statusRes.orderReference && statusRes.orderReference !== ord.providerOrderReference) {
        ord.providerOrderReference = statusRes.orderReference;
        dirty = true;
      }
      if (statusRes.supplierReference) {
        ord.providerTransactionRef = statusRes.supplierReference;
        dirty = true;
      }
      if (typeof statusRes.amountCharged === 'number' && Number.isFinite(statusRes.amountCharged)) {
        ord.supplierCostGhs = statusRes.amountCharged;
        dirty = true;
      }
      ord.heldForReview = Boolean(statusRes.heldForReview);
      ord.providerFulfillmentStatus = statusRes.status;

      if (statusRes.status === 'DELIVERED') {
        ord.fulfillmentStatus = 'delivered';
        ord.lifecycleStatus = 'completed';
        ord.heldForReview = false;
        ord.providerEta = 'Delivered';
        ord.notes = `Delivered to ${ord.recipientPhone} on ${ord.network} network`;
        ord.updatedAt = new Date().toISOString();
        dirty = true;
        await syncOrderToFirestoreRest(ord);
        if (prevStatus !== 'delivered' && (ord.userId || ord.userEmail)) {
          pushNotification({
            userId: ord.userId || ord.userEmail || '',
            userEmail: ord.userEmail || '',
            type: 'order_update',
            title: `Order Delivered (${ord.id})`,
            message: `${ord.bundleName} has been delivered to ${ord.recipientPhone}.`,
            linkView: 'tracking',
            referenceId: ord.id
          });
        }
      } else if (statusRes.status === 'REFUNDED') {
        ord.supplierRefunded = true;
        ord.fulfillmentStatus = 'manual_review';
        ord.lifecycleStatus = 'manual_review';
        ord.flaggedForReview = true;
        ord.flaggedReason = 'Supplier could not fulfill bundle and auto-refunded merchant balance. Admin action required.';
        ord.notes = `Order ${ord.id} is undergoing operator review for ${ord.recipientPhone}.`;
        ord.updatedAt = new Date().toISOString();
        dirty = true;
        await syncOrderToFirestoreRest(ord);
      } else if (statusRes.status === 'FAILED') {
        ord.fulfillmentStatus = 'failed';
        ord.lifecycleStatus = 'failed';
        ord.notes = sanitizeGatewayText(statusRes.error) || 'Carrier rejected transaction';
        ord.updatedAt = new Date().toISOString();
        dirty = true;
        await syncOrderToFirestoreRest(ord);
      }
    } catch {
      // Quietly continue
    }
  }
    if (dirty) saveOrders();
  }, 180000).unref();
}

// Strictly zero fabricated or seeded orders, transactions, or customers.

// Restore custom prices & custom bundles from persistent file on server boot (pruned to DataSika 27 SKUs)
try {
  if (fs.existsSync(CUSTOM_PRICES_FILE)) {
    const raw = fs.readFileSync(CUSTOM_PRICES_FILE, 'utf-8');
    const overrides: Record<string, any> = JSON.parse(raw);
    products = INITIAL_PRODUCTS.map(p => {
      if (overrides[p.id]) {
        return {
          ...p,
          priceGhs: typeof overrides[p.id].priceGhs === 'number' && overrides[p.id].priceGhs > 0 ? overrides[p.id].priceGhs : p.priceGhs,
          inStock: typeof overrides[p.id].inStock === 'boolean' ? overrides[p.id].inStock : p.inStock
        };
      }
      return { ...p };
    });
    for (const [id, entry] of Object.entries(overrides)) {
      if (
        entry &&
        entry.isCustom &&
        entry.bundleCategory !== 'mashup' &&
        entry.network &&
        entry.name &&
        CANONICAL_SUPPORTED_KEYS.has(`${entry.network}:${entry.volumeGb}`) &&
        !products.some(p => p.id === id)
      ) {
        products.push(entry as DataBundle);
      }
    }
    console.log('[BundleBay] Restored custom product prices for DataSika 27-SKU catalog.');
  }
} catch (e) {
  console.warn('[BundleBay] Could not restore custom prices:', e);
}

// Restore system config & network switches on boot
try {
  if (fs.existsSync(SYSTEM_CONFIG_FILE)) {
    const raw = fs.readFileSync(SYSTEM_CONFIG_FILE, 'utf-8');
    const savedConfig = JSON.parse(raw);
    if (savedConfig && typeof savedConfig === 'object') {
      systemConfig = {
        ...systemConfig,
        ...savedConfig,
        mashupEnabled: false,
        mashupOpen: false,
        founderContent: normalizeFounderContent(savedConfig.founderContent || systemConfig.founderContent)
      };
      console.log('[BundleBay] Restored system configuration from persistent store.');
    }
  }
} catch (e) {
  console.warn('[BundleBay] Could not restore system config:', e);
}

// Restore custom speed notices on server boot
try {
  if (fs.existsSync(CUSTOM_NOTICES_FILE)) {
    const raw = fs.readFileSync(CUSTOM_NOTICES_FILE, 'utf-8');
    const savedNotices = JSON.parse(raw);
    if (Array.isArray(savedNotices) && savedNotices.length > 0) {
      systemConfig.speedNotices = savedNotices;
      console.log('[BundleBay] Restored custom delivery speed notices from persistent store.');
    }
  }
} catch (e) {
  console.warn('[BundleBay] Could not restore custom notices:', e);
}

// Restore real orders from persistent store (never inject fake or seeded orders)
try {
  if (fs.existsSync(ORDERS_FILE)) {
    const raw = fs.readFileSync(ORDERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      orders = parsed;
      console.log(`[BundleBay] Restored ${orders.length} real orders from persistent store.`);
    }
  }
} catch (e) {
  console.warn('[BundleBay] Could not restore orders:', e);
  orders = [];
}

// Restore real transactions from persistent store
try {
  if (fs.existsSync(TRANSACTIONS_FILE)) {
    const raw = fs.readFileSync(TRANSACTIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      transactions = parsed;
      console.log(`[BundleBay] Restored ${transactions.length} verified transactions from persistent store.`);
    }
  }
} catch (e) {
  console.warn('[BundleBay] Could not restore transactions:', e);
  transactions = [];
}

// Restore real customers from persistent store
try {
  if (fs.existsSync(CUSTOMERS_FILE)) {
    const raw = fs.readFileSync(CUSTOMERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      customers = parsed.map((c: CustomerRecord) => ({
        ...c,
        walletBalanceGhs: Number.isFinite(Number(c.walletBalanceGhs)) ? Number(Number(c.walletBalanceGhs).toFixed(2)) : 0
      }));
      console.log(`[BundleBay] Restored ${customers.length} customer records from persistent store.`);
    }
  }
} catch (e) {
  console.warn('[BundleBay] Could not restore customers:', e);
  customers = [];
}

// Restore wallet ledger transactions from persistent store
try {
  if (fs.existsSync(WALLET_TXNS_FILE)) {
    const raw = fs.readFileSync(WALLET_TXNS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      walletTransactions = parsed;
      console.log(`[BundleBay] Restored ${walletTransactions.length} wallet transactions from persistent store.`);
    }
  }
} catch (e) {
  console.warn('[BundleBay] Could not restore wallet transactions:', e);
  walletTransactions = [];
}

// Helpers
function logAdminAction(
  adminEmail: string,
  adminRole: any,
  action: string,
  details: Record<string, unknown>,
  targetRecord?: string,
  reason?: string,
  beforeState?: Record<string, unknown>,
  afterState?: Record<string, unknown>
) {
  const log: AdminAuditLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    adminEmail,
    adminRole,
    action,
    targetRecord,
    reason,
    details,
    beforeState,
    afterState
  };
  adminAuditLogs.unshift(log);
  if (adminAuditLogs.length > 500) adminAuditLogs.pop();
  saveAdminAudit();
  return log;
}

function generateOrderId(prefix: 'BB' | 'ORD' = 'BB'): string {
  // Unambiguous uppercase alphanumeric charset (letters & numbers)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const genSeg = (len: number) => {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += chars[crypto.randomInt(0, chars.length)];
    }
    return out;
  };
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = `${prefix}-${genSeg(4)}-${genSeg(4)}-${genSeg(3)}`;
    const body = candidate.slice(prefix.length + 1).replace(/-/g, '');
    if (/[A-Z]/.test(body) && /[0-9]/.test(body)) {
      return candidate;
    }
  }
  return `BB-${genSeg(4)}-${genSeg(4)}-${genSeg(3)}`;
}

// Ghanaian phone validation logic
function validateGhanaPhone(phoneInput: string, targetNetwork?: MobileNetwork): NumberVerificationResult {
  if (!phoneInput) {
    return { valid: false, formattedNumber: '', detectedNetwork: 'Unknown', matchesSelectedNetwork: false, error: 'Phone number is required.' };
  }
  let clean = phoneInput.replace(/[\s\-()]/g, '');
  if (clean.startsWith('+233')) {
    clean = '0' + clean.slice(4);
  } else if (clean.startsWith('233')) {
    clean = '0' + clean.slice(3);
  }

  if (!/^0[235][0-9]{8}$/.test(clean)) {
    return {
      valid: false,
      formattedNumber: clean,
      detectedNetwork: 'Unknown',
      matchesSelectedNetwork: false,
      error: 'Invalid Ghanaian number format. Must be a 10-digit number starting with 02, 03, or 05.'
    };
  }

  const prefix = clean.substring(0, 3);
  let detected: MobileNetwork | 'Unknown' = 'Unknown';

  // MTN Ghana: 024, 025, 053, 054, 055, 059
  if (['024', '025', '053', '054', '055', '059'].includes(prefix)) {
    detected = 'MTN';
  }
  // Telecel Ghana (formerly Vodafone): 020, 050
  else if (['020', '050'].includes(prefix)) {
    detected = 'Telecel';
  }
  // AT Ghana (formerly AirtelTigo): 026, 056, 027, 057
  else if (['026', '056', '027', '057'].includes(prefix)) {
    detected = 'AT';
  }

  const matches = targetNetwork ? detected === targetNetwork : true;

  return {
    valid: true,
    formattedNumber: clean,
    detectedNetwork: detected,
    matchesSelectedNetwork: matches,
    carrierStatus: 'ACTIVE'
  };
}

// Ghana Mobile Money SIM Registered Name Lookup via Paystack (MTN, Telecel, AT)
const momoNameCache = new Map<string, { result: MomoLookupResult; expiresAt: number }>();
const momoInFlight = new Map<string, Promise<MomoLookupResult>>();
const MOMO_CACHE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_GHANA_MOMO_CODES: Record<MobileNetwork, string> = { MTN: 'MTN', Telecel: 'VOD', AT: 'ATL' };
let cachedMomoBankCodes: { codes: Record<MobileNetwork, string>; expiresAt: number } | null = null;
let bankCodeRefreshInFlight: Promise<Record<MobileNetwork, string>> | null = null;

async function refreshGhanaMomoBankCodes(paystackSecret: string): Promise<Record<MobileNetwork, string>> {
  if (bankCodeRefreshInFlight) return bankCodeRefreshInFlight;
  bankCodeRefreshInFlight = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const resp = await fetch('https://api.paystack.co/bank?currency=GHS&type=mobile_money', {
        headers: { Authorization: `Bearer ${paystackSecret}` },
        signal: controller.signal
      });
      clearTimeout(timer);
      if (resp.ok) {
        const json: any = await resp.json();
        const list = Array.isArray(json?.data) ? json.data : [];
        const resolved = { ...DEFAULT_GHANA_MOMO_CODES };
        for (const item of list) {
          const name = String(item?.name || '').toLowerCase();
          const code = String(item?.code || '').trim();
          if (!code) continue;
          if (name.includes('mtn')) resolved.MTN = code;
          else if (name.includes('telecel') || name.includes('vodafone')) resolved.Telecel = code;
          else if (name.includes('airteltigo') || name.includes('at ') || name.includes('tigo') || code.toUpperCase() === 'ATL') resolved.AT = code;
        }
        cachedMomoBankCodes = { codes: resolved, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
        return resolved;
      }
    } catch {
      // Fall back safely to Paystack's canonical Ghana MoMo codes
    } finally {
      bankCodeRefreshInFlight = null;
    }
    return DEFAULT_GHANA_MOMO_CODES;
  })();
  return bankCodeRefreshInFlight;
}

function getGhanaMomoBankCodesFast(paystackSecret: string): Record<MobileNetwork, string> {
  if (cachedMomoBankCodes && Date.now() < cachedMomoBankCodes.expiresAt) {
    return cachedMomoBankCodes.codes;
  }
  // Never block an active checkout dial on fetching static bank codes; use canonical codes and refresh in background
  refreshGhanaMomoBankCodes(paystackSecret).catch(() => {});
  return cachedMomoBankCodes?.codes || DEFAULT_GHANA_MOMO_CODES;
}

// Warm bank codes once on startup if Paystack key is present
{
  const startupPaystackKey = cleanEnvSecret(process.env.PAYSTACK_SECRET_KEY);
  if (startupPaystackKey && startupPaystackKey !== 'MY_PAYSTACK_SECRET_KEY') {
    refreshGhanaMomoBankCodes(startupPaystackKey).catch(() => {});
  }
}

async function lookupMomoRegisteredName(
  phoneInput: string,
  preferredNetwork?: MobileNetwork
): Promise<MomoLookupResult> {
  const checkedAt = new Date().toISOString();
  const validation = validateGhanaPhone(phoneInput, preferredNetwork);
  const detectedNet: MobileNetwork | 'Unknown' =
    validation.detectedNetwork !== 'Unknown'
      ? validation.detectedNetwork
      : preferredNetwork || 'Unknown';

  if (!validation.valid || detectedNet === 'Unknown') {
    return {
      status: 'not_registered',
      registeredName: null,
      network: detectedNet,
      message: 'Not registered with MoMo — you can still continue checkout',
      checkedAt
    };
  }

  const normalizedPhone = validation.formattedNumber;
  const cacheKey = `${detectedNet}:${normalizedPhone}`;
  const cached = momoNameCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.result;
  }

  const existingFlight = momoInFlight.get(cacheKey);
  if (existingFlight) {
    return existingFlight;
  }

  const secKey = cleanEnvSecret(process.env.PAYSTACK_SECRET_KEY);
  if (!secKey || secKey === 'MY_PAYSTACK_SECRET_KEY') {
    return {
      status: 'unconfigured',
      registeredName: null,
      network: detectedNet,
      message: 'MoMo SIM name check requires payment gateway key',
      checkedAt
    };
  }

  const bankCodes = getGhanaMomoBankCodesFast(secKey);
  const bankCode = bankCodes[detectedNet];

  const storeCache = (resObj: MomoLookupResult) => {
    if (resObj.status === 'registered' || resObj.status === 'not_registered') {
      momoNameCache.set(cacheKey, { result: resObj, expiresAt: Date.now() + MOMO_CACHE_TTL_MS });
    }
    return resObj;
  };

  const flightPromise = (async (): Promise<MomoLookupResult> => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3200);
      const resp = await fetch(
        `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(normalizedPhone)}&bank_code=${encodeURIComponent(bankCode)}`,
        {
          headers: { Authorization: `Bearer ${secKey}` },
          signal: controller.signal
        }
      );
      clearTimeout(timer);
      const json: any = await resp.json().catch(() => ({}));

      if (resp.ok && json?.status && json?.data?.account_name) {
        return storeCache({
          status: 'registered',
          registeredName: String(json.data.account_name).trim(),
          network: detectedNet,
          bankCode,
          message: 'Registered MoMo SIM holder verified',
          checkedAt
        });
      }

      const msg = String(json?.message || '');
      const isCapabilityError = /unsupported|not supported|cannot resolve bank/i.test(msg);

      if (!isCapabilityError && (resp.status === 422 || resp.status === 404 || resp.status === 400 || json?.status === false)) {
        return storeCache({
          status: 'not_registered',
          registeredName: null,
          network: detectedNet,
          bankCode,
          message: 'Not registered with MoMo — checkout can still continue',
          checkedAt
        });
      }

      // Secondary lookup via transferrecipient creation (cleanly deleted immediately) when bank/resolve is unsupported for mobile money on a live key
      if (isCapabilityError && secKey.startsWith('sk_live_')) {
        const trController = new AbortController();
        const trTimer = setTimeout(() => trController.abort(), 3200);
        const trResp = await fetch('https://api.paystack.co/transferrecipient', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            type: 'mobile_money',
            name: 'BundleBay Lookup',
            account_number: normalizedPhone,
            bank_code: bankCode,
            currency: 'GHS'
          }),
          signal: trController.signal
        });
        clearTimeout(trTimer);
        const trJson: any = await trResp.json().catch(() => ({}));
        const recipientCode = trJson?.data?.recipient_code;
        if (recipientCode) {
          fetch(`https://api.paystack.co/transferrecipient/${encodeURIComponent(recipientCode)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${secKey}` }
          }).catch(() => {});
        }
        const acctName = String(trJson?.data?.details?.account_name || '').trim();
        if (trResp.ok && trJson?.status && acctName) {
          return storeCache({
            status: 'registered',
            registeredName: acctName,
            network: detectedNet,
            bankCode,
            message: 'Registered MoMo SIM holder verified',
            checkedAt
          });
        }
        if (trResp.status === 422 || trResp.status === 400 || trJson?.status === false) {
          return storeCache({
            status: 'not_registered',
            registeredName: null,
            network: detectedNet,
            bankCode,
            message: 'Not registered with MoMo — checkout can still continue',
            checkedAt
          });
        }
      }

      return {
        status: 'unavailable',
        registeredName: null,
        network: detectedNet,
        bankCode,
        message: 'MoMo directory temporarily unavailable — checkout continues normally',
        checkedAt
      };
    } catch {
      return {
        status: 'unavailable',
        registeredName: null,
        network: detectedNet,
        bankCode,
        message: 'MoMo directory timed out — checkout continues normally',
        checkedAt
      };
    } finally {
      momoInFlight.delete(cacheKey);
    }
  })();

  momoInFlight.set(cacheKey, flightPromise);
  return flightPromise;
}

// ==========================================
// PUBLIC CATALOGUE & SYSTEM STATUS
// ==========================================

function getActivePublicPromos(): PublicPromoSummary[] {
  if (!systemConfig.promosVisible) return [];
  const now = Date.now();
  return promoCodes
    .filter(p => {
      if (!p.active) return false;
      if (p.expiresAt && new Date(p.expiresAt).getTime() <= now) return false;
      if (typeof p.maxUses === 'number' && p.maxUses > 0 && p.usedCount >= p.maxUses) return false;
      return true;
    })
    .map(p => ({
      id: p.id,
      code: p.code,
      discountType: p.discountType,
      discountValue: p.discountValue,
      minOrderGhs: p.minOrderGhs,
      description: p.description,
      expiresAt: p.expiresAt
    }));
}

let latestCatalogSnapshot = {
  unavailableNetworks: [] as string[],
  available: true,
  syncedAt: new Date().toISOString()
};

async function syncDataSikaCatalogToProducts(forceRefresh = false) {
  const { snapshot, byKey } = await fetchDataSikaCatalog(forceRefresh, SERVER_TEST_MODE);
  latestCatalogSnapshot = {
    unavailableNetworks: snapshot.unavailableNetworks || [],
    available: snapshot.available,
    syncedAt: snapshot.syncedAt || new Date().toISOString()
  };
  systemConfig.unavailableNetworks = snapshot.unavailableNetworks || [];
  for (const p of products) {
    const match = byKey.get(`${p.network}:${p.volumeGb}`);
    if (match) {
      if (!match.productId.startsWith('fallback-')) {
        p.datasikaProductId = match.productId;
      }
      if (match.wholesalePriceGhs > 0) {
        p.wholesalePriceGhs = match.wholesalePriceGhs;
      }
    }
  }
  return snapshot;
}

if (!IS_SERVERLESS && !SERVER_TEST_MODE) {
  void syncDataSikaCatalogToProducts(false).catch(() => {});
}

app.get('/api/config', (_req: Request, res: Response) => {
  const apiStatus = checkApiConfigured();
  const promosVisible = Boolean(systemConfig.promosVisible);
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const isGeminiConfigured = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
  res.json({
    ...systemConfig,
    mashupEnabled: false,
    mashupOpen: false,
    founderContent: normalizeFounderContent(systemConfig.founderContent),
    promosVisible,
    activePublicPromos: getActivePublicPromos(),
    paystackConfigured: apiStatus.isPaystackLinked,
    datamartConfigured: apiStatus.isDataSikaLinked,
    datasikaConfigured: apiStatus.isDataSikaLinked,
    unavailableNetworks: latestCatalogSnapshot.unavailableNetworks,
    geminiConfigured: isGeminiConfigured,
    livePurchasingEnabled: apiStatus.isLiveEnabled,
    paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
    supportWhatsApp: systemConfig.whatsappSupportNumber
  });
});

app.get('/api/products', async (_req: Request, res: Response) => {
  if (!SERVER_TEST_MODE && isDataSikaConfigured()) {
    void syncDataSikaCatalogToProducts(false).catch(() => {});
  }
  const unavailableSet = new Set(latestCatalogSnapshot.unavailableNetworks || []);
  const available = products.map(p => {
    let networkOpen = true;
    if (p.network === 'MTN' && !systemConfig.mtnEnabled) networkOpen = false;
    if (p.network === 'Telecel' && !systemConfig.telecelEnabled) networkOpen = false;
    if (p.network === 'AT' && !systemConfig.atEnabled) networkOpen = false;
    if (unavailableSet.has(p.network)) networkOpen = false;
    return {
      ...p,
      inStock: p.inStock && networkOpen
    };
  });
  res.json({
    products: available,
    unavailableNetworks: latestCatalogSnapshot.unavailableNetworks,
    timestamp: new Date().toISOString()
  });
});

// Public promo code validation endpoint (supports single bundleId or bulk subtotalGhs)
app.post('/api/promo/validate', (req: Request, res: Response) => {
  const { code, bundleId, subtotalGhs } = req.body || {};
  let basePrice = 0;

  if (bundleId) {
    const product = products.find(p => p.id === bundleId);
    if (!product) {
      return res.status(404).json({ valid: false, error: 'Selected bundle not found.' });
    }
    basePrice = product.priceGhs;
  } else if (typeof subtotalGhs === 'number' && Number.isFinite(subtotalGhs) && subtotalGhs > 0) {
    basePrice = Number(subtotalGhs.toFixed(2));
  } else {
    return res.status(400).json({ valid: false, error: 'Provide a bundle or valid order subtotal.' });
  }

  const result = evaluatePromoCode(String(code || ''), basePrice);
  if (!result.valid) {
    return res.status(400).json({ valid: false, error: result.error });
  }
  res.json({
    valid: true,
    code: result.promo!.code,
    description: result.promo!.description,
    originalPriceGhs: basePrice,
    discountGhs: result.discountGhs,
    finalPriceGhs: result.finalPriceGhs
  });
});

// Phone number verification endpoint (Section 2: MTN Up2U Verification + All-Network MoMo SIM Name Lookup)
app.post('/api/lookup-momo-name', async (req: Request, res: Response) => {
  if (!checkIpRateLimit(req, 'momo_lookup', 45, 60 * 1000)) {
    return res.status(429).json({ error: 'Too many lookup requests. Please wait a moment.' });
  }
  const { phone, network } = req.body || {};
  const momo = await lookupMomoRegisteredName(String(phone || ''), network);
  res.json(momo);
});

app.post('/api/verify-number', async (req: Request, res: Response) => {
  const verifyStartMs = Date.now();
  const { phone, network, checkEligibility, userEmail, bundleCategory, forceRefresh } = req.body;
  const localCheck = validateGhanaPhone(phone, network);

  const recordVerification = (entry: Omit<VerificationLogEntry, 'id' | 'checkedAt'>) => {
    verificationLogs.unshift({
      id: `VER-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      checkedAt: new Date().toISOString(),
      ...entry
    });
    if (verificationLogs.length > 200) verificationLogs.pop();
    if (!isTestRequest(req)) saveVerificationLogs();
  };

  // If local format validation failed, return immediately
  if (!localCheck.valid) {
    recordVerification({
      phone: String(phone || ''),
      normalized: localCheck.formattedNumber || String(phone || ''),
      network: (network || (localCheck.detectedNetwork !== 'Unknown' ? localCheck.detectedNetwork : 'MTN')) as MobileNetwork,
      accepted: false,
      apiStatus: 'invalid_format',
      reason: localCheck.error,
      userEmail
    });
    return res.json(localCheck);
  }

  // Always resolve registered SIM / MoMo account name across ALL networks (non-blocking for checkout)
  const momoLookupPromise = lookupMomoRegisteredName(
    localCheck.formattedNumber,
    (localCheck.detectedNetwork !== 'Unknown' ? localCheck.detectedNetwork : network) as MobileNetwork
  );

  // Section 2: For MTN, verify within 7s + auto-retry (13s max budget);
  // after 13s in live mode, proceed without blocking customer and verify/auto-place in background (admin-only visibility)
  if (network === 'MTN' || localCheck.detectedNetwork === 'MTN' || checkEligibility) {
    const isTest = isTestRequest(req);
    const verifyPromise = Promise.race([
      verifyMtnNumbersBulk([localCheck.formattedNumber], isTest, {
        forceRefresh: Boolean(forceRefresh),
        maxWaitMs: 12400
      }),
      new Promise<{ status: 'unavailable'; error: string }>(resolve =>
        setTimeout(
          () =>
            resolve({
              status: 'unavailable',
              error: 'Verification timeout exceeded 13s limit.'
            }),
          12800
        )
      )
    ]);

    const momoCappedPromise = Promise.race([
      momoLookupPromise,
      new Promise<null>(resolve => setTimeout(() => resolve(null), 1400))
    ]);

    const [dmResult, momoLookup] = await Promise.all([verifyPromise, momoCappedPromise]);
    const verificationMs = Date.now() - verifyStartMs;

    if (dmResult.status === 'success' && 'results' in dmResult && dmResult.results && dmResult.results.length > 0) {
      const match = dmResult.results[0];
      const fromSavedRegistry = Boolean(dmResult.cached);
      if (match.accepted) {
        if (!fromSavedRegistry) {
          recordVerification({
            phone: localCheck.formattedNumber,
            normalized: match.normalized || localCheck.formattedNumber,
            network: 'MTN',
            accepted: true,
            apiStatus: 'success',
            userEmail
          });
        }
        return res.json({
          valid: true,
          formattedNumber: match.normalized || localCheck.formattedNumber,
          detectedNetwork: 'MTN',
          matchesSelectedNetwork: true,
          carrierStatus: 'ACTIVE',
          momoLookup,
          storedVerified: fromSavedRegistry,
          verificationMs,
          dataMartVerification: {
            accepted: true,
            normalized: match.normalized || localCheck.formattedNumber,
            reason: null,
            verifiedAt: verifiedNumbersMap[match.normalized || localCheck.formattedNumber]?.verifiedAt || new Date().toISOString(),
            apiStatus: 'success',
            storedVerified: fromSavedRegistry,
            verificationMs,
            gatewayMessage: fromSavedRegistry
              ? 'Verified & remembered automatically — instant checkout ready.'
              : 'Verified directly with live MTN carrier eligibility gateway.'
          }
        });
      } else {
        const isCheckUnavailable = match.reason === 'check_unavailable' || match.reason?.toLowerCase().includes('unavailable');

        // In live checkout when upstream is busy/unavailable, continue smoothly without delaying the customer
        if (isCheckUnavailable && !isTest) {
          recordVerification({
            phone: localCheck.formattedNumber,
            normalized: localCheck.formattedNumber,
            network: 'MTN',
            accepted: true,
            apiStatus: 'deferred_background',
            reason: 'Deferred after busy carrier check',
            userEmail
          });
          return res.json({
            valid: true,
            formattedNumber: localCheck.formattedNumber,
            detectedNetwork: 'MTN',
            matchesSelectedNetwork: true,
            carrierStatus: 'ACTIVE',
            momoLookup,
            verificationMs,
            dataMartVerification: {
              accepted: true,
              normalized: localCheck.formattedNumber,
              reason: null,
              verifiedAt: new Date().toISOString(),
              apiStatus: 'deferred_background',
              verificationMs,
              gatewayMessage: 'Ghanaian MTN recipient format verified — ready to proceed.'
            }
          });
        }

        const cleanReason = isCheckUnavailable
          ? 'MTN upstream eligibility verification is temporarily busy on the carrier network. Please tap Retry.'
          : (match.reason || 'The beneficiary phone number is not allowed for MTN Up2U.');

        recordVerification({
          phone: localCheck.formattedNumber,
          normalized: match.normalized || localCheck.formattedNumber,
          network: 'MTN',
          accepted: false,
          apiStatus: isCheckUnavailable ? 'unavailable' : 'rejected',
          reason: cleanReason,
          userEmail
        });

        return res.json({
          valid: false,
          formattedNumber: match.normalized || localCheck.formattedNumber,
          detectedNetwork: 'MTN',
          matchesSelectedNetwork: false,
          carrierStatus: 'ACTIVE',
          error: cleanReason,
          momoLookup,
          verificationMs,
          dataMartVerification: {
            accepted: false,
            normalized: match.normalized || localCheck.formattedNumber,
            reason: cleanReason,
            verifiedAt: new Date().toISOString(),
            apiStatus: isCheckUnavailable ? 'unavailable' : 'rejected',
            verificationMs,
            gatewayMessage: match.reason
          }
        });
      }
    } else {
      const apiKeyMissing = !isDataSikaConfigured();
      const errorMsg =
        dmResult.error ||
        (apiKeyMissing
          ? 'Carrier verification gateway is currently not linked in server environment.'
          : 'MTN verification gateway unavailable after auto-retry.');

      if (apiKeyMissing) {
        recordVerification({
          phone: localCheck.formattedNumber,
          normalized: localCheck.formattedNumber,
          network: 'MTN',
          accepted: true,
          apiStatus: 'unconfigured_key',
          reason: errorMsg,
          userEmail
        });
        return res.json({
          valid: true,
          formattedNumber: localCheck.formattedNumber,
          detectedNetwork: 'MTN',
          matchesSelectedNetwork: true,
          carrierStatus: 'ACTIVE',
          momoLookup,
          verificationMs,
          dataMartVerification: {
            accepted: true,
            normalized: localCheck.formattedNumber,
            reason: null,
            verifiedAt: new Date().toISOString(),
            apiStatus: 'unconfigured_key',
            verificationMs,
            gatewayMessage: errorMsg
          }
        });
      }

      if (!isTest) {
        recordVerification({
          phone: localCheck.formattedNumber,
          normalized: localCheck.formattedNumber,
          network: 'MTN',
          accepted: true,
          apiStatus: 'deferred_background',
          reason: errorMsg,
          userEmail
        });
        return res.json({
          valid: true,
          formattedNumber: localCheck.formattedNumber,
          detectedNetwork: 'MTN',
          matchesSelectedNetwork: true,
          carrierStatus: 'ACTIVE',
          momoLookup,
          verificationMs,
          dataMartVerification: {
            accepted: true,
            normalized: localCheck.formattedNumber,
            reason: null,
            verifiedAt: new Date().toISOString(),
            apiStatus: 'deferred_background',
            verificationMs,
            gatewayMessage: 'Ghanaian MTN recipient format verified — ready to proceed.'
          }
        });
      }

      recordVerification({
        phone: localCheck.formattedNumber,
        normalized: localCheck.formattedNumber,
        network: 'MTN',
        accepted: false,
        apiStatus: 'unavailable',
        reason: errorMsg,
        userEmail
      });
      return res.json({
        valid: false,
        formattedNumber: localCheck.formattedNumber,
        detectedNetwork: 'MTN',
        matchesSelectedNetwork: false,
        carrierStatus: 'ACTIVE',
        error: errorMsg,
        momoLookup,
        verificationMs,
        dataMartVerification: {
          accepted: false,
          normalized: localCheck.formattedNumber,
          reason: errorMsg,
          verifiedAt: new Date().toISOString(),
          apiStatus: 'unavailable',
          verificationMs,
          gatewayMessage: errorMsg
        }
      });
    }
  }

  const momoLookup = await momoLookupPromise;

  recordVerification({
    phone: localCheck.formattedNumber,
    normalized: localCheck.formattedNumber,
    network: localCheck.detectedNetwork === 'Unknown' ? (network || 'Telecel') : localCheck.detectedNetwork,
    accepted: true,
    apiStatus: 'local_carrier_prefix_valid',
    userEmail
  });

  // Non-MTN networks (Telecel, AT): return valid phoneCheck result with registered MoMo SIM name lookup
  res.json({
    ...localCheck,
    momoLookup
  });
});

// ==========================================
// CUSTOMER WALLET & 4% PAYSTACK TOP-UP ENGINE
// ==========================================

function calculateWalletTopUpTotals(creditAmountGhs: number) {
  const cleanCredit = Number(Number(creditAmountGhs).toFixed(2));
  const feeGhs = Number((cleanCredit * WALLET_TOPUP_FEE_RATE).toFixed(2));
  const totalPayableGhs = Number((cleanCredit + feeGhs).toFixed(2));
  return {
    creditAmountGhs: cleanCredit,
    feeRate: WALLET_TOPUP_FEE_RATE,
    feeGhs,
    totalPayableGhs
  };
}

function findOrProvisionVerifiedCustomer(params: { uid: string; email: string; displayName?: string; phone?: string }): CustomerRecord {
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  let customer = customers.find(
    c => c.uid === params.uid || (cleanEmail && c.email.toLowerCase() === cleanEmail)
  );
  if (customer) {
    if (typeof customer.walletBalanceGhs !== 'number' || !Number.isFinite(customer.walletBalanceGhs)) {
      customer.walletBalanceGhs = 0;
    }
    if (customer.uid.startsWith('cust_') || customer.uid.startsWith('guest_')) {
      customer.uid = params.uid;
    }
    return customer;
  }

  const created: CustomerRecord = {
    uid: params.uid,
    displayName: params.displayName || (cleanEmail ? cleanEmail.split('@')[0] : 'Customer'),
    email: cleanEmail || `${params.uid}@bundlebay.local`,
    phone: params.phone || '',
    status: 'active',
    createdAt: new Date().toISOString(),
    orderCount: 0,
    totalSpentGhs: 0,
    walletBalanceGhs: 0,
    walletUpdatedAt: new Date().toISOString()
  };
  customers.unshift(created);
  saveCustomers();
  return created;
}

async function resolveVerifiedFirebaseUser(req: Request): Promise<VerifiedFirebaseUser | null> {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (bearer) {
    const verifiedUser = await verifyFirebaseIdToken(bearer);
    if (verifiedUser) return verifiedUser;
  }

  if (SERVER_TEST_MODE) {
    const testEmail = String(req.headers['x-user-email'] || '').trim().toLowerCase();
    const testUid = String(req.headers['x-user-id'] || '').trim();
    if (testEmail) {
      return {
        uid: testUid || `test_${testEmail}`,
        email: testEmail,
        emailVerified: true,
        name: String(req.headers['x-user-name'] || '').trim() || undefined
      };
    }
  }

  return null;
}

async function resolveAuthenticatedCustomer(req: Request): Promise<CustomerRecord | null> {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedUser = bearer ? await verifyFirebaseIdToken(bearer) : null;
  if (verifiedUser) {
    return findOrProvisionVerifiedCustomer({
      uid: verifiedUser.uid,
      email: verifiedUser.email,
      displayName: verifiedUser.name
    });
  }

  if (SERVER_TEST_MODE) {
    const testUid = String(req.headers['x-user-id'] || req.body?.userId || '').trim();
    const testEmail = String(req.headers['x-user-email'] || req.body?.userEmail || '').trim().toLowerCase();
    if (testUid || testEmail) {
      return findOrProvisionVerifiedCustomer({
        uid: testUid || `test_${testEmail}`,
        email: testEmail || `${testUid}@test.bundlebay.gh`,
        displayName: String(req.headers['x-user-name'] || '').trim() || undefined
      });
    }
  }

  return null;
}

function getCustomerWalletTransactions(customer: CustomerRecord): WalletTransactionRecord[] {
  const cleanEmail = customer.email.toLowerCase();
  return walletTransactions.filter(
    t => t.userId === customer.uid || (cleanEmail && t.userEmail.toLowerCase() === cleanEmail)
  );
}

const walletTopUpLocks = new Set<string>();

async function verifyWalletTopUpByReference(
  reference: string,
  isTest: boolean,
  testSuccess?: boolean,
  paymentChannelHint?: string
): Promise<{
  found: boolean;
  verified: boolean;
  alreadyProcessed?: boolean;
  error?: string;
  topup?: WalletTransactionRecord;
  customer?: CustomerRecord;
  walletBalanceGhs?: number;
}> {
  const topup = walletTransactions.find(t => t.reference === reference && t.type === 'topup');
  if (!topup) {
    return { found: false, verified: false, error: 'Wallet top-up reference not found.' };
  }

  if (walletTopUpLocks.has(reference)) {
    const existingCustomer = customers.find(c => c.uid === topup.userId || c.email.toLowerCase() === topup.userEmail.toLowerCase());
    return {
      found: true,
      verified: topup.status === 'completed',
      alreadyProcessed: true,
      topup,
      customer: existingCustomer,
      walletBalanceGhs: Number((existingCustomer?.walletBalanceGhs || 0).toFixed(2))
    };
  }

  walletTopUpLocks.add(reference);
  try {
    const customer = findOrProvisionVerifiedCustomer({
      uid: topup.userId,
      email: topup.userEmail
    });

    if (topup.status === 'completed') {
      return {
        found: true,
        verified: true,
        alreadyProcessed: true,
        topup,
        customer,
        walletBalanceGhs: Number((customer.walletBalanceGhs || 0).toFixed(2))
      };
    }

    const expectedTotalPaidGhs = Number(
      (typeof topup.totalPaidGhs === 'number'
        ? topup.totalPaidGhs
        : calculateWalletTopUpTotals(topup.amountGhs).totalPayableGhs
      ).toFixed(2)
    );

    const apiStatus = checkApiConfigured();
    let paymentVerified = false;
    let channel = paymentChannelHint || 'Paystack';

    if (isTest && testSuccess !== false) {
      paymentVerified = true;
      channel = 'Paystack Sandbox';
    } else if (apiStatus.isPaystackLinked && process.env.PAYSTACK_SECRET_KEY) {
      try {
        const resp = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
          headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }
        });
        const data: any = await resp.json();
        if (data?.status && data?.data?.status === 'success') {
          const paidAmountGhs = Number(data.data.amount || 0) / 100;
          if (data.data.currency === 'GHS' && Math.abs(paidAmountGhs - expectedTotalPaidGhs) < 0.02) {
            paymentVerified = true;
            channel = String(data.data.channel || 'Paystack MoMo');
          }
        }
      } catch (err) {
        console.error('[BundleBay] Paystack wallet top-up verification error:', err);
      }
    } else {
      return {
        found: true,
        verified: false,
        error: 'Paystack payment gateway is not configured on this server.'
      };
    }

    if (!paymentVerified) {
      topup.status = 'failed';
      topup.note = `${topup.note} — Paystack verification failed`;
      if (!isTest) saveWalletTransactions();
      return {
        found: true,
        verified: false,
        error: 'Paystack payment verification failed for this wallet top-up.'
      };
    }

    const nowIso = new Date().toISOString();
    const beforeBal = Number((customer.walletBalanceGhs || 0).toFixed(2));
    const afterBal = Number((beforeBal + topup.amountGhs).toFixed(2));

    customer.walletBalanceGhs = afterBal;
    customer.walletUpdatedAt = nowIso;

    topup.balanceBeforeGhs = beforeBal;
    topup.balanceAfterGhs = afterBal;
    topup.status = 'completed';
    topup.note = `Wallet top-up credited via ${channel} (GH₵ ${topup.amountGhs.toFixed(2)} + 4% fee GH₵ ${(topup.feeGhs || 0).toFixed(2)})`;

    // Record Paystack settlement in main transaction ledger too for audit reconciliation
    if (!transactions.some(t => t.reference === reference)) {
      transactions.unshift({
        id: `TXN-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
        orderId: topup.id,
        reference,
        amountGhs: expectedTotalPaidGhs,
        currency: 'GHS',
        paymentMethod: `Wallet Top-Up (${channel})`,
        status: 'success',
        verified: true,
        paidAt: nowIso,
        customerPhone: customer.phone || '',
        customerEmail: customer.email
      });
    }

    if (!isTest) {
      saveCustomers();
      saveWalletTransactions();
      saveTransactions();
      await Promise.all([
        persistDocToFirestore('customers', customer.uid, customer),
        persistDocToFirestore('wallet_transactions', topup.id, topup),
        ...transactions
          .filter(t => t.reference === reference)
          .slice(0, 1)
          .map(t => persistDocToFirestore('transactions', t.id, t))
      ]);
    }

    const walletName = topup.agentStoreName ? `${topup.agentStoreName} wallet` : 'BundleBay wallet';
    pushNotification({
      userId: customer.uid,
      userEmail: customer.email,
      type: 'wallet',
      title: `Wallet Credited: GH₵ ${topup.amountGhs.toFixed(2)}`,
      message: `Your ${walletName} was credited with GH₵ ${topup.amountGhs.toFixed(2)} (4% Paystack fee: GH₵ ${(topup.feeGhs || 0).toFixed(2)}). New balance: GH₵ ${afterBal.toFixed(2)}.`,
      linkView: 'profile',
      referenceId: topup.id
    });

    return {
      found: true,
      verified: true,
      topup,
      customer,
      walletBalanceGhs: afterBal
    };
  } finally {
    walletTopUpLocks.delete(reference);
  }
}

// Get signed-in customer's live wallet balance & ledger
app.get('/api/wallet/me', async (req: Request, res: Response) => {
  const verifiedFbUser = await resolveVerifiedFirebaseUser(req);
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in to your account to view your wallet balance.' });
  }
  const canUseAdminPurchase = Boolean(
    verifiedFbUser?.email && isEligibleForSuperAdminPurchase(verifiedFbUser.email)
  );
  const customerTxns = getCustomerWalletTransactions(customer).slice(0, 60);
  res.json({
    walletBalanceGhs: Number((customer.walletBalanceGhs || 0).toFixed(2)),
    feeRate: WALLET_TOPUP_FEE_RATE,
    customer,
    transactions: customerTxns,
    canUseAdminPurchase,
    ...(canUseAdminPurchase
      ? { adminPurchaseCodeConfigured: Boolean(getAdminPurchaseCode()) }
      : {})
  });
});

// Initialize Paystack wallet top-up with mandatory server-calculated 4% fee
app.post('/api/wallet/topup/create', async (req: Request, res: Response) => {
  const isTest = isTestRequest(req);
  const agentSlugParam = String(req.body?.agentSlug || '').trim().toLowerCase();
  const matchedAgent = agentSlugParam ? findAgentSiteBySlug(agentSlugParam) : undefined;
  const walletLabel = matchedAgent ? `${matchedAgent.storeName} Wallet` : 'BundleBay Wallet';

  if (systemConfig.maintenanceMode && !isTest) {
    return res.status(503).json({
      error: systemConfig.maintenanceMessage || `${matchedAgent ? matchedAgent.storeName : 'Storefront'} is temporarily in maintenance mode. Please try again shortly.`
    });
  }

  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Please sign in to top up your wallet.' });
  }

  if (customer.status === 'suspended') {
    const isStillSuspended = !customer.suspendedUntil || new Date(customer.suspendedUntil) > new Date();
    if (isStillSuspended) {
      return res.status(403).json({
        error: `Your account is currently suspended (${customer.suspensionReason || 'policy review'}). Wallet top-ups are disabled.`
      });
    }
  }

  const rawAmount = Number(req.body?.amountGhs);
  if (!Number.isFinite(rawAmount) || rawAmount < 5 || rawAmount > 50000) {
    return res.status(400).json({ error: 'Enter a valid top-up amount between GH₵ 5.00 and GH₵ 50,000.00.' });
  }

  const apiStatus = checkApiConfigured(req);
  if (!apiStatus.isPaystackLinked && !isTest) {
    return res.status(400).json({
      error: 'Paystack payment gateway is not configured on this server. Wallet top-ups cannot be simulated.'
    });
  }

  const { creditAmountGhs, feeRate, feeGhs, totalPayableGhs } = calculateWalletTopUpTotals(rawAmount);
  const reference = `${matchedAgent ? 'TOPUP' : 'BB_TOPUP'}_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const txnId = `WTX-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
  const currentBal = Number((customer.walletBalanceGhs || 0).toFixed(2));
  const nowIso = new Date().toISOString();

  const pendingTopup: WalletTransactionRecord = {
    id: txnId,
    userId: customer.uid,
    userEmail: customer.email,
    type: 'topup',
    amountGhs: creditAmountGhs,
    feeGhs,
    totalPaidGhs: totalPayableGhs,
    balanceBeforeGhs: currentBal,
    balanceAfterGhs: currentBal,
    reference,
    note: `Wallet top-up of GH₵ ${creditAmountGhs.toFixed(2)} (+4% Paystack fee GH₵ ${feeGhs.toFixed(2)})`,
    createdAt: nowIso,
    status: 'pending',
    ...(matchedAgent
      ? {
          agentId: matchedAgent.id,
          agentSlug: matchedAgent.slug,
          agentStoreName: matchedAgent.storeName
        }
      : {})
  };

  walletTransactions.unshift(pendingTopup);
  if (!isTest) {
    saveWalletTransactions();
    await persistDocToFirestore('wallet_transactions', pendingTopup.id, pendingTopup);
  }

  let authorizationUrl: string | undefined;
  let accessCode: string | undefined;

  const requestOrigin =
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.replace(/\/+$/, '') : '') ||
    (req.get('host') ? `${req.protocol}://${req.get('host')}` : '');
  const callbackPath = matchedAgent ? `/agent/${encodeURIComponent(matchedAgent.slug)}` : '/';
  const callbackUrl = requestOrigin
    ? `${requestOrigin}${callbackPath}?paystack_ref=${encodeURIComponent(reference)}`
    : undefined;

  if (apiStatus.isPaystackLinked && process.env.PAYSTACK_SECRET_KEY) {
    try {
      const initResp = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: customer.email || 'customer@store.gh',
          amount: Math.round(totalPayableGhs * 100),
          currency: 'GHS',
          reference,
          ...(callbackUrl ? { callback_url: callbackUrl } : {}),
          channels: ['mobile_money', 'card'],
          metadata: {
            custom_fields: [
              { display_name: 'Purpose', variable_name: 'purpose', value: `${walletLabel} Top-Up` },
              { display_name: 'Wallet Credit (GHS)', variable_name: 'credit_amount', value: creditAmountGhs.toFixed(2) },
              { display_name: 'Paystack 4% Fee (GHS)', variable_name: 'paystack_fee', value: feeGhs.toFixed(2) },
              { display_name: 'Customer UID', variable_name: 'user_id', value: customer.uid }
            ]
          }
        })
      });
      const initData: any = await initResp.json();
      if (initData?.status && initData?.data) {
        authorizationUrl = initData.data.authorization_url;
        accessCode = initData.data.access_code;
      }
    } catch (e) {
      console.warn('[BundleBay] Paystack wallet initialize notice:', e);
    }
  }

  res.status(201).json({
    topup: pendingTopup,
    creditAmountGhs,
    feeRate,
    feeGhs,
    totalPayableGhs,
    paystackConfig: {
      key: process.env.PAYSTACK_PUBLIC_KEY || '',
      email: customer.email || (matchedAgent ? `customer@${matchedAgent.slug}.store.gh` : 'customer@bundlebay.com.gh'),
      amountInPesewas: Math.round(totalPayableGhs * 100),
      currency: 'GHS',
      reference,
      authorizationUrl,
      accessCode
    }
  });
});

// Verify Paystack payment and credit wallet balance idempotently
app.post('/api/wallet/topup/verify/:reference', async (req: Request, res: Response) => {
  const { reference } = req.params;
  const { testSuccess } = req.body || {};
  const isTest = isTestRequest(req);

  const result = await verifyWalletTopUpByReference(reference, isTest, testSuccess);
  if (!result.found) {
    return res.status(404).json({ verified: false, error: result.error });
  }
  if (!result.verified) {
    return res.status(400).json({ verified: false, error: result.error });
  }

  const transactionsList = result.customer ? getCustomerWalletTransactions(result.customer).slice(0, 60) : [];
  res.json({
    verified: true,
    isWalletTopUp: true,
    alreadyProcessed: result.alreadyProcessed,
    walletBalanceGhs: result.walletBalanceGhs,
    topup: result.topup,
    transactions: transactionsList
  });
});

// ==========================================
// SHAREABLE DATA GIFT VOUCHERS
// ==========================================

function generateGiftVoucherCode(isAgentStore: boolean): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let token = '';
  for (let i = 0; i < 8; i++) {
    token += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  const code = `${isAgentStore ? 'GIFT' : 'BBGIFT'}-${token}`;
  if (giftVouchers.some(v => v.code.toUpperCase() === code)) {
    return generateGiftVoucherCode(isAgentStore);
  }
  return code;
}

// Get customer's minted and redeemed vouchers
app.get('/api/vouchers/mine', async (req: Request, res: Response) => {
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in to view or manage gift vouchers.' });
  }
  const agentSlugParam = String(req.query.agentSlug || '').trim().toLowerCase();
  const matchedAgent = agentSlugParam ? findAgentSiteBySlug(agentSlugParam) : undefined;
  const emailLower = customer.email.toLowerCase();

  const vouchersList = giftVouchers
    .filter(v => {
      const isParticipant =
        v.createdByUid === customer.uid ||
        (v.createdByEmail && v.createdByEmail.toLowerCase() === emailLower) ||
        v.claimedByUid === customer.uid ||
        (v.claimedByEmail && v.claimedByEmail.toLowerCase() === emailLower);
      if (!isParticipant) return false;
      if (matchedAgent) {
        return v.agentId === matchedAgent.id || v.agentSlug === matchedAgent.slug;
      }
      return true;
    })
    .slice(0, 80);

  res.json({
    vouchers: vouchersList
  });
});

// Mint a shareable Gift Voucher funded from customer's Wallet Balance
app.post('/api/vouchers/create', async (req: Request, res: Response) => {
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in to create a gift voucher.' });
  }
  if (customer.status === 'suspended') {
    return res.status(403).json({ error: 'Account suspended. Voucher creation disabled.' });
  }

  const { amountGhs, recipientHint, note, agentSlug } = req.body || {};
  const amount = Number(amountGhs);
  if (!Number.isFinite(amount) || amount < 5 || amount > 5000) {
    return res.status(400).json({ error: 'Gift voucher amount must be between GH₵ 5.00 and GH₵ 5,000.00.' });
  }
  const cleanAmount = Number(amount.toFixed(2));
  const currentBal = Number((customer.walletBalanceGhs || 0).toFixed(2));
  if (currentBal < cleanAmount) {
    return res.status(400).json({
      error: `Insufficient wallet balance (GH₵ ${currentBal.toFixed(2)}) for a GH₵ ${cleanAmount.toFixed(2)} voucher.`
    });
  }

  let matchedAgent: AgentSite | undefined;
  if (agentSlug && String(agentSlug).trim()) {
    matchedAgent = findAgentSiteBySlug(String(agentSlug));
    if (!matchedAgent || matchedAgent.status !== 'active') {
      return res.status(404).json({ error: 'Storefront unavailable for voucher creation.' });
    }
  }

  const nextBal = Number((currentBal - cleanAmount).toFixed(2));
  customer.walletBalanceGhs = nextBal;

  const nowIso = new Date().toISOString();
  const code = generateGiftVoucherCode(Boolean(matchedAgent));
  const voucher: GiftVoucherRecord = {
    id: `GV-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    code,
    amountGhs: cleanAmount,
    currency: 'GHS',
    status: 'active',
    issuerType: matchedAgent ? 'agent' : 'customer',
    createdByUid: customer.uid,
    createdByEmail: customer.email,
    createdByName: customer.displayName || customer.email.split('@')[0],
    recipientHint: recipientHint ? String(recipientHint).trim().slice(0, 60) : undefined,
    message: note ? String(note).trim().slice(0, 120) : undefined,
    agentId: matchedAgent?.id,
    agentSlug: matchedAgent?.slug,
    agentStoreName: matchedAgent?.storeName,
    createdAt: nowIso
  };

  const wtx: WalletTransactionRecord = {
    id: `WTX-GVM-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    userId: customer.uid,
    userEmail: customer.email,
    type: 'voucher_mint',
    amountGhs: cleanAmount,
    balanceBeforeGhs: currentBal,
    balanceAfterGhs: nextBal,
    reference: code,
    status: 'completed',
    note: `Created Gift Voucher ${code}${voucher.recipientHint ? ` for ${voucher.recipientHint}` : ''}`,
    createdAt: nowIso
  };

  giftVouchers.unshift(voucher);
  walletTransactions.unshift(wtx);

  if (!isTestRequest(req)) {
    saveCustomers();
    saveWalletTransactions();
    saveGiftVouchers();
    await Promise.all([
      persistDocToFirestore('customers', customer.uid, customer),
      persistDocToFirestore('wallet_transactions', wtx.id, wtx),
      persistDocToFirestore('gift_vouchers', voucher.id, voucher)
    ]);
  }

  res.status(201).json({
    success: true,
    voucher,
    walletBalanceGhs: nextBal
  });
});

// Redeem a shareable Gift Voucher into authenticated customer's wallet
app.post('/api/vouchers/redeem', async (req: Request, res: Response) => {
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in to claim a gift voucher.' });
  }
  if (customer.status === 'suspended') {
    return res.status(403).json({ error: 'Account suspended. Cannot claim gift vouchers.' });
  }

  const rawCode = String(req.body?.code || '').trim().toUpperCase();
  const agentSlugParam = String(req.body?.agentSlug || '').trim().toLowerCase();
  if (!rawCode) {
    return res.status(400).json({ error: 'Enter a valid Gift Voucher code.' });
  }

  const voucher = giftVouchers.find(v => v.code.toUpperCase() === rawCode);
  if (!voucher) {
    return res.status(404).json({ error: 'Gift Voucher code not found. Double-check the spelling.' });
  }

  if (voucher.agentSlug) {
    const matchedAgent = findAgentSiteBySlug(voucher.agentSlug);
    if (!agentSlugParam || agentSlugParam !== voucher.agentSlug.toLowerCase()) {
      const storeLabel = matchedAgent?.storeName || 'the issuing store';
      return res.status(403).json({
        error: `This voucher belongs exclusively to ${storeLabel} (/agent/${voucher.agentSlug}). Open that store link to claim it.`
      });
    }
  }

  if (voucher.status === 'claimed') {
    return res.status(409).json({ error: 'This Gift Voucher has already been claimed.' });
  }
  if (voucher.status === 'revoked') {
    return res.status(410).json({ error: 'This Gift Voucher was cancelled by its sender.' });
  }
  if (voucher.expiresAt && new Date(voucher.expiresAt).getTime() <= Date.now()) {
    voucher.status = 'expired';
    if (!isTestRequest(req)) {
      saveGiftVouchers();
      persistDocToFirestore('gift_vouchers', voucher.id, voucher).catch(() => {});
    }
    return res.status(410).json({ error: 'This Gift Voucher has expired.' });
  }

  const cleanAmount = Number(voucher.amountGhs.toFixed(2));
  const currentBal = Number((customer.walletBalanceGhs || 0).toFixed(2));
  const nextBal = Number((currentBal + cleanAmount).toFixed(2));
  customer.walletBalanceGhs = nextBal;

  const nowIso = new Date().toISOString();
  voucher.status = 'claimed';
  voucher.claimedByUid = customer.uid;
  voucher.claimedByEmail = customer.email;
  voucher.claimedAt = nowIso;

  const wtx: WalletTransactionRecord = {
    id: `WTX-GVC-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    userId: customer.uid,
    userEmail: customer.email,
    type: 'voucher_claim',
    amountGhs: cleanAmount,
    balanceBeforeGhs: currentBal,
    balanceAfterGhs: nextBal,
    reference: voucher.code,
    status: 'completed',
    note: `Claimed Gift Voucher ${voucher.code}${voucher.createdByName ? ` from ${voucher.createdByName}` : ''}`,
    createdAt: nowIso
  };

  walletTransactions.unshift(wtx);

  if (voucher.createdByUid && voucher.createdByUid !== customer.uid && voucher.createdByEmail) {
    pushNotification({
      userId: voucher.createdByUid,
      userEmail: voucher.createdByEmail,
      type: 'wallet',
      title: `Gift Voucher ${voucher.code} Claimed`,
      message: `${customer.displayName || customer.email} claimed your GH₵ ${cleanAmount.toFixed(2)} gift voucher.`,
      linkView: 'wallet',
      referenceId: voucher.id
    });
  }

  if (!isTestRequest(req)) {
    saveCustomers();
    saveWalletTransactions();
    saveGiftVouchers();
    await Promise.all([
      persistDocToFirestore('customers', customer.uid, customer),
      persistDocToFirestore('wallet_transactions', wtx.id, wtx),
      persistDocToFirestore('gift_vouchers', voucher.id, voucher)
    ]);
  }

  res.json({
    success: true,
    voucher,
    creditedGhs: cleanAmount,
    walletBalanceGhs: nextBal
  });
});

// Revoke an unredeemed voucher created by the customer and refund back to wallet
app.post('/api/vouchers/:id/revoke', async (req: Request, res: Response) => {
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const voucher = giftVouchers.find(v => v.id === req.params.id || v.code.toUpperCase() === String(req.params.id).toUpperCase());
  if (!voucher) {
    return res.status(404).json({ error: 'Gift Voucher not found.' });
  }
  const isOwner =
    voucher.createdByUid === customer.uid ||
    (voucher.createdByEmail && voucher.createdByEmail.toLowerCase() === customer.email.toLowerCase());
  if (!isOwner) {
    return res.status(403).json({ error: 'You can only revoke gift vouchers that you created.' });
  }
  if (voucher.status !== 'active') {
    return res.status(400).json({ error: `Cannot revoke a voucher that is already ${voucher.status}.` });
  }

  const refundGhs = Number(voucher.amountGhs.toFixed(2));
  const currentBal = Number((customer.walletBalanceGhs || 0).toFixed(2));
  const nextBal = Number((currentBal + refundGhs).toFixed(2));
  customer.walletBalanceGhs = nextBal;

  const nowIso = new Date().toISOString();
  voucher.status = 'revoked';

  const wtx: WalletTransactionRecord = {
    id: `WTX-GVR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    userId: customer.uid,
    userEmail: customer.email,
    type: 'refund',
    amountGhs: refundGhs,
    balanceBeforeGhs: currentBal,
    balanceAfterGhs: nextBal,
    reference: `REV-${voucher.code}`,
    status: 'completed',
    note: `Refund from cancelled Gift Voucher ${voucher.code}`,
    createdAt: nowIso
  };
  walletTransactions.unshift(wtx);

  if (!isTestRequest(req)) {
    saveCustomers();
    saveWalletTransactions();
    saveGiftVouchers();
    await Promise.all([
      persistDocToFirestore('customers', customer.uid, customer),
      persistDocToFirestore('wallet_transactions', wtx.id, wtx),
      persistDocToFirestore('gift_vouchers', voucher.id, voucher)
    ]);
  }

  res.json({
    success: true,
    voucher,
    refundedGhs: refundGhs,
    walletBalanceGhs: nextBal
  });
});

// ==========================================
// ORDER CREATION & TRANSACTIONS
// ==========================================

// Create initial order awaiting payment (or instant Wallet purchase)
app.post('/api/orders/create', async (req: Request, res: Response) => {
  const {
    bundleId,
    recipientPhone,
    userEmail,
    userId,
    verificationResult,
    promoCode,
    paymentMethod,
    agentSlug,
    acknowledgeUnverifiedMtn,
    useReferralCredit,
    referralCode,
    adminPurchaseCode
  } = req.body;
  const isWalletPayment = paymentMethod === 'wallet';
  const isAdminCodePayment = paymentMethod === 'admin_code';

  if (systemConfig.maintenanceMode && !isTestRequest(req)) {
    return res.status(503).json({
      error: systemConfig.maintenanceMessage || 'Service is currently in scheduled maintenance. Please try again shortly.'
    });
  }

  let matchedAgent: AgentSite | undefined;
  let registeredAgentCustomer: AgentCustomerRecord | undefined;
  if (agentSlug && String(agentSlug).trim()) {
    matchedAgent = findAgentSiteBySlug(String(agentSlug));
    if (!matchedAgent || matchedAgent.status !== 'active') {
      return res.status(404).json({ error: 'This store link is unavailable or suspended.' });
    }
    const authCust = await resolveAuthenticatedCustomer(req);
    if (!authCust) {
      return res.status(401).json({
        error: `Please sign in and register under ${matchedAgent.storeName} before placing an order.`
      });
    }
    registeredAgentCustomer = agentCustomers.find(
      ac =>
        ac.agentId === matchedAgent!.id &&
        (ac.uid === authCust.uid || ac.email.toLowerCase() === authCust.email.toLowerCase()) &&
        ac.status === 'active'
    );
    if (!registeredAgentCustomer) {
      return res.status(403).json({
        error: `Account registration with ${matchedAgent.storeName} is required before purchasing bundles.`
      });
    }
  }

  const product = products.find(p => p.id === bundleId);
  if (!product) {
    return res.status(404).json({ error: 'Product bundle not found.' });
  }

  // Network stock check
  if (product.network === 'MTN' && !systemConfig.mtnEnabled) {
    return res.status(400).json({ error: 'MTN data services are temporarily unavailable due to network maintenance.' });
  }
  if (product.network === 'Telecel' && !systemConfig.telecelEnabled) {
    return res.status(400).json({ error: 'Telecel data services are temporarily unavailable.' });
  }
  if (product.network === 'AT' && !systemConfig.atEnabled) {
    return res.status(400).json({ error: 'AT data services are temporarily unavailable.' });
  }
  if (!product.inStock) {
    return res.status(400).json({ error: 'Selected bundle is currently out of stock.' });
  }

  const phoneCheck = validateGhanaPhone(recipientPhone, product.network);
  if (!phoneCheck.valid) {
    return res.status(400).json({ error: phoneCheck.error || 'Invalid recipient phone number.' });
  }

  // Check if user/customer is suspended
  const cleanPhone = phoneCheck.formattedNumber.replace(/[\s\-()]/g, '');
  const checkEmail = userEmail ? String(userEmail).trim().toLowerCase() : '';
  const suspendedUser = customers.find(c => 
    (userId && c.uid === userId) ||
    (checkEmail && c.email.toLowerCase() === checkEmail) ||
    (c.phone && c.phone.replace(/[\s\-()]/g, '') === cleanPhone)
  );

  if (suspendedUser && suspendedUser.status === 'suspended') {
    const isStillSuspended = !suspendedUser.suspendedUntil || new Date(suspendedUser.suspendedUntil) > new Date();
    if (isStillSuspended) {
      const durationInfo = suspendedUser.suspendedUntil 
        ? `until ${new Date(suspendedUser.suspendedUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` 
        : 'indefinitely';
      return res.status(403).json({
        error: `Your account has been suspended by administration (${durationInfo}). Reason: ${suspendedUser.suspensionReason || 'Operational policy review'}. For inquiries, contact support.`
      });
    } else {
      // Suspension duration expired: auto-reactivate
      suspendedUser.status = 'active';
      suspendedUser.suspendedUntil = undefined;
      suspendedUser.suspensionDuration = undefined;
      saveCustomers();
    }
  }

  const normalizedNumber = normalizeGhanaPhoneNumber(phoneCheck.formattedNumber);

  // Prevent duplicate orders for the same number while an active verified order is still delivering
  // Automatically checks live DataSika delivery status first so delivered orders unlock immediately
  if (!isTestRequest(req)) {
    const activeOrder = await findUncompletedOrderForPhone(normalizedNumber);
    if (activeOrder) {
      return res.status(400).json({
        error: `Order ${activeOrder.id} is still delivering to ${normalizedNumber} (${activeOrder.bundleName}). BundleBay checks carrier delivery status automatically — you can place another bundle as soon as this order finishes delivering.`
      });
    }
  }

  // Section 2: For MTN bundles, verify recipient eligibility via DataSika (with stored 90-day registry check)
  // After 13s or busy/rate-limited gateway in live mode, proceed seamlessly and continue verification in background
  let finalVerification = verificationResult;
  let isUnverifiedMtnOrder = false;
  let unverifiedMtnReason: string | undefined;

  if (product.network === 'MTN') {
    const isTest = isTestRequest(req);
    if (!finalVerification) {
      const verifyRes = await verifyMtnNumbersBulk([normalizedNumber], isTest, { maxWaitMs: 12400 });
      if (verifyRes.status === 'success' && verifyRes.results && verifyRes.results.length > 0) {
        const match = verifyRes.results[0];
        const isTransient = match.reason === 'check_unavailable' || Boolean(match.reason?.toLowerCase().includes('unavailable'));
        if (!match.accepted && isTransient && !isTest) {
          finalVerification = {
            accepted: true,
            normalized: match.normalized || normalizedNumber,
            reason: null,
            verifiedAt: new Date().toISOString(),
            apiStatus: 'deferred_background'
          };
        } else {
          finalVerification = {
            accepted: match.accepted,
            normalized: match.normalized,
            reason: match.reason,
            verifiedAt: new Date().toISOString(),
            apiStatus: match.accepted ? 'success' : 'rejected'
          };
        }
      } else if (!isTest) {
        finalVerification = {
          accepted: true,
          normalized: normalizedNumber,
          reason: null,
          verifiedAt: new Date().toISOString(),
          apiStatus: 'deferred_background'
        };
      } else {
        return res.status(400).json({
          error: verifyRes.error || 'Carrier verification gateway is currently unavailable. Please retry.'
        });
      }
    } else if (!isTest && finalVerification.apiStatus === 'unavailable') {
      finalVerification = {
        accepted: true,
        normalized: finalVerification.normalized || normalizedNumber,
        reason: null,
        verifiedAt: finalVerification.verifiedAt || new Date().toISOString(),
        apiStatus: 'deferred_background'
      };
    }

    if (!finalVerification.accepted) {
      if (!isTest && acknowledgeUnverifiedMtn) {
        isUnverifiedMtnOrder = true;
        unverifiedMtnReason = finalVerification.reason || 'Number is not yet verified under MTN Up2U.';
      } else {
        return res.status(400).json({
          requiresUnverifiedConfirmation: true,
          error: finalVerification.reason || 'The beneficiary phone number is not verified under MTN Up2U.'
        });
      }
    }

    if (
      !isTest &&
      finalVerification.accepted &&
      finalVerification.apiStatus === 'success' &&
      /^0[235][0-9]{8}$/.test(normalizedNumber) &&
      !verifiedNumbersMap[normalizedNumber]
    ) {
      const nowIso = new Date().toISOString();
      const rec: VerifiedNumberRecord = {
        normalizedNumber,
        network: 'MTN',
        accepted: true,
        source: 'order_verified',
        verifiedAt: finalVerification.verifiedAt || nowIso,
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
        lastUsedAt: nowIso,
        hitCount: 1
      };
      verifiedNumbersMap[normalizedNumber] = rec;
      seedVerifiedNumbersStore([rec]);
      saveVerifiedNumbersRegistry([rec]);
    }
  }

  let walletCustomer: CustomerRecord | null = null;
  let adminPurchaseFbUser: VerifiedFirebaseUser | null = null;

  if (isAdminCodePayment) {
    if (!apiStatusCheckForWalletOrder(req)) {
      return res.status(400).json({
        error: 'API Gateway Not Linked: Live carrier dispatch credentials are not configured on this server.'
      });
    }
    adminPurchaseFbUser = await resolveVerifiedFirebaseUser(req);
    if (!adminPurchaseFbUser || !adminPurchaseFbUser.email) {
      return res.status(401).json({ error: 'Please sign in with an authorized Super Admin account to use Admin Purchase Code.' });
    }
    if (!isEligibleForSuperAdminPurchase(adminPurchaseFbUser.email)) {
      logAdminAction(
        adminPurchaseFbUser.email,
        'customer',
        'UNAUTHORIZED_ADMIN_PURCHASE_ATTEMPT',
        { uid: adminPurchaseFbUser.uid, recipientPhone: phoneCheck.formattedNumber, bundleId: product.id },
        adminPurchaseFbUser.email,
        'Non-super-admin account attempted to use admin_code checkout'
      );
      return res.status(403).json({
        error: 'Access denied: Only Super Admin and assigned Super Admin emails may use the Admin Purchase Code.'
      });
    }

    const lockoutKey = `${adminPurchaseFbUser.email}:${req.ip || 'unknown'}`;
    const lockout = checkAdminPurchaseLockout(lockoutKey);
    if (lockout.locked) {
      return res.status(429).json({
        error: `Too many invalid Admin Purchase Code attempts. Please wait ${lockout.retryAfterMinutes} minute(s) before trying again.`
      });
    }

    const codeCheck = verifyAdminPurchaseCodeSecret(adminPurchaseCode);
    if (!codeCheck.configured) {
      return res.status(503).json({
        error: 'Super Admin Purchase Code is not configured on the server yet. Set ADMIN_PURCHASE_CODE in your environment variables (.env).'
      });
    }
    if (!codeCheck.valid) {
      recordAdminPurchaseFailure(lockoutKey);
      logAdminAction(
        adminPurchaseFbUser.email,
        'super_admin',
        'ADMIN_PURCHASE_CODE_INVALID',
        { uid: adminPurchaseFbUser.uid, recipientPhone: phoneCheck.formattedNumber, bundleId: product.id },
        adminPurchaseFbUser.email,
        'Invalid Admin Purchase Code entered during customer checkout'
      );
      return res.status(403).json({ error: 'Invalid Super Admin purchase code.' });
    }
    adminPurchaseFailedAttempts.delete(lockoutKey);
  } else if (isWalletPayment) {
    if (!apiStatusCheckForWalletOrder(req)) {
      return res.status(400).json({
        error: 'API Gateway Not Linked: Live carrier dispatch credentials are not configured on this server.'
      });
    }
    walletCustomer = await resolveAuthenticatedCustomer(req);
    if (!walletCustomer) {
      return res.status(401).json({ error: 'Please sign in to pay using your Wallet Balance.' });
    }
  }

  const authCustomer = walletCustomer || (await resolveAuthenticatedCustomer(req));
  if (referralCode && authCustomer && !authCustomer.referredByUid) {
    attributeReferralForCustomer(authCustomer, String(referralCode), {
      phoneHint: normalizedNumber,
      skipPersist: isTestRequest(req)
    });
  }

  const orderId = generateOrderId(matchedAgent ? 'ORD' : 'BB');
  const paymentReference = isAdminCodePayment
    ? `${matchedAgent ? 'AG_ADMCODE' : 'BB_ADMCODE'}_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`
    : isWalletPayment
    ? `${matchedAgent ? 'AG_WALLET' : 'BB_WALLET'}_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`
    : `${matchedAgent ? 'AG_PST' : 'BB_PST'}_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const idempotencyKey = crypto.randomUUID();

  // Apply agent markup (if ordering from an Agent Site) & validated promo code server-side
  const { finalPriceGhs: unitPriceWithAgent, markupGhs: agentMarkupGhs } = computeAgentProductPrice(
    product.priceGhs,
    matchedAgent
  );
  let finalPriceGhs = unitPriceWithAgent;
  let originalPriceGhs: number | undefined;
  let appliedPromoCode: string | undefined;
  let discountGhs: number | undefined;
  let referralCreditUsedGhs = 0;

  if (isAdminCodePayment) {
    originalPriceGhs = unitPriceWithAgent;
    finalPriceGhs = 0;
    discountGhs = unitPriceWithAgent;
  } else {
    if (promoCode && String(promoCode).trim()) {
      const evalResult = evaluatePromoCode(String(promoCode), unitPriceWithAgent);
      if (!evalResult.valid) {
        return res.status(400).json({ error: evalResult.error || 'Invalid promo code.' });
      }
      originalPriceGhs = unitPriceWithAgent;
      finalPriceGhs = evalResult.finalPriceGhs;
      discountGhs = evalResult.discountGhs;
      appliedPromoCode = evalResult.promo!.code;
    }

    if (useReferralCredit && authCustomer) {
      const availRef = Number((authCustomer.referralCreditsGhs || 0).toFixed(2));
      if (availRef > 0 && finalPriceGhs > 0) {
        referralCreditUsedGhs = Number(Math.min(availRef, finalPriceGhs).toFixed(2));
        if (referralCreditUsedGhs > 0) {
          originalPriceGhs = originalPriceGhs ?? unitPriceWithAgent;
          finalPriceGhs = Number(Math.max(0, finalPriceGhs - referralCreditUsedGhs).toFixed(2));
          discountGhs = Number(((discountGhs || 0) + referralCreditUsedGhs).toFixed(2));
        }
      }
    }
  }

  if (isWalletPayment && walletCustomer) {
    const currentWalletBal = Number((walletCustomer.walletBalanceGhs || 0).toFixed(2));
    if (currentWalletBal < finalPriceGhs) {
      const shortfall = Number((finalPriceGhs - currentWalletBal).toFixed(2));
      return res.status(400).json({
        error: `Insufficient wallet balance (Available: GH₵ ${currentWalletBal.toFixed(2)}, Required: GH₵ ${finalPriceGhs.toFixed(2)}). Top up at least GH₵ ${shortfall.toFixed(2)} or pay with Paystack MoMo.`
      });
    }
  }

  // Full ETAs: 1-4 hours for MTN, ~10 mins for Telecel, 5 mins for AT
  const exactEta = isUnverifiedMtnOrder
    ? 'Extended (Admin Queue)'
    : product.network === 'MTN'
    ? '1-4 hours'
    : product.network === 'Telecel'
    ? '~10 mins'
    : '5 mins';
  const effectiveUserId = authCustomer?.uid || registeredAgentCustomer?.uid || userId || undefined;
  const effectiveUserEmail = authCustomer?.email || registeredAgentCustomer?.email || userEmail || undefined;

  const newOrder: OrderRecord = {
    id: orderId,
    userId: effectiveUserId,
    userEmail: effectiveUserEmail,
    network: product.network,
    bundleId: product.id,
    bundleName: product.name,
    bundleSize: `${product.volumeGb} GB`,
    recipientPhone: phoneCheck.formattedNumber,
    normalizedNumber,
    idempotencyKey,
    verificationResult: finalVerification,
    verificationTimestamp: finalVerification ? (finalVerification.verifiedAt || new Date().toISOString()) : undefined,
    priceGhs: finalPriceGhs,
    originalPriceGhs,
    promoCode: appliedPromoCode,
    discountGhs,
    ...(referralCreditUsedGhs > 0 ? { referralCreditUsedGhs } : {}),
    ...(isUnverifiedMtnOrder
      ? {
          isUnverifiedMtnOrder: true,
          unverifiedMtnReason,
          flaggedForReview: true,
          flaggedReason: `Unverified MTN Up2U order submitted after delivery notice (${unverifiedMtnReason || 'unverified'})`
        }
      : {}),
    paymentStatus: 'unpaid',
    fulfillmentStatus: 'pending',
    lifecycleStatus: 'awaiting_payment',
    paymentReference,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    providerEta: exactEta,
    ...(matchedAgent
      ? {
          agentId: matchedAgent.id,
          agentSlug: matchedAgent.slug,
          agentStoreName: matchedAgent.storeName,
          agentMarkupGhs
        }
      : {})
  };

  orders.unshift(newOrder);
  if (!isTestRequest(req)) {
    saveOrders();
    await persistDocToFirestore('orders', newOrder.id, sanitizeOrderForCustomer(newOrder));
    if (isUnverifiedMtnOrder) {
      notifyAdminOfUnverifiedMtnOrder(newOrder, unverifiedMtnReason);
    }
  }

  // Record / update customer in admin customer directory
  const fallbackGuestEmail = matchedAgent ? `${phoneCheck.formattedNumber}@guest.${matchedAgent.slug}.store.gh` : `${phoneCheck.formattedNumber}@guest.bundlebay.gh`;
  const customerEmail = effectiveUserEmail || fallbackGuestEmail;
  let existingCustomer = authCustomer || customers.find(c => 
    (effectiveUserId && c.uid === effectiveUserId) ||
    (c.email.toLowerCase() === customerEmail.toLowerCase()) ||
    (c.phone && c.phone.replace(/[\s\-()]/g, '') === cleanPhone)
  );

  if (existingCustomer) {
    existingCustomer.orderCount = (existingCustomer.orderCount || 0) + 1;
    existingCustomer.lastOrderDate = new Date().toISOString();
    if (!existingCustomer.phone) existingCustomer.phone = phoneCheck.formattedNumber;
  } else {
    customers.unshift({
      uid: effectiveUserId || `cust_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      displayName: effectiveUserEmail ? effectiveUserEmail.split('@')[0] : `Guest (${phoneCheck.formattedNumber})`,
      email: customerEmail,
      phone: phoneCheck.formattedNumber,
      status: 'active',
      createdAt: new Date().toISOString(),
      orderCount: 1,
      totalSpentGhs: 0,
      walletBalanceGhs: 0,
      lastOrderDate: new Date().toISOString()
    });
  }
  if (!isTestRequest(req)) {
    saveCustomers();
  }

  if (isAdminCodePayment && adminPurchaseFbUser) {
    if (!isTestRequest(req)) {
      logAdminAction(
        adminPurchaseFbUser.email,
        'super_admin',
        'ADMIN_CODE_ORDER_PLACED',
        {
          orderId: newOrder.id,
          bundleId: product.id,
          bundleName: product.name,
          recipientPhone: phoneCheck.formattedNumber,
          regularPriceGhs: unitPriceWithAgent
        },
        newOrder.id,
        'Super Admin customer-login purchase using ADMIN_PURCHASE_CODE'
      );
    }
    const fulfilled = await fulfillVerifiedOrder(newOrder, 'Admin Purchase Code', isTestRequest(req));
    return res.status(201).json({
      order: sanitizeOrderForCustomer(fulfilled),
      paidWithAdminCode: true
    });
  }

  if (isWalletPayment && walletCustomer) {
    const beforeBal = Number((walletCustomer.walletBalanceGhs || 0).toFixed(2));
    const afterBal = Number((beforeBal - finalPriceGhs).toFixed(2));
    const nowIso = new Date().toISOString();
    walletCustomer.walletBalanceGhs = afterBal;
    walletCustomer.walletUpdatedAt = nowIso;

    const walletTxnObj: WalletTransactionRecord = {
      id: `WTX-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
      userId: walletCustomer.uid,
      userEmail: walletCustomer.email,
      type: 'purchase',
      amountGhs: finalPriceGhs,
      balanceBeforeGhs: beforeBal,
      balanceAfterGhs: afterBal,
      reference: paymentReference,
      orderId: newOrder.id,
      note: `${product.name} (${phoneCheck.formattedNumber}) paid via ${matchedAgent ? matchedAgent.storeName : 'BundleBay'} Wallet`,
      createdAt: nowIso,
      status: 'completed'
    };
    walletTransactions.unshift(walletTxnObj);

    if (!isTestRequest(req)) {
      saveCustomers();
      saveWalletTransactions();
      await Promise.all([
        persistDocToFirestore('customers', walletCustomer.uid, walletCustomer),
        persistDocToFirestore('wallet_transactions', walletTxnObj.id, walletTxnObj)
      ]);
    }

    const fulfilled = await fulfillVerifiedOrder(
      newOrder,
      matchedAgent ? `${matchedAgent.storeName} Wallet` : 'BundleBay Wallet',
      isTestRequest(req)
    );
    return res.status(201).json({
      order: sanitizeOrderForCustomer(fulfilled),
      paidWithWallet: true,
      walletBalanceGhs: afterBal,
      referralCreditsRemainingGhs: Number((walletCustomer.referralCreditsGhs || 0).toFixed(2))
    });
  }

  if (finalPriceGhs === 0 && referralCreditUsedGhs > 0 && authCustomer) {
    if (!apiStatusCheckForWalletOrder(req)) {
      return res.status(400).json({
        error: 'API Gateway Not Linked: Live carrier dispatch credentials are not configured on this server.'
      });
    }
    const fulfilled = await fulfillVerifiedOrder(newOrder, 'Referral Credit', isTestRequest(req));
    return res.status(201).json({
      order: sanitizeOrderForCustomer(fulfilled),
      paidWithReferralCredit: true,
      referralCreditsRemainingGhs: Number((authCustomer.referralCreditsGhs || 0).toFixed(2))
    });
  }

  let authorizationUrl: string | undefined;
  let accessCode: string | undefined;

  const apiStatus = checkApiConfigured(req);
  const requestOrigin =
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.replace(/\/+$/, '') : '') ||
    (req.get('host') ? `${req.protocol}://${req.get('host')}` : '');
  const callbackPath = matchedAgent ? `/agent/${encodeURIComponent(matchedAgent.slug)}` : '/';
  const callbackUrl = requestOrigin
    ? `${requestOrigin}${callbackPath}?paystack_ref=${encodeURIComponent(paymentReference)}`
    : undefined;

  if (apiStatus.isPaystackLinked && process.env.PAYSTACK_SECRET_KEY) {
    try {
      const initResp = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: userEmail || (matchedAgent ? `customer@${matchedAgent.slug}.store.gh` : 'customer@bundlebay.com.gh'),
          amount: Math.round(finalPriceGhs * 100),
          currency: 'GHS',
          reference: paymentReference,
          ...(callbackUrl ? { callback_url: callbackUrl } : {}),
          channels: ['mobile_money', 'card'],
          metadata: {
            custom_fields: [
              { display_name: 'Order ID', variable_name: 'order_id', value: orderId },
              { display_name: 'Recipient Phone', variable_name: 'recipient_phone', value: phoneCheck.formattedNumber },
              { display_name: 'Bundle', variable_name: 'bundle_name', value: product.name }
            ]
          }
        })
      });
      const initData: any = await initResp.json();
      if (initData?.status && initData?.data) {
        authorizationUrl = initData.data.authorization_url;
        accessCode = initData.data.access_code;
      }
    } catch (e) {
      console.warn('[Storefront] Paystack transaction initialize notice:', e);
    }
  }

  res.status(201).json({
    order: sanitizeOrderForCustomer(newOrder),
    paystackConfig: {
      key: process.env.PAYSTACK_PUBLIC_KEY || '',
      email: userEmail || (matchedAgent ? `customer@${matchedAgent.slug}.store.gh` : 'customer@bundlebay.com.gh'),
      amountInPesewas: Math.round(finalPriceGhs * 100),
      currency: 'GHS',
      reference: paymentReference,
      authorizationUrl,
      accessCode
    }
  });
});

function apiStatusCheckForWalletOrder(req: Request): boolean {
  const apiStatus = checkApiConfigured(req);
  return apiStatus.isDataSikaLinked || isTestRequest(req);
}

// Helper for bulk order parsing & live product stock mapping
function getLiveAvailableProducts(): DataBundle[] {
  const unavailableSet = new Set(latestCatalogSnapshot.unavailableNetworks || []);
  return products.map(p => {
    let networkOpen = true;
    if (p.network === 'MTN' && !systemConfig.mtnEnabled) networkOpen = false;
    if (p.network === 'Telecel' && !systemConfig.telecelEnabled) networkOpen = false;
    if (p.network === 'AT' && !systemConfig.atEnabled) networkOpen = false;
    if (unavailableSet.has(p.network)) networkOpen = false;
    return {
      ...p,
      inStock: p.inStock && networkOpen
    };
  });
}

function buildBulkRawTextFromItems(items: any[]): string {
  return items
    .map(item => `${String(item?.phone || '').trim()} ${String(item?.network || '').trim()} ${String(item?.volumeGb ?? '').trim()}`.trim())
    .filter(Boolean)
    .join('\n');
}

// Parse & verify bulk order entries (with batched DataMart MTN Up2U eligibility verification)
app.post('/api/bulk-orders/verify', async (req: Request, res: Response) => {
  const { rawText, items, userEmail } = req.body || {};
  const textToParse = typeof rawText === 'string' && rawText.trim()
    ? rawText
    : (Array.isArray(items) ? buildBulkRawTextFromItems(items) : '');

  if (!textToParse.trim()) {
    return res.status(400).json({ error: 'Enter at least one recipient order line (e.g. 0591234567 MTN 2).' });
  }

  const networkStatus = {
    mtnEnabled: systemConfig.mtnEnabled,
    telecelEnabled: systemConfig.telecelEnabled,
    atEnabled: systemConfig.atEnabled
  };

  const rows: ParsedBulkRow[] = parseBulkOrderInput(textToParse, getLiveAvailableProducts(), networkStatus);
  if (rows.length === 0) {
    return res.status(400).json({ error: 'No valid entries found to verify.' });
  }
  if (rows.length > 50) {
    return res.status(400).json({ error: 'A single bulk checkout can contain up to 50 recipients at a time.' });
  }

  const isTest = isTestRequest(req);
  const mtnNumbersToCheck = Array.from(
    new Set(rows.filter(r => r.valid && r.network === 'MTN').map(r => r.normalizedPhone))
  );

  const pushVerificationLog = (entry: Omit<VerificationLogEntry, 'id' | 'checkedAt'>) => {
    verificationLogs.unshift({
      id: `VER-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      checkedAt: new Date().toISOString(),
      ...entry
    });
    if (verificationLogs.length > 200) verificationLogs.pop();
  };

  if (mtnNumbersToCheck.length > 0) {
    const dmResult = await verifyMtnNumbersBulk(mtnNumbersToCheck, isTest, {
      forceRefresh: Boolean(req.body?.forceRefresh),
      maxWaitMs: mtnNumbersToCheck.length <= 3 ? 12400 : 14500
    });

    if (dmResult.status === 'success' && dmResult.results) {
      const resultMap = new Map(
        dmResult.results.map(r => [normalizeGhanaPhoneNumber(r.normalized || r.phone), r])
      );

      for (const row of rows) {
        if (!row.valid || row.network !== 'MTN') continue;
        const match = resultMap.get(row.normalizedPhone);
        if (!match) {
          if (!isTest) {
            row.valid = true;
            row.mtnVerified = true;
            row.mtnApiStatus = 'deferred_background';
            row.mtnReason = null;
            continue;
          }
          row.valid = false;
          row.mtnVerified = false;
          row.mtnApiStatus = 'unavailable';
          row.mtnReason = 'No eligibility status returned by MTN carrier gateway.';
          row.error = row.mtnReason;
          continue;
        }

        if (match.accepted) {
          row.mtnVerified = true;
          row.mtnReason = null;
          row.mtnApiStatus = 'success';
          pushVerificationLog({
            phone: row.normalizedPhone,
            normalized: match.normalized || row.normalizedPhone,
            network: 'MTN',
            accepted: true,
            apiStatus: 'success',
            userEmail
          });
        } else {
          const isCheckUnavailable =
            match.reason === 'check_unavailable' ||
            Boolean(match.reason?.toLowerCase().includes('unavailable'));

          if (isCheckUnavailable && !isTest) {
            row.valid = true;
            row.mtnVerified = true;
            row.mtnApiStatus = 'deferred_background';
            row.mtnReason = null;
            pushVerificationLog({
              phone: row.normalizedPhone,
              normalized: match.normalized || row.normalizedPhone,
              network: 'MTN',
              accepted: true,
              apiStatus: 'deferred_background',
              reason: 'Deferred after busy carrier check',
              userEmail
            });
            continue;
          }

          const cleanReason = isCheckUnavailable
            ? 'MTN eligibility gateway is temporarily busy for this number.'
            : (match.reason || 'Number is not yet verified under MTN Up2U.');

          if (!isCheckUnavailable && !isTest) {
            row.valid = true;
            row.mtnVerified = false;
            row.mtnUnverifiedNotice = true;
            row.mtnApiStatus = 'rejected';
            row.mtnReason = cleanReason;
            row.error = undefined;
          } else {
            row.valid = false;
            row.mtnVerified = false;
            row.mtnApiStatus = isCheckUnavailable ? 'unavailable' : 'rejected';
            row.mtnReason = cleanReason;
            row.error = cleanReason;
          }

          pushVerificationLog({
            phone: row.normalizedPhone,
            normalized: match.normalized || row.normalizedPhone,
            network: 'MTN',
            accepted: false,
            apiStatus: row.mtnApiStatus,
            reason: cleanReason,
            userEmail
          });
        }
      }
    } else {
      const apiKeyMissing = !isDataSikaConfigured();
      const msg = dmResult.error || 'Carrier verification gateway is unavailable. Please retry.';
      for (const row of rows) {
        if (!row.valid || row.network !== 'MTN') continue;
        if (!isTest) {
          row.mtnApiStatus = apiKeyMissing ? 'unconfigured_key' : 'deferred_background';
          row.mtnVerified = true;
          row.mtnReason = null;
          row.valid = true;
        } else {
          row.mtnApiStatus = apiKeyMissing ? 'unconfigured_key' : 'unavailable';
          row.mtnVerified = false;
          row.mtnReason = msg;
          if (!apiKeyMissing) {
            row.valid = false;
            row.error = msg;
            pushVerificationLog({
              phone: row.normalizedPhone,
              normalized: row.normalizedPhone,
              network: 'MTN',
              accepted: false,
              apiStatus: 'unavailable',
              reason: msg,
              userEmail
            });
          }
        }
      }
    }

    if (!isTest) saveVerificationLogs();
  }

  for (const row of rows) {
    if (row.valid && row.network !== 'MTN') {
      row.mtnVerified = true;
      row.mtnApiStatus = 'local_carrier_prefix_valid';
    }
  }

  // Prevent duplicate orders & enrich MoMo registered names across all networks (non-blocking)
  if (!isTest) {
    for (const row of rows) {
      if (!row.valid) continue;
      const activeOrder = await findUncompletedOrderForPhone(row.normalizedPhone);
      if (activeOrder) {
        row.valid = false;
        row.error = `Order ${activeOrder.id} is still delivering to ${row.normalizedPhone}. BundleBay verifies delivery automatically — wait for it to finish before buying again for this number.`;
      }
    }
    await Promise.all(
      rows
        .filter(r => /^0[235][0-9]{8}$/.test(r.normalizedPhone))
        .slice(0, 20)
        .map(async r => {
          r.momoLookup = await lookupMomoRegisteredName(
            r.normalizedPhone,
            (r.network || undefined) as MobileNetwork | undefined
          );
        })
    );
  }

  const validRows = rows.filter(r => r.valid);
  const totalAmountGhs = Number(validRows.reduce((sum, r) => sum + r.priceGhs, 0).toFixed(2));
  const totalVolumeGb = Number(validRows.reduce((sum, r) => sum + (r.volumeGb || 0), 0).toFixed(2));

  res.json({
    rows,
    totalRows: rows.length,
    validCount: validRows.length,
    invalidCount: rows.length - validRows.length,
    totalAmountGhs,
    totalVolumeGb,
    verifiedAt: new Date().toISOString()
  });
});

// Create multiple grouped orders under one Paystack checkout (or Wallet checkout) & batch dispatch
app.post('/api/bulk-orders/create', async (req: Request, res: Response) => {
  const {
    rawText,
    items,
    userEmail,
    userId,
    promoCode,
    paymentMethod,
    acknowledgeUnverifiedMtn,
    useReferralCredit,
    referralCode,
    adminPurchaseCode
  } = req.body || {};
  const isWalletPayment = paymentMethod === 'wallet';
  const isAdminCodePayment = paymentMethod === 'admin_code';
  const isTest = isTestRequest(req);

  if (systemConfig.maintenanceMode && !isTest) {
    return res.status(503).json({
      error: systemConfig.maintenanceMessage || 'BundleBay is currently in scheduled maintenance. Please check back shortly or contact support on WhatsApp.'
    });
  }

  const textToParse = typeof rawText === 'string' && rawText.trim()
    ? rawText
    : (Array.isArray(items) ? buildBulkRawTextFromItems(items) : '');

  if (!textToParse.trim()) {
    return res.status(400).json({ error: 'No recipient orders provided for bulk checkout.' });
  }

  const networkStatus = {
    mtnEnabled: systemConfig.mtnEnabled,
    telecelEnabled: systemConfig.telecelEnabled,
    atEnabled: systemConfig.atEnabled
  };

  const rows = parseBulkOrderInput(textToParse, getLiveAvailableProducts(), networkStatus);
  if (rows.length === 0) {
    return res.status(400).json({ error: 'No recipient orders found.' });
  }
  if (rows.length > 50) {
    return res.status(400).json({ error: 'Maximum 50 orders per bulk checkout batch.' });
  }

  const invalidRows = rows.filter(r => !r.valid || !r.bundle);
  if (invalidRows.length > 0) {
    const firstErr = invalidRows[0];
    return res.status(400).json({
      error: `Row ${firstErr.rowIndex} (${firstErr.phone || firstErr.rawText}): ${firstErr.error || 'Invalid entry.'}`,
      invalidRows: invalidRows.map(r => ({ rowIndex: r.rowIndex, error: r.error }))
    });
  }

  // Prevent duplicate orders for any recipient with an actively delivering order (verifies live carrier status first)
  if (!isTest) {
    for (const row of rows) {
      const activeOrder = await findUncompletedOrderForPhone(row.normalizedPhone);
      if (activeOrder) {
        return res.status(400).json({
          error: `Row ${row.rowIndex} (${row.normalizedPhone}): Order ${activeOrder.id} is still delivering. BundleBay verifies delivery automatically and unlocks this number once delivered.`
        });
      }
    }
  }

  // Check if customer or any recipient in the batch is suspended
  const checkEmail = userEmail ? String(userEmail).trim().toLowerCase() : '';
  const phoneSet = new Set(rows.map(r => r.normalizedPhone));
  const suspendedUser = customers.find(c =>
    (userId && c.uid === userId) ||
    (checkEmail && c.email.toLowerCase() === checkEmail) ||
    (c.phone && phoneSet.has(c.phone.replace(/[\s\-()]/g, '')))
  );

  if (suspendedUser && suspendedUser.status === 'suspended') {
    const isStillSuspended = !suspendedUser.suspendedUntil || new Date(suspendedUser.suspendedUntil) > new Date();
    if (isStillSuspended) {
      const durationInfo = suspendedUser.suspendedUntil
        ? `until ${new Date(suspendedUser.suspendedUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`
        : 'indefinitely';
      return res.status(403).json({
        error: `Your account has been suspended by administration (${durationInfo}). Reason: ${suspendedUser.suspensionReason || 'Operational policy review'}.`
      });
    } else {
      suspendedUser.status = 'active';
      suspendedUser.suspendedUntil = undefined;
      suspendedUser.suspensionDuration = undefined;
      if (!isTest) saveCustomers();
    }
  }

  // Server-authoritative batch MTN Up2U eligibility verification
  const mtnNumbers = Array.from(
    new Set(rows.filter(r => r.network === 'MTN').map(r => r.normalizedPhone))
  );
  const verificationMap = new Map<string, any>();

  if (mtnNumbers.length > 0) {
    const verifyRes = await verifyMtnNumbersBulk(mtnNumbers, isTest, {
      maxWaitMs: mtnNumbers.length <= 3 ? 12400 : 14500
    });
    if (verifyRes.status !== 'success' || !verifyRes.results) {
      if (isTest) {
        return res.status(400).json({
          error: verifyRes.error || 'MTN carrier verification gateway is currently unavailable. Please retry.'
        });
      }
      for (const num of mtnNumbers) {
        verificationMap.set(num, {
          number: num,
          normalized: num,
          accepted: true,
          reason: null,
          deferredBackground: true
        });
      }
    } else {
      for (const r of verifyRes.results) {
        const key = normalizeGhanaPhoneNumber(r.normalized || r.phone);
        const isTransient = r.reason === 'check_unavailable' || Boolean(r.reason?.toLowerCase().includes('unavailable'));
        if (!r.accepted && isTransient && !isTest) {
          verificationMap.set(key, {
            ...r,
            normalized: key,
            accepted: true,
            reason: null,
            deferredBackground: true
          });
        } else {
          if (!r.accepted && !isTest && acknowledgeUnverifiedMtn) {
            verificationMap.set(key, {
              ...r,
              normalized: key,
              accepted: false,
              unverifiedAllowed: true,
              reason: r.reason || 'Not verified under MTN Up2U.'
            });
          } else {
            verificationMap.set(key, r);
            if (!r.accepted) {
              return res.status(400).json({
                requiresUnverifiedConfirmation: true,
                error: `Recipient ${key} is not yet verified under MTN Up2U: ${r.reason || 'Number not verified by carrier gateway.'}`
              });
            }
          }
        }
      }

      for (const num of mtnNumbers) {
        if (!verificationMap.has(num)) {
          if (!isTest) {
            verificationMap.set(num, {
              number: num,
              normalized: num,
              accepted: true,
              reason: null,
              deferredBackground: true
            });
          } else {
            return res.status(400).json({
              error: `Recipient ${num} could not be verified by the MTN carrier gateway.`
            });
          }
        }
      }
    }
  }

  let walletCustomer: CustomerRecord | null = null;
  let adminPurchaseFbUser: VerifiedFirebaseUser | null = null;

  if (isAdminCodePayment) {
    if (!apiStatusCheckForWalletOrder(req)) {
      return res.status(400).json({
        error: 'API Gateway Not Linked: Live carrier dispatch credentials are not configured on this server.'
      });
    }
    adminPurchaseFbUser = await resolveVerifiedFirebaseUser(req);
    if (!adminPurchaseFbUser || !adminPurchaseFbUser.email) {
      return res.status(401).json({ error: 'Please sign in with an authorized Super Admin account to use Admin Purchase Code.' });
    }
    if (!isEligibleForSuperAdminPurchase(adminPurchaseFbUser.email)) {
      logAdminAction(
        adminPurchaseFbUser.email,
        'customer',
        'UNAUTHORIZED_ADMIN_BULK_PURCHASE_ATTEMPT',
        { uid: adminPurchaseFbUser.uid, itemCount: rows.length },
        adminPurchaseFbUser.email,
        'Non-super-admin account attempted to use admin_code bulk checkout'
      );
      return res.status(403).json({
        error: 'Access denied: Only Super Admin and assigned Super Admin emails may use the Admin Purchase Code.'
      });
    }

    const lockoutKey = `${adminPurchaseFbUser.email}:${req.ip || 'unknown'}`;
    const lockout = checkAdminPurchaseLockout(lockoutKey);
    if (lockout.locked) {
      return res.status(429).json({
        error: `Too many invalid Admin Purchase Code attempts. Please wait ${lockout.retryAfterMinutes} minute(s) before trying again.`
      });
    }

    const codeCheck = verifyAdminPurchaseCodeSecret(adminPurchaseCode);
    if (!codeCheck.configured) {
      return res.status(503).json({
        error: 'Super Admin Purchase Code is not configured on the server yet. Set ADMIN_PURCHASE_CODE in your environment variables (.env).'
      });
    }
    if (!codeCheck.valid) {
      recordAdminPurchaseFailure(lockoutKey);
      logAdminAction(
        adminPurchaseFbUser.email,
        'super_admin',
        'ADMIN_PURCHASE_CODE_INVALID',
        { uid: adminPurchaseFbUser.uid, itemCount: rows.length, bulkCheckout: true },
        adminPurchaseFbUser.email,
        'Invalid Admin Purchase Code entered during bulk checkout'
      );
      return res.status(403).json({ error: 'Invalid Super Admin purchase code.' });
    }
    adminPurchaseFailedAttempts.delete(lockoutKey);
  } else if (isWalletPayment) {
    if (!apiStatusCheckForWalletOrder(req)) {
      return res.status(400).json({
        error: 'API Gateway Not Linked: Live carrier dispatch credentials are not configured on this server.'
      });
    }
    walletCustomer = await resolveAuthenticatedCustomer(req);
    if (!walletCustomer) {
      return res.status(401).json({ error: 'Please sign in to pay bulk orders from Wallet.' });
    }
  }

  const authCustomer = walletCustomer || (await resolveAuthenticatedCustomer(req));
  if (referralCode && authCustomer && !authCustomer.referredByUid) {
    attributeReferralForCustomer(authCustomer, String(referralCode), {
      phoneHint: rows[0]?.normalizedPhone,
      skipPersist: isTest
    });
  }

  // Server-side price calculation & pro-rated promo + referral credit distribution
  const rawTotalGhs = Number(rows.reduce((sum, r) => sum + r.bundle!.priceGhs, 0).toFixed(2));
  let finalTotalGhs = isAdminCodePayment ? 0 : rawTotalGhs;
  let discountGhs = isAdminCodePayment ? rawTotalGhs : 0;
  let appliedPromoCode: string | undefined;
  let appliedReferralCreditGhs = 0;

  if (!isAdminCodePayment) {
    if (promoCode && String(promoCode).trim()) {
      const evalResult = evaluatePromoCode(String(promoCode), rawTotalGhs);
      if (!evalResult.valid) {
        return res.status(400).json({ error: evalResult.error || 'Invalid promo code.' });
      }
      finalTotalGhs = evalResult.finalPriceGhs;
      discountGhs = evalResult.discountGhs;
      appliedPromoCode = evalResult.promo!.code;
    }

    if (useReferralCredit && authCustomer) {
      const availRef = Number((authCustomer.referralCreditsGhs || 0).toFixed(2));
      if (availRef > 0 && finalTotalGhs > 0) {
        appliedReferralCreditGhs = Number(Math.min(availRef, finalTotalGhs).toFixed(2));
        if (appliedReferralCreditGhs > 0) {
          finalTotalGhs = Number(Math.max(0, finalTotalGhs - appliedReferralCreditGhs).toFixed(2));
          discountGhs = Number((discountGhs + appliedReferralCreditGhs).toFixed(2));
        }
      }
    }
  }

  const promoDiscountPesewas = isAdminCodePayment ? 0 : Math.round((discountGhs - appliedReferralCreditGhs) * 100);
  const referralCreditPesewas = isAdminCodePayment ? 0 : Math.round(appliedReferralCreditGhs * 100);
  const totalDiscountPesewas = isAdminCodePayment ? Math.round(rawTotalGhs * 100) : Math.round(discountGhs * 100);
  const rawTotalPesewas = Math.round(rawTotalGhs * 100);
  let remainingDiscountPesewas = totalDiscountPesewas;
  let remainingReferralPesewas = referralCreditPesewas;

  const bulkBatchId = `BB-BULK-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
  const paymentReference = isAdminCodePayment
    ? `BB_ADMCODE_BULK_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`
    : isWalletPayment
    ? `BB_WALLET_BULK_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`
    : `BB_PST_BULK_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const nowIso = new Date().toISOString();
  const effectiveUserId = authCustomer?.uid || userId || undefined;
  const effectiveUserEmail = authCustomer?.email || userEmail || undefined;

  const createdOrders: OrderRecord[] = rows.map((row, idx) => {
    const product = row.bundle!;
    const itemPesewas = Math.round(product.priceGhs * 100);
    let itemDiscountPesewas = 0;
    if (isAdminCodePayment) {
      itemDiscountPesewas = itemPesewas;
    } else if (totalDiscountPesewas > 0 && rawTotalPesewas > 0) {
      if (idx === rows.length - 1) {
        itemDiscountPesewas = remainingDiscountPesewas;
      } else {
        itemDiscountPesewas = Math.min(
          remainingDiscountPesewas,
          Math.floor((itemPesewas / rawTotalPesewas) * totalDiscountPesewas)
        );
        remainingDiscountPesewas -= itemDiscountPesewas;
      }
    }

    let itemReferralPesewas = 0;
    if (!isAdminCodePayment && referralCreditPesewas > 0 && rawTotalPesewas > 0) {
      if (idx === rows.length - 1) {
        itemReferralPesewas = remainingReferralPesewas;
      } else {
        itemReferralPesewas = Math.min(
          remainingReferralPesewas,
          itemDiscountPesewas,
          Math.floor((itemPesewas / rawTotalPesewas) * referralCreditPesewas)
        );
        remainingReferralPesewas -= itemReferralPesewas;
      }
    }

    const itemFinalPriceGhs = isAdminCodePayment
      ? 0
      : Number(Math.max(0, (itemPesewas - itemDiscountPesewas) / 100).toFixed(2));
    const mtnMatch = row.network === 'MTN' ? verificationMap.get(row.normalizedPhone) : undefined;
    const isRowUnverified = Boolean(mtnMatch?.unverifiedAllowed);
    const verificationResult = mtnMatch
      ? {
          accepted: isRowUnverified ? false : true,
          normalized: mtnMatch.normalized || row.normalizedPhone,
          reason: isRowUnverified ? (mtnMatch.reason || 'Not verified under MTN Up2U') : null,
          verifiedAt: nowIso,
          apiStatus: (isRowUnverified
            ? 'rejected'
            : mtnMatch.deferredBackground
            ? 'deferred_background'
            : 'success') as string
        }
      : undefined;

    const exactEta = isRowUnverified
      ? 'Extended (Admin Queue)'
      : product.network === 'MTN'
      ? '1-4 hours'
      : product.network === 'Telecel'
      ? '~10 mins'
      : '5 mins';

    let uniqueOrderId = generateOrderId();
    while (orders.some(existing => existing.id === uniqueOrderId)) {
      uniqueOrderId = generateOrderId();
    }

    const order: OrderRecord = {
      id: uniqueOrderId,
      bulkBatchId,
      userId: effectiveUserId,
      userEmail: effectiveUserEmail,
      network: product.network,
      bundleId: product.id,
      bundleName: product.name,
      bundleSize: `${product.volumeGb} GB`,
      recipientPhone: row.normalizedPhone,
      normalizedNumber: row.normalizedPhone,
      idempotencyKey: crypto.randomUUID(),
      verificationResult,
      verificationTimestamp: verificationResult ? nowIso : undefined,
      priceGhs: itemFinalPriceGhs,
      originalPriceGhs: (isAdminCodePayment || appliedPromoCode || promoDiscountPesewas > 0 || itemReferralPesewas > 0) ? product.priceGhs : undefined,
      promoCode: appliedPromoCode,
      discountGhs: itemDiscountPesewas > 0 ? Number((itemDiscountPesewas / 100).toFixed(2)) : undefined,
      ...(itemReferralPesewas > 0 ? { referralCreditUsedGhs: Number((itemReferralPesewas / 100).toFixed(2)) } : {}),
      ...(isRowUnverified
        ? {
            isUnverifiedMtnOrder: true,
            unverifiedMtnReason: mtnMatch?.reason || 'Not verified under MTN Up2U',
            flaggedForReview: true,
            flaggedReason: `Unverified MTN Up2U order in bulk batch ${bulkBatchId} (${mtnMatch?.reason || 'unverified'})`
          }
        : {}),
      paymentStatus: 'unpaid',
      fulfillmentStatus: 'pending',
      lifecycleStatus: 'awaiting_payment',
      paymentReference,
      createdAt: nowIso,
      updatedAt: nowIso,
      providerEta: exactEta,
      notes: isAdminCodePayment
        ? `Bulk batch ${bulkBatchId} (${idx + 1}/${rows.length}) · Authorized via Admin Purchase Code`
        : `Bulk batch ${bulkBatchId} (${idx + 1}/${rows.length})`
    };

    return order;
  });

  // Recompute exact sum across createdOrders in case rounding shifted by 1 pesewa
  const actualPayableGhs = Number(createdOrders.reduce((s, o) => s + o.priceGhs, 0).toFixed(2));

  if (isWalletPayment && walletCustomer) {
    const currentWalletBal = Number((walletCustomer.walletBalanceGhs || 0).toFixed(2));
    if (currentWalletBal < actualPayableGhs) {
      const shortfall = Number((actualPayableGhs - currentWalletBal).toFixed(2));
      return res.status(400).json({
        error: `Insufficient wallet balance for bulk checkout (Available: GH₵ ${currentWalletBal.toFixed(2)}, Required: GH₵ ${actualPayableGhs.toFixed(2)}). Top up at least GH₵ ${shortfall.toFixed(2)} or pay via Paystack MoMo.`
      });
    }
  }

  // Prepend in reverse so row #1 stays at top of orders list
  for (let i = createdOrders.length - 1; i >= 0; i--) {
    orders.unshift(createdOrders[i]);
  }
  if (!isTest) {
    saveOrders();
    for (const ord of createdOrders) {
      if (ord.isUnverifiedMtnOrder) {
        notifyAdminOfUnverifiedMtnOrder(ord, ord.unverifiedMtnReason);
      }
    }
  }

  // Record / update customer entry
  const primaryPhone = createdOrders[0].recipientPhone;
  const customerEmail = effectiveUserEmail || `${primaryPhone}@guest.bundlebay.gh`;
  const existingCustomer = authCustomer || customers.find(c =>
    (effectiveUserId && c.uid === effectiveUserId) ||
    (c.email.toLowerCase() === customerEmail.toLowerCase()) ||
    (c.phone && c.phone.replace(/[\s\-()]/g, '') === primaryPhone)
  );

  if (existingCustomer) {
    existingCustomer.orderCount = (existingCustomer.orderCount || 0) + createdOrders.length;
    existingCustomer.lastOrderDate = nowIso;
    if (!existingCustomer.phone) existingCustomer.phone = primaryPhone;
  } else {
    customers.unshift({
      uid: effectiveUserId || `cust_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      displayName: effectiveUserEmail ? effectiveUserEmail.split('@')[0] : `Guest (${primaryPhone})`,
      email: customerEmail,
      phone: primaryPhone,
      status: 'active',
      createdAt: nowIso,
      orderCount: createdOrders.length,
      totalSpentGhs: 0,
      walletBalanceGhs: 0,
      lastOrderDate: nowIso
    });
  }
  if (!isTest) saveCustomers();

  if (isAdminCodePayment && adminPurchaseFbUser) {
    if (!isTest) {
      logAdminAction(
        adminPurchaseFbUser.email,
        'super_admin',
        'ADMIN_CODE_BULK_ORDER_PLACED',
        {
          batchId: bulkBatchId,
          itemCount: createdOrders.length,
          regularTotalGhs: rawTotalGhs
        },
        bulkBatchId,
        'Super Admin customer-login bulk purchase using ADMIN_PURCHASE_CODE'
      );
    }

    const updatedOrders: OrderRecord[] = [];
    for (const ord of createdOrders) {
      const updated = await fulfillVerifiedOrder(ord, 'Admin Purchase Code', isTest);
      updatedOrders.push(sanitizeOrderForCustomer(updated));
    }

    return res.status(201).json({
      batchId: bulkBatchId,
      paymentReference,
      orders: updatedOrders,
      itemCount: updatedOrders.length,
      totalAmountGhs: 0,
      originalTotalGhs: rawTotalGhs,
      discountGhs: rawTotalGhs,
      paidWithAdminCode: true
    });
  }

  if (isWalletPayment && walletCustomer) {
    const beforeBal = Number((walletCustomer.walletBalanceGhs || 0).toFixed(2));
    const afterBal = Number((beforeBal - actualPayableGhs).toFixed(2));
    walletCustomer.walletBalanceGhs = afterBal;
    walletCustomer.walletUpdatedAt = nowIso;

    walletTransactions.unshift({
      id: `WTX-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
      userId: walletCustomer.uid,
      userEmail: walletCustomer.email,
      type: 'purchase',
      amountGhs: actualPayableGhs,
      balanceBeforeGhs: beforeBal,
      balanceAfterGhs: afterBal,
      reference: paymentReference,
      orderId: bulkBatchId,
      note: `Bulk batch ${bulkBatchId} (${createdOrders.length} orders) paid via BundleBay Wallet`,
      createdAt: nowIso,
      status: 'completed'
    });

    if (!isTest) {
      saveCustomers();
      saveWalletTransactions();
    }

    const updatedOrders: OrderRecord[] = [];
    for (const ord of createdOrders) {
      const updated = await fulfillVerifiedOrder(ord, 'BundleBay Wallet', isTest);
      updatedOrders.push(sanitizeOrderForCustomer(updated));
    }

    return res.status(201).json({
      batchId: bulkBatchId,
      paymentReference,
      orders: updatedOrders,
      itemCount: updatedOrders.length,
      totalAmountGhs: actualPayableGhs,
      originalTotalGhs: rawTotalGhs,
      discountGhs: Number((rawTotalGhs - actualPayableGhs).toFixed(2)),
      promoCode: appliedPromoCode,
      paidWithWallet: true,
      walletBalanceGhs: afterBal,
      referralCreditsRemainingGhs: Number((walletCustomer.referralCreditsGhs || 0).toFixed(2))
    });
  }

  if (actualPayableGhs === 0 && appliedReferralCreditGhs > 0 && authCustomer) {
    if (!apiStatusCheckForWalletOrder(req)) {
      return res.status(400).json({
        error: 'API Gateway Not Linked: Live carrier dispatch credentials are not configured on this server.'
      });
    }
    const updatedOrders: OrderRecord[] = [];
    for (const ord of createdOrders) {
      const updated = await fulfillVerifiedOrder(ord, 'Referral Credit', isTest);
      updatedOrders.push(sanitizeOrderForCustomer(updated));
    }
    return res.status(201).json({
      batchId: bulkBatchId,
      paymentReference,
      orders: updatedOrders,
      itemCount: updatedOrders.length,
      totalAmountGhs: 0,
      originalTotalGhs: rawTotalGhs,
      discountGhs: rawTotalGhs,
      promoCode: appliedPromoCode,
      paidWithReferralCredit: true,
      referralCreditsRemainingGhs: Number((authCustomer.referralCreditsGhs || 0).toFixed(2))
    });
  }

  let authorizationUrl: string | undefined;
  let accessCode: string | undefined;

  const apiStatus = checkApiConfigured(req);
  const requestOrigin =
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.replace(/\/+$/, '') : '') ||
    (req.get('host') ? `${req.protocol}://${req.get('host')}` : '');
  const callbackUrl = requestOrigin
    ? `${requestOrigin}/?paystack_ref=${encodeURIComponent(paymentReference)}`
    : undefined;

  if (apiStatus.isPaystackLinked && process.env.PAYSTACK_SECRET_KEY) {
    try {
      const initResp = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: userEmail || 'customer@bundlebay.com.gh',
          amount: Math.round(actualPayableGhs * 100),
          currency: 'GHS',
          reference: paymentReference,
          ...(callbackUrl ? { callback_url: callbackUrl } : {}),
          channels: ['mobile_money', 'card'],
          metadata: {
            custom_fields: [
              { display_name: 'Bulk Batch ID', variable_name: 'bulk_batch_id', value: bulkBatchId },
              { display_name: 'Recipients', variable_name: 'item_count', value: `${createdOrders.length} orders` },
              { display_name: 'Primary Recipient', variable_name: 'recipient_phone', value: primaryPhone }
            ]
          }
        })
      });
      const initData: any = await initResp.json();
      if (initData?.status && initData?.data) {
        authorizationUrl = initData.data.authorization_url;
        accessCode = initData.data.access_code;
      }
    } catch (e) {
      console.warn('[BundleBay] Paystack bulk transaction initialize notice:', e);
    }
  }

  res.status(201).json({
    batchId: bulkBatchId,
    paymentReference,
    orders: createdOrders.map(sanitizeOrderForCustomer),
    itemCount: createdOrders.length,
    totalAmountGhs: actualPayableGhs,
    originalTotalGhs: rawTotalGhs,
    discountGhs: Number((rawTotalGhs - actualPayableGhs).toFixed(2)),
    promoCode: appliedPromoCode,
    paystackConfig: {
      key: process.env.PAYSTACK_PUBLIC_KEY || '',
      email: userEmail || 'customer@bundlebay.com.gh',
      amountInPesewas: Math.round(actualPayableGhs * 100),
      currency: 'GHS',
      reference: paymentReference,
      authorizationUrl,
      accessCode
    }
  });
});

// Shared idempotent fulfillment helper protected by per-order lock
const fulfillmentLocks = new Set<string>();
const activeBackgroundVerifications = new Set<string>();

async function dispatchOrderToCarrier(order: OrderRecord, isTest: boolean): Promise<OrderRecord> {
  if (order.providerOrderReference || order.lifecycleStatus === 'completed' || order.lifecycleStatus === 'refunded') {
    return order;
  }

  order.lifecycleStatus = 'fulfillment_pending';
  order.fulfillmentStatus = 'processing';
  order.updatedAt = new Date().toISOString();

  if (!order.idempotencyKey) {
    order.idempotencyKey = crypto.randomUUID();
  }

  try {
    const product = products.find(p => p.id === order.bundleId);
    const capacityGb = product ? product.volumeGb : (parseInt(order.bundleSize) || 1);
    order.correlationId = order.id;

    const purchaseRes = await executeDataSikaPurchase({
      phoneNumber: order.normalizedNumber || order.recipientPhone,
      network: order.network,
      capacityGb,
      reference: order.id,
      planCode: product?.providerPlanCode || product?.datamartPlanCode,
      datasikaProductId: product?.datasikaProductId,
      idempotencyKey: order.idempotencyKey
    }, isTest);

    if (purchaseRes.orderReference) {
      order.providerOrderReference = purchaseRes.orderReference;
    }
    if (Array.isArray(purchaseRes.alternateReferences) && purchaseRes.alternateReferences.length > 0) {
      order.providerAltReferences = purchaseRes.alternateReferences;
    }
    if (typeof purchaseRes.amountCharged === 'number' && Number.isFinite(purchaseRes.amountCharged)) {
      order.supplierCostGhs = purchaseRes.amountCharged;
    } else if (typeof product?.wholesalePriceGhs === 'number') {
      order.supplierCostGhs = product.wholesalePriceGhs;
    }
    order.heldForReview = Boolean(purchaseRes.heldForReview);
    order.providerFulfillmentStatus = purchaseRes.heldForReview ? 'HOLD' : purchaseRes.status;

    if (purchaseRes.success) {
      if (!isTest) {
        order.fulfillmentStatus = purchaseRes.heldForReview ? 'processing' : 'pending';
        order.lifecycleStatus = purchaseRes.heldForReview ? 'processing' : 'payment_verified';
        order.providerEta =
          order.network === 'MTN'
            ? '1-4 hours'
            : (order.network === 'Telecel' ? '~10 mins' : '5 mins');
        order.notes = purchaseRes.heldForReview
          ? `Order placed and paid (Ref: ${purchaseRes.orderReference || 'Confirmed'}). Undergoing standard carrier dispatch validation.`
          : `Order placed (Ref: ${purchaseRes.orderReference || 'Confirmed'}). Delivery status is verified automatically with the carrier for ${order.recipientPhone}.`;
      } else if (purchaseRes.status === 'DELIVERED') {
        order.fulfillmentStatus = 'delivered';
        order.lifecycleStatus = 'completed';
        order.providerEta = 'Delivered';
        order.notes = `Delivered to ${order.recipientPhone} on ${order.network} network`;
      } else if (purchaseRes.status === 'PROCESSING' || purchaseRes.status === 'REQUEST_IN_PROGRESS') {
        order.fulfillmentStatus = 'processing';
        order.lifecycleStatus = 'processing';
        order.providerEta =
          order.network === 'MTN'
            ? '1-4 hours'
            : (order.network === 'Telecel' ? '~10 mins' : '5 mins');
        order.notes = `Accepted by carrier gateway (Ref: ${purchaseRes.orderReference || 'Pending'}). In dispatch queue.`;
      }
    } else {
      order.supplierRefunded = Boolean(purchaseRes.supplierRefunded);
      order.fulfillmentStatus = 'manual_review';
      order.lifecycleStatus = 'manual_review';
      if (purchaseRes.supplierRefunded) {
        order.flaggedForReview = true;
        order.flaggedReason = 'Upstream dispatch failed and auto-refunded merchant API wallet. Admin handling required.';
      }
      order.notes = sanitizeGatewayText(purchaseRes.error) || 'Provider submission failed; queued for manual operator review.';
    }
  } catch (err: any) {
    order.fulfillmentStatus = 'manual_review';
    order.lifecycleStatus = 'manual_review';
    order.notes = `Provider exception: ${sanitizeGatewayText(err?.message)}. Queued for operator reconciliation.`;
  }

  order.updatedAt = new Date().toISOString();
  if (!isTest) {
    saveOrders();
    persistDeferredVerificationAdminOnly(order);
    await Promise.all([
      syncOrderToFirestoreRest(order),
      persistDocToFirestore('orders', order.id, sanitizeOrderForCustomer(order))
    ]);
  }
  return order;
}

async function runBackgroundMtnVerificationAndPlacement(orderId: string): Promise<void> {
  if (SERVER_TEST_MODE || activeBackgroundVerifications.has(orderId)) return;
  const order = orders.find(o => o.id === orderId);
  if (
    !order ||
    order.paymentStatus !== 'verified' ||
    order.providerOrderReference ||
    order.lifecycleStatus === 'completed' ||
    order.lifecycleStatus === 'refunded' ||
    !order.deferredVerification ||
    order.deferredVerification.status !== 'pending'
  ) {
    return;
  }

  activeBackgroundVerifications.add(orderId);
  try {
    const norm = normalizeGhanaPhoneNumber(order.normalizedNumber || order.recipientPhone);
    const startedMs = new Date(order.deferredVerification.startedAt).getTime() || Date.now();
    const deadlineMs = startedMs + 105_000; // ~1m45s window (1 to 2 mins) before auto-placing for admin
    const retryDelaysMs = [4000, 18000, 22000, 25000, 26000];

    let verified = false;
    let sawExplicitReject = false;
    let lastError = 'Upstream verification unavailable';

    for (let idx = 0; idx < retryDelaysMs.length; idx++) {
      const remaining = deadlineMs - Date.now();
      if (remaining <= 2000) break;

      const waitMs = Math.min(retryDelaysMs[idx], Math.max(500, remaining - 7500));
      if (waitMs > 0) {
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }

      const freshOrder = orders.find(o => o.id === orderId);
      if (
        !freshOrder ||
        freshOrder.paymentStatus !== 'verified' ||
        freshOrder.providerOrderReference ||
        freshOrder.lifecycleStatus === 'completed' ||
        freshOrder.lifecycleStatus === 'refunded' ||
        freshOrder.deferredVerification?.status !== 'pending'
      ) {
        return;
      }

      // Reuse newly verified number if already verified in another parallel order
      const cachedRec = verifiedNumbersMap[norm];
      let acceptedNow = Boolean(cachedRec?.accepted && new Date(cachedRec.expiresAt).getTime() > Date.now());
      let verifyMs = 0;

      if (!acceptedNow) {
        const startedCheck = Date.now();
        const verifyRes = await verifyMtnNumbersBulk([norm], false, {
          forceRefresh: true,
          maxWaitMs: 7000
        }).catch(() => ({ status: 'unavailable' as const, error: 'Carrier check exception' }));
        verifyMs = Date.now() - startedCheck;

        const match = verifyRes.status === 'success' ? verifyRes.results?.[0] : undefined;
        if (match?.accepted) {
          acceptedNow = true;
          const nowIso = new Date().toISOString();
          const newRec: VerifiedNumberRecord = {
            normalizedNumber: norm,
            network: 'MTN',
            accepted: true,
            source: 'live_gateway',
            verifiedAt: nowIso,
            expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
            lastUsedAt: nowIso,
            hitCount: 1
          };
          verifiedNumbersMap[norm] = newRec;
          seedVerifiedNumbersStore([newRec]);
          saveVerifiedNumbersRegistry([newRec]);
        } else if (match && !match.accepted) {
          const isTransient =
            match.reason === 'check_unavailable' ||
            Boolean(match.reason?.toLowerCase().includes('unavailable'));
          if (!isTransient) {
            sawExplicitReject = true;
          }
          lastError = match.reason || 'Not accepted by carrier check';
        } else {
          lastError = verifyRes.error || 'Carrier verification unavailable';
        }
      }

      const nowIso = new Date().toISOString();
      freshOrder.deferredVerification.attempts = (freshOrder.deferredVerification.attempts || 0) + 1;
      freshOrder.deferredVerification.lastAttemptAt = nowIso;
      if (!acceptedNow) {
        freshOrder.deferredVerification.lastError = lastError;
      }

      if (acceptedNow) {
        verified = true;
        freshOrder.verificationResult = {
          accepted: true,
          normalized: norm,
          reason: null,
          verifiedAt: nowIso,
          apiStatus: 'success',
          verificationMs: verifyMs
        };
        freshOrder.verificationTimestamp = nowIso;
        freshOrder.deferredVerification.status = 'verified';
        freshOrder.deferredVerification.completedAt = nowIso;
        freshOrder.deferredVerification.placementOutcome = 'placed_after_verify';
        delete freshOrder.deferredVerification.lastError;

        while (fulfillmentLocks.has(freshOrder.id)) {
          await new Promise(resolve => setTimeout(resolve, 150));
        }
        fulfillmentLocks.add(freshOrder.id);
        try {
          await dispatchOrderToCarrier(freshOrder, false);
        } finally {
          fulfillmentLocks.delete(freshOrder.id);
        }
        return;
      }

      saveOrders();
      persistDeferredVerificationAdminOnly(freshOrder);
    }

    // After 1 to 2 mins of background retrying without acceptance: place order anyway; admin handles the rest
    if (!verified) {
      const finalOrder = orders.find(o => o.id === orderId);
      if (
        !finalOrder ||
        finalOrder.paymentStatus !== 'verified' ||
        finalOrder.providerOrderReference ||
        finalOrder.lifecycleStatus === 'completed' ||
        finalOrder.lifecycleStatus === 'refunded'
      ) {
        return;
      }
      const nowIso = new Date().toISOString();
      finalOrder.deferredVerification = {
        ...(finalOrder.deferredVerification || { attempts: 0, startedAt: nowIso }),
        status: sawExplicitReject ? 'ineligible_placed' : 'timed_out_placed',
        completedAt: nowIso,
        lastError,
        placementOutcome: 'placed_for_admin_review'
      };
      finalOrder.flaggedForReview = true;
      finalOrder.flaggedReason = sawExplicitReject
        ? `MTN Up2U background checks could not verify eligibility (${finalOrder.deferredVerification.attempts} attempts: ${lastError}). Order placed for admin handling.`
        : `MTN Up2U verification timed out after ~2 mins (${finalOrder.deferredVerification.attempts} attempts). Order placed automatically for admin review.`;
      finalOrder.isUnverifiedMtnOrder = true;
      finalOrder.unverifiedMtnReason = lastError;
      notifyAdminOfUnverifiedMtnOrder(finalOrder, finalOrder.flaggedReason);

      while (fulfillmentLocks.has(finalOrder.id)) {
        await new Promise(resolve => setTimeout(resolve, 150));
      }
      fulfillmentLocks.add(finalOrder.id);
      try {
        await dispatchOrderToCarrier(finalOrder, false);
        if (finalOrder.deferredVerification) {
          finalOrder.deferredVerification.placementOutcome =
            finalOrder.lifecycleStatus === 'manual_review' ? 'manual_review' : 'placed_on_gateway';
          saveOrders();
          persistDeferredVerificationAdminOnly(finalOrder);
        }
      } finally {
        fulfillmentLocks.delete(finalOrder.id);
      }
    }
  } finally {
    activeBackgroundVerifications.delete(orderId);
  }
}

function resumePendingDeferredVerifications() {
  if (SERVER_TEST_MODE) return;
  for (const ord of orders) {
    if (
      ord.paymentStatus === 'verified' &&
      !ord.providerOrderReference &&
      ord.lifecycleStatus !== 'completed' &&
      ord.lifecycleStatus !== 'refunded' &&
      ord.deferredVerification?.status === 'pending'
    ) {
      void runBackgroundMtnVerificationAndPlacement(ord.id);
    }
  }
}

async function fulfillVerifiedOrder(order: OrderRecord, paymentMethod: string, isTest: boolean) {
  if (fulfillmentLocks.has(order.id)) {
    return order;
  }
  fulfillmentLocks.add(order.id);
  try {
    const alreadyHadVerifiedTxn = transactions.some(
      t => t.orderId === order.id && t.status === 'success'
    );
    const alreadyCountedPromoForRef = transactions.some(
      t => t.reference === order.paymentReference && t.status === 'success'
    );

    order.paymentStatus = 'verified';
    if (order.lifecycleStatus === 'awaiting_payment' || order.lifecycleStatus === 'failed') {
      order.lifecycleStatus = 'payment_verified';
    }
    order.paymentChannel = paymentMethod;
    order.updatedAt = new Date().toISOString();

    if (!alreadyHadVerifiedTxn) {
      transactions.unshift({
        id: `TXN-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
        orderId: order.id,
        reference: order.paymentReference,
        amountGhs: order.priceGhs,
        currency: 'GHS',
        paymentMethod,
        status: 'success',
        verified: true,
        paidAt: new Date().toISOString(),
        customerPhone: order.recipientPhone,
        customerEmail: order.userEmail || (order.agentSlug ? `customer@${order.agentSlug}.store.gh` : 'customer@bundlebay.com.gh')
      });

      // Increment customer lifetime spend once per order when transaction is first recorded
      const customerEmail = order.userEmail || (order.agentSlug ? `${order.recipientPhone}@guest.${order.agentSlug}.store.gh` : `${order.recipientPhone}@guest.bundlebay.gh`);
      const customer = customers.find(c =>
        (order.userId && c.uid === order.userId) ||
        (c.email.toLowerCase() === customerEmail.toLowerCase()) ||
        (c.phone && c.phone.replace(/[\s\-()]/g, '') === order.recipientPhone.replace(/[\s\-()]/g, ''))
      );
      if (customer) {
        customer.totalSpentGhs = Number(((customer.totalSpentGhs || 0) + order.priceGhs).toFixed(2));

        // Idempotent atomic referral credit deduction after verified payment
        if (order.referralCreditUsedGhs && order.referralCreditUsedGhs > 0 && !order.referralCreditDeducted) {
          const curCredit = Number((customer.referralCreditsGhs || 0).toFixed(2));
          customer.referralCreditsGhs = Number(Math.max(0, curCredit - order.referralCreditUsedGhs).toFixed(2));
          order.referralCreditDeducted = true;
        }

        // Qualify customer's referral on their first verified order & issue GH₵ 1.00 every 5 friends
        const pendingRef = referrals.find(r => r.referredUid === customer.uid && r.status !== 'qualified');
        if (pendingRef) {
          const referrer = customers.find(c => c.uid === pendingRef.referrerUid);
          if (referrer && referrer.uid !== customer.uid) {
            const refNow = new Date().toISOString();
            pendingRef.status = 'qualified';
            pendingRef.firstOrderId = order.id;
            pendingRef.qualifiedAt = refNow;
            pendingRef.updatedAt = refNow;

            referrer.referralQualifiedCount = (referrer.referralQualifiedCount || 0) + 1;
            referrer.referralCycleProgress = (referrer.referralCycleProgress || 0) + 1;

            let unlockedBonus = 0;
            while (referrer.referralCycleProgress >= 5) {
              referrer.referralCycleProgress -= 5;
              referrer.referralCreditsGhs = Number(((referrer.referralCreditsGhs || 0) + 1.0).toFixed(2));
              referrer.referralTotalEarnedGhs = Number(((referrer.referralTotalEarnedGhs || 0) + 1.0).toFixed(2));
              unlockedBonus += 1.0;
            }

            if (unlockedBonus > 0 && !isTest) {
              pushNotification({
                userId: referrer.uid,
                userEmail: referrer.email,
                type: 'wallet',
                title: `Referral Reward Unlocked: +GH₵ ${unlockedBonus.toFixed(2)} Credit!`,
                message: `5 of your referred friends completed orders! GH₵ ${unlockedBonus.toFixed(2)} checkout credit is ready in your account (never expires).`,
                linkView: 'profile',
                referenceId: pendingRef.id
              });
            }

            if (!isTest) {
              saveReferrals();
              await Promise.all([
                persistDocToFirestore('referrals', pendingRef.id, pendingRef),
                persistDocToFirestore('customers', referrer.uid, referrer)
              ]);
            }
          }
        }

        if (!isTest) {
          saveCustomers();
          await persistDocToFirestore('customers', customer.uid, customer);
        }
      }

      // Update reseller agent site & registered customer metrics when order came from an Agent Site
      if (order.agentId) {
        const agent = agentSites.find(a => a.id === order.agentId || a.slug === order.agentSlug);
        if (agent) {
          agent.ordersCount = (agent.ordersCount || 0) + 1;
          agent.totalRevenueGhs = Number(((agent.totalRevenueGhs || 0) + order.priceGhs).toFixed(2));
          agent.totalMarkupEarnedGhs = Number(((agent.totalMarkupEarnedGhs || 0) + Number(order.agentMarkupGhs || 0)).toFixed(2));
          agent.updatedAt = new Date().toISOString();
          if (!isTest) {
            saveAgentSites();
            await persistDocToFirestore('agent_sites', agent.id, agent);
          }
        }
        const ac = agentCustomers.find(
          item =>
            item.agentId === order.agentId &&
            ((order.userId && item.uid === order.userId) ||
              (order.userEmail && item.email.toLowerCase() === order.userEmail.toLowerCase()))
        );
        if (ac) {
          ac.ordersCount = (ac.ordersCount || 0) + 1;
          ac.totalSpentGhs = Number(((ac.totalSpentGhs || 0) + order.priceGhs).toFixed(2));
          ac.lastOrderAt = new Date().toISOString();
          if (!isTest) {
            saveAgentCustomers();
            await persistDocToFirestore('agent_customers', ac.id, ac);
          }
        }
      }

      // Increment promo redemption counter once per checkout paymentReference
      if (order.promoCode && !alreadyCountedPromoForRef) {
        const usedPromo = promoCodes.find(p => p.code.toUpperCase() === order.promoCode!.toUpperCase());
        if (usedPromo) {
          usedPromo.usedCount = (usedPromo.usedCount || 0) + 1;
          if (!isTest) savePromoCodes();
        }
      }

      if (order.isUnverifiedMtnOrder && !isTest) {
        notifyAdminOfUnverifiedMtnOrder(order, order.unverifiedMtnReason);
      }
    }

    // If order already reached a terminal or active carrier dispatch state, skip duplicate dispatch
    if (order.providerOrderReference || order.lifecycleStatus === 'completed' || order.lifecycleStatus === 'refunded') {
      if (!isTest) {
        saveOrders();
        saveTransactions();
        await persistDocToFirestore('orders', order.id, sanitizeOrderForCustomer(order));
      }
      return order;
    }

    // Live MTN order whose verification exceeded 13s: keep customer unblocked and continue verification/auto-placement in background (admin-only visibility)
    const shouldDeferToBackground =
      !isTest &&
      order.network === 'MTN' &&
      order.verificationResult?.apiStatus === 'deferred_background' &&
      (!order.deferredVerification || order.deferredVerification.status === 'pending');

    if (shouldDeferToBackground) {
      const nowIso = new Date().toISOString();
      order.fulfillmentStatus = 'processing';
      order.lifecycleStatus = 'processing';
      order.providerEta = '1-4 hours';
      order.notes = `Payment verified. Order ${order.id} is queued for MTN carrier dispatch.`;
      order.deferredVerification = order.deferredVerification || {
        status: 'pending',
        attempts: 0,
        startedAt: nowIso,
        maxDeadlineAt: new Date(Date.now() + 105_000).toISOString()
      };
      order.updatedAt = nowIso;

      saveOrders();
      saveTransactions();
      persistDeferredVerificationAdminOnly(order);
      await Promise.all([
        syncOrderToFirestoreRest(order),
        persistDocToFirestore('orders', order.id, sanitizeOrderForCustomer(order)),
        ...transactions
          .filter(t => t.orderId === order.id)
          .slice(0, 1)
          .map(t => persistDocToFirestore('transactions', t.id, t))
      ]);
      void runBackgroundMtnVerificationAndPlacement(order.id);
      return order;
    }

    await dispatchOrderToCarrier(order, isTest);

    if (!isTest) {
      await Promise.all(
        transactions
          .filter(t => t.orderId === order.id)
          .slice(0, 1)
          .map(t => persistDocToFirestore('transactions', t.id, t))
      );
    }
    return order;
  } finally {
    fulfillmentLocks.delete(order.id);
  }
}

// Paystack payment verification & fulfillment trigger (supports single, bulk batches, and wallet top-ups)
app.post('/api/paystack/verify/:reference', async (req: Request, res: Response) => {
  const { reference } = req.params;
  const { testSuccess } = req.body || {};

  if (reference.startsWith('BB_TOPUP_') || reference.startsWith('TOPUP_')) {
    const topupResult = await verifyWalletTopUpByReference(reference, isTestRequest(req), testSuccess);
    if (!topupResult.found) {
      return res.status(404).json({ verified: false, error: topupResult.error });
    }
    if (!topupResult.verified) {
      return res.status(400).json({ verified: false, error: topupResult.error });
    }
    return res.json({
      verified: true,
      isWalletTopUp: true,
      alreadyProcessed: topupResult.alreadyProcessed,
      walletBalanceGhs: topupResult.walletBalanceGhs,
      topup: topupResult.topup
    });
  }

  const matchedOrders = orders.filter(o => o.paymentReference === reference);
  if (matchedOrders.length === 0) {
    return res.status(404).json({ error: 'Order with this reference not found.' });
  }

  // Idempotency: if all matched orders are already verified & dispatched/completed, return existing state
  const allAlreadyProcessed = matchedOrders.every(
    o => o.paymentStatus === 'verified' && (o.lifecycleStatus === 'completed' || Boolean(o.providerOrderReference) || o.deferredVerification?.status === 'pending')
  );
  if (allAlreadyProcessed) {
    const cleanOrders = matchedOrders.map(sanitizeOrderForCustomer);
    return res.json({
      verified: true,
      order: cleanOrders[0],
      orders: cleanOrders,
      isBulk: cleanOrders.length > 1,
      alreadyProcessed: true
    });
  }

  let paymentVerified = false;
  let paymentMethod = 'Mobile Money (Ghana)';

  const apiStatus = checkApiConfigured(req);
  const isTest = isTestRequest(req);
  const expectedTotalGhs = Number(matchedOrders.reduce((s, o) => s + o.priceGhs, 0).toFixed(2));

  // If live credentials are not linked and not running test suite, NEVER fabricate a purchased bundle!
  if (!apiStatus.isLiveEnabled) {
    const nowIso = new Date().toISOString();
    for (const o of matchedOrders) {
      o.paymentStatus = 'failed';
      o.lifecycleStatus = 'failed';
      o.updatedAt = nowIso;
    }
    saveOrders();
    return res.status(400).json({
      verified: false,
      livePurchasingEnabled: false,
      error: 'API Gateway Not Linked: Live purchasing is currently disabled because live payment and carrier dispatch credentials are not configured on the server. Fake purchases are never simulated.'
    });
  }

  // Live or test verification
  if (isTest && testSuccess !== false) {
    paymentVerified = true;
    paymentMethod = 'Test MoMo Sandbox';
  } else if (apiStatus.isPaystackLinked) {
    const secretKey = process.env.PAYSTACK_SECRET_KEY!;
    try {
      const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: {
          Authorization: `Bearer ${secretKey}`
        }
      });
      const data: any = await response.json();
      if (data.status && data.data && data.data.status === 'success') {
        const amountGhs = data.data.amount / 100;
        if (data.data.currency === 'GHS' && Math.abs(amountGhs - expectedTotalGhs) < 0.02) {
          paymentVerified = true;
          paymentMethod = data.data.channel || 'Paystack MoMo';
        }
      }
    } catch (err: any) {
      console.error('Paystack verification error:', err);
    }
  }

  // If payment did not pass verification, fail all matching orders and NEVER execute carrier purchase
  if (!paymentVerified) {
    const nowIso = new Date().toISOString();
    for (const o of matchedOrders) {
      o.paymentStatus = 'failed';
      o.lifecycleStatus = 'failed';
      o.updatedAt = nowIso;
    }
    if (!isTest) saveOrders();
    return res.status(400).json({ verified: false, error: 'Payment verification failed on Paystack gateway.' });
  }

  // Fulfill every order in the batch sequentially to DataMart
  const updatedOrders: OrderRecord[] = [];
  for (const ord of matchedOrders) {
    const updated = await fulfillVerifiedOrder(ord, paymentMethod, isTest);
    updatedOrders.push(sanitizeOrderForCustomer(updated));
  }

  res.json({
    verified: true,
    order: updatedOrders[0],
    orders: updatedOrders,
    isBulk: updatedOrders.length > 1
  });
});

// Official Paystack webhook listener with strict HMAC SHA512 signature check & idempotent fulfillment
app.post('/api/paystack/webhook', async (req: Request, res: Response) => {
  const signature = String(req.headers['x-paystack-signature'] || '');
  const secretKey = process.env.PAYSTACK_SECRET_KEY;

  if (!secretKey || secretKey === 'MY_PAYSTACK_SECRET_KEY' || secretKey === 'sk_test_bundlebay_demo') {
    return res.status(503).json({ error: 'Paystack webhook secret not configured.' });
  }

  const rawBody: Buffer = (req as any).rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const expectedHash = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedHash);

  if (!signature || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
  }

  const event = req.body;
  if (event && event.event === 'charge.success') {
    const reference = String(event.data?.reference || '');
    const paidAmountGhs = Number(event.data?.amount || 0) / 100;
    const currency = String(event.data?.currency || 'GHS');

    if (reference.startsWith('BB_TOPUP_') && currency === 'GHS') {
      await verifyWalletTopUpByReference(reference, false, undefined, event.data?.channel || 'Paystack Webhook');
    } else {
      const matchedOrders = orders.filter(o => o.paymentReference === reference);
      if (matchedOrders.length > 0 && currency === 'GHS') {
        const expectedTotalGhs = Number(matchedOrders.reduce((s, o) => s + o.priceGhs, 0).toFixed(2));
        if (Math.abs(paidAmountGhs - expectedTotalGhs) < 0.02) {
          for (const ord of matchedOrders) {
            if (ord.paymentStatus !== 'verified' || (!ord.providerOrderReference && ord.lifecycleStatus !== 'completed')) {
              await fulfillVerifiedOrder(ord, event.data?.channel || 'Paystack Webhook', false);
            }
          }
        }
      }
    }
  }

  res.sendStatus(200);
});

// DataSika v2 webhook listener for instant push delivery & refund updates (keeps legacy alias path safely)
app.post(['/api/datasika/webhook', '/api/datamart/webhook'], async (req: Request, res: Response) => {
  await ensureHydrated();
  const payload = req.body || {};
  const inner =
    (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data) && payload.data) ||
    payload;
  const providerRef = String(
    inner?.order_id ||
      inner?.orderId ||
      inner?.orderReference ||
      inner?.reference ||
      inner?.order_reference ||
      inner?.transactionId ||
      payload.order_id ||
      payload.orderId ||
      payload.orderReference ||
      payload.reference ||
      ''
  ).trim();
  const eventHint = String(payload.event || inner?.event || '').trim().toUpperCase();
  const rawState = String(
    inner?.status ||
      inner?.deliveryStatus ||
      inner?.delivery_status ||
      inner?.orderStatus ||
      inner?.order_status ||
      inner?.fulfillmentStatus ||
      payload.status ||
      (eventHint.includes('DELIVERED') || eventHint.includes('COMPLETED')
        ? 'DELIVERED'
        : eventHint.includes('REFUNDED')
        ? 'REFUNDED'
        : eventHint.includes('FAILED')
        ? 'FAILED'
        : '')
  )
    .trim()
    .toUpperCase();

  const supplierRef = String(inner?.supplier_reference || payload.supplier_reference || '').trim() || undefined;
  const heldForReview = Boolean(inner?.held_for_review ?? payload.held_for_review);
  const amountCharged =
    typeof (inner?.amount_charged ?? payload.amount_charged) === 'number'
      ? Number(inner?.amount_charged ?? payload.amount_charged)
      : undefined;
  const webhookRefunded = Boolean(inner?.refunded ?? payload.refunded);

  if (providerRef && rawState) {
    const matched = orders.filter(
      o =>
        o.providerOrderReference === providerRef ||
        o.paymentReference === providerRef ||
        o.id === providerRef ||
        (Array.isArray(o.providerAltReferences) && o.providerAltReferences.includes(providerRef))
    );
    for (const ord of matched) {
      ord.providerFulfillmentStatus = heldForReview ? 'HOLD' : rawState;
      ord.heldForReview = heldForReview;
      if (supplierRef) ord.providerTransactionRef = supplierRef;
      if (typeof amountCharged === 'number' && Number.isFinite(amountCharged) && amountCharged > 0) {
        ord.supplierCostGhs = Number(amountCharged.toFixed(2));
      }
      if (['DELIVERED', 'COMPLETED', 'COMPLETE', 'SUCCESSFUL', 'FULFILLED', 'SENT', 'DONE'].includes(rawState)) {
        const wasDelivered = ord.fulfillmentStatus === 'delivered' && ord.lifecycleStatus === 'completed';
        ord.fulfillmentStatus = 'delivered';
        ord.lifecycleStatus = 'completed';
        ord.heldForReview = false;
        ord.providerEta = 'Delivered';
        ord.notes = `Delivered to ${ord.recipientPhone} on ${ord.network} network (verified by carrier)`;
        ord.updatedAt = new Date().toISOString();
        markNumberVerifiedFromOrder(ord.normalizedNumber || ord.recipientPhone, ord.network);
        saveOrders();
        await Promise.all([
          syncOrderToFirestoreRest(ord),
          persistDocToFirestore('orders', ord.id, sanitizeOrderForCustomer(ord))
        ]);
        if (!wasDelivered && (ord.userId || ord.userEmail)) {
          pushNotification({
            userId: ord.userId || ord.userEmail || '',
            userEmail: ord.userEmail || '',
            type: 'order_update',
            title: `Order Delivered (${ord.id})`,
            message: `${ord.bundleName} has been delivered to ${ord.recipientPhone}.`,
            linkView: 'tracking',
            referenceId: ord.id
          });
        }
      } else if (rawState === 'REFUNDED' || webhookRefunded) {
        ord.fulfillmentStatus = 'failed';
        ord.lifecycleStatus = 'failed';
        ord.heldForReview = false;
        ord.supplierRefunded = true;
        ord.notes = 'Carrier fulfillment reversed — awaiting admin resolution';
        ord.updatedAt = new Date().toISOString();
        saveOrders();
        await Promise.all([
          syncOrderToFirestoreRest(ord),
          persistDocToFirestore('orders', ord.id, sanitizeOrderForCustomer(ord))
        ]);
      } else if (['FAILED', 'FAIL', 'REJECTED', 'CANCELLED', 'CANCELED', 'ERROR', 'REVERSED'].includes(rawState)) {
        ord.fulfillmentStatus = 'failed';
        ord.lifecycleStatus = 'failed';
        ord.heldForReview = false;
        ord.updatedAt = new Date().toISOString();
        saveOrders();
        await Promise.all([
          syncOrderToFirestoreRest(ord),
          persistDocToFirestore('orders', ord.id, sanitizeOrderForCustomer(ord))
        ]);
      } else if (heldForReview) {
        ord.updatedAt = new Date().toISOString();
        saveOrders();
        await Promise.all([
          syncOrderToFirestoreRest(ord),
          persistDocToFirestore('orders', ord.id, sanitizeOrderForCustomer(ord))
        ]);
      }
    }
  }

  res.status(200).json({ received: true });
});

function upsertOrderInMemory(order: OrderRecord): OrderRecord {
  const idx = orders.findIndex(o => o.id.toUpperCase() === order.id.toUpperCase());
  if (idx === -1) {
    orders.unshift(order);
    return order;
  }
  orders[idx] = { ...orders[idx], ...order };
  return orders[idx];
}

const PROVIDER_SYNC_COOLDOWN_MS = 12_000;
const AUTO_POLL_TICK_MS = 15_000;
const AUTO_POLL_MAX_ORDER_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const lastProviderSyncAtMs = new Map<string, number>();
const inFlightOrderSyncs = new Map<
  string,
  Promise<{ order: OrderRecord; providerTracked: boolean; providerStatus?: string; raw?: any }>
>();
let providerStatusRateLimitUntilMs = 0;
let autoDeliveryPollerTimer: ReturnType<typeof setInterval> | null = null;
let autoDeliverySweepInProgress = false;

function getPollIntervalForOrderAgeMs(ageMs: number): number {
  if (ageMs < 5 * 60 * 1000) return 20_000;
  if (ageMs < 30 * 60 * 1000) return 45_000;
  if (ageMs < 6 * 60 * 60 * 1000) return 120_000;
  if (ageMs < 48 * 60 * 60 * 1000) return 600_000;
  return 1_800_000;
}

async function findUncompletedOrderForPhone(normalizedPhone: string): Promise<OrderRecord | null> {
  const target = normalizeGhanaPhoneNumber(normalizedPhone);
  if (!/^0[235][0-9]{8}$/.test(target)) return null;

  const byId = new Map<string, OrderRecord>();
  for (const o of orders) {
    if (normalizeGhanaPhoneNumber(o.normalizedNumber || o.recipientPhone) === target) {
      byId.set(o.id.toUpperCase(), o);
    }
  }

  // Merge Firestore cross-device tracking state so cold serverless hosts reflect completed/active status accurately
  try {
    const fsOrders = await fetchOrdersByPhoneFromFirestoreRest(target);
    for (const fso of fsOrders) {
      const key = fso.id.toUpperCase();
      const prev = byId.get(key);
      if (!prev || new Date(fso.updatedAt || fso.createdAt).getTime() >= new Date(prev.updatedAt || prev.createdAt).getTime()) {
        byId.set(key, fso);
      }
    }
  } catch {
    // Fallback to in-memory list
  }

  const activeCandidates = Array.from(byId.values()).filter(
    o =>
      o.paymentStatus === 'verified' &&
      o.lifecycleStatus !== 'completed' &&
      o.lifecycleStatus !== 'refunded' &&
      o.lifecycleStatus !== 'failed' &&
      o.fulfillmentStatus !== 'delivered'
  );

  // Immediately check live DataSika delivery status for any active candidate with a carrier reference
  for (const candidate of activeCandidates) {
    if (candidate.providerOrderReference) {
      const canonical = orders.find(o => o.id.toUpperCase() === candidate.id.toUpperCase()) || upsertOrderInMemory(candidate);
      await syncOrderWithProvider(canonical, false, true);
      if (
        canonical.fulfillmentStatus !== 'delivered' &&
        canonical.lifecycleStatus !== 'completed' &&
        canonical.lifecycleStatus !== 'refunded' &&
        canonical.lifecycleStatus !== 'failed'
      ) {
        return canonical;
      }
    } else {
      return candidate;
    }
  }

  return null;
}

async function syncOrderWithProvider(
  order: OrderRecord,
  isTest: boolean,
  forceLiveSync = false
): Promise<{ order: OrderRecord; providerTracked: boolean; providerStatus?: string; raw?: any }> {
  const isAlreadyTerminal =
    order.fulfillmentStatus === 'delivered' ||
    order.lifecycleStatus === 'completed' ||
    order.lifecycleStatus === 'refunded' ||
    order.lifecycleStatus === 'failed';

  if (isAlreadyTerminal || !order.providerOrderReference) {
    return { order, providerTracked: false, providerStatus: order.providerFulfillmentStatus };
  }

  // Only poll paid/active carrier-dispatched orders unless explicitly forced
  if (
    !forceLiveSync &&
    (order.paymentStatus !== 'verified' ||
      !['processing', 'pending', 'manual_review'].includes(order.fulfillmentStatus))
  ) {
    return { order, providerTracked: false, providerStatus: order.providerFulfillmentStatus };
  }

  const key = order.id.toUpperCase();
  if (!isTest) {
    const nowMs = Date.now();
    if (nowMs < providerStatusRateLimitUntilMs) {
      return { order, providerTracked: false, providerStatus: order.providerFulfillmentStatus };
    }
    const pendingSync = inFlightOrderSyncs.get(key);
    if (pendingSync) {
      return pendingSync;
    }
    const lastSyncMs = lastProviderSyncAtMs.get(key) || 0;
    if (!forceLiveSync && nowMs - lastSyncMs < PROVIDER_SYNC_COOLDOWN_MS) {
      return { order, providerTracked: true, providerStatus: order.providerFulfillmentStatus };
    }
  }

  const runSync = async (): Promise<{
    order: OrderRecord;
    providerTracked: boolean;
    providerStatus?: string;
    raw?: any;
  }> => {
    try {
      const statusRes = await trackDataSikaOrderStatus(order.providerOrderReference!, isTest, {
        alternateReferences: order.providerAltReferences,
        phoneNumber: order.normalizedNumber || order.recipientPhone,
        network: order.network,
        capacityGb: Number(String(order.bundleSize || '').replace(/[^\d.]/g, '')) || undefined,
        createdAt: order.createdAt
      });

      if (!isTest) {
        lastProviderSyncAtMs.set(key, Date.now());
      }

      if (statusRes.rateLimited) {
        providerStatusRateLimitUntilMs = Date.now() + Math.max(5, statusRes.retryAfterSec || 15) * 1000;
        return { order, providerTracked: false, raw: statusRes.rawResponse };
      }

      if (!statusRes.success) {
        return { order, providerTracked: false, raw: statusRes.rawResponse };
      }

      const prevStatus = order.fulfillmentStatus;
      const prevProvider = order.providerFulfillmentStatus;
      const nextProviderStatus = statusRes.heldForReview ? 'HOLD' : statusRes.status;
      let changed =
        prevProvider !== nextProviderStatus ||
        Boolean(order.heldForReview) !== Boolean(statusRes.heldForReview);

      if (statusRes.orderReference && statusRes.orderReference !== order.providerOrderReference) {
        order.providerOrderReference = statusRes.orderReference;
        changed = true;
      }
      order.providerFulfillmentStatus = nextProviderStatus;
      order.heldForReview = Boolean(statusRes.heldForReview);
      if (statusRes.supplierReference && statusRes.supplierReference !== order.providerTransactionRef) {
        order.providerTransactionRef = statusRes.supplierReference;
        changed = true;
      }
      if (
        typeof statusRes.amountCharged === 'number' &&
        statusRes.amountCharged > 0 &&
        order.supplierCostGhs !== statusRes.amountCharged
      ) {
        order.supplierCostGhs = statusRes.amountCharged;
        changed = true;
      }

      if (statusRes.status === 'DELIVERED') {
        order.fulfillmentStatus = 'delivered';
        order.lifecycleStatus = 'completed';
        order.heldForReview = false;
        order.providerEta = 'Delivered';
        order.notes = `Delivered to ${order.recipientPhone} on ${order.network} network (automatically verified by carrier)`;
        order.updatedAt = new Date().toISOString();
        changed = true;
        if (!isTest) {
          markNumberVerifiedFromOrder(order.normalizedNumber || order.recipientPhone, order.network);
        }
        if (prevStatus !== 'delivered' && !isTest) {
          if (order.userId || order.userEmail) {
            pushNotification({
              userId: order.userId || order.userEmail || '',
              userEmail: order.userEmail || '',
              type: 'order_update',
              title: `Order Delivered (${order.id})`,
              message: `${order.bundleName} has been delivered to ${order.recipientPhone}.`,
              linkView: 'tracking',
              referenceId: order.id
            });
          }
        }
      } else if (statusRes.status === 'REFUNDED' || statusRes.supplierRefunded) {
        order.fulfillmentStatus = 'failed';
        order.lifecycleStatus = 'failed';
        order.heldForReview = false;
        order.supplierRefunded = true;
        order.notes = 'Carrier fulfillment reversed — awaiting admin resolution';
        order.updatedAt = new Date().toISOString();
        changed = true;
      } else if (statusRes.status === 'FAILED') {
        order.fulfillmentStatus = 'failed';
        order.lifecycleStatus = 'failed';
        order.heldForReview = false;
        order.notes = sanitizeGatewayText(statusRes.error) || 'Carrier rejected transaction';
        order.updatedAt = new Date().toISOString();
        changed = true;
      }

      if (changed && !isTest) {
        upsertOrderInMemory(order);
        saveOrders();
        await Promise.all([
          syncOrderToFirestoreRest(order),
          persistDocToFirestore('orders', order.id, sanitizeOrderForCustomer(order))
        ]);
      }

      return {
        order,
        providerTracked: true,
        providerStatus: nextProviderStatus,
        raw: statusRes.rawResponse
      };
    } catch (e) {
      console.error('Order tracking sync error:', e);
      return { order, providerTracked: false };
    }
  };

  if (isTest) {
    return runSync();
  }

  const syncPromise = runSync().finally(() => {
    inFlightOrderSyncs.delete(key);
  });
  inFlightOrderSyncs.set(key, syncPromise);
  return syncPromise;
}

async function runAutoDeliveryVerificationSweep(): Promise<void> {
  if (IS_SERVERLESS || SERVER_TEST_MODE || autoDeliverySweepInProgress || !isDataSikaConfigured()) {
    return;
  }
  const nowMs = Date.now();
  if (nowMs < providerStatusRateLimitUntilMs) return;

  autoDeliverySweepInProgress = true;
  try {
    const dueOrders = orders
      .filter(ord => {
        if (
          ord.paymentStatus !== 'verified' ||
          !ord.providerOrderReference ||
          ord.fulfillmentStatus === 'delivered' ||
          ord.lifecycleStatus === 'completed' ||
          ord.lifecycleStatus === 'refunded' ||
          ord.lifecycleStatus === 'failed'
        ) {
          return false;
        }
        const createdMs = new Date(ord.createdAt).getTime();
        const ageMs = Number.isFinite(createdMs) ? Math.max(0, nowMs - createdMs) : 0;
        if (ageMs > AUTO_POLL_MAX_ORDER_AGE_MS) return false;
        const requiredIntervalMs = getPollIntervalForOrderAgeMs(ageMs);
        const lastSync = lastProviderSyncAtMs.get(ord.id.toUpperCase()) || 0;
        return nowMs - lastSync >= requiredIntervalMs;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6);

    for (const ord of dueOrders) {
      if (Date.now() < providerStatusRateLimitUntilMs) break;
      await syncOrderWithProvider(ord, false, true);
      await new Promise(resolve => setTimeout(resolve, 150));
    }
  } catch (err) {
    console.warn('[BundleBay Auto-Verify] Delivery sweep error:', err);
  } finally {
    autoDeliverySweepInProgress = false;
  }
}

function startAutoDeliveryVerificationLoop(): void {
  if (IS_SERVERLESS || SERVER_TEST_MODE || autoDeliveryPollerTimer) return;
  autoDeliveryPollerTimer = setInterval(() => {
    void runAutoDeliveryVerificationSweep();
  }, AUTO_POLL_TICK_MS);
  if (typeof autoDeliveryPollerTimer.unref === 'function') {
    autoDeliveryPollerTimer.unref();
  }
  // Initial background check 6 seconds after startup
  setTimeout(() => {
    void runAutoDeliveryVerificationSweep();
  }, 6000).unref();
}

// ==========================================
// PUBLIC ORDER TRACKING & LOOKUP (GUEST & AUTHENTICATED)
// ==========================================

// Order lookup by ID or Phone (synchronizes with carrier gateway if active)
app.get('/api/orders/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const rawQuery = String(id || '').trim();
  const clean = rawQuery.replace(/[\s\-()]/g, '');
  let phoneClean = clean;
  if (phoneClean.startsWith('+233')) phoneClean = '0' + phoneClean.slice(4);
  else if (phoneClean.startsWith('233')) phoneClean = '0' + phoneClean.slice(3);

  const matchedList = orders
    .filter(o =>
      !o.hiddenFromCustomer && (
        o.id.toUpperCase() === rawQuery.toUpperCase() ||
        o.id.toUpperCase() === clean.toUpperCase() ||
        o.recipientPhone.replace(/[\s\-()]/g, '') === phoneClean ||
        o.recipientPhone === rawQuery ||
        o.recipientPhone === clean ||
        o.normalizedNumber === clean ||
        o.normalizedNumber === phoneClean ||
        o.paymentReference === rawQuery
      )
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  let order = matchedList[0];

  if (!order && /^BB-([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{3}|[0-9]{4}-[0-9]{4})$/i.test(rawQuery)) {
    const fsOrder = await fetchOrderFromFirestoreRest(rawQuery);
    if (fsOrder) order = upsertOrderInMemory(fsOrder);
  } else if (!order && /^0[235][0-9]{8}$/.test(phoneClean)) {
    const fsOrders = await fetchOrdersByPhoneFromFirestoreRest(phoneClean);
    if (fsOrders.length > 0) order = upsertOrderInMemory(fsOrders[0]);
  }

  if (!order) {
    return res.status(404).json({ error: 'Order not found. Please verify your BB-XXXX-XXXX-XXX order ID or 10-digit Ghana phone number.' });
  }

  // Synchronize provider status if order is active with a provider reference
  const isTest = isTestRequest(req);
  await syncOrderWithProvider(order, isTest);

  // Return public sanitized order details (safe for guest users)
  res.json({
    id: order.id,
    network: order.network,
    bundleId: order.bundleId,
    bundleName: order.bundleName,
    bundleSize: order.bundleSize,
    recipientPhone: order.recipientPhone,
    priceGhs: order.priceGhs,
    originalPriceGhs: order.originalPriceGhs,
    promoCode: order.promoCode,
    discountGhs: order.discountGhs,
    paymentReference: order.paymentReference,
    paymentChannel: order.paymentChannel,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    lifecycleStatus: order.lifecycleStatus,
    providerEta: order.providerEta,
    providerOrderReference: order.providerOrderReference,
    providerFulfillmentStatus: order.providerFulfillmentStatus,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    notes: order.notes,
    cancellationReason: order.cancellationReason
  });
});

// Comprehensive search endpoint: supports Order ID, recipient phone number, or payment ref
app.get('/api/orders/lookup/search', async (req: Request, res: Response) => {
  const query = String(req.query.query || req.query.q || '').trim();
  if (!query) {
    return res.status(400).json({ error: 'Search query (Order ID or Phone number) is required.' });
  }

  const upper = query.toUpperCase();
  const clean = query.replace(/[\s\-()]/g, '');
  let phoneClean = clean;
  if (phoneClean.startsWith('+233')) phoneClean = '0' + phoneClean.slice(4);
  else if (phoneClean.startsWith('233')) phoneClean = '0' + phoneClean.slice(3);

  // Search local in-memory orders matching ID, phone number, or payment ref
  let matched = orders.filter(o =>
    !o.hiddenFromCustomer && (
      o.id.toUpperCase() === upper ||
      o.id.toUpperCase() === clean.toUpperCase() ||
      o.recipientPhone.replace(/[\s\-()]/g, '') === phoneClean ||
      o.recipientPhone === query ||
      o.recipientPhone === clean ||
      o.normalizedNumber === clean ||
      o.normalizedNumber === phoneClean ||
      o.paymentReference === query
    )
  );

  // Merge cross-device Firestore records so orders from any device or past deployment always appear
  if (/^BB-([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{3}|[0-9]{4}-[0-9]{4})$/i.test(upper)) {
    const fsOrder = await fetchOrderFromFirestoreRest(upper);
    if (fsOrder) {
      const upserted = upsertOrderInMemory(fsOrder);
      if (!matched.some(o => o.id.toUpperCase() === upserted.id.toUpperCase())) matched.push(upserted);
    }
  } else if (/^0[235][0-9]{8}$/.test(phoneClean)) {
    const fsOrders = await fetchOrdersByPhoneFromFirestoreRest(phoneClean);
    for (const fsOrder of fsOrders) {
      const upserted = upsertOrderInMemory(fsOrder);
      if (!matched.some(o => o.id.toUpperCase() === upserted.id.toUpperCase())) {
        matched.push(upserted);
      }
    }
  }

  matched.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (matched.length === 0) {
    return res.status(404).json({
      error: `No orders found matching "${query}". Please verify the Order ID (BB-XXXX-XXXX-XXX) or recipient phone number.`
    });
  }

  // Synchronize active orders with carrier provider before returning
  const isTest = isTestRequest(req);
  const activeToSync = matched
    .filter(
      ord =>
        ord.paymentStatus === 'verified' &&
        Boolean(ord.providerOrderReference) &&
        ord.fulfillmentStatus !== 'delivered' &&
        !['completed', 'refunded', 'failed'].includes(ord.lifecycleStatus)
    )
    .slice(0, 6);
  await Promise.all(activeToSync.map(ord => syncOrderWithProvider(ord, isTest)));

  // Return public sanitized orders list
  const sanitized = matched.map(o => ({
    id: o.id,
    network: o.network,
    bundleId: o.bundleId,
    bundleName: o.bundleName,
    bundleSize: o.bundleSize,
    recipientPhone: o.recipientPhone,
    priceGhs: o.priceGhs,
    originalPriceGhs: o.originalPriceGhs,
    promoCode: o.promoCode,
    discountGhs: o.discountGhs,
    paymentReference: o.paymentReference,
    paymentChannel: o.paymentChannel,
    paymentStatus: o.paymentStatus,
    fulfillmentStatus: o.fulfillmentStatus,
    lifecycleStatus: o.lifecycleStatus,
    providerEta: o.providerEta,
    providerOrderReference: o.providerOrderReference,
    providerFulfillmentStatus: o.providerFulfillmentStatus,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    notes: o.notes,
    cancellationReason: o.cancellationReason
  }));

  res.json({
    success: true,
    count: sanitized.length,
    orders: sanitized
  });
});

// Explicit Order Tracking Sync endpoint (Section 6)
app.post('/api/orders/:id/track', async (req: Request, res: Response) => {
  const { id } = req.params;
  let order = orders.find(o => o.id.toUpperCase() === id.toUpperCase());
  if (!order && /^BB-([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{3}|[0-9]{4}-[0-9]{4})$/i.test(id)) {
    const fsOrder = await fetchOrderFromFirestoreRest(id);
    if (fsOrder) order = upsertOrderInMemory(fsOrder);
  }
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const isTest = isTestRequest(req);
  const { providerOrderReference } = req.body || {};
  // Only permit overriding providerOrderReference in test mode or by authenticated admins
  const canOverrideRef = isTest || Boolean(verifyAdminSessionToken(String(req.headers['x-admin-token'] || '')));
  const targetRef = (canOverrideRef && providerOrderReference) ? providerOrderReference : order.providerOrderReference;
  if (!targetRef) {
    return res.json({
      order: {
        id: order.id,
        network: order.network,
        bundleName: order.bundleName,
        recipientPhone: order.recipientPhone,
        fulfillmentStatus: order.fulfillmentStatus,
        lifecycleStatus: order.lifecycleStatus,
        providerEta: order.providerEta
      },
      providerTracked: false,
      message: 'No provider order reference assigned yet.'
    });
  }

  order.providerOrderReference = targetRef;
  const syncRes = await syncOrderWithProvider(order, isTest, true);

  res.json({
    order: canOverrideRef ? syncRes.order : sanitizeOrderForCustomer(syncRes.order),
    providerTracked: syncRes.providerTracked,
    providerStatus: syncRes.providerStatus,
    ...(canOverrideRef ? { raw: syncRes.raw } : {})
  });
});

// Carrier-backed delivery check (manual public completion removed; admins/test mode can still finalize manually)
app.post('/api/orders/:id/confirm-completed', async (req: Request, res: Response) => {
  const { id } = req.params;
  let order = orders.find(o => o.id.toUpperCase() === String(id || '').toUpperCase());
  if (!order && /^BB-/i.test(String(id || ''))) {
    const fsOrder = await fetchOrderFromFirestoreRest(id);
    if (fsOrder) order = upsertOrderInMemory(fsOrder);
  }

  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  if (order.paymentStatus !== 'verified') {
    return res.status(400).json({ error: 'Only paid and verified orders can be verified for delivery.' });
  }

  if (order.lifecycleStatus === 'refunded' || order.lifecycleStatus === 'failed') {
    return res.status(400).json({ error: 'Refunded or failed orders cannot be marked as completed.' });
  }

  if (order.lifecycleStatus === 'completed') {
    return res.json({ success: true, alreadyCompleted: true, order: sanitizeOrderForCustomer(order) });
  }

  const isTest = isTestRequest(req);
  const verifiedAdmin = !isTest ? await authenticateAdminRequest(req) : null;

  // First query live DataSika carrier status automatically
  if (order.providerOrderReference) {
    const syncRes = await syncOrderWithProvider(order, isTest, true);
    if (syncRes.order.lifecycleStatus === 'completed') {
      return res.json({ success: true, autoVerified: true, order: sanitizeOrderForCustomer(syncRes.order) });
    }
    if (!isTest && !verifiedAdmin) {
      return res.status(409).json({
        success: false,
        autoVerified: false,
        order: sanitizeOrderForCustomer(syncRes.order),
        error: 'Carrier delivery is still in progress. BundleBay verifies and completes orders automatically once delivered.'
      });
    }
  } else if (!isTest && !verifiedAdmin) {
    return res.status(403).json({
      success: false,
      error: 'Awaiting carrier dispatch verification. Delivery status updates automatically.'
    });
  }

  const nowIso = new Date().toISOString();
  order.fulfillmentStatus = 'delivered';
  order.lifecycleStatus = 'completed';
  order.providerEta = 'Delivered';
  order.notes = verifiedAdmin
    ? `Marked delivered by administrator (${verifiedAdmin.email}) on ${new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.`
    : `Confirmed delivered in test mode.`;
  order.updatedAt = nowIso;

  upsertOrderInMemory(order);
  if (!isTest) {
    saveOrders();
    await Promise.all([
      syncOrderToFirestoreRest(order),
      persistDocToFirestore('orders', order.id, sanitizeOrderForCustomer(order))
    ]);
  }

  res.json({ success: true, order: sanitizeOrderForCustomer(order) });
});

// Idempotent Purchase Retry (Section 5) - restricted to Administrators or test suite
// Reuses the exact same idempotencyKey without creating duplicates
app.post('/api/orders/:id/retry-fulfillment', async (req: Request, res: Response) => {
  const isTest = isTestRequest(req);
  if (!isTest) {
    const verified = await authenticateAdminRequest(req);
    if (!verified) {
      return res.status(403).json({ error: 'Administrator privileges required to retry carrier fulfillment.' });
    }
  }

  const { id } = req.params;
  const order = orders.find(o => o.id.toUpperCase() === id.toUpperCase());
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  if (order.paymentStatus !== 'verified') {
    return res.status(400).json({ error: 'Cannot retry fulfillment for unverified order.' });
  }

  if (order.lifecycleStatus === 'completed') {
    return res.json({ success: true, message: 'Order is already delivered.', order });
  }

  // Reuse the existing idempotencyKey
  if (!order.idempotencyKey) {
    order.idempotencyKey = crypto.randomUUID();
  }

  const product = products.find(p => p.id === order.bundleId);
  const capacityGb = product ? product.volumeGb : (parseInt(order.bundleSize) || 1);

  const purchaseRes = await executeDataSikaPurchase({
    phoneNumber: order.normalizedNumber || order.recipientPhone,
    network: order.network,
    capacityGb,
    productId: product?.datasikaProductId,
    reference: order.id,
    planCode: product?.providerPlanCode || product?.datamartPlanCode,
    idempotencyKey: order.idempotencyKey, // Reuses SAME key
    correlationId: order.correlationId || order.id
  }, isTest);

  if (purchaseRes.orderReference) {
    order.providerOrderReference = purchaseRes.orderReference;
  }
  if (purchaseRes.supplierReference) {
    order.providerTransactionRef = purchaseRes.supplierReference;
  }
  if (purchaseRes.correlationId) {
    order.correlationId = purchaseRes.correlationId;
  }
  if (typeof purchaseRes.amountCharged === 'number' && purchaseRes.amountCharged > 0) {
    order.supplierCostGhs = purchaseRes.amountCharged;
  }
  if (Array.isArray(purchaseRes.alternateReferences) && purchaseRes.alternateReferences.length > 0) {
    order.providerAltReferences = purchaseRes.alternateReferences;
  }
  order.heldForReview = Boolean(purchaseRes.heldForReview);
  order.supplierRefunded = Boolean(purchaseRes.supplierRefunded);
  order.providerFulfillmentStatus = purchaseRes.heldForReview ? 'HOLD' : purchaseRes.status;

  if (purchaseRes.success) {
    if (purchaseRes.status === 'DELIVERED') {
      order.fulfillmentStatus = 'delivered';
      order.lifecycleStatus = 'completed';
      order.heldForReview = false;
      order.providerEta = 'Delivered';
    } else {
      order.fulfillmentStatus = 'processing';
      order.lifecycleStatus = 'processing';
    }
  } else {
    order.notes = sanitizeGatewayText(purchaseRes.error) || 'Retry attempted; awaiting resolution.';
  }

  order.updatedAt = new Date().toISOString();
  if (!isTest) {
    saveOrders();
    await syncOrderToFirestoreRest(order);
  }
  res.json({ success: purchaseRes.success, order, providerResponse: purchaseRes });
});

// Customer order list (requires verified Firebase Bearer token for account-wide email/uid queries; guests can look up their stored orderIds)
app.get('/api/customer/orders', async (req: Request, res: Response) => {
  const { email, phone, userId, orderIds } = req.query;
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedUser = bearer ? await verifyFirebaseIdToken(bearer) : null;

  const qOrderIds = orderIds
    ? String(orderIds)
        .split(',')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean)
    : [];

  const isTest = isTestRequest(req);

  // Pull any missing orderIds from Firestore on cold serverless instances
  for (const oid of qOrderIds.slice(0, 15)) {
    if (!orders.some(o => o.id.toUpperCase() === oid) && /^BB-/.test(oid)) {
      const fsOrder = await fetchOrderFromFirestoreRest(oid);
      if (fsOrder) upsertOrderInMemory(fsOrder);
    }
  }

  if (verifiedUser) {
    const vEmail = verifiedUser.email.toLowerCase();
    const vUid = verifiedUser.uid;
    const filtered = orders.filter(o =>
      !o.hiddenFromCustomer && (
        (vUid && o.userId === vUid) ||
        (vEmail && o.userEmail && o.userEmail.toLowerCase() === vEmail) ||
        (qOrderIds.length > 0 && qOrderIds.includes(o.id.toUpperCase()))
      )
    );
    const activeFiltered = filtered
      .filter(
        ord =>
          ord.paymentStatus === 'verified' &&
          Boolean(ord.providerOrderReference) &&
          ord.fulfillmentStatus !== 'delivered' &&
          !['completed', 'refunded', 'failed'].includes(ord.lifecycleStatus)
      )
      .slice(0, 8);
    await Promise.all(activeFiltered.map(ord => syncOrderWithProvider(ord, isTest)));
    return res.json(filtered.map(sanitizeOrderForCustomer));
  }

  // Without verified token: allow explicit orderIds lookup or test mode only (blocks bulk user email enumeration)
  if (SERVER_TEST_MODE) {
    const qEmail = email ? String(email).trim().toLowerCase() : '';
    const qPhone = phone ? String(phone).replace(/[\s\-()]/g, '') : '';
    const qUserId = userId ? String(userId).trim() : '';
    if (!qEmail && !qPhone && !qUserId && qOrderIds.length === 0) return res.json([]);
    const filtered = orders.filter(o => {
      if (o.hiddenFromCustomer) return false;
      if (qUserId && o.userId === qUserId) return true;
      if (qEmail && o.userEmail && o.userEmail.toLowerCase() === qEmail) return true;
      if (qPhone && o.recipientPhone.replace(/[\s\-()]/g, '') === qPhone) return true;
      if (qPhone && o.normalizedNumber === qPhone) return true;
      if (qOrderIds.length > 0 && qOrderIds.includes(o.id.toUpperCase())) return true;
      return false;
    });
    return res.json(filtered.map(sanitizeOrderForCustomer));
  }

  if (qOrderIds.length === 0) {
    return res.json([]);
  }

  const matchedGuests = orders.filter(o => !o.hiddenFromCustomer && qOrderIds.includes(o.id.toUpperCase()));
  const activeGuests = matchedGuests
    .filter(
      ord =>
        ord.paymentStatus === 'verified' &&
        Boolean(ord.providerOrderReference) &&
        ord.fulfillmentStatus !== 'delivered' &&
        !['completed', 'refunded', 'failed'].includes(ord.lifecycleStatus)
    )
    .slice(0, 8);
  await Promise.all(activeGuests.map(ord => syncOrderWithProvider(ord, isTest)));

  const guestFiltered = matchedGuests.map(o => ({
    id: o.id,
    network: o.network,
    bundleId: o.bundleId,
    bundleName: o.bundleName,
    bundleSize: o.bundleSize,
    recipientPhone: o.recipientPhone,
    priceGhs: o.priceGhs,
    paymentStatus: o.paymentStatus,
    fulfillmentStatus: o.fulfillmentStatus,
    lifecycleStatus: o.lifecycleStatus,
    providerEta: o.providerEta,
    providerOrderReference: o.providerOrderReference,
    providerFulfillmentStatus: o.providerFulfillmentStatus,
    paymentReference: o.paymentReference,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    notes: o.notes,
    cancellationReason: o.cancellationReason
  }));
  return res.json(guestFiltered);
});

async function clearCustomerFailedOrdersOnServer(params: {
  verifiedUid?: string | null;
  verifiedEmail?: string | null;
  requestedOrderIds?: string[];
  specificOrderId?: string;
  skipPersist?: boolean;
}): Promise<string[]> {
  const reqIdSet = new Set(
    (params.requestedOrderIds || []).map(s => String(s || '').trim().toUpperCase()).filter(Boolean)
  );
  const specificId = params.specificOrderId ? params.specificOrderId.trim().toUpperCase() : '';
  const targetEmail = (params.verifiedEmail || '').trim().toLowerCase();
  const targetUid = (params.verifiedUid || '').trim();

  const clearedIds: string[] = [];
  const toDeleteFirestore: Array<{ id: string; norm: string }> = [];

  for (const ord of orders) {
    if (ord.lifecycleStatus !== 'failed' || ord.paymentStatus === 'verified') continue;
    const ordIdUpper = ord.id.toUpperCase();
    if (specificId && ordIdUpper !== specificId) continue;

    const ownsOrder =
      (targetUid && ord.userId === targetUid) ||
      (targetEmail && ord.userEmail?.toLowerCase() === targetEmail) ||
      reqIdSet.has(ordIdUpper);

    if (!ownsOrder) continue;

    clearedIds.push(ord.id);
    const norm = normalizeGhanaPhoneNumber(ord.normalizedNumber || ord.recipientPhone || '');
    toDeleteFirestore.push({ id: ord.id, norm });
  }

  if (clearedIds.length > 0) {
    const clearSet = new Set(clearedIds.map(id => id.toUpperCase()));
    orders = orders.filter(o => !clearSet.has(o.id.toUpperCase()));
    if (!params.skipPersist) {
      saveOrders();
      await Promise.all(
        toDeleteFirestore.flatMap(({ id, norm }) => [
          deleteDocFromFirestore('orders', id),
          deleteDocFromFirestore('order_tracking', id),
          ...(norm && firestoreDb ? [fsDeleteDoc(firestoreDb, `tracking_by_phone/${norm}/orders`, id)] : [])
        ])
      ).catch(() => {});
    }
  }

  return clearedIds;
}

// Customer endpoint to clear failed unpaid orders from order history
app.post('/api/customer/orders/clear-failed', async (req: Request, res: Response) => {
  const { orderIds } = req.body || {};
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedUser = bearer ? await verifyFirebaseIdToken(bearer) : null;

  const requestedOrderIds = Array.isArray(orderIds)
    ? orderIds.map(s => String(s || '').trim().toUpperCase()).filter(Boolean).slice(0, 100)
    : [];

  if (!verifiedUser && requestedOrderIds.length === 0) {
    return res.json({ success: true, clearedIds: [], clearedCount: 0 });
  }

  const clearedIds = await clearCustomerFailedOrdersOnServer({
    verifiedUid: verifiedUser?.uid,
    verifiedEmail: verifiedUser?.email,
    requestedOrderIds,
    skipPersist: isTestRequest(req)
  });

  res.json({
    success: true,
    clearedIds,
    clearedCount: clearedIds.length
  });
});

// Customer transaction history (requires verified Firebase Bearer token for email lookup; guests can pass explicit orderIds)
app.get('/api/customer/transactions', async (req: Request, res: Response) => {
  const { email, phone, orderIds } = req.query;
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedUser = bearer ? await verifyFirebaseIdToken(bearer) : null;

  const qOrderIds = orderIds
    ? String(orderIds)
        .split(',')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean)
    : [];

  if (verifiedUser) {
    const vEmail = verifiedUser.email.toLowerCase();
    const ownedOrderIds = new Set(
      orders
        .filter(o => o.userId === verifiedUser.uid || (o.userEmail && o.userEmail.toLowerCase() === vEmail))
        .map(o => o.id.toUpperCase())
    );
    const filtered = transactions.filter(t =>
      (vEmail && t.customerEmail && t.customerEmail.toLowerCase() === vEmail) ||
      ownedOrderIds.has(t.orderId.toUpperCase()) ||
      (qOrderIds.length > 0 && qOrderIds.includes(t.orderId.toUpperCase()))
    );
    return res.json(filtered);
  }

  if (SERVER_TEST_MODE) {
    const qEmail = email ? String(email).trim().toLowerCase() : '';
    const qPhone = phone ? String(phone).replace(/[\s\-()]/g, '') : '';
    if (!qEmail && !qPhone && qOrderIds.length === 0) return res.json([]);
    const filtered = transactions.filter(t => {
      if (qEmail && t.customerEmail && t.customerEmail.toLowerCase() === qEmail) return true;
      if (qPhone && t.customerPhone && t.customerPhone.replace(/[\s\-()]/g, '') === qPhone) return true;
      if (qOrderIds.length > 0 && qOrderIds.includes(t.orderId.toUpperCase())) return true;
      return false;
    });
    return res.json(filtered);
  }

  if (qOrderIds.length === 0) {
    return res.json([]);
  }

  const guestFiltered = transactions.filter(t => qOrderIds.includes(t.orderId.toUpperCase()));
  return res.json(guestFiltered);
});

// ==========================================
// AI CUSTOMER SUPPORT (GEMINI API WITH FUNCTION CALLING TOOLS & LIVE REASONING)
// ==========================================

interface ChatHistoryItem {
  role: 'user' | 'assistant' | 'model';
  content?: string;
  text?: string;
}

let sharedGeminiClient: GoogleGenAI | null = null;
let sharedGeminiApiKey = '';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!sharedGeminiClient || sharedGeminiApiKey !== apiKey) {
    sharedGeminiApiKey = apiKey;
    sharedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  }
  return sharedGeminiClient;
}

function classifyGeminiError(err: unknown): 'quota_exceeded' | 'key_invalid' | 'transient' {
  const msg = String((err as any)?.message || err || '');
  const status = Number((err as any)?.status || (err as any)?.code || 0);
  if (
    status === 429 ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('"code":429') ||
    /quota|rate[- ]limit/i.test(msg)
  ) {
    return 'quota_exceeded';
  }
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED')
  ) {
    return 'key_invalid';
  }
  return 'transient';
}

function shouldUseGoogleSearch(query: string, hasMatchedOrder: boolean): boolean {
  if (hasMatchedOrder) return false;
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|akwaaba|yo|sup|thanks?|thank you|ok|okay|medaase)\b/i.test(query)) {
    return false;
  }
  const hasStorefrontActionKeyword = /\b(buy|purchase|checkout|order|track|momo|wallet|top\s*up|topup|promo|budget|split|notify|admin|escalate|alert|bulk|price|bundle)\b/i.test(query);
  if (hasStorefrontActionKeyword) return false;
  return /\b(nca|esim|roaming|sim registration|ghana card|apn|coverage|outage|latest news|weather today|exchange rate|usd to ghs|cedi rate|live score)\b/i.test(query);
}

function isNetworkActive(network: MobileNetwork): boolean {
  if (network === 'MTN') return Boolean(systemConfig.mtnEnabled);
  if (network === 'Telecel') return Boolean(systemConfig.telecelEnabled);
  if (network === 'AT') return Boolean(systemConfig.atEnabled);
  return false;
}

const bundleBayToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'get_catalogue_and_rates',
    description: 'Fetch live data bundle prices, GB sizes, price per GB (GH₵/GB), stock/network availability, and carrier delivery speed notices. Can filter by network (MTN, Telecel, AT) or maxPriceGhs.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        network: {
          type: Type.STRING,
          description: 'Optional carrier filter: MTN, Telecel, or AT'
        },
        maxPriceGhs: {
          type: Type.NUMBER,
          description: 'Optional maximum price in Ghana Cedis (GH₵)'
        }
      }
    }
  },
  {
    name: 'plan_best_bundle_for_budget',
    description: 'Calculate the highest-volume and best-value (lowest GH₵/GB) available single data bundle that fits a customer budget in GH₵, plus the next closest upgrade if slightly above budget.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        budgetGhs: {
          type: Type.NUMBER,
          description: 'Customer budget in Ghana Cedis (GH₵)'
        },
        network: {
          type: Type.STRING,
          description: 'Optional preferred carrier: MTN, Telecel, or AT'
        }
      },
      required: ['budgetGhs']
    }
  },
  {
    name: 'estimate_bulk_order',
    description: 'Parse and calculate exact line-by-line pricing, prefix validation, network status, promo discount, and total GH₵ cost for a multi-recipient bulk data order.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        bulkText: {
          type: Type.STRING,
          description: 'Raw bulk order list such as "0591234567 MTN 5, 0501234567 TEL 10"'
        },
        promoCode: {
          type: Type.STRING,
          description: 'Optional promo code to test against the subtotal'
        }
      },
      required: ['bulkText']
    }
  },
  {
    name: 'check_order_status',
    description: 'Look up a live order by Order ID (e.g. BB-XXXX-XXXX-XXX) or Ghanaian phone number to check payment, fulfillment, lifecycle status, and ETA.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: {
          type: Type.STRING,
          description: 'Order ID (BB-XXXX-XXXX-XXX or BB-XXXX-XXXX)'
        },
        phoneNumber: {
          type: Type.STRING,
          description: '10-digit Ghanaian recipient phone number'
        }
      }
    }
  },
  {
    name: 'check_phone_prefix_and_network',
    description: 'Validate a Ghanaian phone number, detect its carrier (MTN, Telecel, or AT), check if that carrier is active, look up its registered MoMo SIM name, and optionally run live MTN eligibility verification.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phoneNumber: {
          type: Type.STRING,
          description: 'Ghanaian phone number to validate'
        },
        runLiveEligibilityCheck: {
          type: Type.BOOLEAN,
          description: 'Set true when the user explicitly asks to verify an MTN number eligibility live'
        }
      },
      required: ['phoneNumber']
    }
  },
  {
    name: 'get_storefront_promos',
    description: 'Check whether storefront promo codes are currently active/visible and optionally test/calculate the exact discount of a specific promo code against an order total.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        promoCode: {
          type: Type.STRING,
          description: 'Optional promo code to evaluate'
        },
        orderTotalGhs: {
          type: Type.NUMBER,
          description: 'Optional order subtotal in GH₵ to compute exact discount'
        }
      }
    }
  },
  {
    name: 'prepare_bundle_purchase',
    description: 'Automate checkout preparation when a customer expresses intent to buy a bundle (e.g., "buy MTN 10GB for 059...", "open checkout for Telecel 5GB"). Validates stock, phone prefix, MoMo registered name, active order duplicate guard, and promo code, and queues a 1-click checkout button in the UI.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        network: {
          type: Type.STRING,
          description: 'Carrier network: MTN, Telecel, or AT'
        },
        volumeGb: {
          type: Type.NUMBER,
          description: 'Data size in GB (e.g. 5, 10, 20)'
        },
        bundleId: {
          type: Type.STRING,
          description: 'Optional exact bundle ID if already known'
        },
        phoneNumber: {
          type: Type.STRING,
          description: 'Optional 10-digit Ghanaian recipient phone number'
        },
        promoCode: {
          type: Type.STRING,
          description: 'Optional promo code to pre-apply at checkout'
        }
      }
    }
  },
  {
    name: 'recommend_smart_split_for_multiple_numbers',
    description: 'Automate multi-recipient budget planning when a user wants to split a total GH₵ budget across 2 or more phone numbers. Picks the best single bundle per unique number within budget and queues a 1-click Bulk Checkout button.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        totalBudgetGhs: {
          type: Type.NUMBER,
          description: 'Total GH₵ budget to split across the recipients'
        },
        recipients: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of recipient phone numbers or "phone network" strings'
        }
      },
      required: ['totalBudgetGhs', 'recipients']
    }
  },
  {
    name: 'create_price_alert_automation',
    description: 'Queue an interactive 1-click Price Alert activation button when a user asks to watch or get notified when a bundle drops to a target GH₵ price.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        network: {
          type: Type.STRING,
          description: 'Carrier network: MTN, Telecel, or AT'
        },
        volumeGb: {
          type: Type.NUMBER,
          description: 'Bundle size in GB'
        },
        targetPriceGhs: {
          type: Type.NUMBER,
          description: 'Target alert price in Ghana Cedis (GH₵)'
        }
      },
      required: ['network', 'volumeGb', 'targetPriceGhs']
    }
  },
  {
    name: 'open_storefront_feature',
    description: 'Open or navigate directly to a specific storefront page/tool when asked (e.g. budget-planner, price-alerts, support-tickets, tracking, transactions, profile, faq, about, marketplace).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        view: {
          type: Type.STRING,
          description: 'Target view: marketplace, budget-planner, tracking, price-alerts, support-tickets, transactions, profile, faq, or about'
        },
        label: {
          type: Type.STRING,
          description: 'Short button label'
        }
      },
      required: ['view']
    }
  },
  {
    name: 'check_wallet_and_topup_estimate',
    description: 'Check wallet purchase readiness and compute exact Paystack 4% top-up fee breakdown for any GH₵ top-up amount.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        desiredCreditGhs: {
          type: Type.NUMBER,
          description: 'Amount in GH₵ the customer wants credited to their wallet'
        },
        totalBudgetGhs: {
          type: Type.NUMBER,
          description: 'Optional total GH₵ amount the customer wants to spend at Paystack checkout'
        }
      }
    }
  },
  {
    name: 'send_admin_notification_request',
    description: 'Automatically send a structured notification/request directly into the Admin Control Centre inbox so human administrators see it immediately.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: 'One of: order_issue, custom_bulk_quote, wallet_billing, network_outage, feature_request, general_escalation'
        },
        priority: {
          type: Type.STRING,
          description: 'One of: low, normal, high, urgent'
        },
        title: {
          type: Type.STRING,
          description: 'Short descriptive subject for admins (max 100 chars)'
        },
        summary: {
          type: Type.STRING,
          description: 'Concise actionable summary of what the customer needs from admins'
        },
        customerPhone: {
          type: Type.STRING,
          description: 'Optional customer phone number mentioned in the chat'
        },
        customerEmail: {
          type: Type.STRING,
          description: 'Optional customer email mentioned in the chat'
        },
        relatedOrderId: {
          type: Type.STRING,
          description: 'Optional Order ID if related to an order'
        }
      },
      required: ['title', 'summary']
    }
  },
  {
    name: 'get_my_wallet_balance',
    description: 'Retrieve the signed-in customer live wallet balance in GH₵ and recent wallet ledger transactions (top-ups, purchases, refunds, admin adjustments).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: {
          type: Type.NUMBER,
          description: 'Max recent wallet transactions to return (default 10)'
        }
      }
    }
  },
  {
    name: 'list_my_orders',
    description: 'List recent orders belonging to the signed-in customer (or supplied order IDs), with statuses, prices, and recipient numbers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: {
          type: Type.NUMBER,
          description: 'Max orders to return (default 10)'
        }
      }
    }
  },
  {
    name: 'create_support_ticket',
    description: 'Automatically create and persist a formal Customer Support Ticket on behalf of a signed-in customer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        subject: { type: Type.STRING, description: 'Ticket subject' },
        category: { type: Type.STRING, description: 'Category (e.g. Order Delay, Payment & Top-Up, Wrong Number, General)' },
        message: { type: Type.STRING, description: 'Detailed description of the issue' },
        orderReference: { type: Type.STRING, description: 'Optional related Order ID' }
      },
      required: ['subject', 'message']
    }
  },
  {
    name: 'list_my_support_tickets',
    description: 'View existing support tickets and latest replies for the signed-in customer.',
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  },
  {
    name: 'clear_failed_orders',
    description: 'Clear and remove the customer failed/unpaid orders from their storefront order history (all failed orders or a specific failed Order ID).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: {
          type: Type.STRING,
          description: 'Optional specific failed Order ID (BB-...) to remove; omit to clear all failed orders'
        }
      }
    }
  }
];

function buildMultiTurnContents(
  history: ChatHistoryItem[],
  currentQuery: string
): Array<{ role: 'user' | 'model'; parts: any[] }> {
  const turns: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
  for (const item of history.slice(-16)) {
    const rawText = String(item.content ?? item.text ?? '').trim();
    if (!rawText) continue;
    const role: 'user' | 'model' = item.role === 'assistant' || item.role === 'model' ? 'model' : 'user';
    if (turns.length === 0 && role === 'model') continue;
    if (turns.length > 0 && turns[turns.length - 1].role === role) {
      turns[turns.length - 1].parts[0].text += `\n${rawText}`;
    } else {
      turns.push({ role, parts: [{ text: rawText }] });
    }
  }

  if (turns.length > 0 && turns[turns.length - 1].role === 'user') {
    const lastText = turns[turns.length - 1].parts[0].text;
    if (lastText !== currentQuery) {
      turns[turns.length - 1].parts[0].text = `${lastText}\n${currentQuery}`;
    }
  } else {
    turns.push({ role: 'user', parts: [{ text: currentQuery }] });
  }
  return turns;
}

async function resolveCustomerAiConvKey(
  req: Request,
  explicitSessionId?: string,
  agentSlug?: string
): Promise<{ convId: string; verifiedUser: VerifiedFirebaseUser | null }> {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedUser = bearer ? await verifyFirebaseIdToken(bearer) : null;
  const cleanAgent = agentSlug ? String(agentSlug).trim().toLowerCase().replace(/[^a-z0-9-]/g, '') : '';
  const suffix = cleanAgent ? `_agent_${cleanAgent}` : '';
  if (verifiedUser?.uid) {
    return { convId: `usr_${verifiedUser.uid}${suffix}`, verifiedUser };
  }
  const cleanSess = String(explicitSessionId || req.query.sessionId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (cleanSess) {
    return { convId: `sess_${cleanSess}${suffix}`, verifiedUser: null };
  }
  return { convId: `anon_default${suffix}`, verifiedUser: null };
}

app.get('/api/support/ai-chat/history', async (req: Request, res: Response) => {
  await ensureHydrated();
  const agentSlug = req.query.agentSlug ? String(req.query.agentSlug) : undefined;
  const { convId } = await resolveCustomerAiConvKey(req, undefined, agentSlug);
  const conv = aiConversationsMap[convId];
  res.json({
    conversationId: convId,
    messages: conv?.messages || []
  });
});

app.delete('/api/support/ai-chat/history', async (req: Request, res: Response) => {
  await ensureHydrated();
  const agentSlug = req.query.agentSlug ? String(req.query.agentSlug) : undefined;
  const { convId } = await resolveCustomerAiConvKey(req, undefined, agentSlug);
  if (aiConversationsMap[convId]) {
    delete aiConversationsMap[convId];
    saveAiConversations();
    await deleteDocFromFirestore('ai_conversations', convId);
  }
  res.json({ success: true });
});

app.post('/api/support/ai-chat', async (req: Request, res: Response) => {
  const { message, conversationHistory, context, sessionId, agentSlug } = req.body || {};

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'User message is required.' });
  }

  const userQuery = message.trim();
  const { convId, verifiedUser } = await resolveCustomerAiConvKey(req, sessionId, agentSlug);
  const activeAgentSite = agentSlug ? findAgentSiteBySlug(String(agentSlug)) : undefined;

  // 1. Order and Phone Number Matching
  let matchedOrder: OrderRecord | undefined;
  const userOrdersList: OrderRecord[] = Array.isArray(context?.orders) ? context.orders : [];
  const searchableOrders: OrderRecord[] = [...orders, ...userOrdersList];

  const orderIdMatch = userQuery.match(/BB-(?:[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{3}|\d{4}-\d{4})/i);
  if (orderIdMatch) {
    matchedOrder = searchableOrders.find(o => o.id?.toUpperCase() === orderIdMatch[0].toUpperCase());
    if (!matchedOrder) {
      const fsOrd = await fetchOrderFromFirestoreRest(orderIdMatch[0]);
      if (fsOrd) matchedOrder = fsOrd;
    }
  }

  if (!matchedOrder) {
    const phoneMatch = userQuery.match(/(?:\+233|233|0)[235]\d{8}/);
    if (phoneMatch) {
      let cleanPhone = phoneMatch[0].replace(/[\s\-()]/g, '');
      if (cleanPhone.startsWith('+233')) cleanPhone = '0' + cleanPhone.slice(4);
      else if (cleanPhone.startsWith('233')) cleanPhone = '0' + cleanPhone.slice(3);

      matchedOrder = searchableOrders.find(o =>
        o.recipientPhone?.replace(/[\s\-()]/g, '') === cleanPhone ||
        o.recipientPhone === cleanPhone ||
        o.normalizedNumber === cleanPhone
      );
      if (!matchedOrder) {
        const fsOrds = await fetchOrdersByPhoneFromFirestoreRest(cleanPhone);
        if (fsOrds.length > 0) matchedOrder = fsOrds[0];
      }
    }
  }

  if (!checkIpRateLimit(req, 'ai_chat', 25, 60 * 1000)) {
    return res.status(429).json({ error: 'Too many chat requests. Please wait a moment and try again.' });
  }

  const buildOrderSummary = (ord?: OrderRecord) =>
    ord
      ? {
          id: ord.id,
          status: ord.lifecycleStatus,
          network: ord.network,
          bundleName: ord.bundleName,
          recipientPhone: ord.recipientPhone,
          eta: sanitizeGatewayText(ord.providerEta)
        }
      : null;

  let matchedOrderSummary = buildOrderSummary(matchedOrder);

  const isPureClearFailedOrders =
    userQuery.length <= 90 &&
    /\b(clear|delete|remove|clean\s*up|wipe|hide)\b[^.!?\n]*\bfailed\b|\bfailed\s*(orders?|transactions?)?\b[^.!?\n]*\b(clear|delete|remove|clean\s*up|wipe|hide)\b/i.test(userQuery) &&
    !/\b(price|gb|bundle|momo|alert|ticket|notify)\b/i.test(userQuery);

  if (isPureClearFailedOrders) {
    const targetOrderId = orderIdMatch ? orderIdMatch[0].toUpperCase() : '';
    const ctxCustomer = (context && typeof context === 'object' ? (context as any).customer : null) as {
      uid?: string;
      email?: string;
    } | null;
    const clientFailedIds = userOrdersList
      .filter(o => o.lifecycleStatus === 'failed' && o.paymentStatus !== 'verified')
      .filter(o => !targetOrderId || o.id?.toUpperCase() === targetOrderId)
      .map(o => o.id);
    const serverCleared = await clearCustomerFailedOrdersOnServer({
      verifiedUid: verifiedUser?.uid || ctxCustomer?.uid,
      verifiedEmail: verifiedUser?.email || ctxCustomer?.email,
      requestedOrderIds: userOrdersList.map(o => o.id),
      specificOrderId: targetOrderId || undefined,
      skipPersist: isTestRequest(req)
    });
    const mergedClearedIds = Array.from(
      new Set([...serverCleared, ...clientFailedIds].map(id => String(id || '').trim().toUpperCase()).filter(Boolean))
    );
    const reply =
      mergedClearedIds.length > 0
        ? `Done! I've cleared ${mergedClearedIds.length} failed ${mergedClearedIds.length === 1 ? 'order' : 'orders'} (${mergedClearedIds.join(', ')}) from your order history.`
        : targetOrderId
        ? `No failed unpaid order matching ${targetOrderId} was found in your order history.`
        : 'You do not have any failed orders to clear right now.';
    const actions: AssistantAction[] =
      mergedClearedIds.length > 0
        ? [
            {
              type: 'clear_failed_orders',
              label: `Cleared ${mergedClearedIds.length} Failed Order${mergedClearedIds.length === 1 ? '' : 's'}`,
              clearedIds: mergedClearedIds
            }
          ]
        : [];
    return res.json({
      reply,
      actions,
      ...(mergedClearedIds.length > 0 ? { clearedOrderIds: mergedClearedIds } : {}),
      isAiGrounded: true,
      aiStatus: 'ok',
      matchedOrder: matchedOrderSummary,
      conversationId: convId
    });
  }

  const client = getGeminiClient();
  if (!client) {
    return res.status(503).json({
      error: activeAgentSite
        ? 'AI support assistant is temporarily inactive on this storefront.'
        : 'BundleBay AI Assistant is not active because AI credentials are not configured in Settings > Secrets.',
      aiStatus: 'unconfigured',
      isAiGrounded: false,
      matchedOrder: matchedOrderSummary
    });
  }

  const speedsSummary = systemConfig.speedNotices
    .map(s => `${s.network}: ${s.speedEta} — ${s.headline}`)
    .join('\n');

  const recentCustomerOrders = userOrdersList
    .slice(0, 5)
    .map(o => `${o.id}: ${o.network} ${o.bundleName} for ${o.recipientPhone} — payment=${o.paymentStatus}, fulfillment=${o.fulfillmentStatus}, lifecycle=${o.lifecycleStatus}${o.providerEta ? `, eta=${sanitizeGatewayText(o.providerEta)}` : ''}`)
    .join('\n');

  const customerCtx = (context && typeof context === 'object' ? (context as any).customer : null) as {
    uid?: string;
    name?: string;
    email?: string;
    phone?: string;
    walletBalanceGhs?: number;
  } | null;

  const matchedCustomerRecord = customerCtx?.email
    ? customers.find(c => c.email.toLowerCase() === String(customerCtx.email).toLowerCase())
    : undefined;
  const liveWalletBalanceGhs = Number(
    (
      matchedCustomerRecord?.walletBalanceGhs ??
      customerCtx?.walletBalanceGhs ??
      0
    ).toFixed(2)
  );

  const queuedActions: AssistantAction[] = [];
  const clearedOrderIdsFromChat: string[] = [];
  const pushAction = (action: AssistantAction) => {
    const key = JSON.stringify(action);
    if (!queuedActions.some(a => JSON.stringify(a) === key) && queuedActions.length < 8) {
      queuedActions.push(action);
    }
  };

  const getProductPriceForChat = (basePriceGhs: number) =>
    activeAgentSite
      ? computeAgentProductPrice(basePriceGhs, activeAgentSite).finalPriceGhs
      : Number(basePriceGhs.toFixed(2));

  const executeToolCall = async (name: string, args: Record<string, any>): Promise<Record<string, any>> => {
    if (name === 'get_catalogue_and_rates') {
      const reqNet = String(args?.network || '').trim().toUpperCase();
      const maxPrice = typeof args?.maxPriceGhs === 'number' && args.maxPriceGhs > 0 ? args.maxPriceGhs : undefined;
      const netFilter: MobileNetwork | undefined =
        reqNet === 'MTN' ? 'MTN' : reqNet === 'TELECEL' || reqNet === 'TEL' ? 'Telecel' : reqNet === 'AT' ? 'AT' : undefined;

      const filtered = products
        .filter(p => !netFilter || p.network === netFilter)
        .map(p => {
          const effPrice = getProductPriceForChat(p.priceGhs);
          const networkActive = isNetworkActive(p.network);
          return {
            id: p.id,
            network: p.network,
            name: p.name,
            volumeGb: p.volumeGb,
            priceGhs: effPrice,
            pricePerGbGhs: Number((effPrice / Math.max(1, p.volumeGb)).toFixed(2)),
            validity: p.validity,
            availableNow: Boolean(p.inStock && networkActive),
            networkActive
          };
        })
        .filter(p => !maxPrice || p.priceGhs <= maxPrice)
        .sort((a, b) => a.priceGhs - b.priceGhs);

      return {
        networkStatus: {
          MTN: systemConfig.mtnEnabled ? 'Active' : 'Paused',
          Telecel: systemConfig.telecelEnabled ? 'Active' : 'Paused',
          AT: systemConfig.atEnabled ? 'Active' : 'Paused'
        },
        speedNotices: systemConfig.speedNotices,
        bundles: filtered
      };
    }

    if (name === 'plan_best_bundle_for_budget') {
      const budget = Number(args?.budgetGhs || 0);
      if (!Number.isFinite(budget) || budget <= 0) {
        return { error: 'Please specify a positive GH₵ budget amount.' };
      }
      const reqNet = String(args?.network || '').trim().toUpperCase();
      const netFilter: MobileNetwork | undefined =
        reqNet === 'MTN' ? 'MTN' : reqNet === 'TELECEL' || reqNet === 'TEL' ? 'Telecel' : reqNet === 'AT' ? 'AT' : undefined;

      const available = products
        .filter(p => p.inStock && isNetworkActive(p.network) && (!netFilter || p.network === netFilter))
        .map(p => ({ ...p, effectivePriceGhs: getProductPriceForChat(p.priceGhs) }));

      const affordable = available
        .filter(p => p.effectivePriceGhs <= budget)
        .sort((a, b) => b.volumeGb - a.volumeGb || a.effectivePriceGhs - b.effectivePriceGhs);

      const bestValueWithinBudget = [...affordable].sort(
        (a, b) => a.effectivePriceGhs / Math.max(1, a.volumeGb) - b.effectivePriceGhs / Math.max(1, b.volumeGb)
      )[0];

      const nextUpgrade = available
        .filter(p => p.effectivePriceGhs > budget)
        .sort((a, b) => a.effectivePriceGhs - b.effectivePriceGhs)[0];

      const topPick = affordable[0] || bestValueWithinBudget;
      if (topPick) {
        pushAction({
          type: 'open_checkout',
          label: `Buy ${topPick.name} (GH₵ ${topPick.effectivePriceGhs.toFixed(2)}) →`,
          bundleId: topPick.id
        });
      }
      if (!activeAgentSite) {
        pushAction({
          type: 'navigate_view',
          label: 'Open Smart Budget Planner',
          view: 'budget-planner'
        });
      }

      const mapBundle = (b?: (DataBundle & { effectivePriceGhs: number })) =>
        b
          ? {
              id: b.id,
              network: b.network,
              name: b.name,
              volumeGb: b.volumeGb,
              priceGhs: b.effectivePriceGhs,
              pricePerGbGhs: Number((b.effectivePriceGhs / Math.max(1, b.volumeGb)).toFixed(2)),
              changeLeftGhs: Number(Math.max(0, budget - b.effectivePriceGhs).toFixed(2)),
              validity: b.validity
            }
          : null;

      return {
        budgetGhs: budget,
        note: 'Only single non-overlapping bundles are recommended per recipient number so orders never collide.',
        highestVolumeInBudget: mapBundle(affordable[0]),
        bestValuePerGbInBudget: mapBundle(bestValueWithinBudget),
        top3Matches: affordable.slice(0, 3).map(mapBundle),
        nextClosestUpgrade: nextUpgrade
          ? {
              ...mapBundle(nextUpgrade),
              extraNeededGhs: Number((nextUpgrade.effectivePriceGhs - budget).toFixed(2))
            }
          : null
      };
    }

    if (name === 'estimate_bulk_order') {
      const bulkText = String(args?.bulkText || '').trim();
      const promoCode = String(args?.promoCode || '').trim();
      if (!bulkText) {
        return { error: 'No bulk lines supplied.' };
      }

      const parsedRows = parseBulkOrderInput(bulkText, products);
      const enrichedRows = parsedRows.map((r: ParsedBulkRow) => {
        const netPaused = r.network !== null && !isNetworkActive(r.network);
        return {
          lineNumber: r.rowIndex + 1,
          phone: r.normalizedPhone || r.phone,
          network: r.network || 'Unknown',
          sizeGb: r.volumeGb,
          bundleName: r.bundle?.name || null,
          priceGhs: Number((r.priceGhs || 0).toFixed(2)),
          valid: r.valid && !netPaused,
          error: netPaused ? `${r.network} orders are temporarily paused right now.` : r.error || r.prefixMismatchWarning || null
        };
      });

      const validRows = enrichedRows.filter(r => r.valid);
      const subtotalGhs = Number(validRows.reduce((sum: number, r) => sum + r.priceGhs, 0).toFixed(2));
      let promoEvaluation: any = null;
      if (promoCode && subtotalGhs > 0) {
        promoEvaluation = evaluatePromoCode(promoCode, subtotalGhs);
      }
      const finalTotalGhs = promoEvaluation?.valid ? promoEvaluation.finalPriceGhs : subtotalGhs;

      if (validRows.length > 0) {
        const cleanBulkLines = validRows
          .map(r => `${r.phone} ${r.network} ${r.sizeGb}`)
          .join('\n');
        pushAction({
          type: 'open_bulk_checkout',
          label: `Load ${validRows.length} Order${validRows.length === 1 ? '' : 's'} into Bulk Checkout (GH₵ ${finalTotalGhs.toFixed(2)}) →`,
          bulkText: cleanBulkLines,
          ...(promoEvaluation?.valid && promoCode ? { promoCode: promoCode.toUpperCase() } : {})
        });
      }

      return {
        totalLines: enrichedRows.length,
        validCount: validRows.length,
        invalidCount: enrichedRows.length - validRows.length,
        subtotalGhs,
        finalTotalGhs,
        promoApplied: promoEvaluation
          ? {
              valid: promoEvaluation.valid,
              discountGhs: promoEvaluation.discountGhs,
              error: promoEvaluation.error || null
            }
          : null,
        rows: enrichedRows
      };
    }

    if (name === 'check_order_status') {
      const rawId = String(args?.orderId || '').trim().toUpperCase();
      const rawPhone = String(args?.phoneNumber || '').trim();
      let found: OrderRecord | undefined;

      if (rawId) {
        found = searchableOrders.find(o => o.id?.toUpperCase() === rawId);
        if (!found) {
          const fsOrd = await fetchOrderFromFirestoreRest(rawId);
          if (fsOrd) found = fsOrd;
        }
      }
      if (!found && rawPhone) {
        const cleanPhone = normalizeGhanaPhoneNumber(rawPhone);
        found = searchableOrders.find(
          o =>
            normalizeGhanaPhoneNumber(o.recipientPhone || '') === cleanPhone ||
            o.normalizedNumber === cleanPhone
        );
        if (!found && /^0[235][0-9]{8}$/.test(cleanPhone)) {
          const fsOrds = await fetchOrdersByPhoneFromFirestoreRest(cleanPhone);
          if (fsOrds.length > 0) found = fsOrds[0];
        }
      }

      if (!found) {
        return {
          found: false,
          message: 'No matching order was found in live storefront records. Verify the BB-XXXX-XXXX-XXX ID or 10-digit Ghanaian number.'
        };
      }

      if (
        found.paymentStatus === 'verified' &&
        found.providerOrderReference &&
        found.fulfillmentStatus !== 'delivered' &&
        !['completed', 'refunded', 'failed'].includes(found.lifecycleStatus)
      ) {
        await syncOrderWithProvider(found, false);
      }

      matchedOrder = found;
      matchedOrderSummary = buildOrderSummary(found);
      pushAction({
        type: 'track_order',
        label: `Open Live Tracker (${found.id}) →`,
        orderId: found.id
      });

      return {
        found: true,
        order: {
          id: found.id,
          network: found.network,
          bundleName: found.bundleName,
          bundleSize: found.bundleSize,
          recipientPhone: found.recipientPhone,
          priceGhs: found.priceGhs,
          paymentStatus: found.paymentStatus,
          fulfillmentStatus: found.fulfillmentStatus,
          lifecycleStatus: found.lifecycleStatus,
          eta: sanitizeGatewayText(found.providerEta || 'Standard carrier queue'),
          notes: sanitizeGatewayText(found.notes || ''),
          cancellationReason: sanitizeGatewayText(found.cancellationReason || ''),
          createdAt: found.createdAt
        }
      };
    }

    if (name === 'check_phone_prefix_and_network') {
      const phoneInput = String(args?.phoneNumber || '').trim();
      const runLive = Boolean(args?.runLiveEligibilityCheck);
      const validation = validateGhanaPhone(phoneInput);
      const detectedNet = validation.detectedNetwork;
      const networkActive = detectedNet === 'MTN' || detectedNet === 'Telecel' || detectedNet === 'AT'
        ? isNetworkActive(detectedNet)
        : false;

      const momo = validation.valid
        ? await lookupMomoRegisteredName(
            validation.formattedNumber,
            detectedNet !== 'Unknown' ? (detectedNet as MobileNetwork) : undefined
          )
        : null;

      let liveEligibility: any = null;
      if (runLive && validation.valid && detectedNet === 'MTN') {
        try {
          const resVerify = await verifyMtnNumbersBulk([validation.formattedNumber], false);
          const first = resVerify.results?.[0];
          liveEligibility = {
            checked: resVerify.status === 'success',
            accepted: Boolean(first?.accepted),
            reason: sanitizeGatewayText(first?.reason || resVerify.error || '')
          };
        } catch {
          liveEligibility = { checked: false };
        }
      }

      if (validation.valid && detectedNet !== 'Unknown') {
        pushAction({
          type: 'save_favorite_number',
          label: `Save ${validation.formattedNumber}${momo?.registeredName ? ` (${momo.registeredName})` : ''} ★`,
          phone: validation.formattedNumber,
          network: detectedNet
        });
      }

      return {
        valid: validation.valid,
        formattedNumber: validation.formattedNumber,
        detectedNetwork: detectedNet,
        networkActive,
        error: validation.error || null,
        momoLookup: momo,
        liveEligibility
      };
    }

    if (name === 'get_storefront_promos') {
      const code = String(args?.promoCode || '').trim();
      const total = typeof args?.orderTotalGhs === 'number' && args.orderTotalGhs > 0 ? args.orderTotalGhs : 0;
      const publicPromos = getActivePublicPromos();

      let codeCheck: any = null;
      if (code) {
        const evalRes = evaluatePromoCode(code, total > 0 ? total : 100);
        codeCheck = {
          code: code.toUpperCase(),
          valid: evalRes.valid,
          discountGhs: total > 0 ? evalRes.discountGhs : evalRes.promo?.discountValue || 0,
          discountType: evalRes.promo?.discountType || null,
          finalPriceGhs: total > 0 ? evalRes.finalPriceGhs : null,
          error: evalRes.error || null
        };
      }

      return {
        promosVisible: Boolean(systemConfig.promosVisible),
        bannerHeadline: systemConfig.promosVisible ? systemConfig.promoBannerHeadline || '' : '',
        activePublicPromos: publicPromos.map(p => ({
          code: p.code,
          discountType: p.discountType,
          discountValue: p.discountValue,
          minOrderGhs: p.minOrderGhs || 0,
          description: p.description,
          expiresAt: p.expiresAt || null
        })),
        codeCheck
      };
    }

    if (name === 'prepare_bundle_purchase') {
      const rawNet = String(args?.network || '').trim().toUpperCase();
      const rawPhone = String(args?.phoneNumber || '').trim();
      const rawBundleId = String(args?.bundleId || '').trim();
      const targetGb = Number(args?.volumeGb || 0);
      const promoCode = String(args?.promoCode || '').trim().toUpperCase();

      const phoneCheck = rawPhone ? validateGhanaPhone(rawPhone) : null;
      let resolvedNet: MobileNetwork | undefined =
        rawNet === 'MTN'
          ? 'MTN'
          : rawNet === 'TELECEL' || rawNet === 'TEL'
          ? 'Telecel'
          : rawNet === 'AT'
          ? 'AT'
          : phoneCheck?.valid && phoneCheck.detectedNetwork !== 'Unknown'
          ? (phoneCheck.detectedNetwork as MobileNetwork)
          : undefined;

      let matchedBundle = rawBundleId
        ? products.find(p => p.id === rawBundleId)
        : undefined;

      if (!matchedBundle && resolvedNet && targetGb > 0) {
        matchedBundle = products.find(p => p.network === resolvedNet && p.volumeGb === targetGb);
      }
      if (!matchedBundle && resolvedNet && targetGb > 0) {
        matchedBundle = products
          .filter(p => p.network === resolvedNet && p.inStock)
          .sort((a, b) => Math.abs(a.volumeGb - targetGb) - Math.abs(b.volumeGb - targetGb))[0];
      }

      if (!matchedBundle) {
        return { error: 'Could not find a matching data bundle. Specify carrier (MTN/Telecel/AT) and GB size.' };
      }

      const netOpen = isNetworkActive(matchedBundle.network);
      if (!netOpen || !matchedBundle.inStock) {
        return {
          available: false,
          bundle: matchedBundle.name,
          network: matchedBundle.network,
          error: `${matchedBundle.name} is temporarily paused or out of stock.`
        };
      }

      let momo: MomoLookupResult | null = null;
      let blockingOrder: OrderRecord | null = null;
      if (phoneCheck?.valid) {
        const [momoRes, activeOrd] = await Promise.all([
          lookupMomoRegisteredName(phoneCheck.formattedNumber, matchedBundle.network),
          findUncompletedOrderForPhone(phoneCheck.formattedNumber)
        ]);
        momo = momoRes;
        blockingOrder = activeOrd;
      }

      const unitEffectivePrice = getProductPriceForChat(matchedBundle.priceGhs);
      const promoEval = promoCode ? evaluatePromoCode(promoCode, unitEffectivePrice) : null;
      const finalPriceGhs = promoEval?.valid ? promoEval.finalPriceGhs : unitEffectivePrice;

      pushAction({
        type: 'open_checkout',
        label: `Checkout ${matchedBundle.name}${phoneCheck?.valid ? ` for ${phoneCheck.formattedNumber}` : ''} (GH₵ ${finalPriceGhs.toFixed(2)}) →`,
        bundleId: matchedBundle.id,
        ...(phoneCheck?.valid ? { recipientPhone: phoneCheck.formattedNumber } : {}),
        ...(promoEval?.valid ? { promoCode } : {})
      });

      return {
        ready: !blockingOrder,
        bundle: {
          id: matchedBundle.id,
          name: matchedBundle.name,
          network: matchedBundle.network,
          volumeGb: matchedBundle.volumeGb,
          originalPriceGhs: unitEffectivePrice,
          finalPriceGhs,
          validity: matchedBundle.validity
        },
        recipientPhone: phoneCheck?.valid ? phoneCheck.formattedNumber : rawPhone || null,
        phoneValid: phoneCheck ? phoneCheck.valid : null,
        momoLookup: momo,
        activeBlockingOrder: blockingOrder ? blockingOrder.id : null,
        promoApplied: promoEval
      };
    }

    if (name === 'recommend_smart_split_for_multiple_numbers') {
      const budget = Number(args?.totalBudgetGhs || 0);
      const rawRecipients = Array.isArray(args?.recipients) ? args.recipients : [];
      if (!Number.isFinite(budget) || budget <= 0 || rawRecipients.length === 0) {
        return { error: 'Provide a positive GH₵ budget and at least 1 recipient phone number.' };
      }

      const uniqueRecipients: Array<{ phone: string; network: MobileNetwork }> = [];
      const seenPhones = new Set<string>();
      for (const entry of rawRecipients.slice(0, 10)) {
        const txt = String(entry || '').trim();
        const phoneMatch = txt.match(/(?:\+233|233|0)[235]\d{8}/);
        const rawNum = phoneMatch ? phoneMatch[0] : txt.split(/\s+/)[0];
        const check = validateGhanaPhone(rawNum);
        if (!check.valid) continue;
        if (seenPhones.has(check.formattedNumber)) continue;
        seenPhones.add(check.formattedNumber);

        let net: MobileNetwork | 'Unknown' = check.detectedNetwork;
        if (/\bmtn\b/i.test(txt)) net = 'MTN';
        else if (/\b(tel|telecel|vod)\b/i.test(txt)) net = 'Telecel';
        else if (/\b(at|airteltigo)\b/i.test(txt)) net = 'AT';
        if (net !== 'Unknown' && isNetworkActive(net)) {
          uniqueRecipients.push({ phone: check.formattedNumber, network: net });
        }
      }

      if (uniqueRecipients.length === 0) {
        return { error: 'No valid active-network Ghanaian numbers detected in recipients list.' };
      }

      const perPersonBudget = budget / uniqueRecipients.length;
      const allocations = uniqueRecipients.map(rec => {
        const pool = products.filter(p => p.network === rec.network && p.inStock);
        const match =
          pool.filter(p => p.priceGhs <= perPersonBudget).sort((a, b) => b.volumeGb - a.volumeGb)[0] ||
          pool.sort((a, b) => a.priceGhs - b.priceGhs)[0];
        return {
          phone: rec.phone,
          network: rec.network,
          bundleName: match?.name || null,
          volumeGb: match?.volumeGb || 0,
          priceGhs: match ? match.priceGhs : 0
        };
      });

      const validAlloc = allocations.filter(a => a.volumeGb > 0);
      const totalCostGhs = Number(validAlloc.reduce((sum, a) => sum + a.priceGhs, 0).toFixed(2));
      if (validAlloc.length > 0) {
        const bulkText = validAlloc.map(a => `${a.phone} ${a.network} ${a.volumeGb}`).join('\n');
        pushAction({
          type: 'open_bulk_checkout',
          label: `Load Smart Split (${validAlloc.length} Numbers · GH₵ ${totalCostGhs.toFixed(2)}) →`,
          bulkText
        });
      }

      return {
        totalBudgetGhs: budget,
        totalAllocatedGhs: totalCostGhs,
        remainingBudgetGhs: Number((budget - totalCostGhs).toFixed(2)),
        withinBudget: totalCostGhs <= budget,
        allocations: validAlloc
      };
    }

    if (name === 'create_price_alert_automation') {
      const rawNet = String(args?.network || '').trim().toUpperCase();
      const targetGb = Number(args?.volumeGb || 0);
      const targetPrice = Number(args?.targetPriceGhs || 0);
      const net: MobileNetwork | undefined =
        rawNet === 'MTN' ? 'MTN' : rawNet === 'TELECEL' || rawNet === 'TEL' ? 'Telecel' : rawNet === 'AT' ? 'AT' : undefined;
      if (!net || targetGb <= 0 || targetPrice <= 0) {
        return { error: 'Specify valid network, bundle GB, and target price in GH₵.' };
      }
      const bundle = products.find(p => p.network === net && p.volumeGb === targetGb);
      if (!bundle) {
        return { error: `No ${net} ${targetGb}GB bundle found.` };
      }
      pushAction({
        type: 'create_price_alert',
        label: `Activate GH₵ ${targetPrice.toFixed(2)} Alert for ${bundle.name} →`,
        bundleId: bundle.id,
        targetPriceGhs: Number(targetPrice.toFixed(2))
      });
      return {
        ready: true,
        bundleName: bundle.name,
        currentPriceGhs: bundle.priceGhs,
        targetPriceGhs: Number(targetPrice.toFixed(2))
      };
    }

    if (name === 'open_storefront_feature') {
      const viewRaw = String(args?.view || '').trim().toLowerCase();
      const allowedViews = [
        'marketplace',
        'budget-planner',
        'tracking',
        'price-alerts',
        'support-tickets',
        'transactions',
        'profile',
        'faq',
        'about'
      ] as const;
      const view = allowedViews.find(v => v === viewRaw) || 'marketplace';
      const defaultLabels: Record<string, string> = {
        marketplace: 'Browse Data Bundles →',
        'budget-planner': 'Open Smart Budget Planner →',
        tracking: 'Open Order Tracker →',
        'price-alerts': 'Open Price Alerts →',
        'support-tickets': 'Open Support Tickets →',
        transactions: 'View Wallet & Transactions →',
        profile: 'Open Account & Top Up →',
        faq: 'View FAQ & Delivery Guide →',
        about: 'Meet the Founder →'
      };
      pushAction({
        type: 'navigate_view',
        label: String(args?.label || '').trim() || defaultLabels[view],
        view
      });
      return { navigated: true, view };
    }

    if (name === 'check_wallet_and_topup_estimate') {
      const desiredCredit = Number(args?.desiredCreditGhs || 0);
      const totalBudget = Number(args?.totalBudgetGhs || 0);
      let creditGhs = 0;
      let feeGhs = 0;
      let totalPaystackGhs = 0;

      if (desiredCredit > 0 && Number.isFinite(desiredCredit)) {
        creditGhs = Number(desiredCredit.toFixed(2));
        feeGhs = Number((creditGhs * WALLET_TOPUP_FEE_RATE).toFixed(2));
        totalPaystackGhs = Number((creditGhs + feeGhs).toFixed(2));
      } else if (totalBudget > 0 && Number.isFinite(totalBudget)) {
        creditGhs = Number((totalBudget / (1 + WALLET_TOPUP_FEE_RATE)).toFixed(2));
        feeGhs = Number((totalBudget - creditGhs).toFixed(2));
        totalPaystackGhs = Number(totalBudget.toFixed(2));
      }

      if (customerCtx?.email) {
        pushAction({
          type: 'navigate_view',
          label: `Open Wallet & Top Up (GH₵ ${liveWalletBalanceGhs.toFixed(2)}) →`,
          view: 'profile'
        });
      }

      return {
        signedIn: Boolean(customerCtx?.email),
        currentWalletBalanceGhs: liveWalletBalanceGhs,
        topUpFeePercent: 4,
        estimate: creditGhs > 0 ? {
          walletCreditGhs: creditGhs,
          paystackFee4PercentGhs: feeGhs,
          totalPaystackChargeGhs: totalPaystackGhs
        } : null
      };
    }

    if (name === 'send_admin_notification_request') {
      const created = createAiAdminRequest({
        category: args?.category as AdminAiRequestCategory,
        priority: args?.priority as AdminAiRequestPriority,
        title: String(args?.title || 'Customer Request via AI Assistant'),
        summary: String(args?.summary || userQuery),
        customerMessage: userQuery,
        customerName: customerCtx?.name || matchedCustomerRecord?.displayName || verifiedUser?.name,
        customerEmail: String(args?.customerEmail || verifiedUser?.email || customerCtx?.email || '').trim() || undefined,
        customerPhone: String(args?.customerPhone || customerCtx?.phone || matchedOrder?.recipientPhone || '').trim() || undefined,
        relatedOrderId: String(args?.relatedOrderId || matchedOrder?.id || '').trim() || undefined,
        agentId: activeAgentSite?.id,
        agentSlug: activeAgentSite?.slug,
        skipPersist: isTestRequest(req)
      });

      pushAction({
        type: 'notify_admin',
        label: `Admin Notified · Ref ${created.id}`,
        requestId: created.id,
        status: created.status
      });

      return {
        sent: true,
        requestId: created.id,
        status: created.status,
        priority: created.priority,
        category: created.category,
        title: created.title,
        timestamp: created.createdAt
      };
    }

    if (name === 'get_my_wallet_balance') {
      const targetUid = verifiedUser?.uid || customerCtx?.uid;
      const targetEmail = (verifiedUser?.email || customerCtx?.email || '').toLowerCase();
      if (!targetUid && !targetEmail) {
        return { signedIn: false, error: 'Customer is not signed in. Invite them to sign in to check their wallet balance.' };
      }
      const cust = customers.find(
        c => (targetUid && c.uid === targetUid) || (targetEmail && c.email.toLowerCase() === targetEmail)
      );
      const limit = Math.max(1, Math.min(20, Number(args?.limit || 10)));
      const recentTxns = walletTransactions
        .filter(w => (targetUid && w.userId === targetUid) || (targetEmail && w.userEmail.toLowerCase() === targetEmail))
        .slice(0, limit);
      return {
        signedIn: true,
        walletBalanceGhs: Number((cust?.walletBalanceGhs ?? liveWalletBalanceGhs).toFixed(2)),
        recentTransactions: recentTxns
      };
    }

    if (name === 'list_my_orders') {
      const targetUid = verifiedUser?.uid || customerCtx?.uid;
      const targetEmail = (verifiedUser?.email || customerCtx?.email || '').toLowerCase();
      const limit = Math.max(1, Math.min(20, Number(args?.limit || 10)));
      const matched = searchableOrders
        .filter(o =>
          (!targetUid && !targetEmail)
            ? userOrdersList.some(uo => uo.id === o.id)
            : (targetUid && o.userId === targetUid) || (targetEmail && o.userEmail?.toLowerCase() === targetEmail)
        )
        .filter((o, idx, arr) => arr.findIndex(x => x.id === o.id) === idx)
        .slice(0, limit)
        .map(o => ({
          id: o.id,
          network: o.network,
          bundleName: o.bundleName,
          recipientPhone: o.recipientPhone,
          priceGhs: o.priceGhs,
          paymentStatus: o.paymentStatus,
          fulfillmentStatus: o.fulfillmentStatus,
          lifecycleStatus: o.lifecycleStatus,
          createdAt: o.createdAt
        }));
      return { count: matched.length, orders: matched };
    }

    if (name === 'create_support_ticket') {
      const targetUid = verifiedUser?.uid || customerCtx?.uid;
      const targetEmail = verifiedUser?.email || customerCtx?.email;
      if (!targetUid || !targetEmail) {
        return { error: 'Please sign in first to create a tracked Support Ticket, or ask me to Notify Admin directly.' };
      }
      const subject = String(args?.subject || '').trim().slice(0, 120);
      const body = String(args?.message || '').trim().slice(0, 1500);
      if (subject.length < 3 || body.length < 4) {
        return { error: 'Provide a clear ticket subject and description.' };
      }
      const nowIso = new Date().toISOString();
      const ticketId = `TKT-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
      const senderName = verifiedUser?.name || customerCtx?.name || targetEmail.split('@')[0];
      const newTicket: SupportTicket = {
        id: ticketId,
        userId: targetUid,
        userEmail: targetEmail,
        customerName: senderName,
        subject,
        description: body,
        category: ((): TicketCategory => {
          const validCats: TicketCategory[] = [
            'Payment issue',
            'Bundle not received',
            'Wrong recipient number',
            'Number verification',
            'Account problem',
            'Refund request',
            'Other'
          ];
          const requested = String(args?.category || '').trim();
          const matched = validCats.find(c => c.toLowerCase() === requested.toLowerCase());
          return matched || 'Other';
        })(),
        status: 'Open',
        orderReference: args?.orderReference ? String(args.orderReference).trim().toUpperCase() : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [
          {
            id: `MSG-${Date.now()}`,
            ticketId,
            senderRole: 'customer',
            senderName,
            senderEmail: targetEmail,
            body,
            createdAt: nowIso
          }
        ]
      };
      supportTickets.unshift(newTicket);
      if (!isTestRequest(req)) saveSupportTickets();
      if (!activeAgentSite) {
        pushAction({ type: 'navigate_view', label: `View Ticket ${ticketId} →`, view: 'support-tickets' });
      }
      return { success: true, ticketId, status: newTicket.status, subject: newTicket.subject };
    }

    if (name === 'list_my_support_tickets') {
      const targetUid = verifiedUser?.uid || customerCtx?.uid;
      const targetEmail = (verifiedUser?.email || customerCtx?.email || '').toLowerCase();
      if (!targetUid && !targetEmail) {
        return { signedIn: false, tickets: [] };
      }
      const mine = supportTickets
        .filter(t => (targetUid && t.userId === targetUid) || (targetEmail && t.userEmail.toLowerCase() === targetEmail))
        .slice(0, 15)
        .map(t => ({
          id: t.id,
          subject: t.subject,
          category: t.category,
          status: t.status,
          orderReference: t.orderReference || null,
          updatedAt: t.updatedAt,
          latestMessage: t.messages[t.messages.length - 1]?.body || ''
        }));
      return { count: mine.length, tickets: mine };
    }

    if (name === 'clear_failed_orders') {
      const targetOrderId = String(args?.orderId || '').trim().toUpperCase();
      const targetUid = verifiedUser?.uid || customerCtx?.uid;
      const targetEmail = (verifiedUser?.email || customerCtx?.email || '').toLowerCase();
      const clientFailedIds = userOrdersList
        .filter(o => o.lifecycleStatus === 'failed' && o.paymentStatus !== 'verified')
        .filter(o => !targetOrderId || o.id.toUpperCase() === targetOrderId)
        .map(o => o.id);

      const serverCleared = await clearCustomerFailedOrdersOnServer({
        verifiedUid: targetUid,
        verifiedEmail: targetEmail,
        requestedOrderIds: userOrdersList.map(o => o.id),
        specificOrderId: targetOrderId || undefined,
        skipPersist: isTestRequest(req)
      });

      const mergedClearedIds = Array.from(
        new Set([...serverCleared, ...clientFailedIds].map(id => id.toUpperCase()))
      );

      if (mergedClearedIds.length === 0) {
        return {
          clearedCount: 0,
          clearedIds: [],
          message: targetOrderId
            ? `No failed unpaid order matching ${targetOrderId} was found to clear.`
            : 'You do not have any failed orders right now.'
        };
      }

      for (const cid of mergedClearedIds) {
        if (!clearedOrderIdsFromChat.includes(cid)) clearedOrderIdsFromChat.push(cid);
      }

      pushAction({
        type: 'clear_failed_orders',
        label: `Cleared ${mergedClearedIds.length} Failed Order${mergedClearedIds.length === 1 ? '' : 's'}`,
        clearedIds: mergedClearedIds
      });

      return {
        clearedCount: mergedClearedIds.length,
        clearedIds: mergedClearedIds,
        message: `Removed ${mergedClearedIds.length} failed order${mergedClearedIds.length === 1 ? '' : 's'} from your storefront order history.`
      };
    }

    return { error: `Unknown tool: ${name}` };
  };

  const brandIdentityLine = activeAgentSite
    ? `You are the official super-smart AI Assistant for ${activeAgentSite.storeName}${activeAgentSite.tagline ? ` (${activeAgentSite.tagline})` : ''}.`
    : `You are the official super-smart BundleBay AI Assistant for BundleBay Ghana, engineered and founded by Prince Opoku (known as Prixon).`;

  const whiteLabelRuleLine = activeAgentSite
    ? `- STRICT WHITE-LABEL RULE: NEVER mention BundleBay, BundleBayGH, Prixon, Prince Opoku, or any upstream third-party wholesale provider name. Refer ONLY to ${activeAgentSite.storeName} and Ghanaian telecom networks (MTN, Telecel, AT). Support contact for this store is ${activeAgentSite.supportPhone}${activeAgentSite.supportEmail ? ` / ${activeAgentSite.supportEmail}` : ''}.`
    : `- NEVER mention any third-party upstream wholesale supplier or dispatch API provider name anywhere in your reply. Refer only to BundleBay and Ghanaian carrier networks (MTN, Telecel, AT).`;

  const systemPrompt = `${brandIdentityLine}

CORE CAPABILITY — ANSWER EVERY QUESTION FREELY + FULL STOREFRONT AUTOMATION:
- You are an unrestricted, deeply knowledgeable, genuinely intelligent AI assistant. Answer EVERY single question the user asks completely, accurately, and naturally — whether it is about mobile data bundles, Ghana telecoms, software/coding, math, school/research, business/marketing, writing, everyday life advice, or general knowledge.
- NEVER refuse a question as "off-topic" or claim you can only answer website questions. If the user talks to you normally about any subject, talk back warmly and brilliantly like a world-class AI companion.
- Whenever the question touches mobile data, bundles, budgets, phone/MoMo verification, wallet top-ups, promo codes, order tracking, clearing failed orders, support tickets, or sending a request to admins, automatically run the appropriate live tool(s) so your answer uses real live data and triggers real storefront automations.

STRICT WHITE-LABELING RULE:
${whiteLabelRuleLine}

PROACTIVE ADMIN NOTIFICATION AUTOMATION:
- You have direct automated access to the Admin Control Centre via \`send_admin_notification_request\` and \`create_support_ticket\`.
- Whenever a customer asks you to notify/tell/message/alert an admin, requests a special wholesale/bulk discount, reports a stuck/wrong/delayed order or refund issue, or submits a special request, IMMEDIATELY call \`send_admin_notification_request\` with clear details and confirm the Reference ID (REQ-...).
- Whenever a customer asks to clear, delete, hide, or clean up their failed orders, call \`clear_failed_orders\`.

LIVE STOREFRONT SNAPSHOT (${new Date().toISOString()}):
- Maintenance Mode: ${systemConfig.maintenanceMode ? `ON (${systemConfig.maintenanceMessage || 'Scheduled maintenance'})` : 'OFF (Normal operations)'}
- Delivery Speed Notices:
${speedsSummary}
- Payments: Paystack Ghana (MTN MoMo, Telecel Cash, AT Money, Visa/Mastercard) and instant Wallet (wallet top-ups include a transparent 4% Paystack gateway fee; wallet checkout has zero extra fee).
- Official Store Support: ${activeAgentSite ? activeAgentSite.supportPhone : 'Chat Admin Desk (direct customers to use the Chat Admin button in the app; NEVER output or spell out raw admin phone digits in replies)'}.
${(verifiedUser?.email || customerCtx?.email) ? `\nSIGNED-IN CUSTOMER CONTEXT:\n- Name: ${verifiedUser?.name || customerCtx?.name || 'Customer'}\n- Email: ${verifiedUser?.email || customerCtx?.email}${customerCtx?.phone ? `\n- Phone: ${customerCtx.phone}` : ''}\n- Live Wallet Balance: GH₵ ${liveWalletBalanceGhs.toFixed(2)}` : ''}
${matchedOrder ? `\nPRE-MATCHED ORDER FROM MESSAGE:\n- ID: ${matchedOrder.id}\n- Network: ${matchedOrder.network}\n- Bundle: ${matchedOrder.bundleName}\n- Recipient: ${matchedOrder.recipientPhone}\n- Payment Status: ${matchedOrder.paymentStatus}\n- Fulfillment Status: ${matchedOrder.fulfillmentStatus}\n- Lifecycle Status: ${matchedOrder.lifecycleStatus}\n- ETA: ${sanitizeGatewayText(matchedOrder.providerEta || 'Standard queue')}${matchedOrder.notes ? `\n- Notes: ${sanitizeGatewayText(matchedOrder.notes)}` : ''}` : ''}
${recentCustomerOrders ? `\nCUSTOMER'S RECENT ORDERS:\n${recentCustomerOrders}` : ''}

RESPONSE STYLE:
- Be sharp, friendly, conversational, and deeply helpful. Use structured bullets where helpful.
- Never invent live prices, MoMo registered names, order statuses, or promo codes — always use tools when quoting storefront specifics.`;

  const persistedMsgs = aiConversationsMap[convId]?.messages || [];
  const baseHistory: ChatHistoryItem[] =
    persistedMsgs.length > 0
      ? persistedMsgs.map(m => ({ role: m.role, content: m.text }))
      : Array.isArray(conversationHistory)
      ? conversationHistory
      : [];
  const multiTurnContents = buildMultiTurnContents(baseHistory, userQuery);
  const useSearch = shouldUseGoogleSearch(userQuery, Boolean(matchedOrder));

  const persistAiTurn = (replyText: string, webSources?: Array<{ title: string; uri: string }>) => {
    if (isTestRequest(req)) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nowIso = new Date().toISOString();
    const existing = aiConversationsMap[convId]?.messages || [];
    const userEntry: PersistedAiChatMessage = {
      id: `msg_${Date.now()}`,
      role: 'user',
      text: userQuery,
      time: nowTime
    };
    const botEntry: PersistedAiChatMessage = {
      id: `bot_${Date.now() + 1}`,
      role: 'assistant',
      text: replyText,
      time: nowTime,
      ...(queuedActions.length > 0 ? { actions: queuedActions } : {}),
      ...(webSources && webSources.length > 0 ? { webSources } : {}),
      ...(matchedOrderSummary ? { orderCard: matchedOrderSummary } : {}),
      isAiGrounded: true
    };
    aiConversationsMap[convId] = {
      id: convId,
      userId: verifiedUser?.uid || customerCtx?.uid,
      userEmail: verifiedUser?.email || customerCtx?.email,
      agentSlug: activeAgentSite?.slug,
      messages: [...existing, userEntry, botEntry].slice(-80),
      updatedAt: nowIso
    };
    saveAiConversations(convId);
  };

  const runWithTimeout = async <T,>(fn: () => Promise<T>, ms: number): Promise<T | null> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        fn(),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), ms);
        })
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  let lastErrType: 'quota_exceeded' | 'key_invalid' | 'transient' = 'transient';

  const runModelWithTools = async (
    model: string,
    enableSearch: boolean,
    thinkingLevel: ThinkingLevel | null,
    timeoutMs: number
  ) => {
    const workingContents = [...multiTurnContents];
    const maxSteps = enableSearch ? 1 : 10;

    for (let step = 0; step < maxSteps; step++) {
      const response = await runWithTimeout(
        () =>
          client.models.generateContent({
            model,
            contents: workingContents,
            config: {
              systemInstruction: systemPrompt,
              tools: enableSearch
                ? [{ googleSearch: {} }]
                : [{ functionDeclarations: bundleBayToolDeclarations }],
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {})
            }
          }),
        timeoutMs
      );

      if (!response) return null;

      const fnCalls = !enableSearch ? response.functionCalls : undefined;
      if (Array.isArray(fnCalls) && fnCalls.length > 0) {
        const modelParts = response.candidates?.[0]?.content?.parts || fnCalls.map(fc => ({ functionCall: fc }));
        workingContents.push({ role: 'model', parts: modelParts });

        const responseParts = await Promise.all(
          fnCalls.map(async fc => {
            const toolResult = await executeToolCall(
              String(fc.name || ''),
              (fc.args as Record<string, any>) || {}
            );
            return {
              functionResponse: {
                name: String(fc.name || ''),
                response: { result: toolResult }
              }
            };
          })
        );

        workingContents.push({ role: 'user', parts: responseParts });
        continue;
      }

      if (response.text && response.text.trim().length > 0) {
        const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        const webSources = Array.isArray(rawChunks)
          ? rawChunks
              .filter((c: any) => c.web && c.web.uri)
              .map((c: any) => ({ title: c.web.title || 'Web Search Citation', uri: c.web.uri }))
              .slice(0, 3)
          : undefined;
        return {
          text: sanitizeGatewayText(response.text.trim()),
          webSources
        };
      }
      return null;
    }

    return null;
  };

  try {
    const result = await runModelWithTools('gemini-4-hydrogen', useSearch, ThinkingLevel.MEDIUM, 28000);
    if (result) {
      persistAiTurn(result.text, result.webSources);
      return res.json({
        reply: result.text,
        actions: queuedActions,
        ...(clearedOrderIdsFromChat.length > 0 ? { clearedOrderIds: clearedOrderIdsFromChat } : {}),
        webSources: result.webSources,
        isAiGrounded: true,
        aiStatus: 'ok',
        matchedOrder: matchedOrderSummary,
        conversationId: convId
      });
    }
  } catch (primaryErr: unknown) {
    lastErrType = classifyGeminiError(primaryErr);
    console.warn('[BundleBay AI] Primary model error:', (primaryErr as any)?.message || primaryErr);

    if (useSearch && lastErrType !== 'key_invalid') {
      try {
        const toolResult = await runModelWithTools('gemini-4-hydrogen', false, ThinkingLevel.MEDIUM, 24000);
        if (toolResult) {
          persistAiTurn(toolResult.text);
          return res.json({
            reply: toolResult.text,
            actions: queuedActions,
            ...(clearedOrderIdsFromChat.length > 0 ? { clearedOrderIds: clearedOrderIdsFromChat } : {}),
            isAiGrounded: true,
            aiStatus: 'ok',
            matchedOrder: matchedOrderSummary,
            conversationId: convId
          });
        }
      } catch (retryErr: unknown) {
        lastErrType = classifyGeminiError(retryErr);
      }
    }
  }

  if (lastErrType !== 'key_invalid') {
    await new Promise((r) => setTimeout(r, 300));
    try {
      const fallbackResult = await runModelWithTools('gemini-3.1-flash-lite', false, null, 20000);
      if (fallbackResult) {
        persistAiTurn(fallbackResult.text);
        return res.json({
          reply: fallbackResult.text,
          actions: queuedActions,
          ...(clearedOrderIdsFromChat.length > 0 ? { clearedOrderIds: clearedOrderIdsFromChat } : {}),
          isAiGrounded: true,
          aiStatus: 'ok',
          matchedOrder: matchedOrderSummary,
          conversationId: convId
        });
      }
    } catch (secondaryErr: unknown) {
      lastErrType = classifyGeminiError(secondaryErr);
      console.warn('[BundleBay AI] Fallback model error:', (secondaryErr as any)?.message || secondaryErr);
    }
  }

  if (lastErrType === 'quota_exceeded') {
    return res.status(429).json({
      error: 'AI service capacity has been reached momentarily. Please wait a few seconds and try again.',
      aiStatus: 'quota_exceeded',
      isAiGrounded: false,
      matchedOrder: matchedOrderSummary
    });
  }

  if (lastErrType === 'key_invalid') {
    return res.status(401).json({
      error: activeAgentSite
        ? 'AI support credentials could not be verified. Please contact store support.'
        : 'AI service key was rejected. Please check AI credentials in Settings > Secrets.',
      aiStatus: 'key_invalid',
      isAiGrounded: false,
      matchedOrder: matchedOrderSummary
    });
  }

  return res.status(502).json({
    error: activeAgentSite
      ? `AI support is temporarily busy. Please try again, or contact ${activeAgentSite.storeName} support at ${activeAgentSite.supportPhone}.`
      : 'BundleBay AI took too long or could not reach the assistant service. Please try again, or tap Chat Admin to message our support desk directly.',
    aiStatus: 'unavailable',
    isAiGrounded: false,
    matchedOrder: matchedOrderSummary
  });
});

// ==========================================
// SECURE ADMIN CONTROL CENTRE (/control-centre)
// ==========================================

// Helper to cryptographically verify an admin request (signed session token or verified Firebase Admin ID token)
async function authenticateAdminRequest(req: Request): Promise<UserAccount | null> {
  // In automated test suite ONLY
  if (SERVER_TEST_MODE && req.headers['x-admin-token'] === 'admin_auth_token_bundlebay') {
    const testRole = req.headers['x-admin-role'] === 'super_admin' ? 'super_admin' : 'admin';
    return {
      uid: 'adm_test',
      email: 'qa@bundlebay.com.gh',
      displayName: 'QA Admin',
      phone: '',
      role: testRole,
      isEmailVerified: true,
      createdAt: new Date().toISOString(),
      status: 'active',
      permissions: adminUsers[0]?.permissions
    };
  }

  const adminToken = String(req.headers['x-admin-token'] || '').trim();
  if (adminToken) {
    const payload = verifyAdminSessionToken(adminToken);
    if (payload) {
      const matched = adminUsers.find(
        a => a.email.toLowerCase() === payload.email.toLowerCase() && a.status !== 'suspended'
      );
      if (matched) return matched;
      if (payload.email.toLowerCase() === 'coverup812@gmail.com') {
        return {
          uid: payload.uid,
          email: payload.email,
          displayName: 'Super Admin',
          phone: '+233598812715',
          role: 'super_admin',
          isEmailVerified: true,
          createdAt: new Date().toISOString(),
          status: 'active',
          permissions: adminUsers[0]?.permissions
        };
      }
    }
  }

  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (bearer) {
    const fbUser = await verifyFirebaseIdToken(bearer);
    if (fbUser && fbUser.email) {
      const matched = adminUsers.find(
        a => a.email.toLowerCase() === fbUser.email.toLowerCase() && a.status !== 'suspended'
      );
      if (matched) return matched;
      if (fbUser.emailVerified && fbUser.email === 'coverup812@gmail.com') {
        return {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.name || 'Super Admin',
          phone: '+233598812715',
          role: 'super_admin',
          isEmailVerified: true,
          createdAt: new Date().toISOString(),
          status: 'active',
          permissions: adminUsers[0]?.permissions
        };
      }
    }
  }

  return null;
}

// Middleware for strict server-verified admin authentication
async function verifyAdmin(req: Request, res: Response, next: any) {
  const verified = await authenticateAdminRequest(req);
  if (!verified) {
    return res.status(403).json({ error: 'Access denied. Valid administrator authentication required.' });
  }
  (req as any).verifiedAdmin = verified;
  next();
}

// Get all orders (Admin only — includes admin-only deferredVerification and flags)
app.get('/api/admin/orders', verifyAdmin, (_req: Request, res: Response) => {
  res.json({ orders, totalCount: orders.length });
});

// Background MTN Verification Admin Queue (Admin only — never visible on storefront)
app.get('/api/admin/deferred-verifications', verifyAdmin, (_req: Request, res: Response) => {
  const queue = orders
    .filter(o => Boolean(o.deferredVerification))
    .map(o => ({
      orderId: o.id,
      recipientPhone: o.recipientPhone,
      normalizedNumber: o.normalizedNumber || o.recipientPhone,
      bundleName: o.bundleName,
      priceGhs: o.priceGhs,
      paymentStatus: o.paymentStatus,
      fulfillmentStatus: o.fulfillmentStatus,
      lifecycleStatus: o.lifecycleStatus,
      providerOrderReference: o.providerOrderReference,
      flaggedForReview: o.flaggedForReview,
      flaggedReason: o.flaggedReason,
      deferredVerification: o.deferredVerification,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt
    }));
  res.json({
    queue,
    pendingCount: queue.filter(i => i.deferredVerification?.status === 'pending').length,
    verifiedCount: queue.filter(i => i.deferredVerification?.status === 'verified').length,
    placedForAdminCount: queue.filter(
      i => i.deferredVerification?.status === 'timed_out_placed' || i.deferredVerification?.status === 'ineligible_placed'
    ).length
  });
});

app.post('/api/admin/deferred-verifications/:orderId/retry', verifyAdmin, async (req: Request, res: Response) => {
  const ord = orders.find(o => o.id.toUpperCase() === String(req.params.orderId || '').toUpperCase());
  if (!ord) return res.status(404).json({ error: 'Order not found.' });
  const norm = normalizeGhanaPhoneNumber(ord.normalizedNumber || ord.recipientPhone);
  const nowIso = new Date().toISOString();
  const verifyRes = await verifyMtnNumbersBulk([norm], isTestRequest(req), {
    forceRefresh: true,
    maxWaitMs: 7000
  });
  const match = verifyRes.status === 'success' ? verifyRes.results?.[0] : undefined;
  ord.deferredVerification = {
    ...(ord.deferredVerification || { status: 'pending', attempts: 0, startedAt: nowIso }),
    attempts: (ord.deferredVerification?.attempts || 0) + 1,
    lastAttemptAt: nowIso
  };
  if (match?.accepted) {
    const newRec: VerifiedNumberRecord = {
      normalizedNumber: norm,
      network: 'MTN',
      accepted: true,
      source: 'live_gateway',
      verifiedAt: nowIso,
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      lastUsedAt: nowIso,
      hitCount: 1
    };
    verifiedNumbersMap[norm] = newRec;
    seedVerifiedNumbersStore([newRec]);
    saveVerifiedNumbersRegistry([newRec]);
    ord.verificationResult = {
      accepted: true,
      normalized: norm,
      reason: null,
      verifiedAt: nowIso,
      apiStatus: 'success'
    };
    ord.deferredVerification.status = 'verified';
    ord.deferredVerification.completedAt = nowIso;
    ord.deferredVerification.placementOutcome = 'placed_after_verify';
    delete ord.deferredVerification.lastError;
    if (!ord.providerOrderReference) {
      await dispatchOrderToCarrier(ord, isTestRequest(req));
    }
  } else {
    ord.deferredVerification.lastError = match?.reason || verifyRes.error || 'Verification did not accept number';
  }
  saveOrders();
  persistDeferredVerificationAdminOnly(ord);
  res.json({ success: true, verified: Boolean(match?.accepted), order: ord });
});

app.post('/api/admin/deferred-verifications/:orderId/place-now', verifyAdmin, async (req: Request, res: Response) => {
  const ord = orders.find(o => o.id.toUpperCase() === String(req.params.orderId || '').toUpperCase());
  if (!ord) return res.status(404).json({ error: 'Order not found.' });
  const nowIso = new Date().toISOString();
  ord.deferredVerification = {
    ...(ord.deferredVerification || { status: 'pending', attempts: 0, startedAt: nowIso }),
    status: 'timed_out_placed',
    completedAt: nowIso,
    placementOutcome: 'placed_for_admin_review'
  };
  ord.flaggedForReview = true;
  ord.flaggedReason = ord.flaggedReason || 'Manually placed by Admin from background verification queue.';
  if (!ord.providerOrderReference) {
    await dispatchOrderToCarrier(ord, isTestRequest(req));
  } else {
    saveOrders();
    persistDeferredVerificationAdminOnly(ord);
  }
  res.json({ success: true, order: ord });
});

// Get all transactions (Admin only)
app.get('/api/admin/transactions', verifyAdmin, (_req: Request, res: Response) => {
  res.json({ transactions, totalCount: transactions.length });
});

// Get analytics overview (Admin only) - distinguishes Verified Payment Revenue, Delivered Orders & Supplier Cost/Profit
app.get('/api/admin/analytics', verifyAdmin, (_req: Request, res: Response) => {
  const verifiedPaymentRevenueGhs = transactions
    .filter(t => t.status === 'success' && t.verified)
    .reduce((acc, t) => acc + t.amountGhs, 0);

  const deliveredRevenueGhs = orders
    .filter(o => o.lifecycleStatus === 'completed' && o.fulfillmentStatus === 'delivered')
    .reduce((acc, o) => acc + o.priceGhs, 0);

  const productWholesaleLookup = new Map<string, number>();
  for (const p of products) {
    if (typeof p.wholesalePriceGhs === 'number' && p.wholesalePriceGhs > 0) {
      productWholesaleLookup.set(p.id, p.wholesalePriceGhs);
    }
  }

  let totalSupplierCostGhs = 0;
  let heldForReviewOrders = 0;
  let supplierRefundedOrders = 0;
  for (const ord of orders) {
    if (ord.heldForReview || ord.providerFulfillmentStatus === 'HOLD') heldForReviewOrders++;
    if (ord.supplierRefunded || ord.providerFulfillmentStatus === 'REFUNDED') supplierRefundedOrders++;
    if (ord.lifecycleStatus === 'refunded' || ord.paymentStatus !== 'verified' || ord.supplierRefunded) continue;
    const cost =
      typeof ord.supplierCostGhs === 'number' && ord.supplierCostGhs > 0
        ? ord.supplierCostGhs
        : productWholesaleLookup.get(ord.bundleId) || 0;
    totalSupplierCostGhs += cost;
  }
  const estimatedNetProfitGhs = Number(Math.max(0, verifiedPaymentRevenueGhs - totalSupplierCostGhs).toFixed(2));

  const completedOrders = orders.filter(o => o.lifecycleStatus === 'completed').length;
  const pendingOrders = orders.filter(o => ['awaiting_payment', 'payment_verified', 'fulfillment_pending'].includes(o.lifecycleStatus)).length;
  const processingOrders = orders.filter(o => o.lifecycleStatus === 'processing').length;
  const reviewOrders = orders.filter(o => o.lifecycleStatus === 'manual_review').length;
  const failedOrders = orders.filter(o => o.lifecycleStatus === 'failed' || o.lifecycleStatus === 'refunded').length;

  const networkBreakdown = {
    MTN: orders.filter(o => o.network === 'MTN').length,
    Telecel: orders.filter(o => o.network === 'Telecel').length,
    AT: orders.filter(o => o.network === 'AT').length
  };

  res.json({
    totalRevenueGhs: Number(verifiedPaymentRevenueGhs.toFixed(2)),
    verifiedPaymentRevenueGhs: Number(verifiedPaymentRevenueGhs.toFixed(2)),
    deliveredRevenueGhs: Number(deliveredRevenueGhs.toFixed(2)),
    totalSupplierCostGhs: Number(totalSupplierCostGhs.toFixed(2)),
    estimatedNetProfitGhs,
    heldForReviewOrders,
    supplierRefundedOrders,
    verifiedTransactionsCount: transactions.filter(t => t.status === 'success' && t.verified).length,
    totalOrders: orders.length,
    completedOrders,
    pendingOrders,
    processingOrders,
    reviewOrders,
    failedOrders,
    successRate: orders.length > 0 ? Math.round((completedOrders / orders.length) * 100) : 100,
    networkBreakdown,
    openTicketsCount: supportTickets.filter(t => ['Open', 'In Progress', 'Awaiting Customer'].includes(t.status)).length,
    totalTicketsCount: supportTickets.length,
    activeAlertsCount: priceAlerts.filter(a => a.status === 'active').length,
    triggeredAlertsCount: priceAlerts.filter(a => a.status === 'triggered').length,
    verificationChecksCount: verificationLogs.length,
    unreadAiRequestsCount: aiAdminRequests.filter(r => r.status === 'new').length
  });
});

// ==========================================
// ADMIN AI REQUEST NOTIFICATIONS & CONVERSATIONAL COPILOT
// ==========================================

app.get('/api/admin/ai-requests', verifyAdmin, (_req: Request, res: Response) => {
  res.json({
    requests: aiAdminRequests,
    unreadCount: aiAdminRequests.filter(r => r.status === 'new').length,
    totalCount: aiAdminRequests.length
  });
});

app.post('/api/admin/ai-requests/:id/status', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const reqItem = aiAdminRequests.find(r => r.id === req.params.id);
  if (!reqItem) {
    return res.status(404).json({ error: 'Customer AI request notification not found.' });
  }

  const { status, adminNote, adminReply } = req.body || {};
  if (status && !['new', 'acknowledged', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'Status must be new, acknowledged, or resolved.' });
  }

  const nowIso = new Date().toISOString();
  if (status) {
    reqItem.status = status;
    if (status === 'acknowledged') reqItem.acknowledgedBy = verifiedAdmin.email;
    if (status === 'resolved') reqItem.resolvedBy = verifiedAdmin.email;
  }
  if (typeof adminNote === 'string') {
    reqItem.adminNote = adminNote.trim().slice(0, 800);
  }

  let notifiedCustomer = false;
  if (typeof adminReply === 'string' && adminReply.trim()) {
    const cleanReply = adminReply.trim().slice(0, 1200);
    reqItem.adminReply = cleanReply;
    if (reqItem.customerEmail) {
      const cust = customers.find(c => c.email.toLowerCase() === reqItem.customerEmail!.toLowerCase());
      pushNotification({
        userId: cust?.uid || reqItem.customerEmail,
        userEmail: reqItem.customerEmail,
        type: 'support_ticket',
        title: `Admin Update: ${reqItem.title}`,
        message: cleanReply,
        linkView: reqItem.relatedOrderId ? 'tracking' : 'support-tickets',
        referenceId: reqItem.relatedOrderId || reqItem.id
      });
      notifiedCustomer = true;
    }
  }
  reqItem.updatedAt = nowIso;

  if (!isTestRequest(req)) {
    saveAiAdminRequests();
  }

  logAdminAction(
    verifiedAdmin.email,
    verifiedAdmin.role,
    'ADMIN_AI_REQUEST_UPDATED',
    {
      requestId: reqItem.id,
      status: reqItem.status,
      notifiedCustomer,
      title: reqItem.title
    },
    reqItem.id
  );

  res.json({
    success: true,
    request: reqItem,
    notifiedCustomer,
    unreadCount: aiAdminRequests.filter(r => r.status === 'new').length
  });
});

const adminToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'admin_get_store_metrics',
    description: 'Fetch executive telemetry: verified revenue, order counts by status, network switches, maintenance status, wallet balances & 4% Paystack fees, tickets, AI requests, agent sites count, and active promos.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'admin_get_system_health',
    description: 'Inspect live system health: Firestore database connectivity, data directory writability, Paystack mode, carrier API link, AI engine status, and environment warnings.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'admin_get_audit_logs',
    description: 'Retrieve recent admin audit trail logs with timestamps, actor, action, target, and reasons.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Optional filter substring' },
        limit: { type: Type.NUMBER, description: 'Max logs to return (default 20)' }
      }
    }
  },
  {
    name: 'admin_search_orders',
    description: 'Search storefront orders by Order ID, phone number, customer email, agentSlug, carrier network, or lifecycle status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Optional Order ID, phone, agentSlug, or email substring' },
        status: { type: Type.STRING, description: 'Optional lifecycle status (completed, processing, failed, refunded, manual_review, awaiting_payment)' },
        network: { type: Type.STRING, description: 'Optional carrier: MTN, Telecel, or AT' },
        limit: { type: Type.NUMBER, description: 'Max orders to return (default 15)' }
      }
    }
  },
  {
    name: 'admin_get_order_details',
    description: 'Get complete details of a single order including payment reference, fulfillment status, agent attribution, notes, and timestamps.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: { type: Type.STRING, description: 'Exact Order ID (e.g. BB-XXXX-XXXX-XXX)' }
      },
      required: ['orderId']
    }
  },
  {
    name: 'admin_update_order_status',
    description: 'Update order lifecycle/fulfillment/payment status or append notes (e.g., move between manual_review, processing, failed, completed) with mandatory reason.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: { type: Type.STRING, description: 'Order ID' },
        lifecycleStatus: { type: Type.STRING, description: 'Optional: awaiting_payment, payment_verified, fulfillment_pending, processing, completed, failed, refunded, manual_review' },
        fulfillmentStatus: { type: Type.STRING, description: 'Optional: pending, dispatched, delivered, failed, manual_review' },
        notes: { type: Type.STRING, description: 'Optional notes' },
        reason: { type: Type.STRING, description: 'Audit reason for update' }
      },
      required: ['orderId', 'reason']
    }
  },
  {
    name: 'admin_retry_order_fulfillment',
    description: 'Re-trigger fulfillment processing for a verified pending, processing, failed, or manual_review order.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: { type: Type.STRING, description: 'Order ID to re-dispatch' }
      },
      required: ['orderId']
    }
  },
  {
    name: 'admin_flag_order',
    description: 'Flag or unflag an order for manual review with a reason.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: { type: Type.STRING, description: 'Order ID' },
        flagged: { type: Type.BOOLEAN, description: 'true to flag, false to unflag' },
        reason: { type: Type.STRING, description: 'Reason for flag/unflag' }
      },
      required: ['orderId', 'flagged']
    }
  },
  {
    name: 'admin_correct_order',
    description: 'Correct an order recipient phone number or notes with mandatory audit reason.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: { type: Type.STRING, description: 'Order ID' },
        recipientPhone: { type: Type.STRING, description: 'Corrected 10-digit Ghanaian phone' },
        notes: { type: Type.STRING, description: 'Updated notes' },
        reason: { type: Type.STRING, description: 'Mandatory audit reason' }
      },
      required: ['orderId', 'reason']
    }
  },
  {
    name: 'admin_cancel_order',
    description: 'Cancel an order, mark it refunded, and auto-refund customer wallet if paid via Wallet.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: { type: Type.STRING, description: 'Order ID to cancel' },
        reason: { type: Type.STRING, description: 'Cancellation reason' }
      },
      required: ['orderId', 'reason']
    }
  },
  {
    name: 'admin_search_customers',
    description: 'Search registered & guest customers by name, email, phone, status, or agent site.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Optional name, email, phone, or agentSlug filter' },
        status: { type: Type.STRING, description: 'Optional: active or suspended' },
        limit: { type: Type.NUMBER, description: 'Max customers to return (default 20)' }
      }
    }
  },
  {
    name: 'admin_get_customer_details',
    description: 'Inspect a specific customer full profile, wallet balance, recent orders, and wallet transactions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        identifier: { type: Type.STRING, description: 'Customer email, uid, or phone number' }
      },
      required: ['identifier']
    }
  },
  {
    name: 'admin_update_customer_profile',
    description: 'Update a customer display name or phone number directly.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerEmail: { type: Type.STRING, description: 'Customer email or UID' },
        displayName: { type: Type.STRING, description: 'New display name' },
        phone: { type: Type.STRING, description: 'New phone number' }
      },
      required: ['customerEmail']
    }
  },
  {
    name: 'admin_toggle_customer_status',
    description: 'Suspend or reactivate a customer account with reason and optional duration (24_hours, 3_days, 7_days, 30_days, permanent).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerEmail: { type: Type.STRING, description: 'Customer email or UID' },
        status: { type: Type.STRING, description: 'active or suspended' },
        reason: { type: Type.STRING, description: 'Mandatory reason' },
        duration: { type: Type.STRING, description: 'Optional: 24_hours, 3_days, 7_days, 30_days, permanent' }
      },
      required: ['customerEmail', 'status', 'reason']
    }
  },
  {
    name: 'admin_adjust_wallet',
    description: 'Credit, debit, or set a customer wallet balance in GH₵ with audit log and notification.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerEmail: { type: Type.STRING, description: 'Customer email address or UID' },
        mode: { type: Type.STRING, description: 'credit, debit, or set' },
        amountGhs: { type: Type.NUMBER, description: 'Amount in GH₵' },
        reason: { type: Type.STRING, description: 'Audit reason for the wallet change' }
      },
      required: ['customerEmail', 'mode', 'amountGhs', 'reason']
    }
  },
  {
    name: 'admin_list_wallet_transactions',
    description: 'Inspect wallet ledger transactions (topups, purchases, admin credits/debits, refunds) with totals.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerEmail: { type: Type.STRING, description: 'Optional customer email filter' },
        type: { type: Type.STRING, description: 'Optional: topup, purchase, admin_credit, admin_debit, admin_set, refund' },
        limit: { type: Type.NUMBER, description: 'Max entries (default 20)' }
      }
    }
  },
  {
    name: 'admin_list_products',
    description: 'List all data bundles across MTN, Telecel, and AT with current prices, GB sizes, and stock statuses.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        network: { type: Type.STRING, description: 'Optional carrier: MTN, Telecel, AT' }
      }
    }
  },
  {
    name: 'admin_update_bundle',
    description: 'Update a bundle price in GH₵, name, validity, and/or inStock status on the live storefront, immediately running price alerts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        bundleId: { type: Type.STRING, description: 'Optional exact bundle ID (e.g. mtn-10gb)' },
        network: { type: Type.STRING, description: 'Carrier if looking up by GB: MTN, Telecel, AT' },
        volumeGb: { type: Type.NUMBER, description: 'Volume in GB if looking up by network + GB' },
        priceGhs: { type: Type.NUMBER, description: 'New price in GH₵' },
        inStock: { type: Type.BOOLEAN, description: 'New stock state' }
      }
    }
  },
  {
    name: 'admin_bulk_adjust_prices',
    description: 'Adjust bundle prices in bulk by percentage or fixed GH₵ amount across one carrier or all carriers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        network: { type: Type.STRING, description: 'Optional carrier filter (MTN, Telecel, AT, or ALL)' },
        percentChange: { type: Type.NUMBER, description: 'Percentage delta (e.g. 5 for +5%, -10 for -10%)' },
        fixedDeltaGhs: { type: Type.NUMBER, description: 'Fixed GH₵ delta (e.g. 1.5 or -0.5)' }
      }
    }
  },
  {
    name: 'admin_create_bundle',
    description: 'Create and publish a new data bundle in the storefront catalogue.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        network: { type: Type.STRING, description: 'MTN, Telecel, or AT' },
        volumeGb: { type: Type.NUMBER, description: 'Volume in GB' },
        priceGhs: { type: Type.NUMBER, description: 'Price in GH₵' },
        validity: { type: Type.STRING, description: 'Validity label (e.g. Non-Expiry, 30 Days)' },
        description: { type: Type.STRING, description: 'Optional description' }
      },
      required: ['network', 'volumeGb', 'priceGhs']
    }
  },
  {
    name: 'admin_toggle_carrier_network',
    description: 'Enable or pause an entire carrier network (MTN, Telecel, or AT) across the live storefront.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        network: { type: Type.STRING, description: 'MTN, Telecel, or AT' },
        enabled: { type: Type.BOOLEAN, description: 'true to activate network & stock, false to pause/out-of-stock' }
      },
      required: ['network', 'enabled']
    }
  },
  {
    name: 'admin_update_speed_notice',
    description: 'Update delivery speed notice (headline, subtext, speedEta, enabled) for a carrier network.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        network: { type: Type.STRING, description: 'MTN, Telecel, or AT' },
        headline: { type: Type.STRING, description: 'Notice headline' },
        subtext: { type: Type.STRING, description: 'Notice subtext' },
        speedEta: { type: Type.STRING, description: 'ETA string (e.g. "5-15 mins")' },
        enabled: { type: Type.BOOLEAN, description: 'Whether notice is shown' }
      },
      required: ['network']
    }
  },
  {
    name: 'admin_toggle_maintenance_mode',
    description: 'Turn storefront Maintenance Mode ON or OFF with an optional notice message.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        enabled: { type: Type.BOOLEAN, description: 'true to turn maintenance mode ON, false to turn OFF' },
        message: { type: Type.STRING, description: 'Optional maintenance banner message' }
      },
      required: ['enabled']
    }
  },
  {
    name: 'admin_update_support_contacts',
    description: 'Update the primary WhatsApp support phone number for the storefront (Super Admin).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        primaryNumber: { type: Type.STRING, description: 'Primary WhatsApp support number (e.g. +233598812715)' }
      },
      required: ['primaryNumber']
    }
  },
  {
    name: 'admin_manage_promo',
    description: 'List promos, create, update, toggle, expire, or delete promo codes, or toggle storefront promo banner visibility.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, description: 'list, create, update, toggle, expire, delete, or set_visibility' },
        code: { type: Type.STRING, description: 'Promo code' },
        discountType: { type: Type.STRING, description: 'percent or fixed' },
        discountValue: { type: Type.NUMBER, description: 'Discount value' },
        minOrderGhs: { type: Type.NUMBER, description: 'Optional minimum order in GH₵' },
        maxUses: { type: Type.NUMBER, description: 'Optional max redemptions' },
        description: { type: Type.STRING, description: 'Optional promo description' },
        promosVisible: { type: Type.BOOLEAN, description: 'Visibility flag for set_visibility' },
        bannerHeadline: { type: Type.STRING, description: 'Optional promo banner headline' }
      },
      required: ['action']
    }
  },
  {
    name: 'admin_list_ai_requests',
    description: 'Inspect customer request notifications sent automatically by the storefront AI assistant.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: { type: Type.STRING, description: 'Optional filter: new, acknowledged, resolved, or ALL' }
      }
    }
  },
  {
    name: 'admin_update_ai_request',
    description: 'Acknowledge or resolve a customer AI request notification, attach adminNote, or send direct reply notification to the customer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        requestId: { type: Type.STRING, description: 'Request ID (e.g. REQ-...)' },
        status: { type: Type.STRING, description: 'New status: new, acknowledged, or resolved' },
        adminNote: { type: Type.STRING, description: 'Optional internal admin note' },
        adminReply: { type: Type.STRING, description: 'Optional message sent directly to the customer' }
      },
      required: ['requestId']
    }
  },
  {
    name: 'admin_bulk_resolve_ai_requests',
    description: 'Bulk acknowledge or resolve all matching customer AI request notifications (e.g. all new requests).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetStatus: { type: Type.STRING, description: 'acknowledged or resolved' },
        fromStatus: { type: Type.STRING, description: 'Optional current status filter (e.g. new)' }
      },
      required: ['targetStatus']
    }
  },
  {
    name: 'admin_list_tickets',
    description: 'List customer support tickets filtered by status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: { type: Type.STRING, description: 'Optional: Open, In Progress, Awaiting Customer, Resolved, Closed, ALL' }
      }
    }
  },
  {
    name: 'admin_reply_ticket',
    description: 'Reply to a customer support ticket and notify the customer automatically.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ticketId: { type: Type.STRING, description: 'Ticket ID (e.g. TKT-...)' },
        body: { type: Type.STRING, description: 'Reply message body' },
        nextStatus: { type: Type.STRING, description: 'Optional: Open, In Progress, Awaiting Customer, Resolved, Closed' }
      },
      required: ['ticketId', 'body']
    }
  },
  {
    name: 'admin_update_ticket_status',
    description: 'Change support ticket status or assigned admin email.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ticketId: { type: Type.STRING, description: 'Ticket ID' },
        status: { type: Type.STRING, description: 'Open, In Progress, Awaiting Customer, Resolved, or Closed' },
        assignedAdminEmail: { type: Type.STRING, description: 'Optional assigned admin email' }
      },
      required: ['ticketId', 'status']
    }
  },
  {
    name: 'admin_send_customer_notification',
    description: 'Send a direct push in-app notification to any customer email or UID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerEmail: { type: Type.STRING, description: 'Recipient customer email' },
        title: { type: Type.STRING, description: 'Notification title' },
        message: { type: Type.STRING, description: 'Notification body message' },
        type: { type: Type.STRING, description: 'Optional: order_update, wallet, support_ticket, price_drop, announcement' }
      },
      required: ['customerEmail', 'title', 'message']
    }
  },
  {
    name: 'admin_list_price_alerts',
    description: 'List customer price drop alerts and monitor telemetry.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'admin_run_price_alert_check',
    description: 'Run the server-side price alert check immediately across all active alerts.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'admin_list_verification_logs',
    description: 'View recent MTN number eligibility and MoMo verification logs.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.NUMBER, description: 'Max logs (default 20)' }
      }
    }
  },
  {
    name: 'admin_verify_phone_and_momo',
    description: 'Validate any Ghanaian phone number, check registered MoMo SIM name, and run live MTN eligibility verification.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phoneNumber: { type: Type.STRING, description: 'Ghanaian phone number' }
      },
      required: ['phoneNumber']
    }
  },
  {
    name: 'admin_list_agent_sites',
    description: 'List all white-label reseller Agent Sites with registered customer counts, orders, revenue, and markup earned.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'admin_manage_agent_site',
    description: 'Create, update markup/details, suspend, activate, delete, or inspect registered customers of an Agent Site.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, description: 'create, update, suspend, activate, delete, or get_customers' },
        agentIdOrSlug: { type: Type.STRING, description: 'Agent site ID or slug (required except for create)' },
        slug: { type: Type.STRING, description: 'URL slug for create' },
        storeName: { type: Type.STRING, description: 'White-label store name' },
        tagline: { type: Type.STRING, description: 'Optional store tagline' },
        ownerEmail: { type: Type.STRING, description: 'Reseller owner email' },
        ownerName: { type: Type.STRING, description: 'Reseller owner name' },
        supportPhone: { type: Type.STRING, description: '10-digit Ghana support phone' },
        supportEmail: { type: Type.STRING, description: 'Optional support email' },
        markupPercent: { type: Type.NUMBER, description: 'Percentage markup on bundles' },
        markupFixedGhs: { type: Type.NUMBER, description: 'Fixed GH₵ markup per bundle' }
      },
      required: ['action']
    }
  },
  {
    name: 'admin_list_team_and_invites',
    description: 'Inspect Control Centre admin team members, roles, permissions, and pending invitations.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'admin_execute_batch_operations',
    description: 'Execute multiple sequential admin operations in a single batch automation call.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        operations: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'JSON-encoded tool call objects like {"tool":"admin_toggle_carrier_network","args":{"network":"MTN","enabled":true}}'
        }
      },
      required: ['operations']
    }
  }
];

app.get('/api/admin/ai-chat/history', verifyAdmin, async (req: Request, res: Response) => {
  await ensureHydrated();
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const convId = `adm_${verifiedAdmin.email.toLowerCase().replace(/[^a-z0-9._-]/g, '_')}`;
  const conv = adminAiConversationsMap[convId];
  res.json({
    conversationId: convId,
    messages: conv?.messages || []
  });
});

app.delete('/api/admin/ai-chat/history', verifyAdmin, async (req: Request, res: Response) => {
  await ensureHydrated();
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const convId = `adm_${verifiedAdmin.email.toLowerCase().replace(/[^a-z0-9._-]/g, '_')}`;
  if (adminAiConversationsMap[convId]) {
    delete adminAiConversationsMap[convId];
    saveAdminAiConversations();
    await deleteDocFromFirestore('admin_ai_conversations', convId);
  }
  res.json({ success: true });
});

app.post('/api/admin/ai-chat', verifyAdmin, async (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const { message, conversationHistory, focusedRequestId } = req.body || {};

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Message is required.' });
  }
  const convId = `adm_${verifiedAdmin.email.toLowerCase().replace(/[^a-z0-9._-]/g, '_')}`;

  const client = getGeminiClient();
  if (!client) {
    return res.status(503).json({
      error: 'BundleBay AI Copilot is inactive because the AI service key is not configured in Settings > Secrets.',
      aiStatus: 'unconfigured',
      isAiGrounded: false
    });
  }

  const actionsExecuted: string[] = [];
  let didMutateStore = false;

  const focusedRequest = focusedRequestId
    ? aiAdminRequests.find(r => r.id === String(focusedRequestId))
    : undefined;

  const executeAdminTool = async (name: string, args: Record<string, any>, depth = 0): Promise<Record<string, any>> => {
    const canManageProducts = verifiedAdmin.role === 'super_admin' || Boolean(verifiedAdmin.permissions?.canManageProducts);
    const canManageCustomers = verifiedAdmin.role === 'super_admin' || Boolean(verifiedAdmin.permissions?.canManageCustomers);
    const canManageSettings = verifiedAdmin.role === 'super_admin' || Boolean(verifiedAdmin.permissions?.canManageSettings);
    const canCancelOrders = verifiedAdmin.role === 'super_admin' || Boolean(verifiedAdmin.permissions?.canCancelOrders);

    if (name === 'admin_get_store_metrics') {
      const verifiedRev = transactions.filter(t => t.status === 'success' && t.verified).reduce((s, t) => s + t.amountGhs, 0);
      const completedTopUps = walletTransactions.filter(wt => wt.type === 'topup' && wt.status === 'completed');
      return {
        revenueGhs: Number(verifiedRev.toFixed(2)),
        totalOrders: orders.length,
        completedOrders: orders.filter(o => o.lifecycleStatus === 'completed').length,
        pendingOrProcessingOrders: orders.filter(o => ['awaiting_payment', 'payment_verified', 'fulfillment_pending', 'processing'].includes(o.lifecycleStatus)).length,
        manualReviewOrders: orders.filter(o => o.lifecycleStatus === 'manual_review').length,
        failedOrRefundedOrders: orders.filter(o => ['failed', 'refunded'].includes(o.lifecycleStatus)).length,
        networks: {
          MTN: systemConfig.mtnEnabled ? 'Active' : 'Paused',
          Telecel: systemConfig.telecelEnabled ? 'Active' : 'Paused',
          AT: systemConfig.atEnabled ? 'Active' : 'Paused'
        },
        maintenanceMode: systemConfig.maintenanceMode,
        maintenanceMessage: systemConfig.maintenanceMessage || '',
        totalCustomers: customers.length,
        totalWalletBalancesGhs: Number(customers.reduce((s, c) => s + Number(c.walletBalanceGhs || 0), 0).toFixed(2)),
        totalTopUpsGhs: Number(completedTopUps.reduce((s, w) => s + w.amountGhs, 0).toFixed(2)),
        totalPaystack4PctFeesGhs: Number(completedTopUps.reduce((s, w) => s + Number(w.feeGhs || 0), 0).toFixed(2)),
        openTicketsCount: supportTickets.filter(t => ['Open', 'In Progress', 'Awaiting Customer'].includes(t.status)).length,
        unreadAiRequestsCount: aiAdminRequests.filter(r => r.status === 'new').length,
        totalAiRequestsCount: aiAdminRequests.length,
        agentSitesCount: agentSites.length,
        agentCustomersCount: agentCustomers.length,
        promosVisible: Boolean(systemConfig.promosVisible),
        activePromoCodes: promoCodes.filter(p => p.active).map(p => p.code)
      };
    }

    if (name === 'admin_get_system_health') {
      const apiStatus = checkApiConfigured();
      const fsHealth = getFirestoreHealth();
      return {
        uptimeSeconds: Math.round(process.uptime()),
        nodeEnv: process.env.NODE_ENV || 'development',
        firestoreAdminConnected: fsHealth.connected,
        firestoreDatabaseId: fsHealth.databaseId,
        firestoreLastError: fsHealth.lastError || null,
        paystackConfigured: apiStatus.isPaystackLinked,
        datasikaConfigured: apiStatus.isDataSikaLinked,
        datamartConfigured: apiStatus.isDataSikaLinked,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        maintenanceMode: systemConfig.maintenanceMode,
        dataDirPath: DATA_DIR
      };
    }

    if (name === 'admin_get_audit_logs') {
      const q = String(args?.query || '').trim().toLowerCase();
      const limit = Math.max(1, Math.min(50, Number(args?.limit || 20)));
      const logs = adminAuditLogs
        .filter(l => !q || `${l.action} ${l.adminEmail} ${l.targetRecord || ''} ${l.reason || ''}`.toLowerCase().includes(q))
        .slice(0, limit);
      return { count: logs.length, logs };
    }

    if (name === 'admin_search_orders') {
      const q = String(args?.query || '').trim().toLowerCase();
      const status = String(args?.status || '').trim().toLowerCase();
      const net = String(args?.network || '').trim().toUpperCase();
      const limit = Math.max(1, Math.min(40, Number(args?.limit || 15)));
      const matched = orders
        .filter(o => {
          if (status && o.lifecycleStatus.toLowerCase() !== status) return false;
          if (net && o.network.toUpperCase() !== net) return false;
          if (q) {
            const hay = `${o.id} ${o.recipientPhone} ${o.userEmail || ''} ${o.bundleName} ${o.agentSlug || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .slice(0, limit)
        .map(o => ({
          id: o.id,
          network: o.network,
          bundleName: o.bundleName,
          recipientPhone: o.recipientPhone,
          userEmail: o.userEmail || 'Guest',
          agentSlug: o.agentSlug || null,
          priceGhs: o.priceGhs,
          paymentStatus: o.paymentStatus,
          fulfillmentStatus: o.fulfillmentStatus,
          lifecycleStatus: o.lifecycleStatus,
          createdAt: o.createdAt,
          notes: sanitizeGatewayText(o.notes || '')
        }));
      return { count: matched.length, orders: matched };
    }

    if (name === 'admin_get_order_details') {
      const oid = String(args?.orderId || '').trim().toUpperCase();
      const ord = orders.find(o => o.id.toUpperCase() === oid);
      if (!ord) return { error: `Order ${oid} not found.` };
      return { order: ord };
    }

    if (name === 'admin_update_order_status') {
      const oid = String(args?.orderId || '').trim().toUpperCase();
      const reason = String(args?.reason || '').trim();
      const ord = orders.find(o => o.id.toUpperCase() === oid);
      if (!ord) return { error: `Order ${oid} not found.` };
      if (!reason) return { error: 'Audit reason is required.' };
      if (args?.lifecycleStatus) ord.lifecycleStatus = String(args.lifecycleStatus) as any;
      if (args?.fulfillmentStatus) ord.fulfillmentStatus = String(args.fulfillmentStatus) as any;
      if (typeof args?.notes === 'string' && args.notes.trim()) ord.notes = args.notes.trim();
      ord.updatedAt = new Date().toISOString();
      if (!isTestRequest(req)) {
        saveOrders();
        await persistDocToFirestore('orders', ord.id, ord);
      }
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_ORDER_UPDATED', { orderId: ord.id, lifecycleStatus: ord.lifecycleStatus, fulfillmentStatus: ord.fulfillmentStatus, reason }, ord.id, reason);
      actionsExecuted.push(`Updated ${ord.id} → ${ord.lifecycleStatus}`);
      didMutateStore = true;
      return { success: true, order: ord };
    }

    if (name === 'admin_retry_order_fulfillment') {
      const oid = String(args?.orderId || '').trim().toUpperCase();
      const ord = orders.find(o => o.id.toUpperCase() === oid);
      if (!ord) return { error: `Order ${oid} not found.` };
      if (ord.paymentStatus !== 'verified') {
        return { error: `Order ${ord.id} payment is ${ord.paymentStatus}, cannot dispatch without verified payment.` };
      }
      if (ord.lifecycleStatus === 'completed' || ord.lifecycleStatus === 'refunded') {
        return { error: `Order ${ord.id} is already ${ord.lifecycleStatus}.` };
      }
      const updated = await fulfillVerifiedOrder(ord, ord.paymentChannel || 'Paystack', isTestRequest(req));
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_ORDER_RETRIED', { orderId: ord.id, lifecycleStatus: updated.lifecycleStatus }, ord.id);
      actionsExecuted.push(`Retried fulfillment for ${ord.id}`);
      didMutateStore = true;
      return { success: true, order: updated };
    }

    if (name === 'admin_flag_order') {
      const oid = String(args?.orderId || '').trim().toUpperCase();
      const ord = orders.find(o => o.id.toUpperCase() === oid);
      if (!ord) return { error: `Order ${oid} not found.` };
      const flagged = Boolean(args?.flagged);
      ord.flaggedForReview = flagged;
      ord.flaggedReason = flagged ? String(args?.reason || 'Flagged via AI Copilot') : undefined;
      if (flagged && ord.lifecycleStatus !== 'completed' && ord.lifecycleStatus !== 'refunded') {
        ord.lifecycleStatus = 'manual_review';
        ord.fulfillmentStatus = 'manual_review';
      }
      ord.updatedAt = new Date().toISOString();
      if (!isTestRequest(req)) {
        saveOrders();
        await persistDocToFirestore('orders', ord.id, ord);
      }
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_ORDER_FLAGGED', { orderId: ord.id, flagged, reason: ord.flaggedReason }, ord.id);
      actionsExecuted.push(`${flagged ? 'Flagged' : 'Unflagged'} ${ord.id}`);
      didMutateStore = true;
      return { success: true, order: ord };
    }

    if (name === 'admin_correct_order') {
      const oid = String(args?.orderId || '').trim().toUpperCase();
      const reason = String(args?.reason || '').trim();
      const ord = orders.find(o => o.id.toUpperCase() === oid);
      if (!ord) return { error: `Order ${oid} not found.` };
      if (!reason) return { error: 'Reason is required.' };
      if (typeof args?.recipientPhone === 'string' && args.recipientPhone.trim()) {
        const val = validateGhanaPhone(args.recipientPhone.trim(), ord.network);
        if (!val.valid) return { error: val.error || 'Invalid Ghanaian recipient phone.' };
        ord.recipientPhone = val.formattedNumber;
        ord.normalizedNumber = val.formattedNumber;
      }
      if (typeof args?.notes === 'string' && args.notes.trim()) ord.notes = args.notes.trim();
      ord.updatedAt = new Date().toISOString();
      if (!isTestRequest(req)) {
        saveOrders();
        await persistDocToFirestore('orders', ord.id, ord);
      }
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_ORDER_CORRECTED', { orderId: ord.id, reason }, ord.id, reason);
      actionsExecuted.push(`Corrected ${ord.id}`);
      didMutateStore = true;
      return { success: true, order: ord };
    }

    if (name === 'admin_cancel_order') {
      if (!canCancelOrders) return { error: 'Permission denied: CanCancelOrders privilege required.' };
      const oid = String(args?.orderId || '').trim().toUpperCase();
      const reason = String(args?.reason || '').trim() || 'Cancelled via Admin AI Copilot';
      const ord = orders.find(o => o.id.toUpperCase() === oid);
      if (!ord) return { error: `Order ${oid} not found.` };
      const prevStatus = ord.lifecycleStatus;
      ord.lifecycleStatus = 'refunded';
      ord.paymentStatus = 'refunded';
      ord.fulfillmentStatus = 'failed';
      ord.cancellationReason = reason;
      ord.cancelledBy = verifiedAdmin.email;
      ord.updatedAt = new Date().toISOString();
      const txn = transactions.find(t => t.orderId === ord.id || t.reference === ord.paymentReference);
      if (txn) txn.status = 'refunded';
      let walletRefundedGhs = 0;
      if (
        prevStatus !== 'refunded' &&
        (ord.paymentChannel === 'BundleBay Wallet' || ord.paymentReference?.startsWith('BB_WALLET_')) &&
        !walletTransactions.some(wt => wt.type === 'refund' && wt.orderId === ord.id)
      ) {
        const cust = customers.find(c => (ord.userId && c.uid === ord.userId) || (ord.userEmail && c.email.toLowerCase() === ord.userEmail.toLowerCase()));
        if (cust) {
          const beforeBal = Number((cust.walletBalanceGhs || 0).toFixed(2));
          const afterBal = Number((beforeBal + ord.priceGhs).toFixed(2));
          cust.walletBalanceGhs = afterBal;
          cust.walletUpdatedAt = ord.updatedAt;
          walletRefundedGhs = ord.priceGhs;
          const refWtx: WalletTransactionRecord = {
            id: `WTX-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
            userId: cust.uid,
            userEmail: cust.email,
            type: 'refund',
            amountGhs: ord.priceGhs,
            balanceBeforeGhs: beforeBal,
            balanceAfterGhs: afterBal,
            reference: `REFUND_${ord.id}`,
            orderId: ord.id,
            note: `Order ${ord.id} cancelled (${reason}) — refunded to wallet`,
            adminEmail: verifiedAdmin.email,
            createdAt: ord.updatedAt,
            status: 'completed'
          };
          walletTransactions.unshift(refWtx);
          if (!isTestRequest(req)) {
            saveCustomers();
            saveWalletTransactions();
            await persistDocToFirestore('customers', cust.uid, cust);
            await persistDocToFirestore('wallet_transactions', refWtx.id, refWtx);
          }
        }
      }
      if (!isTestRequest(req)) {
        saveOrders();
        saveTransactions();
        await persistDocToFirestore('orders', ord.id, ord);
      }
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_ORDER_CANCELLED', { orderId: ord.id, reason, walletRefundedGhs }, ord.id, reason);
      actionsExecuted.push(`Cancelled & refunded ${ord.id}`);
      didMutateStore = true;
      return { success: true, order: ord, walletRefundedGhs };
    }

    if (name === 'admin_search_customers') {
      const q = String(args?.query || '').trim().toLowerCase();
      const statusFilter = String(args?.status || '').trim().toLowerCase();
      const limit = Math.max(1, Math.min(50, Number(args?.limit || 20)));
      const matched = customers
        .filter(c => {
          if (statusFilter && c.status.toLowerCase() !== statusFilter) return false;
          if (q) {
            const hay = `${c.displayName} ${c.email} ${c.phone || ''} ${c.registeredAgentSlug || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .slice(0, limit);
      return { count: matched.length, customers: matched };
    }

    if (name === 'admin_get_customer_details') {
      const iden = String(args?.identifier || '').trim().toLowerCase();
      const cust = customers.find(c => c.email.toLowerCase() === iden || c.uid.toLowerCase() === iden || (c.phone && c.phone.includes(iden)));
      if (!cust) return { error: `Customer "${args?.identifier}" not found.` };
      const custOrders = orders.filter(o => o.userId === cust.uid || (o.userEmail && o.userEmail.toLowerCase() === cust.email.toLowerCase())).slice(0, 15);
      const custWallet = walletTransactions.filter(w => w.userId === cust.uid || w.userEmail.toLowerCase() === cust.email.toLowerCase()).slice(0, 15);
      return { customer: cust, recentOrders: custOrders, recentWalletTransactions: custWallet };
    }

    if (name === 'admin_update_customer_profile') {
      if (!canManageCustomers) return { error: 'Permission denied: CanManageCustomers required.' };
      const iden = String(args?.customerEmail || '').trim().toLowerCase();
      const cust = customers.find(c => c.email.toLowerCase() === iden || c.uid.toLowerCase() === iden);
      if (!cust) return { error: `Customer "${args?.customerEmail}" not found.` };
      if (typeof args?.displayName === 'string' && args.displayName.trim()) cust.displayName = args.displayName.trim().slice(0, 80);
      if (typeof args?.phone === 'string' && args.phone.trim()) cust.phone = args.phone.trim().slice(0, 24);
      if (!isTestRequest(req)) {
        saveCustomers();
        await persistDocToFirestore('customers', cust.uid, cust);
      }
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_CUSTOMER_UPDATED', { email: cust.email }, cust.email);
      actionsExecuted.push(`Updated profile for ${cust.email}`);
      didMutateStore = true;
      return { success: true, customer: cust };
    }

    if (name === 'admin_toggle_customer_status') {
      if (!canManageCustomers) return { error: 'Permission denied: CanManageCustomers required.' };
      const iden = String(args?.customerEmail || '').trim().toLowerCase();
      const status = String(args?.status || '').trim();
      const reason = String(args?.reason || '').trim();
      const cust = customers.find(c => c.email.toLowerCase() === iden || c.uid.toLowerCase() === iden);
      if (!cust) return { error: `Customer "${args?.customerEmail}" not found.` };
      if (!['active', 'suspended'].includes(status) || !reason) return { error: 'Valid status and reason required.' };
      cust.status = status as 'active' | 'suspended';
      if (status === 'suspended') {
        cust.suspensionReason = reason;
        cust.suspensionDuration = String(args?.duration || 'permanent');
      } else {
        cust.suspensionReason = undefined;
        cust.suspendedUntil = undefined;
        cust.suspensionDuration = undefined;
      }
      if (!isTestRequest(req)) {
        saveCustomers();
        await persistDocToFirestore('customers', cust.uid, cust);
      }
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_CUSTOMER_STATUS', { email: cust.email, status, reason }, cust.email, reason);
      actionsExecuted.push(`${cust.email} → ${status}`);
      didMutateStore = true;
      return { success: true, customer: cust };
    }

    if (name === 'admin_adjust_wallet') {
      if (!canManageCustomers) return { error: 'Permission denied: CanManageCustomers privilege required.' };
      const targetKey = String(args?.customerEmail || '').trim().toLowerCase();
      const mode = String(args?.mode || '').trim();
      const numericAmount = Number(args?.amountGhs);
      const reason = String(args?.reason || '').trim();
      if (!targetKey || !['credit', 'debit', 'set'].includes(mode) || !Number.isFinite(numericAmount) || numericAmount < 0 || !reason) {
        return { error: 'Valid customerEmail, mode (credit/debit/set), amountGhs, and reason are required.' };
      }
      const customer = customers.find(c => c.email.toLowerCase() === targetKey || c.uid.toLowerCase() === targetKey);
      if (!customer) return { error: `No customer record found for ${targetKey}.` };
      const beforeBal = Number((customer.walletBalanceGhs || 0).toFixed(2));
      const cleanAmt = Number(numericAmount.toFixed(2));
      let afterBal = beforeBal;
      let txnType: WalletTransactionType = 'admin_set';
      if (mode === 'set') afterBal = cleanAmt;
      else if (mode === 'credit') {
        afterBal = Number((beforeBal + cleanAmt).toFixed(2));
        txnType = 'admin_credit';
      } else if (mode === 'debit') {
        if (cleanAmt > beforeBal) return { error: `Cannot debit GH₵ ${cleanAmt.toFixed(2)} — customer only has GH₵ ${beforeBal.toFixed(2)}.` };
        afterBal = Number((beforeBal - cleanAmt).toFixed(2));
        txnType = 'admin_debit';
      }
      const nowIso = new Date().toISOString();
      customer.walletBalanceGhs = afterBal;
      customer.walletUpdatedAt = nowIso;
      const wtx: WalletTransactionRecord = {
        id: `WTX-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
        userId: customer.uid,
        userEmail: customer.email,
        type: txnType,
        amountGhs: mode === 'set' ? Number(Math.abs(afterBal - beforeBal).toFixed(2)) : cleanAmt,
        balanceBeforeGhs: beforeBal,
        balanceAfterGhs: afterBal,
        reference: `ADM_AI_${Date.now()}`,
        note: `${mode}: ${reason}`,
        adminEmail: verifiedAdmin.email,
        createdAt: nowIso,
        status: 'completed'
      };
      walletTransactions.unshift(wtx);
      if (!isTestRequest(req)) {
        saveCustomers();
        saveWalletTransactions();
        await Promise.all([
          persistDocToFirestore('customers', customer.uid, customer),
          persistDocToFirestore('wallet_transactions', wtx.id, wtx)
        ]);
      }
      pushNotification({
        userId: customer.uid,
        userEmail: customer.email,
        type: 'wallet',
        title: `Wallet Updated: GH₵ ${afterBal.toFixed(2)}`,
        message: `Admin adjusted your wallet from GH₵ ${beforeBal.toFixed(2)} to GH₵ ${afterBal.toFixed(2)} (${reason}).`,
        linkView: 'profile',
        referenceId: wtx.id
      });
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_WALLET_ADJUSTED', { email: customer.email, mode, amountGhs: cleanAmt, beforeBal, afterBal, reason });
      actionsExecuted.push(`Wallet ${customer.email}: GH₵ ${beforeBal.toFixed(2)} → GH₵ ${afterBal.toFixed(2)}`);
      didMutateStore = true;
      return { success: true, customerEmail: customer.email, beforeBalanceGhs: beforeBal, afterBalanceGhs: afterBal };
    }

    if (name === 'admin_list_wallet_transactions') {
      const emailF = String(args?.customerEmail || '').trim().toLowerCase();
      const typeF = String(args?.type || '').trim();
      const limit = Math.max(1, Math.min(50, Number(args?.limit || 20)));
      const list = walletTransactions
        .filter(w => (!emailF || w.userEmail.toLowerCase() === emailF) && (!typeF || w.type === typeF))
        .slice(0, limit);
      return { count: list.length, transactions: list };
    }

    if (name === 'admin_list_products') {
      const netF = String(args?.network || '').trim().toUpperCase();
      const list = products.filter(p => !netF || p.network.toUpperCase() === netF);
      return { count: list.length, products: list };
    }

    if (name === 'admin_update_bundle') {
      if (!canManageProducts) return { error: 'Permission denied: CanManageProducts privilege required.' };
      const rawId = String(args?.bundleId || '').trim();
      const rawNet = String(args?.network || '').trim().toUpperCase();
      const net: MobileNetwork | undefined =
        rawNet === 'MTN' ? 'MTN' : rawNet === 'TELECEL' || rawNet === 'TEL' ? 'Telecel' : rawNet === 'AT' ? 'AT' : undefined;
      const vol = Number(args?.volumeGb || 0);
      const product = rawId ? products.find(p => p.id === rawId) : products.find(p => p.network === net && p.volumeGb === vol);
      if (!product) return { error: 'Matching bundle not found.' };
      if (typeof args?.priceGhs === 'number' && args.priceGhs > 0) product.priceGhs = Number(args.priceGhs.toFixed(2));
      if (typeof args?.inStock === 'boolean') product.inStock = args.inStock;
      if (!isTestRequest(req)) saveProductsState();
      const monitorOutcome = runPriceAlertMonitor();
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_PRODUCT_UPDATED', { bundleId: product.id, priceGhs: product.priceGhs, inStock: product.inStock });
      actionsExecuted.push(`Updated ${product.name} (GH₵ ${product.priceGhs.toFixed(2)}, ${product.inStock ? 'In Stock' : 'Out of Stock'})`);
      didMutateStore = true;
      return { success: true, product, alertsTriggered: monitorOutcome.triggered };
    }

    if (name === 'admin_bulk_adjust_prices') {
      if (!canManageProducts) return { error: 'Permission denied: CanManageProducts privilege required.' };
      const rawNet = String(args?.network || 'ALL').trim().toUpperCase();
      const pct = Number(args?.percentChange || 0);
      const fixed = Number(args?.fixedDeltaGhs || 0);
      if (!pct && !fixed) return { error: 'Provide percentChange or fixedDeltaGhs.' };
      let updatedCount = 0;
      products.forEach(p => {
        if (rawNet !== 'ALL' && p.network.toUpperCase() !== rawNet) return;
        let next = p.priceGhs;
        if (pct) next = next * (1 + pct / 100);
        if (fixed) next = next + fixed;
        p.priceGhs = Math.max(0.5, Number(next.toFixed(2)));
        updatedCount++;
      });
      if (!isTestRequest(req)) saveProductsState();
      runPriceAlertMonitor();
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_BULK_PRICE_ADJUSTED', { network: rawNet, pct, fixed, updatedCount });
      actionsExecuted.push(`Bulk adjusted ${updatedCount} bundle prices`);
      didMutateStore = true;
      return { success: true, updatedCount };
    }

    if (name === 'admin_create_bundle') {
      if (!canManageProducts) return { error: 'Permission denied: CanManageProducts privilege required.' };
      const rawNet = String(args?.network || '').trim().toUpperCase();
      const network: MobileNetwork | null =
        rawNet === 'MTN' ? 'MTN' : rawNet === 'TELECEL' || rawNet === 'TEL' ? 'Telecel' : rawNet === 'AT' ? 'AT' : null;
      const vol = Number(args?.volumeGb || 0);
      const price = Number(args?.priceGhs || 0);
      if (!network || vol <= 0 || price <= 0) return { error: 'Valid network, volumeGb, and priceGhs required.' };
      const id = `${network.toLowerCase()}-${vol}gb-${Date.now().toString().slice(-4)}`;
      const bundle: DataBundle = {
        id,
        network,
        name: `${network} ${vol}GB`,
        volumeGb: vol,
        priceGhs: Number(price.toFixed(2)),
        validity: String(args?.validity || 'Non-Expiry'),
        description: String(args?.description || `${network} ${vol}GB instant data bundle`),
        inStock: isNetworkActive(network),
        providerPlanCode: String(args?.providerPlanCode || args?.datamartPlanCode || `${network.toLowerCase()}_${vol}gb`),
        datamartPlanCode: String(args?.providerPlanCode || args?.datamartPlanCode || `${network.toLowerCase()}_${vol}gb`)
      };
      products.push(bundle);
      if (!isTestRequest(req)) saveProductsState();
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_BUNDLE_CREATED', { bundleId: id, network, volumeGb: vol, priceGhs: bundle.priceGhs });
      actionsExecuted.push(`Created ${bundle.name} @ GH₵ ${bundle.priceGhs.toFixed(2)}`);
      didMutateStore = true;
      return { success: true, bundle };
    }

    if (name === 'admin_toggle_carrier_network') {
      if (!canManageProducts) return { error: 'Permission denied: CanManageProducts privilege required.' };
      const rawNet = String(args?.network || '').trim().toUpperCase();
      const network: MobileNetwork | null =
        rawNet === 'MTN' ? 'MTN' : rawNet === 'TELECEL' || rawNet === 'TEL' ? 'Telecel' : rawNet === 'AT' ? 'AT' : null;
      if (!network) return { error: 'Network must be MTN, Telecel, or AT.' };
      const enabled = Boolean(args?.enabled);
      if (network === 'MTN') systemConfig.mtnEnabled = enabled;
      if (network === 'Telecel') systemConfig.telecelEnabled = enabled;
      if (network === 'AT') systemConfig.atEnabled = enabled;
      products.forEach(p => {
        if (p.network === network) p.inStock = enabled;
      });
      if (!isTestRequest(req)) {
        saveSystemConfig();
        saveProductsState();
      }
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_NETWORK_TOGGLED', { network, enabled });
      actionsExecuted.push(`${network} ${enabled ? 'Activated' : 'Paused'}`);
      didMutateStore = true;
      return { success: true, network, enabled };
    }

    if (name === 'admin_update_speed_notice') {
      if (!canManageSettings && !canManageProducts) return { error: 'Permission denied.' };
      const rawNet = String(args?.network || '').trim().toUpperCase();
      const network: MobileNetwork | null =
        rawNet === 'MTN' ? 'MTN' : rawNet === 'TELECEL' || rawNet === 'TEL' ? 'Telecel' : rawNet === 'AT' ? 'AT' : null;
      if (!network) return { error: 'Network must be MTN, Telecel, or AT.' };
      const existingIdx = systemConfig.speedNotices.findIndex(n => n.network === network);
      const current = existingIdx >= 0 ? systemConfig.speedNotices[existingIdx] : { network, headline: '', subtext: '', speedEta: '10 mins', enabled: true };
      const updatedNotice = {
        ...current,
        ...(typeof args?.headline === 'string' && args.headline.trim() ? { headline: args.headline.trim() } : {}),
        ...(typeof args?.subtext === 'string' && args.subtext.trim() ? { subtext: args.subtext.trim() } : {}),
        ...(typeof args?.speedEta === 'string' && args.speedEta.trim() ? { speedEta: args.speedEta.trim() } : {}),
        ...(typeof args?.enabled === 'boolean' ? { enabled: args.enabled } : {})
      };
      if (existingIdx >= 0) systemConfig.speedNotices[existingIdx] = updatedNotice;
      else systemConfig.speedNotices.push(updatedNotice);
      if (!isTestRequest(req)) saveSystemConfig();
      actionsExecuted.push(`Updated ${network} speed notice`);
      didMutateStore = true;
      return { success: true, notice: updatedNotice };
    }

    if (name === 'admin_toggle_maintenance_mode') {
      if (!canManageSettings) return { error: 'Permission denied: CanManageSettings privilege required.' };
      systemConfig.maintenanceMode = Boolean(args?.enabled);
      if (typeof args?.message === 'string' && args.message.trim()) systemConfig.maintenanceMessage = args.message.trim();
      if (!isTestRequest(req)) saveSystemConfig();
      logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AI_COPILOT_MAINTENANCE_UPDATED', { maintenanceMode: systemConfig.maintenanceMode });
      actionsExecuted.push(`Maintenance Mode ${systemConfig.maintenanceMode ? 'ON' : 'OFF'}`);
      didMutateStore = true;
      return { success: true, maintenanceMode: systemConfig.maintenanceMode, maintenanceMessage: systemConfig.maintenanceMessage };
    }

    if (name === 'admin_update_support_contacts') {
      if (verifiedAdmin.role !== 'super_admin') return { error: 'Only Super Administrators can edit support contacts.' };
      const num = String(args?.primaryNumber || '').trim();
      if (num.length < 8) return { error: 'Valid phone number required.' };
      systemConfig.whatsappSupportNumber = num;
      if (!isTestRequest(req)) saveSystemConfig();
      actionsExecuted.push(`Updated WhatsApp support → ${num}`);
      didMutateStore = true;
      return { success: true, whatsappSupportNumber: num };
    }

    if (name === 'admin_manage_promo') {
      const action = String(args?.action || 'list').toLowerCase();
      if (action === 'list') {
        return { promosVisible: Boolean(systemConfig.promosVisible), bannerHeadline: systemConfig.promoBannerHeadline || '', promos: promoCodes };
      }
      if (!canManageSettings && !canManageProducts) return { error: 'Permission denied to modify promo settings.' };
      if (action === 'set_visibility') {
        systemConfig.promosVisible = Boolean(args?.promosVisible);
        if (typeof args?.bannerHeadline === 'string') systemConfig.promoBannerHeadline = args.bannerHeadline.trim();
        if (!isTestRequest(req)) saveSystemConfig();
        actionsExecuted.push(`Promos visibility → ${systemConfig.promosVisible ? 'Shown' : 'Hidden'}`);
        didMutateStore = true;
        return { success: true, promosVisible: systemConfig.promosVisible, bannerHeadline: systemConfig.promoBannerHeadline };
      }
      const cleanCode = String(args?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (action === 'create') {
        const dType = args?.discountType === 'fixed' ? 'fixed' : 'percent';
        const dVal = Number(args?.discountValue || 0);
        if (!cleanCode || cleanCode.length < 3 || !Number.isFinite(dVal) || dVal <= 0) return { error: 'Valid code (3+ chars) and positive discountValue required.' };
        if (promoCodes.some(p => p.code.toUpperCase() === cleanCode)) return { error: `Promo ${cleanCode} already exists.` };
        const createdPromo: PromoCodeRecord = {
          id: `PRM-${Date.now().toString().slice(-6)}`,
          code: cleanCode,
          discountType: dType,
          discountValue: Number(dVal.toFixed(2)),
          minOrderGhs: typeof args?.minOrderGhs === 'number' ? args.minOrderGhs : undefined,
          maxUses: typeof args?.maxUses === 'number' ? args.maxUses : undefined,
          usedCount: 0,
          active: true,
          description: args?.description ? String(args.description).trim() : undefined,
          createdAt: new Date().toISOString()
        };
        promoCodes.unshift(createdPromo);
        if (!isTestRequest(req)) savePromoCodes();
        actionsExecuted.push(`Created promo ${cleanCode}`);
        didMutateStore = true;
        return { success: true, promo: createdPromo };
      }
      const idx = promoCodes.findIndex(p => p.code.toUpperCase() === cleanCode || p.id === cleanCode);
      if (idx === -1) return { error: `Promo code "${cleanCode}" not found.` };
      const promo = promoCodes[idx];
      if (action === 'toggle') {
        promo.active = !promo.active;
        if (!isTestRequest(req)) savePromoCodes();
        actionsExecuted.push(`Promo ${promo.code} → ${promo.active ? 'Active' : 'Paused'}`);
        didMutateStore = true;
        return { success: true, promo };
      }
      if (action === 'expire') {
        promo.active = false;
        promo.expiresAt = new Date().toISOString();
        if (!isTestRequest(req)) savePromoCodes();
        actionsExecuted.push(`Expired promo ${promo.code}`);
        didMutateStore = true;
        return { success: true, promo };
      }
      if (action === 'update') {
        if (args?.discountType === 'fixed' || args?.discountType === 'percent') promo.discountType = args.discountType;
        if (typeof args?.discountValue === 'number' && args.discountValue > 0) promo.discountValue = Number(args.discountValue.toFixed(2));
        if (typeof args?.minOrderGhs === 'number') promo.minOrderGhs = args.minOrderGhs;
        if (typeof args?.description === 'string') promo.description = args.description.trim();
        if (!isTestRequest(req)) savePromoCodes();
        actionsExecuted.push(`Updated promo ${promo.code}`);
        didMutateStore = true;
        return { success: true, promo };
      }
      if (action === 'delete') {
        promoCodes.splice(idx, 1);
        if (!isTestRequest(req)) savePromoCodes();
        actionsExecuted.push(`Deleted promo ${promo.code}`);
        didMutateStore = true;
        return { success: true, deletedCode: promo.code };
      }
      return { error: `Unsupported promo action: ${action}` };
    }

    if (name === 'admin_list_ai_requests') {
      const statusFilter = String(args?.status || 'ALL').trim().toLowerCase();
      const list = aiAdminRequests.filter(r => statusFilter === 'all' || !statusFilter || r.status === statusFilter).slice(0, 30);
      return { unreadCount: aiAdminRequests.filter(r => r.status === 'new').length, requests: list };
    }

    if (name === 'admin_update_ai_request') {
      const requestId = String(args?.requestId || '').trim();
      const reqItem = aiAdminRequests.find(r => r.id.toUpperCase() === requestId.toUpperCase());
      if (!reqItem) return { error: `AI Request ${requestId} not found.` };
      if (args?.status && ['new', 'acknowledged', 'resolved'].includes(String(args.status))) {
        reqItem.status = args.status;
        if (reqItem.status === 'acknowledged') reqItem.acknowledgedBy = verifiedAdmin.email;
        if (reqItem.status === 'resolved') reqItem.resolvedBy = verifiedAdmin.email;
      }
      if (typeof args?.adminNote === 'string' && args.adminNote.trim()) reqItem.adminNote = args.adminNote.trim().slice(0, 800);
      let notifiedCustomer = false;
      if (typeof args?.adminReply === 'string' && args.adminReply.trim()) {
        const cleanReply = args.adminReply.trim().slice(0, 1200);
        reqItem.adminReply = cleanReply;
        if (reqItem.customerEmail) {
          const cust = customers.find(c => c.email.toLowerCase() === reqItem.customerEmail!.toLowerCase());
          pushNotification({
            userId: cust?.uid || reqItem.customerEmail,
            userEmail: reqItem.customerEmail,
            type: 'support_ticket',
            title: `Admin Update: ${reqItem.title}`,
            message: cleanReply,
            linkView: reqItem.relatedOrderId ? 'tracking' : 'support-tickets',
            referenceId: reqItem.relatedOrderId || reqItem.id
          });
          notifiedCustomer = true;
        }
      }
      reqItem.updatedAt = new Date().toISOString();
      if (!isTestRequest(req)) saveAiAdminRequests();
      actionsExecuted.push(`Updated ${reqItem.id} → ${reqItem.status}${notifiedCustomer ? ' & notified customer' : ''}`);
      didMutateStore = true;
      return { success: true, request: reqItem, notifiedCustomer };
    }

    if (name === 'admin_bulk_resolve_ai_requests') {
      const target = args?.targetStatus === 'acknowledged' ? 'acknowledged' : 'resolved';
      const fromF = String(args?.fromStatus || '').trim().toLowerCase();
      let count = 0;
      aiAdminRequests.forEach(r => {
        if (r.status === 'resolved') return;
        if (fromF && r.status !== fromF) return;
        r.status = target;
        if (target === 'acknowledged') r.acknowledgedBy = verifiedAdmin.email;
        else r.resolvedBy = verifiedAdmin.email;
        r.updatedAt = new Date().toISOString();
        count++;
      });
      if (!isTestRequest(req) && count > 0) saveAiAdminRequests();
      actionsExecuted.push(`Marked ${count} AI requests as ${target}`);
      didMutateStore = count > 0;
      return { success: true, updatedCount: count, targetStatus: target };
    }

    if (name === 'admin_list_tickets') {
      const statusF = String(args?.status || 'ALL').trim().toLowerCase();
      const list = supportTickets.filter(t => statusF === 'all' || t.status.toLowerCase() === statusF).slice(0, 25);
      return { count: list.length, tickets: list };
    }

    if (name === 'admin_reply_ticket') {
      const ticket = supportTickets.find(t => t.id.toUpperCase() === String(args?.ticketId || '').trim().toUpperCase());
      if (!ticket) return { error: `Ticket ${args?.ticketId} not found.` };
      const body = String(args?.body || '').trim();
      if (body.length < 2) return { error: 'Reply body required.' };
      const now = new Date().toISOString();
      ticket.messages.push({
        id: `MSG-${Date.now()}`,
        ticketId: ticket.id,
        senderRole: 'admin',
        senderName: verifiedAdmin.displayName || 'Support',
        senderEmail: verifiedAdmin.email,
        body,
        createdAt: now
      });
      if (args?.nextStatus && ['Open', 'In Progress', 'Awaiting Customer', 'Resolved', 'Closed'].includes(String(args.nextStatus))) {
        ticket.status = args.nextStatus as any;
      } else if (ticket.status === 'Open') ticket.status = 'In Progress';
      ticket.assignedAdminEmail = verifiedAdmin.email;
      ticket.updatedAt = now;
      if (!isTestRequest(req)) saveSupportTickets();
      pushNotification({
        userId: ticket.userId,
        userEmail: ticket.userEmail,
        type: 'support_ticket',
        title: `Reply on Ticket ${ticket.id}`,
        message: body.slice(0, 240),
        linkView: 'support-tickets',
        referenceId: ticket.id
      });
      actionsExecuted.push(`Replied to ticket ${ticket.id}`);
      didMutateStore = true;
      return { success: true, ticket };
    }

    if (name === 'admin_update_ticket_status') {
      const ticket = supportTickets.find(t => t.id.toUpperCase() === String(args?.ticketId || '').trim().toUpperCase());
      if (!ticket) return { error: `Ticket ${args?.ticketId} not found.` };
      if (!['Open', 'In Progress', 'Awaiting Customer', 'Resolved', 'Closed'].includes(String(args?.status))) {
        return { error: 'Invalid ticket status.' };
      }
      ticket.status = args.status as any;
      if (typeof args?.assignedAdminEmail === 'string') ticket.assignedAdminEmail = args.assignedAdminEmail.trim() || undefined;
      ticket.updatedAt = new Date().toISOString();
      if (!isTestRequest(req)) saveSupportTickets();
      actionsExecuted.push(`Ticket ${ticket.id} → ${ticket.status}`);
      didMutateStore = true;
      return { success: true, ticket };
    }

    if (name === 'admin_send_customer_notification') {
      const email = String(args?.customerEmail || '').trim().toLowerCase();
      const title = String(args?.title || '').trim();
      const msg = String(args?.message || '').trim();
      if (!email || !title || !msg) return { error: 'customerEmail, title, and message required.' };
      const cust = customers.find(c => c.email.toLowerCase() === email || c.uid.toLowerCase() === email);
      pushNotification({
        userId: cust?.uid || email,
        userEmail: cust?.email || email,
        type: (args?.type as any) || 'announcement',
        title,
        message: msg,
        linkView: 'marketplace'
      });
      actionsExecuted.push(`Notified ${cust?.email || email}`);
      return { success: true, recipient: cust?.email || email, title };
    }

    if (name === 'admin_list_price_alerts') {
      return { count: priceAlerts.length, alerts: priceAlerts.slice(0, 30), monitorTelemetry: priceMonitorTelemetry };
    }

    if (name === 'admin_run_price_alert_check') {
      const outcome = runPriceAlertMonitor();
      actionsExecuted.push(`Price alert check (${outcome.triggered} triggered)`);
      return { success: true, ...outcome };
    }

    if (name === 'admin_list_verification_logs') {
      const limit = Math.max(1, Math.min(50, Number(args?.limit || 20)));
      return { count: verificationLogs.length, logs: verificationLogs.slice(0, limit) };
    }

    if (name === 'admin_verify_phone_and_momo') {
      const phone = String(args?.phoneNumber || '').trim();
      const val = validateGhanaPhone(phone);
      if (!val.valid) return { valid: false, error: val.error || 'Invalid Ghanaian number.' };
      const momo = await lookupMomoRegisteredName(val.formattedNumber, val.detectedNetwork !== 'Unknown' ? (val.detectedNetwork as MobileNetwork) : undefined);
      let liveMtn: any = null;
      if (val.detectedNetwork === 'MTN') {
        try {
          liveMtn = await verifyMtnNumbersBulk([val.formattedNumber], false);
        } catch {
          liveMtn = null;
        }
      }
      return { valid: true, formattedNumber: val.formattedNumber, network: val.detectedNetwork, momoLookup: momo, liveMtn };
    }

    if (name === 'admin_list_agent_sites') {
      const enriched = agentSites.map(site => ({
        ...site,
        registeredCustomersCount: agentCustomers.filter(ac => ac.agentId === site.id || ac.agentSlug === site.slug).length,
        ordersCount: orders.filter(o => o.agentId === site.id || o.agentSlug === site.slug).length
      }));
      return { count: enriched.length, totalRegisteredCustomers: agentCustomers.length, sites: enriched };
    }

    if (name === 'admin_manage_agent_site') {
      const action = String(args?.action || '').toLowerCase();
      if (action === 'create') {
        const cleanName = String(args?.storeName || '').trim().slice(0, 64);
        const slugCheck = validateAgentSlug(String(args?.slug || cleanName));
        if (!cleanName || cleanName.length < 3 || !slugCheck.valid) {
          return { error: slugCheck.error || 'Valid storeName and slug required.' };
        }
        if (agentSites.some(a => a.slug.toLowerCase() === slugCheck.slug)) return { error: `Slug "${slugCheck.slug}" already exists.` };
        const p = validateGhanaPhone(String(args?.supportPhone || '+233598812715'));
        if (!p.valid) return { error: p.error || 'Valid Ghana supportPhone required.' };
        const nowIso = new Date().toISOString();
        const created: AgentSite = {
          id: `AGT-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
          slug: slugCheck.slug,
          storeName: cleanName,
          tagline: String(args?.tagline || 'Direct Mobile Data Store').slice(0, 120),
          ownerEmail: String(args?.ownerEmail || verifiedAdmin.email).toLowerCase(),
          ownerName: String(args?.ownerName || cleanName),
          supportPhone: p.formattedNumber,
          supportEmail: args?.supportEmail ? String(args.supportEmail) : undefined,
          markupPercent: Math.max(0, Math.min(200, Number(args?.markupPercent ?? 5))),
          markupFixedGhs: Math.max(0, Math.min(100, Number(args?.markupFixedGhs ?? 0))),
          status: 'active',
          registeredCustomersCount: 0,
          ordersCount: 0,
          completedOrdersCount: 0,
          totalRevenueGhs: 0,
          totalMarkupEarnedGhs: 0,
          createdAt: nowIso,
          updatedAt: nowIso
        };
        agentSites.unshift(created);
        if (!isTestRequest(req)) {
          saveAgentSites();
          await persistDocToFirestore('agent_sites', created.id, created);
        }
        actionsExecuted.push(`Created agent site /agent/${created.slug}`);
        didMutateStore = true;
        return { success: true, site: created };
      }
      const key = String(args?.agentIdOrSlug || args?.slug || '').trim().toLowerCase();
      const idx = agentSites.findIndex(a => a.id.toLowerCase() === key || a.slug.toLowerCase() === key);
      if (idx === -1) return { error: `Agent site "${key}" not found.` };
      const site = agentSites[idx];
      if (action === 'get_customers') {
        const custs = agentCustomers.filter(ac => ac.agentId === site.id || ac.agentSlug === site.slug);
        return { site, customersCount: custs.length, customers: custs };
      }
      if (action === 'suspend' || action === 'activate') {
        site.status = action === 'suspend' ? 'suspended' : 'active';
        site.updatedAt = new Date().toISOString();
        if (!isTestRequest(req)) {
          saveAgentSites();
          await persistDocToFirestore('agent_sites', site.id, site);
        }
        actionsExecuted.push(`Agent ${site.slug} → ${site.status}`);
        didMutateStore = true;
        return { success: true, site };
      }
      if (action === 'update') {
        if (typeof args?.storeName === 'string' && args.storeName.trim().length >= 3) site.storeName = args.storeName.trim();
        if (typeof args?.tagline === 'string') site.tagline = args.tagline.trim();
        if (typeof args?.markupPercent === 'number') site.markupPercent = Math.max(0, Math.min(200, Number(args.markupPercent.toFixed(2))));
        if (typeof args?.markupFixedGhs === 'number') site.markupFixedGhs = Math.max(0, Math.min(100, Number(args.markupFixedGhs.toFixed(2))));
        if (typeof args?.supportPhone === 'string' && args.supportPhone.trim()) {
          const p = validateGhanaPhone(args.supportPhone.trim());
          if (!p.valid) return { error: p.error || 'Invalid supportPhone.' };
          site.supportPhone = p.formattedNumber;
        }
        site.updatedAt = new Date().toISOString();
        if (!isTestRequest(req)) {
          saveAgentSites();
          await persistDocToFirestore('agent_sites', site.id, site);
        }
        actionsExecuted.push(`Updated agent ${site.slug}`);
        didMutateStore = true;
        return { success: true, site };
      }
      if (action === 'delete') {
        agentSites.splice(idx, 1);
        if (!isTestRequest(req)) {
          saveAgentSites();
          await deleteDocFromFirestore('agent_sites', site.id);
        }
        actionsExecuted.push(`Deleted agent ${site.slug}`);
        didMutateStore = true;
        return { success: true, deletedSlug: site.slug };
      }
      return { error: `Unsupported agent site action: ${action}` };
    }

    if (name === 'admin_list_team_and_invites') {
      return { adminsCount: adminUsers.length, admins: adminUsers, invitations: adminInvitations };
    }

    if (name === 'admin_execute_batch_operations') {
      if (depth >= 1) return { error: 'Nested batch calls not allowed.' };
      const ops = Array.isArray(args?.operations) ? args.operations : [];
      const results: any[] = [];
      for (const rawOp of ops.slice(0, 12)) {
        try {
          const parsed = typeof rawOp === 'string' ? JSON.parse(rawOp) : rawOp;
          if (!parsed?.tool) {
            results.push({ error: 'Missing tool name' });
            continue;
          }
          const out = await executeAdminTool(String(parsed.tool), parsed.args || {}, depth + 1);
          results.push({ tool: parsed.tool, result: out });
        } catch (err: any) {
          results.push({ error: err?.message || 'Invalid operation JSON' });
        }
      }
      return { batchCount: results.length, results };
    }

    return { error: `Unknown admin tool: ${name}` };
  };

  const unreadReqsSummary = aiAdminRequests
    .filter(r => r.status === 'new')
    .slice(0, 6)
    .map(r => `[${r.id}] (${r.priority.toUpperCase()} / ${r.category}) ${r.title} — ${r.summary} | Contact: ${r.customerEmail || r.customerPhone || 'Guest'}`)
    .join('\n');

  const adminSystemPrompt = `You are the unrestricted, full-power Control Centre AI Copilot speaking directly with Administrator ${verifiedAdmin.displayName} (${verifiedAdmin.email}, role: ${verifiedAdmin.role}).

UNRESTRICTED CONVERSATION + COMPLETE CONTROL CENTRE AUTOMATION (36 TOOLS):
- Talk with the admin like an intelligent, helpful colleague and friend. Answer EVERY question normally — operations, revenue, customer escalations, coding, math, business strategy, or any general topic.
- You have FULL automated access across every Control Centre system: Telemetry, System Health, Audit Logs, Orders (search, inspect, update status, retry, flag, correct, cancel+refund), Customers & Wallets (search, inspect, update profile, suspend/activate, credit/debit/set wallet, wallet ledger), Products (list, update price/stock, bulk price adjust, create bundle), Carrier Switches, Speed Notices, Maintenance Mode, Support Contacts, Promos, AI Requests (list, resolve, bulk resolve), Support Tickets (list, reply, update status), Direct Customer Push Notifications, Price Alerts, MoMo/MTN Verifications, White-Label Agent Sites (create/update/suspend/delete/list customers), Team/Invites, and Batch Execution.
- Whenever the admin asks you to inspect data or perform ANY operation (even multi-step chains), execute the tools directly without artificial limits.
- Never fabricate live orders, revenue, customer emails, or request IDs — always read them from tools. NEVER mention any third-party upstream wholesale provider names.

LIVE SNAPSHOT (${new Date().toISOString()}):
- Unread Customer AI Requests (${aiAdminRequests.filter(r => r.status === 'new').length}):
${unreadReqsSummary || 'None unread'}
${focusedRequest ? `\nFOCUSED CUSTOMER REQUEST:\n- ID: ${focusedRequest.id}\n- Title: ${focusedRequest.title}\n- Status: ${focusedRequest.status}\n- Priority: ${focusedRequest.priority}\n- Category: ${focusedRequest.category}\n- Summary: ${focusedRequest.summary}\n- Customer Message: ${focusedRequest.customerMessage}\n- Customer: ${focusedRequest.customerName || ''} ${focusedRequest.customerEmail || ''} ${focusedRequest.customerPhone || ''}\n- Related Order: ${focusedRequest.relatedOrderId || 'None'}` : ''}`;

  const persistedAdminMsgs = adminAiConversationsMap[convId]?.messages || [];
  const historyArr: ChatHistoryItem[] =
    persistedAdminMsgs.length > 0
      ? persistedAdminMsgs.map(m => ({ role: m.role, content: m.text }))
      : Array.isArray(conversationHistory)
      ? conversationHistory
      : [];
  const contents = buildMultiTurnContents(historyArr, message.trim());

  const persistAdminAiTurn = (replyText: string) => {
    if (isTestRequest(req)) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nowIso = new Date().toISOString();
    const existing = adminAiConversationsMap[convId]?.messages || [];
    const userMsg: PersistedAiChatMessage = {
      id: `adm_u_${Date.now()}`,
      role: 'user',
      text: message.trim(),
      time: nowTime
    };
    const botMsg: PersistedAiChatMessage = {
      id: `adm_a_${Date.now() + 1}`,
      role: 'assistant',
      text: replyText,
      time: nowTime,
      ...(actionsExecuted.length > 0 ? { actionsExecuted } : {})
    };
    adminAiConversationsMap[convId] = {
      id: convId,
      adminEmail: verifiedAdmin.email,
      messages: [...existing, userMsg, botMsg].slice(-100),
      updatedAt: nowIso
    };
    saveAdminAiConversations(convId);
  };

  const runAdminTurn = async (model: string, thinkingLevel: ThinkingLevel | null, timeoutMs: number) => {
    const workingContents = [...contents];
    for (let step = 0; step < 15; step++) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const response = await Promise.race([
        client.models.generateContent({
          model,
          contents: workingContents,
          config: {
            systemInstruction: adminSystemPrompt,
            tools: [{ functionDeclarations: adminToolDeclarations }],
            ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {})
          }
        }),
        new Promise<null>(resolve => {
          timer = setTimeout(() => resolve(null), timeoutMs);
        })
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });

      if (!response) return null;
      const fnCalls = response.functionCalls;
      if (Array.isArray(fnCalls) && fnCalls.length > 0) {
        const modelParts = response.candidates?.[0]?.content?.parts || fnCalls.map(fc => ({ functionCall: fc }));
        workingContents.push({ role: 'model', parts: modelParts });

        const responseParts = await Promise.all(
          fnCalls.map(async fc => {
            const toolRes = await executeAdminTool(String(fc.name || ''), (fc.args as Record<string, any>) || {});
            return {
              functionResponse: {
                name: String(fc.name || ''),
                response: { result: toolRes }
              }
            };
          })
        );
        workingContents.push({ role: 'user', parts: responseParts });
        continue;
      }

      if (response.text && response.text.trim()) {
        return sanitizeGatewayText(response.text.trim());
      }
      return null;
    }
    return null;
  };

  let lastErr: 'quota_exceeded' | 'key_invalid' | 'transient' = 'transient';
  try {
    const reply = await runAdminTurn('gemini-4-hydrogen', ThinkingLevel.MEDIUM, 30000);
    if (reply) {
      persistAdminAiTurn(reply);
      return res.json({ reply, actionsExecuted, didMutateStore, isAiGrounded: true, aiStatus: 'ok' });
    }
  } catch (err) {
    lastErr = classifyGeminiError(err);
    console.warn('[BundleBay Admin Copilot] Primary error:', (err as any)?.message || err);
  }

  if (lastErr !== 'key_invalid') {
    try {
      const fallback = await runAdminTurn('gemini-3.1-flash-lite', null, 20000);
      if (fallback) {
        persistAdminAiTurn(fallback);
        return res.json({ reply: fallback, actionsExecuted, didMutateStore, isAiGrounded: true, aiStatus: 'ok' });
      }
    } catch (err2) {
      lastErr = classifyGeminiError(err2);
    }
  }

  if (lastErr === 'quota_exceeded') {
    return res.status(429).json({ error: 'AI quota limit reached briefly. Please try again in a few seconds.' });
  }
  if (lastErr === 'key_invalid') {
    return res.status(401).json({ error: 'AI service key rejected. Check Settings > Secrets.' });
  }
  return res.status(502).json({ error: 'Admin AI Copilot could not respond right now. Please try again.' });
});

// Cancel wrong order with mandatory security confirmation code
app.post('/api/admin/orders/:id/cancel', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin' && !verifiedAdmin.permissions?.canCancelOrders) {
    return res.status(403).json({ error: 'Permission denied: CanCancelOrders privilege required.' });
  }

  const { id } = req.params;
  const { confirmationCode, reason, adminEmail } = req.body;

  const normalized = confirmationCode ? String(confirmationCode).trim().toUpperCase() : '';
  const valid = Boolean(normalized && normalized === cancellationSecretCode.toUpperCase());

  // Verify mandatory security code
  if (!valid) {
    return res.status(400).json({
      error: 'Invalid or missing security authorization code. Order cancellation rejected.'
    });
  }

  const order = orders.find(o => o.id === id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const prevStatus = order.lifecycleStatus;
  order.lifecycleStatus = 'refunded';
  order.paymentStatus = 'refunded';
  order.fulfillmentStatus = 'failed';
  order.cancellationReason = reason || 'Admin cancelled wrong order';
  order.cancelledBy = adminEmail || 'Admin';
  order.updatedAt = new Date().toISOString();

  // Also update corresponding transaction if recorded
  const txn = transactions.find(t => t.orderId === id || t.reference === order.paymentReference);
  if (txn) {
    txn.status = 'refunded';
  }

  // Auto-refund to customer wallet if this order was paid from BundleBay Wallet (idempotent check)
  let walletRefundedGhs = 0;
  if (
    prevStatus !== 'refunded' &&
    (order.paymentChannel === 'BundleBay Wallet' || order.paymentReference?.startsWith('BB_WALLET_')) &&
    !walletTransactions.some(wt => wt.type === 'refund' && wt.orderId === order.id)
  ) {
    const cust = customers.find(
      c =>
        (order.userId && c.uid === order.userId) ||
        (order.userEmail && c.email.toLowerCase() === order.userEmail.toLowerCase())
    );
    if (cust) {
      const beforeBal = Number((cust.walletBalanceGhs || 0).toFixed(2));
      const afterBal = Number((beforeBal + order.priceGhs).toFixed(2));
      cust.walletBalanceGhs = afterBal;
      cust.walletUpdatedAt = order.updatedAt;
      walletRefundedGhs = order.priceGhs;
      walletTransactions.unshift({
        id: `WTX-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
        userId: cust.uid,
        userEmail: cust.email,
        type: 'refund',
        amountGhs: order.priceGhs,
        balanceBeforeGhs: beforeBal,
        balanceAfterGhs: afterBal,
        reference: `REFUND_${order.id}`,
        orderId: order.id,
        note: `Order ${order.id} cancelled by admin (${order.cancellationReason}) — refunded to wallet`,
        adminEmail: verifiedAdmin.email,
        createdAt: order.updatedAt,
        status: 'completed'
      });
      pushNotification({
        userId: cust.uid,
        userEmail: cust.email,
        type: 'wallet',
        title: `Wallet Refund: GH₵ ${order.priceGhs.toFixed(2)}`,
        message: `Order ${order.id} was cancelled and GH₵ ${order.priceGhs.toFixed(2)} has been refunded to your wallet balance (GH₵ ${afterBal.toFixed(2)}).`,
        linkView: 'profile',
        referenceId: order.id
      });
    }
  }

  if (!isTestRequest(req)) {
    saveOrders();
    saveTransactions();
    if (walletRefundedGhs > 0) {
      saveCustomers();
      saveWalletTransactions();
    }
  }

  // Audit log
  logAdminAction(adminEmail || verifiedAdmin.email || 'admin@bundlebay.com.gh', verifiedAdmin.role || 'super_admin', 'ORDER_CANCELLED', {
    orderId: id,
    previousStatus: prevStatus,
    reason,
    recipientPhone: order.recipientPhone,
    amountGhs: order.priceGhs,
    walletRefundedGhs
  });

  res.json({
    success: true,
    order,
    walletRefundedGhs,
    message: walletRefundedGhs > 0
      ? `Order ${id} cancelled and GH₵ ${walletRefundedGhs.toFixed(2)} refunded to customer's wallet.`
      : `Order ${id} successfully cancelled and moved to refunded.`
  });
});

// Update product catalogue (Admin only) - also runs price alert monitor immediately
app.post('/api/admin/products/update', verifyAdmin, (req: Request, res: Response) => {
  const { bundleId, priceGhs, inStock, adminEmail } = req.body;
  const product = products.find(p => p.id === bundleId);
  if (!product) {
    return res.status(404).json({ error: 'Product bundle not found.' });
  }

  const oldPrice = product.priceGhs;
  const oldStock = product.inStock;

  if (typeof priceGhs === 'number' && priceGhs > 0) {
    product.priceGhs = Number(priceGhs.toFixed(2));
  }
  if (typeof inStock === 'boolean') {
    product.inStock = inStock;
  }

  logAdminAction(adminEmail || 'admin@bundlebay.com.gh', 'admin', 'PRODUCT_UPDATED', {
    bundleId,
    network: product.network,
    name: product.name,
    changes: { price: { from: oldPrice, to: product.priceGhs }, inStock: { from: oldStock, to: product.inStock } }
  });

  // Persist updated price to disk + Firestore
  saveProductsState();

  // Trigger server-side price alert check immediately after price change
  const monitorOutcome = runPriceAlertMonitor();

  res.json({ success: true, product, priceMonitorTriggered: monitorOutcome.triggered });
});

// Live upstream DataSika wallet balance + catalog availability (Admin only)
app.get('/api/admin/provider-wallet', verifyAdmin, async (req: Request, res: Response) => {
  const isTest = isTestRequest(req);
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
  try {
    const [wallet, catalogRes] = await Promise.all([
      fetchDataSikaWallet(isTest),
      fetchDataSikaCatalog(forceRefresh, isTest)
    ]);
    return res.json({
      configured: checkApiConfigured().isDataSikaLinked,
      wallet,
      catalog: catalogRes.snapshot
    });
  } catch (err: any) {
    return res.status(502).json({
      configured: checkApiConfigured().isDataSikaLinked,
      error: err?.message || 'Unable to read provider wallet or catalog.'
    });
  }
});

// Sync live DataSika catalog product UUIDs & wholesale costs into BundleBay catalogue (Admin only)
app.post('/api/admin/products/sync-catalog', verifyAdmin, async (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin' && !verifiedAdmin.permissions?.canManageProducts) {
    return res.status(403).json({ error: 'Permission denied: CanManageProducts privilege required.' });
  }
  const isTest = isTestRequest(req);
  try {
    const snapshot = await syncDataSikaCatalogToProducts(true);
    if (!isTest) {
      saveProductsState();
    }
    logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'PROVIDER_CATALOG_SYNCED', {
      itemsCount: snapshot.bundlesCount,
      unavailableNetworks: snapshot.unavailableNetworks,
      available: snapshot.available
    });
    return res.json({
      success: true,
      snapshot,
      productsCount: products.length
    });
  } catch (err: any) {
    return res.status(502).json({ error: err?.message || 'Catalog synchronization failed.' });
  }
});

// Toggle whole network availability in case of stock outage (Admin only)
// Turns off all options of that network so they show Out of Stock on the main web
app.post('/api/admin/network/toggle', verifyAdmin, (req: Request, res: Response) => {
  const { network, enabled, adminEmail } = req.body;
  if (!['MTN', 'Telecel', 'AT'].includes(network)) {
    return res.status(400).json({ error: 'Invalid network.' });
  }

  const isEnabled = Boolean(enabled);

  if (network === 'MTN') systemConfig.mtnEnabled = isEnabled;
  if (network === 'Telecel') systemConfig.telecelEnabled = isEnabled;
  if (network === 'AT') systemConfig.atEnabled = isEnabled;

  // Turn off or on all bundle options of this network so they show out of stock on web
  products.forEach(p => {
    if (p.network === network) {
      p.inStock = isEnabled;
    }
  });

  saveSystemConfig();
  saveProductsState();

  logAdminAction(adminEmail || 'admin@bundlebay.com.gh', 'super_admin', 'NETWORK_AVAILABILITY_CHANGED', {
    network,
    enabled: isEnabled,
    action: isEnabled ? 'NETWORK_RESTOCKED' : 'NETWORK_SET_OUT_OF_STOCK'
  });

  res.json({ success: true, systemConfig, products });
});

// Update WhatsApp support numbers (Super Admin only)
app.post('/api/admin/support-number', verifyAdmin, (req: Request, res: Response) => {
  const { primaryNumber, adminEmail } = req.body;
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can edit or add WhatsApp support numbers.' });
  }

  if (!primaryNumber || String(primaryNumber).trim().length < 8) {
    return res.status(400).json({ error: 'Valid primary WhatsApp number is required.' });
  }

  const oldNumber = systemConfig.whatsappSupportNumber;
  systemConfig.whatsappSupportNumber = String(primaryNumber).trim();
  saveSystemConfig();

  logAdminAction(adminEmail || verifiedAdmin.email, 'super_admin', 'SUPPORT_NUMBER_UPDATED', {
    from: oldNumber,
    to: systemConfig.whatsappSupportNumber
  });

  res.json({ success: true, whatsappSupportNumber: systemConfig.whatsappSupportNumber });
});

// Toggle Storefront Maintenance Mode (Admin / Super Admin)
app.post('/api/admin/maintenance', verifyAdmin, (req: Request, res: Response) => {
  const { maintenanceMode, maintenanceMessage } = req.body || {};
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const prev = { maintenanceMode: systemConfig.maintenanceMode, maintenanceMessage: systemConfig.maintenanceMessage };
  systemConfig.maintenanceMode = Boolean(maintenanceMode);
  if (typeof maintenanceMessage === 'string') {
    systemConfig.maintenanceMessage = maintenanceMessage.trim();
  }
  saveSystemConfig();

  logAdminAction(
    verifiedAdmin.email,
    verifiedAdmin.role,
    'MAINTENANCE_MODE_UPDATED',
    { maintenanceMode: systemConfig.maintenanceMode, maintenanceMessage: systemConfig.maintenanceMessage },
    'systemConfig.maintenanceMode',
    'Administrator updated storefront maintenance status',
    prev,
    { maintenanceMode: systemConfig.maintenanceMode, maintenanceMessage: systemConfig.maintenanceMessage }
  );

  res.json({ success: true, systemConfig });
});

// Update About / Founder page content (Admin with settings permission or Super Admin)
app.post('/api/admin/founder-content', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const canEdit =
    verifiedAdmin.role === 'super_admin' || Boolean(verifiedAdmin.permissions?.canManageSettings);
  if (!canEdit) {
    return res.status(403).json({ error: 'Permission denied: Settings management access required.' });
  }

  const body = req.body || {};
  const prev = systemConfig.founderContent || DEFAULT_FOUNDER_CONTENT;
  const next = body.resetToDefaults
    ? { ...DEFAULT_FOUNDER_CONTENT, updatedAt: new Date().toISOString() }
    : { ...normalizeFounderContent(body), updatedAt: new Date().toISOString() };

  systemConfig.founderContent = next;
  saveSystemConfig();

  logAdminAction(
    verifiedAdmin.email,
    verifiedAdmin.role,
    'FOUNDER_CONTENT_UPDATED',
    {
      founderName: next.founderName,
      alias: next.alias,
      milestonesCount: next.milestones.length,
      resetToDefaults: Boolean(body.resetToDefaults)
    },
    'systemConfig.founderContent',
    body.resetToDefaults
      ? 'Administrator reset About & Founder page copy to defaults'
      : 'Administrator updated About & Founder page copy',
    { founderName: prev.founderName, heroHeadline: prev.heroHeadline },
    { founderName: next.founderName, heroHeadline: next.heroHeadline }
  );

  res.json({
    success: true,
    founderContent: systemConfig.founderContent,
    systemConfig
  });
});

// Toggle storefront promo banner & checkout promo code visibility (Admin only)
app.post('/api/admin/promos/visibility', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const { promosVisible, promoBannerHeadline } = req.body || {};
  const prev = {
    promosVisible: Boolean(systemConfig.promosVisible),
    promoBannerHeadline: systemConfig.promoBannerHeadline || ''
  };

  systemConfig.promosVisible = Boolean(promosVisible);
  if (typeof promoBannerHeadline === 'string') {
    systemConfig.promoBannerHeadline = promoBannerHeadline.trim();
  }
  saveSystemConfig();

  logAdminAction(
    verifiedAdmin.email,
    verifiedAdmin.role,
    'PROMO_VISIBILITY_UPDATED',
    {
      promosVisible: systemConfig.promosVisible,
      promoBannerHeadline: systemConfig.promoBannerHeadline
    },
    'systemConfig.promosVisible',
    `Administrator ${systemConfig.promosVisible ? 'enabled' : 'hid'} storefront promotions`,
    prev,
    {
      promosVisible: systemConfig.promosVisible,
      promoBannerHeadline: systemConfig.promoBannerHeadline
    }
  );

  res.json({
    success: true,
    promosVisible: systemConfig.promosVisible,
    systemConfig,
    activePublicPromos: getActivePublicPromos()
  });
});

// Promo Code Management (Admin only)
app.get('/api/admin/promos', verifyAdmin, (_req: Request, res: Response) => {
  res.json({
    promos: promoCodes,
    promosVisible: Boolean(systemConfig.promosVisible),
    promoBannerHeadline: systemConfig.promoBannerHeadline || ''
  });
});

app.post('/api/admin/promos', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const { code, discountType, discountValue, minOrderGhs, maxUses, description, expiresAt, expireExisting } = req.body || {};
  const cleanCode = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode || cleanCode.length < 3 || cleanCode.length > 24) {
    return res.status(400).json({ error: 'Promo code must be 3-24 alphanumeric characters.' });
  }
  if (promoCodes.some(p => p.code.toUpperCase() === cleanCode)) {
    return res.status(409).json({ error: `Promo code "${cleanCode}" already exists.` });
  }
  if (!['percent', 'fixed'].includes(discountType)) {
    return res.status(400).json({ error: 'Discount type must be percent or fixed.' });
  }
  const numVal = Number(discountValue);
  if (!Number.isFinite(numVal) || numVal <= 0 || (discountType === 'percent' && numVal > 80)) {
    return res.status(400).json({ error: 'Enter a valid discount value (1-80% for percent, >0 for fixed GH₵).' });
  }

  let parsedExpiresAt: string | undefined;
  if (expiresAt && String(expiresAt).trim()) {
    const dt = new Date(String(expiresAt));
    if (Number.isNaN(dt.getTime())) {
      return res.status(400).json({ error: 'Invalid expiration date/time.' });
    }
    parsedExpiresAt = dt.toISOString();
  }

  if (expireExisting) {
    const nowIso = new Date().toISOString();
    promoCodes.forEach(p => {
      if (p.active) {
        p.active = false;
        p.expiresAt = nowIso;
      }
    });
  }

  const newPromo: PromoCodeRecord = {
    id: `PRM-${Date.now().toString().slice(-6)}`,
    code: cleanCode,
    discountType,
    discountValue: Number(numVal.toFixed(2)),
    minOrderGhs: minOrderGhs ? Number(minOrderGhs) : undefined,
    maxUses: maxUses ? Number(maxUses) : undefined,
    usedCount: 0,
    active: true,
    description: description ? String(description).trim() : undefined,
    expiresAt: parsedExpiresAt,
    createdAt: new Date().toISOString()
  };

  promoCodes.unshift(newPromo);
  savePromoCodes();

  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'PROMO_CODE_CREATED', { code: cleanCode, discountType, discountValue: numVal, expiresAt: parsedExpiresAt }, cleanCode);
  res.status(201).json({ success: true, promo: newPromo });
});

app.put('/api/admin/promos/:id', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const promo = promoCodes.find(p => p.id === req.params.id);
  if (!promo) return res.status(404).json({ error: 'Promo code not found.' });

  const { code, discountType, discountValue, minOrderGhs, maxUses, description, expiresAt, active } = req.body || {};

  if (typeof code === 'string' && code.trim()) {
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode || cleanCode.length < 3 || cleanCode.length > 24) {
      return res.status(400).json({ error: 'Promo code must be 3-24 alphanumeric characters.' });
    }
    if (promoCodes.some(p => p.id !== promo.id && p.code.toUpperCase() === cleanCode)) {
      return res.status(409).json({ error: `Promo code "${cleanCode}" already exists.` });
    }
    promo.code = cleanCode;
  }

  if (discountType !== undefined) {
    if (!['percent', 'fixed'].includes(discountType)) {
      return res.status(400).json({ error: 'Discount type must be percent or fixed.' });
    }
    promo.discountType = discountType;
  }

  if (discountValue !== undefined) {
    const numVal = Number(discountValue);
    if (!Number.isFinite(numVal) || numVal <= 0 || (promo.discountType === 'percent' && numVal > 80)) {
      return res.status(400).json({ error: 'Enter a valid discount value (1-80% for percent, >0 for fixed GH₵).' });
    }
    promo.discountValue = Number(numVal.toFixed(2));
  }

  if (minOrderGhs !== undefined) {
    promo.minOrderGhs = minOrderGhs === '' || minOrderGhs === null ? undefined : Number(minOrderGhs);
  }
  if (maxUses !== undefined) {
    promo.maxUses = maxUses === '' || maxUses === null ? undefined : Number(maxUses);
  }
  if (description !== undefined) {
    promo.description = String(description).trim() || undefined;
  }
  if (expiresAt !== undefined) {
    if (!expiresAt || String(expiresAt).trim() === '') {
      promo.expiresAt = undefined;
    } else {
      const dt = new Date(String(expiresAt));
      if (Number.isNaN(dt.getTime())) {
        return res.status(400).json({ error: 'Invalid expiration date/time.' });
      }
      promo.expiresAt = dt.toISOString();
    }
  }
  if (typeof active === 'boolean') {
    promo.active = active;
  }

  savePromoCodes();
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'PROMO_CODE_UPDATED', { code: promo.code, discountType: promo.discountType, discountValue: promo.discountValue, active: promo.active, expiresAt: promo.expiresAt }, promo.code);
  res.json({ success: true, promo });
});

app.post('/api/admin/promos/:id/expire', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const promo = promoCodes.find(p => p.id === req.params.id);
  if (!promo) return res.status(404).json({ error: 'Promo code not found.' });
  promo.active = false;
  promo.expiresAt = new Date().toISOString();
  savePromoCodes();
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'PROMO_CODE_EXPIRED', { code: promo.code, expiresAt: promo.expiresAt }, promo.code);
  res.json({ success: true, promo });
});

app.post('/api/admin/promos/:id/toggle', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const promo = promoCodes.find(p => p.id === req.params.id);
  if (!promo) return res.status(404).json({ error: 'Promo code not found.' });
  promo.active = !promo.active;
  if (promo.active && promo.expiresAt && new Date(promo.expiresAt).getTime() <= Date.now()) {
    promo.expiresAt = undefined;
  }
  savePromoCodes();
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'PROMO_CODE_TOGGLED', { code: promo.code, active: promo.active }, promo.code);
  res.json({ success: true, promo });
});

app.delete('/api/admin/promos/:id', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const idx = promoCodes.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Promo code not found.' });
  const [removed] = promoCodes.splice(idx, 1);
  savePromoCodes();
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'PROMO_CODE_DELETED', { code: removed.code }, removed.code);
  res.json({ success: true });
});

// Admin Shareable Gift Vouchers Management
app.get('/api/admin/vouchers', verifyAdmin, (_req: Request, res: Response) => {
  const active = giftVouchers.filter(v => v.status === 'active');
  const redeemed = giftVouchers.filter(v => v.status === 'claimed');
  res.json({
    vouchers: giftVouchers,
    stats: {
      totalCount: giftVouchers.length,
      activeCount: active.length,
      activeValueGhs: Number(active.reduce((s, v) => s + v.amountGhs, 0).toFixed(2)),
      redeemedCount: redeemed.length,
      redeemedValueGhs: Number(redeemed.reduce((s, v) => s + v.amountGhs, 0).toFixed(2))
    }
  });
});

app.post('/api/admin/vouchers/mint', verifyAdmin, async (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const { amountGhs, recipientHint, note, agentSlug, expiresInDays } = req.body || {};
  const amount = Number(amountGhs);
  if (!Number.isFinite(amount) || amount < 1 || amount > 10000) {
    return res.status(400).json({ error: 'Admin gift voucher amount must be between GH₵ 1.00 and GH₵ 10,000.00.' });
  }
  const cleanAmount = Number(amount.toFixed(2));

  let matchedAgent: AgentSite | undefined;
  if (agentSlug && String(agentSlug).trim()) {
    matchedAgent = findAgentSiteBySlug(String(agentSlug));
    if (!matchedAgent) {
      return res.status(404).json({ error: 'Selected agent storefront not found.' });
    }
  }

  const nowIso = new Date().toISOString();
  const expiresAt = expiresInDays && Number(expiresInDays) > 0
    ? new Date(Date.now() + Number(expiresInDays) * 86400000).toISOString()
    : undefined;

  const voucher: GiftVoucherRecord = {
    id: `GV-ADM-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    code: generateGiftVoucherCode(Boolean(matchedAgent)),
    amountGhs: cleanAmount,
    currency: 'GHS',
    status: 'active',
    issuerType: 'admin',
    createdByUid: verifiedAdmin.uid,
    createdByEmail: verifiedAdmin.email,
    createdByName: verifiedAdmin.displayName || 'BundleBay Admin',
    recipientHint: recipientHint ? String(recipientHint).trim().slice(0, 60) : undefined,
    message: note ? String(note).trim().slice(0, 120) : 'Official Store Reward Voucher',
    agentId: matchedAgent?.id,
    agentSlug: matchedAgent?.slug,
    agentStoreName: matchedAgent?.storeName,
    expiresAt,
    createdAt: nowIso
  };

  giftVouchers.unshift(voucher);
  if (!isTestRequest(req)) {
    saveGiftVouchers();
    await persistDocToFirestore('gift_vouchers', voucher.id, voucher);
  }
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'ADMIN_GIFT_VOUCHER_MINTED', {
    code: voucher.code,
    amountGhs: cleanAmount,
    agentSlug: matchedAgent?.slug || null
  }, voucher.code);

  res.status(201).json({ success: true, voucher });
});

app.post('/api/admin/vouchers/:id/revoke', verifyAdmin, async (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const voucher = giftVouchers.find(v => v.id === req.params.id);
  if (!voucher) {
    return res.status(404).json({ error: 'Gift voucher not found.' });
  }
  if (voucher.status !== 'active') {
    return res.status(400).json({ error: `Cannot revoke a voucher that is ${voucher.status}.` });
  }

  voucher.status = 'revoked';

  // If funded by a customer wallet, refund their wallet automatically on admin revoke
  if (voucher.issuerType !== 'admin' && voucher.createdByEmail) {
    const owner = customers.find(
      c =>
        (voucher.createdByUid && c.uid === voucher.createdByUid) ||
        c.email.toLowerCase() === voucher.createdByEmail!.toLowerCase()
    );
    if (owner) {
      const before = Number((owner.walletBalanceGhs || 0).toFixed(2));
      const after = Number((before + voucher.amountGhs).toFixed(2));
      owner.walletBalanceGhs = after;
      const refundTx: WalletTransactionRecord = {
        id: `WTX-GVAR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
        userId: owner.uid,
        userEmail: owner.email,
        type: 'refund',
        amountGhs: voucher.amountGhs,
        balanceBeforeGhs: before,
        balanceAfterGhs: after,
        reference: `REV-${voucher.code}`,
        status: 'completed',
        note: `Admin revoked Gift Voucher ${voucher.code} (refunded)`,
        adminEmail: verifiedAdmin.email,
        createdAt: new Date().toISOString()
      };
      walletTransactions.unshift(refundTx);
      saveCustomers();
      saveWalletTransactions();
      persistDocToFirestore('customers', owner.uid, owner).catch(() => {});
      persistDocToFirestore('wallet_transactions', refundTx.id, refundTx).catch(() => {});
    }
  }

  saveGiftVouchers();
  await persistDocToFirestore('gift_vouchers', voucher.id, voucher);
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'ADMIN_GIFT_VOUCHER_REVOKED', {
    code: voucher.code,
    amountGhs: voucher.amountGhs
  }, voucher.code);

  res.json({ success: true, voucher });
});

// Pre-launch Hosting Readiness & Health Diagnostics (Admin only — never exposes secret values)
app.get('/api/admin/system-health', verifyAdmin, async (req: Request, res: Response) => {
  const apiStatus = checkApiConfigured();
  const isTest = isTestRequest(req);
  const pubKey = String(process.env.PAYSTACK_PUBLIC_KEY || '');
  const secKey = String(process.env.PAYSTACK_SECRET_KEY || '');

  let paystackMode: 'live' | 'test' | 'unconfigured' = 'unconfigured';
  if (apiStatus.isPaystackLinked) {
    paystackMode = secKey.startsWith('sk_live_') ? 'live' : 'test';
  }
  const paystackKeyMatch = apiStatus.isPaystackLinked
    ? (secKey.startsWith('sk_live_') && pubKey.startsWith('pk_live_')) ||
      (secKey.startsWith('sk_test_') && pubKey.startsWith('pk_test_'))
    : false;

  let dataDirWritable = false;
  try {
    const probe = path.resolve(DATA_DIR, `.write_probe_${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    dataDirWritable = true;
  } catch {
    dataDirWritable = false;
  }

  const host = req.get('host') || 'localhost:3000';
  const baseUrl =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/+$/, '')
      : persistedAdminSecurity.publicAppUrl
      ? persistedAdminSecurity.publicAppUrl.replace(/\/+$/, '')
      : `${req.protocol}://${host}`;

  const hasAccessKey = Boolean(
    process.env.ADMIN_ACCESS_KEY ||
    persistedAdminSecurity.accessKeyHash ||
    DEFAULT_MASTER_ACCESS_HASH
  );
  const hasSessionSecret = Boolean(process.env.SESSION_SECRET || persistedAdminSecurity.sessionSecret);

  const warnings: string[] = [];
  if (!apiStatus.isPaystackLinked) warnings.push('PAYSTACK_SECRET_KEY is not linked — public payments are disabled.');
  else if (!paystackKeyMatch) warnings.push('PAYSTACK_PUBLIC_KEY and PAYSTACK_SECRET_KEY live/test prefixes do not match.');
  if (paystackMode === 'test' && process.env.NODE_ENV === 'production') {
    warnings.push('Paystack is currently running in TEST mode while NODE_ENV is production.');
  }
  if (!apiStatus.isDataSikaLinked) warnings.push('DATASIKA_API_KEY is not linked — carrier dispatch and MTN eligibility checks are inactive.');
  if (!hasAccessKey) warnings.push('ADMIN_ACCESS_KEY is not configured.');
  if (!hasSessionSecret) warnings.push('SESSION_SECRET is using a derived fallback.');
  if (!process.env.DATA_DIR && process.env.NODE_ENV === 'production') {
    warnings.push('DATA_DIR is not set; JSON data files are stored inside app directory and may reset on container redeploys unless a persistent volume is mounted.');
  }
  if (!dataDirWritable) warnings.push(`DATA_DIR (${DATA_DIR}) is not writable.`);

  let providerWallet: any = undefined;
  let providerCatalog: any = undefined;
  if (apiStatus.isDataSikaLinked || isTest) {
    try {
      const [w, cat] = await Promise.all([
        fetchDataSikaWallet(isTest),
        fetchDataSikaCatalog(false, isTest)
      ]);
      providerWallet = w;
      providerCatalog = {
        available: cat.snapshot.available,
        unavailableNetworks: cat.snapshot.unavailableNetworks,
        itemsCount: cat.items.length,
        syncedAt: cat.snapshot.syncedAt
      };
    } catch {
      // Non-fatal in health endpoint
    }
  }

  const fsHealth = getFirestoreHealth();

  const report: SystemHealthReport & {
    firestoreAdminConnected: boolean;
    firestoreDatabaseId: string;
    firestoreLastError?: string;
    agentSitesCount: number;
    agentCustomersCount: number;
  } = {
    status: warnings.length === 0 ? 'ready' : 'attention_required',
    nodeEnv: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime()),
    firebaseProjectId: FIREBASE_PROJECT_ID,
    dataDirPath: DATA_DIR,
    dataDirWritable,
    isPersistentCustomDataDir: Boolean(process.env.DATA_DIR),
    paystackMode,
    paystackKeyMatch,
    datasikaConfigured: apiStatus.isDataSikaLinked,
    datamartConfigured: apiStatus.isDataSikaLinked,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    sessionSecretConfigured: hasSessionSecret,
    adminAccessKeyConfigured: hasAccessKey,
    webhookUrl: `${baseUrl}/api/paystack/webhook`,
    appUrlConfigured: Boolean(
      (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') ||
      persistedAdminSecurity.publicAppUrl
    ),
    maintenanceMode: systemConfig.maintenanceMode,
    warnings,
    checkedAt: new Date().toISOString(),
    firestoreAdminConnected: fsHealth.connected,
    firestoreDatabaseId: fsHealth.databaseId,
    firestoreLastError: fsHealth.lastError,
    agentSitesCount: agentSites.length,
    agentCustomersCount: agentCustomers.length,
    providerWallet,
    providerCatalog
  };

  res.json(report);
});

// Full Database Snapshot Backup Export (Super Admin only)
app.get('/api/admin/backup/export', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can export full system backups.' });
  }

  logAdminAction(verifiedAdmin.email, 'super_admin', 'SYSTEM_BACKUP_EXPORTED', {
    ordersCount: orders.length,
    customersCount: customers.length
  });

  const snapshot = {
    exportedAt: new Date().toISOString(),
    exportedBy: verifiedAdmin.email,
    systemConfig,
    products,
    promoCodes,
    orders,
    transactions,
    customers,
    walletTransactions,
    priceAlerts,
    supportTickets,
    adminAuditLogs
  };

  const filename = `bundlebay-backup-${new Date().toISOString().slice(0, 10)}.json`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(JSON.stringify(snapshot, null, 2));
});

// Re-authentication check for sensitive operations (Section 1: Additional password re-entry)
app.post('/api/admin/re-auth', verifyAdmin, (req: Request, res: Response) => {
  if (!checkIpRateLimit(req, 'admin_reauth', 15, 15 * 60 * 1000)) {
    return res.status(429).json({ authorized: false, error: 'Too many re-authentication attempts. Please wait 15 minutes.' });
  }
  const { password } = req.body || {};
  if (!password) {
    return res.status(400).json({ authorized: false, error: 'Password is required.' });
  }
  const clean = cleanEnvSecret(String(password));
  const valid =
    verifyMasterOrEnvSecret(clean) ||
    (Boolean(cancellationSecretCode) && clean === cleanEnvSecret(cancellationSecretCode));

  if (!valid) {
    return res.status(401).json({ authorized: false, error: 'Administrative password verification failed.' });
  }
  res.json({ authorized: true, timestamp: new Date().toISOString() });
});

// Customer Management (Section 6) — returns ALL registered & guest-order customers with live metrics + wallet balances
app.get('/api/admin/customers', verifyAdmin, (_req: Request, res: Response) => {
  const customerMap = new Map<string, CustomerRecord>();

  for (const c of customers) {
    customerMap.set((c.email || c.uid).toLowerCase(), {
      ...c,
      walletBalanceGhs: Number((c.walletBalanceGhs || 0).toFixed(2))
    });
  }

  // Ensure any customer emails/phones from orders are represented and compute accurate live totals
  for (const ord of orders) {
    const emailKey = (ord.userEmail || `guest-${ord.recipientPhone}@bundlebay.local`).toLowerCase();
    const existing = customerMap.get(emailKey);
    const isPaid = ord.paymentStatus === 'verified' || ord.lifecycleStatus === 'completed';

    if (existing) {
      continue;
    } else {
      customerMap.set(emailKey, {
        uid: ord.userId || `guest_${ord.recipientPhone}`,
        displayName: ord.userEmail ? ord.userEmail.split('@')[0] : `Guest (${ord.recipientPhone})`,
        email: ord.userEmail || `guest-${ord.recipientPhone}@bundlebay.local`,
        phone: ord.recipientPhone,
        status: 'active',
        createdAt: ord.createdAt,
        orderCount: 0,
        totalSpentGhs: 0,
        walletBalanceGhs: 0,
        lastOrderDate: ord.createdAt
      });
    }
    void isPaid;
  }

  const enriched = Array.from(customerMap.values()).map(cust => {
    const custEmail = cust.email.toLowerCase();
    const custPhone = cust.phone ? cust.phone.replace(/[\s\-()]/g, '') : '';
    const matchingOrders = orders.filter(o =>
      (o.userEmail && o.userEmail.toLowerCase() === custEmail) ||
      (o.userId && o.userId === cust.uid) ||
      (custPhone && o.recipientPhone && o.recipientPhone.replace(/[\s\-()]/g, '') === custPhone)
    );
    const paidSpent = matchingOrders
      .filter(o => o.paymentStatus === 'verified' || o.lifecycleStatus === 'completed')
      .reduce((sum, o) => sum + o.priceGhs, 0);

    const matchingWalletTxns = walletTransactions.filter(
      wt => wt.userId === cust.uid || (custEmail && wt.userEmail.toLowerCase() === custEmail)
    );
    const totalToppedUp = matchingWalletTxns
      .filter(wt => wt.type === 'topup' && wt.status === 'completed')
      .reduce((sum, wt) => sum + wt.amountGhs, 0);

    return {
      ...cust,
      walletBalanceGhs: Number((cust.walletBalanceGhs || 0).toFixed(2)),
      totalToppedUpGhs: Number(totalToppedUp.toFixed(2)),
      walletTransactionsCount: matchingWalletTxns.length,
      orderCount: matchingOrders.length,
      totalSpentGhs: Number(paidSpent.toFixed(2)),
      lastOrderDate: matchingOrders[0]?.createdAt || cust.lastOrderDate
    };
  });

  res.json({ customers: enriched, totalCount: enriched.length });
});

// Admin Wallet Transactions & Platform Summary
app.get('/api/admin/wallet/transactions', verifyAdmin, (req: Request, res: Response) => {
  const userIdFilter = String(req.query.userId || '').trim();
  const typeFilter = String(req.query.type || '').trim();

  const filtered = walletTransactions.filter(wt => {
    if (userIdFilter && wt.userId !== userIdFilter && wt.userEmail.toLowerCase() !== userIdFilter.toLowerCase()) {
      return false;
    }
    if (typeFilter && typeFilter !== 'ALL' && wt.type !== typeFilter) {
      return false;
    }
    return true;
  });

  const completedTopUps = walletTransactions.filter(wt => wt.type === 'topup' && wt.status === 'completed');
  const summary = {
    totalCustomerBalancesGhs: Number(
      customers.reduce((sum, c) => sum + Number(c.walletBalanceGhs || 0), 0).toFixed(2)
    ),
    totalTopUpsCreditedGhs: Number(
      completedTopUps.reduce((sum, wt) => sum + wt.amountGhs, 0).toFixed(2)
    ),
    totalPaystackFeesGhs: Number(
      completedTopUps.reduce((sum, wt) => sum + Number(wt.feeGhs || 0), 0).toFixed(2)
    ),
    totalWalletSpendGhs: Number(
      walletTransactions
        .filter(wt => wt.type === 'purchase' && wt.status === 'completed')
        .reduce((sum, wt) => sum + wt.amountGhs, 0)
        .toFixed(2)
    ),
    totalAdminCreditsGhs: Number(
      walletTransactions
        .filter(wt => wt.type === 'admin_credit' && wt.status === 'completed')
        .reduce((sum, wt) => sum + wt.amountGhs, 0)
        .toFixed(2)
    ),
    totalAdminDebitsGhs: Number(
      walletTransactions
        .filter(wt => wt.type === 'admin_debit' && wt.status === 'completed')
        .reduce((sum, wt) => sum + wt.amountGhs, 0)
        .toFixed(2)
    ),
    topUpFeeRate: WALLET_TOPUP_FEE_RATE
  };

  res.json({ transactions: filtered.slice(0, 300), totalCount: filtered.length, summary });
});

// Admin Adjust / Edit Customer Wallet Balance (Set exact balance, Credit +, or Debit -)
app.post('/api/admin/customers/:uid/wallet', verifyAdmin, async (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin' && !verifiedAdmin.permissions?.canManageCustomers) {
    return res.status(403).json({ error: 'Permission denied: CanManageCustomers privilege required to adjust wallet balances.' });
  }

  const { uid } = req.params;
  const { mode, amountGhs, reason, email, displayName, phone, adminEmail } = req.body || {};

  if (!['set', 'credit', 'debit'].includes(mode)) {
    return res.status(400).json({ error: 'Valid adjustment mode (set, credit, or debit) is required.' });
  }
  const numericAmount = Number(amountGhs);
  if (!Number.isFinite(numericAmount) || numericAmount < 0 || numericAmount > 1000000) {
    return res.status(400).json({ error: 'Valid non-negative amount in GH₵ is required.' });
  }
  if ((mode === 'credit' || mode === 'debit') && numericAmount <= 0) {
    return res.status(400).json({ error: 'Credit/debit amount must be greater than GH₵ 0.00.' });
  }
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    return res.status(400).json({ error: 'A mandatory reason is required for wallet balance adjustments.' });
  }

  let customer = customers.find(
    c => c.uid === uid || (email && c.email.toLowerCase() === String(email).toLowerCase()) || c.email.toLowerCase() === uid.toLowerCase()
  );

  // If this was an order-derived customer record not yet materialized in customers[], promote it safely
  if (!customer) {
    const matchedOrder = orders.find(
      o => o.userId === uid || (email && o.userEmail?.toLowerCase() === String(email).toLowerCase()) || `guest_${o.recipientPhone}` === uid
    );
    if (!matchedOrder && !email) {
      return res.status(404).json({ error: 'Customer not found.' });
    }
    customer = {
      uid: matchedOrder?.userId || uid,
      displayName: displayName || matchedOrder?.userEmail?.split('@')[0] || 'Customer',
      email: email || matchedOrder?.userEmail || `guest-${matchedOrder?.recipientPhone}@bundlebay.local`,
      phone: phone || matchedOrder?.recipientPhone || '',
      status: 'active',
      createdAt: matchedOrder?.createdAt || new Date().toISOString(),
      orderCount: 0,
      totalSpentGhs: 0,
      walletBalanceGhs: 0
    };
    customers.unshift(customer);
  }

  const beforeBalance = Number((customer.walletBalanceGhs || 0).toFixed(2));
  const cleanAmount = Number(numericAmount.toFixed(2));
  let afterBalance = beforeBalance;
  let txnType: WalletTransactionType = 'admin_set';
  let deltaGhs = cleanAmount;

  if (mode === 'set') {
    afterBalance = cleanAmount;
    txnType = 'admin_set';
    deltaGhs = Number(Math.abs(afterBalance - beforeBalance).toFixed(2));
  } else if (mode === 'credit') {
    afterBalance = Number((beforeBalance + cleanAmount).toFixed(2));
    txnType = 'admin_credit';
    deltaGhs = cleanAmount;
  } else if (mode === 'debit') {
    if (cleanAmount > beforeBalance) {
      return res.status(400).json({
        error: `Cannot debit GH₵ ${cleanAmount.toFixed(2)} — customer wallet balance is only GH₵ ${beforeBalance.toFixed(2)}.`
      });
    }
    afterBalance = Number((beforeBalance - cleanAmount).toFixed(2));
    txnType = 'admin_debit';
    deltaGhs = cleanAmount;
  }

  const nowIso = new Date().toISOString();
  customer.walletBalanceGhs = afterBalance;
  customer.walletUpdatedAt = nowIso;

  const walletTxn: WalletTransactionRecord = {
    id: `WTX-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    userId: customer.uid,
    userEmail: customer.email,
    type: txnType,
    amountGhs: deltaGhs,
    balanceBeforeGhs: beforeBalance,
    balanceAfterGhs: afterBalance,
    reference: `ADM_WALLET_${Date.now()}`,
    note: `${mode === 'set' ? 'Balance set' : mode === 'credit' ? 'Admin credit' : 'Admin debit'}: ${cleanReason}`,
    adminEmail: verifiedAdmin.email || adminEmail || 'admin@bundlebay.com.gh',
    createdAt: nowIso,
    status: 'completed'
  };

  walletTransactions.unshift(walletTxn);
  if (!isTestRequest(req)) {
    saveCustomers();
    saveWalletTransactions();
    await Promise.all([
      persistDocToFirestore('customers', customer.uid, customer),
      persistDocToFirestore('wallet_transactions', walletTxn.id, walletTxn)
    ]);
  }

  pushNotification({
    userId: customer.uid,
    userEmail: customer.email,
    type: 'wallet',
    title: `Wallet Updated: GH₵ ${afterBalance.toFixed(2)}`,
    message: `Administrator adjusted your wallet balance from GH₵ ${beforeBalance.toFixed(2)} to GH₵ ${afterBalance.toFixed(2)}. Reason: ${cleanReason}`,
    linkView: 'profile',
    referenceId: walletTxn.id
  });

  logAdminAction(
    verifiedAdmin.email || adminEmail || 'admin@bundlebay.com.gh',
    verifiedAdmin.role || 'admin',
    'ADMIN_WALLET_ADJUSTED',
    {
      customerUid: customer.uid,
      customerEmail: customer.email,
      mode,
      amountGhs: cleanAmount,
      reason: cleanReason,
      transactionId: walletTxn.id
    },
    customer.email,
    cleanReason,
    { walletBalanceGhs: beforeBalance },
    { walletBalanceGhs: afterBalance }
  );

  res.json({
    success: true,
    customer,
    transaction: walletTxn,
    walletBalanceGhs: afterBalance
  });
});

// Suspend a user for a specified duration or reactivate
app.post('/api/admin/customers/:uid/status', verifyAdmin, (req: Request, res: Response) => {
  const { uid } = req.params;
  const { status, reason, duration, adminEmail } = req.body;

  if (!status || !['active', 'suspended'].includes(status)) {
    return res.status(400).json({ error: 'Valid status (active or suspended) is required.' });
  }
  if (!reason || !reason.trim()) {
    return res.status(400).json({ error: 'A mandatory reason is required for account status changes.' });
  }

  const customer = customers.find(c => c.uid === uid || c.email === uid);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found.' });
  }

  const beforeState = { 
    status: customer.status, 
    suspensionReason: customer.suspensionReason,
    suspendedUntil: customer.suspendedUntil,
    suspensionDuration: customer.suspensionDuration
  };

  customer.status = status;
  if (status === 'suspended') {
    customer.suspensionReason = reason.trim();
    const nowMs = Date.now();
    let untilDate: string | undefined = undefined;
    let label = 'Permanent';

    if (duration === '24_hours' || duration === '1_day') {
      untilDate = new Date(nowMs + 24 * 3600 * 1000).toISOString();
      label = '24 Hours';
    } else if (duration === '3_days') {
      untilDate = new Date(nowMs + 3 * 24 * 3600 * 1000).toISOString();
      label = '3 Days';
    } else if (duration === '7_days') {
      untilDate = new Date(nowMs + 7 * 24 * 3600 * 1000).toISOString();
      label = '7 Days';
    } else if (duration === '30_days') {
      untilDate = new Date(nowMs + 30 * 24 * 3600 * 1000).toISOString();
      label = '30 Days';
    } else if (duration === 'permanent' || duration === 'indefinite' || !duration) {
      untilDate = undefined;
      label = 'Permanent';
    } else {
      label = String(duration);
    }

    customer.suspendedUntil = untilDate;
    customer.suspensionDuration = label;
  } else {
    customer.suspensionReason = undefined;
    customer.suspendedUntil = undefined;
    customer.suspensionDuration = undefined;
  }

  saveCustomers();

  const afterState = { 
    status: customer.status, 
    suspensionReason: customer.suspensionReason,
    suspendedUntil: customer.suspendedUntil,
    suspensionDuration: customer.suspensionDuration
  };

  logAdminAction(
    adminEmail || 'admin@bundlebay.com.gh',
    req.headers['x-admin-role'] as any || 'admin',
    status === 'suspended' ? 'CUSTOMER_SUSPENDED' : 'CUSTOMER_REACTIVATED',
    { 
      customerUid: uid, 
      email: customer.email, 
      reason, 
      duration: customer.suspensionDuration, 
      suspendedUntil: customer.suspendedUntil 
    },
    customer.email,
    reason,
    beforeState,
    afterState
  );

  res.json({ success: true, customer });
});

// Synchronize customer profile from verified Firebase Auth session
app.post('/api/customers/sync', async (req: Request, res: Response) => {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedUser = bearer ? await verifyFirebaseIdToken(bearer) : null;

  const { uid, displayName, email, phone } = req.body || {};
  const targetUid = verifiedUser ? verifiedUser.uid : uid;
  const targetEmail = verifiedUser ? verifiedUser.email : email;

  if (!SERVER_TEST_MODE && !verifiedUser) {
    return res.status(401).json({ error: 'Authenticated Firebase session required to sync profile.' });
  }

  if (!targetUid || !targetEmail) {
    return res.status(400).json({ error: 'UID and email are required.' });
  }

  const existingIdx = customers.findIndex(c => c.uid === targetUid || c.email.toLowerCase() === targetEmail.toLowerCase());
  const now = new Date().toISOString();

  if (existingIdx >= 0) {
    customers[existingIdx] = {
      ...customers[existingIdx],
      uid: targetUid,
      displayName: displayName || customers[existingIdx].displayName,
      phone: phone || customers[existingIdx].phone,
      walletBalanceGhs: Number((customers[existingIdx].walletBalanceGhs || 0).toFixed(2))
    };
    saveCustomers();
    return res.json({ success: true, customer: customers[existingIdx] });
  }

  const newCustomer: CustomerRecord = {
    uid: targetUid,
    displayName: displayName || targetEmail.split('@')[0],
    email: targetEmail,
    phone: phone || '',
    status: 'active',
    createdAt: now,
    orderCount: 0,
    totalSpentGhs: 0,
    walletBalanceGhs: 0,
    walletUpdatedAt: now
  };

  customers.unshift(newCustomer);
  ensureCustomerReferralCode(newCustomer);
  saveCustomers();
  await persistDocToFirestore('customers', newCustomer.uid, newCustomer);
  res.json({ success: true, customer: newCustomer });
});

// ==========================================
// CUSTOMER REFERRAL REWARDS PROGRAM (5 QUALIFIED = GH₵ 1.00 CREDIT)
// ==========================================

app.get('/api/referrals/me', async (req: Request, res: Response) => {
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Please sign in to access your referral dashboard and credits.' });
  }
  const reqOrigin =
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.replace(/\/+$/, '') : '') ||
    (req.get('host') ? `${req.protocol}://${req.get('host')}` : '');
  res.json(buildReferralSummaryForCustomer(customer, reqOrigin));
});

app.post('/api/referrals/attribute', async (req: Request, res: Response) => {
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Please sign in before applying a referral code.' });
  }
  const { referralCode, phone } = req.body || {};
  const result = attributeReferralForCustomer(customer, String(referralCode || ''), {
    phoneHint: phone ? String(phone) : undefined,
    skipPersist: isTestRequest(req)
  });
  if (!result.ok) {
    return res.status(400).json({ error: result.error || 'Could not apply referral code.' });
  }
  const reqOrigin =
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.replace(/\/+$/, '') : '') ||
    (req.get('host') ? `${req.protocol}://${req.get('host')}` : '');
  res.json({
    success: true,
    summary: buildReferralSummaryForCustomer(customer, reqOrigin)
  });
});

app.get('/api/admin/referrals', verifyAdmin, (_req: Request, res: Response) => {
  const qualifiedReferrals = referrals.filter(r => r.status === 'qualified').length;
  const pendingReferrals = referrals.filter(r => r.status !== 'qualified').length;
  const activeCreditsHeldGhs = Number(
    customers.reduce((sum, c) => sum + Number(c.referralCreditsGhs || 0), 0).toFixed(2)
  );
  const totalCreditsIssuedGhs = Number(
    customers.reduce((sum, c) => sum + Number(c.referralTotalEarnedGhs || 0), 0).toFixed(2)
  );

  const topReferrers = customers
    .filter(c => (c.referralQualifiedCount || 0) > 0 || (c.referralCreditsGhs || 0) > 0 || (c.referralCycleProgress || 0) > 0)
    .sort((a, b) => (b.referralQualifiedCount || 0) - (a.referralQualifiedCount || 0))
    .slice(0, 20)
    .map(c => ({
      uid: c.uid,
      displayName: c.displayName,
      email: c.email,
      referralCode: c.referralCode || '',
      qualifiedCount: c.referralQualifiedCount || 0,
      cycleProgress: c.referralCycleProgress || 0,
      creditsGhs: Number((c.referralCreditsGhs || 0).toFixed(2)),
      totalEarnedGhs: Number((c.referralTotalEarnedGhs || 0).toFixed(2))
    }));

  res.json({
    totalReferrals: referrals.length,
    qualifiedReferrals,
    pendingReferrals,
    totalCreditsIssuedGhs,
    activeCreditsHeldGhs,
    topReferrers,
    recentReferrals: referrals.slice(0, 50)
  });
});

// ==========================================
// AGENT SITES / WHITE-LABEL RESELLER PORTAL & TRACKING
// ==========================================

function validateAgentSlug(rawSlug: string): { valid: boolean; slug: string; error?: string } {
  const slug = String(rawSlug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const reserved = new Set([
    'api',
    'admin',
    'control-centre',
    'admin-portal',
    'admin-access',
    'tracking',
    'price-alerts',
    'support',
    'faq',
    'about',
    'terms',
    'privacy',
    'refund-policy',
    'agent',
    'agents',
    'agent-portal'
  ]);
  if (slug.length < 3 || slug.length > 32) {
    return { valid: false, slug, error: 'Storefront slug must be 3 to 32 lowercase letters, numbers, or hyphens.' };
  }
  if (reserved.has(slug)) {
    return { valid: false, slug, error: `"${slug}" is reserved. Choose a unique storefront slug.` };
  }
  return { valid: true, slug };
}

// Public White-Label Agent Storefront Boot (ZERO BundleBay branding leaked)
app.get('/api/agent-sites/public/:slug', (req: Request, res: Response) => {
  const agent = findAgentSiteBySlug(req.params.slug);
  if (!agent) {
    return res.status(404).json({ error: 'Storefront not found.' });
  }
  if (agent.status !== 'active') {
    return res.status(403).json({ error: `${agent.storeName} is currently suspended.` });
  }

  const pricedProducts = getLiveAvailableProducts().map(p => {
    const { finalPriceGhs } = computeAgentProductPrice(p.priceGhs, agent);
    return {
      id: p.id,
      network: p.network,
      bundleCategory: p.bundleCategory,
      comboCost: p.comboCost,
      mb: p.mb,
      onnetMins: p.onnetMins,
      offnetMins: p.offnetMins,
      smsCount: p.smsCount,
      validityDays: p.validityDays,
      name: p.name,
      volumeGb: p.volumeGb,
      priceGhs: finalPriceGhs,
      validity: p.validity,
      description: p.description,
      inStock: p.inStock
    };
  });

  res.json({
    agent: {
      id: agent.id,
      slug: agent.slug,
      storeName: agent.storeName,
      tagline: agent.tagline || 'Fast Mobile Data Storefront',
      supportPhone: agent.supportPhone,
      supportEmail: agent.supportEmail || '',
      status: agent.status
    },
    products: pricedProducts,
    networks: {
      mtnEnabled: systemConfig.mtnEnabled,
      telecelEnabled: systemConfig.telecelEnabled,
      atEnabled: systemConfig.atEnabled,
      mashupEnabled: false
    },
    maintenanceMode: Boolean(systemConfig.maintenanceMode),
    maintenanceMessage: sanitizeGatewayText(systemConfig.maintenanceMessage || '').replace(/BundleBay(GH)?/gi, agent.storeName),
    paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
    topUpFeeRate: WALLET_TOPUP_FEE_RATE
  });
});

// Check whether the authenticated visitor is registered under this Agent Storefront
app.get('/api/agent-sites/public/:slug/customer-status', async (req: Request, res: Response) => {
  const agent = findAgentSiteBySlug(req.params.slug);
  if (!agent) {
    return res.status(404).json({ error: 'Storefront not found.' });
  }
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.json({ authenticated: false, registered: false });
  }
  const reg = agentCustomers.find(
    ac =>
      ac.agentId === agent.id &&
      (ac.uid === customer.uid || ac.email.toLowerCase() === customer.email.toLowerCase())
  );
  res.json({
    authenticated: true,
    registered: Boolean(reg && reg.status === 'active'),
    registration: reg || null,
    walletBalanceGhs: Number((customer.walletBalanceGhs || 0).toFixed(2)),
    customer: {
      uid: customer.uid,
      email: customer.email,
      displayName: reg?.displayName || customer.displayName,
      phone: reg?.phone || customer.phone || ''
    }
  });
});

// Mandatory Customer Registration under a specific Agent Storefront
app.post('/api/agent-sites/public/:slug/register-customer', async (req: Request, res: Response) => {
  const agent = findAgentSiteBySlug(req.params.slug);
  if (!agent || agent.status !== 'active') {
    return res.status(404).json({ error: 'Active storefront not found.' });
  }
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Please sign in or create an account before completing store registration.' });
  }

  const rawName = String(req.body?.displayName || customer.displayName || '').trim();
  const rawPhone = String(req.body?.phone || customer.phone || '').trim();
  const phoneCheck = validateGhanaPhone(rawPhone);
  if (!phoneCheck.valid) {
    return res.status(400).json({ error: phoneCheck.error || 'Enter a valid 10-digit Ghana phone number to register.' });
  }
  if (rawName.length < 2) {
    return res.status(400).json({ error: 'Enter your full name (at least 2 characters) to register.' });
  }

  const nowIso = new Date().toISOString();
  const regId = `${agent.id}_${customer.uid}`;
  let reg = agentCustomers.find(
    ac =>
      ac.id === regId ||
      (ac.agentId === agent.id && (ac.uid === customer.uid || ac.email.toLowerCase() === customer.email.toLowerCase()))
  );

  let isNewRegistration = false;
  if (!reg) {
    isNewRegistration = true;
    const newReg: AgentCustomerRecord = {
      id: regId,
      agentId: agent.id,
      agentSlug: agent.slug,
      agentStoreName: agent.storeName,
      uid: customer.uid,
      email: customer.email,
      displayName: rawName.slice(0, 80),
      phone: phoneCheck.formattedNumber,
      status: 'active',
      registeredAt: nowIso,
      orderCount: 0,
      ordersCount: 0,
      totalSpentGhs: 0
    };
    reg = newReg;
    agentCustomers.unshift(newReg);
    agent.registeredCustomersCount = agentCustomers.filter(ac => ac.agentId === agent.id).length;
    agent.updatedAt = nowIso;
  } else {
    reg.displayName = rawName.slice(0, 80);
    reg.phone = phoneCheck.formattedNumber;
    if (reg.status !== 'active') {
      return res.status(403).json({ error: `Your registration with ${agent.storeName} is currently suspended.` });
    }
  }

  customer.displayName = rawName.slice(0, 80);
  customer.phone = phoneCheck.formattedNumber;
  if (!customer.registeredAgentId) {
    customer.registeredAgentId = agent.id;
    customer.registeredAgentSlug = agent.slug;
    customer.registeredAgentName = agent.storeName;
  }

  if (!isTestRequest(req)) {
    saveAgentCustomers();
    saveAgentSites();
    saveCustomers();
    await Promise.all([
      persistDocToFirestore('agent_customers', reg.id, reg),
      persistDocToFirestore('agent_sites', agent.id, agent),
      persistDocToFirestore('customers', customer.uid, customer)
    ]);
  }

  res.status(isNewRegistration ? 201 : 200).json({
    success: true,
    registered: true,
    isNewRegistration,
    registration: reg,
    walletBalanceGhs: Number((customer.walletBalanceGhs || 0).toFixed(2))
  });
});

// Scoped Customer Orders for a specific Agent Storefront (returns sanitized orders)
app.get('/api/agent-sites/public/:slug/orders', async (req: Request, res: Response) => {
  const agent = findAgentSiteBySlug(req.params.slug);
  if (!agent) {
    return res.status(404).json({ error: 'Storefront not found.' });
  }
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in required.' });
  }
  const cEmail = customer.email.toLowerCase();
  const matchedSiteOrders = orders
    .filter(
      o =>
        (o.agentSlug === agent.slug || o.agentId === agent.id) &&
        (o.userId === customer.uid || (o.userEmail && o.userEmail.toLowerCase() === cEmail))
    )
    .slice(0, 100);

  const activeSiteOrders = matchedSiteOrders
    .filter(
      ord =>
        ord.paymentStatus === 'verified' &&
        Boolean(ord.providerOrderReference) &&
        ord.fulfillmentStatus !== 'delivered' &&
        !['completed', 'refunded', 'failed'].includes(ord.lifecycleStatus)
    )
    .slice(0, 6);
  await Promise.all(activeSiteOrders.map(ord => syncOrderWithProvider(ord, isTestRequest(req))));

  const list = matchedSiteOrders.map(({ agentMarkupGhs: _markup, ...rest }) => ({
    ...rest,
    notes: rest.notes ? sanitizeGatewayText(rest.notes).replace(/BundleBay(GH)?/gi, agent.storeName) : undefined
  }));
  res.json({ orders: list });
});

// Reseller Portal: view & create/update own Agent Site(s)
app.get('/api/agent-sites/mine', async (req: Request, res: Response) => {
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in to access your Agent Storefront portal.' });
  }
  const myEmail = customer.email.toLowerCase();
  const mine = agentSites
    .filter(a => a.ownerUid === customer.uid || a.ownerEmail.toLowerCase() === myEmail)
    .map(a => {
      const custs = agentCustomers.filter(ac => ac.agentId === a.id);
      const siteOrders = orders.filter(o => o.agentId === a.id || o.agentSlug === a.slug);
      const siteVouchers = giftVouchers.filter(v => v.agentId === a.id || v.agentSlug === a.slug);
      return {
        ...a,
        registeredCustomersCount: custs.length,
        ordersCount: siteOrders.length,
        completedOrdersCount: siteOrders.filter(o => o.lifecycleStatus === 'completed').length,
        customers: custs.slice(0, 100),
        vouchers: siteVouchers.slice(0, 50)
      };
    });
  res.json({ sites: mine });
});

app.post('/api/agent-sites/mine', async (req: Request, res: Response) => {
  const customer = await resolveAuthenticatedCustomer(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in to create or manage your Agent Storefront.' });
  }

  const { id, slug: rawSlug, storeName, tagline, supportPhone, supportEmail, markupPercent, markupFixedGhs } = req.body || {};
  const cleanName = String(storeName || '').trim().slice(0, 64);
  if (cleanName.length < 3) {
    return res.status(400).json({ error: 'Store name must be at least 3 characters.' });
  }
  const phoneCheck = validateGhanaPhone(String(supportPhone || customer.phone || ''));
  if (!phoneCheck.valid) {
    return res.status(400).json({ error: 'Provide a valid 10-digit Ghana support phone number.' });
  }

  const pct = Math.max(0, Math.min(200, Number(markupPercent ?? 5)));
  const fixed = Math.max(0, Math.min(100, Number(markupFixedGhs ?? 0)));
  const nowIso = new Date().toISOString();

  if (id) {
    const existing = agentSites.find(a => a.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Agent storefront not found.' });
    }
    if (existing.ownerUid !== customer.uid && existing.ownerEmail.toLowerCase() !== customer.email.toLowerCase()) {
      return res.status(403).json({ error: 'You do not own this storefront.' });
    }
    existing.storeName = cleanName;
    existing.tagline = String(tagline || existing.tagline || '').trim().slice(0, 120);
    existing.supportPhone = phoneCheck.formattedNumber;
    existing.supportEmail = supportEmail ? String(supportEmail).trim().slice(0, 100) : existing.supportEmail;
    existing.markupPercent = Number(pct.toFixed(2));
    existing.markupFixedGhs = Number(fixed.toFixed(2));
    existing.updatedAt = nowIso;

    if (!isTestRequest(req)) {
      saveAgentSites();
      await persistDocToFirestore('agent_sites', existing.id, existing);
    }
    return res.json({ success: true, site: existing });
  }

  const slugRes = validateAgentSlug(String(rawSlug || cleanName));
  if (!slugRes.valid) {
    return res.status(400).json({ error: slugRes.error });
  }
  if (agentSites.some(a => a.slug.toLowerCase() === slugRes.slug)) {
    return res.status(409).json({ error: `Storefront URL "/agent/${slugRes.slug}" is already taken.` });
  }

  const created: AgentSite = {
    id: `AGT-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    slug: slugRes.slug,
    storeName: cleanName,
    tagline: String(tagline || 'Fast Mobile Data Delivery').trim().slice(0, 120),
    ownerUid: customer.uid,
    ownerEmail: customer.email,
    ownerName: customer.displayName || customer.email.split('@')[0],
    supportPhone: phoneCheck.formattedNumber,
    supportEmail: supportEmail ? String(supportEmail).trim().slice(0, 100) : customer.email,
    markupPercent: Number(pct.toFixed(2)),
    markupFixedGhs: Number(fixed.toFixed(2)),
    status: 'active',
    registeredCustomersCount: 0,
    ordersCount: 0,
    completedOrdersCount: 0,
    totalRevenueGhs: 0,
    totalMarkupEarnedGhs: 0,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  agentSites.unshift(created);
  if (!isTestRequest(req)) {
    saveAgentSites();
    await persistDocToFirestore('agent_sites', created.id, created);
  }
  res.status(201).json({ success: true, site: created });
});

// Admin Agent Sites Tracking & Full CRUD Management
app.get('/api/admin/agent-sites', verifyAdmin, (_req: Request, res: Response) => {
  const enriched = agentSites.map(site => {
    const registeredCustomers = agentCustomers.filter(ac => ac.agentId === site.id || ac.agentSlug === site.slug);
    const siteOrders = orders.filter(o => o.agentId === site.id || o.agentSlug === site.slug);
    const paidSiteOrders = siteOrders.filter(o => o.paymentStatus === 'verified' || o.lifecycleStatus === 'completed');
    const liveRevenue = Number(paidSiteOrders.reduce((s, o) => s + o.priceGhs, 0).toFixed(2));
    const liveMarkup = Number(paidSiteOrders.reduce((s, o) => s + Number(o.agentMarkupGhs || 0), 0).toFixed(2));
    return {
      ...site,
      registeredCustomersCount: registeredCustomers.length,
      ordersCount: siteOrders.length,
      completedOrdersCount: siteOrders.filter(o => o.lifecycleStatus === 'completed').length,
      totalRevenueGhs: liveRevenue,
      totalMarkupEarnedGhs: liveMarkup
    };
  });

  res.json({
    sites: enriched,
    totalCount: enriched.length,
    totalRegisteredCustomers: agentCustomers.length,
    totalAgentRevenueGhs: Number(enriched.reduce((s, a) => s + a.totalRevenueGhs, 0).toFixed(2)),
    totalAgentMarkupGhs: Number(enriched.reduce((s, a) => s + a.totalMarkupEarnedGhs, 0).toFixed(2))
  });
});

app.get('/api/admin/agent-sites/:id/customers', verifyAdmin, (req: Request, res: Response) => {
  const site = agentSites.find(a => a.id === req.params.id || a.slug === req.params.id);
  if (!site) {
    return res.status(404).json({ error: 'Agent site not found.' });
  }
  const custs = agentCustomers.filter(ac => ac.agentId === site.id || ac.agentSlug === site.slug);
  const siteOrders = orders.filter(o => o.agentId === site.id || o.agentSlug === site.slug);
  res.json({
    site,
    customers: custs,
    orders: siteOrders.slice(0, 100)
  });
});

app.post('/api/admin/agent-sites', verifyAdmin, async (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const { slug: rawSlug, storeName, tagline, ownerEmail, ownerName, supportPhone, supportEmail, markupPercent, markupFixedGhs } = req.body || {};
  const cleanName = String(storeName || '').trim().slice(0, 64);
  if (cleanName.length < 3) {
    return res.status(400).json({ error: 'Store name must be at least 3 characters.' });
  }
  const slugRes = validateAgentSlug(String(rawSlug || cleanName));
  if (!slugRes.valid) {
    return res.status(400).json({ error: slugRes.error });
  }
  if (agentSites.some(a => a.slug.toLowerCase() === slugRes.slug)) {
    return res.status(409).json({ error: `Slug "${slugRes.slug}" already exists.` });
  }
  const phoneCheck = validateGhanaPhone(String(supportPhone || ''));
  if (!phoneCheck.valid) {
    return res.status(400).json({ error: phoneCheck.error || 'Valid 10-digit Ghana support phone is required.' });
  }

  const nowIso = new Date().toISOString();
  const created: AgentSite = {
    id: `AGT-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    slug: slugRes.slug,
    storeName: cleanName,
    tagline: String(tagline || 'Direct Mobile Data Store').trim().slice(0, 120),
    ownerEmail: String(ownerEmail || verifiedAdmin.email).trim().toLowerCase(),
    ownerName: String(ownerName || cleanName).trim().slice(0, 80),
    supportPhone: phoneCheck.formattedNumber,
    supportEmail: supportEmail ? String(supportEmail).trim() : String(ownerEmail || verifiedAdmin.email).trim(),
    markupPercent: Math.max(0, Math.min(200, Number(markupPercent ?? 5))),
    markupFixedGhs: Math.max(0, Math.min(100, Number(markupFixedGhs ?? 0))),
    status: 'active',
    registeredCustomersCount: 0,
    ordersCount: 0,
    completedOrdersCount: 0,
    totalRevenueGhs: 0,
    totalMarkupEarnedGhs: 0,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  agentSites.unshift(created);
  if (!isTestRequest(req)) {
    saveAgentSites();
    await persistDocToFirestore('agent_sites', created.id, created);
  }
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AGENT_SITE_CREATED', {
    agentId: created.id,
    slug: created.slug,
    storeName: created.storeName
  });
  res.status(201).json({ success: true, site: created });
});

app.patch('/api/admin/agent-sites/:id', verifyAdmin, async (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const site = agentSites.find(a => a.id === req.params.id);
  if (!site) {
    return res.status(404).json({ error: 'Agent site not found.' });
  }
  const { storeName, tagline, supportPhone, supportEmail, markupPercent, markupFixedGhs, status } = req.body || {};
  if (typeof storeName === 'string' && storeName.trim().length >= 3) site.storeName = storeName.trim().slice(0, 64);
  if (typeof tagline === 'string') site.tagline = tagline.trim().slice(0, 120);
  if (typeof supportPhone === 'string' && supportPhone.trim()) {
    const p = validateGhanaPhone(supportPhone);
    if (!p.valid) return res.status(400).json({ error: p.error || 'Invalid Ghana phone number.' });
    site.supportPhone = p.formattedNumber;
  }
  if (typeof supportEmail === 'string') site.supportEmail = supportEmail.trim().slice(0, 100);
  if (typeof markupPercent === 'number' && Number.isFinite(markupPercent)) {
    site.markupPercent = Math.max(0, Math.min(200, Number(markupPercent.toFixed(2))));
  }
  if (typeof markupFixedGhs === 'number' && Number.isFinite(markupFixedGhs)) {
    site.markupFixedGhs = Math.max(0, Math.min(100, Number(markupFixedGhs.toFixed(2))));
  }
  if (status && ['active', 'suspended'].includes(status)) {
    site.status = status;
  }
  site.updatedAt = new Date().toISOString();

  if (!isTestRequest(req)) {
    saveAgentSites();
    await persistDocToFirestore('agent_sites', site.id, site);
  }
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AGENT_SITE_UPDATED', {
    agentId: site.id,
    slug: site.slug,
    status: site.status,
    markupPercent: site.markupPercent,
    markupFixedGhs: site.markupFixedGhs
  });
  res.json({ success: true, site });
});

app.delete('/api/admin/agent-sites/:id', verifyAdmin, async (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const idx = agentSites.findIndex(a => a.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Agent site not found.' });
  }
  const [removed] = agentSites.splice(idx, 1);
  if (!isTestRequest(req)) {
    saveAgentSites();
    await deleteDocFromFirestore('agent_sites', removed.id);
  }
  logAdminAction(verifiedAdmin.email, verifiedAdmin.role, 'AGENT_SITE_DELETED', {
    agentId: removed.id,
    slug: removed.slug,
    storeName: removed.storeName
  });
  res.json({ success: true });
});

// Flag problematic order for manual review (Section 5)
app.post('/api/admin/orders/:id/flag', verifyAdmin, async (req: Request, res: Response) => {
  const { id } = req.params;
  const { flagged, reason, adminEmail } = req.body;

  const order = orders.find(o => o.id === id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const beforeState = { flaggedForReview: order.flaggedForReview, flaggedReason: order.flaggedReason };
  order.flaggedForReview = Boolean(flagged);
  order.flaggedReason = flagged ? (reason || 'Flagged for operational review') : undefined;
  if (flagged && order.lifecycleStatus !== 'completed' && order.lifecycleStatus !== 'refunded') {
    order.lifecycleStatus = 'manual_review';
    order.fulfillmentStatus = 'manual_review';
  }
  order.updatedAt = new Date().toISOString();
  const afterState = { flaggedForReview: order.flaggedForReview, flaggedReason: order.flaggedReason, lifecycleStatus: order.lifecycleStatus };

  if (!isTestRequest(req)) {
    saveOrders();
    await Promise.all([
      syncOrderToFirestoreRest(order),
      persistDocToFirestore('orders', order.id, order)
    ]);
  }

  logAdminAction(
    adminEmail || 'admin@bundlebay.com.gh',
    req.headers['x-admin-role'] as any || 'admin',
    flagged ? 'ORDER_FLAGGED_PROBLEM' : 'ORDER_UNFLAGGED',
    { orderId: id, reason },
    id,
    reason,
    beforeState,
    afterState
  );

  res.json({ success: true, order });
});

// Manual correction of order recipient or notes (Section 5)
// STRICT SPEC: Never allow marking an order as successfully delivered without verified fulfillment evidence
app.post('/api/admin/orders/:id/correct', verifyAdmin, async (req: Request, res: Response) => {
  const { id } = req.params;
  const { recipientPhone, notes, reason, adminEmail } = req.body;

  if (!reason || !reason.trim()) {
    return res.status(400).json({ error: 'A mandatory reason is required for any manual order correction.' });
  }

  const order = orders.find(o => o.id === id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  if (recipientPhone) {
    const val = validateGhanaPhone(recipientPhone, order.network);
    if (!val.valid) {
      return res.status(400).json({ error: val.error || 'Invalid Ghanaian recipient phone format.' });
    }
  }

  const beforeState = { recipientPhone: order.recipientPhone, notes: order.notes };
  if (recipientPhone) order.recipientPhone = recipientPhone.trim();
  if (notes) order.notes = notes.trim();
  order.updatedAt = new Date().toISOString();
  const afterState = { recipientPhone: order.recipientPhone, notes: order.notes };

  if (!isTestRequest(req)) {
    saveOrders();
    await Promise.all([
      syncOrderToFirestoreRest(order),
      persistDocToFirestore('orders', order.id, order)
    ]);
  }

  logAdminAction(
    adminEmail || 'admin@bundlebay.com.gh',
    req.headers['x-admin-role'] as any || 'admin',
    'ORDER_MANUALLY_CORRECTED',
    { orderId: id, reason, changes: { from: beforeState, to: afterState } },
    id,
    reason,
    beforeState,
    afterState
  );

  res.json({ success: true, order });
});

// Delivery Speed Notices Management (Section 10 & User Screenshot)
app.post('/api/admin/speed-notices', verifyAdmin, (req: Request, res: Response) => {
  const { speedNotices, adminEmail } = req.body;

  if (!Array.isArray(speedNotices)) {
    return res.status(400).json({ error: 'speedNotices array is required.' });
  }

  const beforeState = { speedNotices: systemConfig.speedNotices };
  systemConfig.speedNotices = speedNotices;
  const afterState = { speedNotices: systemConfig.speedNotices };

  logAdminAction(
    adminEmail || 'admin@bundlebay.com.gh',
    req.headers['x-admin-role'] as any || 'super_admin',
    'SPEED_NOTICES_UPDATED',
    { count: speedNotices.length },
    'systemConfig.speedNotices',
    'Updated customer-facing delivery speed notices',
    beforeState,
    afterState
  );

  // Persist updated speed notices + global system config to disk & Firestore
  saveSystemConfig();

  res.json({ success: true, speedNotices: systemConfig.speedNotices });
});

// Update Admin Permissions (Super Admin only - Section 10)
app.post('/api/admin/team/:uid/permissions', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can edit administrator permissions.' });
  }

  const { uid } = req.params;
  const { permissions, adminEmail } = req.body;

  const targetAdmin = adminUsers.find(a => a.uid === uid);
  if (!targetAdmin) {
    return res.status(404).json({ error: 'Administrator not found.' });
  }

  // Prevent modifying the last super admin's role
  const activeSuperAdmins = adminUsers.filter(a => a.role === 'super_admin' && a.status !== 'suspended');
  if (targetAdmin.role === 'super_admin' && activeSuperAdmins.length <= 1) {
    return res.status(400).json({ error: 'Cannot modify permissions of the only active Super Administrator.' });
  }

  const beforeState = { permissions: targetAdmin.permissions };
  targetAdmin.permissions = { ...targetAdmin.permissions, ...permissions };
  const afterState = { permissions: targetAdmin.permissions };
  saveAdminTeam();

  logAdminAction(
    adminEmail || verifiedAdmin.email,
    'super_admin',
    'ADMIN_PERMISSIONS_UPDATED',
    { targetUid: uid, targetEmail: targetAdmin.email },
    targetAdmin.email,
    'Super Admin permission adjustment',
    beforeState,
    afterState
  );

  res.json({ success: true, admin: targetAdmin });
});

// Suspend or Reactivate Admin (Super Admin only - Section 10)
app.post('/api/admin/team/:uid/status', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can suspend or activate administrators.' });
  }

  const { uid } = req.params;
  const { status, reason, adminEmail } = req.body;

  if (!status || !['active', 'suspended'].includes(status)) {
    return res.status(400).json({ error: 'Valid status (active or suspended) is required.' });
  }

  const targetAdmin = adminUsers.find(a => a.uid === uid);
  if (!targetAdmin) {
    return res.status(404).json({ error: 'Administrator not found.' });
  }

  // Protect the last active Super Admin
  if (targetAdmin.role === 'super_admin' && status === 'suspended') {
    const activeSuperAdmins = adminUsers.filter(a => a.role === 'super_admin' && a.status !== 'suspended');
    if (activeSuperAdmins.length <= 1) {
      return res.status(400).json({ error: 'Safety protection: Cannot suspend the last active Super Administrator.' });
    }
  }

  const beforeState = { status: targetAdmin.status };
  targetAdmin.status = status;
  const afterState = { status: targetAdmin.status };
  saveAdminTeam();

  logAdminAction(
    adminEmail || verifiedAdmin.email,
    'super_admin',
    status === 'suspended' ? 'ADMIN_SUSPENDED' : 'ADMIN_REACTIVATED',
    { targetUid: uid, targetEmail: targetAdmin.email, reason },
    targetAdmin.email,
    reason || 'Account status toggle',
    beforeState,
    afterState
  );

  res.json({ success: true, admin: targetAdmin });
});

// Delete / Remove Admin (Super Admin only - Section 10)
app.delete('/api/admin/team/:uid', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can remove team members.' });
  }

  const { uid } = req.params;
  const adminEmail = (req.query.adminEmail as string) || verifiedAdmin.email;

  const targetIndex = adminUsers.findIndex(a => a.uid === uid);
  if (targetIndex === -1) {
    return res.status(404).json({ error: 'Administrator not found.' });
  }

  const targetAdmin = adminUsers[targetIndex];
  if (targetAdmin.role === 'super_admin') {
    const activeSuperAdmins = adminUsers.filter(a => a.role === 'super_admin' && a.status !== 'suspended');
    if (activeSuperAdmins.length <= 1) {
      return res.status(400).json({ error: 'Safety protection: Cannot remove the last active Super Administrator.' });
    }
  }

  adminUsers.splice(targetIndex, 1);
  saveAdminTeam();

  logAdminAction(
    adminEmail,
    'super_admin',
    'ADMIN_REMOVED',
    { removedUid: uid, removedEmail: targetAdmin.email },
    targetAdmin.email,
    'Administrator account removed'
  );

  res.json({ success: true, message: `Administrator ${targetAdmin.email} removed.` });
});

// Revoke Invitation (Super Admin only - Section 3)
app.post('/api/admin/invite/:id/revoke', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can revoke invitations.' });
  }

  const { id } = req.params;
  const { adminEmail } = req.body;

  const invitation = adminInvitations.find(i => i.id === id);
  if (!invitation) {
    return res.status(404).json({ error: 'Invitation not found.' });
  }

  invitation.status = 'revoked';
  saveAdminTeam();

  logAdminAction(
    adminEmail || 'admin@bundlebay.com.gh',
    'super_admin',
    'ADMIN_INVITATION_REVOKED',
    { invitationId: id, email: invitation.email },
    invitation.email,
    'Invitation revoked by Super Admin'
  );

  res.json({ success: true, invitation });
});

// Verify Invitation Token (Public or Invited User check - Section 3)
app.get('/api/admin/invite/verify/:token', (req: Request, res: Response) => {
  const { token } = req.params;

  const invitation = adminInvitations.find(i => i.token === token || i.inviteCode === token);
  if (!invitation) {
    return res.status(404).json({ valid: false, error: 'Invitation code not found or invalid.' });
  }

  if (invitation.status === 'revoked') {
    return res.status(400).json({ valid: false, error: 'This invitation has been revoked by the administrator.' });
  }
  if (invitation.status === 'accepted') {
    return res.status(400).json({ valid: false, error: 'This invitation has already been accepted and consumed.' });
  }
  if (new Date(invitation.expiresAt) < new Date()) {
    return res.status(400).json({ valid: false, error: 'This invitation has expired (48 hour validity exceeded).' });
  }

  res.json({
    valid: true,
    invitation: {
      email: invitation.email,
      role: invitation.role,
      permissions: invitation.permissions,
      invitedBy: invitation.invitedBy,
      expiresAt: invitation.expiresAt
    }
  });
});

// Accept Invitation (Single-use token consumption - Section 3)
app.post('/api/admin/invite/accept', (req: Request, res: Response) => {
  const { token, name } = req.body;

  const invitation = adminInvitations.find(i => i.token === token || i.inviteCode === token);
  if (!invitation) {
    return res.status(404).json({ error: 'Invitation not found or invalid.' });
  }

  if (invitation.status !== 'pending') {
    return res.status(400).json({ error: `Invitation is no longer pending (status: ${invitation.status}).` });
  }
  if (new Date(invitation.expiresAt) < new Date()) {
    return res.status(400).json({ error: 'This invitation has expired.' });
  }

  // Mark invitation consumed (single-use)
  invitation.status = 'accepted';

  // Check if admin already exists or create new
  let adminUser = adminUsers.find(a => a.email.toLowerCase() === invitation.email.toLowerCase());
  if (adminUser) {
    adminUser.role = invitation.role;
    adminUser.permissions = invitation.permissions;
    adminUser.status = 'active';
  } else {
    const createdAdmin: UserAccount = {
      uid: `adm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      email: invitation.email,
      displayName: name || invitation.email.split('@')[0],
      phone: '+233000000000',
      role: invitation.role,
      isEmailVerified: true,
      createdAt: new Date().toISOString(),
      mfaEnabled: true,
      status: 'active',
      lastLoginAt: new Date().toISOString(),
      permissions: invitation.permissions
    };
    adminUser = createdAdmin;
    adminUsers.push(createdAdmin);
  }

  saveAdminTeam();
  const signedToken = createAdminSessionToken(adminUser);

  logAdminAction(
    adminUser.email,
    adminUser.role,
    'ADMIN_INVITATION_ACCEPTED',
    { invitationId: invitation.id, email: invitation.email, role: invitation.role },
    adminUser.email,
    'Administrator joined team through invitation link'
  );

  res.json({ success: true, adminUser, adminToken: signedToken, token: signedToken });
});

// Enhanced Invite New Admin (Super Admin only - Section 3)
app.post('/api/admin/invite', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can generate administrator invitations.' });
  }

  const { email, role, permissions, invitedBy } = req.body;

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }

  // Token and Code generation: single-use, 48h expiration
  const token = crypto.randomBytes(24).toString('hex');
  const inviteCode = `INV-${Math.random().toString(36).substring(2, 8).toUpperCase()}-${Date.now().toString().slice(-4)}`;
  const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

  const standardPermissions: AdminPermissions = {
    canViewOrders: true,
    canManageOrders: true,
    canCancelOrders: false,
    canViewCustomers: true,
    canManageCustomers: false,
    canManageProducts: true,
    canViewTransactions: true,
    canReviewFailed: true,
    canManageSupport: true,
    canViewAnalytics: true,
    canManageNotifications: false,
    canManageSettings: false,
    canManageAdmins: false
  };

  const superPermissions: AdminPermissions = {
    canViewOrders: true,
    canManageOrders: true,
    canCancelOrders: true,
    canViewCustomers: true,
    canManageCustomers: true,
    canManageProducts: true,
    canViewTransactions: true,
    canReviewFailed: true,
    canManageSupport: true,
    canViewAnalytics: true,
    canManageNotifications: true,
    canManageSettings: true,
    canManageAdmins: true
  };

  const assignedPermissions = role === 'super_admin'
    ? superPermissions
    : (permissions || standardPermissions);

  const invitation: AdminInvitation = {
    id: `inv_${Date.now()}`,
    email: email.trim().toLowerCase(),
    role: role || 'admin',
    permissions: assignedPermissions,
    invitedBy: invitedBy || 'Super Admin',
    createdAt: new Date().toISOString(),
    expiresAt,
    status: 'pending',
    inviteCode,
    token
  };

  adminInvitations.unshift(invitation);
  saveAdminTeam();

  logAdminAction(
    invitedBy || 'admin@bundlebay.com.gh',
    'super_admin',
    'ADMIN_INVITED',
    { invitedEmail: email, role, inviteCode, expiresAt },
    email,
    'Generated new administrator invitation with 48h expiry'
  );

  res.json({ success: true, invitation });
});

// List admin team & invitations (Admin only; Super Admin Purchase allowlist restricted strictly to super_admin)
app.get('/api/admin/team', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  const purchaseCfg = verifiedAdmin.role === 'super_admin'
    ? (() => {
        const authList = getAuthorizedSuperAdminPurchaseEmails();
        return {
          adminPurchaseCodeConfigured: Boolean(getAdminPurchaseCode()),
          primarySuperAdminEmail: authList.primaryEmail,
          activeSuperAdminEmails: authList.activeSuperAdminEmails,
          assignedEmails: authList.assignedEmails
        };
      })()
    : undefined;

  res.json({
    admins: adminUsers,
    invitations: adminInvitations,
    auditLogs: adminAuditLogs.slice(0, 50),
    ...(purchaseCfg ? { superAdminPurchaseConfig: purchaseCfg } : {})
  });
});

// Assign an email for Super Admin Purchase Code customer-login checkout (Super Admin only)
app.post('/api/admin/team/super-admin-purchase-emails', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can assign Super Admin purchase emails.' });
  }

  const email = normalizeAdminPurchaseEmail(req.body?.email);
  if (!email) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }

  const authList = getAuthorizedSuperAdminPurchaseEmails();
  if (email === authList.primaryEmail) {
    return res.status(400).json({ error: `${email} is already the Primary Super Admin.` });
  }
  if (authList.activeSuperAdminEmails.includes(email)) {
    return res.status(400).json({ error: `${email} already has active super_admin privileges.` });
  }
  if (superAdminPurchaseEmails.some(e => e.toLowerCase() === email)) {
    return res.status(400).json({ error: `${email} is already assigned for Super Admin Purchase Code access.` });
  }

  superAdminPurchaseEmails.push(email);
  saveAdminTeam();

  logAdminAction(
    verifiedAdmin.email,
    'super_admin',
    'SUPER_ADMIN_PURCHASE_EMAIL_ADDED',
    { assignedEmail: email },
    email,
    'Granted Super Admin Purchase Code checkout eligibility in customer login'
  );

  const updated = getAuthorizedSuperAdminPurchaseEmails();
  res.json({
    success: true,
    superAdminPurchaseConfig: {
      adminPurchaseCodeConfigured: Boolean(getAdminPurchaseCode()),
      primarySuperAdminEmail: updated.primaryEmail,
      activeSuperAdminEmails: updated.activeSuperAdminEmails,
      assignedEmails: updated.assignedEmails
    }
  });
});

// Revoke an assigned Super Admin purchase email (Super Admin only)
app.delete('/api/admin/team/super-admin-purchase-emails', verifyAdmin, (req: Request, res: Response) => {
  const verifiedAdmin = (req as any).verifiedAdmin as UserAccount;
  if (verifiedAdmin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Administrators can revoke Super Admin purchase emails.' });
  }

  const email = normalizeAdminPurchaseEmail(String(req.query.email || req.body?.email || ''));
  if (!email) {
    return res.status(400).json({ error: 'Valid email address is required.' });
  }

  const beforeLen = superAdminPurchaseEmails.length;
  superAdminPurchaseEmails = superAdminPurchaseEmails.filter(e => e.toLowerCase() !== email);
  if (superAdminPurchaseEmails.length === beforeLen) {
    return res.status(404).json({ error: `${email} was not found in assigned Super Admin purchase emails.` });
  }

  saveAdminTeam();

  logAdminAction(
    verifiedAdmin.email,
    'super_admin',
    'SUPER_ADMIN_PURCHASE_EMAIL_REMOVED',
    { removedEmail: email },
    email,
    'Revoked Super Admin Purchase Code checkout eligibility in customer login'
  );

  const updated = getAuthorizedSuperAdminPurchaseEmails();
  res.json({
    success: true,
    superAdminPurchaseConfig: {
      adminPurchaseCodeConfigured: Boolean(getAdminPurchaseCode()),
      primarySuperAdminEmail: updated.primaryEmail,
      activeSuperAdminEmails: updated.activeSuperAdminEmails,
      assignedEmails: updated.assignedEmails
    }
  });
});

// ==========================================
// BACKEND ADMINISTRATIVE WEB ACCESS LINK SYSTEM
// ==========================================

const MASTER_ADMIN_ACCESS_TOKEN =
  process.env.ADMIN_ACCESS_KEY ||
  process.env.ADMIN_DEV_PRIVATE_KEY ||
  '';

// Direct web link entry: /admin/Dev
app.get(['/admin/Dev', '/admin/dev', '/admin/DEV', '/admin-dev'], (_req: Request, res: Response) => {
  res.redirect('/#admin-dev');
});

// Verified Firebase Google/Email Admin Authentication endpoint
app.post('/api/admin/firebase-auth', async (req: Request, res: Response) => {
  if (!checkIpRateLimit(req, 'admin_fb_auth', 20, 15 * 60 * 1000)) {
    return res.status(429).json({ success: false, error: 'Too many authentication attempts. Please try again later.' });
  }

  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : String(req.body?.idToken || '').trim();
  if (!bearer) {
    return res.status(401).json({ success: false, error: 'Firebase authentication token is required.' });
  }

  const fbUser = await verifyFirebaseIdToken(bearer);
  if (!fbUser || !fbUser.email) {
    return res.status(401).json({ success: false, error: 'Invalid or expired Firebase authentication token.' });
  }

  let matched = adminUsers.find(
    a => a.email.toLowerCase() === fbUser.email.toLowerCase() && a.status !== 'suspended'
  );

  if (!matched && fbUser.emailVerified && fbUser.email.toLowerCase() === 'coverup812@gmail.com') {
    matched = {
      uid: fbUser.uid,
      email: fbUser.email,
      displayName: fbUser.name || 'Super Admin',
      phone: '+233598812715',
      role: 'super_admin',
      isEmailVerified: true,
      createdAt: new Date().toISOString(),
      status: 'active',
      permissions: {
        canViewOrders: true,
        canManageOrders: true,
        canCancelOrders: true,
        canViewCustomers: true,
        canManageCustomers: true,
        canManageProducts: true,
        canViewTransactions: true,
        canReviewFailed: true,
        canManageSupport: true,
        canViewAnalytics: true,
        canManageNotifications: true,
        canManageSettings: true,
        canManageAdmins: true
      }
    };
    adminUsers.unshift(matched);
  }

  if (!matched) {
    return res.status(403).json({
      success: false,
      error: `Access denied: "${fbUser.email}" is not an authorized BundleBay Administrator.`
    });
  }

  matched.lastLoginAt = new Date().toISOString();
  saveAdminTeam();
  const signedToken = createAdminSessionToken(matched);

  logAdminAction(
    matched.email,
    matched.role,
    'ADMIN_FIREBASE_LOGIN',
    { ip: req.ip },
    matched.email,
    'Authenticated to Control Centre with verified Firebase account'
  );

  return res.json({
    success: true,
    adminUser: matched,
    adminToken: signedToken,
    token: signedToken
  });
});

// Two-step developer admin authentication endpoint
app.post('/api/admin/dev-auth', (req: Request, res: Response) => {
  if (!checkIpRateLimit(req, 'admin_dev_auth', 15, 15 * 60 * 1000)) {
    return res.status(429).json({
      success: false,
      error: 'Too many login attempts. Please wait 15 minutes before retrying.'
    });
  }

  const { email, password, privateKey, step } = req.body || {};
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanPass = cleanEnvSecret(password);
  const cleanKey = cleanEnvSecret(privateKey);

  const TARGET_EMAIL = (process.env.SUPER_ADMIN_EMAIL || 'coverup812@gmail.com').toLowerCase();

  if (step === 'credentials' || !step) {
    if (cleanEmail !== TARGET_EMAIL || !verifyMasterOrEnvSecret(cleanPass, process.env.ADMIN_DEV_PASSWORD)) {
      return res.status(401).json({
        success: false,
        error: 'Invalid administrator email or password.'
      });
    }
    return res.json({
      success: true,
      step: 'private_key_required',
      message: 'Credentials verified. Additional master private password required.'
    });
  }

  if (step === 'verify_private_key') {
    if (cleanEmail !== TARGET_EMAIL || !verifyMasterOrEnvSecret(cleanPass, process.env.ADMIN_DEV_PASSWORD)) {
      return res.status(401).json({ success: false, error: 'Session expired. Please restart login.' });
    }
    if (!verifyMasterOrEnvSecret(cleanKey, process.env.ADMIN_DEV_PRIVATE_KEY)) {
      return res.status(401).json({
        success: false,
        error: 'Invalid private master password. Access to developer admin panel denied.'
      });
    }

    let devAdmin = adminUsers.find(a => a.email.toLowerCase() === TARGET_EMAIL);
    if (!devAdmin) {
      devAdmin = {
        uid: 'adm_dev_super',
        email: TARGET_EMAIL,
        displayName: 'Super Admin',
        phone: '+233598812715',
        role: 'super_admin',
        isEmailVerified: true,
        createdAt: new Date().toISOString(),
        status: 'active',
        permissions: {
          canViewOrders: true,
          canManageOrders: true,
          canCancelOrders: true,
          canViewCustomers: true,
          canManageCustomers: true,
          canManageProducts: true,
          canViewTransactions: true,
          canReviewFailed: true,
          canManageSupport: true,
          canViewAnalytics: true,
          canManageNotifications: true,
          canManageSettings: true,
          canManageAdmins: true
        }
      };
      adminUsers.unshift(devAdmin);
    }
    const confirmedDevAdmin = devAdmin!;
    confirmedDevAdmin.lastLoginAt = new Date().toISOString();
    saveAdminTeam();

    const signedToken = createAdminSessionToken(confirmedDevAdmin);

    logAdminAction(
      confirmedDevAdmin.email,
      'super_admin',
      'DEV_ADMIN_LOGIN',
      { ip: req.ip },
      confirmedDevAdmin.email,
      'Authenticated via secret /admin/Dev gateway with 2-step verification'
    );

    return res.json({
      success: true,
      adminUser: confirmedDevAdmin,
      token: signedToken,
      adminToken: signedToken
    });
  }

  return res.status(400).json({ error: 'Invalid step provided' });
});

app.get(['/admin-access', '/admin-portal', '/control-centre/access'], (req: Request, res: Response) => {
  const token = (req.query.token as string) || (req.query.key as string);
  if (token) {
    return res.redirect(`/#admin-access?token=${encodeURIComponent(token)}`);
  }
  return res.redirect('/#control-centre');
});

// Verify administrative access link or key
app.post('/api/admin/access-link/verify', (req: Request, res: Response) => {
  if (!checkIpRateLimit(req, 'admin_access_verify', 15, 15 * 60 * 1000)) {
    return res.status(429).json({ success: false, error: 'Too many access attempts. Please wait 15 minutes.' });
  }

  const { token, key } = req.body || {};
  const provided = cleanEnvSecret(String(token || key || ''));
  if (!provided) {
    return res.status(403).json({ success: false, error: 'Administrative access key is required.' });
  }

  // Check against configured env access/dev keys, persisted hash, default master key hash, or invitation token
  const isMasterToken = verifyMasterOrEnvSecret(provided, MASTER_ADMIN_ACCESS_TOKEN);
  const matchingInvitation = !isMasterToken
    ? adminInvitations.find(i => (i.token === provided || i.inviteCode === provided) && i.status === 'pending')
    : null;

  if (!isMasterToken && !matchingInvitation) {
    return res.status(403).json({ success: false, error: 'Invalid or expired administrative access key.' });
  }

  // Find or provision the Super Admin account
  let superAdmin = adminUsers.find(a => a.role === 'super_admin' && a.status === 'active');
  if (!superAdmin) {
    const createdSuperAdmin: UserAccount = {
      uid: 'adm_super_01',
      email: 'admin@bundlebay.com.gh',
      displayName: 'Super Admin',
      phone: '+233598812715',
      role: 'super_admin',
      isEmailVerified: true,
      createdAt: '2026-01-01T00:00:00Z',
      mfaEnabled: true,
      status: 'active',
      lastLoginAt: new Date().toISOString(),
      permissions: {
        canViewOrders: true,
        canManageOrders: true,
        canCancelOrders: true,
        canViewCustomers: true,
        canManageCustomers: true,
        canManageProducts: true,
        canViewTransactions: true,
        canReviewFailed: true,
        canManageSupport: true,
        canViewAnalytics: true,
        canManageNotifications: true,
        canManageSettings: true,
        canManageAdmins: true,
        canManageTeam: true
      }
    };
    superAdmin = createdSuperAdmin;
    adminUsers.unshift(createdSuperAdmin);
  } else {
    superAdmin.lastLoginAt = new Date().toISOString();
  }

  saveAdminTeam();
  const signedToken = createAdminSessionToken(superAdmin);

  logAdminAction(
    superAdmin.email,
    'super_admin',
    'ADMIN_ACCESS_LINK_AUTHENTICATED',
    { ip: req.ip, userAgent: req.headers['user-agent'] },
    superAdmin.email,
    'Authenticated to Control Centre via authorized access key'
  );

  res.json({
    success: true,
    adminUser: superAdmin,
    adminToken: signedToken,
    token: signedToken
  });
});

// Get current Control Centre path (protected: never expose secret keys publicly)
app.get('/api/admin/access-link/current', verifyAdmin, (_req: Request, res: Response) => {
  res.json({
    path: '/#control-centre',
    directUrl: '/#control-centre'
  });
});

// ==========================================
// V4 CUSTOMER & ADMIN ROUTES:
// PRICE ALERTS, SUPPORT TICKETS, NOTIFICATIONS, VERIFICATION LOGS
// ==========================================

async function resolveCallerIdentity(req: Request): Promise<{ userId: string; userEmail: string; displayName: string; verified: boolean }> {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (bearer) {
    const fbUser = await verifyFirebaseIdToken(bearer);
    if (fbUser) {
      return {
        userId: fbUser.uid,
        userEmail: fbUser.email.toLowerCase(),
        displayName: String(req.headers['x-user-name'] || fbUser.name || '').trim(),
        verified: true
      };
    }
  }

  if (SERVER_TEST_MODE) {
    const userId = String(req.headers['x-user-id'] || req.query.userId || req.body?.userId || '').trim();
    const userEmail = String(req.headers['x-user-email'] || req.query.userEmail || req.body?.userEmail || '').trim().toLowerCase();
    const displayName = String(req.headers['x-user-name'] || req.body?.customerName || '').trim();
    return { userId, userEmail, displayName, verified: Boolean(userId || userEmail) };
  }

  return { userId: '', userEmail: '', displayName: '', verified: false };
}

function isOwnerMatch(recordUserId: string | undefined, recordEmail: string | undefined, caller: { userId: string; userEmail: string }): boolean {
  const byId = Boolean(caller.userId && recordUserId && caller.userId === recordUserId);
  const byEmail = Boolean(caller.userEmail && recordEmail && caller.userEmail.toLowerCase() === recordEmail.toLowerCase());
  return byId || byEmail;
}

function sanitizeTicketForCustomer(ticket: SupportTicket): Omit<SupportTicket, 'internalNotes'> {
  const { internalNotes: _hidden, ...publicTicket } = ticket;
  return {
    ...publicTicket,
    messages: (publicTicket.messages || []).filter(m => !m.isInternalNote)
  };
}

// --- CUSTOMER PRICE ALERTS ---

app.get('/api/price-alerts', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Authentication required to view your price alerts.' });
  }
  const owned = priceAlerts
    .filter(a => isOwnerMatch(a.userId, a.userEmail, caller))
    .map(a => {
      const liveProduct = products.find(p => p.id === a.bundleId);
      return liveProduct ? { ...a, currentPriceGhs: liveProduct.priceGhs } : a;
    });
  res.json({
    alerts: owned,
    monitorTelemetry: {
      schedulerActive: priceMonitorTelemetry.schedulerActive,
      intervalSeconds: priceMonitorTelemetry.intervalSeconds,
      lastRunAt: priceMonitorTelemetry.lastRunAt
    }
  });
});

app.post('/api/price-alerts', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Please sign in to create a price alert.' });
  }

  const { bundleId, targetPriceGhs } = req.body;
  const product = products.find(p => p.id === bundleId);
  if (!product) {
    return res.status(404).json({ error: 'Selected bundle not found in catalogue.' });
  }

  const parsedTarget = Number(targetPriceGhs);
  if (!Number.isFinite(parsedTarget) || parsedTarget <= 0 || parsedTarget > 10000) {
    return res.status(400).json({ error: 'Target price must be a valid positive amount in GHS.' });
  }

  // Prevent duplicate active alert for same user + bundle + target price
  const duplicate = priceAlerts.find(a =>
    isOwnerMatch(a.userId, a.userEmail, caller) &&
    a.bundleId === product.id &&
    a.status === 'active' &&
    Math.abs(a.targetPriceGhs - parsedTarget) < 0.001
  );
  if (duplicate) {
    return res.status(409).json({ error: 'You already have an active price alert for this bundle at that target price.' });
  }

  const now = new Date().toISOString();
  const netOpen =
    (product.network === 'MTN' && systemConfig.mtnEnabled) ||
    (product.network === 'Telecel' && systemConfig.telecelEnabled) ||
    (product.network === 'AT' && systemConfig.atEnabled);
  const alreadyMet = product.inStock && netOpen && product.priceGhs <= parsedTarget;

  const newAlert: PriceAlert = {
    id: `ALT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
    userId: caller.userId || caller.userEmail,
    userEmail: caller.userEmail || caller.userId,
    network: product.network,
    bundleId: product.id,
    bundleName: product.name,
    bundleSize: `${product.volumeGb} GB`,
    currentPriceGhs: product.priceGhs,
    targetPriceGhs: Number(parsedTarget.toFixed(2)),
    status: alreadyMet ? 'triggered' : 'active',
    createdAt: now,
    updatedAt: now,
    lastCheckedAt: now,
    triggeredAt: alreadyMet ? now : undefined,
    triggeredPriceGhs: alreadyMet ? product.priceGhs : undefined,
    lastNotifiedPrice: alreadyMet ? product.priceGhs : undefined,
    notificationChannelMessage: 'In-app notifications enabled (external email/push service not configured)'
  };

  priceAlerts.unshift(newAlert);
  savePriceAlerts();

  if (alreadyMet) {
    pushNotification({
      userId: newAlert.userId,
      userEmail: newAlert.userEmail,
      type: 'price_alert',
      title: `Price Target Already Met: ${product.name}`,
      message: `${product.name} is currently GH₵ ${product.priceGhs.toFixed(2)}, which already meets your GH₵ ${newAlert.targetPriceGhs.toFixed(2)} alert target.`,
      linkView: 'price-alerts',
      referenceId: newAlert.id
    });
  }

  res.status(201).json({ success: true, alert: newAlert });
});

app.patch('/api/price-alerts/:id', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const alert = priceAlerts.find(a => a.id === req.params.id);
  if (!alert) return res.status(404).json({ error: 'Price alert not found.' });
  if (!isOwnerMatch(alert.userId, alert.userEmail, caller)) {
    return res.status(403).json({ error: 'You do not have permission to modify this price alert.' });
  }

  const { targetPriceGhs, status } = req.body;
  if (targetPriceGhs !== undefined) {
    const parsed = Number(targetPriceGhs);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10000) {
      return res.status(400).json({ error: 'Invalid target price.' });
    }
    alert.targetPriceGhs = Number(parsed.toFixed(2));
    alert.lastNotifiedPrice = undefined;
  }

  if (status && ['active', 'paused'].includes(status)) {
    alert.status = status;
    if (status === 'active') {
      alert.lastNotifiedPrice = undefined;
      alert.triggeredAt = undefined;
      alert.triggeredPriceGhs = undefined;
    }
  }

  alert.updatedAt = new Date().toISOString();
  savePriceAlerts();
  runPriceAlertMonitor();

  const updated = priceAlerts.find(a => a.id === alert.id) || alert;
  res.json({ success: true, alert: updated });
});

app.delete('/api/price-alerts/:id', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const idx = priceAlerts.findIndex(a => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Price alert not found.' });
  if (!isOwnerMatch(priceAlerts[idx].userId, priceAlerts[idx].userEmail, caller)) {
    return res.status(403).json({ error: 'You do not have permission to delete this price alert.' });
  }

  priceAlerts.splice(idx, 1);
  savePriceAlerts();
  res.json({ success: true });
});

// --- CUSTOMER SUPPORT TICKETS ---

const VALID_TICKET_CATEGORIES: TicketCategory[] = [
  'Payment issue',
  'Bundle not received',
  'Wrong recipient number',
  'Number verification',
  'Account problem',
  'Refund request',
  'Other'
];

function generateTicketId(): string {
  const code = Math.floor(100000 + Math.random() * 900000);
  return `BB-TKT-${code}`;
}

app.get('/api/support/tickets', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Please sign in to access your support tickets.' });
  }
  const owned = supportTickets
    .filter(t => isOwnerMatch(t.userId, t.userEmail, caller))
    .map(sanitizeTicketForCustomer);
  res.json({ tickets: owned, totalCount: owned.length });
});

app.post('/api/support/tickets', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Please sign in to create a support ticket.' });
  }

  const { category, subject, description, orderReference } = req.body;
  if (!VALID_TICKET_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Please select a valid support ticket category.' });
  }
  if (!subject || String(subject).trim().length < 4) {
    return res.status(400).json({ error: 'Please enter a clear subject (at least 4 characters).' });
  }
  if (!description || String(description).trim().length < 10) {
    return res.status(400).json({ error: 'Please describe your issue in detail (at least 10 characters).' });
  }

  const now = new Date().toISOString();
  const ticketId = generateTicketId();
  const initialMessage: TicketMessage = {
    id: `MSG-${Date.now()}-1`,
    ticketId,
    senderRole: 'customer',
    senderName: caller.displayName || caller.userEmail.split('@')[0] || 'Customer',
    senderEmail: caller.userEmail,
    body: String(description).trim(),
    createdAt: now
  };

  const newTicket: SupportTicket = {
    id: ticketId,
    userId: caller.userId || caller.userEmail,
    userEmail: caller.userEmail || caller.userId,
    customerName: caller.displayName || caller.userEmail.split('@')[0] || 'Customer',
    category,
    subject: String(subject).trim(),
    description: String(description).trim(),
    orderReference: orderReference ? String(orderReference).trim() : undefined,
    status: 'Open',
    createdAt: now,
    updatedAt: now,
    messages: [initialMessage],
    internalNotes: []
  };

  supportTickets.unshift(newTicket);
  saveSupportTickets();

  pushNotification({
    userId: newTicket.userId,
    userEmail: newTicket.userEmail,
    type: 'support_ticket',
    title: `Support Ticket Opened (${ticketId})`,
    message: `Your ticket "${newTicket.subject}" has been logged. Our support team will reply shortly.`,
    linkView: 'support-tickets',
    referenceId: ticketId
  });

  res.status(201).json({ success: true, ticket: sanitizeTicketForCustomer(newTicket) });
});

app.post('/api/support/tickets/:id/reply', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const ticket = supportTickets.find(t => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Support ticket not found.' });
  if (!isOwnerMatch(ticket.userId, ticket.userEmail, caller)) {
    return res.status(403).json({ error: 'You do not have permission to reply to this ticket.' });
  }
  if (ticket.status === 'Closed') {
    return res.status(400).json({ error: 'Closed tickets cannot receive new replies. Please open a new ticket.' });
  }

  const { body } = req.body;
  if (!body || String(body).trim().length < 2) {
    return res.status(400).json({ error: 'Reply message cannot be empty.' });
  }

  const now = new Date().toISOString();
  // Server-enforced customer senderRole so customers cannot impersonate support staff
  const reply: TicketMessage = {
    id: `MSG-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
    ticketId: ticket.id,
    senderRole: 'customer',
    senderName: caller.displayName || ticket.customerName || 'Customer',
    senderEmail: caller.userEmail || ticket.userEmail,
    body: String(body).trim(),
    createdAt: now
  };

  ticket.messages.push(reply);
  if (ticket.status === 'Awaiting Customer' || ticket.status === 'Resolved') {
    ticket.status = 'Open';
  }
  ticket.updatedAt = now;
  saveSupportTickets();

  res.json({ success: true, ticket: sanitizeTicketForCustomer(ticket) });
});

app.post('/api/support/tickets/:id/close', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const ticket = supportTickets.find(t => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Support ticket not found.' });
  if (!isOwnerMatch(ticket.userId, ticket.userEmail, caller)) {
    return res.status(403).json({ error: 'You do not have permission to close this ticket.' });
  }

  ticket.status = 'Closed';
  ticket.updatedAt = new Date().toISOString();
  saveSupportTickets();
  res.json({ success: true, ticket: sanitizeTicketForCustomer(ticket) });
});

// --- CUSTOMER IN-APP NOTIFICATIONS ---

app.get('/api/notifications', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.json({ notifications: [], unreadCount: 0 });
  }
  const owned = appNotifications.filter(n => isOwnerMatch(n.userId, n.userEmail, caller));
  res.json({
    notifications: owned,
    unreadCount: owned.filter(n => !n.read).length
  });
});

app.post('/api/notifications/:id/read', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  const notif = appNotifications.find(n => n.id === req.params.id);
  if (!notif) return res.status(404).json({ error: 'Notification not found.' });
  if (!isOwnerMatch(notif.userId, notif.userEmail, caller)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  notif.read = true;
  saveNotifications();
  res.json({ success: true, notification: notif });
});

app.post('/api/notifications/read-all', async (req: Request, res: Response) => {
  const caller = await resolveCallerIdentity(req);
  if (!caller.userId && !caller.userEmail) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  for (const n of appNotifications) {
    if (isOwnerMatch(n.userId, n.userEmail, caller)) {
      n.read = true;
    }
  }
  saveNotifications();
  res.json({ success: true });
});

// --- ADMIN SUPPORT TICKET ROUTES ---

app.get('/api/admin/tickets', verifyAdmin, (_req: Request, res: Response) => {
  const enriched = supportTickets.map(ticket => {
    const linkedOrder = ticket.orderReference
      ? orders.find(o => o.id.toUpperCase() === ticket.orderReference?.toUpperCase() || o.paymentReference === ticket.orderReference)
      : undefined;
    return {
      ...ticket,
      linkedOrder: linkedOrder || null
    };
  });
  res.json({ tickets: enriched, totalCount: enriched.length });
});

app.post('/api/admin/tickets/:id/reply', verifyAdmin, (req: Request, res: Response) => {
  const ticket = supportTickets.find(t => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });

  const { body, nextStatus, adminEmail, adminName } = req.body;
  if (!body || String(body).trim().length < 2) {
    return res.status(400).json({ error: 'Reply body cannot be empty.' });
  }

  const now = new Date().toISOString();
  const senderEmail = adminEmail || (req.headers['x-admin-email'] as string) || 'admin@bundlebay.com.gh';
  const message: TicketMessage = {
    id: `MSG-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
    ticketId: ticket.id,
    senderRole: 'admin',
    senderName: adminName || 'BundleBay Support',
    senderEmail,
    body: String(body).trim(),
    createdAt: now
  };

  ticket.messages.push(message);
  if (nextStatus && ['Open', 'In Progress', 'Awaiting Customer', 'Resolved', 'Closed'].includes(nextStatus)) {
    ticket.status = nextStatus;
  } else if (ticket.status === 'Open') {
    ticket.status = 'In Progress';
  }
  ticket.assignedAdminEmail = senderEmail;
  ticket.updatedAt = now;
  saveSupportTickets();

  pushNotification({
    userId: ticket.userId,
    userEmail: ticket.userEmail,
    type: 'support_ticket',
    title: `Reply on Ticket ${ticket.id}`,
    message: `Support replied to "${ticket.subject}" (Status: ${ticket.status}).`,
    linkView: 'support-tickets',
    referenceId: ticket.id
  });

  logAdminAction(
    senderEmail,
    (req.headers['x-admin-role'] as any) || 'admin',
    'TICKET_REPLIED',
    { ticketId: ticket.id, status: ticket.status },
    ticket.id,
    'Support agent responded to customer ticket'
  );

  res.json({ success: true, ticket });
});

app.post('/api/admin/tickets/:id/status', verifyAdmin, (req: Request, res: Response) => {
  const ticket = supportTickets.find(t => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });

  const { status, assignedAdminEmail, adminEmail } = req.body;
  if (!['Open', 'In Progress', 'Awaiting Customer', 'Resolved', 'Closed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid ticket status.' });
  }

  const prevStatus = ticket.status;
  ticket.status = status;
  if (assignedAdminEmail !== undefined) {
    ticket.assignedAdminEmail = assignedAdminEmail || undefined;
  }
  ticket.updatedAt = new Date().toISOString();
  saveSupportTickets();

  pushNotification({
    userId: ticket.userId,
    userEmail: ticket.userEmail,
    type: 'support_ticket',
    title: `Ticket ${ticket.id} Updated`,
    message: `Your support ticket "${ticket.subject}" status is now ${status}.`,
    linkView: 'support-tickets',
    referenceId: ticket.id
  });

  logAdminAction(
    adminEmail || (req.headers['x-admin-email'] as string) || 'admin@bundlebay.com.gh',
    (req.headers['x-admin-role'] as any) || 'admin',
    'TICKET_STATUS_UPDATED',
    { ticketId: ticket.id, prevStatus, status },
    ticket.id,
    `Updated ticket status from ${prevStatus} to ${status}`
  );

  res.json({ success: true, ticket });
});

app.post('/api/admin/tickets/:id/internal-note', verifyAdmin, (req: Request, res: Response) => {
  const ticket = supportTickets.find(t => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });

  const { body, adminEmail, adminName } = req.body;
  if (!body || String(body).trim().length < 2) {
    return res.status(400).json({ error: 'Internal note text is required.' });
  }

  const now = new Date().toISOString();
  const senderEmail = adminEmail || (req.headers['x-admin-email'] as string) || 'admin@bundlebay.com.gh';
  const note: TicketMessage = {
    id: `NOTE-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
    ticketId: ticket.id,
    senderRole: 'admin',
    senderName: adminName || senderEmail.split('@')[0],
    senderEmail,
    body: String(body).trim(),
    createdAt: now,
    isInternalNote: true
  };

  if (!ticket.internalNotes) ticket.internalNotes = [];
  ticket.internalNotes.push(note);
  ticket.updatedAt = now;
  saveSupportTickets();

  logAdminAction(
    senderEmail,
    (req.headers['x-admin-role'] as any) || 'admin',
    'TICKET_INTERNAL_NOTE_ADDED',
    { ticketId: ticket.id },
    ticket.id,
    'Added private admin-only note to ticket'
  );

  res.json({ success: true, ticket });
});

// --- ADMIN PRICE ALERTS & NUMBER VERIFICATION MONITORS ---

app.get('/api/admin/price-alerts', verifyAdmin, (_req: Request, res: Response) => {
  const enriched = priceAlerts.map(a => {
    const liveProduct = products.find(p => p.id === a.bundleId);
    return liveProduct ? { ...a, currentPriceGhs: liveProduct.priceGhs } : a;
  });
  res.json({
    alerts: enriched,
    totalCount: enriched.length,
    monitorTelemetry: priceMonitorTelemetry
  });
});

app.post('/api/admin/price-alerts/run-check', verifyAdmin, (req: Request, res: Response) => {
  const outcome = runPriceAlertMonitor();
  logAdminAction(
    (req.body?.adminEmail as string) || 'admin@bundlebay.com.gh',
    (req.headers['x-admin-role'] as any) || 'admin',
    'MANUAL_PRICE_ALERT_CHECK',
    outcome,
    'PriceAlerts',
    'Triggered manual server-side price alert check'
  );
  res.json({
    success: true,
    ...outcome,
    monitorTelemetry: priceMonitorTelemetry
  });
});

app.get('/api/admin/verifications', verifyAdmin, (_req: Request, res: Response) => {
  res.json({
    logs: verificationLogs,
    totalCount: verificationLogs.length,
    datasikaConfigured: checkApiConfigured().isDataSikaLinked,
    datamartConfigured: checkApiConfigured().isDataSikaLinked
  });
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', port: PORT, mode: process.env.NODE_ENV || 'development', timestamp: new Date().toISOString() });
});

// Ensure unknown /api/* endpoints return JSON 404 instead of SPA HTML
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Safe Express error handler (prevents malformed JSON or runtime exceptions from crashing or leaking stack traces)
app.use((err: any, _req: Request, res: Response, _next: any) => {
  console.error('[BundleBay] Unhandled server error:', err?.message || err);
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON request payload.' });
  }
  res.status(err?.status || 500).json({ error: 'Internal server error.' });
});

// Public SEO robots.txt & sitemap.xml (keeps admin routes unindexed)
app.get('/robots.txt', (req: Request, res: Response) => {
  const baseUrl =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/+$/, '')
      : `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /control-centre',
      'Disallow: /admin',
      'Disallow: /admin-portal',
      'Disallow: /admin-access',
      'Disallow: /api/',
      `Sitemap: ${baseUrl}/sitemap.xml`
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req: Request, res: Response) => {
  const baseUrl =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/+$/, '')
      : `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
  const publicPaths = ['/', '/tracking', '/price-alerts', '/support/tickets', '/faq', '/about', '/terms', '/privacy', '/refund-policy'];
  const urls = publicPaths
    .map(p => `<url><loc>${baseUrl}${p}</loc><changefreq>daily</changefreq><priority>${p === '/' ? '1.0' : '0.7'}</priority></url>`)
    .join('');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
});

// ==========================================
// VITE DEV SERVER / PRODUCTION SERVING
// ==========================================

async function startServer() {
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (path.basename(SERVER_DIRNAME) === 'dist' && fs.existsSync(path.resolve(DIST_DIR, 'index.html')));

  if (!isProd && !IS_SERVERLESS) {
    const vitePkg = 'vite';
    const vitePromise = import(/* @vite-ignore */ vitePkg).then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
          watch: null,
          allowedHosts: true
        },
        appType: 'spa'
      })
    );

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const indexHtmlPath = path.resolve(DIST_DIR, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      console.error(`[BundleBay] Missing production build at ${indexHtmlPath}. Run "npm run build" first.`);
    }
    app.use(express.static(DIST_DIR, { maxAge: '1h', index: false }));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(503).send('Application bundle is building or unavailable.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[BundleBay] Backend running on port ${PORT} (${isProd ? 'production' : 'development'})`);
    // Hydrate complete Firestore persistent state & sync orders, then start automatic carrier delivery verification
    void ensureHydrated().then(() => {
      startAutoDeliveryVerificationLoop();
    });
    scheduleOrdersFirestoreSync();
  });

  // Graceful shutdown for Cloud Run / container hosts (SIGTERM/SIGINT)
  const shutdown = (signal: string) => {
    console.log(`[BundleBay] Received ${signal}, flushing persistent state...`);
    if (autoDeliveryPollerTimer) {
      clearInterval(autoDeliveryPollerTimer);
      autoDeliveryPollerTimer = null;
    }
    saveOrders();
    saveTransactions();
    saveCustomers();
    saveWalletTransactions();
    saveSystemConfig();
    saveProductsState();
    savePriceAlerts();
    saveSupportTickets();
    saveNotifications();
    saveVerificationLogs();
    saveAdminTeam();
    saveAdminAudit();
    savePromoCodes();
    saveAiAdminRequests();
    saveAgentSites();
    saveAgentCustomers();
    saveAiConversations();
    saveAdminAiConversations();
    void flushAllToFirestore().finally(() => {
      server.close(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (!IS_SERVERLESS) {
  startServer();
}

export default app;
