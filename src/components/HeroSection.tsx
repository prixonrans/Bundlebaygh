import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Layers,
  Package,
  CheckCircle2,
  PauseCircle,
  ArrowRight,
  UserCheck,
  Loader2,
  Wifi,
  Wallet,
  Plus
} from 'lucide-react';
import { BundleBayLogo } from './BundleBayLogo';
import { motion, AnimatePresence } from 'motion/react';
import { MobileNetwork, MomoLookupResult } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  detectGhanaNetworkFast,
  fetchMomoNameFast,
  getCachedMomoName,
  normalizeGhana10Digit
} from '../lib/momoLookup';
import { AppView } from './Navbar';

interface HeroSectionProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedNetwork: MobileNetwork | 'ALL';
  onSelectNetwork: (network: MobileNetwork | 'ALL', openCatalogue?: boolean) => void;
  onExploreClick: () => void;
  networkStatus?: {
    mtnEnabled: boolean;
    telecelEnabled: boolean;
    atEnabled: boolean;
  };
  onOpenBulkPurchase?: () => void;
  onOpenVerifyNumber?: () => void;
  onOpenAIAssistant?: () => void;
  onOpenWallet?: () => void;
  onOpenAuth?: () => void;
  onNavigate?: (view: AppView) => void;
  onTrackOrder?: (orderId: string) => void;
  onQuickBuyPhone?: (phone: string, network: MobileNetwork) => void;
}

function getGhanaGreeting(): { local: string; english: string } {
  const hour = new Date().getHours();
  if (hour < 12) return { local: 'Mema wo akye', english: 'Good morning' };
  if (hour < 17) return { local: 'Mema wo aha', english: 'Good afternoon' };
  return { local: 'Mema wo adwo', english: 'Good evening' };
}

const HERO_BUBBLES = [
  { left: '4%', bottom: '-12px', size: 16, duration: '7.2s', delay: '0s', drift: '12px' },
  { left: '14%', bottom: '8px', size: 10, duration: '5.6s', delay: '1.1s', drift: '-10px' },
  { left: '26%', bottom: '-6px', size: 22, duration: '8.2s', delay: '0.4s', drift: '16px' },
  { left: '39%', bottom: '4px', size: 12, duration: '6.4s', delay: '2.0s', drift: '-12px' },
  { left: '52%', bottom: '-10px', size: 18, duration: '7.6s', delay: '0.8s', drift: '14px' },
  { left: '68%', bottom: '6px', size: 11, duration: '5.9s', delay: '1.6s', drift: '-8px' },
  { left: '84%', bottom: '-8px', size: 20, duration: '8.0s', delay: '0.3s', drift: '-14px' }
];

