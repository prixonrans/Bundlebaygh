import React, { useMemo, useState } from 'react';
import {
  Wifi,
  AlertCircle,
  Flame,
  ArrowRight,
  ArrowLeft,
  BellRing,
  Users,
  ExternalLink,
  SlidersHorizontal,
  Layers,
  ChevronRight,
  Tag,
  Copy,
  Check,
  ArrowUpDown,
  BarChart3,
  MessageCircle,
  Scale,
  X,
  Trophy,
  Share2,
  Store
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DataBundle, MobileNetwork, OrderRecord, PublicPromoSummary } from '../types';
import { AppView } from './Navbar';
import { SmartBundleFinder } from './SmartBundleFinder';
import { BundleActivityAnalytics } from './BundleActivityAnalytics';
import { DeliveryTruckTrack } from './DeliveryTruckTrack';
import { WhatsAppRolloutLauncher } from './WhatsAppRolloutLauncher';
import { ReferralProgramCard } from './ReferralProgramCard';
import { SmoothNumber } from './SmoothNumber';
import { useAuth } from '../context/AuthContext';
import { fetchMyReferrals } from '../lib/referrals';

interface MarketplaceCatalogueProps {
  products: DataBundle[];
  selectedNetwork: MobileNetwork | 'ALL';
  onSelectNetwork: (network: MobileNetwork | 'ALL') => void;
  searchQuery: string;
  bundlesOpen: boolean;
  onSetBundlesOpen: (open: boolean) => void;
  onSelectBundle: (bundle: DataBundle) => void;
  onCreatePriceAlert: (bundle: DataBundle) => void;
  onOpenVerifyNumber: () => void;
  onOpenBulkPurchase: () => void;
  onOpenContacts: () => void;
  onOpenChatAdmin?: () => void;
  onOpenAuth?: () => void;
  onOpenReferrals?: () => void;
  onNavigate: (view: AppView) => void;
  networkStatus: {
    mtnEnabled: boolean;
    telecelEnabled: boolean;
    atEnabled: boolean;
  };
  speedNotices?: {
    network: MobileNetwork;
    headline: string;
    subtext: string;
    speedEta: string;
    enabled: boolean;
  }[];
  promosVisible?: boolean;
  promoBannerHeadline?: string;
  activePublicPromos?: PublicPromoSummary[];
  ordersCount: number;
  orders?: OrderRecord[];
  onReorder?: (order: OrderRecord) => void;
  onTrackOrder?: (orderId: string) => void;
  onQuickBuyPhone?: (phone: string, network: MobileNetwork) => void;
}

type HubTab = 'bundles' | 'planner' | 'activity';

