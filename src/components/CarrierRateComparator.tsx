import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Check,
  Info,
  Scale,
  TrendingDown,
  Wallet
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DataBundle, MobileNetwork } from '../types';

interface CarrierRateComparatorProps {
  products: DataBundle[];
  networkStatus: {
    mtnEnabled: boolean;
    telecelEnabled: boolean;
    atEnabled: boolean;
  };
  onSelectBundle: (bundle: DataBundle) => void;
  onCreatePriceAlert: (bundle: DataBundle) => void;
}

type ComparatorTab = 'budget' | 'matrix';
type TierFilter = 'all' | 'starter' | 'power' | 'heavy';

const BUDGET_PRESETS = [15, 30, 50, 100, 200];
const CARRIERS: MobileNetwork[] = ['MTN', 'Telecel', 'AT'];

interface CarrierBudgetOption {
  network: MobileNetwork;
  active: boolean;
  eta: string;
  bestSingle: DataBundle | null;
  nextTierUp: DataBundle | null;
  nextTierDeltaGhs: number;
  singleCostPerGb: number;
  leftoverGhs: number;
  lowestAvailable: DataBundle | null;
}

export const CarrierRateComparator: React.FC<CarrierRateComparatorProps> = ({
  products,
  networkStatus,
  onSelectBundle,
  onCreatePriceAlert
}) => {
  const [activeTab, setActiveTab] = useState<ComparatorTab>('budget');
  const [budgetGhs, setBudgetGhs] = useState<number>(50);
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');

  const isNetworkActive = (net: MobileNetwork) => {
    if (net === 'MTN') return networkStatus.mtnEnabled;
    if (net === 'Telecel') return networkStatus.telecelEnabled;
    return networkStatus.atEnabled;
  };

  const getEta = (net: MobileNetwork) =>
    net === 'MTN' ? '1-4 hrs' : net === 'Telecel' ? '~10 mins' : '5 mins';

  const budgetResults = useMemo<CarrierBudgetOption[]>(() => {
    return CARRIERS.map((network) => {
      const active = isNetworkActive(network);
      const pool = products
        .filter((p) => p.network === network && p.inStock)
        .sort((a, b) => a.priceGhs - b.priceGhs);

      const lowestAvailable = pool[0] ?? null;

      const affordableSingles = pool.filter((p) => p.priceGhs <= budgetGhs);
      const bestSingle =
        affordableSingles.length > 0
          ? [...affordableSingles].sort((a, b) => {
              if (b.volumeGb !== a.volumeGb) return b.volumeGb - a.volumeGb;
              return a.priceGhs - b.priceGhs;
            })[0]
          : null;

      const nextTierUp =
        pool.find(
          (p) =>
            p.priceGhs > budgetGhs &&
            (!bestSingle || p.volumeGb > bestSingle.volumeGb)
        ) ?? null;

      const nextTierDeltaGhs = nextTierUp
        ? Math.max(0, Number((nextTierUp.priceGhs - budgetGhs).toFixed(2)))
        : 0;

      const singleCostPerGb = bestSingle
        ? bestSingle.priceGhs / Math.max(1, bestSingle.volumeGb)
        : 0;

      return {
        network,
        active,
        eta: getEta(network),
        bestSingle,
        nextTierUp,
        nextTierDeltaGhs,
        singleCostPerGb,
        leftoverGhs: bestSingle
          ? Math.max(0, Number((budgetGhs - bestSingle.priceGhs).toFixed(2)))
          : 0,
        lowestAvailable
      };
    });
  }, [products, budgetGhs, networkStatus]);

  const overallBestCarrier = useMemo(() => {
    const eligible = budgetResults.filter((r) => r.active && r.bestSingle !== null);
    if (eligible.length === 0) return null;

    return [...eligible].sort((a, b) => {
      const aGb = a.bestSingle?.volumeGb ?? 0;
      const bGb = b.bestSingle?.volumeGb ?? 0;
      if (bGb !== aGb) return bGb - aGb;
      return a.singleCostPerGb - b.singleCostPerGb;
    })[0].network;
  }, [budgetResults]);

  const matrixRows = useMemo(() => {
    const uniqueVolumes = Array.from(new Set(products.map((p) => p.volumeGb))).sort((a, b) => a - b);
    const filteredVolumes = uniqueVolumes.filter((vol) => {
      if (tierFilter === 'starter') return vol <= 5;
      if (tierFilter === 'power') return vol > 5 && vol <= 25;
      if (tierFilter === 'heavy') return vol > 25;
      return true;
    });

    return filteredVolumes.map((volumeGb) => {
      const byCarrier: Record<MobileNetwork, DataBundle | null> = {
        MTN: products.find((p) => p.network === 'MTN' && p.volumeGb === volumeGb) ?? null,
        Telecel: products.find((p) => p.network === 'Telecel' && p.volumeGb === volumeGb) ?? null,
        AT: products.find((p) => p.network === 'AT' && p.volumeGb === volumeGb) ?? null
      };

      const purchasablePrices = CARRIERS.map((net) => {
        const item = byCarrier[net];
        if (!item || !item.inStock || !isNetworkActive(net)) return null;
        return { network: net, priceGhs: item.priceGhs };
      }).filter((x): x is { network: MobileNetwork; priceGhs: number } => x !== null);

      const minPrice = purchasablePrices.length > 0 ? Math.min(...purchasablePrices.map((x) => x.priceGhs)) : null;

      return {
        volumeGb,
        byCarrier,
        minPrice
      };
    });
  }, [products, tierFilter, networkStatus]);

  if (products.length === 0) return null;

  const getCarrierBadgeClasses = (net: MobileNetwork) => {
    if (net === 'MTN') return 'bg-yellow-400 text-slate-950';
    if (net === 'Telecel') return 'bg-rose-600 text-white';
    return 'bg-sky-600 text-white';
  };

  const getCarrierShortLabel = (net: MobileNetwork) => {
    if (net === 'MTN') return 'MTN';
    if (net === 'Telecel') return 'TEL';
    return 'AT';
  };

  return (
    <div className="rounded-2xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      {/* Header Bar */}
      <div className="p-6 sm:p-7 pb-5 border-b border-sky-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-cyan-400 mb-1">
            <Scale className="w-3.5 h-3.5" />
            <span>Budget Stretcher &amp; Carrier Rate Matrix</span>
          </div>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white tracking-tight">
            {activeTab === 'budget'
              ? 'Find the Largest Single Bundle Within Your Budget'
              : 'Side-by-Side Live Wholesale Pricing per Carrier'}
          </h2>
        </div>

        {/* Mode Switcher */}
        <div
          role="group"
          aria-label="Rate comparison mode"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4FAFC] dark:bg-slate-800 border border-sky-200/70 dark:border-slate-700 self-start md:self-auto"
        >
          {(
            [
              { id: 'budget', label: 'By Budget (GH₵)', Icon: Wallet },
              { id: 'matrix', label: 'Carrier Matrix', Icon: Scale }
            ] as const
          ).map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="comparator-mode-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#0B4F6C] dark:bg-sky-600 shadow-xs"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'budget' ? (
          <motion.div
            key="tab-budget"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="p-6 sm:p-7 space-y-6"
          >
            {/* Budget Controls */}
            <div className="p-4 sm:p-5 rounded-xl bg-[#F4FAFC] dark:bg-slate-950/60 border border-sky-200/70 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <label
                    htmlFor="budget-ghs-input"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200 block"
                  >
                    Enter your data budget (GH₵)
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400 shrink-0" />
                    <span>Matches one single bundle per number so your order processes cleanly on the carrier network.</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 dark:text-slate-400">
                      GH₵
                    </span>
                    <input
                      id="budget-ghs-input"
                      type="number"
                      min={1}
                      max={2000}
                      step={1}
                      value={budgetGhs || ''}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setBudgetGhs(Number.isFinite(val) ? Math.max(0, Math.min(2000, val)) : 0);
                      }}
                      className="w-28 pl-11 pr-3 py-2 text-sm font-display font-bold tabular-nums rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                <input
                  aria-label="Budget slider in Ghana Cedis"
                  type="range"
                  min={5}
                  max={350}
                  step={5}
                  value={Math.min(350, Math.max(5, budgetGhs || 5))}
                  onChange={(e) => setBudgetGhs(Number(e.target.value))}
                  className="flex-1 h-2 rounded-lg appearance-none cursor-pointer bg-sky-100 dark:bg-slate-800 accent-sky-700"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  {BUDGET_PRESETS.map((preset) => {
                    const isSelected = budgetGhs === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBudgetGhs(preset)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums border transition-colors cursor-pointer whitespace-nowrap min-h-[34px] ${
                          isSelected
                            ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-cyan-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-sky-400'
                        }`}
                      >
                        GH₵ {preset}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 3-Carrier Single-Bundle Comparison Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {budgetResults.map((res) => {
                const isWinner = overallBestCarrier === res.network;
                const best = res.bestSingle;

                return (
                  <div
                    key={res.network}
                    className={`rounded-xl border p-5 flex flex-col justify-between transition-colors ${
                      !res.active
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 opacity-75'
                        : isWinner
                        ? 'border-sky-500 bg-sky-50/40 dark:bg-slate-950/60'
                        : 'border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/30'
                    }`}
                  >
                    <div className="space-y-4">
                      {/* Carrier Title Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            data-carrier-badge="true"
                            className={`w-8 h-8 rounded-lg font-display font-bold text-xs flex items-center justify-center shrink-0 ${getCarrierBadgeClasses(
                              res.network
                            )}`}
                          >
                            {getCarrierShortLabel(res.network)}
                          </span>
                          <div>
                            <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                              {res.network} Ghana
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              ETA: {res.eta}
                            </p>
                          </div>
                        </div>

                        {!res.active ? (
                          <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            Out of Stock
                          </span>
                        ) : isWinner ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            <TrendingDown className="w-3.5 h-3.5" />
                            <span>Most Data / GH₵</span>
                          </span>
                        ) : null}
                      </div>

                      {/* Computed Single-Pack Result */}
                      {res.active && best ? (
                        <div className="space-y-3 pt-1">
                          <div className="flex items-baseline justify-between gap-3">
                            <div>
                              <div className="font-display text-3xl font-bold text-slate-950 dark:text-white tabular-nums tracking-tight">
                                {best.volumeGb} GB
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {best.name} · {best.validity}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-display text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                                GH₵ {best.priceGhs.toFixed(2)}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                GH₵ {res.singleCostPerGb.toFixed(2)} / GB
                              </div>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400">
                                Change remaining
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                GH₵ {res.leftoverGhs.toFixed(2)}
                              </span>
                            </div>

                            {res.nextTierUp && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500 dark:text-slate-400">
                                  Next tier ({res.nextTierUp.volumeGb}GB)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setBudgetGhs(Math.ceil(res.nextTierUp!.priceGhs))}
                                  className="font-mono font-semibold tabular-nums text-sky-700 dark:text-cyan-400 hover:underline cursor-pointer"
                                >
                                  +GH₵ {res.nextTierDeltaGhs.toFixed(2)}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="py-5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
                          {!res.active
                            ? `${res.network} packages are currently paused by operations.`
                            : res.lowestAvailable
                            ? `Smallest ${res.network} bundle starts at GH₵ ${res.lowestAvailable.priceGhs.toFixed(
                                2
                              )} (${res.lowestAvailable.volumeGb}GB). Increase budget to unlock.`
                            : `No bundles currently configured for ${res.network}.`}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                      {res.active && best ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onSelectBundle(best)}
                            className="flex-1 py-2.5 px-3.5 text-xs font-semibold rounded-xl bg-sky-700 hover:bg-sky-800 text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap"
                          >
                            <span>Buy {best.volumeGb}GB</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onCreatePriceAlert(best)}
                            title={`Set price drop alert for ${best.name}`}
                            aria-label={`Set price alert for ${best.name}`}
                            className="p-2.5 rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sky-700 dark:text-cyan-400 hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors cursor-pointer min-h-[40px]"
                          >
                            <BellRing className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!res.active || !res.lowestAvailable}
                          onClick={() => {
                            if (res.active && res.lowestAvailable) {
                              setBudgetGhs(Math.ceil(res.lowestAvailable.priceGhs));
                            }
                          }}
                          className="w-full py-2.5 px-3 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer min-h-[40px]"
                        >
                          {res.active && res.lowestAvailable
                            ? `Jump to GH₵ ${Math.ceil(res.lowestAvailable.priceGhs)}`
                            : 'Currently Unavailable'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="tab-matrix"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="p-6 sm:p-7 space-y-5"
          >
            {/* Tier Filter Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any carrier rate cell below to proceed directly to instant checkout.
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Tiers' },
                    { id: 'starter', label: '1–5 GB' },
                    { id: 'power', label: '10–25 GB' },
                    { id: 'heavy', label: '30–100 GB' }
                  ] as const
                ).map((t) => {
                  const selected = tierFilter === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTierFilter(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap min-h-[34px] ${
                        selected
                          ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-sky-400'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Matrix Table */}
            <div className="overflow-x-auto rounded-xl border border-sky-200/70 dark:border-slate-800">
              <table className="w-full text-left border-collapse min-w-[560px]">
                <thead>
                  <tr className="bg-[#F4FAFC] dark:bg-slate-950/70 border-b border-sky-200/70 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Bundle Size</th>
                    {CARRIERS.map((net) => (
                      <th key={net} className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span
                            data-carrier-badge="true"
                            className={`w-5 h-5 rounded text-[9px] font-bold flex items-center justify-center ${getCarrierBadgeClasses(
                              net
                            )}`}
                          >
                            {getCarrierShortLabel(net)}
                          </span>
                          <span>{net}</span>
                          {!isNetworkActive(net) && (
                            <span className="text-rose-600 dark:text-rose-400 normal-case font-medium">
                              (Paused)
                            </span>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {matrixRows.map((row) => (
                    <tr
                      key={row.volumeGb}
                      className="hover:bg-sky-50/40 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-4 font-display font-bold text-slate-950 dark:text-white tabular-nums whitespace-nowrap">
                        {row.volumeGb} GB
                      </td>

                      {CARRIERS.map((net) => {
                        const item = row.byCarrier[net];
                        const netEnabled = isNetworkActive(net);
                        const available = Boolean(item && item.inStock && netEnabled);
                        const isLowest =
                          available && item && row.minPrice !== null && item.priceGhs === row.minPrice;
                        const perGb = item ? item.priceGhs / Math.max(1, item.volumeGb) : 0;

                        if (!item) {
                          return (
                            <td
                              key={net}
                              className="py-3 px-4 text-xs text-slate-400 dark:text-slate-600"
                            >
                              —
                            </td>
                          );
                        }

                        if (!available) {
                          return (
                            <td
                              key={net}
                              className="py-3 px-4 text-xs text-slate-400 dark:text-slate-500 tabular-nums"
                            >
                              <span className="line-through">GH₵ {item.priceGhs.toFixed(2)}</span>{' '}
                              <span className="text-[10px] text-rose-600 dark:text-rose-400">
                                Out of stock
                              </span>
                            </td>
                          );
                        }

                        return (
                          <td key={net} className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => onSelectBundle(item)}
                              className={`w-full text-left px-3 py-2 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-2 group ${
                                isLowest
                                  ? 'border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 hover:border-emerald-500'
                                  : 'border-transparent hover:border-sky-300 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-slate-900'
                              }`}
                            >
                              <div>
                                <div className="font-display font-bold text-sm text-slate-950 dark:text-white tabular-nums group-hover:text-sky-700 dark:group-hover:text-cyan-400 transition-colors">
                                  GH₵ {item.priceGhs.toFixed(2)}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                  GH₵ {perGb.toFixed(2)}/GB
                                </div>
                              </div>
                              {isLowest && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                                  <Check className="w-3 h-3" />
                                  <span>Lowest</span>
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