const WALLET_BUBBLES = [
  { left: '12%', bottom: '-10px', size: 12, duration: '5.8s', delay: '0.2s', drift: '8px' },
  { left: '42%', bottom: '-14px', size: 16, duration: '7.1s', delay: '1.3s', drift: '-10px' },
  { left: '72%', bottom: '-8px', size: 10, duration: '5.2s', delay: '0.6s', drift: '9px' },
  { left: '88%', bottom: '-12px', size: 18, duration: '6.8s', delay: '1.9s', drift: '-8px' }
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  searchQuery,
  onSearchChange,
  onSelectNetwork,
  onExploreClick,
  networkStatus = { mtnEnabled: true, telecelEnabled: true, atEnabled: true },
  onOpenBulkPurchase,
  onOpenVerifyNumber,
  onOpenAIAssistant,
  onOpenWallet,
  onOpenAuth,
  onNavigate,
  onTrackOrder,
  onQuickBuyPhone
}) => {
  const { user, isAuthenticated, walletBalanceGhs, walletLoading } = useAuth();
  const greeting = useMemo(() => getGhanaGreeting(), []);
  const firstName = useMemo(() => {
    const raw = user?.displayName?.trim();
    if (!raw) return '';
    return raw.split(/\s+/)[0];
  }, [user?.displayName]);

  const trimmedQuery = searchQuery.trim();
  const normalizedPhone = useMemo(() => normalizeGhana10Digit(trimmedQuery), [trimmedQuery]);
  const detectedPhoneNetwork = useMemo(
    () => (normalizedPhone ? detectGhanaNetworkFast(normalizedPhone) : 'Unknown'),
    [normalizedPhone]
  );
  const looksLikeOrderId = useMemo(
    () => /^BB-[A-Z0-9-]+$/i.test(trimmedQuery) && trimmedQuery.length >= 6,
    [trimmedQuery]
  );

  const [momoLookup, setMomoLookup] = useState<MomoLookupResult | null>(null);
  const [momoLoading, setMomoLoading] = useState(false);

  useEffect(() => {
    if (!normalizedPhone) {
      setMomoLookup(null);
      setMomoLoading(false);
      return;
    }

    const netPref = detectedPhoneNetwork !== 'Unknown' ? detectedPhoneNetwork : undefined;
    const cached = getCachedMomoName(normalizedPhone, netPref);
    if (cached) {
      setMomoLookup(cached);
      setMomoLoading(false);
      return;
    }

    let cancelled = false;
    setMomoLoading(true);
    fetchMomoNameFast(normalizedPhone, netPref).then((res) => {
      if (cancelled) return;
      setMomoLookup(res);
      setMomoLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [normalizedPhone, detectedPhoneNetwork]);

  const carrierStatusItems: Array<{
    network: MobileNetwork;
    short: string;
    eta: string;
    enabled: boolean;
    badgeBg: string;
  }> = [
    {
      network: 'MTN',
      short: 'MTN',
      eta: '1–4h',
      enabled: networkStatus.mtnEnabled,
      badgeBg: 'bg-yellow-400 text-slate-950'
    },
    {
      network: 'Telecel',
      short: 'TEL',
      eta: '~10m',
      enabled: networkStatus.telecelEnabled,
      badgeBg: 'bg-rose-600 text-white'
    },
    {
      network: 'AT',
      short: 'AT',
      eta: '5m',
      enabled: networkStatus.atEnabled,
      badgeBg: 'bg-sky-500 text-white'
    }
  ];

  return (
    <section className="relative overflow-hidden pt-7 pb-12 sm:pt-9 sm:pb-14 border-b border-slate-200/80 dark:border-slate-800/80 bg-gradient-to-b from-sky-500/[0.08] via-cyan-500/[0.03] to-transparent dark:from-sky-950/40">
      {/* Ambient Floating Storefront Bubbles */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {HERO_BUBBLES.map((b, idx) => (
          <span
            key={idx}
            className="bb-bubble-hero"
            style={
              {
                left: b.left,
                bottom: b.bottom,
                width: `${b.size}px`,
                height: `${b.size}px`,
                '--bubble-duration': b.duration,
                '--bubble-delay': b.delay,
                '--bubble-drift': b.drift
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Animated Layered Coastal Wave Horizon */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-14 sm:h-16 overflow-hidden">
        <svg
          className="absolute bottom-0 left-0 w-[200%] h-full text-sky-400/[0.12] dark:text-cyan-400/[0.07] bb-wave-slow"
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
        >
          <path
            fill="currentColor"
            d="M0,42 C240,78 480,6 720,42 C960,78 1200,6 1440,42 L1440,80 L0,80 Z"
          />
        </svg>
        <svg
          className="absolute bottom-0 left-0 w-[200%] h-full text-[#F4FAFC]/80 dark:text-slate-950/75 bb-wave-fast"
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
        >
          <path
            fill="currentColor"
            d="M0,56 C240,22 480,76 720,46 C960,18 1200,72 1440,56 L1440,80 L0,80 Z"
          />
        </svg>
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
          {/* Left 7 Cols: Editorial Headline + Smart Omni-Lookup + Primary Actions */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 flex flex-col justify-between space-y-6"
          >
            <div className="space-y-3">
              <p className="font-mono text-[11px] sm:text-xs font-semibold tracking-wide text-sky-700 dark:text-cyan-400">
                {greeting.local}
                {firstName ? `, ${firstName}` : ''} · {greeting.english} from BundleBayGH
              </p>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.1rem] font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.06]">
                Wholesale Mobile Data,{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#0B4F6C] via-sky-600 to-cyan-500 dark:from-cyan-300 dark:via-sky-400 dark:to-teal-300">
                  Built for Ghana.
                </span>
              </h1>

              <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed font-medium">
                Non-expiry MTN, Telecel, and AT bundles with instant SIM MoMo name lookup, bulk dispatch, and live Paystack checkout.
              </p>
            </div>

            {/* Smart Omni-Input (Bundle Search + Instant MoMo SIM Lookup + Order ID Jump) */}
            <div className="space-y-2.5">
              <div className="relative flex items-center group">
                <Search className="w-4 h-4 sm:w-5 sm:h-5 absolute left-4 text-slate-400 group-focus-within:text-sky-600 transition-colors pointer-events-none" />
                <input
                  id="hero-omni-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder='Search "10GB MTN", paste Order ID "BB-...", or enter a 10-digit MoMo number...'
                  aria-label="Search bundles, verify a 10-digit Ghana mobile number, or enter a BundleBay order ID"
                  className="w-full pl-11 sm:pl-12 pr-20 py-3.5 text-xs sm:text-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 shadow-xs focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition-all"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="absolute right-3.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-block absolute right-3.5 font-mono text-[11px] px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400 pointer-events-none">
                    /
                  </kbd>
                )}
              </div>

              <AnimatePresence>
                {looksLikeOrderId && onTrackOrder && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="px-4 py-2.5 rounded-xl border border-sky-200 dark:border-cyan-800/70 bg-sky-50/90 dark:bg-sky-950/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                      <Package className="w-4 h-4 text-sky-700 dark:text-cyan-400 shrink-0" />
                      <span>
                        Order ID: <strong className="font-mono">{trimmedQuery.toUpperCase()}</strong>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onTrackOrder(trimmedQuery.toUpperCase())}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold cursor-pointer"
                    >
                      <span>Track Order</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )}

                {normalizedPhone && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        data-carrier-badge="true"
                        className={`px-2 py-0.5 rounded-md font-bold shrink-0 ${
                          detectedPhoneNetwork === 'MTN'
                            ? 'bg-yellow-400 text-slate-950'
                            : detectedPhoneNetwork === 'Telecel'
                            ? 'bg-rose-600 text-white'
                            : detectedPhoneNetwork === 'AT'
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-700 text-white'
                        }`}
                      >
                        {detectedPhoneNetwork}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-mono font-semibold text-slate-950 dark:text-white">{normalizedPhone}</span>
                        {momoLoading ? (
                          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Checking SIM name...
                          </span>
                        ) : momoLookup?.status === 'registered' && momoLookup.registeredName ? (
                          <span className="text-emerald-800 dark:text-emerald-300 font-bold truncate">
                            · {momoLookup.registeredName}
                          </span>
                        ) : momoLookup?.status === 'not_registered' ? (
                          <span className="text-amber-800 dark:text-amber-300 font-medium">
                            · Not registered with MoMo (checkout allowed)
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {onQuickBuyPhone && detectedPhoneNetwork !== 'Unknown' && (
                      <button
                        type="button"
                        onClick={() => {
                          onQuickBuyPhone(normalizedPhone, detectedPhoneNetwork);
                          onSearchChange('');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Buy {detectedPhoneNetwork}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Clean Primary & Secondary Action Row */}
            <div className="flex flex-wrap items-center gap-2.5">
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.14 }}
                type="button"
                onClick={onExploreClick}
                className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-semibold shadow-sm shadow-sky-700/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wifi className="w-4 h-4" />
                <span>Browse Bundles</span>
              </motion.button>

              {onOpenBulkPurchase && (
                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  type="button"
                  onClick={onOpenBulkPurchase}
                  className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Layers className="w-4 h-4 text-sky-700 dark:text-cyan-400" />
                  <span>Bulk Order</span>
                </motion.button>
              )}

              {onOpenVerifyNumber && (
                <button
                  type="button"
                  onClick={onOpenVerifyNumber}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-cyan-400 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Verify SIM</span>
                </button>
              )}

              {onOpenAIAssistant && (
                <button
                  type="button"
                  onClick={onOpenAIAssistant}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-xl text-sky-700 dark:text-cyan-400 hover:bg-sky-50 dark:hover:bg-slate-900 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BundleBayLogo size="xs" />
                  <span>Ask Assistant</span>
                </button>
              )}
            </div>
          </motion.div>

          {/* Right 5 Cols: Signature Obsidian-Teal Wallet & Live Carrier Dispatch Panel */}
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.32, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex"
          >
            <div className="relative w-full rounded-3xl bg-gradient-to-br from-[#062634] via-[#0B4F6C] to-[#0E7490] text-white p-6 sm:p-7 shadow-xl shadow-sky-950/20 border border-white/15 flex flex-col justify-between gap-6 overflow-hidden">
              {/* Subtle Architectural Specular Sheen + Floating Ocean Bubbles */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-cyan-300/15 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/12 to-transparent bb-card-sheen"
              />
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {WALLET_BUBBLES.map((wb, idx) => (
                  <span
                    key={idx}
                    className="bb-bubble-card"
                    style={
                      {
                        left: wb.left,
                        bottom: wb.bottom,
                        width: `${wb.size}px`,
                        height: `${wb.size}px`,
                        '--bubble-duration': wb.duration,
                        '--bubble-delay': wb.delay,
                        '--bubble-drift': wb.drift
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>

              {/* Wallet Section */}
              {onOpenWallet && (
                <div className="relative z-10 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-cyan-200">
                      <Wallet className="w-4 h-4 text-cyan-300" />
                      <span>{isAuthenticated ? 'Wallet Balance' : 'Member Wallet'}</span>
                    </span>
                    <span className="text-[11px] font-medium text-cyan-100/75">
                      Zero checkout fee
                    </span>
                  </div>

                  {isAuthenticated ? (
                    <div className="space-y-1">
                      <div className="font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
                        {walletLoading ? 'Syncing...' : `GH₵ ${walletBalanceGhs.toFixed(2)}`}
                      </div>
                      <p className="text-xs text-sky-100/75 truncate">
                        {user?.email} · Instant top-ups (+4% Paystack fee)
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                        Top Up &amp; Pay in 1 Tap
                      </div>
                      <p className="text-xs text-sky-100/80 leading-relaxed">
                        Sign in to hold a persistent GH₵ wallet funded via Paystack MoMo or Card.
                      </p>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 pt-1">
                    {isAuthenticated ? (
                      <>
                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.97 }}
                          type="button"
                          onClick={onOpenWallet}
                          className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-white text-[#073B4C] hover:bg-cyan-50 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs flex-1 sm:flex-initial"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Top Up Wallet</span>
                        </motion.button>
                        {onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate('profile')}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>History</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <motion.button
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() => onOpenAuth?.()}
                        className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-white text-[#073B4C] hover:bg-cyan-50 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Sign In for Wallet</span>
                      </motion.button>
                    )}
                  </div>
                </div>
              )}

              {/* Bottom Hairline Live Carrier Dispatch Strip */}
              <div className="relative z-10 pt-4 border-t border-white/15 space-y-2.5">
                <p className="text-[11px] font-medium text-cyan-100/75">
                  Live Carrier Dispatch — tap to open bundles
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {carrierStatusItems.map((item) => (
                    <motion.button
                      key={item.network}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => onSelectNetwork(item.network, true)}
                      className="p-2.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-left transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          data-carrier-badge="true"
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${item.badgeBg}`}
                        >
                          {item.short}
                        </span>
                        {item.enabled ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        ) : (
                          <PauseCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-white/95 tabular-nums truncate">
                        {item.enabled ? item.eta : 'Paused'}
                      </p>
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
