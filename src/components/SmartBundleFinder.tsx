import React, { useMemo, useState } from 'react';
import { ArrowRight, BellRing, CheckCircle2, SlidersHorizontal, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DataBundle, MobileNetwork } from '../types';

interface SmartBundleFinderProps {
  products: DataBundle[];
  networkStatus: {
    mtnEnabled: boolean;
    telecelEnabled: boolean;
    atEnabled: boolean;
  };
  onSelectBundle: (bundle: DataBundle) => void;
  onCreatePriceAlert: (bundle: DataBundle) => void;
}

type UsagePresetId = 'social' | 'work' | 'streaming' | 'hotspot';

interface UsagePreset {
  id: UsagePresetId;
  label: string;
  targetGb: number;
  summary: string;
}

const USAGE_PRESETS: UsagePreset[] = [
  {
    id: 'social',
    label: 'WhatsApp & Social',
    targetGb: 2,
    summary: 'Ideal for daily messaging, voice notes, TikTok clips, and light browsing.'
  },
  {
    id: 'work',
    label: 'Remote Work & Study',
    targetGb: 10,
    summary: 'Built for Zoom/Meet video calls, cloud docs, research, and email all month.'
  },
  {
    id: 'streaming',
    label: 'HD Video & Music',
    targetGb: 20,
    summary: 'Smooth YouTube, Netflix mobile streaming, podcasts, and social reels.'
  },
  {
    id: 'hotspot',
    label: 'Laptop Hotspot & Heavy',
    targetGb: 50,
    summary: 'High-capacity data for multi-device tethering, large downloads, and teams.'
  }
];

const STANDARD_RETAIL_GHS_PER_GB = 7.0;

