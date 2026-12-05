import { ReferralSummary } from '../types';
import { getCustomerAuthHeaders } from './authHeaders';

const PENDING_REF_STORAGE_KEY = 'bundlebay_pending_ref_code';

export const UNVERIFIED_MTN_NOTICE = {
  title: 'Unverified MTN Number — Delivery Notice',
  body:
    "You can still submit your order. Please note that because this number is not yet verified under MTN Up2U, early delivery isn't guaranteed and may take a few weeks—or occasionally up to a month—to process. If you'd like your number verified sooner so future orders arrive much faster, you may continue to checkout.",
  confirmLabel: 'I understand early delivery is not guaranteed — Continue to Checkout'
};

export function normalizeReferralCodeClient(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 20);
}

export function captureReferralCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('ref') || params.get('referral') || '';
    const clean = normalizeReferralCodeClient(raw);
    if (clean && clean.length >= 4) {
      localStorage.setItem(PENDING_REF_STORAGE_KEY, clean);
      return clean;
    }
  } catch {
    // Ignore storage restriction errors
  }
  return '';
}

export function getPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeReferralCodeClient(localStorage.getItem(PENDING_REF_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_REF_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export async function fetchMyReferrals(): Promise<ReferralSummary | null> {
  try {
    const headers = await getCustomerAuthHeaders();
    if (!headers['Authorization']) return null;
    const res = await fetch('/api/referrals/me', { headers });
    if (!res.ok) return null;
    return (await res.json()) as ReferralSummary;
  } catch {
    return null;
  }
}

export async function attributeReferralCode(
  referralCode: string,
  phone?: string
): Promise<{ ok: boolean; summary?: ReferralSummary; error?: string }> {
  const clean = normalizeReferralCodeClient(referralCode);
  if (!clean) {
    return { ok: false, error: 'Enter a valid referral code.' };
  }
  try {
    const headers = await getCustomerAuthHeaders();
    if (!headers['Authorization']) {
      return { ok: false, error: 'Sign in to apply a referral code.' };
    }
    const res = await fetch('/api/referrals/attribute', {
      method: 'POST',
      headers,
      body: JSON.stringify({ referralCode: clean, phone })
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Could not apply referral code.' };
    }
    clearPendingReferralCode();
    return { ok: true, summary: data?.summary };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error while linking referral code.' };
  }
}
