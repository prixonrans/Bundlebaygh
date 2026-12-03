import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Wallet,
  Plus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Lock,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  ExternalLink,
  UserCheck,
  Gift,
  Copy,
  Check,
  RotateCcw,
  Send
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { auth } from '../lib/firebase';
import { GiftVoucherRecord } from '../types';
import { CelebrationConfetti } from './CelebrationConfetti';

interface WalletTopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  suggestedMinAmountGhs?: number;
  onOpenAuth: () => void;
  onTopUpSuccess?: (newBalanceGhs: number) => void;
}

const PRESET_AMOUNTS = [10, 20, 50, 100, 200, 500];
const PAYSTACK_FEE_RATE = 0.04;

export const WalletTopUpModal: React.FC<WalletTopUpModalProps> = ({
  isOpen,
  onClose,
  suggestedMinAmountGhs,
  onOpenAuth,
  onTopUpSuccess
}) => {
  const {
    user,
    isAuthenticated,
    walletBalanceGhs,
    walletTransactions,
    walletLoading,
    refreshWallet
  } = useAuth();

  const [amountInput, setAmountInput] = useState<string>('50');
  const [step, setStep] = useState<'form' | 'processing' | 'success' | 'failed'>('form');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paystackAuthUrl, setPaystackAuthUrl] = useState<string | null>(null);
  const [lastCreditedGhs, setLastCreditedGhs] = useState<number>(0);
  const [lastFeeGhs, setLastFeeGhs] = useState<number>(0);
  const [paystackConfigured, setPaystackConfigured] = useState<boolean>(true);
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState<string>('');
  const [modalMode, setModalMode] = useState<'topup' | 'gift_send' | 'gift_claim'>('topup');
  const [myVouchers, setMyVouchers] = useState<GiftVoucherRecord[]>([]);
  const [giftAmountInput, setGiftAmountInput] = useState<string>('10');
  const [giftRecipientInput, setGiftRecipientInput] = useState<string>('');
  const [giftNoteInput, setGiftNoteInput] = useState<string>('');
  const [claimCodeInput, setClaimCodeInput] = useState<string>('');
  const [voucherBusy, setVoucherBusy] = useState<boolean>(false);
  const [voucherBanner, setVoucherBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadMyVouchers = async () => {
    if (!auth.currentUser) return;
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/vouchers/mine', { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setMyVouchers(Array.isArray(data.vouchers) ? data.vouchers : []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setStep('form');
    setErrorMessage(null);
    setVoucherBanner(null);
    setPaystackAuthUrl(null);
    if (suggestedMinAmountGhs && suggestedMinAmountGhs >= 5) {
      setAmountInput(String(Math.ceil(suggestedMinAmountGhs)));
    }
    if (auth.currentUser) {
      refreshWallet();
      loadMyVouchers();
    }
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!d) return;
        setPaystackConfigured(Boolean(d.paystackConfigured));
        setMaintenanceMode(Boolean(d.maintenanceMode));
        setMaintenanceMessage(String(d.maintenanceMessage || ''));
      })
      .catch(() => {});
  }, [isOpen, suggestedMinAmountGhs, refreshWallet]);

  const parsedCreditAmount = useMemo(() => {
    const n = Number(amountInput);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Number(n.toFixed(2));
  }, [amountInput]);

  const feeGhs = useMemo(() => Number((parsedCreditAmount * PAYSTACK_FEE_RATE).toFixed(2)), [parsedCreditAmount]);
  const totalPayableGhs = useMemo(() => Number((parsedCreditAmount + feeGhs).toFixed(2)), [parsedCreditAmount, feeGhs]);

  const isAmountValid = parsedCreditAmount >= 5 && parsedCreditAmount <= 50000;

  const handleStartTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setPaystackAuthUrl(null);

    if (!isAuthenticated || !auth.currentUser) {
      onClose();
      onOpenAuth();
      return;
    }

    if (maintenanceMode) {
      setErrorMessage(maintenanceMessage || 'Storefront checkout is temporarily in maintenance mode.');
      return;
    }

    if (!paystackConfigured) {
      setErrorMessage('Paystack payment gateway is not configured on this server. Wallet top-ups cannot be simulated.');
      return;
    }

    if (!isAmountValid) {
      setErrorMessage('Enter a top-up credit amount between GH₵ 5.00 and GH₵ 50,000.00.');
      return;
    }

    setStep('processing');
    setStatusMessage(`Initializing Paystack charge for GH₵ ${totalPayableGhs.toFixed(2)}...`);

    try {
      const headers = await getCustomerAuthHeaders();
      const createRes = await fetch('/api/wallet/topup/create', {
        method: 'POST',
        headers,
        body: JSON.stringify({ amountGhs: parsedCreditAmount })
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData?.paystackConfig?.reference) {
        throw new Error(createData?.error || 'Could not initialize wallet top-up.');
      }

      const ref: string = createData.paystackConfig.reference;
      const authUrl: string | undefined = createData.paystackConfig.authorizationUrl;
      if (authUrl) setPaystackAuthUrl(authUrl);

      const creditedAmount = Number(createData.creditAmountGhs ?? parsedCreditAmount);
      const chargedFee = Number(createData.feeGhs ?? feeGhs);

      const triggerVerification = async (paymentRef: string) => {
        setStatusMessage('Verifying Paystack payment & crediting your wallet...');
        const verifyRes = await fetch(`/api/wallet/topup/verify/${encodeURIComponent(paymentRef)}`, {
          method: 'POST',
          headers,
          body: JSON.stringify({})
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok || !verifyData?.verified) {
          throw new Error(verifyData?.error || 'Top-up verification could not be completed.');
        }
        await refreshWallet();
        const nextBal = Number(verifyData.walletBalanceGhs ?? walletBalanceGhs + creditedAmount);
        setLastCreditedGhs(creditedAmount);
        setLastFeeGhs(chargedFee);
        setStep('success');
        onTopUpSuccess?.(nextBal);
      };

      const paystackKey: string | undefined = createData.paystackConfig?.key;
      const isRealPaystackKey = Boolean(
        paystackKey && paystackKey.startsWith('pk_') && paystackKey !== 'pk_test_bundlebay_demo'
      );
      const hasPaystackPop = typeof window !== 'undefined' && (window as any).PaystackPop;

      if (hasPaystackPop && isRealPaystackKey) {
        setStatusMessage('Complete payment inside secure Paystack modal...');
        const handler = (window as any).PaystackPop.setup({
          key: paystackKey,
          email: createData.paystackConfig.email || user?.email || 'customer@bundlebay.com.gh',
          amount: createData.paystackConfig.amountInPesewas,
          currency: 'GHS',
          ref,
          onClose: () => {
            setStatusMessage('');
            setStep('form');
          },
          callback: (response: any) => {
            triggerVerification(response?.reference || ref).catch((err: any) => {
              setErrorMessage(err?.message || 'Wallet verification error.');
              setStep('failed');
            });
          }
        });
        handler.openIframe();
      } else if (authUrl) {
        setStatusMessage('Redirecting to Paystack hosted checkout...');
        window.location.href = authUrl;
      } else if (isRealPaystackKey) {
        throw new Error('Paystack checkout script failed to load. Please disable ad blockers or refresh and try again.');
      } else {
        await triggerVerification(ref);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to process wallet top-up.');
      setStep('failed');
    }
  };

  const handleMintGiftVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherBanner(null);
    const amt = Number(giftAmountInput);
    if (!Number.isFinite(amt) || amt < 5 || amt > 5000) {
      setVoucherBanner({ type: 'error', text: 'Enter a gift voucher amount between GH₵ 5.00 and GH₵ 5,000.00.' });
      return;
    }
    setVoucherBusy(true);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/vouchers/create', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amountGhs: amt,
          recipientHint: giftRecipientInput.trim() || undefined,
          note: giftNoteInput.trim() || undefined
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not create gift voucher.');
      setGiftRecipientInput('');
      setGiftNoteInput('');
      await Promise.all([refreshWallet(), loadMyVouchers()]);
      setVoucherBanner({
        type: 'success',
        text: `Gift Voucher ${data.voucher.code} (GH₵ ${data.voucher.amountGhs.toFixed(2)}) created! Copy and share it.`
      });
    } catch (err: any) {
      setVoucherBanner({ type: 'error', text: err?.message || 'Failed to create gift voucher.' });
    } finally {
      setVoucherBusy(false);
    }
  };

  const handleClaimGiftVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherBanner(null);
    if (!claimCodeInput.trim()) {
      setVoucherBanner({ type: 'error', text: 'Enter a Gift Voucher code to claim.' });
      return;
    }
    setVoucherBusy(true);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/vouchers/redeem', {
        method: 'POST',
        headers,
        body: JSON.stringify({ code: claimCodeInput.trim().toUpperCase() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not claim gift voucher.');
      setClaimCodeInput('');
      await Promise.all([refreshWallet(), loadMyVouchers()]);
      setVoucherBanner({
        type: 'success',
        text: `Claimed GH₵ ${Number(data.creditedGhs || 0).toFixed(2)} into your wallet!`
      });
    } catch (err: any) {
      setVoucherBanner({ type: 'error', text: err?.message || 'Failed to redeem gift voucher.' });
    } finally {
      setVoucherBusy(false);
    }
  };

  const handleRevokeVoucher = async (v: GiftVoucherRecord) => {
    setVoucherBusy(true);
    setVoucherBanner(null);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch(`/api/vouchers/${encodeURIComponent(v.id)}/revoke`, {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not revoke voucher.');
      await Promise.all([refreshWallet(), loadMyVouchers()]);
      setVoucherBanner({
        type: 'success',
        text: `Cancelled ${v.code} and refunded GH₵ ${Number(data.refundedGhs || v.amountGhs).toFixed(2)} to your wallet.`
      });
    } catch (err: any) {
      setVoucherBanner({ type: 'error', text: err?.message || 'Failed to revoke voucher.' });
    } finally {
      setVoucherBusy(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).then(() => {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(prev => (prev === code ? null : prev)), 2200);
    }).catch(() => {});
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-md"
          />

          {step === 'success' && (
            <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
              <CelebrationConfetti density="burst" />
            </div>
          )}

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wallet-topup-title"
            initial={{ opacity: 0, y: 48, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            className="relative z-20 w-full max-w-lg bg-white/98 dark:bg-slate-900/98 backdrop-blur-xl rounded-3xl shadow-2xl border border-sky-200/80 dark:border-slate-800 overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F4FAFC]/80 dark:bg-slate-950/50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-700 dark:bg-cyan-500 text-white dark:text-slate-950 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wide text-sky-700 dark:text-cyan-400">
                    BundleBay Wallet &amp; Rewards
                  </span>
                  <h3 id="wallet-topup-title" className="font-display text-lg font-bold text-slate-950 dark:text-white leading-tight">
                    {modalMode === 'topup' ? 'Top Up Balance' : modalMode === 'gift_send' ? 'Send Data Gift Voucher' : 'Claim Gift Voucher'}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close wallet top-up"
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {!isAuthenticated || !auth.currentUser ? (
                <div className="p-6 rounded-2xl bg-[#F4FAFC] dark:bg-slate-800/60 border border-sky-200/80 dark:border-slate-700 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-cyan-400 flex items-center justify-center mx-auto">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="font-display text-base font-bold text-slate-950 dark:text-white">
                      Sign In Required for Wallet Top-Ups
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Sign in with your BundleBay account to hold a persistent GH₵ wallet balance, top up via Paystack MoMo/Card (+4% fee), and pay instantly at checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Sign In / Create Account
                  </button>
                </div>
              ) : step === 'form' ? (
                <div className="space-y-5">
                  {/* Live Balance Card */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-[#073B4C] via-[#0B4F6C] to-sky-700 text-white space-y-2.5 shadow-md">
                    <div className="flex items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <span className="text-[11px] font-medium text-cyan-200 block">
                          Current Wallet Balance
                        </span>
                        <div className="font-display text-2xl sm:text-3xl font-bold tabular-nums">
                          {walletLoading ? 'Loading...' : `GH₵ ${walletBalanceGhs.toFixed(2)}`}
                        </div>
                        <span className="text-[11px] text-sky-100/80 block">
                          {user?.email} · Instant zero-fee spend at checkout
                        </span>
                      </div>
                      <ShieldCheck className="w-8 h-8 text-cyan-300/80 shrink-0" />
                    </div>
                  </div>

                  {/* 3-Mode Selector */}
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setModalMode('topup');
                        setVoucherBanner(null);
                      }}
                      className={`py-2 px-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        modalMode === 'topup'
                          ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-cyan-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Top Up
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalMode('gift_send');
                        setVoucherBanner(null);
                      }}
                      className={`py-2 px-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                        modalMode === 'gift_send'
                          ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-cyan-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Send Gift</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalMode('gift_claim');
                        setVoucherBanner(null);
                      }}
                      className={`py-2 px-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        modalMode === 'gift_claim'
                          ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-cyan-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Claim Code
                    </button>
                  </div>

                  {modalMode === 'topup' ? (
                    <form onSubmit={handleStartTopUp} className="space-y-5">
                      {!paystackConfigured && (
                        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            Paystack gateway credentials are not yet configured on this server. Live wallet top-ups require Paystack keys.
                          </span>
                        </div>
                      )}

                      {/* Preset Top-Up Amounts */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Amount to Credit to Wallet (GH₵)
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {PRESET_AMOUNTS.map((preset) => {
                            const isSelected = Number(amountInput) === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setAmountInput(String(preset))}
                                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                                  isSelected
                                    ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                                    : 'bg-[#F4FAFC] dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-sky-200/80 dark:border-slate-700 hover:border-sky-400'
                                }`}
                              >
                                GH₵ {preset}
                              </button>
                            );
                          })}
                        </div>

                        <div className="relative pt-1">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 dark:text-slate-400 pt-1">
                            GH₵
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="5"
                            max="50000"
                            required
                            value={amountInput}
                            onChange={(e) => setAmountInput(e.target.value)}
                            placeholder="Enter custom amount (min 5.00)"
                            className="w-full pl-12 pr-4 py-3 text-sm font-bold font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-600"
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Minimum top-up: GH₵ 5.00 · Maximum per transaction: GH₵ 50,000.00
                        </p>
                      </div>

                      {/* Exact 4% Paystack Fee Breakdown */}
                      <div className="p-4 rounded-2xl bg-[#F4FAFC] dark:bg-slate-800/60 border border-sky-200/80 dark:border-slate-700 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-300">Wallet Credit Amount</span>
                          <span className="font-mono font-semibold text-slate-950 dark:text-white tabular-nums">
                            GH₵ {parsedCreditAmount.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-300">Paystack Processing Fee (4%)</span>
                          <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                            + GH₵ {feeGhs.toFixed(2)}
                          </span>
                        </div>
                        <div className="pt-2 border-t border-sky-200/70 dark:border-slate-700 flex items-center justify-between text-sm">
                          <span className="font-bold text-slate-950 dark:text-white">Total Charged via Paystack</span>
                          <span className="font-display font-bold text-lg text-sky-700 dark:text-cyan-400 tabular-nums">
                            GH₵ {totalPayableGhs.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {errorMessage && (
                        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                          {errorMessage}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={!isAmountValid || !paystackConfigured || maintenanceMode}
                        className="w-full py-3.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold shadow-md shadow-sky-700/20 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <Lock className="w-4 h-4" />
                        <span>Pay GH₵ {totalPayableGhs.toFixed(2)} to Credit GH₵ {parsedCreditAmount.toFixed(2)}</span>
                      </button>
                    </form>
                  ) : modalMode === 'gift_send' ? (
                    <div className="space-y-4">
                      {voucherBanner && (
                        <div className={`p-3 rounded-xl border text-xs ${
                          voucherBanner.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}>
                          {voucherBanner.text}
                        </div>
                      )}

                      <form onSubmit={handleMintGiftVoucher} className="space-y-3 text-xs">
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          Create a shareable Data Gift Voucher from your wallet balance. Anyone with the code can redeem it to buy bundles, or you can revoke an unredeemed voucher anytime for a full refund.
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Gift Value (GH₵)
                            </label>
                            <input
                              type="number"
                              min="5"
                              max="5000"
                              step="0.5"
                              required
                              value={giftAmountInput}
                              onChange={(e) => setGiftAmountInput(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono font-bold"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              For (Optional Name)
                            </label>
                            <input
                              type="text"
                              value={giftRecipientInput}
                              onChange={(e) => setGiftRecipientInput(e.target.value)}
                              placeholder="e.g. Ama / Campus group"
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Gift Note (Optional)
                          </label>
                          <input
                            type="text"
                            value={giftNoteInput}
                            onChange={(e) => setGiftNoteInput(e.target.value)}
                            placeholder="Enjoy free data bundles!"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={voucherBusy || walletBalanceGhs < Number(giftAmountInput || 0)}
                          className="w-full py-3 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Send className="w-4 h-4" />
                          <span>
                            {voucherBusy ? 'Creating Voucher...' : `Create GH₵ ${Number(giftAmountInput || 0).toFixed(2)} Gift Voucher`}
                          </span>
                        </button>
                      </form>

                      {myVouchers.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Your Gift Vouchers ({myVouchers.length})
                          </h4>
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                            {myVouchers.map((v) => (
                              <div key={v.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-slate-900 dark:text-white">{v.code}</span>
                                    <span className="font-mono font-bold text-sky-700 dark:text-cyan-400">
                                      GH₵ {v.amountGhs.toFixed(2)}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-slate-500 truncate">
                                    Status: {v.status}
                                    {v.recipientHint ? ` · For ${v.recipientHint}` : ''}
                                    {v.claimedByEmail ? ` · Claimed by ${v.claimedByEmail}` : ''}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyCode(v.code)}
                                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center gap-1"
                                  >
                                    {copiedCode === v.code ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                    <span>{copiedCode === v.code ? 'Copied' : 'Copy'}</span>
                                  </button>
                                  {v.status === 'active' && (
                                    <button
                                      type="button"
                                      disabled={voucherBusy}
                                      onClick={() => handleRevokeVoucher(v)}
                                      title="Cancel & refund to wallet"
                                      className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[10px] font-semibold hover:bg-rose-100 cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Refund</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {voucherBanner && (
                        <div className={`p-3 rounded-xl border text-xs ${
                          voucherBanner.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}>
                          {voucherBanner.text}
                        </div>
                      )}

                      <form onSubmit={handleClaimGiftVoucher} className="space-y-3 text-xs">
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          Received a Gift Voucher code? Enter it below to add its GH₵ value directly into your wallet balance with zero fees.
                        </p>
                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Voucher Code
                          </label>
                          <input
                            type="text"
                            required
                            value={claimCodeInput}
                            onChange={(e) => setClaimCodeInput(e.target.value.toUpperCase())}
                            placeholder="e.g. BBGIFT-A8K2M9Q4"
                            className="w-full px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono text-sm uppercase tracking-wider"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={voucherBusy || !claimCodeInput.trim()}
                          className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Gift className="w-4 h-4" />
                          <span>{voucherBusy ? 'Claiming...' : 'Redeem Voucher to Wallet'}</span>
                        </button>
                      </form>
                    </div>
                  )}

                  {/* Recent Wallet Activity */}
                  {walletTransactions.length > 0 && (
                    <div className="pt-2 space-y-2">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Recent Wallet Activity
                      </h4>
                      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                        {walletTransactions.slice(0, 6).map((wt) => {
                          const isCredit =
                            wt.type === 'topup' ||
                            wt.type === 'refund' ||
                            wt.type === 'voucher_claim' ||
                            wt.type === 'admin_credit' ||
                            (wt.type === 'admin_set' && wt.balanceAfterGhs >= wt.balanceBeforeGhs);
                          return (
                            <div key={wt.id} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                  isCredit
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                                }`}>
                                  {isCredit ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 dark:text-white truncate">{wt.note}</p>
                                  <p className="text-[10px] text-slate-400">
                                    {new Date(wt.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                    {wt.status === 'pending' ? ' · Pending' : ''}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className={`font-mono font-bold tabular-nums ${
                                  isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                }`}>
                                  {isCredit ? '+' : '-'}GH₵ {wt.amountGhs.toFixed(2)}
                                </span>
                                <span className="block text-[10px] text-slate-400 tabular-nums">
                                  Bal: GH₵ {wt.balanceAfterGhs.toFixed(2)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : step === 'processing' ? (
                <div className="py-10 text-center space-y-4">
                  <Loader2 className="w-12 h-12 text-sky-600 dark:text-cyan-400 animate-spin mx-auto" />
                  <div className="space-y-1">
                    <h4 className="font-display text-base font-bold text-slate-950 dark:text-white">
                      Processing Wallet Top-Up
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{statusMessage}</p>
                  </div>
                  {paystackAuthUrl && (
                    <a
                      href={paystackAuthUrl}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-xs font-semibold text-sky-800 dark:text-cyan-300 hover:bg-sky-100"
                    >
                      <span>Open Paystack Hosted Checkout</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ) : step === 'success' ? (
                <div className="py-6 text-center space-y-5">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                      Wallet Credited!
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      GH₵ {lastCreditedGhs.toFixed(2)} added to your wallet (4% Paystack fee: GH₵ {lastFeeGhs.toFixed(2)}).
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F4FAFC] dark:bg-slate-800/70 border border-emerald-200 dark:border-emerald-800/60">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Updated Wallet Balance</span>
                    <span className="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      GH₵ {walletBalanceGhs.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setStep('form')}
                      className="flex-1 py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Top Up Again</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 py-3 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                    <AlertCircle className="w-8 h-8" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                      Top-Up Could Not Complete
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm mx-auto leading-relaxed">
                      {errorMessage || 'An unexpected error occurred during wallet funding.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMessage(null);
                        setStep('form');
                      }}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Try Again
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
