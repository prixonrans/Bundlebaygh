import React, { useState, useEffect } from 'react';
import {
  Search,
  Package,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  MessageCircle,
  ShieldCheck,
  Layers,
  History,
  Printer,
  RotateCcw,
  Receipt,
  Copy,
  Check,
  Share2,
  Clock
} from 'lucide-react';
import { motion } from 'motion/react';
import { CelebrationConfetti } from './CelebrationConfetti';
import { OrderRecord, OrderLifecycleStatus } from '../types';
import { lookupOrdersInFirestore, saveOrderToFirestore, syncOrdersToFirestore } from '../lib/firestoreOrders';
import { buildChatAdminUrl } from '../lib/whatsapp';

interface OrderTrackingViewProps {
  initialOrderId?: string;
  allOrders?: OrderRecord[];
  onSelectOrder?: (order: OrderRecord) => void;
  onReorder?: (order: OrderRecord) => void;
  onOrderUpdated?: (order: OrderRecord) => void;
}

const LIFECYCLE_STEPS: { key: OrderLifecycleStatus; label: string; description: string }[] = [
  { key: 'awaiting_payment', label: 'Checkout Created', description: 'Order created, awaiting Paystack verification' },
  { key: 'payment_verified', label: 'Order Placed', description: 'Payment verified & carrier dispatch active' },
  { key: 'completed', label: 'Order Completed', description: 'Customer confirmed bundle received' }
];

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  initialOrderId = '',
  allOrders = [],
  onReorder,
  onOrderUpdated
}) => {
  const [searchInput, setSearchInput] = useState(initialOrderId);
  const [matchedOrders, setMatchedOrders] = useState<OrderRecord[]>([]);
  const [activeOrder, setActiveOrder] = useState<OrderRecord | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCompletingOrder, setIsCompletingOrder] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [recentOrders, setRecentOrders] = useState<Array<{ id: string; phone: string; network: string; bundle: string }>>([]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('bundlebay_guest_orders');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setRecentOrders(parsed.slice(0, 5));
        }
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const saveToRecentOrders = (order: OrderRecord) => {
    try {
      const newEntry = {
        id: order.id,
        phone: order.recipientPhone,
        network: order.network,
        bundle: order.bundleName
      };
      const filtered = recentOrders.filter(r => r.id !== order.id);
      const updated = [newEntry, ...filtered].slice(0, 5);
      setRecentOrders(updated);
      localStorage.setItem('bundlebay_guest_orders', JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const performLookup = async (queryToSearch: string) => {
    const query = queryToSearch.trim();
    if (!query) {
      setSearchError('Please enter an Order ID (BB-XXXX-XXXX-XXX) or 10-digit Ghana phone number.');
      return;
    }

    setSearchError(null);
    setIsSearching(true);

    try {
      const normalizedClean = query.replace(/[\s\-()]/g, '');
      const localMatches = allOrders.filter(
        o =>
          o.id.toUpperCase() === query.toUpperCase() ||
          o.recipientPhone === normalizedClean ||
          o.normalizedNumber === normalizedClean
      );

      const [apiSearchRes, directApiRes, fsMatches] = await Promise.all([
        fetch(`/api/orders/lookup/search?query=${encodeURIComponent(query)}`)
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null),
        /^BB-/i.test(query)
          ? fetch(`/api/orders/${encodeURIComponent(query)}`)
              .then(r => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        lookupOrdersInFirestore(query).catch(() => [] as OrderRecord[])
      ]);

      const apiList: OrderRecord[] = Array.isArray(apiSearchRes?.orders)
        ? apiSearchRes.orders
        : directApiRes?.id
        ? [directApiRes]
        : [];

      const byId = new Map<string, OrderRecord>();
      for (const ord of [...localMatches, ...fsMatches, ...apiList]) {
        if (!ord?.id) continue;
        const key = ord.id.toUpperCase();
        const prev = byId.get(key);
        if (!prev || new Date(ord.updatedAt || ord.createdAt).getTime() >= new Date(prev.updatedAt || prev.createdAt).getTime()) {
          byId.set(key, ord);
        }
      }

      const mergedList = Array.from(byId.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      if (mergedList.length > 0) {
        setMatchedOrders(mergedList);
        setActiveOrder(mergedList[0]);
        saveToRecentOrders(mergedList[0]);
        syncOrdersToFirestore(mergedList).catch(() => {});
      } else {
        setMatchedOrders([]);
        setActiveOrder(null);
        setSearchError(
          `No active or completed orders found for "${query}". Verify the Order ID (BB-XXXX-XXXX-XXX) or the 10-digit recipient phone number.`
        );
      }
    } catch (err) {
      console.warn('Order lookup request notice:', err);
      const localMatches = allOrders.filter(
        o =>
          o.id.toUpperCase() === query.toUpperCase() ||
          o.recipientPhone === query.replace(/[\s\-()]/g, '')
      );
      if (localMatches.length > 0) {
        setMatchedOrders(localMatches);
        setActiveOrder(localMatches[0]);
      } else {
        setSearchError('Unable to reach the order tracking gateway right now. Please check your internet connection.');
      }
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (initialOrderId) {
      setSearchInput(initialOrderId);
      performLookup(initialOrderId);
    } else if (allOrders && allOrders.length > 0) {
      setMatchedOrders(allOrders);
      setActiveOrder(prev => {
        if (prev?.id) {
          const matching = allOrders.find(o => o.id.toUpperCase() === prev.id.toUpperCase());
          if (matching) return matching;
        }
        return allOrders[0];
      });
      syncOrdersToFirestore(allOrders).catch(() => {});
    } else {
      try {
        const stored = localStorage.getItem('bundlebay_guest_orders');
        const parsed = stored ? JSON.parse(stored) : [];
        const guestIds = Array.isArray(parsed) ? parsed.map((p: any) => p.id).filter(Boolean) : [];
        if (guestIds.length > 0) {
          fetch(`/api/customer/orders?orderIds=${encodeURIComponent(guestIds.join(','))}`)
            .then(r => r.json())
            .then(async ordersList => {
              if (Array.isArray(ordersList) && ordersList.length > 0) {
                setMatchedOrders(ordersList);
                setActiveOrder(ordersList[0]);
                syncOrdersToFirestore(ordersList).catch(() => {});
              } else if (guestIds[0]) {
                const fsList = await lookupOrdersInFirestore(guestIds[0]);
                if (fsList.length > 0) {
                  setMatchedOrders(fsList);
                  setActiveOrder(fsList[0]);
                }
              }
            })
            .catch(() => {});
        }
      } catch {
        // Ignore
      }
    }
  }, [initialOrderId, allOrders]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(searchInput);
  };

  const handleRefresh = async (silent = false) => {
    if (!activeOrder) return;
    if (!silent) {
      setIsRefreshing(true);
      setVerifyNotice(null);
    }
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(activeOrder.id)}`);
      if (res.ok) {
        const updated = await res.json();
        setActiveOrder(updated);
        setMatchedOrders(prev => prev.map(o => (o.id === updated.id ? updated : o)));
        saveToRecentOrders(updated);
        saveOrderToFirestore(updated).catch(() => {});
        if (onOrderUpdated) onOrderUpdated(updated);
      } else if (!silent) {
        const fsList = await lookupOrdersInFirestore(activeOrder.id);
        if (fsList[0]) {
          setActiveOrder(fsList[0]);
          setMatchedOrders(prev => prev.map(o => (o.id === fsList[0].id ? fsList[0] : o)));
        }
      }
    } catch (err) {
      if (!silent) console.error('Error refreshing order', err);
    } finally {
      if (!silent) {
        setTimeout(() => setIsRefreshing(false), 500);
      }
    }
  };

  useEffect(() => {
    if (!activeOrder?.id) return;
    const isTerminal =
      activeOrder.lifecycleStatus === 'completed' ||
      activeOrder.lifecycleStatus === 'refunded' ||
      activeOrder.lifecycleStatus === 'failed';
    if (isTerminal) return;
    handleRefresh(true);
  }, [activeOrder?.id]);

  const handleConfirmOrderCompleted = async () => {
    if (!activeOrder) return;
    setIsCompletingOrder(true);
    setVerifyNotice(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(activeOrder.id)}/confirm-completed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      let updated: OrderRecord | null = res.ok && data?.order ? data.order : null;

      if (!updated) {
        updated = {
          ...activeOrder,
          fulfillmentStatus: 'delivered',
          lifecycleStatus: 'completed',
          providerEta: 'Completed by customer',
          updatedAt: new Date().toISOString()
        };
      }

      setActiveOrder(updated);
      setMatchedOrders(prev => prev.map(o => (o.id === updated!.id ? updated! : o)));
      saveToRecentOrders(updated);
      await saveOrderToFirestore(updated).catch(() => {});
      if (onOrderUpdated) onOrderUpdated(updated);
      setVerifyNotice(
        `Order ${updated.id} marked as completed! You can now place a new order for ${updated.recipientPhone} anytime.`
      );
    } catch {
      setVerifyNotice('Could not mark order completed right now. Please check your connection and try again.');
    } finally {
      setIsCompletingOrder(false);
    }
  };

  const handleCopyOrderId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleShareTrackingLink = async (order: OrderRecord) => {
    const shareUrl = `${window.location.origin}/tracking?track=${encodeURIComponent(order.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `BundleBay Order ${order.id}`,
          text: `Track my BundleBay ${order.network} ${order.bundleName} order (${order.id})`,
          url: shareUrl
        });
        return;
      }
    } catch {
      // Fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2500);
    } catch {
      // Ignore
    }
  };

  const handleVerifyPendingPayment = async () => {
    if (!activeOrder?.paymentReference) return;
    setIsVerifyingPayment(true);
    setVerifyNotice(null);
    try {
      const res = await fetch(`/api/paystack/verify/${encodeURIComponent(activeOrder.paymentReference)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (res.ok && data.verified && data.order) {
        setActiveOrder(data.order);
        setMatchedOrders(prev => prev.map(o => (o.id === data.order.id ? data.order : o)));
        saveToRecentOrders(data.order);
        saveOrderToFirestore(data.order).catch(() => {});
        if (onOrderUpdated) onOrderUpdated(data.order);
        setVerifyNotice('Payment verified and dispatch updated!');
      } else {
        setVerifyNotice(data.error || 'Payment not yet confirmed on Paystack.');
      }
    } catch {
      setVerifyNotice('Could not reach payment verification gateway right now.');
    } finally {
      setIsVerifyingPayment(false);
    }
  };

  const getStepStatus = (stepKey: OrderLifecycleStatus, currentStatus: OrderLifecycleStatus) => {
    const normalizedCurrent: OrderLifecycleStatus =
      currentStatus === 'fulfillment_pending' || currentStatus === 'processing' || currentStatus === 'payment_processing'
        ? 'payment_verified'
        : currentStatus;

    const statusOrder: OrderLifecycleStatus[] = ['awaiting_payment', 'payment_verified', 'completed'];

    if (normalizedCurrent === 'failed' || normalizedCurrent === 'refunded' || normalizedCurrent === 'manual_review') {
      if (stepKey === 'awaiting_payment') return 'done';
      if (stepKey === 'payment_verified' && normalizedCurrent !== 'failed') return 'done';
      return 'alert';
    }

    const currentIndex = statusOrder.indexOf(normalizedCurrent);
    const stepIndex = statusOrder.indexOf(stepKey);

    if (stepIndex < currentIndex) return 'done';
    if (stepIndex === currentIndex) return 'current';
    return 'upcoming';
  };

  return (
    <div className="min-h-screen bg-[#F4FAFC] dark:bg-slate-950 pb-24">
      {/* Coastal Lookup Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#062838] via-[#0B4F6C] to-[#0284C7] text-white pt-10 pb-20 sm:pt-12 sm:pb-24 no-print">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 w-96 h-96 rounded-full bg-cyan-400/15 blur-3xl"
        />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 relative text-center space-y-5">
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-cyan-200">
              Cross-Device Cloud Tracking · No Sign-In Required
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
              Real-Time Order Tracking
            </h1>
            <p className="text-xs sm:text-sm text-cyan-100/90 max-w-xl mx-auto leading-relaxed">
              Follow your bundle delivery live on any phone or computer from Paystack payment confirmation to SIM activation.
            </p>
          </div>

          {/* Search Input Box */}
          <form onSubmit={handleSearch} className="max-w-lg mx-auto">
            <div className="relative flex items-center rounded-2xl bg-white dark:bg-slate-900 p-1.5 shadow-xl border border-white/20">
              <Search className="w-4 h-4 ml-3 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Order ID (BB-XXXX-XXXX-XXX) or 10-digit phone..."
                className="flex-1 min-w-0 px-3 py-2.5 text-xs sm:text-sm bg-transparent text-slate-950 dark:text-white focus:outline-none font-mono placeholder:font-sans placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={isSearching}
                className="min-h-[40px] px-5 py-2 text-xs font-bold rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                {isSearching ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <span>Track</span>
                )}
              </button>
            </div>

            {searchError && (
              <div className="mt-3 p-3.5 rounded-2xl bg-rose-950/75 border border-rose-400/40 text-xs text-rose-100 text-center flex flex-col items-center gap-1.5 backdrop-blur-sm">
                <p>{searchError}</p>
                <a
                  href={buildChatAdminUrl(`Hello BundleBay Admin, I need help checking order: ${searchInput}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-bold text-amber-300 hover:underline inline-flex items-center gap-1"
                >
                  <span>Chat Admin</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </form>

          {/* Recent Quick Lookups */}
          {recentOrders.length > 0 && (
            <div className="max-w-lg mx-auto flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
              <span className="text-cyan-200/80 font-medium flex items-center gap-1 mr-1">
                <History className="w-3.5 h-3.5" />
                <span>Recent:</span>
              </span>
              {recentOrders.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    setSearchInput(rec.id);
                    performLookup(rec.id);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 font-mono text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  {rec.network} · {rec.id}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 -mt-10 relative z-10 space-y-6">
        {/* Multiple Orders Selector */}
        {matchedOrders.length > 1 && (
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-md">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-700 dark:text-cyan-400" />
                <span className="text-xs font-bold text-slate-950 dark:text-white">
                  Found {matchedOrders.length} Orders for this Lookup
                </span>
              </div>
              <span className="text-[11px] text-slate-400">Tap an order to inspect</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {matchedOrders.map((ord) => {
                const isSelected = activeOrder?.id === ord.id;
                return (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setActiveOrder(ord)}
                    className={`p-3.5 rounded-2xl text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/40 ring-2 ring-sky-500/20'
                        : 'border-sky-100 dark:border-slate-800 bg-[#F9FDFF] dark:bg-slate-950 hover:border-sky-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-mono font-bold text-slate-950 dark:text-white">{ord.id}</span>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          ord.lifecycleStatus === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : ord.lifecycleStatus === 'refunded' || ord.lifecycleStatus === 'failed'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-sky-700 dark:text-cyan-400'
                        }`}
                      >
                        {ord.lifecycleStatus === 'completed'
                          ? 'Order Completed'
                          : ord.lifecycleStatus === 'refunded'
                          ? 'Refunded'
                          : ord.lifecycleStatus === 'failed'
                          ? 'Failed'
                          : ord.paymentStatus === 'verified'
                          ? 'Order Placed'
                          : ord.lifecycleStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span>{ord.network} · {ord.bundleName}</span>
                      <span className="font-bold text-slate-950 dark:text-white tabular-nums">
                        GH₵ {ord.priceGhs.toFixed(2)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Order Receipt & Progress Card */}
        {activeOrder ? (
          <motion.div
            key={activeOrder.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative bg-white dark:bg-slate-900 rounded-3xl border border-sky-200/80 dark:border-slate-800 shadow-lg overflow-hidden"
          >
            {(activeOrder.paymentStatus === 'verified' || activeOrder.lifecycleStatus === 'completed') &&
              activeOrder.lifecycleStatus !== 'refunded' &&
              activeOrder.lifecycleStatus !== 'failed' && (
                <div className="pointer-events-none absolute inset-x-0 top-0 h-52 overflow-hidden z-0">
                  <CelebrationConfetti density="ambient" />
                </div>
              )}

            {/* Order Top Bar */}
            <div className="relative z-10 p-6 sm:p-7 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-[#F9FDFF]/90 dark:bg-slate-950/60 backdrop-blur-xs">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Order Reference
                  </span>
                  <span className="font-mono text-base sm:text-lg font-extrabold text-slate-950 dark:text-white">
                    {activeOrder.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyOrderId(activeOrder.id)}
                    title="Copy Order Reference"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-700 cursor-pointer no-print"
                  >
                    {copiedId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId ? 'Copied' : 'Copy'}</span>
                  </button>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg ${
                      activeOrder.network === 'MTN'
                        ? 'bg-amber-400/20 text-amber-900 dark:text-amber-300'
                        : activeOrder.network === 'Telecel'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-sky-500/15 text-sky-800 dark:text-cyan-300'
                    }`}
                  >
                    {activeOrder.network} Ghana
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" />
                  <span>
                    Created{' '}
                    {new Date(activeOrder.createdAt).toLocaleString('en-GB', {
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    })}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => handleRefresh(false)}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-sky-600' : ''}`} />
                  <span>Refresh</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleShareTrackingLink(activeOrder)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors text-emerald-700 dark:text-emerald-300 cursor-pointer"
                >
                  {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copiedShareLink ? 'Link Copied' : 'Share'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 transition-colors text-sky-700 dark:text-cyan-300 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>

                {onReorder && (
                  <button
                    type="button"
                    onClick={() => onReorder(activeOrder)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-xl bg-[#0B4F6C] hover:bg-[#083B52] text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Buy Again</span>
                  </button>
                )}
              </div>
            </div>

            {verifyNotice && (
              <div className="mx-6 mt-5 p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-cyan-200 flex items-center gap-2">
                <Receipt className="w-4 h-4 shrink-0 text-sky-600 dark:text-cyan-400" />
                <span>{verifyNotice}</span>
              </div>
            )}

            {/* Tabular Metric Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-6 sm:p-7 border-b border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 font-semibold block mb-1">Data Package</span>
                <span className="font-bold text-slate-950 dark:text-white text-sm">{activeOrder.bundleName}</span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block mb-1">Recipient Number</span>
                <span className="font-mono font-bold text-slate-950 dark:text-white text-sm">
                  {activeOrder.recipientPhone}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block mb-1">Total Paid (GHS)</span>
                <span className="font-extrabold text-slate-950 dark:text-white text-sm tabular-nums">
                  GH₵ {activeOrder.priceGhs.toFixed(2)}
                </span>
                {activeOrder.promoCode && activeOrder.discountGhs ? (
                  <span className="block text-[10px] text-emerald-600 dark:text-emerald-400 font-mono mt-0.5 tabular-nums">
                    Promo {activeOrder.promoCode} (-GH₵ {activeOrder.discountGhs.toFixed(2)})
                  </span>
                ) : null}
              </div>
              <div>
                <span className="text-slate-400 font-semibold block mb-1">Delivery ETA</span>
                <span className="font-bold text-sky-700 dark:text-cyan-400 text-sm">
                  {activeOrder.providerEta ||
                    (activeOrder.network === 'MTN'
                      ? '1-4 hours'
                      : activeOrder.network === 'Telecel'
                      ? '~10 mins'
                      : '5 mins')}
                </span>
              </div>
            </div>

            {/* Pending Payment Self-Verification Action */}
            {activeOrder.paymentStatus !== 'verified' &&
              (activeOrder.lifecycleStatus === 'awaiting_payment' || activeOrder.lifecycleStatus === 'payment_processing') &&
              activeOrder.paymentReference && (
                <div className="mx-6 mt-5 p-4 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-3 no-print">
                  <div className="text-xs text-amber-950 dark:text-amber-200">
                    <strong className="block">Completed Paystack checkout?</strong>
                    <span>
                      Verify payment ref <span className="font-mono font-semibold">{activeOrder.paymentReference}</span> immediately.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyPendingPayment}
                    disabled={isVerifyingPayment}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isVerifyingPayment ? 'animate-spin' : ''}`} />
                    <span>{isVerifyingPayment ? 'Verifying...' : 'Verify Payment Now'}</span>
                  </button>
                </div>
              )}

            {/* Customer Confirmation Card */}
            {activeOrder.paymentStatus === 'verified' &&
              activeOrder.lifecycleStatus !== 'completed' &&
              activeOrder.lifecycleStatus !== 'refunded' &&
              activeOrder.lifecycleStatus !== 'failed' && (
                <div className="mx-6 mt-5 p-4 sm:p-5 rounded-2xl border border-sky-200 dark:border-sky-800 bg-[#F4FAFC] dark:bg-sky-950/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
                  <div className="text-xs text-sky-950 dark:text-cyan-100 space-y-1">
                    <div className="font-bold flex items-center gap-1.5 text-sm">
                      <ShieldCheck className="w-4 h-4 text-sky-700 dark:text-cyan-400 shrink-0" />
                      <span>Order Placed — Confirm Once Received</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-cyan-200/90">
                      To prevent duplicate orders, <strong className="font-mono">{activeOrder.recipientPhone}</strong> cannot place another bundle order until you confirm delivery by clicking <strong>Order Completed</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleConfirmOrderCompleted}
                    disabled={isCompletingOrder}
                    className="min-h-[42px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 shadow-sm transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isCompletingOrder ? 'Completing...' : 'Order Completed'}</span>
                  </button>
                </div>
              )}

            {/* Fulfillment Journey Stepper */}
            <div className="p-6 sm:p-8 space-y-6">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Fulfillment Journey
              </h3>

              {activeOrder.lifecycleStatus === 'manual_review' && (
                <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span>Manual Review in Progress</span>
                  </div>
                  <p>
                    Payment was confirmed and your order was placed. Our desk is assisting with dispatch — once your data arrives, click Order Completed above.
                  </p>
                </div>
              )}

              {activeOrder.lifecycleStatus === 'refunded' && (
                <div className="p-4 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 text-xs space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                    <span>Order Cancelled &amp; Refunded</span>
                  </div>
                  <p>Reason: {activeOrder.cancellationReason || 'Reversal requested'}.</p>
                </div>
              )}

              {/* Responsive Progress Stepper: Horizontal Grid on sm+, Vertical on mobile */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
                {LIFECYCLE_STEPS.map((step, idx) => {
                  const status = getStepStatus(step.key, activeOrder.lifecycleStatus);
                  const isDone = status === 'done';
                  const isCurrent = status === 'current';
                  const isAlert = status === 'alert';

                  return (
                    <div
                      key={step.key}
                      className={`p-4 rounded-2xl border transition-colors ${
                        isDone
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                          : isCurrent
                          ? 'bg-sky-50/80 dark:bg-sky-950/35 border-sky-300 dark:border-sky-700'
                          : isAlert
                          ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800/60'
                          : 'bg-[#F9FDFF] dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold font-mono tabular-nums ${
                            isDone
                              ? 'bg-emerald-600 text-white'
                              : isCurrent
                              ? 'bg-[#0284C7] text-white'
                              : isAlert
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {isDone ? <CheckCircle2 className="w-4 h-4" /> : `0${idx + 1}`}
                        </div>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            isDone
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : isCurrent
                              ? 'text-sky-700 dark:text-cyan-400'
                              : isAlert
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {isDone ? 'Complete' : isCurrent ? 'In Progress' : isAlert ? 'Attention' : 'Pending'}
                        </span>
                      </div>

                      <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                        {step.label}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer Support Bar */}
            <div className="p-6 bg-[#F4FAFC] dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 no-print">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Need help with <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{activeOrder.id}</span>?
              </div>
              <a
                href={buildChatAdminUrl(`Hello BundleBay Admin, I need help with Order ${activeOrder.id}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat Admin · {activeOrder.id}</span>
              </a>
            </div>
          </motion.div>
        ) : (
          <div className="p-10 sm:p-14 text-center rounded-3xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-cyan-400 flex items-center justify-center mx-auto">
              <Package className="w-7 h-7" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Ready to track your bundle
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Enter your Order Reference (<span className="font-mono text-slate-700 dark:text-slate-300">BB-XXXX-XXXX-XXX</span>) or your 10-digit Ghana mobile number above. Trackable from any phone without signing in.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