export const SmartBundleFinder: React.FC<SmartBundleFinderProps> = ({
  products,
  networkStatus,
  onSelectBundle,
  onCreatePriceAlert
}) => {
  const [preferredNetwork, setPreferredNetwork] = useState<MobileNetwork | 'BEST'>('BEST');
  const [targetGb, setTargetGb] = useState<number>(10);
  const [activePreset, setActivePreset] = useState<UsagePresetId>('work');

  const isNetworkActive = (net: MobileNetwork) => {
    if (net === 'MTN') return networkStatus.mtnEnabled;
    if (net === 'Telecel') return networkStatus.telecelEnabled;
    return networkStatus.atEnabled;
  };

  const availableVolumes = useMemo(() => {
    const vols = Array.from(new Set(products.map(p => p.volumeGb))).sort((a, b) => a - b);
    return vols.length > 0 ? vols : [1, 2, 5, 10, 15, 20, 25, 50, 100];
  }, [products]);

  const minGb = availableVolumes[0] ?? 1;
  const maxGb = availableVolumes[availableVolumes.length - 1] ?? 100;

  const matchedBundle = useMemo(() => {
    const inStockPool = products.filter(p => p.inStock && isNetworkActive(p.network));
    const pool = inStockPool.length > 0 ? inStockPool : products;

    const networkPool =
      preferredNetwork === 'BEST'
        ? pool
        : pool.filter(p => p.network === preferredNetwork);

    const candidates = networkPool.length > 0 ? networkPool : pool;
    if (candidates.length === 0) return null;

    // Pick closest volume, preferring >= targetGb when tie-breaking, then lowest price
    return [...candidates].sort((a, b) => {
      const diffA = Math.abs(a.volumeGb - targetGb);
      const diffB = Math.abs(b.volumeGb - targetGb);
      if (diffA !== diffB) return diffA - diffB;
      if (a.volumeGb !== b.volumeGb) return b.volumeGb - a.volumeGb;
      return a.priceGhs - b.priceGhs;
    })[0];
  }, [products, preferredNetwork, targetGb, networkStatus]);

  const handleSelectPreset = (preset: UsagePreset) => {
    setActivePreset(preset.id);
    setTargetGb(preset.targetGb);
  };

  const handleSliderChange = (value: number) => {
    setTargetGb(value);
    const closestPreset = USAGE_PRESETS.reduce((best, curr) =>
      Math.abs(curr.targetGb - value) < Math.abs(best.targetGb - value) ? curr : best
    );
    setActivePreset(closestPreset.id);
  };

  if (!matchedBundle) return null;

  const perGbRate = matchedBundle.priceGhs / Math.max(1, matchedBundle.volumeGb);
  const retailBenchmark = matchedBundle.volumeGb * STANDARD_RETAIL_GHS_PER_GB;
  const estimatedSavings = Math.max(0, retailBenchmark - matchedBundle.priceGhs);
  const etaText =
    matchedBundle.network === 'MTN'
      ? '1-4 hours'
      : matchedBundle.network === 'Telecel'
      ? '~10 mins'
      : '5 mins';

  const hdVideoHours = Math.round(matchedBundle.volumeGb * 1.4);
  const zoomCallHours = Math.round(matchedBundle.volumeGb * 2.2);
  const musicHours = Math.round(matchedBundle.volumeGb * 18);

  const networkDotColor =
    matchedBundle.network === 'MTN'
      ? 'bg-yellow-400'
      : matchedBundle.network === 'Telecel'
      ? 'bg-rose-600'
      : 'bg-sky-600';

  return (
    <div className="rounded-2xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Interactive Usage & Volume Planner */}
        <div className="lg:col-span-7 p-6 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-cyan-400 mb-1">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Smart Bundle Planner</span>
              </div>
              <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white tracking-tight">
                Match Your Data to What You Actually Use
              </h2>
            </div>

            {/* Segmented Network Preference */}
            <div
              role="group"
              aria-label="Preferred carrier network"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4FAFC] dark:bg-slate-800 border border-sky-200/70 dark:border-slate-700 self-start sm:self-auto"
            >
              {(
                [
                  { id: 'BEST', label: 'Best Fit' },
                  { id: 'MTN', label: 'MTN' },
                  { id: 'Telecel', label: 'Telecel' },
                  { id: 'AT', label: 'AT' }
                ] as const
              ).map((opt) => {
                const isActive = preferredNetwork === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreferredNetwork(opt.id)}
                    className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="planner-network-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[#0B4F6C] dark:bg-sky-600 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Usage Lifestyle Presets */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Choose a typical usage profile
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {USAGE_PRESETS.map((preset) => {
                const selected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer min-h-[44px] ${
                      selected
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-cyan-200 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                    }`}
                  >
                    <span className="text-xs block truncate">{preset.label}</span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      ~{preset.targetGb} GB
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Volume Slider */}
          <div className="space-y-3 pt-1">
            <div className="flex items-baseline justify-between">
              <label
                htmlFor="bundle-volume-slider"
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Target data capacity
              </label>
              <span className="font-display text-lg font-bold tabular-nums text-sky-700 dark:text-cyan-400">
                {targetGb} GB
              </span>
            </div>

            <input
              id="bundle-volume-slider"
              type="range"
              min={minGb}
              max={maxGb}
              step={1}
              value={targetGb}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
              className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-sky-100 dark:bg-slate-800 accent-sky-700"
            />

            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
              <span>{minGb} GB</span>
              <span>25 GB</span>
              <span>50 GB</span>
              <span>{maxGb} GB</span>
            </div>
          </div>

          {/* Real-World Capacity Breakdown (unboxed hairline strip) */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-4">
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                HD Streaming
              </span>
              <span className="font-display text-sm font-bold tabular-nums text-slate-950 dark:text-white">
                ~{hdVideoHours} hrs
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Video Calls
              </span>
              <span className="font-display text-sm font-bold tabular-nums text-slate-950 dark:text-white">
                ~{zoomCallHours} hrs
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Music &amp; Audio
              </span>
              <span className="font-display text-sm font-bold tabular-nums text-slate-950 dark:text-white">
                ~{musicHours} hrs
              </span>
            </div>
          </div>
        </div>

        {/* Right: Matched Live Bundle Spotlight */}
        <div className="lg:col-span-5 p-6 sm:p-7 bg-[#F4FAFC] dark:bg-slate-950/60 border-t lg:border-t-0 lg:border-l border-sky-200/70 dark:border-slate-800 flex flex-col justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={matchedBundle.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              {/* Unboxed Carrier Metadata Header */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                  <span data-carrier-badge="true" className={`w-2.5 h-2.5 rounded-full shrink-0 ${networkDotColor}`} />
                  <span>{matchedBundle.network} Ghana</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-slate-400 font-normal">{matchedBundle.validity}</span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-cyan-400 whitespace-nowrap shrink-0">
                  <Zap className="w-3 h-3" />
                  <span>Best Match</span>
                </span>
              </div>

              {/* Volume & Price */}
              <div className="flex items-baseline justify-between gap-4 pt-1">
                <div>
                  <h3 className="font-display text-3xl font-bold text-slate-950 dark:text-white tracking-tight tabular-nums">
                    {matchedBundle.volumeGb} GB
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {matchedBundle.name}
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                    GH₵ {matchedBundle.priceGhs.toFixed(2)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    GH₵ {perGbRate.toFixed(2)} / GB
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {matchedBundle.description}
              </p>

              {/* Savings & Delivery Details */}
              <div className="pt-3 border-t border-sky-200/70 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Estimated wholesale savings</span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    ~GH₵ {estimatedSavings.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Dispatch ETA</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">{etaText}</span>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Primary & Secondary Actions */}
          <div className="pt-5 mt-5 border-t border-sky-200/70 dark:border-slate-800 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSelectBundle(matchedBundle)}
              disabled={!matchedBundle.inStock || !isNetworkActive(matchedBundle.network)}
              className="flex-1 py-2.5 px-4 text-xs font-semibold rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer min-h-[42px]"
            >
              <span>Buy {matchedBundle.volumeGb}GB Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onCreatePriceAlert(matchedBundle)}
              title="Set a price drop alert for this bundle"
              aria-label={`Set price alert for ${matchedBundle.name}`}
              className="px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sky-700 dark:text-cyan-400 hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 text-xs font-semibold min-h-[42px]"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Alert</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
