import React, { useState, useMemo } from 'react';
import {
  Home,
  Wifi,
  Scale,
  Layers,
  ShieldCheck,
  Users,
  Package,
  Receipt,
  BellRing,
  LifeBuoy,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  LogOut,
  User as UserIcon,
  Wallet,
  Store
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppView } from './Navbar';
import { MobileNetwork } from '../types';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

interface WorkspaceSidebarProps {
  currentView: AppView;
  bundlesOpen: boolean;
  onNavigate: (view: AppView) => void;
  onSelectNetworkBundle: (network: MobileNetwork | 'ALL', openCatalogue?: boolean) => void;
  onOpenBulkPurchase: () => void;
  onOpenVerifyNumber: () => void;
  onOpenContacts: () => void;
  onOpenWallet: () => void;
  onOpenAuth: () => void;
  onOpenAppearance: () => void;
  onOpenChatAdmin: () => void;
  ordersCount: number;
}

interface NavActionItem {
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  isActive: boolean;
  badgeText?: string;
  onClick: () => void;
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
  currentView,
  bundlesOpen,
  onNavigate,
  onSelectNetworkBundle,
  onOpenBulkPurchase,
  onOpenVerifyNumber,
  onOpenContacts,
  onOpenWallet,
  onOpenAuth,
  onOpenAppearance,
  onOpenChatAdmin,
  ordersCount
}) => {
  const { user, isAuthenticated, walletBalanceGhs, logout } = useAuth();
  const { activeThemeMeta } = useTheme();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('bundlebay_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('bundlebay_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const groups = useMemo<Array<{ title: string; items: NavActionItem[] }>>(() => {
    return [
      {
        title: 'Storefront',
        items: [
          {
            id: 'home',
            label: 'Home Hub',
            icon: Home,
            isActive: currentView === 'marketplace' && !bundlesOpen,
            onClick: () => {
              onSelectNetworkBundle('ALL', false);
              onNavigate('marketplace');
            }
          },
          {
            id: 'bundles',
            label: 'All Bundles',
            icon: Wifi,
            isActive: currentView === 'marketplace' && bundlesOpen,
            onClick: () => {
              onSelectNetworkBundle('ALL', true);
              onNavigate('marketplace');
            }
          },
          {
            id: 'bulk',
            label: 'Bulk Order',
            icon: Layers,
            isActive: false,
            onClick: onOpenBulkPurchase
          },
          {
            id: 'budget',
            label: 'Budget & Rates',
            icon: Scale,
            isActive: currentView === 'budget-planner',
            onClick: () => onNavigate('budget-planner')
          },
          {
            id: 'verify',
            label: 'Verify SIM / MoMo',
            icon: ShieldCheck,
            isActive: false,
            onClick: onOpenVerifyNumber
          },
          {
            id: 'contacts',
            label: 'Saved Contacts',
            icon: Users,
            isActive: false,
            onClick: onOpenContacts
          }
        ]
      },
      {
        title: 'Account & Support',
        items: [
          {
            id: 'wallet',
            label: 'Wallet & Top Up',
            icon: Wallet,
            isActive: false,
            badgeText: isAuthenticated ? `₵${walletBalanceGhs.toFixed(0)}` : undefined,
            onClick: () => (isAuthenticated ? onOpenWallet() : onOpenAuth())
          },
          {
            id: 'tracking',
            label: 'Track Order',
            icon: Package,
            isActive: currentView === 'tracking',
            badgeText: ordersCount > 0 ? String(ordersCount) : undefined,
            onClick: () => onNavigate('tracking')
          },
          {
            id: 'transactions',
            label: 'Transactions',
            icon: Receipt,
            isActive: currentView === 'transactions',
            onClick: () => onNavigate('transactions')
          },
          {
            id: 'alerts',
            label: 'Price Alerts',
            icon: BellRing,
            isActive: currentView === 'price-alerts',
            onClick: () => onNavigate('price-alerts')
          },
          {
            id: 'tickets',
            label: 'Support Desk',
            icon: LifeBuoy,
            isActive: currentView === 'support-tickets',
            onClick: () => onNavigate('support-tickets')
          },
          {
            id: 'agent-portal',
            label: 'Agent Sites',
            icon: Store,
            isActive: currentView === 'agent-portal',
            onClick: () => onNavigate('agent-portal')
          }
        ]
      }
    ];
  }, [
    currentView,
    bundlesOpen,
    ordersCount,
    isAuthenticated,
    walletBalanceGhs,
    onNavigate,
    onSelectNetworkBundle,
    onOpenBulkPurchase,
    onOpenVerifyNumber,
    onOpenContacts,
    onOpenWallet,
    onOpenAuth
  ]);

  return (
    <aside
      aria-label="Workspace navigation"
      className={`hidden lg:flex flex-col shrink-0 border-r bb-card-border bb-surface-card sticky top-16 h-[calc(100vh-4rem)] transition-[width] duration-200 select-none ${
        collapsed ? 'w-[70px]' : 'w-60'
      }`}
    >
      {/* Workspace Header */}
      <div className={`px-3.5 pt-4 pb-2 flex items-center ${collapsed ? 'justify-center' : 'justify-between'}`}>
        {!collapsed && (
          <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 pl-1.5">
            Navigation
          </span>
        )}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Expand sidebar navigation' : 'Collapse sidebar navigation'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="w-8 h-8 rounded-lg text-slate-400 hover:bb-theme-text hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Airy Navigation Groups with Smooth Spring Indicator */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-6 no-scrollbar">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.title}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  title={collapsed ? item.label : undefined}
                  aria-current={item.isActive ? 'page' : undefined}
                  className={`relative w-full flex items-center ${
                    collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                  } min-h-[40px] py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    item.isActive
                      ? 'font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-900/70'
                  }`}
                >
                  {item.isActive && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl border bb-nav-active"
                    />
                  )}
                  <span
                    className={`relative z-10 flex items-center gap-2.5 min-w-0 ${
                      item.isActive ? 'bb-nav-active !bg-transparent !border-transparent' : ''
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        item.isActive ? '' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && item.badgeText && (
                    <span className="relative z-10 font-mono text-[11px] font-bold tabular-nums bb-theme-text ml-2">
                      {item.badgeText}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Bottom Utility & Account Footer */}
      <div className="p-3 border-t bb-card-border space-y-2">
        <div className={`flex items-center gap-1.5 ${collapsed ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={onOpenAppearance}
            title={`Theme: ${activeThemeMeta.name} — Switch color theme`}
            className={`flex items-center justify-center gap-2 min-h-[38px] rounded-xl border bb-card-border bb-surface-tint text-xs font-semibold text-slate-700 dark:text-slate-200 hover:opacity-90 transition-colors cursor-pointer ${
              collapsed ? 'w-10 px-0' : 'flex-1 px-2.5'
            }`}
          >
            <span
              data-theme-swatch="true"
              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: activeThemeMeta.swatchColor }}
            />
            {!collapsed && (
              <>
                <span className="truncate">{activeThemeMeta.name.split(' ')[0]} Theme</span>
                <Palette className="w-3.5 h-3.5 bb-theme-text shrink-0 ml-auto" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenChatAdmin}
            aria-label="Chat Admin"
            title="Chat Admin"
            className="w-10 min-h-[38px] rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
          </button>
        </div>

        {isAuthenticated ? (
          <div
            className={`flex items-center ${
              collapsed ? 'justify-center' : 'justify-between gap-2 px-2.5 py-2'
            } rounded-xl bb-surface-tint border bb-card-border`}
          >
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              title="Open My Account"
            >
              <div className="w-8 h-8 rounded-lg bb-btn-cta flex items-center justify-center text-xs font-bold shrink-0">
                {user?.displayName ? user.displayName.charAt(0).toUpperCase() : <UserIcon className="w-4 h-4" />}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {user?.displayName || 'Account'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user?.email || 'Verified'}
                  </p>
                </div>
              )}
            </button>
            {!collapsed && (
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            title="Sign in or register"
            className="w-full min-h-[40px] px-3 py-2 rounded-xl bb-btn-cta text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <UserIcon className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Sign In</span>}
          </button>
        )}
      </div>
    </aside>
  );
};