export const MarketplaceCatalogue: React.FC<MarketplaceCatalogueProps> = ({
  products,
  selectedNetwork,
  onSelectNetwork,
  searchQuery,
  bundlesOpen,
  onSetBundlesOpen,
  onSelectBundle,
  onCreatePriceAlert,
  onOpenVerifyNumber,
  onOpenBulkPurchase,
  onOpenContacts,
  onOpenChatAdmin,
  onOpenAuth,
  onOpenReferrals,
  onNavigate,
  networkStatus,
  promosVisible = false,
  promoBannerHeadline = '',
  activePublicPromos = [],
  ordersCount,
  orders = [],
  onReorder,
  onTrackOrder,
  onQuickBuyPhone
}) => {
  const { user, isAuthenticated } = useAuth();
  const [hubTab, setHubTab] = useState<HubTab>('bundles');
  const [filterValidity, setFilterValidity] = useState<'all' | 'non-expiry' | '30-days'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'volume-desc' | 'value-asc'>('default');
  const [copiedPromoCode, setCopiedPromoCode] = useState<string | null>(null);
  const [compareBundleIds, setCompareBundleIds] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [myReferralCode, setMyReferralCode] = useState<string>('');
  const [copiedShareBundleId, setCopiedShareBundleId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<{
    bundleLabel: string;
    shareUrl: string;
    whatsappUrl: string;
    hasReferral: boolean;
  } | null>(null);
  const [simWeeklyOrders, setSimWeeklyOrders] = useState<number>(25);
  const [simMarkupGhs, setSimMarkupGhs] = useState<number>(1.5);

  React.useEffect(() => {
    let active = true;
    if (!isAuthenticated || !user?.uid) {
      setMyReferralCode('');
      return;
    }
    fetchMyReferrals()
      .then((res) => {
        if (active && res?.referralCode) {
          setMyReferralCode(res.referralCode);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.uid]);

  const handleShareBundle = (bundle: DataBundle) => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();
    params.set('bundle', bundle.id);
    if (myReferralCode) {
      params.set('ref', myReferralCode);
    }
    const shareUrl = `${window.location.origin}/?${params.toString()}`;
    const bundleLabel = `${bundle.network} ${bundle.volumeGb} GB (GH₵ ${bundle.priceGhs.toFixed(2)})`;
    const waMessage = myReferralCode
      ? `Check out ${bundleLabel} on BundleBayGH — direct non-expiry data! Order here (${myReferralCode}): ${shareUrl}`
      : `Check out ${bundleLabel} on BundleBayGH — direct non-expiry data! Order here: ${shareUrl}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopiedShareBundleId(bundle.id);
    setTimeout(() => {
      setCopiedShareBundleId((prev) => (prev === bundle.id ? null : prev));
    }, 2200);

    setShareToast({
      bundleLabel,
      shareUrl,
      whatsappUrl,
      hasReferral: Boolean(myReferralCode)
    });
    setTimeout(() => {
      setShareToast((prev) => (prev?.shareUrl === shareUrl ? null : prev));
    }, 5500);
  };

  const monthlyEstimatedProfitGhs = simWeeklyOrders * simMarkupGhs * 4;
  const weeklyEstimatedProfitGhs = simWeeklyOrders * simMarkupGhs;

  const toggleCompareBundle = (bundleId: string) => {
    setCompareBundleIds((prev) => {
      if (prev.includes(bundleId)) {
        const next = prev.filter((id) => id !== bundleId);
        if (next.length === 0) setIsCompareOpen(false);
        return next;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), bundleId];
      }
      return [...prev, bundleId];
    });
  };

  const compareBundles = useMemo(() => {
    return compareBundleIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is DataBundle => Boolean(p));
  }, [compareBundleIds, products]);

  const bestValueBundleId = useMemo(() => {
    if (compareBundles.length === 0) return null;
    return compareBundles.reduce((best, item) => {
      const bestRate = best.volumeGb > 0 ? best.priceGhs / best.volumeGb : best.priceGhs;
      const itemRate = item.volumeGb > 0 ? item.priceGhs / item.volumeGb : item.priceGhs;
      return itemRate < bestRate ? item : best;
    }).id;
  }, [compareBundles]);

  const handleCopyPromo = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedPromoCode(code);
    setTimeout(() => {
      setCopiedPromoCode((prev) => (prev === code ? null : prev));
    }, 2000);
  };

  const isSearching = searchQuery.trim().length > 0;
  const showCatalogueGrid = bundlesOpen || isSearching;

  const isNetworkDisabled = (net: MobileNetwork) => {
    if (net === 'MTN' && !networkStatus.mtnEnabled) return true;
    if (net === 'Telecel' && !networkStatus.telecelEnabled) return true;
    if (net === 'AT' && !networkStatus.atEnabled) return true;
    return false;
  };

  const filtered = useMemo(() => {
    return products.filter((bundle) => {
      if (selectedNetwork !== 'ALL' && bundle.network !== selectedNetwork) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = bundle.name.toLowerCase().includes(q);
        const matchNetwork = bundle.network.toLowerCase().includes(q);
        const matchSize = `${bundle.volumeGb}gb`.includes(q) || `${bundle.volumeGb} gb`.includes(q);
        const matchDesc = bundle.description.toLowerCase().includes(q);
        if (!matchName && !matchNetwork && !matchSize && !matchDesc) {
          return false;
        }
      }

      if (
        filterValidity === 'non-expiry' &&
        !bundle.validity.toLowerCase().includes('non-expiry') &&
        !bundle.validity.toLowerCase().includes('flexi') &&
        !bundle.validity.toLowerCase().includes('no expiry')
      ) {
        return false;
      }
      if (filterValidity === '30-days' && !bundle.validity.toLowerCase().includes('30')) {
        return false;
      }

      return true;
    });
  }, [products, selectedNetwork, searchQuery, filterValidity]);

  const sortedFiltered = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortBy === 'price-asc') return a.priceGhs - b.priceGhs;
      if (sortBy === 'volume-desc') return b.volumeGb - a.volumeGb;
      if (sortBy === 'value-asc') {
        const rateA = a.volumeGb > 0 ? a.priceGhs / a.volumeGb : a.priceGhs;
        const rateB = b.volumeGb > 0 ? b.priceGhs / b.volumeGb : b.priceGhs;
        return rateA - rateB;
      }
      return 0;
    });
  }, [filtered, sortBy]);

  // Balanced selection of 6 popular in-stock packages across all carriers for instant storefront checkout
  const featuredBundles = useMemo(() => {
    const inStock = products.filter((p) => p.inStock && !isNetworkDisabled(p.network));
    const popular = inStock.filter((p) => p.isPopular || p.isBestValue);
    const pool = popular.length >= 6 ? popular : inStock;
    return pool.slice(0, 6);
  }, [products, networkStatus]);

  const getCarrierSummary = (net: MobileNetwork) => {
    const items = products.filter((p) => p.network === net);
    const inStockCount = items.filter((i) => i.inStock).length;
    const lowest = items.length > 0 ? Math.min(...items.map((i) => i.priceGhs)) : 0;
    const disabled = isNetworkDisabled(net);
    const eta = net === 'MTN' ? '1–4 hours' : net === 'Telecel' ? '~10 mins' : '5 mins';
    return { count: items.length, inStockCount, lowest, disabled, eta };
  };

  const carrierCards: Array<{
    network: MobileNetwork;
    code: string;
    title: string;
    tagline: string;
    badgeClass: string;
    hoverBorder: string;
    stats: ReturnType<typeof getCarrierSummary>;
  }> = [
    {
      network: 'MTN',
      code: 'MTN',
      title: 'MTN Ghana',
      tagline: 'Flexi non-expiry packs & high-volume enterprise SIM data.',
      badgeClass: 'bg-yellow-400 text-slate-950',
      hoverBorder: 'hover:border-yellow-400/90 hover:shadow-lg hover:shadow-yellow-500/10',
      stats: getCarrierSummary('MTN')
    },
    {
      network: 'Telecel',
      code: 'TEL',
      title: 'Telecel Ghana',
      tagline: 'Rapid cash-speed dispatch for work, home, and mobile.',
      badgeClass: 'bg-rose-600 text-white',
      hoverBorder: 'hover:border-rose-500/80 hover:shadow-lg hover:shadow-rose-500/10',
      stats: getCarrierSummary('Telecel')
    },
    {
      network: 'AT',
      code: 'AT',
      title: 'AT Ghana',
      tagline: 'Big Time & iShare direct packages delivered in ~5 mins.',
      badgeClass: 'bg-sky-600 text-white',
      hoverBorder: 'hover:border-sky-500/80 hover:shadow-lg hover:shadow-sky-500/10',
      stats: getCarrierSummary('AT')
    }
  ];

  const renderBundleCard = (bundle: DataBundle, index: number) => {
    const networkDisabled = isNetworkDisabled(bundle.network);
    const canPurchase = bundle.inStock && !networkDisabled;
    const pricePerGb = bundle.volumeGb > 0 ? bundle.priceGhs / bundle.volumeGb : 0;
    const isCompared = compareBundleIds.includes(bundle.id);

    let networkColor = 'text-yellow-700 dark:text-yellow-400';
    let networkAccent = 'bg-yellow-400';
    if (bundle.network === 'Telecel') {
      networkColor = 'text-rose-600 dark:text-rose-400';
      networkAccent = 'bg-rose-600';
    } else if (bundle.network === 'AT') {
      networkColor = 'text-sky-700 dark:text-cyan-400';
      networkAccent = 'bg-sky-600';
    }

    const etaText =
      bundle.network === 'MTN'
        ? '1–4 hours'
        : bundle.network === 'Telecel'
        ? '~10 mins'
        : '5 mins';

    const cardHeadline = `${bundle.volumeGb} GB`;
    const bundleSummary = bundle.description;

    return (
      <motion.div
        key={bundle.id}
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{
          duration: 0.24,
          delay: Math.min(index * 0.025, 0.2),
          ease: [0.16, 1, 0.3, 1]
        }}
        whileHover={canPurchase ? { y: -3 } : undefined}
        whileTap={canPurchase ? { scale: 0.985 } : undefined}
        onClick={() => {
          if (canPurchase) onSelectBundle(bundle);
        }}
        role={canPurchase ? 'button' : undefined}
        tabIndex={canPurchase ? 0 : undefined}
        aria-label={
          canPurchase
            ? `Buy ${bundle.network} ${bundle.volumeGb} GB for GH₵ ${bundle.priceGhs.toFixed(2)}`
            : `${bundle.name} Out of Stock`
        }
        onKeyDown={(e) => {
          if (canPurchase && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelectBundle(bundle);
          }
        }}
        className={`relative flex flex-col justify-between p-5 rounded-2xl border transition-all duration-200 bb-surface-card ${
          isCompared
            ? 'bb-theme-border ring-2 ring-[var(--bb-500)]/20 shadow-md cursor-pointer group'
            : canPurchase
            ? 'bb-card-border bb-card-border-hover hover:shadow-lg cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bb-500)]'
            : 'bb-card-border opacity-65'
        }`}
      >
        {/* Clean Unboxed Header Line */}
        <div className="flex items-center justify-between gap-2 mb-3 text-xs">
          <span className={`font-semibold flex items-center gap-1.5 ${networkColor}`}>
            <span data-carrier-badge="true" className={`w-2 h-2 rounded-full ${networkAccent}`} />
            <span>{bundle.network}</span>
          </span>

          {!canPurchase ? (
            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
              Out of Stock
            </span>
          ) : bundle.isPopular ? (
            <span className="text-[11px] font-semibold bb-theme-text flex items-center gap-1">
              <Flame className="w-3 h-3" /> Popular
            </span>
          ) : bundle.isBestValue ? (
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Best Value
            </span>
          ) : null}
        </div>

        {/* Volume & Price */}
        <div className="space-y-1.5 mb-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-2xl font-bold font-display text-slate-950 dark:text-white tracking-tight tabular-nums">
              {cardHeadline}
            </h3>
            <div className="text-right">
              <div className="font-display text-lg font-bold tabular-nums text-slate-950 dark:text-white">
                GH₵ {bundle.priceGhs.toFixed(2)}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {bundleSummary}
          </p>
        </div>

        {/* Clean Unboxed Hairline Metadata */}
        <div className="py-2.5 my-2 border-y bb-card-border text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 tabular-nums">
          <span>{bundle.validity} · {etaText}</span>
          <span>GH₵ {pricePerGb.toFixed(2)}/GB</span>
        </div>

        {/* Live Delivery Truck Track / Stopped Driver + STOP Sign */}
        <div className="mb-3">
          <DeliveryTruckTrack
            variant="compact"
            stopped={!canPurchase}
            eta={etaText}
            network={bundle.network}
            stoppedReason={networkDisabled ? 'Network Paused' : 'Out of Stock'}
          />
        </div>

        {/* Action Row */}
        <div className="pt-2 flex items-center gap-2">
          {canPurchase ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectBundle(bundle);
              }}
              className="flex-1 min-h-[42px] py-2 px-4 text-xs font-semibold rounded-xl bb-btn-cta transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Buy {bundle.volumeGb} GB</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          ) : (
            <button
              disabled
              className="flex-1 min-h-[42px] py-2 px-4 text-xs font-medium rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed text-center"
            >
              {networkDisabled ? 'Network Paused' : 'Out of Stock'}
            </button>
          )}

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCompareBundle(bundle.id);
            }}
            aria-label={isCompared ? `Remove ${bundle.network} ${bundle.volumeGb} GB from compare` : `Compare ${bundle.network} ${bundle.volumeGb} GB`}
            aria-pressed={isCompared}
            title={isCompared ? 'Remove from comparison' : 'Compare bundle value'}
            className={`min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
              isCompared
                ? 'bb-nav-active'
                : 'bb-card-border bb-card-border-hover text-slate-600 dark:text-slate-300 hover:text-[var(--bb-accent-text)]'
            }`}
          >
            {isCompared ? <Check className="w-4 h-4" /> : <Scale className="w-4 h-4" />}
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCreatePriceAlert(bundle);
            }}
            aria-label={`Set price alert for ${bundle.network} ${bundle.volumeGb} GB`}
            title="Set price drop alert"
            className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border bb-card-border bb-card-border-hover text-slate-600 dark:text-slate-300 hover:text-[var(--bb-accent-text)] transition-colors cursor-pointer shrink-0"
          >
            <BellRing className="w-4 h-4" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleShareBundle(bundle);
            }}
            aria-label={`Share direct link for ${bundle.network} ${bundle.volumeGb} GB`}
            title={
              myReferralCode
                ? 'Copy shareable bundle + referral link'
                : 'Copy direct bundle link to share'
            }
            className={`min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
              copiedShareBundleId === bundle.id
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                : 'bb-card-border bb-card-border-hover text-slate-600 dark:text-slate-300 hover:text-[var(--bb-accent-text)]'
            }`}
          >
            {copiedShareBundleId === bundle.id ? (
              <Check className="w-4 h-4" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
          </motion.button>
        </div>
      </motion.div>
    );
  };

  return (
    <section id="storefront-hub" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-8">
      {/* Slim Admin Storefront Promo Bar (only rendered when promosVisible is enabled) */}
      {promosVisible && (activePublicPromos.length > 0 || promoBannerHeadline.trim()) && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="relative overflow-hidden px-4 py-3.5 rounded-2xl border bb-card-border bb-surface-tint flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
        >
          <span
            aria-hidden="true"
            className="bb-bubble-hero"
            style={{ left: '16%', bottom: '-12px', width: '14px', height: '14px', '--bubble-duration': '5.5s', '--bubble-delay': '0s', '--bubble-drift': '8px' } as React.CSSProperties}
          />
          <span
            aria-hidden="true"
            className="bb-bubble-hero"
            style={{ left: '74%', bottom: '-10px', width: '10px', height: '10px', '--bubble-duration': '6.5s', '--bubble-delay': '1.2s', '--bubble-drift': '-10px' } as React.CSSProperties}
          />
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bb-btn-cta flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <p className="font-display text-xs sm:text-sm font-bold text-slate-950 dark:text-white truncate">
              {promoBannerHeadline.trim() || 'Verified Storefront Promo Active at Checkout'}
            </p>
          </div>

          {activePublicPromos.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activePublicPromos.map((promo) => {
                const discountLabel =
                  promo.discountType === 'percent'
                    ? `${promo.discountValue}% OFF`
                    : `GH₵ ${Number(promo.discountValue).toFixed(2)} OFF`;
                const isCopied = copiedPromoCode === promo.code;

                return (
                  <div
                    key={promo.id}
                    className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bb-surface-card border bb-card-border text-xs"
                  >
                    <span className="font-mono font-bold text-slate-950 dark:text-white">
                      {promo.code}
                    </span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {discountLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyPromo(promo.code)}
                      aria-label={`Copy promo code ${promo.code}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bb-nav-active border text-[11px] font-semibold cursor-pointer"
                    >
                      {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{isCopied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>
      )}

      {/* Single Calm Dispatch & Safety Line (Replaces stacked multi-banner clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b bb-card-border text-xs text-slate-600 dark:text-slate-400">
        <span>
          Standard ETA: MTN 1–4h · Telecel ~10m · AT 5m · Double-check recipient SIM number before payment.
        </span>
        <button
          type="button"
          onClick={onOpenVerifyNumber}
          className="font-semibold bb-theme-text hover:underline cursor-pointer whitespace-nowrap"
        >
          Verify SIM Number →
        </button>
      </div>

      {/* Network Outage Notice (only shown if admin disabled a carrier) */}
      {(!networkStatus.mtnEnabled || !networkStatus.telecelEnabled || !networkStatus.atEnabled) && (
        <div className="px-4 py-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            <strong>Carrier Notice: </strong>
            {[
              !networkStatus.mtnEnabled ? 'MTN Ghana' : null,
              !networkStatus.telecelEnabled ? 'Telecel Ghana' : null,
              !networkStatus.atEnabled ? 'AT Ghana' : null
            ]
              .filter(Boolean)
              .join(' and ')}{' '}
            temporarily paused. Active networks remain ready for dispatch.
          </span>
        </div>
      )}

      <AnimatePresence mode="wait">
        {!showCatalogueGrid ? (
          /* ==============================================================
             SPACIOUS SEGMENTED STOREFRONT HUB (Shop | Planner | Activity)
             ============================================================== */
          <motion.div
            key="storefront-hub"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-8"
          >
            {/* Clean Segmented Workspace Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div
                role="tablist"
                aria-label="Storefront workspace view"
                className="inline-flex items-center p-1 rounded-2xl border bb-card-border bb-surface-card w-fit shadow-2xs"
              >
                {(
                  [
                    { id: 'bundles' as const, label: 'Shop Bundles', icon: Wifi },
                    { id: 'planner' as const, label: 'Smart Planner', icon: SlidersHorizontal },
                    {
                      id: 'activity' as const,
                      label: ordersCount > 0 ? `Activity (${ordersCount})` : 'My Activity',
                      icon: BarChart3
                    }
                  ]
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = hubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setHubTab(tab.id)}
                      className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? ''
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="storefront-hub-tab-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-xl bb-btn-cta"
                        />
                      )}
                      <Icon
                        className="w-3.5 h-3.5 relative z-10 shrink-0"
                        style={active ? { color: 'var(--bb-cta-text)' } : undefined}
                      />
                      <span
                        className="relative z-10"
                        style={active ? { color: 'var(--bb-cta-text)' } : undefined}
                      >
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectNetwork('ALL');
                  onSetBundlesOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold bb-theme-text hover:underline cursor-pointer self-start sm:self-auto whitespace-nowrap"
              >
                <span>Open Full Catalogue ({products.length} Packages)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Active Workspace Tab Content (Only 1 spacious view rendered at a time!) */}
            <AnimatePresence mode="wait">
              {hubTab === 'bundles' && (
                <motion.div
                  key="hub-tab-bundles"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-10"
                >
                  {/* 1. Three Clean Carrier Gateway Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {carrierCards.map((carrier, idx) => (
                      <motion.button
                        key={carrier.network}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.24, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                        whileHover={{ y: -4 }}
                        whileTap={{ scale: 0.985 }}
                        type="button"
                        onClick={() => {
                          onSelectNetwork(carrier.network);
                          onSetBundlesOpen(true);
                        }}
                        className={`text-left p-6 rounded-2xl border bb-card-border bb-surface-card transition-all cursor-pointer group flex flex-col justify-between ${
                          carrier.stats.disabled ? 'opacity-70' : carrier.hoverBorder
                        }`}
                      >
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              data-carrier-badge="true"
                              className={`w-11 h-11 rounded-xl font-display font-bold text-sm flex items-center justify-center shadow-2xs ${carrier.badgeClass}`}
                            >
                              {carrier.code}
                            </span>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                              {carrier.stats.disabled ? 'Paused' : `${carrier.stats.count} packs · ${carrier.stats.eta}`}
                            </span>
                          </div>

                          <div>
                            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                              {carrier.title}
                            </h2>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                              {carrier.tagline}
                            </p>
                          </div>

                          <DeliveryTruckTrack
                            variant="fleet"
                            stopped={carrier.stats.disabled || carrier.stats.inStockCount === 0}
                            eta={carrier.stats.eta}
                            network={carrier.network}
                            stoppedReason={carrier.stats.disabled ? 'Carrier Paused' : 'Out of Stock'}
                          />
                        </div>

                        <div className="mt-5 pt-4 border-t bb-card-border flex items-center justify-between text-xs font-semibold bb-theme-text">
                          <span className="tabular-nums">From GH₵ {carrier.stats.lowest.toFixed(2)}</span>
                          <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                        </div>
                      </motion.button>
                    ))}
                  </div>

                  {/* 2. Featured Popular Bundles Preview (1-Tap Buy directly from storefront) */}
                  <div className="space-y-5">
                    <div className="flex items-baseline justify-between gap-4">
                      <div>
                        <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
                          Popular Wholesale Packs
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Select any pack below for instant checkout, or view all carriers.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectNetwork('ALL');
                          onSetBundlesOpen(true);
                        }}
                        className="text-xs font-semibold bb-theme-text hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        View All {products.length} →
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {featuredBundles.map((bundle, idx) => renderBundleCard(bundle, idx))}
                    </div>
                  </div>

                  {/* 3. Concise 3-Column Utility & Community Row */}
                  <div className="pt-2 grid grid-cols-1 md:grid-cols-3 gap-5">
                    <motion.button
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      type="button"
                      onClick={onOpenContacts}
                      className="p-5 rounded-2xl border bb-card-border bb-card-border-hover bb-surface-card transition-colors text-left cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-slate-950 dark:text-white">
                          Contacts &amp; Pay Links
                        </span>
                        <Users className="w-4 h-4 bb-theme-text" />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Save family numbers or share 1-tap Pay-For-Me links.
                      </p>
                    </motion.button>

                    <motion.button
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      type="button"
                      onClick={() => onNavigate('price-alerts')}
                      className="p-5 rounded-2xl border bb-card-border bb-card-border-hover bb-surface-card transition-colors text-left cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-slate-950 dark:text-white">
                          Price Drop Alerts
                        </span>
                        <BellRing className="w-4 h-4 bb-theme-text" />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Get notified when wholesale bundle prices drop to your target.
                      </p>
                    </motion.button>

                    <div className="p-5 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold text-slate-950 dark:text-white">
                            WhatsApp Community
                          </span>
                          <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Tap the WhatsApp button to open Group Link or Chat Admin.
                        </p>
                      </div>
                      <div className="flex items-center justify-end">
                        <WhatsAppRolloutLauncher
                          variant="inline"
                          onOpenChatAdmin={onOpenChatAdmin}
                        />
                      </div>
                    </div>
                  </div>

                  {/* 4. Refer & Earn GH₵ 1.00 Promo Strip */}
                  <ReferralProgramCard
                    variant="compact"
                    onOpenFull={onOpenReferrals}
                    onOpenAuth={onOpenAuth}
                  />

                  {/* 5. Interactive Reseller / Agent Storefront Profit Simulator */}
                  <div className="rounded-3xl border bb-card-border bb-surface-card p-5 sm:p-6 shadow-sm">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                      <div className="lg:col-span-6 space-y-2.5">
                        <div className="inline-flex items-center gap-2 text-xs font-bold bb-theme-text">
                          <Store className="w-4 h-4 shrink-0" />
                          <span>Reseller &amp; Campus Agent Program</span>
                        </div>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white tracking-tight">
                          Launch Your Own Data Website in 60 Seconds
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          Turn friends, classmates, and WhatsApp contacts into repeat customers. Set your own profit markup per GB and share a dedicated storefront link (<span className="font-mono">/agent/yourname</span>)—BundleBay handles delivery automatically.
                        </p>

                        <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <label className="block space-y-1.5">
                            <span className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <span>Orders / Week</span>
                              <span className="font-mono font-bold bb-theme-text tabular-nums">
                                {simWeeklyOrders} orders
                              </span>
                            </span>
                            <input
                              type="range"
                              min={5}
                              max={120}
                              step={5}
                              value={simWeeklyOrders}
                              onChange={(e) => setSimWeeklyOrders(Number(e.target.value))}
                              className="w-full accent-[var(--bb-500)] cursor-pointer"
                            />
                          </label>

                          <label className="block space-y-1.5">
                            <span className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <span>Your Profit / Order</span>
                              <span className="font-mono font-bold bb-theme-text tabular-nums">
                                GH₵ {simMarkupGhs.toFixed(2)}
                              </span>
                            </span>
                            <input
                              type="range"
                              min={0.5}
                              max={4}
                              step={0.5}
                              value={simMarkupGhs}
                              onChange={(e) => setSimMarkupGhs(Number(e.target.value))}
                              className="w-full accent-[var(--bb-500)] cursor-pointer"
                            />
                          </label>
                        </div>
                      </div>

                      <div className="lg:col-span-6 rounded-2xl border bb-card-border bb-surface-tint p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Estimated Monthly Profit
                          </span>
                          <div className="font-display text-3xl font-extrabold bb-theme-text">
                            <SmoothNumber value={monthlyEstimatedProfitGhs} prefix="GH₵ " decimals={2} />
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            <SmoothNumber value={weeklyEstimatedProfitGhs} prefix="GH₵ " decimals={2} /> / week at {simWeeklyOrders} sales
                          </p>
                        </div>

                        <motion.button
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.97 }}
                          type="button"
                          onClick={() => onNavigate('agent-portal')}
                          className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-xl bb-btn-cta text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <span>Launch Agent Site</span>
                          <ArrowRight className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {hubTab === 'planner' && (
                <motion.div
                  key="hub-tab-planner"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <SmartBundleFinder
                    products={products}
                    networkStatus={networkStatus}
                    onSelectBundle={onSelectBundle}
                    onCreatePriceAlert={onCreatePriceAlert}
                  />
                </motion.div>
              )}

              {hubTab === 'activity' && (
                <motion.div
                  key="hub-tab-activity"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <BundleActivityAnalytics
                    orders={orders}
                    products={products}
                    onExploreBundles={(net = 'ALL') => {
                      onSelectNetwork(net);
                      onSetBundlesOpen(true);
                    }}
                    onTrackOrder={(id) => {
                      if (onTrackOrder) {
                        onTrackOrder(id);
                      } else {
                        onNavigate('tracking');
                      }
                    }}
                    onReorder={(order) => {
                      if (onReorder) {
                        onReorder(order);
                      } else {
                        onSelectNetwork(order.network);
                        onSetBundlesOpen(true);
                      }
                    }}
                    onQuickBuyPhone={(phone, network) => {
                      if (onQuickBuyPhone) {
                        onQuickBuyPhone(phone, network);
                      } else {
                        onSelectNetwork(network);
                        onSetBundlesOpen(true);
                      }
                    }}
                    onOpenContacts={onOpenContacts}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          /* ==============================================================
             FULL FILTERABLE DATA BUNDLES CATALOGUE
             ============================================================== */
          <motion.div
            key={`catalogue-${selectedNetwork}`}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <div className="flex flex-col gap-4 pb-5 border-b bb-card-border">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  {!isSearching && (
                    <motion.button
                      whileHover={{ x: -2 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => onSetBundlesOpen(false)}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border bb-card-border bb-card-border-hover bb-surface-card text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Overview</span>
                    </motion.button>
                  )}
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-950 dark:text-white">
                      {selectedNetwork === 'ALL' ? 'All Verified Data Packages' : `${selectedNetwork} Ghana Packages`}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      Showing {sortedFiltered.length} packages · Wholesale Ghana Cedis rates
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenBulkPurchase}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bb-btn-cta text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Bulk Order</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border bb-card-border bb-surface-card text-xs text-slate-700 dark:text-slate-300">
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <select
                      aria-label="Sort data bundles"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      className="bg-transparent font-semibold text-xs focus:outline-none cursor-pointer pr-1"
                    >
                      <option value="default" className="bg-white dark:bg-slate-900">Featured Order</option>
                      <option value="price-asc" className="bg-white dark:bg-slate-900">Lowest Price</option>
                      <option value="volume-desc" className="bg-white dark:bg-slate-900">Largest GB</option>
                      <option value="value-asc" className="bg-white dark:bg-slate-900">Best GH₵ / GB</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Smooth Spring Network & Validity Filter Row */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div
                  className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border bb-card-border bb-surface-card text-xs"
                  role="group"
                  aria-label="Filter by carrier network"
                >
                  {(['ALL', 'MTN', 'Telecel', 'AT'] as const).map((net) => {
                    const active = selectedNetwork === net;
                    return (
                      <button
                        key={net}
                        type="button"
                        onClick={() => {
                          onSelectNetwork(net);
                        }}
                        className={`relative px-3.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? ''
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="catalogue-network-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bb-btn-cta"
                          />
                        )}
                        <span
                          className="relative z-10"
                          style={active ? { color: 'var(--bb-cta-text)' } : undefined}
                        >
                          {net === 'ALL' ? 'All Carriers' : net}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center gap-1 p-1 bb-surface-card border bb-card-border rounded-xl text-xs w-fit">
                  {[
                    { id: 'all' as const, label: 'All Validity' },
                    { id: 'non-expiry' as const, label: 'Non-Expiry' },
                    { id: '30-days' as const, label: '30 Days' }
                  ].map((tab) => {
                    const isActive = filterValidity === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterValidity(tab.id)}
                        className={`relative px-3 py-1.5 font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          isActive
                            ? ''
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="validity-filter-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 bb-btn-cta rounded-lg"
                          />
                        )}
                        <span
                          className="relative z-10"
                          style={isActive ? { color: 'var(--bb-cta-text)' } : undefined}
                        >
                          {tab.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {sortedFiltered.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-dashed bb-card-border bb-surface-card p-8">
                <Wifi className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  No bundles found
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                  Try choosing another carrier or clearing your search filter.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {sortedFiltered.map((bundle, idx) => renderBundleCard(bundle, idx))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Side-by-Side Bundle Comparator Dock */}
      <AnimatePresence>
        {compareBundles.length > 0 && !isCompareOpen && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="fixed bottom-16 left-4 right-16 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 lg:bottom-6 z-40 max-w-xl bb-hero-card border backdrop-blur-xl rounded-2xl shadow-2xl px-4 py-2.5 flex items-center justify-between gap-3 no-print"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bb-hero-chip border flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-xs font-bold truncate">
                  Comparing {compareBundles.length} of 3 packs
                </p>
                <p className="text-[11px] bb-hero-subtext truncate">
                  {compareBundles.map((b) => `${b.network} ${b.volumeGb}GB`).join(' vs ')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsCompareOpen(true)}
                className="px-3 py-1.5 rounded-xl bb-btn-hero text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                Compare Now
              </button>
              <button
                type="button"
                onClick={() => setCompareBundleIds([])}
                aria-label="Clear compared bundles"
                className="p-1.5 rounded-lg bb-hero-chip border transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Side-by-Side Bundle Comparator Modal */}
      <AnimatePresence>
        {isCompareOpen && compareBundles.length > 0 && (
          <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCompareOpen(false)}
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="bundle-comparator-title"
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="relative w-full max-w-3xl bb-surface-card rounded-3xl border bb-card-border shadow-2xl p-5 sm:p-7 space-y-5 overflow-hidden"
            >
              <div className="flex items-start justify-between gap-4 pb-4 border-b bb-card-border">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bb-nav-active border flex items-center justify-center shrink-0">
                    <Scale className="w-5 h-5" />
                  </div>
                  <div>
                    <h3
                      id="bundle-comparator-title"
                      className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white"
                    >
                      Side-by-Side Bundle Comparator
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Compare cost per GB, delivery ETA, and carrier reliability before buying.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCompareBundleIds([]);
                      setIsCompareOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCompareOpen(false)}
                    aria-label="Close bundle comparator"
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div
                className={`grid gap-4 ${
                  compareBundles.length === 1
                    ? 'grid-cols-1'
                    : compareBundles.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-3'
                }`}
              >
                {compareBundles.map((bundle) => {
                  const rate = bundle.volumeGb > 0 ? bundle.priceGhs / bundle.volumeGb : 0;
                  const isWinner = compareBundles.length > 1 && bundle.id === bestValueBundleId;
                  const eta =
                    bundle.network === 'MTN'
                      ? '1–4 hours'
                      : bundle.network === 'Telecel'
                      ? '~10 mins'
                      : '5 mins';

                  return (
                      <div
                      key={bundle.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between space-y-4 ${
                        isWinner
                          ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'bb-card-border bb-surface-tint'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            data-carrier-badge="true"
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              bundle.network === 'MTN'
                                ? 'bg-yellow-400 text-slate-950'
                                : bundle.network === 'Telecel'
                                ? 'bg-rose-600 text-white'
                                : 'bg-sky-600 text-white'
                            }`}
                          >
                            {bundle.network}
                          </span>
                          {isWinner ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              <Trophy className="w-3.5 h-3.5" />
                              Best GH₵/GB
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleCompareBundle(bundle.id)}
                              className="text-[11px] text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>

                        <div>
                          <div className="font-display text-2xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                            {bundle.volumeGb} GB
                          </div>
                          <div className="font-display text-lg font-bold bb-theme-text tabular-nums">
                            GH₵ {bundle.priceGhs.toFixed(2)}
                          </div>
                        </div>

                        <dl className="space-y-2 pt-3 border-t bb-card-border text-xs">
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500 dark:text-slate-400">Rate / GB</dt>
                            <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                              GH₵ {rate.toFixed(2)}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500 dark:text-slate-400">Validity</dt>
                            <dd className="font-semibold text-slate-800 dark:text-slate-200">{bundle.validity}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500 dark:text-slate-400">Dispatch ETA</dt>
                            <dd className="font-mono font-semibold text-slate-800 dark:text-slate-200">{eta}</dd>
                          </div>
                        </dl>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setIsCompareOpen(false);
                          onSelectBundle(bundle);
                        }}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          isWinner
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bb-btn-cta'
                        }`}
                      >
                        <span>Buy {bundle.volumeGb} GB</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Bundle Link Copied Toast (smooth spring feedback + 1-tap WhatsApp forward) */}
      <AnimatePresence>
        {shareToast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="fixed bottom-16 left-4 right-16 sm:right-auto sm:left-6 lg:bottom-6 z-40 max-w-sm rounded-2xl border bb-card-border bb-surface-card shadow-2xl px-4 py-3 flex items-center justify-between gap-3 no-print"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-950 dark:text-white flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">Link Copied · {shareToast.bundleLabel}</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {shareToast.hasReferral
                  ? 'Your referral code is embedded automatically.'
                  : 'Anyone who opens it jumps straight to checkout.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={shareToast.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap"
              >
                <Share2 className="w-3 h-3" />
                <span>WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() => setShareToast(null)}
                aria-label="Dismiss copied link notice"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
