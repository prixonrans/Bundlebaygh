import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Loader2,
  LogOut,
  Package,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  MessageSquare,
  UserPlus,
  Wallet,
  AlertCircle,
  Lock,
  Gift,
  Store,
  Wifi,
  Zap,
  X,
  Truck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { MobileNetwork, OrderRecord } from '../types';
import { AIAssistantModal } from './AIAssistantModal';
import { WhatsAppRolloutLauncher } from './WhatsAppRolloutLauncher';
import { WHATSAPP_GROUP_URL } from '../lib/whatsapp';

interface AgentPublicStoreInfo {
  id: string;
  slug: string;
  storeName: string;
  tagline: string;
  supportPhone: string;
  supportEmail?: string;
  status: 'active' | 'suspended';
}

interface AgentBundleItem {
  id: string;
  network: MobileNetwork;
  bundleCategory?: 'data' | 'mashup';
  comboCost?: number;
  mb?: number;
  onnetMins?: number;
  offnetMins?: number;
  smsCount?: number;
  validityDays?: number;
  name: string;
  volumeGb: number;
  priceGhs: number;
  validity: string;
  description: string;
  inStock: boolean;
}

interface AgentStorefrontViewProps {
  slug: string;
}

type StoreTab = 'bundles' | 'wallet' | 'orders';
type NetworkTab = 'MTN' | 'Telecel' | 'AT' | 'ALL';

function CarrierEmblem({ network, size = 'md' }: { network: MobileNetwork; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'w-8 h-8 text-[10px]' : 'w-10 h-10 text-[11px]';
  if (network === 'MTN') {
    return (
      <span className={`${dim} rounded-full bg-[#FFCB05] text-slate-950 font-black inline-flex items-center justify-center shrink-0 tracking-tight border border-amber-500/40`}>
        MTN
      </span>
    );
  }
  if (network === 'Telecel') {
    return (
      <span className={`${dim} rounded-full bg-[#E60000] text-white font-extrabold inline-flex items-center justify-center shrink-0 tracking-tight`}>
        tel
      </span>
    );
  }
  return (
    <span className={`${dim} rounded-full bg-gradient-to-b from-[#0F2C67] to-[#D9232E] text-white font-extrabold inline-flex items-center justify-center shrink-0 tracking-tight`}>
      at
    </span>
  );
}

function buildWhatsappUrl(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0/, '233');
  return digits ? `https://wa.me/${digits}` : '#';
}

