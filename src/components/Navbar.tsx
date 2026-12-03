import React from 'react';
import { Menu, User as UserIcon, Sun, Moon, Search, Wallet, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { BundleBayLogo } from './BundleBayLogo';

export type AppView =
  | 'marketplace'
  | 'budget-planner'
  | 'tracking'
  | 'transactions'
  | 'profile'
  | 'about'
  | 'price-alerts'
  | 'support-tickets'
  | 'faq'
  | 'terms'
  | 'privacy'
  | 'refund-policy'
  | 'agent-portal';

interface NavbarProps {
  onOpenDashboard: () => void;
  onOpenAuth: () => void;
  onNavigate: (view: AppView) => void;
  onOpenBulkPurchase?: () => void;
  onOpenWallet?: () => void;
  onFocusSearch?: () => void;
  currentView: AppView;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenDashboard,
  onOpenAuth,
  onNavigate,
  onOpenWallet,
  onFocusSearch,
  currentView
}) => {
  const { user, isAuthenticated, walletBalanceGhs } = useAuth();
  const { isDark, toggleDark } = useTheme();

  const navItems: Array<{ view: AppView; label: string }> = [
    { view: 'marketplace', label: 'Storefront' },
    { view: 'budget-planner', label: 'Rates' },
    { view: 'tracking', label: 'Track Order' },
    { view: 'agent-portal', label: 'Agent Sites' },
    { view: 'faq', label: 'FAQ' },
    { view: 'support-tickets', label: 'Support' }
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-slate-800/90 bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl transition-colors">
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-5">
        {/* Zone 1: Menu Drawer Button (mobile/tablet) + Crisp Single-Line Brand Wordmark */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            transition={{ duration: 0.15 }}
            onClick={onOpenDashboard}
            aria-label="Open BundleBay Navigation Drawer"
            className="lg:hidden flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4FAFC] dark:bg-slate-900 text-sky-700 dark:text-cyan-400 hover:border-sky-400 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </motion.button>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('marketplace');
            }}
            aria-label="BundleBayGH Home"
            className="inline-flex items-center whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            <BundleBayLogo size="sm" showWordmark />
          </a>
        </div>

        {/* Zone 2: Clean Single-Line Text Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-5 xl:gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          {navItems.map((item) => {
            const isActive = currentView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 dark:hover:text-white cursor-pointer ${
                  isActive ? 'text-sky-700 dark:text-cyan-400 font-semibold' : ''
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="navbar-active-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-sky-700 dark:bg-cyan-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Search Shortcut, Wallet Balance, Theme & Primary Account Action */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {onFocusSearch && (
            <button
              type="button"
              onClick={() => {
                if (currentView !== 'marketplace') {
                  onNavigate('marketplace');
                  setTimeout(onFocusSearch, 200);
                } else {
                  onFocusSearch();
                }
              }}
              aria-label="Focus quick bundle and SIM search"
              title="Search bundles or check MoMo name (/)"
              className="hidden xl:inline-flex items-center gap-2 px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4FAFC] dark:bg-slate-900 hover:border-sky-400 text-xs text-slate-500 dark:text-slate-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Quick Find</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-400">
                /
              </kbd>
            </button>
          )}

          {onOpenWallet && (
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.15 }}
              type="button"
              onClick={isAuthenticated ? onOpenWallet : onOpenAuth}
              title={
                isAuthenticated
                  ? `Wallet Balance: GH₵ ${walletBalanceGhs.toFixed(2)} — Click to Top Up`
                  : 'Sign in to fund BundleBay Wallet'
              }
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-900 dark:text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              {isAuthenticated ? (
                <>
                  <span className="font-mono font-bold tabular-nums">GH₵ {walletBalanceGhs.toFixed(2)}</span>
                  <Plus className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                </>
              ) : (
                <span className="hidden sm:inline">Wallet</span>
              )}
            </motion.button>
          )}

          <button
            type="button"
            onClick={toggleDark}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-cyan-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {isAuthenticated ? (
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.15 }}
              onClick={() => onNavigate('profile')}
              className={`flex items-center gap-2 px-3.5 min-h-[40px] text-xs font-semibold rounded-xl transition-colors cursor-pointer border whitespace-nowrap shrink-0 ${
                currentView === 'profile'
                  ? 'border-sky-600 bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-cyan-200'
                  : 'border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 bg-[#F4FAFC] dark:bg-slate-900 hover:border-sky-400'
              }`}
            >
              <UserIcon className="w-4 h-4 text-sky-700 dark:text-cyan-400 shrink-0" />
              <span className="hidden sm:inline max-w-[110px] truncate">{user?.displayName || 'Account'}</span>
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.15 }}
              onClick={onOpenAuth}
              className="px-4 min-h-[40px] text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-xl transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </motion.button>
          )}
        </div>
      </div>
    </header>
  );
};
