import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Layers,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  ArrowRight,
  Lock,
  ShieldCheck,
  Zap,
  Trash2,
  Tag,
  Check,
  ExternalLink,
  MessageCircle,
  Package,
  Users,
  UserCheck,
  Info,
  Wallet,
  CreditCard,
  Plus,
  Gift,
  Key,
  Eye,
  EyeOff
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DataBundle, MomoLookupResult, OrderRecord, PublicPromoSummary, ReferralSummary } from '../types';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { auth } from '../lib/firebase';
import { parseBulkOrderInput, ParsedBulkRow, splitBulkInputSegments } from '../lib/bulkParser';
import { fetchMomoNameFast, getCachedMomoName, normalizeGhana10Digit } from '../lib/momoLookup';
import { getStoredVerifiedMtnNumber, saveVerifiedMtnNumber } from '../lib/verifiedNumbers';
import {
  UNVERIFIED_MTN_NOTICE,
  clearPendingReferralCode,
  fetchMyReferrals,
  getPendingReferralCode
} from '../lib/referrals';
import { CelebrationConfetti } from './CelebrationConfetti';
import { PostOrderReferralPrompt } from './PostOrderReferralPrompt';
import { buildChatAdminUrl } from '../lib/whatsapp';

interface BulkPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: DataBundle[];
  networkStatus: {
    mtnEnabled: boolean;
    telecelEnabled: boolean;
    atEnabled: boolean;
  };
  promosVisibleProp?: boolean;
  activePublicPromosProp?: PublicPromoSummary[];
  onOrdersCreated: (orders: OrderRecord[]) => void;
  onTrackOrder: (orderId: string) => void;
  initialRawText?: string;
  initialPromoCode?: string;
  onOpenContacts?: () => void;
  onOpenTopUp?: (shortfallGhs?: number) => void;
  onOpenAuth?: () => void;
}

type BulkStep = 'compose' | 'summary' | 'processing' | 'results' | 'failed';

