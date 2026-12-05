import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { getCustomerAuthHeaders } from './lib/authHeaders';
import { auth } from './lib/firebase';
import {
  syncOrdersToFirestore,
  loadSignedInUserOrdersFromFirestore,
  saveOrderToFirestore
} from './lib/firestoreOrders';
import {
  loadVerifiedMtnNumbersFromFirestore,
  seedVerifiedNumbersFromOrders
} from './lib/verifiedNumbers';
import { ThemeProvider } from './context/ThemeContext';
import { Navbar, AppView } from './components/Navbar';
import { DashboardDrawer, DrawerTab } from './components/DashboardDrawer';
import { HeroSection } from './components/HeroSection';
import { MarketplaceCatalogue } from './components/MarketplaceCatalogue';
import { PurchaseModal } from './components/PurchaseModal';
import { BulkPurchaseModal } from './components/BulkPurchaseModal';
import { OrderTrackingView } from './components/OrderTrackingView';
import { TransactionHistoryView } from './components/TransactionHistoryView';
import { ProfileView } from './components/ProfileView';
import { AboutFounderView } from './components/AboutFounderView';
import { BudgetPlannerView } from './components/BudgetPlannerView';
import { PriceAlertsView } from './components/PriceAlertsView';
import { SupportTicketsView } from './components/SupportTicketsView';
import { NumberVerifierModal } from './components/NumberVerifierModal';
import { ContactGroupsModal } from './components/ContactGroupsModal';
import { AIAssistantModal } from './components/AIAssistantModal';
import { ChatAdminModal } from './components/ChatAdminModal';
import { AuthModal } from './components/AuthModal';
import { WalletTopUpModal } from './components/WalletTopUpModal';
import { DevAdminModal } from './components/DevAdminModal';
import { EntranceSpeedModal } from './components/EntranceSpeedModal';
import { BundleBaySplash } from './components/BundleBaySplash';
import { StorefrontAtmosphere } from './components/StorefrontAtmosphere';
import { LiveDeliveryFeed } from './components/LiveDeliveryFeed';
import { ControlCentre } from './components/ControlCentre';
import { FaqAndLegalView } from './components/FaqAndLegalView';
import { Footer } from './components/Footer';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import { AgentStorefrontView } from './components/AgentStorefrontView';
import { AgentPortalView } from './components/AgentPortalView';
import { AssistantAction, DataBundle, FounderContentConfig, MobileNetwork, OrderRecord, PublicPromoSummary, TransactionRecord } from './types';
import { toggleFavoriteNumber } from './lib/favoriteNumbers';
import { INITIAL_PRODUCTS } from './data/initialProducts';
import { WifiOff, Wrench, Home, Wifi, Layers, Package, Menu, Phone, X, ArrowUp } from 'lucide-react';
import { BundleBayLogo } from './components/BundleBayLogo';
import { WhatsAppRolloutLauncher } from './components/WhatsAppRolloutLauncher';
import { attributeReferralCode, captureReferralCodeFromUrl, getPendingReferralCode } from './lib/referrals';
import { MotionConfig, AnimatePresence, motion, useScroll, useSpring } from 'motion/react';

function resolveAgentSlugFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = window.location.pathname.match(/^\/agent\/([a-z0-9-]+)(?:\/|$)/i);
  if (pathMatch?.[1]) return pathMatch[1].toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const queryAgent = params.get('agent');
  if (queryAgent && queryAgent.trim()) {
    return queryAgent.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  }
  const hashMatch = window.location.hash.match(/agent=([a-z0-9-]+)/i);
  if (hashMatch?.[1]) return hashMatch[1].toLowerCase();
  return null;
}

function resolveInitialViewFromPath(): AppView {
  const path = window.location.pathname.toLowerCase();
  if (path === '/budget-planner' || path.startsWith('/budget-planner/')) return 'budget-planner';
  if (path === '/agent-portal' || path.startsWith('/agent-portal/')) return 'agent-portal';
  if (path === '/about' || path.startsWith('/about/')) return 'about';
  if (path === '/price-alerts' || path.startsWith('/price-alerts/')) return 'price-alerts';
  if (path === '/support/tickets' || path.startsWith('/support/tickets')) return 'support-tickets';
  if (path === '/tracking' || path.startsWith('/tracking/')) return 'tracking';
  if (path === '/transactions' || path.startsWith('/transactions/')) return 'transactions';
  if (path === '/profile' || path.startsWith('/profile/')) return 'profile';
  if (path === '/faq' || path.startsWith('/faq/')) return 'faq';
  if (path === '/terms' || path.startsWith('/terms/')) return 'terms';
  if (path === '/privacy' || path.startsWith('/privacy/')) return 'privacy';
  if (path === '/refund-policy' || path.startsWith('/refund-policy/')) return 'refund-policy';
  return 'marketplace';
}

function viewToPath(view: AppView): string {
  switch (view) {
    case 'budget-planner':
      return '/budget-planner';
    case 'agent-portal':
      return '/agent-portal';
    case 'about':
      return '/about';
    case 'price-alerts':
      return '/price-alerts';
    case 'support-tickets':
      return '/support/tickets';
    case 'tracking':
      return '/tracking';
    case 'transactions':
      return '/transactions';
    case 'profile':
      return '/profile';
    case 'faq':
      return '/faq';
    case 'terms':
      return '/terms';
    case 'privacy':
      return '/privacy';
    case 'refund-policy':
      return '/refund-policy';
    default:
      return '/';
  }
}