export const AgentStorefrontView: React.FC<AgentStorefrontViewProps> = ({ slug }) => {
  const {
    user,
    isAuthenticated,
    loading: authLoading,
    walletBalanceGhs,
    refreshWallet,
    login,
    register,
    signInWithGoogle,
    logout
  } = useAuth();

  const [storeLoading, setStoreLoading] = useState(true);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [agent, setAgent] = useState<AgentPublicStoreInfo | null>(null);
  const [products, setProducts] = useState<AgentBundleItem[]>([]);
  const [networks, setNetworks] = useState({
    mtnEnabled: true,
    telecelEnabled: true,
    atEnabled: true,
    mashupEnabled: true
  });
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [topUpFeeRate, setTopUpFeeRate] = useState(0.04);

  // Registration gate state
  const [statusLoading, setStatusLoading] = useState(true);
  const [isRegistered, setIsRegistered] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Storefront tabs & filters
  const [activeTab, setActiveTab] = useState<StoreTab>('bundles');
  const [networkFilter, setNetworkFilter] = useState<NetworkTab>('MTN');
  const [searchQuery, setSearchQuery] = useState('');

  // Checkout modal state
  const [selectedBundle, setSelectedBundle] = useState<AgentBundleItem | null>(null);
  const [recipientPhone, setRecipientPhone] = useState('');
  const [momoLookup, setMomoLookup] = useState<{
    loading: boolean;
    status?: string;
    registeredName?: string | null;
    message?: string;
  }>({ loading: false });
  const [promoCode, setPromoCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'paystack' | 'wallet'>('paystack');
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutBanner, setCheckoutBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Wallet top-up & white-label gift vouchers state
  const [topUpAmount, setTopUpAmount] = useState('50');
  const [topUpSubmitting, setTopUpSubmitting] = useState(false);
  const [topUpBanner, setTopUpBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [claimCodeInput, setClaimCodeInput] = useState('');
  const [sendGiftAmount, setSendGiftAmount] = useState('10');
  const [sendGiftRecipient, setSendGiftRecipient] = useState('');
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherNotice, setVoucherNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [mintedGiftCode, setMintedGiftCode] = useState<string | null>(null);

  // Orders & support modal
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const loadStorefront = useCallback(async () => {
    setStoreLoading(true);
    setStoreError(null);
    try {
      const res = await fetch(`/api/agent-sites/public/${encodeURIComponent(slug)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.agent) {
        setStoreError(data.error || 'Storefront could not be found.');
        setAgent(null);
        return;
      }
      setAgent(data.agent);
      setProducts(Array.isArray(data.products) ? data.products : []);
      if (data.networks) setNetworks(data.networks);
      setMaintenanceMode(Boolean(data.maintenanceMode));
      setMaintenanceMessage(String(data.maintenanceMessage || ''));
      if (typeof data.topUpFeeRate === 'number') setTopUpFeeRate(data.topUpFeeRate);
      document.title = data.agent.storeName;
    } catch {
      setStoreError('Could not connect to store server. Please refresh.');
    } finally {
      setStoreLoading(false);
    }
  }, [slug]);

  const loadCustomerStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch(`/api/agent-sites/public/${encodeURIComponent(slug)}/customer-status`, {
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsRegistered(Boolean(data.registered));
        if (data.customer) {
          setRegName((prev) => prev || data.customer.displayName || '');
          setRegPhone((prev) => prev || data.customer.phone || '');
        }
      }
    } catch {
      setIsRegistered(false);
    } finally {
      setStatusLoading(false);
    }
  }, [slug]);

  const loadOrders = useCallback(async () => {
    if (!isAuthenticated || !isRegistered) return;
    setOrdersLoading(true);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch(`/api/agent-sites/public/${encodeURIComponent(slug)}/orders`, {
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.orders)) {
        setOrders(data.orders);
      }
    } catch {
      // ignore
    } finally {
      setOrdersLoading(false);
    }
  }, [slug, isAuthenticated, isRegistered]);

  useEffect(() => {
    document.title = 'Loading Storefront...';
    loadStorefront();
    return () => {
      document.title = 'Mobile Data Storefront';
    };
  }, [loadStorefront]);

  useEffect(() => {
    if (!authLoading) {
      loadCustomerStatus();
    }
  }, [authLoading, isAuthenticated, user?.uid, loadCustomerStatus]);

  useEffect(() => {
    if (isAuthenticated && isRegistered) {
      loadOrders();
      refreshWallet();
    }
  }, [isAuthenticated, isRegistered, loadOrders, refreshWallet]);

  useEffect(() => {
    if (!isAuthenticated || !isRegistered || activeTab !== 'orders') return;
    const hasActive = orders.some(
      (o) =>
        o.paymentStatus === 'verified' &&
        o.fulfillmentStatus !== 'delivered' &&
        !['completed', 'refunded', 'failed'].includes(o.lifecycleStatus)
    );
    if (!hasActive) return;

    const id = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      loadOrders();
    }, 20_000);
    return () => window.clearInterval(id);
  }, [isAuthenticated, isRegistered, activeTab, orders, loadOrders]);

  // Verify Paystack redirect return on this agent URL (?paystack_ref=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('paystack_ref') || params.get('trxref') || params.get('reference');
    if (!ref) return;

    const verifyReturn = async () => {
      try {
        const isTopupRef = ref.startsWith('BB_TOPUP_') || ref.startsWith('TOPUP_');
        const endpoint = isTopupRef
          ? `/api/wallet/topup/verify/${encodeURIComponent(ref)}`
          : `/api/paystack/verify/${encodeURIComponent(ref)}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.verified) {
          if (data.isWalletTopUp || isTopupRef) {
            await refreshWallet();
            setActiveTab('wallet');
            setTopUpBanner({
              type: 'success',
              text: `Wallet topped up! Updated balance: GH₵ ${Number(data.walletBalanceGhs || 0).toFixed(2)}.`
            });
          } else {
            await loadOrders();
            setActiveTab('orders');
            setCheckoutBanner({
              type: 'success',
              text: `Payment confirmed for order ${data.order?.id || ref}.`
            });
          }
        }
      } catch {
        // ignore
      } finally {
        const cleanParams = new URLSearchParams(window.location.search);
        cleanParams.delete('paystack_ref');
        cleanParams.delete('trxref');
        cleanParams.delete('reference');
        const qs = cleanParams.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
      }
    };

    verifyReturn();
  }, [loadOrders, refreshWallet]);

  // Immediate MoMo name lookup as soon as 10 Ghana digits are entered
  useEffect(() => {
    const clean = recipientPhone.replace(/[\s\-()]/g, '');
    if (clean.length < 10) {
      setMomoLookup({ loading: false });
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setMomoLookup({ loading: true });
      try {
        const res = await fetch('/api/lookup-momo-name', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: clean,
            network: selectedBundle?.network
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          setMomoLookup({
            loading: false,
            status: data.status,
            registeredName: data.registeredName,
            message: data.message
          });
        }
      } catch {
        if (!cancelled) setMomoLookup({ loading: false });
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [recipientPhone, selectedBundle?.network]);

  const registerUnderAgent = async (nameValue: string, phoneValue: string) => {
    const headers = await getCustomerAuthHeaders();
    const res = await fetch(`/api/agent-sites/public/${encodeURIComponent(slug)}/register-customer`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        displayName: nameValue.trim(),
        phone: phoneValue.trim()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not complete store registration.');
    }
    setIsRegistered(true);
    await refreshWallet();
    await loadOrders();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      if (authMode === 'login') {
        const res = await login(authEmail.trim(), authPassword);
        if (!res.success) {
          setAuthError(res.error || 'Sign in failed.');
          return;
        }
        await loadCustomerStatus();
      } else {
        if (authName.trim().length < 2) {
          setAuthError('Enter your full name.');
          return;
        }
        if (authPhone.replace(/[\s\-()]/g, '').length < 10) {
          setAuthError('Enter a valid 10-digit Ghana phone number.');
          return;
        }
        const res = await register(authName.trim(), authEmail.trim(), authPhone.trim(), authPassword);
        if (!res.success) {
          setAuthError(res.error || 'Account creation failed.');
          return;
        }
        await registerUnderAgent(authName.trim(), authPhone.trim());
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication error.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await signInWithGoogle();
      if (!res.success) {
        setAuthError(res.error || 'Google sign-in failed.');
        return;
      }
      await loadCustomerStatus();
    } catch (err: any) {
      setAuthError(err?.message || 'Google sign-in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAgentRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegSubmitting(true);
    try {
      await registerUnderAgent(regName, regPhone);
    } catch (err: any) {
      setRegError(err?.message || 'Registration failed.');
    } finally {
      setRegSubmitting(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBundle) return;
    setCheckoutBanner(null);
    setCheckoutSubmitting(true);

    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/orders/create', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bundleId: selectedBundle.id,
          recipientPhone: recipientPhone.trim(),
          userEmail: user?.email,
          userId: user?.uid,
          promoCode: promoCode.trim() || undefined,
          paymentMethod,
          agentSlug: slug
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not create order.');
      }

      if (data.paidWithWallet) {
        await refreshWallet();
        await loadOrders();
        setCheckoutBanner({
          type: 'success',
          text: `Order ${data.order.id} (${selectedBundle.name}) placed from wallet balance and dispatched.`
        });
        setSelectedBundle(null);
        setRecipientPhone('');
        setPromoCode('');
        setActiveTab('orders');
        return;
      }

      const authUrl: string | undefined = data.paystackConfig?.authorizationUrl;
      const paystackKey: string = data.paystackConfig?.key || '';
      const isRealPaystackKey = Boolean(paystackKey.startsWith('pk_'));
      const hasPaystackPop = typeof window !== 'undefined' && (window as any).PaystackPop;

      const verifyOrderPayment = async (ref: string) => {
        const vRes = await fetch(`/api/paystack/verify/${encodeURIComponent(ref)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const vData = await vRes.json().catch(() => ({}));
        if (!vRes.ok || !vData.verified) {
          throw new Error(vData.error || 'Payment verification failed.');
        }
        await loadOrders();
        setCheckoutBanner({
          type: 'success',
          text: `Payment verified! Order ${vData.order?.id || ref} is now queued for delivery.`
        });
        setSelectedBundle(null);
        setRecipientPhone('');
        setPromoCode('');
        setActiveTab('orders');
      };

      if (hasPaystackPop && isRealPaystackKey) {
        const handler = (window as any).PaystackPop.setup({
          key: paystackKey,
          email: user?.email || 'customer@store.gh',
          amount: data.paystackConfig.amountInPesewas,
          currency: 'GHS',
          ref: data.order.paymentReference,
          onClose: () => {
            setCheckoutSubmitting(false);
          },
          callback: (response: any) => {
            verifyOrderPayment(response?.reference || data.order.paymentReference)
              .catch((err: any) => setCheckoutBanner({ type: 'error', text: err.message }))
              .finally(() => setCheckoutSubmitting(false));
          }
        });
        handler.openIframe();
        return;
      } else if (isRealPaystackKey && authUrl) {
        window.location.href = authUrl;
        return;
      } else {
        await verifyOrderPayment(data.order.paymentReference);
      }
    } catch (err: any) {
      setCheckoutBanner({ type: 'error', text: err?.message || 'Checkout failed.' });
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const handleWalletTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTopUpBanner(null);
    const amountNum = Number(topUpAmount);
    if (!Number.isFinite(amountNum) || amountNum < 5) {
      setTopUpBanner({ type: 'error', text: 'Enter at least GH₵ 5.00 to top up.' });
      return;
    }

    setTopUpSubmitting(true);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/wallet/topup/create', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amountGhs: amountNum,
          agentSlug: slug
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not initiate wallet top-up.');
      }

      const authUrl: string | undefined = data.paystackConfig?.authorizationUrl;
      const paystackKey: string = data.paystackConfig?.key || '';
      const isRealPaystackKey = Boolean(paystackKey.startsWith('pk_'));
      const hasPaystackPop = typeof window !== 'undefined' && (window as any).PaystackPop;

      const verifyTopUp = async (ref: string) => {
        const vRes = await fetch(`/api/wallet/topup/verify/${encodeURIComponent(ref)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const vData = await vRes.json().catch(() => ({}));
        if (!vRes.ok || !vData.verified) {
          throw new Error(vData.error || 'Top-up verification failed.');
        }
        await refreshWallet();
        setTopUpBanner({
          type: 'success',
          text: `Credited GH₵ ${amountNum.toFixed(2)}. New balance: GH₵ ${Number(vData.walletBalanceGhs || 0).toFixed(2)}.`
        });
      };

      if (hasPaystackPop && isRealPaystackKey) {
        const handler = (window as any).PaystackPop.setup({
          key: paystackKey,
          email: user?.email || 'customer@store.gh',
          amount: data.paystackConfig.amountInPesewas,
          currency: 'GHS',
          ref: data.topup.reference,
          onClose: () => {
            setTopUpSubmitting(false);
          },
          callback: (response: any) => {
            verifyTopUp(response?.reference || data.topup.reference)
              .catch((err: any) => setTopUpBanner({ type: 'error', text: err.message }))
              .finally(() => setTopUpSubmitting(false));
          }
        });
        handler.openIframe();
        return;
      } else if (isRealPaystackKey && authUrl) {
        window.location.href = authUrl;
        return;
      } else {
        await verifyTopUp(data.topup.reference);
      }
    } catch (err: any) {
      setTopUpBanner({ type: 'error', text: err?.message || 'Wallet top-up failed.' });
    } finally {
      setTopUpSubmitting(false);
    }
  };

  const handleCheckDeliveryStatus = async (orderId: string) => {
    setConfirmingOrderId(orderId);
    try {
      await fetch(`/api/orders/${encodeURIComponent(orderId)}/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      await loadOrders();
    } catch {
      // ignore
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const handleClaimStoreVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherNotice(null);
    if (!claimCodeInput.trim()) return;
    setVoucherBusy(true);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/vouchers/redeem', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          code: claimCodeInput.trim().toUpperCase(),
          agentSlug: slug
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not redeem voucher.');
      setClaimCodeInput('');
      await refreshWallet();
      setVoucherNotice({
        type: 'success',
        text: `Added GH₵ ${Number(data.creditedGhs || 0).toFixed(2)} to your ${agent?.storeName || 'store'} wallet!`
      });
    } catch (err: any) {
      setVoucherNotice({ type: 'error', text: err?.message || 'Could not claim gift code.' });
    } finally {
      setVoucherBusy(false);
    }
  };

  const handleMintStoreGiftVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherNotice(null);
    setMintedGiftCode(null);
    const amt = Number(sendGiftAmount);
    if (!Number.isFinite(amt) || amt < 5) {
      setVoucherNotice({ type: 'error', text: 'Minimum voucher value is GH₵ 5.00.' });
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
          recipientHint: sendGiftRecipient.trim() || undefined,
          agentSlug: slug
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not generate gift code.');
      setSendGiftRecipient('');
      setMintedGiftCode(data.voucher.code);
      await refreshWallet();
      setVoucherNotice({
        type: 'success',
        text: `Gift Code ${data.voucher.code} (GH₵ ${data.voucher.amountGhs.toFixed(2)}) created! Share it with anyone shopping on ${agent?.storeName || 'this store'}.`
      });
    } catch (err: any) {
      setVoucherNotice({ type: 'error', text: err?.message || 'Failed to generate gift code.' });
    } finally {
      setVoucherBusy(false);
    }
  };

  if (storeLoading) {
    return (
      <div className="min-h-screen bb-page-canvas bb-theme-canvas text-slate-900 dark:text-slate-100 flex items-center justify-center p-6 font-sans">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin bb-theme-text" />
          <span>Loading storefront...</span>
        </div>
      </div>
    );
  }

  if (storeError || !agent) {
    return (
      <div className="min-h-screen bb-page-canvas bb-theme-canvas text-slate-900 dark:text-slate-100 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bb-surface-card border bb-card-border rounded-2xl p-6 text-center space-y-3 shadow-xs">
          <AlertCircle className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Storefront Unavailable</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{storeError || 'This store link is invalid or inactive.'}</p>
        </div>
      </div>
    );
  }

  const mtnStandardCount = products.filter((p) => p.network === 'MTN').length;
  const telecelCount = products.filter((p) => p.network === 'Telecel').length;
  const atCount = products.filter((p) => p.network === 'AT').length;

  const filteredProducts = products.filter((p) => {
    if (networkFilter !== 'ALL' && p.network !== networkFilter) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.network.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        String(p.volumeGb).includes(q)
      );
    }
    return true;
  });

  const networkHeading =
    networkFilter === 'ALL'
      ? 'All data bundles'
      : networkFilter === 'AT'
      ? 'AirtelTigo bundles'
      : `${networkFilter} bundles`;

  const parsedTopUp = Math.max(0, Number(topUpAmount) || 0);
  const topUpFee = Number((parsedTopUp * topUpFeeRate).toFixed(2));
  const topUpTotal = Number((parsedTopUp + topUpFee).toFixed(2));
  const whatsappUrl = buildWhatsappUrl(agent.supportPhone);
  const latestOrder = orders[0];

  const networkChoices: Array<{
    id: NetworkTab;
    label: string;
    count: number;
    emblemNet: MobileNetwork;
    enabled: boolean;
  }> = [
    { id: 'MTN', label: 'MTN', count: mtnStandardCount, emblemNet: 'MTN', enabled: networks.mtnEnabled },
    { id: 'Telecel', label: 'Telecel', count: telecelCount, emblemNet: 'Telecel', enabled: networks.telecelEnabled },
    { id: 'AT', label: 'AirtelTigo', count: atCount, emblemNet: 'AT', enabled: networks.atEnabled }
  ];

  return (
    <div className="min-h-screen bb-page-canvas bb-theme-canvas text-slate-900 dark:text-slate-100 font-sans flex flex-col">
      {/* Clean Top Store Bar */}
      <div className="max-w-5xl w-full mx-auto px-4 pt-4">
        <header className="bb-surface-card border bb-card-border rounded-2xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bb-btn-cta flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">{agent.storeName}</h1>
              {agent.tagline && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{agent.tagline}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {isAuthenticated && isRegistered && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('wallet')}
                  className="px-3 py-1.5 rounded-xl bb-nav-active border font-mono font-bold cursor-pointer transition-opacity hover:opacity-90"
                >
                  GH₵ {walletBalanceGhs.toFixed(2)}
                </button>
                <button
                  type="button"
                  onClick={() => setIsSupportOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bb-surface-tint border bb-card-border bb-card-border-hover text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 bb-theme-text" />
                  <span>Help</span>
                </button>
              </>
            )}

            <WhatsAppRolloutLauncher
              variant="inline"
              label="WhatsApp"
              supportUrl={whatsappUrl}
              groupUrl={WHATSAPP_GROUP_URL}
            />

            {isAuthenticated && (
              <button
                type="button"
                onClick={() => logout()}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border bb-card-border bb-surface-card bb-card-border-hover text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
          </div>
        </header>
      </div>

      {maintenanceMode && (
        <div className="max-w-5xl w-full mx-auto px-4 pt-3">
          <div className="bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 rounded-xl text-xs px-4 py-2.5 text-center font-medium">
            {maintenanceMessage || 'Storefront checkout is temporarily paused for maintenance. Existing orders continue normally.'}
          </div>
        </div>
      )}

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-4 space-y-4">
        {/* Theme-Adaptive Store Hero Card */}
        <section className="relative overflow-hidden rounded-2xl bb-hero-card p-6 sm:p-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-white/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-4 right-10 w-20 h-20 rounded-full bg-white/10"
          />

          <div className="relative z-10 space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider bb-hero-subtext">
              <Store className="w-3.5 h-3.5" />
              <span>Verified Agent Store</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              {agent.storeName}
            </h2>

            <p className="text-xs sm:text-sm bb-hero-subtext leading-relaxed">
              {agent.tagline || 'Buy MTN, Telecel, and AirtelTigo data bundles — instant delivery and secure payment.'}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs font-medium bb-hero-subtext">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border bb-hero-chip">
                <Zap className="w-3.5 h-3.5" />
                <span>Instant delivery</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border bb-hero-chip">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Secure payment</span>
              </span>
              <span>Support: {agent.supportPhone}</span>
            </div>
          </div>
        </section>

        {/* MANDATORY CUSTOMER REGISTRATION GATE */}
        {authLoading || statusLoading ? (
          <div className="bb-surface-card border bb-card-border rounded-2xl p-8 text-center text-sm text-slate-600 dark:text-slate-300 shadow-xs">
            Checking customer registration status...
          </div>
        ) : !isAuthenticated ? (
          <div className="max-w-md mx-auto bb-surface-card border bb-card-border rounded-2xl p-6 space-y-5 shadow-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-base">
                <Lock className="w-4 h-4 bb-theme-text" />
                <span>Customer Registration Required</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Sign in or create an account to register with <strong>{agent.storeName}</strong> and buy data packages.
              </p>
            </div>

            <div className="grid grid-cols-2 p-1 bb-surface-tint border bb-card-border rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg cursor-pointer transition-colors ${
                  authMode === 'login' ? 'bb-btn-cta' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg cursor-pointer transition-colors ${
                  authMode === 'signup' ? 'bb-btn-cta' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3 text-xs">
              {authMode === 'signup' && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="e.g. Kwame Boateng"
                      className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Ghana Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      placeholder="024XXXXXXX"
                      className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              {authError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 bb-btn-cta disabled:opacity-50 font-semibold rounded-xl cursor-pointer transition-opacity"
              >
                {authSubmitting
                  ? 'Please wait...'
                  : authMode === 'login'
                  ? `Sign In to ${agent.storeName}`
                  : `Register under ${agent.storeName}`}
              </button>
            </form>

            <div className="pt-2 border-t bb-card-border">
              <button
                type="button"
                disabled={authSubmitting}
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 border bb-card-border bb-surface-tint bb-card-border-hover text-slate-800 dark:text-slate-100 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Continue with Google
              </button>
            </div>
          </div>
        ) : !isRegistered ? (
          <div className="max-w-md mx-auto bb-surface-card border bb-card-border rounded-2xl p-6 space-y-4 shadow-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-bold text-base text-slate-900 dark:text-white">
                <UserPlus className="w-4 h-4 bb-theme-text" />
                <span>Complete Customer Registration</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Before viewing packages or ordering on <strong>{agent.storeName}</strong>, confirm your name and phone number under this store.
              </p>
            </div>

            <form onSubmit={handleAgentRegistrationSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">10-Digit Ghana Phone Number</label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="024XXXXXXX"
                  className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              {regError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs">
                  {regError}
                </div>
              )}

              <button
                type="submit"
                disabled={regSubmitting}
                className="w-full py-2.5 bb-btn-cta disabled:opacity-50 font-semibold rounded-xl cursor-pointer"
              >
                {regSubmitting ? 'Registering...' : `Complete Registration with ${agent.storeName}`}
              </button>
            </form>
          </div>
        ) : (
          /* UNLOCKED SIMPLE WHITE-LABEL STOREFRONT */
          <>
            {/* Quick Primary Actions: Chat on WhatsApp + Track Order */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="w-full min-h-[46px] px-4 py-2 rounded-xl border bb-card-border bb-surface-card flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Need Support?</span>
                <WhatsAppRolloutLauncher
                  variant="inline"
                  label="WhatsApp"
                  supportUrl={whatsappUrl}
                  groupUrl={WHATSAPP_GROUP_URL}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('orders');
                  loadOrders();
                }}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bb-surface-card bb-card-border-hover border bb-card-border bb-theme-text text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>Track order ({orders.length})</span>
              </button>
            </div>

            {/* Clean Store Section Tabs (Only Real Supported Features) */}
            <div className="bb-surface-card border bb-card-border rounded-2xl p-1.5 grid grid-cols-3 gap-1.5 shadow-xs text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('bundles')}
                className={`min-h-[44px] py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'bundles'
                    ? 'bb-btn-cta'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Wifi className="w-3.5 h-3.5 shrink-0" />
                <span>Buy Data</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('wallet')}
                className={`min-h-[44px] py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'wallet'
                    ? 'bb-btn-cta'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>Wallet &amp; Vouchers</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('orders');
                  loadOrders();
                }}
                className={`min-h-[44px] py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'orders'
                    ? 'bb-btn-cta'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Package className="w-3.5 h-3.5 shrink-0" />
                <span>My Orders</span>
              </button>
            </div>

            {checkoutBanner && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
                  checkoutBanner.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                }`}
              >
                <span>{checkoutBanner.text}</span>
                <button
                  type="button"
                  onClick={() => setCheckoutBanner(null)}
                  className="underline ml-4 cursor-pointer font-semibold"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* TAB 1: CLEAN GRID CATALOGUE */}
            {activeTab === 'bundles' && (
              <div className="space-y-5">
                {/* Select Network Bar */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Select network</h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Agent prices · {user?.displayName || user?.email}</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {networkChoices.map((net) => {
                      const active = networkFilter === net.id;
                      return (
                        <button
                          key={net.id}
                          type="button"
                          onClick={() => setNetworkFilter(net.id)}
                          className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                            active
                              ? 'bb-btn-cta border-transparent'
                              : 'bb-surface-card bb-card-border bb-card-border-hover text-slate-900 dark:text-slate-100 shadow-xs'
                          }`}
                        >
                          <CarrierEmblem network={net.emblemNet} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate">
                              {net.label}
                            </p>
                            <p className={`text-[11px] truncate ${active ? 'opacity-85' : 'text-slate-500 dark:text-slate-400'}`}>
                              {net.enabled ? `${net.count} bundles` : 'Paused'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Latest Order Status Banner (only if customer has placed an order here) */}
                {latestOrder && (
                  <section className="rounded-2xl bb-hero-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold uppercase tracking-wider bb-hero-subtext">
                        Latest {latestOrder.network} Order Status
                      </span>
                      <span className="font-mono font-bold px-2 py-0.5 rounded-md border bb-hero-chip">
                        {latestOrder.lifecycleStatus === 'completed'
                          ? 'Delivered'
                          : latestOrder.lifecycleStatus.replace('_', ' ')}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-lg sm:text-xl font-extrabold tracking-tight">
                        {latestOrder.network} {latestOrder.bundleName}
                      </h4>
                      <p className="text-xs bb-hero-subtext">
                        Recipient: <span className="font-mono">{latestOrder.recipientPhone}</span> · Order {latestOrder.id}
                      </p>
                    </div>

                    <div className="px-3.5 py-2 rounded-xl border bb-hero-chip text-[11px] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Placed {new Date(latestOrder.createdAt).toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('orders')}
                        className="font-semibold underline cursor-pointer"
                      >
                        View all orders
                      </button>
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <Package className="w-4 h-4 bb-hero-subtext shrink-0" />
                      <div className="flex-1 h-1.5 rounded-full bg-black/15 dark:bg-white/20 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            latestOrder.lifecycleStatus === 'completed'
                              ? 'w-full bg-emerald-500'
                              : latestOrder.paymentStatus === 'verified'
                              ? 'w-2/3 bg-amber-400'
                              : 'w-1/3 bg-current opacity-60'
                          }`}
                        />
                      </div>
                      <Truck className="w-4 h-4 bb-hero-subtext shrink-0" />
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          latestOrder.lifecycleStatus === 'completed' ? 'opacity-100' : 'opacity-45'
                        }`}
                      />
                    </div>
                  </section>
                )}

                {/* Catalogue Section Header + Quick Search */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{networkHeading}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {filteredProducts.length} bundles available on {agent.storeName}
                    </p>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter size or price..."
                      className="w-full pl-9 pr-3 py-2 text-xs border bb-card-border rounded-xl bb-surface-card text-slate-900 dark:text-white shadow-xs focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                  </div>
                </div>

                {/* Crisp Adaptive Card Grid */}
                {filteredProducts.length === 0 ? (
                  <div className="bb-surface-card border bb-card-border rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No bundles match this network or filter.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {filteredProducts.map((item) => {
                      const headline = `${item.volumeGb}GB`;
                      const netDisabled =
                        (item.network === 'MTN' && !networks.mtnEnabled) ||
                        (item.network === 'Telecel' && !networks.telecelEnabled) ||
                        (item.network === 'AT' && !networks.atEnabled);
                      const disabledBuy = !item.inStock || netDisabled || maintenanceMode;

                      return (
                        <div
                          key={item.id}
                          className="bb-surface-card border bb-card-border bb-card-border-hover rounded-2xl p-4 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <CarrierEmblem network={item.network} size="sm" />
                            <span className="text-[10px] font-semibold uppercase tracking-wide bb-theme-text truncate">
                              {item.validity}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <h4 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tracking-tight truncate">
                              {headline}
                            </h4>
                            <p className="text-sm font-bold font-mono tabular-nums bb-theme-text">
                              GH₵ {item.priceGhs.toFixed(2)}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={disabledBuy}
                            onClick={() => {
                              setSelectedBundle(item);
                              setCheckoutBanner(null);
                            }}
                            className="w-full py-2.5 px-3 rounded-xl bb-btn-cta disabled:opacity-45 text-xs font-semibold transition-opacity cursor-pointer disabled:cursor-not-allowed"
                          >
                            {!item.inStock || netDisabled ? 'Unavailable' : 'Buy now'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: WALLET TOP UP & GIFT VOUCHERS */}
            {activeTab === 'wallet' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                <div className="bb-surface-card border bb-card-border rounded-2xl p-6 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between border-b bb-card-border pb-3">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                      <Wallet className="w-4 h-4 bb-theme-text" />
                      <span>Wallet Top-Up</span>
                    </div>
                    <span className="font-mono text-sm font-bold bb-theme-text">
                      GH₵ {walletBalanceGhs.toFixed(2)}
                    </span>
                  </div>

                  {topUpBanner && (
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        topUpBanner.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {topUpBanner.text}
                    </div>
                  )}

                  <form onSubmit={handleWalletTopUp} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Amount to Credit to Wallet (GH₵)
                      </label>
                      <input
                        type="number"
                        min="5"
                        step="1"
                        required
                        value={topUpAmount}
                        onChange={(e) => setTopUpAmount(e.target.value)}
                        className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>

                    <div className="p-3 bb-surface-tint border bb-card-border rounded-xl space-y-1 font-mono text-[11px]">
                      <div className="flex justify-between">
                        <span>Wallet Credit:</span>
                        <span>GH₵ {parsedTopUp.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Paystack Fee ({Math.round(topUpFeeRate * 100)}%):</span>
                        <span>GH₵ {topUpFee.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between font-bold border-t bb-card-border pt-1 text-slate-900 dark:text-white">
                        <span>Total Payable:</span>
                        <span>GH₵ {topUpTotal.toFixed(2)}</span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={topUpSubmitting || maintenanceMode}
                      className="w-full py-2.5 bb-btn-cta disabled:opacity-50 font-semibold rounded-xl cursor-pointer transition-opacity"
                    >
                      {topUpSubmitting ? 'Initializing Paystack...' : `Proceed to Pay GH₵ ${topUpTotal.toFixed(2)}`}
                    </button>
                  </form>
                </div>

                {/* White-Label Gift Vouchers */}
                <div className="bb-surface-card border bb-card-border rounded-2xl p-6 space-y-4 shadow-xs">
                  <div className="flex items-center gap-2 font-bold text-sm border-b bb-card-border pb-3 text-slate-900 dark:text-white">
                    <Gift className="w-4 h-4 bb-theme-text" />
                    <span>{agent.storeName} Gift Vouchers</span>
                  </div>

                  {voucherNotice && (
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        voucherNotice.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      <div>{voucherNotice.text}</div>
                      {mintedGiftCode && (
                        <div className="mt-2 flex items-center gap-2">
                          <span className="font-mono font-bold px-2 py-0.5 bb-surface-card border border-emerald-300 dark:border-emerald-700 rounded">
                            {mintedGiftCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => navigator.clipboard?.writeText(mintedGiftCode)}
                            className="underline font-semibold cursor-pointer"
                          >
                            Copy Code
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleClaimStoreVoucher} className="space-y-2.5 text-xs">
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">Claim a Gift Voucher Code</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={claimCodeInput}
                        onChange={(e) => setClaimCodeInput(e.target.value.toUpperCase())}
                        placeholder="GIFT-XXXXXXXX"
                        className="flex-1 px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                      <button
                        type="submit"
                        disabled={voucherBusy || !claimCodeInput.trim()}
                        className="px-4 py-2 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-white font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        Redeem
                      </button>
                    </div>
                  </form>

                  <form onSubmit={handleMintStoreGiftVoucher} className="space-y-2.5 text-xs pt-3 border-t bb-card-border">
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Send a {agent.storeName} Gift Voucher (from Wallet)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="5"
                        step="1"
                        required
                        value={sendGiftAmount}
                        onChange={(e) => setSendGiftAmount(e.target.value)}
                        placeholder="Amount GH₵"
                        className="px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                      <input
                        type="text"
                        value={sendGiftRecipient}
                        onChange={(e) => setSendGiftRecipient(e.target.value)}
                        placeholder="Recipient name (opt)"
                        className="px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={voucherBusy || walletBalanceGhs < Number(sendGiftAmount || 0)}
                      className="w-full py-2.5 border bb-card-border bb-surface-tint bb-card-border-hover disabled:opacity-50 text-slate-900 dark:text-white font-semibold rounded-xl cursor-pointer"
                    >
                      Generate Gift Voucher (GH₵ {Number(sendGiftAmount || 0).toFixed(2)})
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* TAB 3: MY ORDERS */}
            {activeTab === 'orders' && (
              <div className="bb-surface-card border bb-card-border rounded-2xl overflow-hidden shadow-xs">
                <div className="px-4 py-3.5 border-b bb-card-border bb-drawer-head flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                    <Package className="w-4 h-4 bb-theme-text" />
                    <span>Your Orders on {agent.storeName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadOrders()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border bb-card-border bb-surface-card bb-card-border-hover rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 bb-theme-text ${ordersLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bb-surface-tint border-b bb-card-border text-slate-500 dark:text-slate-400 uppercase text-[10px]">
                        <th className="py-2.5 px-3">Order ID</th>
                        <th className="py-2.5 px-3">Bundle</th>
                        <th className="py-2.5 px-3">Phone</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {orders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                          <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white">{ord.id}</td>
                          <td className="py-3 px-3">
                            {ord.bundleName} ({ord.network})
                          </td>
                          <td className="py-3 px-3 font-mono">{ord.recipientPhone}</td>
                          <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                            GH₵ {ord.priceGhs.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 capitalize">
                            {ord.lifecycleStatus.replace('_', ' ')}
                          </td>
                          <td className="py-3 px-3 text-right">
                            {ord.lifecycleStatus !== 'completed' &&
                            ord.lifecycleStatus !== 'refunded' &&
                            ord.lifecycleStatus !== 'failed' &&
                            ord.paymentStatus === 'verified' ? (
                              <button
                                type="button"
                                disabled={confirmingOrderId === ord.id}
                                onClick={() => handleCheckDeliveryStatus(ord.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{confirmingOrderId === ord.id ? 'Checking...' : 'Check Status'}</span>
                              </button>
                            ) : ord.lifecycleStatus === 'completed' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Delivered</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {orders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                            No orders placed on this store yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Clean White-Label Security Footer Card */}
      <footer className="max-w-5xl w-full mx-auto px-4 pb-6 pt-2">
        <div className="bb-surface-card border bb-card-border rounded-2xl p-4 shadow-xs flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bb-btn-cta flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              Secured by {agent.storeName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Instant delivery after payment · Customer Support: {agent.supportPhone}
            </p>
          </div>
        </div>
      </footer>

      {/* Checkout Modal When User Clicks "Buy now" on Any Card */}
      {selectedBundle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bb-surface-card border bb-card-border rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b bb-card-border pb-3">
              <div className="flex items-center gap-2.5">
                <CarrierEmblem
                  network={selectedBundle.network}
                  size="sm"
                />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Complete Order</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{agent.storeName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBundle(null)}
                aria-label="Close checkout"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-3.5 text-xs">
              <div className="p-3.5 bb-surface-tint border bb-card-border rounded-xl flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{selectedBundle.name}</div>
                  <div className="text-slate-600 dark:text-slate-400">
                    {selectedBundle.network} · {selectedBundle.validity}
                  </div>
                </div>
                <div className="font-mono text-base font-extrabold bb-theme-text shrink-0">
                  GH₵ {selectedBundle.priceGhs.toFixed(2)}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Recipient Phone Number</label>
                <input
                  type="tel"
                  required
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="024XXXXXXX"
                  className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
                {momoLookup.loading && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Checking registered MoMo name...</p>
                )}
                {!momoLookup.loading && momoLookup.registeredName && (
                  <div className="mt-1.5 p-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Registered Name: <strong>{momoLookup.registeredName}</strong>
                    </span>
                  </div>
                )}
                {!momoLookup.loading && !momoLookup.registeredName && momoLookup.message && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{momoLookup.message}</p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Promo Code (Optional)</label>
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="Enter promo code"
                  className="w-full px-3 py-2.5 border bb-card-border rounded-xl bb-surface-tint text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Payment Method</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paystack')}
                    className={`py-2.5 px-2.5 border rounded-xl font-semibold cursor-pointer transition-colors ${
                      paymentMethod === 'paystack'
                        ? 'bb-btn-cta border-transparent'
                        : 'bb-surface-tint text-slate-700 dark:text-slate-200 bb-card-border bb-card-border-hover'
                    }`}
                  >
                    Mobile Money / Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('wallet')}
                    className={`py-2.5 px-2.5 border rounded-xl font-semibold cursor-pointer transition-colors ${
                      paymentMethod === 'wallet'
                        ? 'bb-btn-cta border-transparent'
                        : 'bb-surface-tint text-slate-700 dark:text-slate-200 bb-card-border bb-card-border-hover'
                    }`}
                  >
                    Wallet (GH₵ {walletBalanceGhs.toFixed(2)})
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={checkoutSubmitting || maintenanceMode}
                className="w-full py-3 bb-btn-cta disabled:opacity-50 font-semibold rounded-xl cursor-pointer transition-opacity"
              >
                {checkoutSubmitting
                  ? 'Processing Order...'
                  : paymentMethod === 'wallet'
                  ? `Pay GH₵ ${selectedBundle.priceGhs.toFixed(2)} from Wallet`
                  : `Pay GH₵ ${selectedBundle.priceGhs.toFixed(2)} with Paystack`}
              </button>
            </form>
          </div>
        </div>
      )}

      <AIAssistantModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        userOrders={orders}
        onTrackOrder={() => {
          setActiveTab('orders');
          loadOrders();
        }}
        onExecuteAction={async (action) => {
          if (action.type === 'clear_failed_orders') {
            const candidateIds = (
              action.clearedIds && action.clearedIds.length > 0
                ? action.clearedIds
                : orders
                    .filter((o) => o.lifecycleStatus === 'failed' && o.paymentStatus !== 'verified')
                    .map((o) => o.id)
            )
              .map((id) => String(id || '').trim().toUpperCase())
              .filter(Boolean);

            try {
              const headers = await getCustomerAuthHeaders();
              await fetch('/api/customer/orders/clear-failed', {
                method: 'POST',
                headers,
                body: JSON.stringify({ orderIds: candidateIds })
              });
            } catch {
              // ignore non-blocking cleanup error
            }

            const clearedSet = new Set(candidateIds);
            setOrders((prev) => prev.filter((o) => !clearedSet.has(o.id.toUpperCase())));
            return clearedSet.size > 0
              ? `Cleared ${clearedSet.size} failed ${clearedSet.size === 1 ? 'order' : 'orders'}`
              : 'No failed orders to clear';
          }
          if (action.type === 'track_order') {
            setActiveTab('orders');
            loadOrders();
            setIsSupportOpen(false);
          }
        }}
        agentSlug={slug}
        brandName={agent.storeName}
        supportPhone={agent.supportPhone}
      />
    </div>
  );
};