export const BulkPurchaseModal: React.FC<BulkPurchaseModalProps> = ({
  isOpen,
  onClose,
  products,
  networkStatus,
  promosVisibleProp = false,
  activePublicPromosProp = [],
  onOrdersCreated,
  onTrackOrder,
  initialRawText,
  initialPromoCode,
  onOpenContacts,
  onOpenTopUp,
  onOpenAuth
}) => {
  const {
    user,
    isAuthenticated,
    walletBalanceGhs,
    canUseAdminPurchase,
    adminPurchaseCodeConfigured,
    refreshWallet
  } = useAuth();

  const [step, setStep] = useState<BulkStep>('compose');
  const [paymentMethod, setPaymentMethod] = useState<'paystack' | 'wallet' | 'admin_code'>('paystack');
  const [adminPurchaseCodeInput, setAdminPurchaseCodeInput] = useState('');
  const [showAdminPurchaseCode, setShowAdminPurchaseCode] = useState(false);
  const [rawText, setRawText] = useState('');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedRows, setVerifiedRows] = useState<ParsedBulkRow[] | null>(null);
  const [liveMomoMap, setLiveMomoMap] = useState<Record<string, MomoLookupResult>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [processingText, setProcessingText] = useState('Initializing bulk order batch...');

  const [livePurchasingEnabled, setLivePurchasingEnabled] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [apiReachable, setApiReachable] = useState(true);
  const [gatewayStatus, setGatewayStatus] = useState<{ paystack: boolean; datamart: boolean }>({
    paystack: false,
    datamart: false
  });
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [promosVisible, setPromosVisible] = useState(promosVisibleProp);
  const [activePublicPromos, setActivePublicPromos] = useState<PublicPromoSummary[]>(activePublicPromosProp);

  // Promo code state (applied across combined bulk total)
  const [promoInput, setPromoInput] = useState('');
  const [promoStatus, setPromoStatus] = useState<{
    applied: boolean;
    code: string;
    discountGhs: number;
    finalAmountGhs: number;
    description?: string;
    error?: string;
  } | null>(null);
  const [isCheckingPromo, setIsCheckingPromo] = useState(false);

  // Completed batch output
  const [batchId, setBatchId] = useState<string>('');
  const [completedOrders, setCompletedOrders] = useState<OrderRecord[]>([]);
  const [paystackAuthUrl, setPaystackAuthUrl] = useState<string | null>(null);
  const [acknowledgeUnverifiedMtn, setAcknowledgeUnverifiedMtn] = useState(false);
  const [referralSummary, setReferralSummary] = useState<ReferralSummary | null>(null);
  const [useReferralCredit, setUseReferralCredit] = useState(false);

  useEffect(() => {
    setPromosVisible(promosVisibleProp);
    setActivePublicPromos(activePublicPromosProp);
    if (!promosVisibleProp) {
      setPromoStatus(null);
    }
  }, [promosVisibleProp, activePublicPromosProp]);

  // Fetch gateway config & promo visibility when modal opens
  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/config')
      .then(async res => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error(`Unexpected /api/config response (${res.status})`);
        }
        return res.json();
      })
      .then(d => {
        setApiReachable(true);
        setConfigLoaded(true);
        setLivePurchasingEnabled(Boolean(d.livePurchasingEnabled));
        setGatewayStatus({
          paystack: Boolean(d.paystackConfigured),
          datamart: Boolean(d.datasikaConfigured ?? d.datamartConfigured)
        });
        setMaintenanceMode(Boolean(d.maintenanceMode));
        setMaintenanceMessage(String(d.maintenanceMessage || ''));
        const vis = Boolean(d.promosVisible);
        setPromosVisible(vis);
        setActivePublicPromos(Array.isArray(d.activePublicPromos) ? d.activePublicPromos : []);
        if (!vis) {
          setPromoStatus(null);
          setPromoInput('');
        }
      })
      .catch(() => {
        setApiReachable(false);
        setConfigLoaded(true);
        setLivePurchasingEnabled(false);
      });
  }, [isOpen]);

  // Reset modal cleanly when opened/closed
  useEffect(() => {
    if (isOpen) {
      setStep('compose');
      setPaymentMethod('paystack');
      setAdminPurchaseCodeInput('');
      setShowAdminPurchaseCode(false);
      setErrorMessage(null);
      setVerifiedRows(null);
      setPromoInput(initialPromoCode ? initialPromoCode.trim().toUpperCase() : '');
      setPromoStatus(null);
      setCompletedOrders([]);
      setBatchId('');
      setPaystackAuthUrl(null);
      setAcknowledgeUnverifiedMtn(false);
      setUseReferralCredit(false);
      if (initialRawText && initialRawText.trim()) {
        setRawText(initialRawText);
      }
      if (user?.email) {
        setCustomerEmail(user.email);
      }
      if (isAuthenticated && auth.currentUser) {
        void refreshWallet();
        fetchMyReferrals().then((sum) => {
          if (sum) setReferralSummary(sum);
        });
      } else {
        setReferralSummary(null);
      }
    }
  }, [isOpen, initialRawText, initialPromoCode, user?.email, isAuthenticated, refreshWallet]);

  // Live client-side parsing for instant breakdown and total calculation
  const liveParsedRows = useMemo(() => {
    if (!rawText.trim()) return [];
    return parseBulkOrderInput(rawText, products, networkStatus);
  }, [rawText, products, networkStatus]);

  // Immediately resolve registered SIM / MoMo names for valid 10-digit numbers as the user types/pastes
  useEffect(() => {
    if (!isOpen || liveParsedRows.length === 0) return;

    const candidates = liveParsedRows
      .filter((r) => Boolean(normalizeGhana10Digit(r.normalizedPhone || r.phone)) && r.network)
      .slice(0, 15);
    if (candidates.length === 0) return;

    // Seed any cached entries immediately without waiting
    const cachedUpdates: Record<string, MomoLookupResult> = {};
    const pending: Array<{ key: string; phone: string; network: NonNullable<ParsedBulkRow['network']> }> = [];
    const seen = new Set<string>();

    for (const r of candidates) {
      const clean10 = normalizeGhana10Digit(r.normalizedPhone || r.phone);
      const net = r.network!;
      if (!clean10) continue;
      const key = `${net}:${clean10}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const cached = getCachedMomoName(clean10, net);
      if (cached) {
        if (!liveMomoMap[key]) cachedUpdates[key] = cached;
      } else if (!liveMomoMap[key]) {
        pending.push({ key, phone: clean10, network: net });
      }
    }

    if (Object.keys(cachedUpdates).length > 0) {
      setLiveMomoMap((prev) => ({ ...prev, ...cachedUpdates }));
    }

    if (pending.length === 0) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      Promise.all(
        pending.map(async (item) => {
          const res = await fetchMomoNameFast(item.phone, item.network);
          return { key: item.key, res };
        })
      ).then((results) => {
        if (cancelled) return;
        const fresh: Record<string, MomoLookupResult> = {};
        for (const entry of results) {
          if (entry.res) fresh[entry.key] = entry.res;
        }
        if (Object.keys(fresh).length > 0) {
          setLiveMomoMap((prev) => ({ ...prev, ...fresh }));
        }
      });
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, liveParsedRows, liveMomoMap]);

  // Merge server verification status + fast MoMo SIM name lookup into visible rows
  const displayRows = useMemo(() => {
    return liveParsedRows.map((row, idx) => {
      const clean10 = normalizeGhana10Digit(row.normalizedPhone || row.phone);
      const fastMomo = clean10 && row.network ? liveMomoMap[`${row.network}:${clean10}`] : undefined;
      const srv = verifiedRows?.[idx];
      if (srv && srv.rawText === row.rawText && srv.normalizedPhone === row.normalizedPhone) {
        return {
          ...row,
          valid: row.valid && srv.valid,
          error: srv.error || row.error,
          mtnVerified: srv.mtnVerified,
          mtnUnverifiedNotice: srv.mtnUnverifiedNotice,
          mtnReason: srv.mtnReason,
          mtnApiStatus: srv.mtnApiStatus,
          momoLookup: srv.momoLookup || fastMomo
        };
      }
      const savedMtn = row.valid && row.network === 'MTN' && clean10 ? getStoredVerifiedMtnNumber(clean10) : null;
      return {
        ...row,
        ...(savedMtn ? { mtnVerified: true, mtnApiStatus: 'success' as const } : {}),
        ...(fastMomo ? { momoLookup: fastMomo } : {})
      };
    });
  }, [liveParsedRows, verifiedRows, liveMomoMap]);

  const validRows = useMemo(() => displayRows.filter(r => r.valid), [displayRows]);
  const invalidRows = useMemo(() => displayRows.filter(r => !r.valid), [displayRows]);
  const unverifiedMtnRows = useMemo(
    () => validRows.filter(r => r.network === 'MTN' && (r.mtnUnverifiedNotice || r.mtnApiStatus === 'rejected')),
    [validRows]
  );
  const hasUnverifiedMtnRows = unverifiedMtnRows.length > 0;
  const subtotalGhs = useMemo(
    () => Number(validRows.reduce((sum, r) => sum + r.priceGhs, 0).toFixed(2)),
    [validRows]
  );
  const totalVolumeGb = useMemo(
    () => Number(validRows.reduce((sum, r) => sum + (r.volumeGb || 0), 0).toFixed(2)),
    [validRows]
  );

  // Clear stale verification cache if user edits text
  const handleTextChange = (val: string) => {
    setRawText(val);
    setVerifiedRows(null);
    setPromoStatus(null);
    setAcknowledgeUnverifiedMtn(false);
    setErrorMessage(null);
  };

  const handleLoadExample = () => {
    const pickVol = (net: 'MTN' | 'Telecel' | 'AT', preferred: number) => {
      const exact = products.find(p => p.network === net && p.volumeGb === preferred && p.inStock);
      if (exact) return exact.volumeGb;
      const fallback = products.find(p => p.network === net && p.inStock);
      return fallback ? fallback.volumeGb : preferred;
    };

    const mtnVol = pickVol('MTN', 2);
    const telVol = pickVol('Telecel', 15);
    const atVol = pickVol('AT', 20);
    handleTextChange(`0244123456 MTN ${mtnVol}, 0501234567 TEL ${telVol}, AT 0561234567 ${atVol}`);
  };

  const handleRemoveRow = (indexToRemove: number) => {
    const segments = splitBulkInputSegments(rawText);
    const nextSegments = segments.filter((_, idx) => idx !== indexToRemove);
    handleTextChange(nextSegments.join('\n'));
  };

  const handleRemoveInvalidRows = () => {
    const segments = splitBulkInputSegments(rawText);
    const nextSegments = segments.filter((_, idx) => displayRows[idx]?.valid);
    handleTextChange(nextSegments.join('\n'));
  };

  const handleVerifyAndReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!rawText.trim() || displayRows.length === 0) {
      setErrorMessage('Enter at least one recipient order (e.g. 0591234567 MTN 2).');
      return;
    }

    if (displayRows.length > 50) {
      setErrorMessage('Maximum 50 recipient orders per bulk batch.');
      return;
    }

    setIsVerifying(true);
    try {
      const res = await fetch('/api/bulk-orders/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText,
          userEmail: customerEmail || undefined
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not verify bulk order list.');
      }

      const srvRows: ParsedBulkRow[] = data.rows || [];
      setVerifiedRows(srvRows);

      for (const r of srvRows) {
        if (r.network === 'MTN' && r.mtnVerified && r.mtnApiStatus === 'success') {
          saveVerifiedMtnNumber(r.normalizedPhone, 'live_gateway', auth.currentUser?.uid);
        }
      }

      const failed = srvRows.filter(r => !r.valid);
      if (failed.length > 0) {
        setErrorMessage(
          `${failed.length} ${failed.length === 1 ? 'entry requires' : 'entries require'} attention before checkout (Row ${failed[0].rowIndex}: ${failed[0].error || 'Invalid'}). Fix or remove highlighted rows to continue.`
        );
        return;
      }

      setPromoStatus(null);
      setStep('summary');
      if (initialPromoCode && promosVisible) {
        const cleanCode = initialPromoCode.trim().toUpperCase();
        if (cleanCode) {
          setPromoInput(cleanCode);
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Verification failed. Please check your entries and try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleApplyPromo = async (overrideCode?: string) => {
    const code = (overrideCode ?? promoInput).trim().toUpperCase();
    if (!code) {
      setPromoStatus({
        applied: false,
        code: '',
        discountGhs: 0,
        finalAmountGhs: subtotalGhs,
        error: 'Enter a promo code first.'
      });
      return;
    }
    if (overrideCode) {
      setPromoInput(code);
    }
    setIsCheckingPromo(true);
    try {
      const res = await fetch('/api/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotalGhs })
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setPromoStatus({
          applied: false,
          code,
          discountGhs: 0,
          finalAmountGhs: subtotalGhs,
          error: data.error || 'Promo code is invalid or expired.'
        });
      } else {
        setPromoStatus({
          applied: true,
          code: data.code || code,
          discountGhs: Number(data.discountGhs || 0),
          finalAmountGhs: Number(data.finalPriceGhs ?? subtotalGhs),
          description: data.description
        });
      }
    } catch {
      setPromoStatus({
        applied: false,
        code,
        discountGhs: 0,
        finalAmountGhs: subtotalGhs,
        error: 'Unable to validate promo code right now.'
      });
    } finally {
      setIsCheckingPromo(false);
    }
  };

  const priceAfterPromoGhs = promoStatus?.applied ? promoStatus.finalAmountGhs : subtotalGhs;
  const availableReferralCreditGhs = Number((referralSummary?.creditsGhs || 0).toFixed(2));
  const appliedReferralCreditGhs =
    useReferralCredit && availableReferralCreditGhs > 0 && priceAfterPromoGhs > 0
      ? Number(Math.min(availableReferralCreditGhs, priceAfterPromoGhs).toFixed(2))
      : 0;
  const payableTotalGhs = Number(Math.max(0, priceAfterPromoGhs - appliedReferralCreditGhs).toFixed(2));

  const canCheckoutWithAdminCode = Boolean(isAuthenticated && auth.currentUser && canUseAdminPurchase);
  const canProceedBulkCheckout = livePurchasingEnabled || (canCheckoutWithAdminCode && gatewayStatus.datamart);

  const handleExecuteBulkPayment = async () => {
    setErrorMessage(null);
    setPaystackAuthUrl(null);

    if (hasUnverifiedMtnRows && !acknowledgeUnverifiedMtn) {
      setErrorMessage('Please confirm the Unverified MTN Delivery Notice above before submitting your batch.');
      return;
    }

    if (maintenanceMode) {
      setErrorMessage(
        maintenanceMessage || 'Storefront checkout is temporarily paused for maintenance. Please try again shortly or reach WhatsApp support.'
      );
      setStep('failed');
      return;
    }

    if (!canProceedBulkCheckout) {
      setErrorMessage(
        'API Gateway Not Linked: Live payment and carrier dispatch credentials are not configured on the server. BundleBay does not fabricate fake purchases. You can place this batch via WhatsApp support.'
      );
      setStep('failed');
      return;
    }

    if (paymentMethod === 'admin_code') {
      if (!canCheckoutWithAdminCode) {
        setErrorMessage('Only Super Admin and assigned Super Admin emails may use the Admin Purchase Code.');
        return;
      }
      if (!adminPurchaseCodeInput.trim()) {
        setErrorMessage('Enter your Super Admin Purchase Code to continue.');
        return;
      }
    }

    setStep('processing');
    setProcessingText(
      paymentMethod === 'admin_code'
        ? `Verifying Super Admin Purchase Code & dispatching ${validRows.length} orders...`
        : payableTotalGhs === 0 && appliedReferralCreditGhs > 0
        ? `Applying your referral credit & submitting ${validRows.length} orders...`
        : paymentMethod === 'wallet'
        ? `Deducting GH₵ ${payableTotalGhs.toFixed(2)} from Wallet & dispatching ${validRows.length} orders...`
        : `Initializing ${validRows.length} orders for single checkout...`
    );

    try {
      const authHeaders = await getCustomerAuthHeaders();
      const pendingRef = getPendingReferralCode();
      const createRes = await fetch('/api/bulk-orders/create', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          rawText,
          userEmail: customerEmail || 'customer@bundlebay.com.gh',
          userId: user?.uid,
          promoCode: paymentMethod === 'admin_code' ? undefined : promoStatus?.applied ? promoStatus.code : undefined,
          paymentMethod,
          adminPurchaseCode: paymentMethod === 'admin_code' ? adminPurchaseCodeInput.trim() : undefined,
          acknowledgeUnverifiedMtn: hasUnverifiedMtnRows ? acknowledgeUnverifiedMtn : undefined,
          useReferralCredit:
            paymentMethod === 'admin_code' ? false : Boolean(useReferralCredit && availableReferralCreditGhs > 0),
          referralCode: pendingRef || undefined
        })
      });

      const createData = await createRes.json();
      if (createRes.status === 400 && createData?.requiresUnverifiedConfirmation) {
        setAcknowledgeUnverifiedMtn(false);
        setStep('summary');
        setErrorMessage('Please tick the Unverified MTN Delivery Notice checkbox above to continue.');
        return;
      }
      if (!createRes.ok || !Array.isArray(createData.orders) || createData.orders.length === 0) {
        throw new Error(createData.error || 'Failed to initialize bulk order batch.');
      }

      setBatchId(createData.batchId || '');
      onOrdersCreated(createData.orders);

      if (createData.paidWithWallet || createData.paidWithReferralCredit || createData.paidWithAdminCode) {
        if (createData.paidWithWallet) {
          await refreshWallet();
        }
        if (createData.paidWithAdminCode) {
          setAdminPurchaseCodeInput('');
        }
        clearPendingReferralCode();
        if (isAuthenticated && auth.currentUser) {
          fetchMyReferrals().then((sum) => sum && setReferralSummary(sum));
        }
        setCompletedOrders(createData.orders);
        setStep('results');
        return;
      }

      const paymentRef: string = createData.paymentReference;
      const authUrl: string | undefined = createData.paystackConfig?.authorizationUrl;
      if (authUrl) setPaystackAuthUrl(authUrl);

      const triggerVerification = async (ref: string) => {
        setProcessingText(`Verifying Paystack payment & dispatching ${createData.orders.length} orders to carrier network...`);
        const verifyRes = await fetch(`/api/paystack/verify/${encodeURIComponent(ref)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });

        const verifyData = await verifyRes.json();
        if (!verifyRes.ok || !verifyData.verified) {
          throw new Error(verifyData.error || 'Payment verification could not be completed.');
        }

        clearPendingReferralCode();
        if (isAuthenticated && auth.currentUser) {
          fetchMyReferrals().then((sum) => sum && setReferralSummary(sum));
        }
        const fulfilledOrders: OrderRecord[] = Array.isArray(verifyData.orders) && verifyData.orders.length > 0
          ? verifyData.orders
          : [verifyData.order];

        setCompletedOrders(fulfilledOrders);
        onOrdersCreated(fulfilledOrders);
        setStep('results');
      };

      const paystackKey = createData.paystackConfig?.key;
      const isRealPaystackKey = Boolean(
        paystackKey && paystackKey.startsWith('pk_') && paystackKey !== 'pk_test_bundlebay_demo'
      );
      const hasPaystackPop = typeof window !== 'undefined' && (window as any).PaystackPop;

      if (hasPaystackPop && isRealPaystackKey) {
        setProcessingText('Opening secure Paystack gateway for combined payment...');
        const handler = (window as any).PaystackPop.setup({
          key: paystackKey,
          email: customerEmail || 'customer@bundlebay.com.gh',
          amount: createData.paystackConfig.amountInPesewas,
          currency: 'GHS',
          ref: paymentRef,
          onClose: () => {
            setProcessingText('');
            setStep('summary');
          },
          callback: (response: any) => {
            triggerVerification(response?.reference || paymentRef).catch((err: any) => {
              setErrorMessage(err.message || 'Payment verification failed');
              setStep('failed');
            });
          }
        });
        handler.openIframe();
      } else if (isRealPaystackKey && authUrl) {
        setProcessingText('Redirecting to secure Paystack hosted checkout...');
        window.location.href = authUrl;
      } else if (isRealPaystackKey) {
        throw new Error('Paystack payment modal could not load. Please disable ad blockers or refresh and try again.');
      } else {
        await triggerVerification(paymentRef);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Bulk checkout processing error.');
      setStep('failed');
    }
  };

  const whatsAppBulkUrl = buildChatAdminUrl(
    `Hello BundleBay Admin, I want to place a bulk data order:\n${rawText.trim()}\nEstimated Total: GH₵ ${payableTotalGhs.toFixed(2)}`
  );

  const networkDotColor = (net: string | null) => {
    if (net === 'MTN') return 'bg-yellow-400';
    if (net === 'Telecel') return 'bg-rose-600';
    if (net === 'AT') return 'bg-sky-600';
    return 'bg-slate-400';
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-3 sm:p-5 flex items-end sm:items-center justify-center">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-md"
          />

          {step === 'results' && (
            <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
              <CelebrationConfetti density="burst" />
            </div>
          )}

          {/* Main Modal Container */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-modal-title"
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 34, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 330, damping: 28, mass: 0.85 }}
            className="relative z-20 w-full max-w-2xl bb-surface-card backdrop-blur-xl rounded-3xl shadow-2xl border bb-card-border overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 sm:px-6 sm:py-5 border-b bb-card-border flex items-center justify-between bb-drawer-head shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bb-btn-cta flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wide bb-theme-text">
                    Multi-Recipient Batch Checkout
                  </span>
                  <h3
                    id="bulk-modal-title"
                    className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white leading-tight"
                  >
                    Bulk Data Order
                  </h3>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={onClose}
                aria-label="Close bulk order"
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 sm:p-6 overflow-y-auto flex-1">
              <AnimatePresence mode="wait">
                {/* STEP 1: COMPOSE & LIVE PARSE */}
                {step === 'compose' && (
                  <motion.form
                    key="bulk-compose"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    onSubmit={handleVerifyAndReview}
                    className="space-y-4"
                  >
                    {configLoaded && !livePurchasingEnabled && (
                      <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">
                            {apiReachable ? 'API Gateway Not Linked: ' : 'Backend API Unreachable: '}
                          </span>
                          <span>
                            {apiReachable
                              ? `Missing host gateway configuration (${[
                                  !gatewayStatus.paystack ? 'Payment Gateway' : '',
                                  !gatewayStatus.datamart ? 'Carrier Dispatch Gateway' : ''
                                ]
                                  .filter(Boolean)
                                  .join(', ')}). Please contact support or place your order via WhatsApp.`
                              : 'Could not reach /api/config on this deployment. You can calculate totals here and send via WhatsApp.'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Input instructions + quick action buttons */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="bulk-order-input"
                          className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                        >
                          Paste or Type Orders (Comma or Newline Separated)
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          {onOpenContacts && (
                            <button
                              type="button"
                              onClick={onOpenContacts}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bb-surface-card bb-theme-text border bb-card-border hover:border-[var(--bb-400)] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Users className="w-3 h-3" />
                              <span>Pick from Contacts</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleLoadExample}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bb-theme-soft-badge border hover:opacity-90 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Zap className="w-3 h-3" />
                            <span>Load Example</span>
                          </button>
                          {rawText.trim() && (
                            <button
                              type="button"
                              onClick={() => handleTextChange('')}
                              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      <textarea
                        id="bulk-order-input"
                        rows={4}
                        value={rawText}
                        onChange={(e) => handleTextChange(e.target.value)}
                        placeholder={`Example:\n0591234567 MTN 2, 0501234567 TEL 15, AT 0561234567 20`}
                        className="w-full p-3.5 text-xs sm:text-sm font-mono rounded-2xl border bb-card-border bb-surface-tint text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)] resize-y leading-relaxed"
                      />

                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Accepts any order per entry: <span className="font-mono">059XXXXXXX MTN 2</span> ·{' '}
                        <span className="font-mono">050XXXXXXX TEL 15</span> ·{' '}
                        <span className="font-mono">AT 056XXXXXXX 20</span> · Network is auto-detected if omitted. Max 50 orders.
                      </p>
                    </div>

                    {/* Live Parsed Breakdown */}
                    {displayRows.length > 0 && (
                      <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden">
                        <div className="px-3.5 py-2.5 bb-surface-tint border-b bb-card-border flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Parsed Recipients ({validRows.length} ready
                            {invalidRows.length > 0 ? ` · ${invalidRows.length} invalid` : ''})
                          </span>
                          {invalidRows.length > 0 && (
                            <button
                              type="button"
                              onClick={handleRemoveInvalidRows}
                              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                            >
                              Remove {invalidRows.length} invalid
                            </button>
                          )}
                        </div>

                        <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                          {displayRows.map((row, idx) => (
                            <div
                              key={`${row.rowIndex}-${row.rawText}`}
                              className={`px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs ${
                                !row.valid
                                  ? 'bg-rose-50/70 dark:bg-rose-950/20'
                                  : ''
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                    #{row.rowIndex}
                                  </span>
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${networkDotColor(row.network)}`} />
                                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                                    {row.normalizedPhone || row.phone}
                                  </span>
                                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                                    {row.network || 'Unknown'}
                                  </span>
                                  {row.volumeGb !== null && (
                                    <span className="text-slate-800 dark:text-slate-100 font-semibold">
                                      · {row.volumeGb} GB
                                    </span>
                                  )}
                                  {row.network === 'MTN' && (row.mtnUnverifiedNotice || row.mtnApiStatus === 'rejected') ? (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                                      <AlertTriangle className="w-3 h-3" /> Unverified Notice
                                    </span>
                                  ) : row.mtnVerified && row.network === 'MTN' ? (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                      <ShieldCheck className="w-3 h-3" /> {row.mtnApiStatus === 'deferred_background' ? 'Number Ready' : 'Up2U Ready'}
                                    </span>
                                  ) : null}
                                </div>

                                {row.momoLookup && row.valid && (
                                  row.momoLookup.status === 'registered' && row.momoLookup.registeredName ? (
                                    <p className="text-[11px] bb-theme-text font-semibold flex items-center gap-1">
                                      <UserCheck className="w-3 h-3 shrink-0" />
                                      <span>SIM Name: {row.momoLookup.registeredName}</span>
                                    </p>
                                  ) : row.momoLookup.status === 'not_registered' ? (
                                    <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                                      <Info className="w-3 h-3 shrink-0" />
                                      <span>Not registered with MoMo — checkout allowed</span>
                                    </p>
                                  ) : null
                                )}

                                {row.prefixMismatchWarning && row.valid && (
                                  <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>{row.prefixMismatchWarning}</span>
                                  </p>
                                )}

                                {!row.valid && row.error && (
                                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                                    {row.error}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <span
                                  className={`font-display font-bold tabular-nums ${
                                    row.valid
                                      ? 'text-slate-950 dark:text-white'
                                      : 'text-slate-400 dark:text-slate-600'
                                  }`}
                                >
                                  {row.valid ? `GH₵ ${row.priceGhs.toFixed(2)}` : '--'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRow(idx)}
                                  title="Remove entry"
                                  aria-label={`Remove row ${row.rowIndex}`}
                                  className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Combined Total Live Strip */}
                    <div className="p-4 rounded-2xl bb-surface-tint border bb-card-border flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Batch Summary
                        </div>
                        <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                          {validRows.length} {validRows.length === 1 ? 'Order' : 'Orders'} ·{' '}
                          <span className="tabular-nums">{totalVolumeGb} GB</span> Total Data
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Combined Total
                        </div>
                        <div className="font-display text-xl font-bold bb-theme-text tabular-nums">
                          GH₵ {subtotalGhs.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    {/* Customer Email for Receipt */}
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Email Address (For Combined Paystack Receipt)
                      </label>
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border bb-card-border bb-surface-tint text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>

                    {errorMessage && (
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex flex-wrap items-center justify-between gap-2">
                        <span className="flex-1 min-w-[200px]">{errorMessage}</span>
                        {verifiedRows && (
                          <button
                            type="submit"
                            disabled={isVerifying}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            Retry Check
                          </button>
                        )}
                      </div>
                    )}

                    <motion.button
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.985 }}
                      type="submit"
                      disabled={isVerifying || displayRows.length === 0 || validRows.length === 0}
                      className="w-full py-3.5 px-4 text-xs sm:text-sm font-bold rounded-xl bb-btn-cta disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying Recipients (auto-retry up to 13s)...</span>
                        </>
                      ) : (
                        <>
                          <span>Verify Numbers &amp; Review Total (GH₵ {subtotalGhs.toFixed(2)})</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </motion.button>
                  </motion.form>
                )}

                {/* STEP 2: VERIFIED SUMMARY & PROMO + SINGLE PAYSTACK PAYMENT */}
                {step === 'summary' && (
                  <motion.div
                    key="bulk-summary"
                    initial={{ opacity: 0, x: 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -18 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-5"
                  >
                    {/* Verified Recipients Summary List */}
                    <div className="rounded-2xl border bb-card-border bb-surface-tint overflow-hidden">
                      <div className="px-4 py-2.5 border-b bb-card-border flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
                        <span>Verified Batch ({validRows.length} Individual Orders)</span>
                        <span className="tabular-nums bb-theme-text">{totalVolumeGb} GB Total</span>
                      </div>

                      <div className="max-h-52 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-700/70 px-4">
                        {validRows.map((row) => (
                          <div
                            key={`${row.rowIndex}-${row.normalizedPhone}`}
                            className="py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${networkDotColor(row.network)}`} />
                                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                                  {row.normalizedPhone}
                                </span>
                                <span className="text-slate-500 dark:text-slate-400 truncate">
                                  · {row.network} {row.volumeGb} GB
                                </span>
                              </div>
                              {row.momoLookup && (
                                row.momoLookup.status === 'registered' && row.momoLookup.registeredName ? (
                                  <p className="text-[11px] bb-theme-text font-semibold flex items-center gap-1 pl-4">
                                    <UserCheck className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{row.momoLookup.registeredName}</span>
                                  </p>
                                ) : row.momoLookup.status === 'not_registered' ? (
                                  <p className="text-[11px] text-amber-700 dark:text-amber-300 pl-4">
                                    Not registered with MoMo (checkout allowed)
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-4">
                                    SIM name unverified (checkout allowed)
                                  </p>
                                )
                              )}
                            </div>
                            <span className="font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                              GH₵ {row.priceGhs.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Promo & Combined Payable */}
                      <div className="p-4 border-t bb-card-border bb-surface-card space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">Gateway Status</span>
                          <span className={`font-semibold flex items-center gap-1 ${livePurchasingEnabled && !maintenanceMode ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                            {maintenanceMode ? (
                              <>
                                <AlertCircle className="w-3.5 h-3.5" /> Maintenance Active
                              </>
                            ) : livePurchasingEnabled ? (
                              <>
                                <ShieldCheck className="w-3.5 h-3.5" /> Live Paystack + Carrier Dispatch
                              </>
                            ) : (
                              <>
                                <AlertCircle className="w-3.5 h-3.5" /> API Not Linked (Live Disabled)
                              </>
                            )}
                          </span>
                        </div>

                        {promosVisible && livePurchasingEnabled && !maintenanceMode && (
                          <div className="space-y-2 pt-1">
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <Tag className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="text"
                                  value={promoInput}
                                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                                  placeholder="Promo code (optional)"
                                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                                />
                              </div>
                              {promoStatus?.applied ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPromoInput('');
                                    setPromoStatus(null);
                                  }}
                                  className="px-3 py-2 text-xs font-semibold rounded-xl border bb-card-border text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  Remove
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleApplyPromo()}
                                  disabled={isCheckingPromo || !promoInput.trim()}
                                  className="px-3.5 py-2 text-xs font-bold rounded-xl bb-btn-cta disabled:opacity-50 cursor-pointer"
                                >
                                  {isCheckingPromo ? 'Checking...' : 'Apply'}
                                </button>
                              )}
                            </div>

                            {!promoStatus?.applied && activePublicPromos.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="text-slate-500 dark:text-slate-400">Available:</span>
                                {activePublicPromos.map((promo) => (
                                  <button
                                    key={promo.id}
                                    type="button"
                                    onClick={() => handleApplyPromo(promo.code)}
                                    className="px-2 py-0.5 rounded-lg bb-theme-soft-badge border hover:opacity-90 font-mono font-semibold cursor-pointer transition-colors"
                                  >
                                    {promo.code} ({promo.discountType === 'percent' ? `${promo.discountValue}%` : `GH₵${promo.discountValue}`})
                                  </button>
                                ))}
                              </div>
                            )}

                            {promoStatus?.applied && (
                              <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                                <span className="inline-flex items-center gap-1">
                                  <Check className="w-3.5 h-3.5" /> Code {promoStatus.code} applied across batch
                                </span>
                                <span>-GH₵ {promoStatus.discountGhs.toFixed(2)}</span>
                              </div>
                            )}
                            {promoStatus && !promoStatus.applied && promoStatus.error && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400">{promoStatus.error}</p>
                            )}
                          </div>
                        )}

                        {/* Optional Referral Reward Credit Discount (never expires) */}
                        {isAuthenticated && auth.currentUser && availableReferralCreditGhs > 0 && livePurchasingEnabled && !maintenanceMode && (
                          <div className="pt-1 pb-2 border-t bb-card-border">
                            <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bb-theme-soft-badge border">
                              <div className="flex items-start gap-2 min-w-0">
                                <Gift className="w-4 h-4 bb-theme-text shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                                    Referral Credit: GH₵ {availableReferralCreditGhs.toFixed(2)} available
                                  </p>
                                  <p className="text-[10px] text-slate-600 dark:text-slate-300">
                                    Optional discount · Never expires if saved for later
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setUseReferralCredit((prev) => !prev)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                  useReferralCredit
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'bb-btn-cta'
                                }`}
                              >
                                {useReferralCredit
                                  ? `Applied (-GH₵ ${appliedReferralCreditGhs.toFixed(2)})`
                                  : `Use -GH₵ ${Math.min(availableReferralCreditGhs, priceAfterPromoGhs).toFixed(2)}`}
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-2 border-t bb-card-border">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            Combined Payable Total
                          </span>
                          <div className="text-right">
                            {(promoStatus?.applied || appliedReferralCreditGhs > 0) && (
                              <span className="text-xs text-slate-400 line-through mr-2 font-mono">
                                GH₵ {subtotalGhs.toFixed(2)}
                              </span>
                            )}
                            <span className="font-display font-bold text-xl bb-theme-text tabular-nums">
                              GH₵ {payableTotalGhs.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Unverified MTN Delivery Notice for batches containing unverified MTN numbers */}
                    {hasUnverifiedMtnRows && (
                      <div className="p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-xs space-y-2.5">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="font-bold text-amber-950 dark:text-amber-100">
                              {UNVERIFIED_MTN_NOTICE.title} ({unverifiedMtnRows.map(r => r.normalizedPhone).join(', ')})
                            </p>
                            <p className="text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                              {UNVERIFIED_MTN_NOTICE.body}
                            </p>
                          </div>
                        </div>
                        <label className="flex items-start gap-2 p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-amber-200/90 dark:border-amber-800/70 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={acknowledgeUnverifiedMtn}
                            onChange={(e) => {
                              setAcknowledgeUnverifiedMtn(e.target.checked);
                              if (e.target.checked) setErrorMessage(null);
                            }}
                            className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                          />
                          <span className="text-[11px] font-semibold text-amber-950 dark:text-amber-100 leading-snug">
                            {UNVERIFIED_MTN_NOTICE.confirmLabel}
                          </span>
                        </label>
                      </div>
                    )}

                    {/* Payment Method Selector for signed-in wallet holders / Super Admin Code */}
                    {isAuthenticated && auth.currentUser && canProceedBulkCheckout && !maintenanceMode && (payableTotalGhs > 0 || canCheckoutWithAdminCode) && (
                      <div className="space-y-2">
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Batch Payment Method
                        </span>
                        <div className={`grid grid-cols-1 ${canCheckoutWithAdminCode ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2`}>
                          {payableTotalGhs > 0 && (
                            <button
                              type="button"
                              onClick={() => setPaymentMethod('paystack')}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                                paymentMethod === 'paystack'
                                  ? 'bb-nav-active ring-2 ring-[var(--bb-500)]/20'
                                  : 'bb-card-border bb-surface-card text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <CreditCard className="w-4 h-4 bb-theme-text shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold">Paystack MoMo / Card</div>
                                <div className="text-[10px] opacity-75">Single combined checkout</div>
                              </div>
                            </button>
                          )}

                          {payableTotalGhs > 0 && (
                            <button
                              type="button"
                              onClick={() => setPaymentMethod('wallet')}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                                paymentMethod === 'wallet'
                                  ? 'border-emerald-600 bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-950 dark:text-white ring-2 ring-emerald-500/20'
                                  : 'bb-card-border bb-surface-card text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold">BundleBay Wallet</div>
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-mono font-semibold tabular-nums">
                                  Bal: GH₵ {walletBalanceGhs.toFixed(2)}
                                </div>
                              </div>
                            </button>
                          )}

                          {canCheckoutWithAdminCode && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethod('admin_code');
                                setErrorMessage(null);
                              }}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                                paymentMethod === 'admin_code'
                                  ? 'bb-nav-active ring-2 ring-[var(--bb-500)]/30'
                                  : 'bb-card-border bb-surface-card text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <Key className="w-4 h-4 bb-theme-text shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold">Admin Purchase Code</div>
                                <div className="text-[10px] opacity-75">Super Admin bypass</div>
                              </div>
                            </button>
                          )}
                        </div>

                        {paymentMethod === 'wallet' && walletBalanceGhs < payableTotalGhs && (
                          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Wallet shortfall: need <strong>GH₵ {(payableTotalGhs - walletBalanceGhs).toFixed(2)}</strong> more.
                            </span>
                            {onOpenTopUp && (
                              <button
                                type="button"
                                onClick={() => onOpenTopUp(Math.max(5, Math.ceil(payableTotalGhs - walletBalanceGhs)))}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bb-btn-cta font-bold text-[11px] cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Top Up Wallet</span>
                              </button>
                            )}
                          </div>
                        )}

                        {canCheckoutWithAdminCode && paymentMethod === 'admin_code' && (
                          <div className="p-3.5 rounded-xl bb-surface-tint border bb-card-border space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor="bulk-admin-purchase-code"
                                className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 bb-theme-text" />
                                <span>Super Admin Purchase Code</span>
                              </label>
                              <span className="text-[10px] font-semibold bb-theme-soft-badge border px-2 py-0.5 rounded">
                                No Paystack / No Wallet
                              </span>
                            </div>

                            {!adminPurchaseCodeConfigured && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2.5 py-1.5">
                                Server env <code className="font-mono font-bold">ADMIN_PURCHASE_CODE</code> is not configured yet. Set it in your server environment to authorize batch purchases.
                              </p>
                            )}

                            <div className="relative">
                              <input
                                id="bulk-admin-purchase-code"
                                type={showAdminPurchaseCode ? 'text' : 'password'}
                                autoComplete="off"
                                value={adminPurchaseCodeInput}
                                onChange={(e) => {
                                  setAdminPurchaseCodeInput(e.target.value);
                                  if (errorMessage) setErrorMessage(null);
                                }}
                                placeholder="Enter secret Admin Purchase Code..."
                                className="w-full pr-10 pl-3 py-2.5 text-xs font-mono rounded-xl bb-surface-card border bb-card-border text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]/30"
                              />
                              <button
                                type="button"
                                onClick={() => setShowAdminPurchaseCode((prev) => !prev)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                aria-label={showAdminPurchaseCode ? 'Hide code' : 'Show code'}
                              >
                                {showAdminPurchaseCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* No Refund Warning */}
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <span>
                        <strong>Final Recipient Check:</strong> Each listed number receives an instant non-reversible carrier dispatch once payment is confirmed. Double-check every recipient above.
                      </span>
                    </div>

                    {errorMessage && (
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                        {errorMessage}
                      </div>
                    )}

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setStep('compose')}
                        className="px-4 py-3.5 text-xs font-semibold rounded-xl border bb-card-border text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        ← Edit List
                      </button>

                      <motion.button
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        type="button"
                        disabled={
                          (hasUnverifiedMtnRows && !acknowledgeUnverifiedMtn) ||
                          (payableTotalGhs > 0 && paymentMethod === 'wallet' && walletBalanceGhs < payableTotalGhs) ||
                          (paymentMethod === 'admin_code' && !adminPurchaseCodeInput.trim())
                        }
                        onClick={handleExecuteBulkPayment}
                        className="flex-1 py-3.5 px-4 text-xs sm:text-sm font-bold rounded-xl bb-btn-cta disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Lock className="w-4 h-4" />
                        <span>
                          {paymentMethod === 'admin_code' && canCheckoutWithAdminCode
                            ? `Dispatch ${validRows.length} Orders with Admin Code`
                            : payableTotalGhs === 0 && appliedReferralCreditGhs > 0
                            ? 'Place Batch with Referral Credit'
                            : paymentMethod === 'wallet'
                            ? `Pay GH₵ ${payableTotalGhs.toFixed(2)} via Wallet & Dispatch`
                            : `Pay GH₵ ${payableTotalGhs.toFixed(2)} & Dispatch All`}
                        </span>
                      </motion.button>
                    </div>
                  </motion.div>
                )}

                {/* STEP 3: PROCESSING */}
                {step === 'processing' && (
                  <motion.div
                    key="bulk-processing"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className="py-12 text-center space-y-5"
                  >
                    <div className="w-16 h-16 mx-auto rounded-full bb-theme-soft-badge border flex items-center justify-center">
                      <Loader2 className="w-8 h-8 bb-theme-text animate-spin" />
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                        Processing Bulk Payment &amp; Dispatch
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                        {processingText}
                      </p>
                    </div>

                    {paystackAuthUrl && (
                      <div className="pt-2">
                        <a
                          href={paystackAuthUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold bb-theme-text hover:underline"
                        >
                          <span>Continue on Paystack Hosted Checkout</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* STEP 4: RESULTS */}
                {step === 'results' && (
                  <motion.div
                    key="bulk-results"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                    className="space-y-5"
                  >
                    <div className="text-center space-y-2">
                      <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                        <CheckCircle2 className="w-8 h-8" />
                      </div>
                      <h4 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                        {completedOrders.length} Orders Placed!
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Batch Reference: <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{batchId || completedOrders[0]?.bulkBatchId}</span>
                      </p>
                    </div>

                    <div className="rounded-2xl border bb-card-border bb-surface-tint divide-y divide-slate-200/70 dark:divide-slate-700 max-h-64 overflow-y-auto">
                      {completedOrders.map((ord) => {
                        const isManual = ord.lifecycleStatus === 'manual_review';
                        return (
                          <div key={ord.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-slate-900 dark:text-white">{ord.id}</span>
                                <span className="text-slate-500 dark:text-slate-400 font-mono">{ord.recipientPhone}</span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                {ord.network} · {ord.bundleSize} · GH₵ {ord.priceGhs.toFixed(2)}
                                {ord.providerOrderReference ? ` · Ref: ${ord.providerOrderReference}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[11px] font-semibold capitalize ${
                                  isManual
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {isManual ? 'Manual Review' : ord.lifecycleStatus === 'completed' ? 'Delivered' : 'Order Placed'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onTrackOrder(ord.id);
                                  onClose();
                                }}
                                className="p-1.5 rounded-lg border bb-theme-soft-badge hover:opacity-90 cursor-pointer"
                                title="Track this order"
                              >
                                <Package className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <PostOrderReferralPrompt
                      bundleLabel={
                        completedOrders.length === 1
                          ? `${completedOrders[0].network} ${completedOrders[0].bundleName}`
                          : `${completedOrders.length} data bundles`
                      }
                      recipientCount={completedOrders.length}
                      onOpenAuth={onOpenAuth}
                    />

                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-left text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Auto-Delivery Tracking:</strong> BundleBay automatically checks carrier delivery in the background and unlocks each recipient number for new orders as soon as their bundle arrives.
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-3 text-xs font-semibold rounded-xl border bb-card-border text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Done
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (completedOrders[0]) {
                            onTrackOrder(completedOrders[0].id);
                          }
                          onClose();
                        }}
                        className="flex-1 py-3 px-4 text-xs font-bold rounded-xl bb-btn-cta cursor-pointer flex items-center justify-center gap-2"
                      >
                        <Package className="w-4 h-4" />
                        <span>Track Orders</span>
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* FAILED */}
                {step === 'failed' && (
                  <motion.div
                    key="bulk-failed"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="py-6 space-y-5 text-center"
                  >
                    <div className="w-14 h-14 mx-auto rounded-full bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                      <AlertCircle className="w-7 h-7" />
                    </div>
                    <div className="space-y-2">
                      <h4 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                        Bulk Checkout Could Not Complete
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                        {errorMessage || 'An unexpected issue prevented bulk checkout from completing.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setStep('compose')}
                        className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Back to Editor
                      </button>
                      <a
                        href={whatsAppBulkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Send Batch to Chat Admin</span>
                      </a>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
