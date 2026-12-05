import React, { useState, useEffect } from 'react';
import {
  X,
  Phone,
  AlertTriangle,
  CheckCircle2,
  Lock,
  ArrowRight,
  Loader2,
  ShieldCheck,
  MessageCircle,
  AlertCircle,
  ExternalLink,
  Tag,
  Printer,
  Check,
  Star,
  Copy,
  Share2,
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
import { DataBundle, MomoLookupResult, NumberVerificationResult, OrderRecord, PublicPromoSummary, ReferralSummary } from '../types';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { auth } from '../lib/firebase';
import { CelebrationConfetti } from './CelebrationConfetti';
import { PostOrderReferralPrompt } from './PostOrderReferralPrompt';
import { AppView } from './Navbar';
import {
  getSavedFavoriteNumbers,
  toggleFavoriteNumber,
  isFavoriteNumber,
  SavedFavoriteNumber
} from '../lib/favoriteNumbers';
import { buildPaymentRequestUrl, normalizeGhanaPhone } from '../lib/contactsBook';
import { buildChatAdminUrl } from '../lib/whatsapp';
import {
  detectGhanaNetworkFast,
  fetchMomoNameFast,
  getCachedMomoName,
  normalizeGhana10Digit
} from '../lib/momoLookup';
import {
  getStoredVerifiedMtnNumber,
  listStoredVerifiedMtnNumbers,
  removeStoredVerifiedMtnNumber,
  saveVerifiedMtnNumber
} from '../lib/verifiedNumbers';
import {
  UNVERIFIED_MTN_NOTICE,
  clearPendingReferralCode,
  fetchMyReferrals,
  getPendingReferralCode
} from '../lib/referrals';
import { VerifiedNumberRecord } from '../types';

interface PurchaseModalProps {
  bundle: DataBundle | null;
  onClose: () => void;
  onOrderCreated: (order: OrderRecord) => void;
  onOrderUpdated?: (order: OrderRecord) => void;
  onTrackOrder: (orderId: string) => void;
  onNavigate?: (view: AppView) => void;
  promosVisibleProp?: boolean;
  activePublicPromosProp?: PublicPromoSummary[];
  onOpenBulkPurchase?: () => void;
  initialRecipientPhone?: string;
  initialPromoCode?: string;
  requestFrom?: string;
  onOpenContacts?: () => void;
  onOpenTopUp?: (shortfallGhs?: number) => void;
  onOpenAuth?: () => void;
  existingOrders?: OrderRecord[];
}

type Step = 'details' | 'summary' | 'processing' | 'success' | 'failed';

export const PurchaseModal: React.FC<PurchaseModalProps> = ({
  bundle,
  onClose,
  onOrderCreated,
  onOrderUpdated,
  onTrackOrder,
  onNavigate,
  promosVisibleProp = false,
  activePublicPromosProp = [],
  onOpenBulkPurchase,
  initialRecipientPhone,
  initialPromoCode,
  requestFrom,
  onOpenContacts,
  onOpenTopUp,
  onOpenAuth,
  existingOrders = []
}) => {
  const {
    user,
    isAuthenticated,
    walletBalanceGhs,
    canUseAdminPurchase,
    adminPurchaseCodeConfigured,
    refreshWallet
  } = useAuth();

  const [step, setStep] = useState<Step>('details');
  const [paymentMethod, setPaymentMethod] = useState<'paystack' | 'wallet' | 'admin_code'>('paystack');
  const [adminPurchaseCodeInput, setAdminPurchaseCodeInput] = useState('');
  const [showAdminPurchaseCode, setShowAdminPurchaseCode] = useState(false);
  const [recipientPhone, setRecipientPhone] = useState(user?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [phoneValidation, setPhoneValidation] = useState<NumberVerificationResult | null>(null);
  const [isValidatingPhone, setIsValidatingPhone] = useState(false);
  const [verifySecondsElapsed, setVerifySecondsElapsed] = useState(0);
  const [momoResult, setMomoResult] = useState<MomoLookupResult | null>(null);
  const [isLookingUpMomo, setIsLookingUpMomo] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [processingStatusText, setProcessingStatusText] = useState('Initializing order...');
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

  // Promo code state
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
  const [paystackAuthUrl, setPaystackAuthUrl] = useState<string | null>(null);
  const [favoriteNumbers, setFavoriteNumbers] = useState<SavedFavoriteNumber[]>(() => getSavedFavoriteNumbers());
  const [verifiedNumbersList, setVerifiedNumbersList] = useState<VerifiedNumberRecord[]>(() => listStoredVerifiedMtnNumbers());
  const [showSavedNumbers, setShowSavedNumbers] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState(false);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const [showRequestLinkBox, setShowRequestLinkBox] = useState(false);
  const [requesterNameInput, setRequesterNameInput] = useState(user?.displayName || '');
  const [copiedRequestLink, setCopiedRequestLink] = useState(false);
  const [acknowledgeUnverifiedMtn, setAcknowledgeUnverifiedMtn] = useState(false);
  const [referralSummary, setReferralSummary] = useState<ReferralSummary | null>(null);
  const [useReferralCredit, setUseReferralCredit] = useState(false);
  const [isCheckingBlockingOrder, setIsCheckingBlockingOrder] = useState(false);
  const checkedBlockingOrderRef = React.useRef<string | null>(null);

  // Reset checkout flow cleanly whenever a different bundle or prefilled phone is selected
  useEffect(() => {
    if (bundle) {
      setStep('details');
      setPaymentMethod('paystack');
      setAdminPurchaseCodeInput('');
      setShowAdminPurchaseCode(false);
      setErrorMessage(null);
      setCreatedOrder(null);
      setPhoneValidation(null);
      setVerifySecondsElapsed(0);
      setMomoResult(null);
      setIsLookingUpMomo(false);
      setPromoInput(initialPromoCode ? initialPromoCode.trim().toUpperCase() : '');
      setPromoStatus(null);
      setPaystackAuthUrl(null);
      setShowSavedNumbers(false);
      setCopiedOrderId(false);
      setCopiedShareUrl(false);
      setShowRequestLinkBox(false);
      setCopiedRequestLink(false);
      setAcknowledgeUnverifiedMtn(false);
      setUseReferralCredit(false);
      setRequesterNameInput(user?.displayName || '');
      setFavoriteNumbers(getSavedFavoriteNumbers());
      setVerifiedNumbersList(listStoredVerifiedMtnNumbers());
      setRecipientPhone(initialRecipientPhone || user?.phone || '');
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
  }, [bundle?.id, initialRecipientPhone, initialPromoCode, user?.phone, user?.email, user?.displayName, isAuthenticated, refreshWallet]);

  useEffect(() => {
    if (!isValidatingPhone) {
      setVerifySecondsElapsed(0);
      return;
    }
    const started = Date.now();
    setVerifySecondsElapsed(0);
    const id = setInterval(() => {
      setVerifySecondsElapsed(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [isValidatingPhone]);

  useEffect(() => {
    setPromosVisible(promosVisibleProp);
    setActivePublicPromos(activePublicPromosProp);
    if (!promosVisibleProp) {
      setPromoStatus(null);
    }
  }, [promosVisibleProp, activePublicPromosProp]);

  // Auto-apply initial promo code when modal opens from AI automation
  useEffect(() => {
    if (!bundle || !initialPromoCode || !promosVisible) return;
    const cleanCode = initialPromoCode.trim().toUpperCase();
    if (!cleanCode || promoStatus?.code === cleanCode) return;
    handleApplyPromo(cleanCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle?.id, initialPromoCode, promosVisible]);

  // Automatically re-check any local blocking active order against the server in case carrier delivery finished
  const cleanTypedBlockingPhone = normalizeGhanaPhone(recipientPhone);
  const matchedBlockingOrder =
    bundle && step === 'details' && cleanTypedBlockingPhone
      ? existingOrders.find(
          (o) =>
            o.paymentStatus === 'verified' &&
            o.lifecycleStatus !== 'completed' &&
            o.lifecycleStatus !== 'refunded' &&
            o.lifecycleStatus !== 'failed' &&
            normalizeGhanaPhone(o.normalizedNumber || o.recipientPhone) === cleanTypedBlockingPhone
        )
      : undefined;

  useEffect(() => {
    const orderId = matchedBlockingOrder?.id;
    if (!orderId) {
      checkedBlockingOrderRef.current = null;
      return;
    }
    if (checkedBlockingOrderRef.current === orderId) return;
    checkedBlockingOrderRef.current = orderId;

    let cancelled = false;
    setIsCheckingBlockingOrder(true);
    fetch(`/api/orders/${encodeURIComponent(orderId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((fresh: OrderRecord | null) => {
        if (cancelled || !fresh?.id) return;
        if (
          fresh.lifecycleStatus !== matchedBlockingOrder.lifecycleStatus ||
          fresh.fulfillmentStatus !== matchedBlockingOrder.fulfillmentStatus ||
          fresh.updatedAt !== matchedBlockingOrder.updatedAt
        ) {
          onOrderUpdated?.(fresh);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsCheckingBlockingOrder(false);
      });

    return () => {
      cancelled = true;
    };
  }, [matchedBlockingOrder?.id, matchedBlockingOrder?.lifecycleStatus, matchedBlockingOrder?.fulfillmentStatus, matchedBlockingOrder?.updatedAt, onOrderUpdated]);

  const handleVerifyBlockingOrderNow = async (orderId: string) => {
    if (isCheckingBlockingOrder) return;
    setIsCheckingBlockingOrder(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/track`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        const fresh: OrderRecord | null = data?.order || (data?.id ? data : null);
        if (fresh?.id) {
          onOrderUpdated?.(fresh);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setIsCheckingBlockingOrder(false);
    }
  };

  // Fetch API link, maintenance & promo visibility status from server
  useEffect(() => {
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
  }, [bundle?.id]);

  // Instant SIM / MoMo Registered Name lookup (0ms delay as soon as 10 Ghanaian digits are typed)
  useEffect(() => {
    if (!bundle) {
      setMomoResult(null);
      setIsLookingUpMomo(false);
      return;
    }

    const clean10 = normalizeGhana10Digit(recipientPhone);
    if (!clean10) {
      setMomoResult(null);
      setIsLookingUpMomo(false);
      return;
    }

    const detected = detectGhanaNetworkFast(clean10);
    const targetNet = detected !== 'Unknown' ? detected : bundle.network;
    const cached = getCachedMomoName(clean10, targetNet);
    if (cached) {
      setMomoResult(cached);
      setIsLookingUpMomo(false);
      return;
    }

    let cancelled = false;
    setIsLookingUpMomo(true);
    fetchMomoNameFast(clean10, targetNet)
      .then((res) => {
        if (!cancelled && res) {
          setMomoResult(res);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLookingUpMomo(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [recipientPhone, bundle]);

  // Carrier prefix & MTN Up2U eligibility check (<5s cap + instant lookup from saved verified numbers)
  useEffect(() => {
    if (!bundle) {
      setPhoneValidation(null);
      setIsValidatingPhone(false);
      return;
    }

    const clean10 = normalizeGhana10Digit(recipientPhone);
    if (!clean10) {
      setPhoneValidation(null);
      setIsValidatingPhone(false);
      return;
    }

    const isMtnUp2u = bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup';
    if (isMtnUp2u) {
      const stored = getStoredVerifiedMtnNumber(clean10);
      if (stored) {
        setPhoneValidation({
          valid: true,
          formattedNumber: clean10,
          detectedNetwork: 'MTN',
          matchesSelectedNetwork: true,
          carrierStatus: 'ACTIVE',
          storedVerified: true,
          verificationMs: 0,
          dataMartVerification: {
            accepted: true,
            normalized: clean10,
            reason: null,
            verifiedAt: stored.verifiedAt,
            apiStatus: 'success',
            storedVerified: true,
            verificationMs: 0,
            gatewayMessage: 'Verified & saved automatically — instant checkout ready.'
          }
        });
        setIsValidatingPhone(false);
        return;
      }
    }

    let unmounted = false;
    const controller = new AbortController();
    let timedOut = false;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

    const runCheck = async () => {
      setIsValidatingPhone(true);
      setPhoneValidation(null);
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 13000);

      try {
        const res = await fetch('/api/verify-number', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: clean10,
            network: bundle.network,
            bundleCategory: bundle.bundleCategory,
            checkEligibility: isMtnUp2u,
            userEmail: customerEmail || user?.email
          }),
          signal: controller.signal
        });
        if (timeoutHandle) clearTimeout(timeoutHandle);
        const data: NumberVerificationResult = await res.json();
        if (unmounted) return;

        if (data?.momoLookup) {
          setMomoResult((prev) => prev || data.momoLookup || null);
        }

        if (
          isMtnUp2u &&
          data?.dataMartVerification?.accepted &&
          data?.dataMartVerification?.apiStatus === 'success'
        ) {
          saveVerifiedMtnNumber(
            clean10,
            'live_gateway',
            auth.currentUser?.uid,
            data.dataMartVerification.verifiedAt
          );
          setVerifiedNumbersList(listStoredVerifiedMtnNumbers());
        }

        setPhoneValidation(data);
      } catch (err: any) {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        if (unmounted) return;
        if (timedOut) {
          const detectedNet = detectGhanaNetworkFast(clean10);
          setPhoneValidation({
            valid: true,
            formattedNumber: clean10,
            detectedNetwork: detectedNet,
            matchesSelectedNetwork: bundle.network === detectedNet || detectedNet === 'Unknown',
            dataMartVerification: {
              accepted: true,
              normalized: clean10,
              reason: null,
              verifiedAt: new Date().toISOString(),
              apiStatus: 'deferred_background',
              gatewayMessage: 'Ghanaian MTN recipient number ready for checkout.'
            }
          });
        } else if (err?.name !== 'AbortError') {
          console.error('Phone verification failed', err);
        }
      } finally {
        if (!unmounted) {
          setIsValidatingPhone(false);
        }
      }
    };

    const timer = setTimeout(() => runCheck(), 80);

    return () => {
      unmounted = true;
      if (timeoutHandle) clearTimeout(timeoutHandle);
      controller.abort();
      clearTimeout(timer);
    };
  }, [recipientPhone, bundle, customerEmail, user?.email]);

  const handleRetryVerification = async (forceRefresh = true) => {
    if (!bundle) return;
    const clean10 = normalizeGhana10Digit(recipientPhone) || recipientPhone.trim();
    if (!clean10 || clean10.length < 9) return;

    const isMtnUp2u = bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup';
    setIsValidatingPhone(true);
    const controller = new AbortController();
    let timedOut = false;
    const timeoutHandle = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 13000);

    try {
      const res = await fetch('/api/verify-number', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: clean10,
          network: bundle.network,
          bundleCategory: bundle.bundleCategory,
          checkEligibility: isMtnUp2u,
          forceRefresh,
          userEmail: customerEmail || user?.email
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutHandle);
      const data: NumberVerificationResult = await res.json();
      if (data?.momoLookup) {
        setMomoResult((prev) => prev || data.momoLookup || null);
      }

      if (isMtnUp2u && data?.dataMartVerification) {
        if (data.dataMartVerification.accepted && data.dataMartVerification.apiStatus === 'success') {
          saveVerifiedMtnNumber(
            clean10,
            'live_gateway',
            auth.currentUser?.uid,
            data.dataMartVerification.verifiedAt
          );
          setVerifiedNumbersList(listStoredVerifiedMtnNumbers());
        } else if (forceRefresh && data.dataMartVerification.apiStatus === 'rejected') {
          removeStoredVerifiedMtnNumber(clean10);
          setVerifiedNumbersList(listStoredVerifiedMtnNumbers());
        }
      }

      setPhoneValidation(data);
    } catch (err: any) {
      clearTimeout(timeoutHandle);
      if (timedOut) {
        const detectedNet = detectGhanaNetworkFast(clean10);
        setPhoneValidation({
          valid: true,
          formattedNumber: clean10,
          detectedNetwork: detectedNet,
          matchesSelectedNetwork: bundle.network === detectedNet || detectedNet === 'Unknown',
          dataMartVerification: {
            accepted: true,
            normalized: clean10,
            reason: null,
            verifiedAt: new Date().toISOString(),
            apiStatus: 'deferred_background',
            gatewayMessage: 'Ghanaian MTN recipient number ready for checkout.'
          }
        });
      } else {
        console.error('Retry phone verification failed', err);
      }
    } finally {
      setIsValidatingPhone(false);
    }
  };

  const handleProceedToSummary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle) return;
    setErrorMessage(null);

    if (!recipientPhone) {
      setErrorMessage('Please enter a recipient Ghanaian mobile number.');
      return;
    }

    const clean10 = normalizeGhana10Digit(recipientPhone);
    if (!clean10) {
      setErrorMessage('Invalid phone number format. Enter a 10-digit Ghanaian mobile number.');
      return;
    }

    if (phoneValidation && !phoneValidation.valid) {
      setErrorMessage(phoneValidation.error || 'Invalid phone number format.');
      return;
    }

    if (bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup') {
      if (phoneValidation?.dataMartVerification?.apiStatus === 'rejected') {
        if (!acknowledgeUnverifiedMtn) {
          setErrorMessage(
            'Please tick the Unverified MTN Delivery Notice confirmation checkbox above before continuing to checkout.'
          );
          return;
        }
      }

      if (!phoneValidation?.dataMartVerification) {
        const detectedNet = detectGhanaNetworkFast(clean10);
        setPhoneValidation({
          valid: true,
          formattedNumber: clean10,
          detectedNetwork: detectedNet,
          matchesSelectedNetwork: bundle.network === detectedNet || detectedNet === 'Unknown',
          dataMartVerification: {
            accepted: true,
            normalized: clean10,
            reason: null,
            verifiedAt: new Date().toISOString(),
            apiStatus: 'deferred_background',
            gatewayMessage: 'Ghanaian MTN recipient number ready for checkout.'
          }
        });
      }
    }

    setStep('summary');
  };

  const handleApplyPromo = async (overrideCode?: string) => {
    if (!bundle) return;
    const code = (overrideCode ?? promoInput).trim().toUpperCase();
    if (!code) {
      setPromoStatus({ applied: false, code: '', discountGhs: 0, finalAmountGhs: bundle.priceGhs, error: 'Enter a promo code first.' });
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
        body: JSON.stringify({ code, bundleId: bundle.id })
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setPromoStatus({
          applied: false,
          code,
          discountGhs: 0,
          finalAmountGhs: bundle.priceGhs,
          error: data.error || 'Promo code is invalid or expired.'
        });
      } else {
        setPromoStatus({
          applied: true,
          code: data.code || code,
          discountGhs: Number(data.discountGhs || 0),
          finalAmountGhs: Number(data.finalPriceGhs ?? bundle.priceGhs),
          description: data.description
        });
      }
    } catch {
      setPromoStatus({
        applied: false,
        code,
        discountGhs: 0,
        finalAmountGhs: bundle.priceGhs,
        error: 'Unable to validate promo code right now.'
      });
    } finally {
      setIsCheckingPromo(false);
    }
  };

  const isMtnRejectedUnverified = Boolean(
    bundle &&
      bundle.network === 'MTN' &&
      bundle.bundleCategory !== 'mashup' &&
      phoneValidation?.dataMartVerification?.apiStatus === 'rejected'
  );
  const priceAfterPromoGhs = bundle
    ? (promoStatus?.applied ? promoStatus.finalAmountGhs : bundle.priceGhs)
    : 0;
  const availableReferralCreditGhs = Number((referralSummary?.creditsGhs || 0).toFixed(2));
  const appliedReferralCreditGhs =
    useReferralCredit && availableReferralCreditGhs > 0 && priceAfterPromoGhs > 0
      ? Number(Math.min(availableReferralCreditGhs, priceAfterPromoGhs).toFixed(2))
      : 0;
  const effectivePriceGhs = Number(Math.max(0, priceAfterPromoGhs - appliedReferralCreditGhs).toFixed(2));

  const canCheckoutWithAdminCode = Boolean(isAuthenticated && auth.currentUser && canUseAdminPurchase);
  const canProceedCheckout = livePurchasingEnabled || (canCheckoutWithAdminCode && gatewayStatus.datamart);

  const handleExecutePayment = async () => {
    if (!bundle) return;
    setErrorMessage(null);
    setPaystackAuthUrl(null);

    if (maintenanceMode) {
      setErrorMessage(
        maintenanceMessage || 'Storefront checkout is temporarily paused for maintenance. Please try again shortly or reach WhatsApp support.'
      );
      setStep('failed');
      return;
    }

    if (!canProceedCheckout) {
      setErrorMessage(
        'API Gateway Not Linked: Live payment and carrier dispatch credentials are not configured. BundleBay does not fabricate a fake purchase. You can place your order directly via WhatsApp.'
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
    setProcessingStatusText(
      paymentMethod === 'admin_code'
        ? 'Verifying Super Admin Purchase Code & dispatching bundle...'
        : effectivePriceGhs === 0 && appliedReferralCreditGhs > 0
        ? 'Applying your referral credit & submitting order...'
        : paymentMethod === 'wallet'
        ? 'Deducting from your BundleBay Wallet & dispatching order...'
        : 'Placing your order securely with BundleBay...'
    );

    try {
      const authHeaders = await getCustomerAuthHeaders();
      const pendingRef = getPendingReferralCode();
      const createRes = await fetch('/api/orders/create', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          bundleId: bundle.id,
          recipientPhone,
          userEmail: customerEmail || 'customer@bundlebay.com.gh',
          userId: user?.uid,
          promoCode: paymentMethod === 'admin_code' ? undefined : promoStatus?.applied ? promoStatus.code : undefined,
          verificationResult: phoneValidation?.dataMartVerification,
          paymentMethod,
          adminPurchaseCode: paymentMethod === 'admin_code' ? adminPurchaseCodeInput.trim() : undefined,
          acknowledgeUnverifiedMtn: isMtnRejectedUnverified ? acknowledgeUnverifiedMtn : undefined,
          useReferralCredit:
            paymentMethod === 'admin_code' ? false : Boolean(useReferralCredit && availableReferralCreditGhs > 0),
          referralCode: pendingRef || undefined
        })
      });

      const createData = await createRes.json();
      if (createRes.status === 400 && createData?.requiresUnverifiedConfirmation) {
        setAcknowledgeUnverifiedMtn(false);
        setStep('details');
        setErrorMessage('Please confirm the Unverified MTN Delivery Notice above before continuing.');
        return;
      }
      if (!createRes.ok || !createData.order) {
        throw new Error(createData.error || 'Failed to initialize order.');
      }

      const order: OrderRecord = createData.order;
      if (
        bundle.network === 'MTN' &&
        bundle.bundleCategory !== 'mashup' &&
        order.verificationResult?.accepted &&
        order.verificationResult?.apiStatus === 'success'
      ) {
        saveVerifiedMtnNumber(
          order.normalizedNumber || order.recipientPhone,
          'order_verified',
          auth.currentUser?.uid,
          order.verificationResult.verifiedAt
        );
        setVerifiedNumbersList(listStoredVerifiedMtnNumbers());
      }
      setCreatedOrder(order);
      onOrderCreated(order);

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
        setStep('success');
        return;
      }

      const authUrl: string | undefined = createData.paystackConfig?.authorizationUrl;
      if (authUrl) setPaystackAuthUrl(authUrl);

      const triggerVerification = async (ref: string) => {
        setProcessingStatusText('Confirming Paystack payment & placing order...');
        const verifyRes = await fetch(`/api/paystack/verify/${ref}`, {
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
        setCreatedOrder(verifyData.order);
        onOrderCreated(verifyData.order);
        setStep('success');
      };

      const paystackKey = createData.paystackConfig?.key;
      const isRealPaystackKey = Boolean(paystackKey && paystackKey.startsWith('pk_') && paystackKey !== 'pk_test_bundlebay_demo');
      const hasPaystackPop = typeof window !== 'undefined' && (window as any).PaystackPop;

      if (hasPaystackPop && isRealPaystackKey) {
        setProcessingStatusText('Opening secure Paystack gateway...');
        const handler = (window as any).PaystackPop.setup({
          key: paystackKey,
          email: customerEmail || 'customer@bundlebay.com.gh',
          amount: createData.paystackConfig.amountInPesewas,
          currency: 'GHS',
          ref: order.paymentReference,
          onClose: () => {
            setProcessingStatusText('');
            setStep('summary');
          },
          callback: (response: any) => {
            triggerVerification(response?.reference || order.paymentReference).catch((err: any) => {
              setErrorMessage(err.message || 'Payment processing error');
              setStep('failed');
            });
          }
        });
        handler.openIframe();
      } else if (isRealPaystackKey && authUrl) {
        setProcessingStatusText('Redirecting to secure Paystack hosted checkout...');
        window.location.href = authUrl;
      } else if (isRealPaystackKey) {
        throw new Error('Paystack payment modal could not load. Please disable ad blockers or refresh the page and try again.');
      } else {
        await triggerVerification(order.paymentReference);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Payment processing error');
      setStep('failed');
    }
  };

  const whatsAppOrderUrl = bundle
    ? buildChatAdminUrl(
        `Hello BundleBay Admin, I want to purchase ${bundle.name} (${bundle.network} ${bundle.volumeGb}GB) for recipient number ${recipientPhone || 'Ghana SIM'}. Price: GH₵ ${bundle.priceGhs.toFixed(2)}`
      )
    : '#';

  return (
    <AnimatePresence>
      {bundle && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-end sm:items-center justify-center">
          {/* Smooth Backdrop Fade */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-md"
          />

          {/* Floating celebration around the modal frame when order is placed! */}
          {step === 'success' && (
            <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
              <CelebrationConfetti density="burst" />
            </div>
          )}

          {/* Smooth Slide-In Bundle Checkout Pop-Up */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="purchase-modal-title"
            initial={{ opacity: 0, y: 56, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 38, scale: 0.95 }}
            transition={{
              type: 'spring',
              stiffness: 330,
              damping: 28,
              mass: 0.85
            }}
            className="relative z-20 w-full max-w-lg bb-surface-card backdrop-blur-xl rounded-3xl shadow-2xl border bb-card-border overflow-hidden"
          >
            {/* Header */}
            <div className="p-6 border-b bb-card-border flex items-center justify-between bb-drawer-head">
              <div>
                <span className="text-[11px] font-semibold tracking-wide bb-theme-text">
                  BundleBay Checkout
                </span>
                <h3
                  id="purchase-modal-title"
                  className="font-display text-xl font-bold text-slate-950 dark:text-white mt-0.5"
                >
                  {bundle.name}
                </h3>
              </div>

              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={onClose}
                aria-label="Close checkout"
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            {/* Modal Step Content with smooth step transitions */}
            <div className="p-6 relative overflow-hidden">
              <AnimatePresence mode="wait">
                {/* STEP 1: Details & Phone Validation */}
                {step === 'details' && (
                  <motion.form
                    key="step-details"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    onSubmit={handleProceedToSummary}
                    className="space-y-5"
                  >
                    {requestFrom && (
                      <div className="p-3 rounded-2xl bb-theme-soft-badge border text-xs flex items-center gap-2">
                        <Share2 className="w-4 h-4 shrink-0" />
                        <span>
                          Bundle request from <strong>{requestFrom}</strong> — verify recipient details below to pay on their behalf.
                        </span>
                      </div>
                    )}

                    {/* Product quick summary */}
                    <div className="p-4 rounded-2xl bb-surface-tint border bb-card-border flex items-center justify-between">
                      <div>
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {bundle.bundleCategory === 'mashup' ? 'Selected MashUp Combo' : 'Selected Package'}
                        </div>
                        <div className="font-display text-base font-bold text-slate-950 dark:text-white">
                          {bundle.bundleCategory === 'mashup' ? bundle.name : `${bundle.volumeGb} GB ${bundle.network} Data`}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {bundle.bundleCategory === 'mashup' && (bundle.mb || bundle.onnetMins || bundle.offnetMins || bundle.smsCount)
                            ? `${bundle.mb ? `${bundle.mb} MB` : 'Data'}${bundle.onnetMins ? ` · ${bundle.onnetMins}m On-Net` : ''}${bundle.offnetMins ? ` · ${bundle.offnetMins}m Off-Net` : ''}${bundle.smsCount ? ` · ${bundle.smsCount} SMS` : ''} · ${bundle.validity}`
                            : bundle.validity}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold bb-theme-text tabular-nums font-display">
                          GH₵ {bundle.priceGhs.toFixed(2)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Direct Wholesale Price
                        </div>
                      </div>
                    </div>

                    {configLoaded && !livePurchasingEnabled && (
                      <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs space-y-1">
                        <div className="font-semibold flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>{apiReachable ? 'API Gateway Not Linked' : 'Backend API Server Unreachable'}</span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                          {apiReachable
                            ? `Online checkout is temporarily waiting for gateway setup (${[
                                !gatewayStatus.paystack ? 'Payment Gateway' : '',
                                !gatewayStatus.datamart ? 'Carrier Dispatch Gateway' : ''
                              ]
                                .filter(Boolean)
                                .join(' & ')}). You can place your order directly via WhatsApp support.`
                            : 'Could not reach the checkout server on this deployment. You can place your order directly via WhatsApp support.'}
                        </p>
                      </div>
                    )}

                    {/* Recipient Phone Input + Collapsible Saved Favorites Button */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Recipient Ghanaian Phone Number
                        </label>
                        <div className="flex items-center gap-2.5">
                          {phoneValidation?.valid && (
                            <button
                              type="button"
                              onClick={() => {
                                const { saved } = toggleFavoriteNumber(
                                  phoneValidation.formattedNumber,
                                  phoneValidation.detectedNetwork
                                );
                                setFavoriteNumbers(saved);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold bb-theme-text hover:underline cursor-pointer"
                            >
                              <Star
                                className={`w-3 h-3 ${
                                  isFavoriteNumber(phoneValidation.formattedNumber)
                                    ? 'fill-amber-400 text-amber-500'
                                    : ''
                                }`}
                              />
                              <span>
                                {isFavoriteNumber(phoneValidation.formattedNumber) ? 'Saved' : 'Save'}
                              </span>
                            </button>
                          )}
                          {(favoriteNumbers.length > 0 || (bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup' && verifiedNumbersList.length > 0)) && (
                            <button
                              type="button"
                              onClick={() => setShowSavedNumbers((prev) => !prev)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                                showSavedNumbers
                                  ? 'bb-nav-active'
                                  : 'bb-surface-tint bb-card-border text-slate-600 dark:text-slate-300 hover:border-[var(--bb-400)]'
                              }`}
                            >
                              <ShieldCheck className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                              <span>
                                Saved ({favoriteNumbers.length + verifiedNumbersList.filter(v => !favoriteNumbers.some(f => f.phone === v.normalizedNumber)).length})
                              </span>
                            </button>
                          )}
                          {onOpenContacts && (
                            <button
                              type="button"
                              onClick={onOpenContacts}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bb-surface-tint bb-card-border text-[11px] font-semibold bb-theme-text hover:border-[var(--bb-400)] transition-colors cursor-pointer"
                            >
                              <Users className="w-2.5 h-2.5" />
                              <span>Contacts</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="relative">
                        <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="tel"
                          required
                          value={recipientPhone}
                          onChange={(e) => {
                            setRecipientPhone(e.target.value);
                            setAcknowledgeUnverifiedMtn(false);
                            setErrorMessage(null);
                          }}
                          placeholder="e.g. 024XXXXXXX or 054XXXXXXX"
                          className="w-full pl-10 pr-10 py-3 text-sm rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)] transition-shadow"
                        />
                        {isValidatingPhone && (
                          <Loader2 className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin bb-theme-text" />
                        )}
                      </div>

                      <AnimatePresence>
                        {showSavedNumbers && (favoriteNumbers.length > 0 || (bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup' && verifiedNumbersList.length > 0)) && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden"
                          >
                            <div className="mt-1.5 p-2.5 rounded-xl bb-surface-tint border bb-card-border space-y-2 text-[11px]">
                              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                                <span className="font-semibold">Tap a saved or verified recipient</span>
                                <button
                                  type="button"
                                  onClick={() => setShowSavedNumbers(false)}
                                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                >
                                  Hide
                                </button>
                              </div>
                              {favoriteNumbers.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {favoriteNumbers.map((fav) => (
                                    <div
                                      key={fav.phone}
                                      className={`inline-flex items-center rounded-lg border overflow-hidden ${
                                        recipientPhone.replace(/[\s\-()]/g, '') === fav.phone
                                          ? 'bb-nav-active font-bold'
                                          : 'bb-surface-card bb-card-border text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRecipientPhone(fav.phone);
                                          setShowSavedNumbers(false);
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-1 font-mono hover:opacity-85 cursor-pointer"
                                      >
                                        <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                                        <span>{fav.phone}</span>
                                        {fav.network && fav.network !== 'Unknown' && (
                                          <span className="font-sans text-[10px] opacity-75">({fav.network})</span>
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        title="Remove saved number"
                                        onClick={() => {
                                          const { saved } = toggleFavoriteNumber(fav.phone, fav.network);
                                          setFavoriteNumbers(saved);
                                          if (saved.length === 0 && verifiedNumbersList.length === 0) setShowSavedNumbers(false);
                                        }}
                                        className="px-1.5 py-1 text-slate-400 hover:text-rose-600 border-l border-slate-200 dark:border-slate-700 cursor-pointer"
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup' && verifiedNumbersList.length > 0 && (
                                <div className="space-y-1 pt-1 border-t border-slate-200/80 dark:border-slate-700/80">
                                  <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                    Auto-Saved Verified MTN Numbers (Instant Checkout)
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {verifiedNumbersList.slice(0, 8).map((v) => (
                                      <button
                                        key={v.normalizedNumber}
                                        type="button"
                                        onClick={() => {
                                          setRecipientPhone(v.normalizedNumber);
                                          setShowSavedNumbers(false);
                                        }}
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-mono cursor-pointer transition-colors ${
                                          normalizeGhana10Digit(recipientPhone) === v.normalizedNumber
                                            ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-400 text-emerald-900 dark:text-emerald-200 font-bold'
                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-300'
                                        }`}
                                      >
                                        <ShieldCheck className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                                        <span>{v.normalizedNumber}</span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Instant Registered SIM / MoMo Name display (appears immediately after 10 digits are dialed, never blocks checkout) */}
                      {(() => {
                        const clean10 = normalizeGhana10Digit(recipientPhone);
                        const detectedFast = clean10 ? detectGhanaNetworkFast(clean10) : 'Unknown';
                        const activeMomo = momoResult || phoneValidation?.momoLookup;
                        if (!clean10 && !phoneValidation) return null;

                        return (
                          <motion.div
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.16 }}
                            className="pt-1 text-xs space-y-2"
                          >
                            {clean10 && (
                              <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Valid Ghanaian number ({phoneValidation?.detectedNetwork || detectedFast} network prefix detected)
                                </span>
                              </div>
                            )}

                            {clean10 && (
                              isLookingUpMomo && !activeMomo ? (
                                <div className="p-2.5 rounded-xl bb-theme-soft-badge border text-xs flex items-center gap-2">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                  <span>Checking registered SIM / MoMo name...</span>
                                </div>
                              ) : activeMomo ? (
                                activeMomo.status === 'registered' && activeMomo.registeredName ? (
                                  <div className="p-2.5 rounded-xl bb-theme-soft-badge border text-xs space-y-0.5">
                                    <div className="flex items-center gap-1.5 font-semibold">
                                      <UserCheck className="w-4 h-4 shrink-0" />
                                      <span>Registered SIM Name: {activeMomo.registeredName}</span>
                                    </div>
                                    <p className="text-[11px] opacity-85">
                                      Confirmed {activeMomo.network} Mobile Money holder — verify this matches your intended recipient.
                                    </p>
                                  </div>
                                ) : activeMomo.status === 'not_registered' ? (
                                  <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs space-y-0.5">
                                    <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                                      <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                      <span>Not registered with MoMo</span>
                                    </div>
                                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                      No Mobile Money account is linked to this {activeMomo.network} SIM, or MoMo name lookup returned unregistered. You can continue checkout either way.
                                    </p>
                                  </div>
                                ) : (
                                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-400 text-[11px] flex items-center gap-1.5">
                                    <Info className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                                    <span>
                                      {activeMomo.message || 'SIM MoMo name lookup unavailable right now — checkout continues normally.'}
                                    </span>
                                  </div>
                                )
                              ) : null
                            )}

                            {clean10 && bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup' && isValidatingPhone && !phoneValidation && (
                              <div className="p-2.5 rounded-xl bb-theme-soft-badge border text-xs flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                  <span>
                                    {verifySecondsElapsed >= 7
                                      ? `Auto-retrying verification (${verifySecondsElapsed}s / 13s max)...`
                                      : `Verifying MTN Up2U eligibility (${verifySecondsElapsed}s / 7s)...`}
                                  </span>
                                </span>
                                <span className="text-[10px] font-mono tabular-nums opacity-75 shrink-0">
                                  {Math.max(0, 13 - verifySecondsElapsed)}s
                                </span>
                              </div>
                            )}

                            {phoneValidation && (
                              phoneValidation.valid || (bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup' && Boolean(phoneValidation.dataMartVerification)) ? (
                                <div className="space-y-1.5">
                                  {bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup' && phoneValidation.dataMartVerification && (
                                phoneValidation.dataMartVerification.apiStatus === 'unconfigured_key' ? (
                                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs space-y-0.5">
                                    <div className="flex items-center gap-1.5 font-semibold">
                                      <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                                      <span>Ghanaian MTN Format Verified</span>
                                    </div>
                                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                                      Number prefix and 10-digit format verified. Live carrier eligibility service is currently not linked in the backend environment.
                                    </p>
                                  </div>
                                ) : phoneValidation.dataMartVerification.apiStatus === 'deferred_background' ? (
                                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 font-semibold">
                                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>MTN Recipient Number Ready</span>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={isValidatingPhone}
                                        onClick={() => handleRetryVerification(true)}
                                        className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline disabled:opacity-50 cursor-pointer shrink-0"
                                      >
                                        Re-check
                                      </button>
                                    </div>
                                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                      Beneficiary ({phoneValidation.dataMartVerification.normalized}) format confirmed — ready for checkout.
                                    </p>
                                  </div>
                                ) : phoneValidation.dataMartVerification.accepted ? (
                                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 font-semibold">
                                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>
                                          {phoneValidation.storedVerified || phoneValidation.dataMartVerification.storedVerified
                                            ? 'MTN Up2U Verified (Saved · Instant)'
                                            : 'MTN Up2U Verified Eligible'}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={isValidatingPhone}
                                        onClick={() => handleRetryVerification(true)}
                                        className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline disabled:opacity-50 cursor-pointer shrink-0"
                                      >
                                        Re-verify
                                      </button>
                                    </div>
                                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                      {phoneValidation.storedVerified || phoneValidation.dataMartVerification.storedVerified
                                        ? `Beneficiary (${phoneValidation.dataMartVerification.normalized}) was previously verified and saved — ready immediately.`
                                        : `Beneficiary (${phoneValidation.dataMartVerification.normalized}) verified eligible on live MTN carrier gateway${typeof phoneValidation.verificationMs === 'number' && phoneValidation.verificationMs > 0 ? ` in ${(phoneValidation.verificationMs / 1000).toFixed(1)}s` : ''} and saved automatically.`}
                                    </p>
                                  </div>
                                ) : phoneValidation.dataMartVerification.apiStatus === 'unavailable' ? (
                                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs space-y-1">
                                    <div className="flex items-center gap-1.5 font-semibold">
                                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                                      <span>MTN Verification Notice</span>
                                    </div>
                                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                                      {phoneValidation.dataMartVerification.reason || 'Verification check could not finish cleanly right now.'}
                                    </p>
                                    <button
                                      type="button"
                                      disabled={isValidatingPhone}
                                      onClick={() => handleRetryVerification(true)}
                                      className="text-xs font-semibold text-amber-700 dark:text-amber-300 underline hover:text-amber-900 dark:hover:text-amber-100 disabled:opacity-50 cursor-pointer"
                                    >
                                      {isValidatingPhone ? 'Retrying verification...' : 'Retry Verification'}
                                    </button>
                                  </div>
                                ) : (
                                  <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-xs space-y-2.5">
                                    <div className="flex items-start gap-2">
                                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                      <div className="space-y-1">
                                        <p className="font-bold text-amber-950 dark:text-amber-100">
                                          {UNVERIFIED_MTN_NOTICE.title}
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
                                )
                              )}

                              {phoneValidation.valid && !phoneValidation.matchesSelectedNetwork && (
                                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 flex items-start gap-2 text-[11px]">
                                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                                  <span>
                                    Notice: You selected a <strong>{bundle.network}</strong> bundle, but this number prefix typically belongs to <strong>{phoneValidation.detectedNetwork}</strong>. If this number was ported, you can still proceed.
                                  </span>
                                </div>
                              )}
                            </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>{phoneValidation.error}</span>
                              </div>
                            )
                          )}
                          </motion.div>
                        );
                      })()}
                    </div>

                      {(() => {
                        const cleanTyped = normalizeGhanaPhone(recipientPhone);
                        const blockingOrder = matchedBlockingOrder;
                        if (!blockingOrder || !cleanTyped) return null;
                        return (
                          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs space-y-2">
                            <div className="font-semibold flex items-center gap-1.5">
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                              <span>Duplicate Order Guard Active ({blockingOrder.id})</span>
                            </div>
                            <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                              An active order is currently processing for <strong className="font-mono">{cleanTyped}</strong>. BundleBay automatically verifies carrier delivery and unlocks this number as soon as the bundle arrives.
                            </p>
                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                disabled={isCheckingBlockingOrder}
                                onClick={() => handleVerifyBlockingOrderNow(blockingOrder.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-950 dark:text-amber-100 underline cursor-pointer disabled:opacity-60"
                              >
                                {isCheckingBlockingOrder ? 'Checking Carrier Status...' : 'Check Delivery Now'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onTrackOrder(blockingOrder.id);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-950 dark:text-amber-200 underline cursor-pointer"
                              >
                                <span>Track {blockingOrder.id} →</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()}

                    {/* Customer Email */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Email Address (Optional)
                      </label>
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full px-4 py-3 text-sm rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)] transition-shadow"
                      />
                    </div>

                    {errorMessage && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs"
                      >
                        {errorMessage}
                      </motion.div>
                    )}

                    <motion.button
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.985 }}
                      type="submit"
                      className="w-full py-3.5 px-4 text-xs font-bold rounded-xl bb-btn-cta transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Continue to Summary</span>
                      <ArrowRight className="w-4 h-4" />
                    </motion.button>

                    <div className="pt-1 space-y-2 text-center">
                      {onOpenBulkPurchase && (
                        <div>
                          <button
                            type="button"
                            onClick={onOpenBulkPurchase}
                            className="text-[11px] font-semibold bb-theme-text hover:underline cursor-pointer"
                          >
                            Buying for multiple numbers? Switch to Bulk Purchase →
                          </button>
                        </div>
                      )}

                      <div>
                        <button
                          type="button"
                          onClick={() => setShowRequestLinkBox((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:opacity-80 cursor-pointer"
                        >
                          <Share2 className="w-3 h-3 bb-theme-text" />
                          <span>{showRequestLinkBox ? 'Hide Pay-For-Me Request Link' : 'Ask someone to pay for me (Request Link)'}</span>
                        </button>
                      </div>

                      {showRequestLinkBox && (
                        <div className="p-3 rounded-2xl bb-surface-tint border bb-card-border text-left space-y-2">
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            Share a direct checkout link pre-filled with this <strong>{bundle.name}</strong> bundle and your recipient number so a friend, parent, or sponsor can pay via MoMo or Card.
                          </p>
                          <input
                            type="text"
                            value={requesterNameInput}
                            onChange={(e) => setRequesterNameInput(e.target.value)}
                            placeholder="Your name (optional, e.g. Ama)"
                            className="w-full px-3 py-1.5 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                          />
                          {(() => {
                            const normalized = normalizeGhanaPhone(recipientPhone) || recipientPhone.trim();
                            const reqUrl = normalized
                              ? buildPaymentRequestUrl(window.location.origin, {
                                  bundleId: bundle.id,
                                  phone: normalized,
                                  from: requesterNameInput
                                })
                              : '';
                            const waHref = reqUrl
                              ? `https://wa.me/?text=${encodeURIComponent(
                                  `Hi! Please help top up ${bundle.bundleCategory === 'mashup' ? bundle.name : `${bundle.volumeGb} GB`} (${bundle.network}, GH₵ ${bundle.priceGhs.toFixed(2)}) for my number ${normalized} via BundleBay: ${reqUrl}`
                                )}`
                              : '#';

                            return (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={!normalized}
                                  onClick={() => {
                                    if (!reqUrl) return;
                                    navigator.clipboard?.writeText(reqUrl).then(() => {
                                      setCopiedRequestLink(true);
                                      setTimeout(() => setCopiedRequestLink(false), 2200);
                                    }).catch(() => {});
                                  }}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bb-btn-cta disabled:opacity-45 text-[11px] font-bold cursor-pointer"
                                >
                                  {copiedRequestLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                  <span>{copiedRequestLink ? 'Request Link Copied' : 'Copy Request Link'}</span>
                                </button>
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-disabled={!normalized}
                                  onClick={(e) => {
                                    if (!normalized) e.preventDefault();
                                  }}
                                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold ${
                                    !normalized ? 'opacity-45 pointer-events-none' : ''
                                  }`}
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>Send via WhatsApp</span>
                                </a>
                              </div>
                            );
                          })()}
                          {!recipientPhone.trim() && (
                            <p className="text-[10px] text-amber-700 dark:text-amber-400">
                              Enter the recipient Ghanaian phone number above to activate your request link.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.form>
                )}

                {/* STEP 2: Purchase Summary & Confirmation Screen */}
                {step === 'summary' && (
                  <motion.div
                    key="step-summary"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-6"
                  >
                    <div className="p-4 rounded-2xl bb-surface-tint border bb-card-border space-y-3">
                      <div className="flex items-center justify-between text-xs pb-2 border-b bb-card-border">
                        <span className="text-slate-500">Network Carrier</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{bundle.network} Ghana</span>
                      </div>
                      <div className="flex items-center justify-between text-xs pb-2 border-b bb-card-border">
                        <span className="text-slate-500">{bundle.bundleCategory === 'mashup' ? 'Combo Bundle' : 'Data Volume'}</span>
                        <span className="font-semibold text-slate-900 dark:text-white text-right">
                          {bundle.bundleCategory === 'mashup' ? `${bundle.name} (${bundle.validity})` : `${bundle.volumeGb} GB (${bundle.validity})`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs pb-2 border-b bb-card-border">
                        <span className="text-slate-500">Recipient Phone</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">{recipientPhone}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-xs pb-2 border-b bb-card-border">
                        <span className="text-slate-500 shrink-0">Registered SIM Name</span>
                        {(() => {
                          const summaryMomo = momoResult || phoneValidation?.momoLookup;
                          if (summaryMomo?.status === 'registered' && summaryMomo.registeredName) {
                            return (
                              <span className="font-semibold bb-theme-text flex items-center gap-1 text-right">
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>{summaryMomo.registeredName}</span>
                              </span>
                            );
                          }
                          if (summaryMomo?.status === 'not_registered') {
                            return (
                              <span className="font-medium text-amber-700 dark:text-amber-300 text-right">
                                Not registered with MoMo (checkout allowed)
                              </span>
                            );
                          }
                          return (
                            <span className="font-medium text-slate-500 dark:text-slate-400 text-right">
                              {isLookingUpMomo ? 'Checking SIM name...' : 'Unverified (checkout allowed)'}
                            </span>
                          );
                        })()}
                      </div>
                      {bundle.network === 'MTN' && bundle.bundleCategory !== 'mashup' && (
                        <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200/70 dark:border-slate-700">
                          <span className="text-slate-500">MTN Up2U Verification</span>
                          {isMtnRejectedUnverified ? (
                            <span className="font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1 text-right">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              Unverified (Extended Queue Confirmed)
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {phoneValidation?.dataMartVerification?.apiStatus === 'deferred_background'
                                ? 'Recipient Ready'
                                : 'Verified Eligible'}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200/70 dark:border-slate-700">
                        <span className="text-slate-500">Gateway Status</span>
                        <span className={`font-semibold flex items-center gap-1 ${livePurchasingEnabled && !maintenanceMode ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                          {maintenanceMode ? (
                            <>
                              <AlertCircle className="w-3.5 h-3.5" /> Storefront Maintenance Active
                            </>
                          ) : livePurchasingEnabled ? (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5" /> Live Paystack MoMo Gateway
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-3.5 h-3.5" /> API Not Linked (Live Disabled)
                            </>
                          )}
                        </span>
                      </div>

                      {/* Promo Code Entry (only displayed when Admin sets Promos to Shown) */}
                      {promosVisible && livePurchasingEnabled && !maintenanceMode && (
                        <div className="pt-1 pb-2 border-b border-slate-200/70 dark:border-slate-700 space-y-2">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <Tag className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                value={promoInput}
                                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                                placeholder="Promo code (optional)"
                                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white font-mono uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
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
                                <Check className="w-3.5 h-3.5" /> Code {promoStatus.code} applied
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
                        <div className="pt-1 pb-2 border-b border-slate-200/70 dark:border-slate-700">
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

                      <div className="flex items-center justify-between text-sm pt-1">
                        <span className="font-semibold text-slate-900 dark:text-white">Total Amount</span>
                        <div className="text-right">
                          {(promoStatus?.applied || appliedReferralCreditGhs > 0) && (
                            <span className="text-xs text-slate-400 line-through mr-2 font-mono">
                              GH₵ {bundle.priceGhs.toFixed(2)}
                            </span>
                          )}
                          <span className="font-display font-bold bb-theme-text text-lg tabular-nums">
                            GH₵ {effectivePriceGhs.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {!canProceedCheckout || maintenanceMode ? (
                      <div className="space-y-3">
                        <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 bb-theme-text" />
                            <span>{maintenanceMode ? 'Temporary Maintenance Pause' : 'Zero-Simulation Policy'}</span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                            {maintenanceMode
                              ? (maintenanceMessage || 'BundleBay is undergoing a brief scheduled update. Please try again shortly or reach WhatsApp support.')
                              : 'Because live payment and carrier dispatch credentials are not yet linked on this server, automated web checkout is disabled to ensure no fake purchases are generated.'}
                          </p>
                        </div>

                        <motion.a
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.985 }}
                          href={whatsAppOrderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-3.5 px-4 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>Chat Admin to Order</span>
                          <ExternalLink className="w-3.5 h-3.5 ml-1" />
                        </motion.a>

                        <button
                          type="button"
                          onClick={() => setStep('details')}
                          className="w-full py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          ← Back to Phone Number
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {isAuthenticated && auth.currentUser && (effectivePriceGhs > 0 || canCheckoutWithAdminCode) && (
                          <div className="space-y-2">
                            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Payment Method
                            </span>
                            <div className={`grid grid-cols-1 ${canCheckoutWithAdminCode ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2`}>
                              {effectivePriceGhs > 0 && (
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
                                    <div className="text-[10px] opacity-75">Direct instant checkout</div>
                                  </div>
                                </button>
                              )}

                              {effectivePriceGhs > 0 && (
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

                            {paymentMethod === 'wallet' && walletBalanceGhs < effectivePriceGhs && (
                              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  Wallet shortfall: need <strong>GH₵ {(effectivePriceGhs - walletBalanceGhs).toFixed(2)}</strong> more.
                                </span>
                                {onOpenTopUp && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenTopUp(Math.max(5, Math.ceil(effectivePriceGhs - walletBalanceGhs)))}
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
                                    htmlFor="single-admin-purchase-code"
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
                                    Server env <code className="font-mono font-bold">ADMIN_PURCHASE_CODE</code> is not configured yet. Set it in your server environment to authorize purchases.
                                  </p>
                                )}

                                <div className="relative">
                                  <input
                                    id="single-admin-purchase-code"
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

                        {errorMessage && (
                          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                            {errorMessage}
                          </div>
                        )}

                        <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>
                            {paymentMethod === 'admin_code' && canCheckoutWithAdminCode
                              ? 'Authorized via Super Admin Purchase Code (GH₵ 0.00 charged to Paystack or Wallet). '
                              : effectivePriceGhs === 0 && appliedReferralCreditGhs > 0
                              ? 'Covered 100% by your BundleBay Referral Credit. '
                              : paymentMethod === 'wallet'
                              ? 'Instant zero-fee BundleBay Wallet settlement. '
                              : 'Protected by Paystack 256-bit encryption. '}
                            By paying, you confirm recipient{' '}
                            <strong className="font-mono text-slate-800 dark:text-slate-200">{recipientPhone}</strong> is correct under our{' '}
                            {onNavigate ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onNavigate('refund-policy');
                                  onClose();
                                }}
                                className="underline bb-theme-text cursor-pointer"
                              >
                                Refund Policy
                              </button>
                            ) : (
                              'Refund Policy'
                            )}
                            .
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <motion.button
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={() => setStep('details')}
                            className="w-1/3 py-3 px-4 text-xs font-semibold rounded-xl border bb-card-border text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            Back
                          </motion.button>
                          <motion.button
                            whileHover={{ scale: 1.01 }}
                            whileTap={{ scale: 0.985 }}
                            type="button"
                            disabled={
                              (effectivePriceGhs > 0 && paymentMethod === 'wallet' && walletBalanceGhs < effectivePriceGhs) ||
                              (paymentMethod === 'admin_code' && !adminPurchaseCodeInput.trim())
                            }
                            onClick={handleExecutePayment}
                            className="w-2/3 py-3 px-4 text-xs font-bold rounded-xl bb-btn-cta disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>
                              {paymentMethod === 'admin_code' && canCheckoutWithAdminCode
                                ? 'Place Order with Admin Code'
                                : effectivePriceGhs === 0 && appliedReferralCreditGhs > 0
                                ? 'Place Order with Referral Credit'
                                : paymentMethod === 'wallet'
                                ? `Pay GH₵ ${effectivePriceGhs.toFixed(2)} from Wallet`
                                : `Pay GH₵ ${effectivePriceGhs.toFixed(2)}`}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* STEP 3: Real Transaction Engine Processing State */}
                {step === 'processing' && (
                  <motion.div
                    key="step-processing"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="py-10 text-center space-y-4"
                  >
                    <Loader2 className="w-12 h-12 bb-theme-text animate-spin mx-auto" />
                    <div className="space-y-1">
                      <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Completing Your Order
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {processingStatusText}
                      </p>
                    </div>
                    {paystackAuthUrl && (
                      <div className="pt-2">
                        <a
                          href={paystackAuthUrl}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border bb-theme-soft-badge text-xs font-semibold hover:opacity-90"
                        >
                          <span>Pop-up blocked? Open Paystack Checkout Page</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Please do not close this window. Your transaction reference is being secured.
                    </p>
                  </motion.div>
                )}

                {/* STEP 4: Order Placed Celebration State */}
                {step === 'success' && createdOrder && (
                  <motion.div
                    key="step-success"
                    initial={{ opacity: 0, scale: 0.92, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                    className="relative py-4 text-center space-y-5 overflow-hidden rounded-2xl"
                  >
                    {/* Floating 🎊🎉 celebration inside the Order Placed section */}
                    <CelebrationConfetti density="burst" />

                    <div className="relative z-10 space-y-5">
                      {/* Animated Celebration Badge */}
                      <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
                        <motion.div
                          initial={{ scale: 0.6, opacity: 0.8 }}
                          animate={{ scale: 1.5, opacity: 0 }}
                          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
                          className="absolute inset-0 rounded-full bg-emerald-400/35"
                        />
                        <motion.div
                          initial={{ scale: 0.4, rotate: -20 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                          className="relative w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-md shadow-emerald-500/20"
                        >
                          <CheckCircle2 className="w-8 h-8" />
                        </motion.div>
                      </div>

                      <div>
                        <span className="text-xs font-semibold tracking-wide text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                          <span aria-hidden="true">🎉</span>
                          <span>Payment Verified · Order Placed</span>
                          <span aria-hidden="true">🎊</span>
                        </span>
                        <h4 className="font-display text-2xl font-bold text-slate-950 dark:text-white mt-1">
                          Order Placed!
                        </h4>
                        <div className="inline-flex items-center justify-center gap-1.5 mt-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            Order ID: <strong className="font-mono text-slate-900 dark:text-white">{createdOrder.id}</strong>
                          </span>
                          <button
                            type="button"
                            title="Copy Order Reference"
                            onClick={() => {
                              navigator.clipboard?.writeText(createdOrder.id).then(() => {
                                setCopiedOrderId(true);
                                setTimeout(() => setCopiedOrderId(false), 2000);
                              }).catch(() => {});
                            }}
                            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {copiedOrderId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            title="Share Cross-Device Tracking Link"
                            onClick={() => {
                              const shareUrl = `${window.location.origin}/tracking?track=${encodeURIComponent(createdOrder.id)}`;
                              if (navigator.share) {
                                navigator.share({ title: `BundleBay Order ${createdOrder.id}`, url: shareUrl }).catch(() => {});
                              } else {
                                navigator.clipboard?.writeText(shareUrl).then(() => {
                                  setCopiedShareUrl(true);
                                  setTimeout(() => setCopiedShareUrl(false), 2500);
                                }).catch(() => {});
                              }
                            }}
                            className="p-1 rounded-md text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                          >
                            {copiedShareUrl ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: 0.12 }}
                        className="p-4 rounded-2xl bb-surface-tint backdrop-blur-sm border border-emerald-200/80 dark:border-emerald-800/60 text-left text-xs space-y-2.5"
                      >
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Recipient:</span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">{createdOrder.recipientPhone}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Bundle:</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{createdOrder.bundleName}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Status:</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {createdOrder.lifecycleStatus === 'completed' ? 'Delivered' : 'Order Placed'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">ETA:</span>
                          <span className="text-slate-900 dark:text-white font-medium">{createdOrder.providerEta}</span>
                        </div>
                      </motion.div>

                      {/* Post-Order Viral Referral Share Prompt */}
                      <PostOrderReferralPrompt
                        bundleLabel={`${createdOrder.network} ${createdOrder.bundleName}`}
                        onOpenAuth={onOpenAuth}
                      />

                      {/* Duplicate Order Notice inside Order Placed confirmation */}
                      <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-left text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>Auto-Delivery Tracking:</strong> BundleBay automatically checks carrier delivery in the background and unlocks <strong className="font-mono">{createdOrder.recipientPhone}</strong> for new orders as soon as your bundle arrives.
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                        <motion.button
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.985 }}
                          type="button"
                          onClick={() => window.print()}
                          className="w-full sm:w-auto py-3 px-4 text-xs font-semibold rounded-xl border bb-card-border bb-surface-card bb-theme-text hover:opacity-90 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 no-print"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print Receipt</span>
                        </motion.button>
                        <motion.button
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.985 }}
                          type="button"
                          onClick={onClose}
                          className="w-full sm:flex-1 py-3 px-4 text-xs font-semibold rounded-xl border bb-card-border text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer no-print"
                        >
                          Done
                        </motion.button>
                        <motion.button
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.985 }}
                          type="button"
                          onClick={() => {
                            onTrackOrder(createdOrder.id);
                            onClose();
                          }}
                          className="w-full sm:flex-1 py-3 px-4 text-xs font-bold rounded-xl bb-btn-cta transition-all cursor-pointer no-print"
                        >
                          Track Order
                        </motion.button>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* STEP 5: Operational Notice / Error State */}
                {step === 'failed' && (
                  <motion.div
                    key="step-failed"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="py-4 text-center space-y-4"
                  >
                    <div
                      className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto ${
                        livePurchasingEnabled && !maintenanceMode
                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                          : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <AlertCircle className="w-8 h-8" />
                    </div>

                    <div>
                      <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {maintenanceMode
                          ? 'Storefront Maintenance Active'
                          : !livePurchasingEnabled
                          ? 'Live Purchasing Disabled (API Not Linked)'
                          : 'Checkout Could Not Complete'}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 max-w-sm mx-auto leading-relaxed">
                        {errorMessage || 'An unexpected checkout error occurred. Please review your details and try again or reach WhatsApp support.'}
                      </p>
                    </div>

                    <div className="pt-2 space-y-2">
                      {livePurchasingEnabled && !maintenanceMode && (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMessage(null);
                            setStep('summary');
                          }}
                          className="w-full py-3 px-4 text-xs font-bold rounded-xl bb-btn-cta transition-all cursor-pointer"
                        >
                          Try Again
                        </button>
                      )}

                      <motion.a
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        href={whatsAppOrderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 px-4 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Chat Admin to Order</span>
                      </motion.a>

                      <button
                        type="button"
                        onClick={onClose}
                        className="w-full py-2.5 px-4 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        Close
                      </button>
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
