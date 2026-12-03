import React, { useState, useEffect, useMemo } from 'react';
import {
  User,
  Phone,
  Mail,
  Shield,
  Clock,
  Package,
  Receipt,
  Palette,
  Moon,
  Sun,
  Bell,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  LogOut,
  Save,
  RotateCcw,
  Wallet,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Copy,
  Check,
  LayoutGrid,
  CreditCard
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { auth } from '../lib/firebase';
import { useTheme, ColorTheme } from '../context/ThemeContext';
import { detectGhanaNetworkFast } from '../lib/momoLookup';
import { OrderRecord, TransactionRecord } from '../types';
import { BundleBayLogo } from './BundleBayLogo';

interface ProfileViewProps {
  onBackToStore: () => void;
  onNavigate: (view: 'marketplace' | 'tracking' | 'transactions') => void;
  orders: OrderRecord[];
  transactions: TransactionRecord[];
  onOpenAuth?: () => void;
  onOpenWallet?: () => void;
}

type ProfileTab = 'overview' | 'wallet' | 'orders' | 'appearance' | 'security';

interface ThemeOption {
  id: ColorTheme;
  label: string;
  subtitle: string;
  swatchClass: string;
  barClass: string;
  bgPreviewClass: string;
  accentHex: string;
}

const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ocean',
    label: 'Sea-Blue & Aqua',
    subtitle: 'Coastal default',
    swatchClass: 'bg-sky-600',
    barClass: 'from-[#062838] to-[#0284C7]',
    bgPreviewClass: 'bg-[#F4FAFC]',
    accentHex: '#0284c7'
  },
  {
    id: 'gold',
    label: 'Gold & White',
    subtitle: 'Warm prestige',
    swatchClass: 'bg-amber-500',
    barClass: 'from-amber-700 to-amber-500',
    bgPreviewClass: 'bg-[#FFFDF7]',
    accentHex: '#d97706'
  },
  {
    id: 'emerald',
    label: 'Midnight Emerald',
    subtitle: 'Crisp forest',
    swatchClass: 'bg-emerald-600',
    barClass: 'from-emerald-800 to-emerald-500',
    bgPreviewClass: 'bg-[#F4FBF8]',
    accentHex: '#059669'
  },
  {
    id: 'sapphire',
    label: 'Royal Sapphire',
    subtitle: 'Deep cobalt',
    swatchClass: 'bg-blue-600',
    barClass: 'from-blue-800 to-blue-500',
    bgPreviewClass: 'bg-[#F4F8FF]',
    accentHex: '#2563eb'
  },
  {
    id: 'amber',
    label: 'Sunset Amber',
    subtitle: 'Vibrant citrus',
    swatchClass: 'bg-orange-600',
    barClass: 'from-orange-700 to-orange-500',
    bgPreviewClass: 'bg-[#FFF8F4]',
    accentHex: '#ea580c'
  }
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  onBackToStore,
  onNavigate,
  orders,
  transactions,
  onOpenAuth,
  onOpenWallet
}) => {
  const {
    user,
    walletBalanceGhs,
    walletTransactions,
    walletLoading,
    updateProfile,
    resetPassword,
    logout,
    signInWithGoogle
  } = useAuth();
  const { theme, setTheme, isDark, toggleDark } = useTheme();

  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [name, setName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const [walletFilter, setWalletFilter] = useState<'all' | 'credits' | 'debits'>('all');
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [orderSearch, setOrderSearch] = useState('');

  const [showEntranceNotice, setShowEntranceNotice] = useState<boolean>(() => {
    return localStorage.getItem('bundlebay_dismissed_entrance_notice') !== 'true';
  });

  const [localOrders, setLocalOrders] = useState<OrderRecord[]>(orders || []);

  useEffect(() => {
    if (user) {
      setName(user.displayName || '');
      setPhone(user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    setLocalOrders(orders || []);
    if (!orders || orders.length === 0) {
      let queryStr = '';
      if (user?.email && auth.currentUser) {
        queryStr = `?email=${encodeURIComponent(user.email)}`;
      } else {
        try {
          const stored = localStorage.getItem('bundlebay_guest_orders');
          const parsed = stored ? JSON.parse(stored) : [];
          const ids = Array.isArray(parsed) ? parsed.map((p: any) => p.id).filter(Boolean).join(',') : '';
          if (ids) queryStr = `?orderIds=${encodeURIComponent(ids)}`;
        } catch {
          // Ignore
        }
      }

      if (queryStr) {
        getCustomerAuthHeaders()
          .then(headers => fetch(`/api/customer/orders${queryStr}`, { headers }))
          .then(r => (r.ok ? r.json() : []))
          .then(data => {
            if (Array.isArray(data)) {
              setLocalOrders(data);
            }
          })
          .catch(() => {});
      }
    }
  }, [orders, user?.email]);

  const displayOrders = localOrders;

  const detectedPhoneNetwork = useMemo(() => {
    const clean = (phone || user?.phone || '').replace(/\s+/g, '');
    if (clean.length < 4) return null;
    const net = detectGhanaNetworkFast(clean);
    return net === 'Unknown' ? null : net;
  }, [phone, user?.phone]);

  const totalSpent = useMemo(
    () =>
      transactions
        .filter(t => t.status === 'success' || t.verified)
        .reduce((acc, t) => acc + (t.amountGhs || 0), 0),
    [transactions]
  );

  const completedCount = useMemo(
    () => displayOrders.filter(o => o.lifecycleStatus === 'completed').length,
    [displayOrders]
  );

  const openCount = useMemo(
    () =>
      displayOrders.filter(
        o =>
          o.lifecycleStatus !== 'completed' &&
          o.lifecycleStatus !== 'refunded' &&
          o.lifecycleStatus !== 'failed'
      ).length,
    [displayOrders]
  );

  const carrierBreakdown = useMemo(() => {
    const counts = { MTN: 0, Telecel: 0, AT: 0 };
    for (const o of displayOrders) {
      if (o.network === 'MTN') counts.MTN++;
      else if (o.network === 'Telecel') counts.Telecel++;
      else if (o.network === 'AT') counts.AT++;
    }
    const total = counts.MTN + counts.Telecel + counts.AT;
    return {
      ...counts,
      total,
      mtnPct: total ? Math.round((counts.MTN / total) * 100) : 0,
      telPct: total ? Math.round((counts.Telecel / total) * 100) : 0,
      atPct: total ? Math.round((counts.AT / total) * 100) : 0
    };
  }, [displayOrders]);

  const filteredWalletTxns = useMemo(() => {
    return walletTransactions.filter(wt => {
      const isCredit =
        wt.type === 'topup' ||
        wt.type === 'refund' ||
        wt.type === 'voucher_claim' ||
        wt.type === 'admin_credit' ||
        (wt.type === 'admin_set' && wt.balanceAfterGhs >= wt.balanceBeforeGhs);
      if (walletFilter === 'credits') return isCredit;
      if (walletFilter === 'debits') return !isCredit;
      return true;
    });
  }, [walletTransactions, walletFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return displayOrders.filter(o => {
      if (orderFilter === 'completed' && o.lifecycleStatus !== 'completed') return false;
      if (
        orderFilter === 'active' &&
        (o.lifecycleStatus === 'completed' ||
          o.lifecycleStatus === 'refunded' ||
          o.lifecycleStatus === 'failed')
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.recipientPhone.toLowerCase().includes(q) ||
        o.bundleName.toLowerCase().includes(q) ||
        o.network.toLowerCase().includes(q)
      );
    });
  }, [displayOrders, orderFilter, orderSearch]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    setIsError(false);

    try {
      await updateProfile(name, phone);
      setIsError(false);
      setFeedback('Profile details updated successfully.');
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      setIsError(true);
      setFeedback(err.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!user?.email) return;
    try {
      const res = await resetPassword(user.email);
      if (res.success) {
        setIsError(false);
        setFeedback(`Password reset instructions sent to ${user.email}.`);
      } else {
        setIsError(true);
        setFeedback(res.error || 'Failed to send password reset email.');
      }
    } catch (err: any) {
      setIsError(true);
      setFeedback(err.message || 'Error triggering password reset.');
    }
  };

  const handleToggleEntranceNotice = (enable: boolean) => {
    setShowEntranceNotice(enable);
    if (enable) {
      localStorage.removeItem('bundlebay_dismissed_entrance_notice');
      setIsError(false);
      setFeedback('Entrance delivery notices re-enabled.');
    } else {
      localStorage.setItem('bundlebay_dismissed_entrance_notice', 'true');
      setIsError(false);
      setFeedback('Entrance delivery notices hidden.');
    }
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleCopyPhone = async () => {
    const val = (user?.phone || phone || '').trim();
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Ignore
    }
  };

  const tabs: Array<{ id: ProfileTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'wallet', label: 'Wallet', icon: <Wallet className="w-3.5 h-3.5" /> },
    { id: 'orders', label: 'Orders', icon: <Package className="w-3.5 h-3.5" />, badge: displayOrders.length },
    { id: 'appearance', label: 'Appearance', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'security', label: 'Account & Security', icon: <Shield className="w-3.5 h-3.5" /> }
  ];

  const renderOrderRow = (order: OrderRecord) => {
    const statusLabel =
      order.lifecycleStatus === 'completed'
        ? 'Completed'
        : order.lifecycleStatus === 'refunded'
        ? 'Refunded'
        : order.lifecycleStatus === 'failed'
        ? 'Failed'
        : order.lifecycleStatus === 'awaiting_payment'
        ? 'Awaiting Pay'
        : 'Placed';

    const statusClass =
      order.lifecycleStatus === 'completed'
        ? 'text-emerald-600 dark:text-emerald-400'
        : order.lifecycleStatus === 'refunded' || order.lifecycleStatus === 'failed'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-sky-700 dark:text-cyan-400';

    return (
      <div
        key={order.id}
        className="px-4 py-3.5 hover:bg-[#F4FAFC] dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            data-carrier-badge="true"
            className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-[11px] shrink-0 ${
              order.network === 'MTN'
                ? 'bg-amber-400 text-slate-950'
                : order.network === 'Telecel'
                ? 'bg-rose-600 text-white'
                : 'bg-blue-600 text-white'
            }`}
          >
            {order.network}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-bold text-xs text-slate-950 dark:text-white">{order.id}</span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{order.bundleName}</span>
              <span className={`text-[11px] font-bold uppercase tracking-wider ${statusClass}`}>
                · {statusLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              <span className="font-mono text-slate-700 dark:text-slate-300">{order.recipientPhone}</span>
              {order.createdAt && (
                <>
                  {' '}
                  ·{' '}
                  <span className="tabular-nums">
                    {new Date(order.createdAt).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <span className="font-display font-extrabold text-sm text-slate-950 dark:text-white tabular-nums">
            GH₵ {order.priceGhs.toFixed(2)}
          </span>
          <button
            type="button"
            onClick={() => {
              localStorage.setItem('bundlebay_selected_track_order', order.id);
              onNavigate('tracking');
            }}
            className="min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 text-sky-900 dark:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
          >
            <span>Track</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F4FAFC] dark:bg-slate-950 pb-24">
      {/* Compact Coastal Top Strip */}
      <div className="border-b border-sky-200/70 dark:border-slate-800/80 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F4FAFC] dark:bg-slate-800 hover:bg-sky-100/70 dark:hover:bg-slate-700 border border-sky-200/80 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Marketplace</span>
            </button>
            <div className="hidden sm:block h-4 w-px bg-sky-200 dark:bg-slate-800" />
            <span className="hidden sm:inline font-display font-bold text-sm text-slate-950 dark:text-white">
              Account &amp; Wallet Hub
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('tracking')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" />
              <span className="hidden sm:inline">Track Orders</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">Receipts</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-bold bg-[#0B4F6C] hover:bg-[#073B4C] text-white rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                <User className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Bento Workspace */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        {feedback && (
          <div
            className={`p-3.5 rounded-2xl text-xs flex items-center gap-2.5 shadow-2xs ${
              isError
                ? 'bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                : 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {isError ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span className="font-medium">{feedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT RAIL: Virtual Member Wallet Card + Real Activity Snapshot */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
            {/* Virtual BundleBay Coastal Pass Card */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#051F2D] via-[#0B4F6C] to-[#0284C7] text-white p-6 shadow-xl">
              {/* Decorative subtle concentric rings */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full border border-white/15"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-8 -right-8 w-32 h-32 rounded-full border border-cyan-300/20"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-16 -left-16 w-44 h-44 rounded-full bg-cyan-400/15 blur-2xl"
              />

              <div className="relative space-y-5">
                {/* Card Top Identity */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
                      {user?.displayName ? (
                        <span className="font-display text-lg font-black text-white">
                          {user.displayName.charAt(0).toUpperCase()}
                        </span>
                      ) : (
                        <BundleBayLogo size="sm" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-200/90">
                        {user ? 'BundleBay Member' : 'Guest Session'}
                      </p>
                      <h1 className="font-display text-base font-extrabold text-white truncate">
                        {user?.displayName || 'BundleBay Guest'}
                      </h1>
                    </div>
                  </div>
                  <CreditCard className="w-5 h-5 text-cyan-200/70 shrink-0" />
                </div>

                {/* Balance Readout */}
                <div className="pt-1">
                  <span className="text-[11px] font-semibold text-cyan-100/80 block">
                    Available Wallet Balance
                  </span>
                  <div className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white tabular-nums mt-0.5">
                    {user
                      ? walletLoading
                        ? 'Syncing...'
                        : `GH₵ ${walletBalanceGhs.toFixed(2)}`
                      : 'Sign In'}
                  </div>
                </div>

                {/* Account Number / Phone Line */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/15 text-xs">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase tracking-wider text-cyan-200/75 block">
                      {user?.phone ? `Primary SIM${detectedPhoneNetwork ? ` · ${detectedPhoneNetwork}` : ''}` : 'Email'}
                    </span>
                    <span className="font-mono text-xs font-semibold text-white truncate block">
                      {user?.phone || user?.email || 'Not linked yet'}
                    </span>
                  </div>
                  {(user?.phone || phone) && (
                    <button
                      type="button"
                      onClick={handleCopyPhone}
                      title="Copy mobile number"
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                    >
                      {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>

                {/* Pass Actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => (user ? onOpenWallet?.() : onOpenAuth?.())}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{user ? 'Top Up Wallet' : 'Sign In'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('security')}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>{user ? 'Edit Profile' : 'Setup'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Unified Clean Metrics & Carrier Breakdown (No nested card sandwiches) */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 dark:divide-slate-800">
                <div className="p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Total Spent
                  </span>
                  <span className="font-display text-lg font-extrabold text-sky-700 dark:text-cyan-400 tabular-nums mt-0.5 block">
                    GH₵ {totalSpent.toFixed(2)}
                  </span>
                </div>
                <div className="p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Total Orders
                  </span>
                  <span className="font-display text-lg font-extrabold text-slate-950 dark:text-white tabular-nums mt-0.5 block">
                    {displayOrders.length}
                  </span>
                </div>
                <div className="p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Completed
                  </span>
                  <span className="font-display text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 block">
                    {completedCount}
                  </span>
                </div>
                <div className="p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Open Active
                  </span>
                  <span className="font-display text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 block">
                    {openCount}
                  </span>
                </div>
              </div>

              {/* Real Proportional Carrier Distribution */}
              <div className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700 dark:text-slate-300">Network Activity Mix</span>
                  <span className="text-slate-400 font-mono tabular-nums">
                    {carrierBreakdown.total} {carrierBreakdown.total === 1 ? 'order' : 'orders'}
                  </span>
                </div>

                {carrierBreakdown.total > 0 ? (
                  <>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                      {carrierBreakdown.MTN > 0 && (
                        <div
                          style={{ width: `${carrierBreakdown.mtnPct}%` }}
                          className="bg-amber-400 h-full"
                          title={`MTN: ${carrierBreakdown.MTN}`}
                        />
                      )}
                      {carrierBreakdown.Telecel > 0 && (
                        <div
                          style={{ width: `${carrierBreakdown.telPct}%` }}
                          className="bg-rose-500 h-full"
                          title={`Telecel: ${carrierBreakdown.Telecel}`}
                        />
                      )}
                      {carrierBreakdown.AT > 0 && (
                        <div
                          style={{ width: `${carrierBreakdown.atPct}%` }}
                          className="bg-sky-500 h-full"
                          title={`AT: ${carrierBreakdown.AT}`}
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>MTN {carrierBreakdown.MTN}</span>
                      <span>Telecel {carrierBreakdown.Telecel}</span>
                      <span>AT {carrierBreakdown.AT}</span>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Your MTN, Telecel, and AT order breakdown will appear here once you place your first bundle.
                  </p>
                )}
              </div>
            </div>
          </aside>

          {/* RIGHT WORKSPACE: Segmented Tabbed Content */}
          <main className="lg:col-span-8 space-y-5 min-w-0">
            {/* Scrollable Segmented Workspace Tabs */}
            <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-2xs overflow-x-auto no-scrollbar">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#0B4F6C] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-[#F4FAFC] dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {typeof tab.badge === 'number' && tab.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-sky-100 dark:bg-slate-800 text-sky-800 dark:text-cyan-300'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <motion.div
                  key="tab-overview"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-5"
                >
                  {/* Quick Action Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('tracking')}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 hover:border-sky-400 dark:hover:border-cyan-500 text-left transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Package className="w-5 h-5 text-sky-700 dark:text-cyan-400" />
                        <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <p className="font-display font-bold text-sm text-slate-950 dark:text-white">Live Order Tracker</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Verify payment or mark completed</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('transactions')}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 hover:border-sky-400 dark:hover:border-cyan-500 text-left transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Receipt className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <p className="font-display font-bold text-sm text-slate-950 dark:text-white">Receipt Vault</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Inspect Paystack &amp; wallet receipts</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('appearance')}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 hover:border-sky-400 dark:hover:border-cyan-500 text-left transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Palette className="w-5 h-5 text-amber-500" />
                        <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <p className="font-display font-bold text-sm text-slate-950 dark:text-white">Storefront Theme</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {THEME_OPTIONS.find(t => t.id === theme)?.label} · {isDark ? 'Dark' : 'Light'}
                      </p>
                    </button>
                  </div>

                  {/* Latest Orders Summary */}
                  <section className="rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                          Recent Bundle Orders
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Quick status of your latest purchases
                        </p>
                      </div>
                      {displayOrders.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('orders')}
                          className="text-xs font-bold text-sky-700 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>View all ({displayOrders.length})</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {displayOrders.length === 0 ? (
                      <div className="p-8 text-center space-y-2.5">
                        <Package className="w-8 h-8 text-sky-300 dark:text-slate-700 mx-auto" />
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          No orders placed yet. Pick a bundle from the marketplace to get started.
                        </p>
                        <button
                          type="button"
                          onClick={onBackToStore}
                          className="min-h-[38px] px-4 py-2 rounded-xl bg-[#0B4F6C] hover:bg-[#073B4C] text-white text-xs font-bold cursor-pointer"
                        >
                          Browse Bundles
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {displayOrders.slice(0, 4).map(renderOrderRow)}
                      </div>
                    )}
                  </section>

                  {/* Latest Wallet Activity Summary */}
                  <section className="rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                          Recent Wallet Activity
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Paystack top-ups, gift vouchers, and instant bundle debits
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('wallet')}
                        className="text-xs font-bold text-sky-700 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Full ledger</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {!user ? (
                      <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
                        <span>Sign in to fund your BundleBay Wallet and unlock zero-fee bundle checkout.</span>
                        {onOpenAuth && (
                          <button
                            type="button"
                            onClick={onOpenAuth}
                            className="min-h-[38px] px-4 py-2 rounded-xl bg-[#0B4F6C] text-white font-bold cursor-pointer shrink-0"
                          >
                            Sign In
                          </button>
                        )}
                      </div>
                    ) : walletTransactions.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No wallet movements recorded yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {walletTransactions.slice(0, 4).map((wt) => {
                          const isCredit =
                            wt.type === 'topup' ||
                            wt.type === 'refund' ||
                            wt.type === 'voucher_claim' ||
                            wt.type === 'admin_credit' ||
                            (wt.type === 'admin_set' && wt.balanceAfterGhs >= wt.balanceBeforeGhs);
                          return (
                            <div key={wt.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                    isCredit
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                                  }`}
                                >
                                  {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 dark:text-white truncate">{wt.note}</p>
                                  <p className="text-[11px] text-slate-400 font-mono truncate">{wt.reference}</p>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span
                                  className={`font-mono font-bold tabular-nums ${
                                    isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {isCredit ? '+' : '-'}GH₵ {wt.amountGhs.toFixed(2)}
                                </span>
                                <span className="block text-[10px] text-slate-400 tabular-nums">
                                  Bal GH₵ {wt.balanceAfterGhs.toFixed(2)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </motion.div>
              )}

              {/* TAB 2: WALLET & LEDGER */}
              {activeTab === 'wallet' && (
                <motion.div
                  key="tab-wallet"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm overflow-hidden"
                >
                  <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                        <Wallet className="w-5 h-5 text-sky-700 dark:text-cyan-400" />
                        <span>Wallet Ledger &amp; Top-Ups</span>
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Fund via Paystack (4% Paystack fee on top-ups) and pay for any bundle at zero checkout fee.
                      </p>
                    </div>

                    {onOpenWallet && (
                      <button
                        type="button"
                        onClick={() => (user ? onOpenWallet() : onOpenAuth?.())}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B4F6C] hover:bg-[#073B4C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{user ? 'Top Up / Gift Voucher' : 'Sign In for Wallet'}</span>
                      </button>
                    )}
                  </div>

                  {user && walletTransactions.length > 0 && (
                    <div className="px-6 py-3 bg-[#F9FDFF] dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                      {(['all', 'credits', 'debits'] as const).map(f => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setWalletFilter(f)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer transition-colors ${
                            walletFilter === f
                              ? 'bg-[#0B4F6C] text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-sky-100/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          {f === 'all' ? 'All Entries' : f === 'credits' ? 'Top-Ups & Credits' : 'Purchases'}
                        </button>
                      ))}
                    </div>
                  )}

                  {!user ? (
                    <div className="p-8 text-center space-y-3 text-xs text-slate-600 dark:text-slate-400">
                      <Wallet className="w-10 h-10 text-sky-300 dark:text-slate-700 mx-auto" />
                      <p className="max-w-md mx-auto">
                        Sign in to keep a persistent BundleBay Wallet balance, claim gift vouchers, and check out in one tap.
                      </p>
                      {onOpenAuth && (
                        <button
                          type="button"
                          onClick={onOpenAuth}
                          className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0B4F6C] hover:bg-[#073B4C] text-white font-bold cursor-pointer"
                        >
                          Sign In / Register
                        </button>
                      )}
                    </div>
                  ) : filteredWalletTxns.length === 0 ? (
                    <div className="p-10 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
                      <Wallet className="w-9 h-9 text-sky-300 dark:text-slate-700 mx-auto" />
                      <p>No matching wallet transactions found.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[480px] overflow-y-auto">
                      {filteredWalletTxns.map((wt) => {
                        const isCredit =
                          wt.type === 'topup' ||
                          wt.type === 'refund' ||
                          wt.type === 'voucher_claim' ||
                          wt.type === 'admin_credit' ||
                          (wt.type === 'admin_set' && wt.balanceAfterGhs >= wt.balanceBeforeGhs);
                        return (
                          <div
                            key={wt.id}
                            className="px-6 py-4 flex items-center justify-between gap-3 text-xs hover:bg-[#F4FAFC] dark:hover:bg-slate-800/40"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                  isCredit
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-950 dark:text-white truncate">{wt.note}</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="font-mono">{wt.reference}</span>
                                  {wt.feeGhs ? ` · Fee: GH₵ ${wt.feeGhs.toFixed(2)}` : ''} ·{' '}
                                  <span className="tabular-nums">
                                    {new Date(wt.createdAt).toLocaleString('en-GB', {
                                      day: 'numeric',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span
                                className={`font-mono font-bold text-sm tabular-nums ${
                                  isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isCredit ? '+' : '-'}GH₵ {wt.amountGhs.toFixed(2)}
                              </span>
                              <span className="block text-[10px] text-slate-400 tabular-nums">
                                Bal: GH₵ {wt.balanceAfterGhs.toFixed(2)} · {wt.status}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              )}

              {/* TAB 3: ORDERS */}
              {activeTab === 'orders' && (
                <motion.div
                  key="tab-orders"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm overflow-hidden"
                >
                  <div className="p-6 border-b border-slate-100 dark:border-slate-800 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                          <Package className="w-5 h-5 text-sky-700 dark:text-cyan-400" />
                          <span>Order History</span>
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {user ? `Orders linked to ${user.email}` : 'Recent orders saved on this device'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('tracking')}
                        className="min-h-[38px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                      >
                        <span>Open Order Tracker</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        {(['all', 'active', 'completed'] as const).map(f => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setOrderFilter(f)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer transition-colors ${
                              orderFilter === f
                                ? 'bg-[#0B4F6C] text-white'
                                : 'text-slate-600 dark:text-slate-400 bg-[#F4FAFC] dark:bg-slate-800 hover:bg-sky-100/70'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>

                      <div className="relative flex-1 sm:max-w-xs">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={orderSearch}
                          onChange={(e) => setOrderSearch(e.target.value)}
                          placeholder="Filter by ID, phone, bundle..."
                          className="w-full pl-8 pr-3 py-2 rounded-xl border border-sky-200 dark:border-slate-700 bg-[#F9FDFF] dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-600"
                        />
                      </div>
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="p-10 text-center space-y-3 text-xs text-slate-500 dark:text-slate-400">
                      <Package className="w-9 h-9 text-sky-300 dark:text-slate-700 mx-auto" />
                      <p>No orders match your filter.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
                      {filteredOrders.map(renderOrderRow)}
                    </div>
                  )}
                </motion.div>
              )}

              {/* TAB 4: APPEARANCE & NOTIFICATIONS */}
              {activeTab === 'appearance' && (
                <motion.div
                  key="tab-appearance"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-5"
                >
                  {/* Color Theme Swatch Preview Cards */}
                  <section className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm space-y-5">
                    <div className="border-b border-slate-100 dark:border-slate-800 pb-3.5">
                      <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                        <Palette className="w-5 h-5 text-sky-700 dark:text-cyan-400" />
                        <span>Color Accent &amp; Surface Mode</span>
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Personalize BundleBay&apos;s coastal palette and brightness. Changes apply immediately.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {THEME_OPTIONS.map((opt) => {
                        const selected = theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTheme(opt.id)}
                            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                              selected
                                ? 'border-sky-600 dark:border-cyan-400 ring-2 ring-sky-500/20 bg-sky-50/50 dark:bg-slate-800/80'
                                : 'border-sky-100 dark:border-slate-800 bg-[#F9FDFF] dark:bg-slate-950/60 hover:border-sky-300'
                            }`}
                          >
                            {/* Miniature UI Preview Header */}
                            <div className={`h-11 rounded-xl ${opt.bgPreviewClass} border border-black/5 p-2 flex items-center justify-between mb-2.5`}>
                              <div className={`h-3 w-12 rounded-full bg-gradient-to-r ${opt.barClass}`} />
                              <div
                                className="h-4 w-8 rounded-md"
                                style={{ backgroundColor: opt.accentHex }}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-slate-950 dark:text-white">{opt.label}</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">{opt.subtitle}</p>
                              </div>
                              <span
                                data-theme-swatch="true"
                                className={`w-4 h-4 rounded-full ${opt.swatchClass} shrink-0 shadow-xs`}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Light vs Dark Visual Selector */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                        Display Mode
                      </span>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (isDark) toggleDark();
                          }}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                            !isDark
                              ? 'border-sky-600 bg-sky-50/60 text-sky-950 ring-2 ring-sky-500/20'
                              : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                            <Sun className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold">Coastal Light</p>
                            <p className="text-[11px] opacity-75">High-contrast daytime</p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (!isDark) toggleDark();
                          }}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                            isDark
                              ? 'border-cyan-400 bg-slate-800 text-white ring-2 ring-cyan-400/20'
                              : 'border-sky-100 bg-[#F9FDFF] text-slate-700 hover:border-sky-300'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-xl bg-slate-800 text-cyan-400 flex items-center justify-center shrink-0">
                            <Moon className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold">Midnight Slate</p>
                            <p className="text-[11px] opacity-75">Low-glare nighttime</p>
                          </div>
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Store Entrance Speed Popups */}
                  <section className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-cyan-400 flex items-center justify-center shrink-0">
                        <Bell className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                          Entrance Delivery Speed Notices
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-md">
                          Show live MTN, Telecel, and AT carrier dispatch lane updates when you open the storefront.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleEntranceNotice(!showEntranceNotice)}
                        className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          showEntranceNotice
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
                        }`}
                      >
                        {showEntranceNotice ? 'Active' : 'Muted — Re-enable'}
                      </button>
                    </div>
                  </section>
                </motion.div>
              )}

              {/* TAB 5: ACCOUNT & SECURITY */}
              {activeTab === 'security' && (
                <motion.div
                  key="tab-security"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="grid grid-cols-1 md:grid-cols-2 gap-5"
                >
                  {/* Personal Profile Form / Guest Auth */}
                  <section className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm space-y-5">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
                      <User className="w-4 h-4 text-sky-700 dark:text-cyan-400" />
                      <span>Personal Details</span>
                    </div>

                    {!user ? (
                      <div className="space-y-4 text-xs">
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          Sign in to save your full name, pre-fill your primary Ghanaian SIM at checkout, and keep your BundleBay Wallet synced across phones.
                        </p>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await signInWithGoogle();
                              if (res.success) {
                                setIsError(false);
                                setFeedback('Signed in successfully with Google!');
                              } else if (res.error) {
                                setIsError(true);
                                setFeedback(res.error);
                              }
                            } catch (e: any) {
                              setIsError(true);
                              setFeedback(e.message);
                            }
                          }}
                          className="w-full min-h-[44px] py-3 px-4 rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                          </svg>
                          <span>Sign in with Google</span>
                        </button>

                        {onOpenAuth && (
                          <button
                            type="button"
                            onClick={onOpenAuth}
                            className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#0B4F6C] hover:bg-[#073B4C] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                          >
                            <Mail className="w-4 h-4" />
                            <span>Email &amp; Password Sign In / Register</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                          <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Enter your full name"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-slate-700 bg-[#F9FDFF] dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-600"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="font-bold text-slate-700 dark:text-slate-300">
                              Primary Ghana Mobile Number
                            </label>
                            {detectedPhoneNetwork && (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-cyan-400">
                                {detectedPhoneNetwork} Detected
                              </span>
                            )}
                          </div>
                          <div className="relative">
                            <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="024XXXXXXX"
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-slate-700 bg-[#F9FDFF] dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-sky-600"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Registered Email
                          </label>
                          <input
                            type="email"
                            disabled
                            value={user?.email || ''}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={isSaving}
                          className="w-full min-h-[44px] py-3 px-4 text-xs font-bold rounded-xl bg-[#0B4F6C] hover:bg-[#073B4C] text-white transition-colors shadow-sm cursor-pointer flex items-center justify-center gap-2"
                        >
                          <Save className="w-4 h-4" />
                          <span>{isSaving ? 'Saving Changes...' : 'Save Profile Changes'}</span>
                        </button>
                      </form>
                    )}
                  </section>

                  {/* Security Credentials & Session Controls */}
                  <section className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm space-y-5 flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
                        <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Account Security &amp; Credentials</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Your session is protected with Firebase Authentication and server-side Paystack verification for all wallet top-ups and bundle orders.
                      </p>
                      {user?.createdAt && (
                        <div className="p-3.5 rounded-2xl bg-[#F4FAFC] dark:bg-slate-950/60 border border-sky-100 dark:border-slate-800 flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                          <Clock className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0" />
                          <span>
                            Member since{' '}
                            <strong className="text-slate-950 dark:text-white">
                              {new Date(user.createdAt).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric'
                              })}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-2 text-xs">
                      <button
                        type="button"
                        onClick={handleResetPassword}
                        disabled={!user?.email}
                        className="w-full min-h-[44px] py-2.5 px-3.5 text-xs font-bold rounded-xl bg-[#F4FAFC] dark:bg-slate-800 hover:bg-sky-100/70 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors flex items-center justify-between cursor-pointer disabled:opacity-50 border border-sky-200/80 dark:border-slate-700"
                      >
                        <div className="flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-sky-700 dark:text-cyan-400" />
                          <span>Reset Password</span>
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {user?.email ? 'Send Reset Link →' : 'Sign in first'}
                        </span>
                      </button>

                      {user && (
                        <button
                          type="button"
                          onClick={logout}
                          className="w-full min-h-[44px] py-2.5 px-3.5 text-xs font-bold rounded-xl bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-700 dark:text-rose-300 transition-colors flex items-center justify-between cursor-pointer border border-rose-200 dark:border-rose-800/40"
                        >
                          <div className="flex items-center gap-2">
                            <LogOut className="w-4 h-4" />
                            <span>Log Out of Current Session</span>
                          </div>
                          <span className="text-[11px] text-rose-500">Sign Out →</span>
                        </button>
                      )}
                    </div>
                  </section>
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>
      </div>
    </div>
  );
};