function MarketplaceApp() {
  const { user, refreshWallet } = useAuth();
  const { scrollYProgress } = useScroll();
  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 280,
    damping: 32,
    restDelta: 0.001
  });
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 460);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Multi-page URL Navigation state
  const [agentSlug, setAgentSlug] = useState<string | null>(() => resolveAgentSlugFromUrl());
  const [currentView, setCurrentView] = useState<AppView>(resolveInitialViewFromPath);
  const [isControlCentre, setIsControlCentre] = useState(() => {
    return (
      window.location.pathname.startsWith('/control-centre') ||
      window.location.pathname.startsWith('/admin-access') ||
      window.location.pathname.startsWith('/admin-portal') ||
      window.location.hash.startsWith('#control-centre') ||
      window.location.hash.startsWith('#admin-access')
    );
  });

  // Secret /admin/Dev modal state & Opening Brand Splash screen
  const [isDevAdminModalOpen, setIsDevAdminModalOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(() => {
    if (resolveAgentSlugFromUrl()) return false;
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return !(
      path.startsWith('/control-centre') ||
      path.startsWith('/admin-access') ||
      path.startsWith('/admin-portal') ||
      hash.startsWith('#control-centre') ||
      hash.startsWith('#admin-access')
    );
  });

  // Data state (pre-seeded with initial catalogue so prices render immediately on any host)
  const [products, setProducts] = useState<DataBundle[]>(INITIAL_PRODUCTS);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [speedNotices, setSpeedNotices] = useState<any[]>([]);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [promosVisible, setPromosVisible] = useState(false);
  const [promoBannerHeadline, setPromoBannerHeadline] = useState('');
  const [activePublicPromos, setActivePublicPromos] = useState<PublicPromoSummary[]>([]);
  const [founderContent, setFounderContent] = useState<FounderContentConfig | undefined>(undefined);
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const [networkStatus, setNetworkStatus] = useState({
    mtnEnabled: true,
    telecelEnabled: true,
    atEnabled: true
  });

  // UI state (Bundles sit behind dashboard buttons by default)
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [drawerInitialTab, setDrawerInitialTab] = useState<DrawerTab>('menu');
  const openDashboard = useCallback((tab: DrawerTab = 'menu') => {
    setDrawerInitialTab(tab);
    setIsDashboardOpen(true);
  }, []);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAIAssistantOpen, setIsAIAssistantOpen] = useState(false);
  const [isChatAdminOpen, setIsChatAdminOpen] = useState(false);
  const [isVerifierOpen, setIsVerifierOpen] = useState(false);
  const [isContactsOpen, setIsContactsOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [topUpSuggestedAmount, setTopUpSuggestedAmount] = useState<number | undefined>(undefined);
  const [selectedBundle, setSelectedBundle] = useState<DataBundle | null>(null);

  const openWalletModal = useCallback((suggestedAmount?: number) => {
    setTopUpSuggestedAmount(suggestedAmount);
    setIsWalletModalOpen(true);
  }, []);
  const [prefillRecipientPhone, setPrefillRecipientPhone] = useState<string>('');
  const [prefillPromoCode, setPrefillPromoCode] = useState<string>('');
  const [prefillRequestFrom, setPrefillRequestFrom] = useState<string>('');
  const [prefillBulkText, setPrefillBulkText] = useState<string>('');
  const [preselectedAlertBundleId, setPreselectedAlertBundleId] = useState<string>('');
  const [trackedOrderId, setTrackedOrderId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('track') || '').trim().toUpperCase();
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNetwork, setSelectedNetwork] = useState<MobileNetwork | 'ALL'>('ALL');
  const [bundlesOpen, setBundlesOpen] = useState(false);
  const [profileInitialTab, setProfileInitialTab] = useState<'overview' | 'referrals'>('overview');

  const navigateTo = useCallback((view: AppView) => {
    if (view === 'profile') {
      setProfileInitialTab('overview');
    }
    setCurrentView(view);
    const targetPath = viewToPath(view);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ view }, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openReferralsView = useCallback(() => {
    setProfileInitialTab('referrals');
    setCurrentView('profile');
    const targetPath = viewToPath('profile');
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ view: 'profile' }, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    captureReferralCodeFromUrl();
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    const pending = getPendingReferralCode();
    if (pending) {
      void attributeReferralCode(pending);
    }
  }, [user?.uid]);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  // Handle URL hash, query parameter and path changes
  useEffect(() => {
    const checkRoute = () => {
      captureReferralCodeFromUrl();
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      const search = window.location.search.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const trackParam = (params.get('track') || '').trim().toUpperCase();

      if (
        path === '/admin/dev' ||
        path.startsWith('/admin/dev/') ||
        hash === '#admin-dev' ||
        search.includes('admin=dev')
      ) {
        setIsDevAdminModalOpen(true);
      }

      const isCc =
        path.startsWith('/control-centre') ||
        path.startsWith('/admin-access') ||
        path.startsWith('/admin-portal') ||
        hash.startsWith('#control-centre') ||
        hash.startsWith('#admin-access');
      setIsControlCentre(isCc);
      const nextAgent = resolveAgentSlugFromUrl();
      setAgentSlug(nextAgent);

      if (!isCc && !nextAgent) {
        if (trackParam) {
          setTrackedOrderId(trackParam);
          setCurrentView('tracking');
        } else {
          setCurrentView(resolveInitialViewFromPath());
        }

        const bundleParam = (params.get('bundle') || '').trim();
        const forPhoneParam = (params.get('for') || '').trim();
        const fromParam = (params.get('from') || '').trim();
        if (bundleParam) {
          const matchedBundle =
            products.find((p) => p.id.toLowerCase() === bundleParam.toLowerCase()) ||
            INITIAL_PRODUCTS.find((p) => p.id.toLowerCase() === bundleParam.toLowerCase());
          if (matchedBundle) {
            if (forPhoneParam) setPrefillRecipientPhone(forPhoneParam);
            if (fromParam) setPrefillRequestFrom(fromParam);
            setSelectedBundle(matchedBundle);
            params.delete('bundle');
            params.delete('for');
            params.delete('from');
            const qs = params.toString();
            const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
            window.history.replaceState({}, '', cleanUrl);
          }
        }
      }
    };

    checkRoute();

    window.addEventListener('hashchange', checkRoute);
    window.addEventListener('popstate', checkRoute);
    return () => {
      window.removeEventListener('hashchange', checkRoute);
      window.removeEventListener('popstate', checkRoute);
    };
  }, [products]);

  const applyConfigData = useCallback((d: any) => {
    setNetworkStatus({
      mtnEnabled: d.mtnEnabled ?? true,
      telecelEnabled: d.telecelEnabled ?? true,
      atEnabled: d.atEnabled ?? true
    });
    setSpeedNotices(d.speedNotices || []);
    setMaintenanceMode(Boolean(d.maintenanceMode));
    setMaintenanceMessage(String(d.maintenanceMessage || ''));
    setPromosVisible(Boolean(d.promosVisible));
    setPromoBannerHeadline(String(d.promoBannerHeadline || ''));
    setActivePublicPromos(Array.isArray(d.activePublicPromos) ? d.activePublicPromos : []);
    if (d.founderContent) {
      setFounderContent(d.founderContent);
    }
  }, []);

  const refreshStorefront = useCallback(async () => {
    try {
      const [prodRes, configRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/config')
      ]);
      if (prodRes.ok && (prodRes.headers.get('content-type') || '').includes('application/json')) {
        const d = await prodRes.json();
        if (Array.isArray(d.products) && d.products.length > 0) {
          setProducts(d.products);
        }
      }
      if (configRes.ok && (configRes.headers.get('content-type') || '').includes('application/json')) {
        const d = await configRes.json();
        applyConfigData(d);
      }
    } catch (err) {
      console.warn('Failed to refresh storefront data', err);
    }
  }, [applyConfigData]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        let guestOrderIds = '';
        try {
          const stored = localStorage.getItem('bundlebay_guest_orders');
          const parsed = stored ? JSON.parse(stored) : [];
          if (Array.isArray(parsed)) {
            guestOrderIds = parsed.map((o: any) => o.id).filter(Boolean).join(',');
          }
        } catch {
          // Ignore
        }

        const orderQuery = new URLSearchParams();
        if (auth.currentUser) {
          if (user?.email) orderQuery.set('email', user.email);
          if (user?.uid) orderQuery.set('userId', user.uid);
        }
        if (guestOrderIds) orderQuery.set('orderIds', guestOrderIds);

        const customerHeaders = await getCustomerAuthHeaders();

        const [prodRes, ordersRes, txnsRes, configRes] = await Promise.all([
          fetch('/api/products'),
          fetch(`/api/customer/orders?${orderQuery.toString()}`, { headers: customerHeaders }),
          fetch(`/api/customer/transactions?${orderQuery.toString()}`, { headers: customerHeaders }),
          fetch('/api/config')
        ]);

        if (prodRes.ok && (prodRes.headers.get('content-type') || '').includes('application/json')) {
          const d = await prodRes.json();
          if (Array.isArray(d.products) && d.products.length > 0) {
            setProducts(d.products);
          }
        }

        let serverOrders: OrderRecord[] = [];
        if (ordersRes.ok) {
          const d = await ordersRes.json();
          serverOrders = Array.isArray(d) ? d : [];
        }

        // Also pull signed-in customer's orders & saved verified MTN numbers from Firestore for full cross-device sync
        let firestoreOrders: OrderRecord[] = [];
        if (auth.currentUser && user?.uid && auth.currentUser.uid === user.uid) {
          const [loadedOrders] = await Promise.all([
            loadSignedInUserOrdersFromFirestore(user.uid),
            loadVerifiedMtnNumbersFromFirestore(user.uid)
          ]);
          firestoreOrders = loadedOrders;
        }

        // If any Firestore order is still active/non-terminal and wasn't freshly synced by serverOrders,
        // query /api/customer/orders?orderIds=... so serverless cold-starts still pull live DataSika delivery status.
        const serverIds = new Set(serverOrders.map(o => o.id.toUpperCase()));
        const unsyncedActiveIds = firestoreOrders
          .filter(
            o =>
              !serverIds.has(o.id.toUpperCase()) &&
              o.fulfillmentStatus !== 'delivered' &&
              !['completed', 'refunded', 'failed'].includes(o.lifecycleStatus)
          )
          .map(o => o.id)
          .slice(0, 10);

        if (unsyncedActiveIds.length > 0) {
          try {
            const syncRes = await fetch(
              `/api/customer/orders?orderIds=${encodeURIComponent(unsyncedActiveIds.join(','))}`,
              { headers: customerHeaders }
            );
            if (syncRes.ok) {
              const syncedList = await syncRes.json();
              if (Array.isArray(syncedList)) {
                serverOrders = [...serverOrders, ...syncedList];
              }
            }
          } catch {
            // Non-blocking fallback
          }
        }

        const mergedById = new Map<string, OrderRecord>();
        for (const o of [...firestoreOrders, ...serverOrders]) {
          if (o.hiddenFromCustomer) continue;
          const key = o.id.toUpperCase();
          const prev = mergedById.get(key);
          if (!prev || new Date(o.updatedAt || o.createdAt).getTime() >= new Date(prev.updatedAt || prev.createdAt).getTime()) {
            mergedById.set(key, o);
          }
        }
        const combinedOrders = Array.from(mergedById.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setOrders(combinedOrders);

        // Mirror all loaded recent orders to Firestore and remember any live-verified MTN numbers
        if (combinedOrders.length > 0) {
          syncOrdersToFirestore(combinedOrders).catch(() => {});
          seedVerifiedNumbersFromOrders(combinedOrders, auth.currentUser?.uid);
        }

        if (txnsRes.ok) {
          const d = await txnsRes.json();
          setTransactions(Array.isArray(d) ? d : []);
        }
        if (configRes.ok) {
          const d = await configRes.json();
          applyConfigData(d);
        }
      } catch (err) {
        console.error('Error fetching initial data', err);
      }
    };

    fetchData();
  }, [user, applyConfigData]);

  useEffect(() => {
    const onFocus = () => refreshStorefront();
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshStorefront]);

  const handleOrdersCreated = useCallback((incoming: OrderRecord[]) => {
    if (!Array.isArray(incoming) || incoming.length === 0) return;

    const incomingMap = new Map(incoming.map(o => [o.id.toUpperCase(), o]));
    setOrders(prev => {
      const updated = prev.map(o => incomingMap.get(o.id.toUpperCase()) || o);
      const existingKeys = new Set(prev.map(o => o.id.toUpperCase()));
      const newlyAdded = incoming.filter(o => !existingKeys.has(o.id.toUpperCase()));
      return [...newlyAdded, ...updated].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });

    // Save EVERY created or updated order (guest or signed-in) to Firebase Firestore immediately
    syncOrdersToFirestore(incoming).catch(() => {});
    seedVerifiedNumbersFromOrders(incoming, auth.currentUser?.uid);

    try {
      const existingRaw = localStorage.getItem('bundlebay_guest_orders');
      const existing = existingRaw ? JSON.parse(existingRaw) : [];
      const mappedNew = incoming.map(o => ({
        id: o.id,
        phone: o.recipientPhone,
        network: o.network,
        bundle: o.bundleName
      }));
      const updated = [
        ...mappedNew,
        ...existing.filter((e: any) => !incomingMap.has(String(e?.id || '').toUpperCase()))
      ].slice(0, 50);
      localStorage.setItem('bundlebay_guest_orders', JSON.stringify(updated));
    } catch {
      // Ignore
    }

    const verifiedOrders = incoming.filter(o => o.paymentStatus === 'verified');
    if (verifiedOrders.length > 0) {
      setTransactions(prev => {
        const existingOrderIds = new Set(prev.map(t => t.orderId));
        const newTxns: TransactionRecord[] = verifiedOrders
          .filter(o => !existingOrderIds.has(o.id))
          .map((o, idx) => ({
            id: `TXN-${Date.now().toString().slice(-6)}-${idx}`,
            orderId: o.id,
            reference: o.paymentReference,
            amountGhs: o.priceGhs,
            currency: 'GHS',
            paymentMethod: o.paymentChannel || 'Mobile Money',
            status: 'success',
            verified: true,
            paidAt: new Date().toISOString(),
            customerPhone: o.recipientPhone,
            customerEmail: o.userEmail || 'customer@bundlebay.com.gh'
          }));
        return [...newTxns, ...prev];
      });
    }
  }, []);

  const handleOrderCreated = useCallback((newOrder: OrderRecord) => {
    handleOrdersCreated([newOrder]);
  }, [handleOrdersCreated]);

  // Automatically poll active verified non-terminal orders in background to verify carrier delivery
  useEffect(() => {
    if (isControlCentre || agentSlug) return;
    const activeIds = orders
      .filter(
        (o) =>
          o.paymentStatus === 'verified' &&
          o.fulfillmentStatus !== 'delivered' &&
          !['completed', 'refunded', 'failed'].includes(o.lifecycleStatus)
      )
      .slice(0, 10)
      .map((o) => o.id);

    if (activeIds.length === 0) return;

    let cancelled = false;
    const syncActiveOrders = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      try {
        const headers = await getCustomerAuthHeaders();
        const res = await fetch(`/api/customer/orders?orderIds=${encodeURIComponent(activeIds.join(','))}`, {
          headers
        });
        if (!res.ok || cancelled) return;
        const freshList = await res.json();
        if (!Array.isArray(freshList) || freshList.length === 0 || cancelled) return;

        const existingById = new Map<string, OrderRecord>(orders.map((o) => [o.id.toUpperCase(), o]));
        const changed = freshList.filter((fresh: OrderRecord) => {
          if (!fresh?.id) return false;
          const prev = existingById.get(fresh.id.toUpperCase());
          return (
            !prev ||
            prev.lifecycleStatus !== fresh.lifecycleStatus ||
            prev.fulfillmentStatus !== fresh.fulfillmentStatus ||
            prev.providerEta !== fresh.providerEta ||
            prev.updatedAt !== fresh.updatedAt
          );
        });
        if (changed.length > 0) {
          handleOrdersCreated(changed);
        }
      } catch {
        // Non-blocking background sync
      }
    };

    const intervalId = window.setInterval(syncActiveOrders, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [orders, isControlCentre, agentSlug, handleOrdersCreated]);

  const handleClearFailedOrders = useCallback(async (explicitOrderIds?: string[]): Promise<number> => {
    const candidateIds = (
      explicitOrderIds && explicitOrderIds.length > 0
        ? explicitOrderIds
        : orders
            .filter(o => o.lifecycleStatus === 'failed' && o.paymentStatus !== 'verified')
            .map(o => o.id)
    )
      .map(id => String(id || '').trim().toUpperCase())
      .filter(Boolean);

    let clearedIds: string[] = candidateIds;
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/customer/orders/clear-failed', {
        method: 'POST',
        headers,
        body: JSON.stringify({ orderIds: candidateIds })
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (Array.isArray(data.clearedIds) && data.clearedIds.length > 0) {
          const merged = new Set<string>([
            ...candidateIds,
            ...data.clearedIds.map((id: string) => String(id || '').trim().toUpperCase())
          ]);
          clearedIds = Array.from(merged);
        }
      }
    } catch {
      // Fall back to local removal when network is offline
    }

    const clearedSet = new Set(clearedIds);
    if (clearedSet.size > 0) {
      setOrders(prev => prev.filter(o => !clearedSet.has(o.id.toUpperCase())));
      try {
        const existingRaw = localStorage.getItem('bundlebay_guest_orders');
        if (existingRaw) {
          const existing = JSON.parse(existingRaw);
          if (Array.isArray(existing)) {
            const nextGuest = existing.filter(
              (entry: any) => !clearedSet.has(String(entry?.id || '').trim().toUpperCase())
            );
            localStorage.setItem('bundlebay_guest_orders', JSON.stringify(nextGuest));
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    return clearedSet.size;
  }, [orders]);

  const handleTrackOrder = useCallback((orderId: string) => {
    setTrackedOrderId(orderId);
    navigateTo('tracking');
  }, [navigateTo]);

  // Verify Paystack redirect return (?paystack_ref= or ?trxref= or ?reference=)
  useEffect(() => {
    if (resolveAgentSlugFromUrl()) return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('paystack_ref') || params.get('trxref') || params.get('reference');
    if (!ref) return;

    fetch(`/api/paystack/verify/${encodeURIComponent(ref)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    })
      .then(r => r.json())
      .then(data => {
        if (data?.isWalletTopUp) {
          refreshWallet();
          navigateTo('profile');
        } else if (Array.isArray(data?.orders) && data.orders.length > 0) {
          handleOrdersCreated(data.orders);
          setTrackedOrderId(data.orders[0].id);
          navigateTo('tracking');
        } else if (data?.order) {
          saveOrderToFirestore(data.order).catch(() => {});
          handleOrderCreated(data.order);
          setTrackedOrderId(data.order.id);
          navigateTo('tracking');
        }
      })
      .catch(() => {})
      .finally(() => {
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      });
  }, [navigateTo, handleOrdersCreated, handleOrderCreated, refreshWallet]);

  const handleReorder = (order: OrderRecord) => {
    const matched =
      products.find(p => p.id === order.bundleId) ||
      products.find(p => p.network === order.network && p.name === order.bundleName);
    if (matched) {
      if (order.recipientPhone) setPrefillRecipientPhone(order.recipientPhone);
      setSelectedBundle(matched);
    } else {
      if (order.recipientPhone) setPrefillRecipientPhone(order.recipientPhone);
      setSelectedNetwork(order.network);
      setBundlesOpen(true);
      navigateTo('marketplace');
    }
  };

  const handleQuickBuyPhone = useCallback((phone: string, network: MobileNetwork) => {
    setPrefillRecipientPhone(phone);
    setSelectedNetwork(network);
    setBundlesOpen(true);
    navigateTo('marketplace');
  }, [navigateTo]);

  const handleFocusOmniSearch = useCallback(() => {
    const el = document.getElementById('hero-omni-search') as HTMLInputElement | null;
    if (el) {
      el.focus();
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  // Keyboard "/" focuses hero omni-search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      if (currentView !== 'marketplace') {
        navigateTo('marketplace');
        setTimeout(handleFocusOmniSearch, 180);
      } else {
        handleFocusOmniSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentView, navigateTo, handleFocusOmniSearch]);

  const handleExecuteAssistantAction = useCallback(
    async (action: AssistantAction): Promise<string | void> => {
      if (action.type === 'open_checkout') {
        const matched = products.find(p => p.id === action.bundleId);
        if (!matched) {
          throw new Error('Selected bundle could not be found in catalogue.');
        }
        setPrefillRecipientPhone(action.recipientPhone || '');
        setPrefillPromoCode(action.promoCode || '');
        setPrefillRequestFrom('');
        setSelectedBundle(matched);
        setIsAIAssistantOpen(false);
        return;
      }

      if (action.type === 'open_bulk_checkout') {
        setPrefillBulkText(action.bulkText || '');
        setPrefillPromoCode(action.promoCode || '');
        setIsBulkModalOpen(true);
        setIsAIAssistantOpen(false);
        return;
      }

      if (action.type === 'track_order') {
        handleTrackOrder(action.orderId);
        setIsAIAssistantOpen(false);
        return;
      }

      if (action.type === 'save_favorite_number') {
        toggleFavoriteNumber(action.phone, action.network);
        return 'Saved to favorites';
      }

      if (action.type === 'create_price_alert') {
        if (!user || !auth.currentUser) {
          setPreselectedAlertBundleId(action.bundleId);
          navigateTo('price-alerts');
          setIsAuthModalOpen(true);
          setIsAIAssistantOpen(false);
          return 'Sign in to activate alert';
        }
        const headers = await getCustomerAuthHeaders();
        const res = await fetch('/api/price-alerts', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            bundleId: action.bundleId,
            targetPriceGhs: action.targetPriceGhs
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Could not create price alert.');
        }
        return 'Price Alert Created ✓';
      }

      if (action.type === 'navigate_view') {
        navigateTo(action.view);
        setIsAIAssistantOpen(false);
        return;
      }

      if (action.type === 'notify_admin') {
        try {
          await navigator.clipboard?.writeText(action.requestId);
        } catch {
          // ignore clipboard errors
        }
        return `Sent to Admin (${action.requestId})`;
      }

      if (action.type === 'clear_failed_orders') {
        const count = await handleClearFailedOrders(action.clearedIds);
        return count > 0 ? `Cleared ${count} failed ${count === 1 ? 'order' : 'orders'}` : 'No failed orders to clear';
      }
    },
    [products, user, handleTrackOrder, navigateTo, handleClearFailedOrders]
  );

  if (isControlCentre) {
    return (
      <ControlCentre
        onBackToStore={() => {
          window.location.hash = '';
          if (
            window.location.pathname.startsWith('/control-centre') ||
            window.location.pathname.startsWith('/admin-access') ||
            window.location.pathname.startsWith('/admin-portal') ||
            window.location.pathname.toLowerCase().startsWith('/admin/dev')
          ) {
            window.history.pushState({}, '', '/');
          }
          setIsControlCentre(false);
          refreshStorefront();
        }}
      />
    );
  }

  if (agentSlug) {
    return <AgentStorefrontView slug={agentSlug} />;
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip flex flex-col bb-page-canvas bb-theme-canvas text-slate-900 dark:text-slate-100 transition-colors">
      {/* Keyboard Accessibility Skip Link */}
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      {/* Opening BundleBayGH Brand Splash & Loading Screen (4-7s randomized) */}
      <BundleBaySplash isVisible={showSplash} onFinish={handleSplashFinish} />

      {/* Ambient Bottom-Origin Bubbles & 5-Minute Scheduled Sea Wave Wash */}
      <StorefrontAtmosphere />

      {/* Live Shuffled Customer Delivery Stream (concise minute ETAs) */}
      <LiveDeliveryFeed products={products} networkStatus={networkStatus} disabled={showSplash} />

      {/* Real-time Entrance Delivery Speed Popup (waits until splash finishes) */}
      <EntranceSpeedModal speedNotices={speedNotices} canOpen={!showSplash} />

      {/* Top Bar Navigation */}
      <Navbar
        onOpenDashboard={() => openDashboard('menu')}
        onOpenAppearance={() => openDashboard('appearance')}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onNavigate={navigateTo}
        onOpenBulkPurchase={() => setIsBulkModalOpen(true)}
        onOpenWallet={() => openWalletModal()}
        onFocusSearch={handleFocusOmniSearch}
        currentView={currentView}
      />

      {/* Smooth Theme-Matched Scroll Progress Hairline */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothScrollProgress }}
        className="fixed top-16 left-0 right-0 z-30 h-[2px] origin-left bb-btn-cta pointer-events-none no-print"
      />

      {/* Smooth Slide-out Dashboard Drawer */}
      <DashboardDrawer
        isOpen={isDashboardOpen}
        initialTab={drawerInitialTab}
        onClose={() => setIsDashboardOpen(false)}
        onNavigate={navigateTo}
        onSelectNetworkBundle={(net) => {
          setSelectedNetwork(net);
          setBundlesOpen(true);
          navigateTo('marketplace');
        }}
        onOpenVerifyNumber={() => setIsVerifierOpen(true)}
        onOpenBulkPurchase={() => setIsBulkModalOpen(true)}
        onOpenContacts={() => setIsContactsOpen(true)}
        orders={orders}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenWallet={() => openWalletModal()}
        onOpenChatAdmin={() => setIsChatAdminOpen(true)}
        onOpenReferrals={openReferralsView}
      />

      {/* Offline Notice Strip */}
      {isOffline && (
        <div className="bg-rose-600 text-white text-xs font-semibold px-4 py-2 text-center flex items-center justify-center gap-2 no-print">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>You appear to be offline. Live prices and checkout require an internet connection.</span>
        </div>
      )}

      {/* Storefront Maintenance Mode Banner */}
      {maintenanceMode && (
        <div className="bg-amber-400 text-slate-950 text-xs font-semibold px-4 py-2.5 text-center flex flex-wrap items-center justify-center gap-2 no-print">
          <Wrench className="w-4 h-4 shrink-0" />
          <span>
            {maintenanceMessage || 'Scheduled Maintenance: Web checkout is temporarily paused while carriers sync. Orders already placed continue normally.'}
          </span>
        </div>
      )}

      {/* Workspace Body Shell: Desktop Left Rail + Main Content */}
      <div className="flex-1 flex min-w-0">
        <WorkspaceSidebar
          currentView={currentView}
          bundlesOpen={bundlesOpen}
          onNavigate={navigateTo}
          onSelectNetworkBundle={(net, openCat = true) => {
            setSelectedNetwork(net);
            setBundlesOpen(openCat);
          }}
          onOpenBulkPurchase={() => setIsBulkModalOpen(true)}
          onOpenVerifyNumber={() => setIsVerifierOpen(true)}
          onOpenContacts={() => setIsContactsOpen(true)}
          onOpenWallet={() => openWalletModal()}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onOpenAppearance={() => openDashboard('appearance')}
          onOpenChatAdmin={() => setIsChatAdminOpen(true)}
          ordersCount={orders.length}
        />

        {/* Main View Router */}
        <main id="main-content" className="flex-1 min-w-0 w-full">
          <AnimatePresence mode="wait">
            {currentView === 'marketplace' && (
              <motion.div
                key="view-marketplace"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <HeroSection
                  searchQuery={searchQuery}
                  onSearchChange={(q) => {
                    setSearchQuery(q);
                    if (q.trim()) setBundlesOpen(true);
                  }}
                  selectedNetwork={selectedNetwork}
                  onSelectNetwork={(net, openCat) => {
                    setSelectedNetwork(net);
                    if (openCat) setBundlesOpen(true);
                  }}
                  onExploreClick={() => {
                    setBundlesOpen(true);
                    setTimeout(() => {
                      document.getElementById('storefront-hub')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  }}
                  networkStatus={networkStatus}
                  onOpenBulkPurchase={() => setIsBulkModalOpen(true)}
                  onOpenVerifyNumber={() => setIsVerifierOpen(true)}
                  onOpenAIAssistant={() => setIsAIAssistantOpen(true)}
                  onOpenWallet={() => openWalletModal()}
                  onOpenAuth={() => setIsAuthModalOpen(true)}
                  onNavigate={navigateTo}
                  onTrackOrder={handleTrackOrder}
                  onQuickBuyPhone={handleQuickBuyPhone}
                />

                {/* Selected recipient helper bar when top-up started from omni-search or quick contacts */}
                {prefillRecipientPhone && !selectedBundle && (
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
                    <div className="px-4 py-2.5 rounded-xl border border-emerald-300/80 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/30 flex items-center justify-between gap-3 text-xs text-emerald-950 dark:text-emerald-200">
                      <span className="flex items-center gap-2 min-w-0">
                        <Phone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">
                          Recipient ready: <strong className="font-mono">{prefillRecipientPhone}</strong> — select any bundle below to auto-fill checkout.
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPrefillRecipientPhone('')}
                        aria-label="Clear prefilled recipient phone"
                        className="p-1 rounded-lg hover:bg-emerald-200/60 dark:hover:bg-emerald-900/50 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <MarketplaceCatalogue
                  products={products}
                  selectedNetwork={selectedNetwork}
                  onSelectNetwork={setSelectedNetwork}
                  searchQuery={searchQuery}
                  bundlesOpen={bundlesOpen}
                  onSetBundlesOpen={setBundlesOpen}
                  onSelectBundle={(bundle) => setSelectedBundle(bundle)}
                  onCreatePriceAlert={(bundle) => {
                    setPreselectedAlertBundleId(bundle.id);
                    navigateTo('price-alerts');
                  }}
                  onOpenVerifyNumber={() => setIsVerifierOpen(true)}
                  onOpenBulkPurchase={() => setIsBulkModalOpen(true)}
                  onOpenContacts={() => setIsContactsOpen(true)}
                  onOpenChatAdmin={() => setIsChatAdminOpen(true)}
                  onOpenAuth={() => setIsAuthModalOpen(true)}
                  onOpenReferrals={openReferralsView}
                  onNavigate={navigateTo}
                  networkStatus={networkStatus}
                  speedNotices={speedNotices}
                  promosVisible={promosVisible}
                  promoBannerHeadline={promoBannerHeadline}
                  activePublicPromos={activePublicPromos}
                  ordersCount={orders.length}
                  orders={orders}
                  onReorder={handleReorder}
                  onTrackOrder={handleTrackOrder}
                  onQuickBuyPhone={handleQuickBuyPhone}
                />
              </motion.div>
            )}

          {currentView === 'budget-planner' && (
            <motion.div
              key="view-budget-planner"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <BudgetPlannerView
                products={products}
                networkStatus={networkStatus}
                onSelectBundle={(bundle) => setSelectedBundle(bundle)}
                onCreatePriceAlert={(bundle) => {
                  setPreselectedAlertBundleId(bundle.id);
                  navigateTo('price-alerts');
                }}
                onOpenBulkPurchase={() => setIsBulkModalOpen(true)}
                onBackToStore={() => navigateTo('marketplace')}
              />
            </motion.div>
          )}

          {currentView === 'about' && (
            <motion.div
              key="view-about"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <AboutFounderView
                founderContent={founderContent}
                onExploreBundleBay={() => navigateTo('marketplace')}
                onNavigate={navigateTo}
              />
            </motion.div>
          )}

          {currentView === 'price-alerts' && (
            <motion.div
              key="view-price-alerts"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <PriceAlertsView
                products={products}
                preselectedBundleId={preselectedAlertBundleId}
                onOpenAuth={() => setIsAuthModalOpen(true)}
                onBuyBundle={(bundle) => setSelectedBundle(bundle)}
              />
            </motion.div>
          )}

          {currentView === 'support-tickets' && (
            <motion.div
              key="view-support-tickets"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <SupportTicketsView
                orders={orders}
                onOpenAuth={() => setIsAuthModalOpen(true)}
                onOpenChatAdmin={() => setIsChatAdminOpen(true)}
              />
            </motion.div>
          )}

          {currentView === 'tracking' && (
            <motion.div
              key="view-tracking"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <OrderTrackingView
                initialOrderId={trackedOrderId}
                allOrders={orders}
                onReorder={handleReorder}
                onOrderUpdated={handleOrderCreated}
              />
            </motion.div>
          )}

          {currentView === 'transactions' && (
            <motion.div
              key="view-transactions"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <TransactionHistoryView transactions={transactions} onTrackOrder={handleTrackOrder} />
            </motion.div>
          )}

          {currentView === 'profile' && (
            <motion.div
              key="view-profile"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <ProfileView
                onBackToStore={() => navigateTo('marketplace')}
                onNavigate={(view) => navigateTo(view)}
                orders={orders}
                transactions={transactions}
                onOpenAuth={() => setIsAuthModalOpen(true)}
                onOpenWallet={() => openWalletModal()}
                initialTab={profileInitialTab}
              />
            </motion.div>
          )}

          {(currentView === 'faq' || currentView === 'terms' || currentView === 'privacy' || currentView === 'refund-policy') && (
            <motion.div
              key={`view-${currentView}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <FaqAndLegalView
                mode={currentView}
                onNavigate={navigateTo}
                onOpenChatAdmin={() => setIsChatAdminOpen(true)}
              />
            </motion.div>
          )}

          {currentView === 'agent-portal' && (
            <motion.div
              key="view-agent-portal"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <AgentPortalView
                products={products}
                onOpenAuth={() => setIsAuthModalOpen(true)}
                onBackToStore={() => navigateTo('marketplace')}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      </div>

      {/* Slim Mobile Bottom Quick-Access Bar (symmetrical 5-col grid + smooth layoutId active indicator) */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t bb-card-border bb-surface-card backdrop-blur-xl px-1.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] grid grid-cols-5 items-center no-print"
      >
        {[
          {
            id: 'home',
            label: 'Home',
            icon: Home,
            active: currentView === 'marketplace' && !bundlesOpen,
            onClick: () => {
              setBundlesOpen(false);
              navigateTo('marketplace');
            }
          },
          {
            id: 'bundles',
            label: 'Bundles',
            icon: Wifi,
            active: currentView === 'marketplace' && bundlesOpen,
            onClick: () => {
              setSelectedNetwork('ALL');
              setBundlesOpen(true);
              navigateTo('marketplace');
            }
          },
          {
            id: 'bulk',
            label: 'Bulk',
            icon: Layers,
            active: false,
            onClick: () => setIsBulkModalOpen(true)
          },
          {
            id: 'tracking',
            label: 'Track',
            icon: Package,
            active: currentView === 'tracking',
            onClick: () => navigateTo('tracking')
          },
          {
            id: 'menu',
            label: 'Menu',
            icon: Menu,
            active: isDashboardOpen,
            onClick: () => openDashboard('menu')
          }
        ].map((item) => {
          const Icon = item.icon;
          return (
            <motion.button
              key={item.id}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={item.onClick}
              className={`relative flex flex-col items-center justify-center h-12 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                item.active
                  ? 'bb-theme-text'
                  : 'text-slate-500 dark:text-slate-400 hover:bb-theme-text'
              }`}
            >
              {item.active && (
                <motion.span
                  layoutId="mobile-bottom-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0.5 rounded-xl bb-nav-active border"
                />
              )}
              <Icon className="w-4 h-4 mb-0.5 shrink-0 relative z-10" />
              <span className="relative z-10">{item.label}</span>
            </motion.button>
          );
        })}
      </nav>

      {/* Floating Smooth Back-to-Top + Rolling WhatsApp Launcher + AI Customer Support Trigger */}
      <div className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] right-3.5 lg:bottom-6 lg:right-6 z-40 flex flex-col items-end gap-2.5 no-print">
        <AnimatePresence>
          {showScrollTop && (
            <motion.button
              initial={{ opacity: 0, y: 10, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.88 }}
              whileHover={{ scale: 1.06, y: -2 }}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Scroll back to top"
              title="Back to top"
              className="w-10 h-10 rounded-full border bb-card-border bb-surface-card shadow-lg flex items-center justify-center bb-theme-text hover:opacity-90 cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
            </motion.button>
          )}
        </AnimatePresence>
        <WhatsAppRolloutLauncher
          variant="floating"
          onOpenChatAdmin={() => setIsChatAdminOpen(true)}
        />
        <motion.button
          whileHover={{ scale: 1.05, y: -2 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 400, damping: 24 }}
          onClick={() => setIsAIAssistantOpen(true)}
          aria-label="Open BundleBay AI Customer Support"
          className="flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-full bb-btn-cta transition-all focus:outline-none cursor-pointer group"
        >
          <BundleBayLogo size="xs" />
          <span className="hidden sm:inline text-xs font-bold whitespace-nowrap">BundleBay Assistant</span>
        </motion.button>
      </div>

      {/* Purchase Modal */}
      <PurchaseModal
        bundle={selectedBundle}
        onClose={() => {
          setSelectedBundle(null);
          setPrefillRecipientPhone('');
          setPrefillPromoCode('');
          setPrefillRequestFrom('');
        }}
        onOrderCreated={handleOrderCreated}
        onOrderUpdated={handleOrderCreated}
        onTrackOrder={handleTrackOrder}
        onNavigate={navigateTo}
        promosVisibleProp={promosVisible}
        activePublicPromosProp={activePublicPromos}
        initialRecipientPhone={prefillRecipientPhone}
        initialPromoCode={prefillPromoCode}
        requestFrom={prefillRequestFrom}
        existingOrders={orders}
        onOpenContacts={() => {
          setSelectedBundle(null);
          setIsContactsOpen(true);
        }}
        onOpenTopUp={(shortfall) => openWalletModal(shortfall)}
        onOpenAuth={() => {
          setSelectedBundle(null);
          setIsAuthModalOpen(true);
        }}
        onOpenBulkPurchase={() => {
          setSelectedBundle(null);
          setIsBulkModalOpen(true);
        }}
      />

      {/* Bulk Multi-Recipient Purchase Modal */}
      <BulkPurchaseModal
        isOpen={isBulkModalOpen}
        onClose={() => {
          setIsBulkModalOpen(false);
          setPrefillBulkText('');
          setPrefillPromoCode('');
        }}
        products={products}
        networkStatus={networkStatus}
        promosVisibleProp={promosVisible}
        activePublicPromosProp={activePublicPromos}
        onOrdersCreated={handleOrdersCreated}
        onTrackOrder={handleTrackOrder}
        initialRawText={prefillBulkText}
        initialPromoCode={prefillPromoCode}
        onOpenContacts={() => {
          setIsBulkModalOpen(false);
          setIsContactsOpen(true);
        }}
        onOpenTopUp={(shortfall) => openWalletModal(shortfall)}
        onOpenAuth={() => {
          setIsBulkModalOpen(false);
          setIsAuthModalOpen(true);
        }}
      />

      {/* Customer Wallet Top-Up Modal (4% Paystack fee) */}
      <WalletTopUpModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        suggestedMinAmountGhs={topUpSuggestedAmount}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />

      {/* Contacts & Quick Groups Modal */}
      <ContactGroupsModal
        isOpen={isContactsOpen}
        onClose={() => setIsContactsOpen(false)}
        products={products}
        onQuickBuyContact={(bundle, phone) => {
          setPrefillRecipientPhone(phone);
          setPrefillPromoCode('');
          setPrefillRequestFrom('');
          setSelectedBundle(bundle);
        }}
        onSendToBulkOrder={(rawBulkText) => {
          setPrefillBulkText(rawBulkText);
          setPrefillPromoCode('');
          setIsBulkModalOpen(true);
        }}
      />

      {/* Number Verifier Modal */}
      <NumberVerifierModal
        isOpen={isVerifierOpen}
        onClose={() => setIsVerifierOpen(false)}
      />

      {/* AI Customer Support Modal */}
      <AIAssistantModal
        isOpen={isAIAssistantOpen}
        onClose={() => setIsAIAssistantOpen(false)}
        userOrders={orders}
        onTrackOrder={handleTrackOrder}
        onExecuteAction={handleExecuteAssistantAction}
      />

      {/* Standard Customer Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />

      {/* Secret /admin/Dev 2-Step Authentication Modal */}
      <DevAdminModal
        isOpen={isDevAdminModalOpen}
        onClose={() => {
          setIsDevAdminModalOpen(false);
          if (window.location.hash === '#admin-dev') {
            window.location.hash = '';
          }
          if (window.location.pathname.toLowerCase().startsWith('/admin/dev')) {
            window.history.pushState({}, '', '/');
          }
        }}
        onSuccess={() => {
          setIsDevAdminModalOpen(false);
          setIsControlCentre(true);
          window.location.hash = 'control-centre';
        }}
      />

      {/* Direct Chat Admin Quick-Topic Sheet */}
      <ChatAdminModal
        isOpen={isChatAdminOpen}
        onClose={() => setIsChatAdminOpen(false)}
        orders={orders}
        onOpenSupportTickets={() => navigateTo('support-tickets')}
      />

      {/* Footer */}
      <Footer
        onNavigate={navigateTo}
        onOpenSupport={() => setIsAIAssistantOpen(true)}
        onOpenChatAdmin={() => setIsChatAdminOpen(true)}
      />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <MarketplaceApp />
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
