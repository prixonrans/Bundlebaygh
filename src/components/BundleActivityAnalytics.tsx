import React, { useMemo, useState } from 'react';
import {
  Package,
  RefreshCw,
  ArrowRight,
  Users,
  Phone,
  BarChart3
} from 'lucide-react';
import { motion } from 'motion/react';
import { DataBundle, MobileNetwork, OrderRecord } from '../types';
import { getSavedFavoriteNumbers } from '../lib/favoriteNumbers';
import { getSavedContacts, detectGhanaNetworkFromPhone } from '../lib/contactsBook';

interface BundleActivityAnalyticsProps {
  orders: OrderRecord[];
  products: DataBundle[];
  onExploreBundles: (network?: MobileNetwork | 'ALL') => void;
  onTrackOrder: (orderId: string) => void;
  onReorder: (order: OrderRecord) => void;
  onQuickBuyPhone: (phone: string, network: MobileNetwork) => void;
  onOpenContacts: () => void;
}

interface DayBucket {
  dateKey: string;
  shortLabel: string;
  fullDate: string;
  ordersCount: number;
  spendGhs: number;
  volumeGb: number;
}

function extractOrderGb(order: OrderRecord, products: DataBundle[]): number {
  const fromSize = parseFloat(String(order.bundleSize || '').replace(/[^0-9.]/g, ''));
  if (Number.isFinite(fromSize) && fromSize > 0) return fromSize;
  const matched = products.find((p) => p.id === order.bundleId);
  return matched?.volumeGb || 0;
}

function getOrderStatusText(order: OrderRecord): { label: string; toneClass: string } {
  if (order.lifecycleStatus === 'completed' || order.fulfillmentStatus === 'delivered') {
    return { label: 'Delivered', toneClass: 'text-emerald-700 dark:text-emerald-400' };
  }
  if (order.lifecycleStatus === 'refunded') {
    return { label: 'Refunded', toneClass: 'text-slate-600 dark:text-slate-400' };
  }
  if (order.lifecycleStatus === 'failed' || order.fulfillmentStatus === 'failed') {
    return { label: 'Failed', toneClass: 'text-rose-700 dark:text-rose-400' };
  }
  if (order.paymentStatus === 'verified') {
    return { label: 'Order Placed', toneClass: 'text-sky-700 dark:text-cyan-400' };
  }
  return { label: 'Processing', toneClass: 'text-amber-700 dark:text-amber-400' };
}

