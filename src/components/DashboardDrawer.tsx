import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  User,
  Wifi,
  Package,
  Receipt,
  Bell,
  MessageCircle,
  LogOut,
  Sun,
  Moon,
  ChevronRight,
  ExternalLink,
  BellRing,
  LifeBuoy,
  ShieldCheck,
  UserCheck,
  Users,
  HelpCircle,
  Layers,
  Scale,
  Plus,
  Store,
  Check,
  Gift
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { WHATSAPP_GROUP_URL, WHATSAPP_SUPPORT_URL } from '../lib/whatsapp';
import { useTheme, THEME_OPTIONS } from '../context/ThemeContext';
import { AppNotification, MobileNetwork, OrderRecord } from '../types';
import { AppView } from './Navbar';
import { BundleBayLogo } from './BundleBayLogo';

export type DrawerTab = 'menu' | 'notifications' | 'appearance';

interface DashboardDrawerProps {
  isOpen: boolean;
  initialTab?: DrawerTab;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onSelectNetworkBundle: (net: MobileNetwork | 'ALL') => void;
  onOpenVerifyNumber: () => void;
  onOpenBulkPurchase: () => void;
  onOpenContacts: () => void;
  orders: OrderRecord[];
  onOpenAuth?: () => void;
  onOpenWallet?: () => void;
  onOpenChatAdmin?: () => void;
  onOpenReferrals?: () => void;
}

interface MenuLinkItem {
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  iconContainerClass: string;
  badge?: string;
  action: () => void;
}

export const DashboardDrawer: React.FC<DashboardDrawerProps> = ({
  isOpen,
  initialTab = 'menu',
  onClose,
  onNavigate,
  onSelectNetworkBundle,
  onOpenVerifyNumber,
  onOpenBulkPurchase,
  onOpenContacts,
  orders,
  onOpenAuth,
  onOpenWallet,
  onOpenChatAdmin,
  onOpenReferrals
}) => {
  const { user, isAuthenticated, walletBalanceGhs, logout } = useAuth();
  const { theme, setTheme, isDark, toggleDark } = useTheme();

  const [activeTab, setActiveTab] = useState<DrawerTab>(initialTab);
  const [liveNotifications, setLiveNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated || !user) return;
    try {
      const headers = await getCustomerAuthHeaders({
        'x-user-id': user.uid,
        'x-user-email': user.email
      });
      const res = await fetch(
        `/api/notifications?userId=${encodeURIComponent(user.uid)}&userEmail=${encodeURIComponent(user.email)}`,
        { headers }
      );
      if (res.ok) {
        const data = await res.json();
        setLiveNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch {
      // ignore
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen, fetchNotifications]);

  const handleMarkAllRead = async () => {
    if (!user) return;
    try {
      const headers = await getCustomerAuthHeaders({
        'x-user-id': user.uid,
        'x-user-email': user.email
      });
      await fetch('/api/notifications/read-all', {
        method: 'POST',
        headers
      });
      setLiveNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const quickCarriers: Array<{
    network: MobileNetwork;
    label: string;
    caption: string;
    accentBar: string;
    surfaceClass: string;
    labelClass: string;
  }> = [
    {
      network: 'MTN',
      label: 'MTN',
      caption: 'Bundles',
      accentBar: 'bg-amber-400',
      surfaceClass:
        'border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 hover:border-amber-400',
      labelClass: 'text-amber-950 dark:text-amber-200'
    },
    {
      network: 'Telecel',
      label: 'Telecel',
      caption: 'Bundles',
      accentBar: 'bg-rose-500',
      surfaceClass:
        'border-rose-200/80 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/25 hover:border-rose-400',
      labelClass: 'text-rose-950 dark:text-rose-200'
    },
    {
      network: 'AT',
      label: 'AT',
      caption: 'Bundles',
      accentBar: 'bg-sky-600',
      surfaceClass:
        'border-sky-200/80 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/25 hover:border-sky-400',
      labelClass: 'text-sky-950 dark:text-sky-200'
    }
  ];

  const menuSections: Array<{ title: string; items: MenuLinkItem[] }> = [
    {
      title: 'Bundles & Tools',
      items: [
        {
          label: 'All Data Bundles',
          subtitle: 'Compare MTN, Telecel & AT offers',
          icon: Wifi,
          iconContainerClass: 'bb-nav-active',
          action: () => {
            onSelectNetworkBundle('ALL');
            onClose();
          }
        },
        {
          label: 'Bulk Data Order',
          subtitle: 'Send bundles to multiple recipients at once',
          icon: Layers,
          iconContainerClass: 'bb-nav-active',
          action: () => {
            onOpenBulkPurchase();
            onClose();
          }
        },
        {
          label: 'Budget & Carrier Rates',
          subtitle: 'Best GB value for your budget',
          icon: Scale,
          iconContainerClass: 'bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
          action: () => {
            onNavigate('budget-planner');
            onClose();
          }
        },
        {
          label: 'Verify SIM / MoMo',
          subtitle: 'Check network & registered wallet name',
          icon: ShieldCheck,
          iconContainerClass: 'bg-amber-100/80 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
          action: () => {
            onOpenVerifyNumber();
            onClose();
          }
        },
        {
          label: 'Contacts & Request Links',
          subtitle: 'Saved phone numbers & shareable links',
          icon: Users,
          iconContainerClass: 'bb-surface-tint bb-theme-text border bb-card-border',
          action: () => {
            onOpenContacts();
            onClose();
          }
        }
      ]
    },
    {
      title: 'Orders & Account',
      items: [
        {
          label: 'Track Order',
          subtitle: 'Live payment & carrier fulfillment status',
          icon: Package,
          iconContainerClass: 'bb-nav-active',
          badge: orders.length > 0 ? String(orders.length) : undefined,
          action: () => {
            onNavigate('tracking');
            onClose();
          }
        },
        {
          label: 'Transactions',
          subtitle: 'Payments, wallet top-ups & receipts',
          icon: Receipt,
          iconContainerClass: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
          action: () => {
            onNavigate('transactions');
            onClose();
          }
        },
        {
          label: 'Price Alerts',
          subtitle: 'Get notified when bundle rates drop',
          icon: BellRing,
          iconContainerClass: 'bg-amber-100/80 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
          action: () => {
            onNavigate('price-alerts');
            onClose();
          }
        },
        {
          label: 'Agent Sites Portal',
          subtitle: 'Launch & manage your reseller storefront',
          icon: Store,
          iconContainerClass: 'bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
          action: () => {
            onNavigate('agent-portal');
            onClose();
          }
        },
        {
          label: 'Refer & Earn GH₵ 1.00',
          subtitle: 'Invite 5 friends to place orders for checkout credit',
          icon: Gift,
          iconContainerClass: 'bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
          action: () => {
            if (onOpenReferrals) {
              onOpenReferrals();
            } else {
              onNavigate('profile');
            }
            onClose();
          }
        },
        {
          label: 'Profile & Account',
          subtitle: 'Details, saved numbers & preferences',
          icon: User,
          iconContainerClass: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
          action: () => {
            onNavigate('profile');
            onClose();
          }
        }
      ]
    },
    {
      title: 'Help & Guide',
      items: [
        {
          label: 'Support Tickets',
          subtitle: 'Raise an issue or follow up with staff',
          icon: LifeBuoy,
          iconContainerClass: 'bg-rose-100/80 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
          action: () => {
            onNavigate('support-tickets');
            onClose();
          }
        },
        {
          label: 'FAQ & Delivery Guide',
          subtitle: 'Speeds, non-expiry rules & refund terms',
          icon: HelpCircle,
          iconContainerClass: 'bb-nav-active',
          action: () => {
            onNavigate('faq');
            onClose();
          }
        },
        {
          label: 'About the Founder',
          subtitle: 'Story & roadmap by Prince Opoku',
          icon: UserCheck,
          iconContainerClass: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
          action: () => {
            onNavigate('about');
            onClose();
          }
        }
      ]
    }
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
          />

          <div className="fixed inset-y-0 left-0 max-w-full flex">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="BundleBay Navigation and Preferences"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }}
              className="w-screen max-w-sm bb-surface-card shadow-2xl flex flex-col border-r bb-card-border"
            >
              {/* Theme-Reactive Identity Header */}
              <div className="px-5 pt-5 pb-4 bb-drawer-head border-b bb-card-border space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (isAuthenticated) {
                        onNavigate('profile');
                      } else if (onOpenAuth) {
                        onOpenAuth();
                      }
                    }}
                    className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                  >
                    <BundleBayLogo size="sm" />
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-slate-950 dark:text-white truncate group-hover:bb-theme-text transition-colors">
                        {isAuthenticated ? user?.displayName || 'My Account' : 'BundleBayGH'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {isAuthenticated
                          ? user?.email || 'Manage profile & security'
                          : 'Sign in to sync wallet & orders'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close drawer"
                    className="min-w-[44px] min-h-[44px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800/80 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Theme-Matched Signature Wallet Strip */}
                {onOpenWallet && (
                  <div className="relative overflow-hidden p-3.5 rounded-2xl bb-hero-card border flex items-center justify-between gap-3 shadow-sm">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-white/15 blur-xl"
                    />
                    <div className="relative z-10 min-w-0">
                      <span className="text-[11px] font-semibold bb-hero-subtext block">
                        Wallet Balance
                      </span>
                      <span className="font-display text-xl font-bold tabular-nums tracking-tight">
                        {isAuthenticated ? `GH₵ ${walletBalanceGhs.toFixed(2)}` : 'Sign In Required'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (isAuthenticated) {
                          onOpenWallet();
                        } else if (onOpenAuth) {
                          onOpenAuth();
                        }
                      }}
                      className="relative z-10 inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bb-btn-hero text-xs font-bold active:scale-[0.98] transition-all cursor-pointer shrink-0 whitespace-nowrap shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isAuthenticated ? 'Top Up' : 'Sign In'}</span>
                    </button>
                  </div>
                )}

                {/* Segmented Drawer Mode Selector */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bb-surface-tint border bb-card-border text-xs">
                  {(
                    [
                      { id: 'menu' as const, label: 'Menu' },
                      {
                        id: 'notifications' as const,
                        label: unreadCount > 0 ? `Alerts (${unreadCount})` : 'Alerts'
                      },
                      { id: 'appearance' as const, label: 'Themes' }
                    ]
                  ).map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative min-h-[40px] py-2 px-2 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? ''
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="drawer-tab-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bb-btn-cta"
                          />
                        )}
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
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 no-scrollbar">
                <AnimatePresence mode="wait">
                  {activeTab === 'menu' && (
                    <motion.div
                      key="drawer-menu"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-6"
                    >
                      {/* Quick Carrier Launchers */}
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Quick Carrier Jump
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {quickCarriers.map((c) => (
                            <button
                              key={c.network}
                              type="button"
                              onClick={() => {
                                onSelectNetworkBundle(c.network);
                                onClose();
                              }}
                              data-carrier-badge="true"
                              className={`relative overflow-hidden min-h-[52px] px-2.5 py-2.5 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${c.surfaceClass}`}
                            >
                              <span data-carrier-badge="true" className={`block w-5 h-1 rounded-full mb-1.5 ${c.accentBar}`} />
                              <span className={`block font-display text-sm font-bold leading-tight whitespace-nowrap ${c.labelClass}`}>
                                {c.label}
                              </span>
                              <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                {c.caption}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Categorized Tap Lists */}
                      {menuSections.map((section) => (
                        <div key={section.title} className="space-y-1.5">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
                            {section.title}
                          </p>
                          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {section.items.map((item) => {
                              const Icon = item.icon;
                              return (
                                <button
                                  key={item.label}
                                  type="button"
                                  onClick={item.action}
                                  className="group w-full min-h-[56px] flex items-center justify-between gap-3 py-2.5 px-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900/70 transition-colors text-left cursor-pointer"
                                >
                                  <span className="flex items-center gap-3 min-w-0">
                                    <span
                                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${item.iconContainerClass}`}
                                    >
                                      <Icon className="w-4 h-4" />
                                    </span>
                                    <span className="min-w-0">
                                      <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                        {item.label}
                                      </span>
                                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        {item.subtitle}
                                      </span>
                                    </span>
                                  </span>

                                  <span className="flex items-center gap-2 shrink-0">
                                    {item.badge && (
                                      <span className="font-mono text-xs font-bold bb-theme-text tabular-nums">
                                        {item.badge}
                                      </span>
                                    )}
                                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      {/* Direct Community & Session Controls */}
                      <div className="pt-4 border-t bb-card-border space-y-1.5">
                        {onOpenChatAdmin ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenChatAdmin();
                            }}
                            className="w-full min-h-[46px] flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/25 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/45 transition-colors cursor-pointer text-left"
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <MessageCircle className="w-4 h-4 shrink-0" />
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold truncate">Chat Admin</span>
                                <span className="block text-[11px] font-normal text-emerald-700/80 dark:text-emerald-300/80 truncate">
                                  Order, payment &amp; account help
                                </span>
                              </span>
                            </span>
                            <ChevronRight className="w-4 h-4 shrink-0" />
                          </button>
                        ) : (
                          <a
                            href={WHATSAPP_SUPPORT_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[46px] flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/25 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/45 transition-colors"
                          >
                            <span className="flex items-center gap-3">
                              <MessageCircle className="w-4 h-4 shrink-0" />
                              <span>Chat Admin</span>
                            </span>
                            <ExternalLink className="w-4 h-4 shrink-0" />
                          </a>
                        )}

                        <a
                          href={WHATSAPP_GROUP_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full min-h-[46px] flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold bb-theme-text hover:bb-surface-tint transition-colors"
                        >
                          <span className="flex items-center gap-3">
                            <Users className="w-4 h-4 shrink-0" />
                            <span>Join WhatsApp Group</span>
                          </span>
                          <ExternalLink className="w-4 h-4 shrink-0" />
                        </a>

                        {isAuthenticated && (
                          <button
                            type="button"
                            onClick={() => {
                              logout();
                              onClose();
                            }}
                            className="w-full min-h-[46px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                          >
                            <LogOut className="w-4 h-4 shrink-0" />
                            <span>Sign Out</span>
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'notifications' && (
                    <motion.div
                      key="drawer-notifications"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-3"
                    >
                      {liveNotifications.length > 0 && unreadCount > 0 && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="text-xs font-semibold bb-theme-text hover:underline cursor-pointer"
                          >
                            Mark all read
                          </button>
                        </div>
                      )}

                      {liveNotifications.length === 0 ? (
                        <div className="py-10 text-center space-y-2 rounded-2xl border border-dashed bb-card-border">
                          <Bell className="w-7 h-7 text-slate-400 mx-auto" />
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {isAuthenticated ? 'No notifications yet' : 'Sign in for account alerts'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 px-4">
                            Wallet credits, order updates, and price drop alerts appear here automatically.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {liveNotifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                if (n.linkView === 'price-alerts' || n.linkView === 'support-tickets' || n.linkView === 'profile') {
                                  onNavigate(n.linkView);
                                  onClose();
                                }
                              }}
                              className={`w-full text-left p-3 rounded-xl text-xs space-y-1 border cursor-pointer ${
                                n.read
                                  ? 'bb-surface-card bb-card-border opacity-80'
                                  : 'bb-nav-active'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                                <span className="truncate">{n.title}</span>
                                <span className="text-[10px] text-slate-400 font-normal shrink-0 tabular-nums">
                                  {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{n.message}</p>
                            </button>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {activeTab === 'appearance' && (
                    <motion.div
                      key="drawer-appearance"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-6"
                    >
                      <div className="space-y-2.5">
                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Full System Color Theme
                        </p>
                        <div className="space-y-2">
                          {THEME_OPTIONS.map((opt) => {
                            const selected = theme === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setTheme(opt.id)}
                                className={`w-full min-h-[50px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                                  selected
                                    ? 'bb-nav-active'
                                    : 'bb-card-border bb-surface-card text-slate-700 dark:text-slate-300 hover:bb-card-border-hover'
                                }`}
                              >
                                <span className="flex items-center gap-3 text-left">
                                  <span
                                    data-theme-swatch="true"
                                    className="w-6 h-6 rounded-full border border-black/15 dark:border-white/20 shrink-0 shadow-xs"
                                    style={{
                                      background: `linear-gradient(135deg, ${opt.swatchColor} 55%, ${opt.secondarySwatchColor} 55%)`
                                    }}
                                  />
                                  <span>
                                    <span className="block font-bold">{opt.name}</span>
                                    <span className="block text-[10px] font-normal opacity-80">{opt.subtitle}</span>
                                  </span>
                                </span>
                                {selected && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Active</span>
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-4 border-t bb-card-border flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                          {isDark ? <Moon className="w-4 h-4 bb-theme-text" /> : <Sun className="w-4 h-4 bb-theme-text" />}
                          <span>{isDark ? 'Dark Mode' : 'Light Mode'}</span>
                        </span>
                        <button
                          type="button"
                          onClick={toggleDark}
                          className="px-3.5 min-h-[40px] py-2 rounded-xl border bb-card-border bb-surface-tint text-xs font-semibold text-slate-800 dark:text-slate-200 hover:opacity-90 cursor-pointer"
                        >
                          Switch to {isDark ? 'Light' : 'Dark'}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};