export const BundleActivityAnalytics: React.FC<BundleActivityAnalyticsProps> = ({
  orders,
  products,
  onExploreBundles,
  onTrackOrder,
  onReorder,
  onQuickBuyPhone,
  onOpenContacts
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const summary = useMemo(() => {
    const validOrders = orders.filter(
      (o) => o.lifecycleStatus !== 'refunded' && o.lifecycleStatus !== 'failed'
    );
    const completedCount = orders.filter(
      (o) => o.lifecycleStatus === 'completed' || o.fulfillmentStatus === 'delivered'
    ).length;
    const totalGb = validOrders.reduce((sum, o) => sum + extractOrderGb(o, products), 0);
    const totalSpentGhs = validOrders.reduce((sum, o) => sum + (Number(o.priceGhs) || 0), 0);
    return {
      totalOrders: orders.length,
      completedCount,
      totalGb,
      totalSpentGhs
    };
  }, [orders, products]);

  const buckets = useMemo<DayBucket[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const list: DayBucket[] = [];
    const bucketMap = new Map<string, DayBucket>();

    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const key = `${yyyy}-${mm}-${dd}`;
      const shortLabel =
        rangeDays === 7
          ? d.toLocaleDateString(undefined, { weekday: 'short' })
          : d.getDate() === 1 || i === 0 || i % 7 === 0
          ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
          : '';
      const fullDate = d.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
      const entry: DayBucket = {
        dateKey: key,
        shortLabel,
        fullDate,
        ordersCount: 0,
        spendGhs: 0,
        volumeGb: 0
      };
      list.push(entry);
      bucketMap.set(key, entry);
    }

    for (const order of orders) {
      if (order.lifecycleStatus === 'refunded' || order.lifecycleStatus === 'failed') continue;
      const d = new Date(order.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.ordersCount += 1;
        bucket.spendGhs += Number(order.priceGhs) || 0;
        bucket.volumeGb += extractOrderGb(order, products);
      }
    }

    return list;
  }, [orders, products, rangeDays]);

  const maxSpend = useMemo(
    () => Math.max(...buckets.map((b) => b.spendGhs), 0),
    [buckets]
  );

  const rangeTotals = useMemo(
    () =>
      buckets.reduce(
        (acc, b) => ({
          spend: acc.spend + b.spendGhs,
          orders: acc.orders + b.ordersCount
        }),
        { spend: 0, orders: 0 }
      ),
    [buckets]
  );

  const quickNumbers = useMemo(() => {
    const contacts = getSavedContacts();
    const favs = getSavedFavoriteNumbers();
    const seen = new Set<string>();
    const combined: Array<{ phone: string; label: string; network: MobileNetwork }> = [];

    for (const c of contacts) {
      if (seen.has(c.phone)) continue;
      seen.add(c.phone);
      combined.push({ phone: c.phone, label: c.name, network: c.network });
    }
    for (const f of favs) {
      if (seen.has(f.phone)) continue;
      seen.add(f.phone);
      const net =
        f.network && f.network !== 'Unknown'
          ? f.network
          : detectGhanaNetworkFromPhone(f.phone);
      combined.push({
        phone: f.phone,
        label: f.label || f.phone,
        network: net
      });
    }
    return combined.slice(0, 4);
  }, []);

  const inspectedBucket = hoveredIdx !== null ? buckets[hoveredIdx] : buckets[buckets.length - 1];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 7 Cols: Clean KPI Strip + Animated Spend Chart */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between">
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-100 dark:border-slate-800">
          <div className="p-4 sm:p-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Orders Placed
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-slate-950 dark:text-white mt-0.5">
              {summary.totalOrders}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Delivered
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {summary.completedCount}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Data
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-slate-950 dark:text-white mt-0.5">
              {summary.totalGb.toFixed(summary.totalGb % 1 === 0 ? 0 : 1)} GB
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Spent
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-slate-950 dark:text-white mt-0.5">
              GH₵ {summary.totalSpentGhs.toFixed(2)}
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-sky-700 dark:text-cyan-400" />
                <span>Bundle Spend Activity</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                GH₵ {rangeTotals.spend.toFixed(2)} spent · {rangeTotals.orders} order
                {rangeTotals.orders === 1 ? '' : 's'} in last {rangeDays} days
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4FAFC] dark:bg-slate-950 text-xs">
              {([7, 30] as const).map((days) => {
                const active = rangeDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      setRangeDays(days);
                      setHoveredIdx(null);
                    }}
                    className={`relative px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="activity-range-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-sky-700 dark:bg-sky-600"
                      />
                    )}
                    <span className="relative z-10">{days}D</span>
                  </button>
                );
              })}
            </div>
          </div>

          {inspectedBucket && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F4FAFC] dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {inspectedBucket.fullDate}
              </span>
              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {inspectedBucket.ordersCount} order{inspectedBucket.ordersCount === 1 ? '' : 's'} ·{' '}
                {inspectedBucket.volumeGb} GB ·{' '}
                <strong className="text-sky-700 dark:text-cyan-400">
                  GH₵ {inspectedBucket.spendGhs.toFixed(2)}
                </strong>
              </span>
            </div>
          )}

          {/* GPU-Animated Responsive Bar Chart */}
          <div className="pt-1">
            <div
              className="h-36 flex items-end gap-1 sm:gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-1"
              role="img"
              aria-label={`Daily mobile data spend chart for the last ${rangeDays} days`}
            >
              {buckets.map((bucket, idx) => {
                const heightPct =
                  maxSpend > 0 ? Math.max((bucket.spendGhs / maxSpend) * 100, bucket.spendGhs > 0 ? 14 : 4) : 4;
                const hasSpend = bucket.spendGhs > 0;
                const isInspected = hoveredIdx === idx;

                return (
                  <button
                    key={`${rangeDays}-${bucket.dateKey}`}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onFocus={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                    aria-label={`${bucket.fullDate}: ${bucket.ordersCount} orders, GH₵ ${bucket.spendGhs.toFixed(2)}`}
                    className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none"
                  >
                    <motion.span
                      initial={{ scaleY: 0, opacity: 0.4 }}
                      animate={{ scaleY: 1, opacity: 1 }}
                      transition={{
                        duration: 0.28,
                        delay: Math.min(idx * 0.015, 0.25),
                        ease: [0.16, 1, 0.3, 1]
                      }}
                      style={{ height: `${heightPct}%`, originY: 1 }}
                      className={`w-full rounded-t-md transition-colors ${
                        hasSpend
                          ? isInspected
                            ? 'bg-sky-600 dark:bg-cyan-400'
                            : 'bg-sky-500/80 dark:bg-cyan-500/75 group-hover:bg-sky-600 dark:group-hover:bg-cyan-400'
                          : isInspected
                          ? 'bg-slate-300 dark:bg-slate-700'
                          : 'bg-slate-100 dark:bg-slate-800/90'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-1 pt-2 text-[10px] text-slate-400 dark:text-slate-500">
              {buckets.map((b) => (
                <span key={`lbl-${b.dateKey}`} className="flex-1 text-center truncate">
                  {b.shortLabel}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right 5 Cols: Recent Orders + Saved Quick Numbers */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-sky-700 dark:text-cyan-400" />
              <span>Recent Orders</span>
            </h3>
            {orders.length > 0 && (
              <button
                type="button"
                onClick={() => onTrackOrder(orders[0].id)}
                className="text-xs font-semibold text-sky-700 dark:text-cyan-400 hover:underline cursor-pointer"
              >
                View All →
              </button>
            )}
          </div>

          {orders.length === 0 ? (
            <div className="py-8 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-[#F4FAFC]/60 dark:bg-slate-950/40 text-center space-y-3">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                No orders yet on this browser
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                Your MTN, Telecel, and AT orders appear here right after checkout for 1-tap tracking and reorder.
              </p>
              <button
                type="button"
                onClick={() => onExploreBundles('ALL')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
              >
                <span>Shop Bundles</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {orders.slice(0, 4).map((order) => {
                const status = getOrderStatusText(order);
                const badgeClass =
                  order.network === 'MTN'
                    ? 'bg-yellow-400 text-slate-950'
                    : order.network === 'Telecel'
                    ? 'bg-rose-600 text-white'
                    : 'bg-sky-600 text-white';

                return (
                  <div
                    key={order.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        data-carrier-badge="true"
                        className={`w-8 h-8 rounded-lg font-display font-bold text-[10px] flex items-center justify-center shrink-0 ${badgeClass}`}
                      >
                        {order.network === 'Telecel' ? 'TEL' : order.network}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {order.bundleSize} · <span className="font-mono">{order.recipientPhone}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          <span className={`font-semibold ${status.toneClass}`}>{status.label}</span> · GH₵{' '}
                          {Number(order.priceGhs).toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTrackOrder(order.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Track
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorder(order)}
                        title="Buy this bundle again"
                        aria-label={`Reorder ${order.bundleName}`}
                        className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-cyan-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-sky-700 dark:text-cyan-400" />
              <span>Saved Quick Numbers</span>
            </span>
            <button
              type="button"
              onClick={onOpenContacts}
              className="font-semibold text-sky-700 dark:text-cyan-400 hover:underline cursor-pointer"
            >
              Manage Contacts
            </button>
          </div>

          {quickNumbers.length === 0 ? (
            <button
              type="button"
              onClick={onOpenContacts}
              className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4FAFC] dark:bg-slate-950/60 hover:border-sky-400 text-xs text-slate-600 dark:text-slate-300 text-left flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-sky-700 dark:text-cyan-400" />
                <span>Save numbers for 1-tap top-up</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {quickNumbers.map((item) => (
                <button
                  key={item.phone}
                  type="button"
                  onClick={() => onQuickBuyPhone(item.phone, item.network)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4FAFC] dark:bg-slate-800 hover:border-sky-500 text-[11px] font-medium text-slate-800 dark:text-slate-200 cursor-pointer transition-colors"
                >
                  <span className="font-semibold truncate max-w-[90px]">{item.label}</span>
                  <span className="text-slate-400 font-mono">{item.phone}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
