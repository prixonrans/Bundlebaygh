import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { AppView } from './Navbar';
import { BundleBayLogo } from './BundleBayLogo';
import { WhatsAppRolloutLauncher } from './WhatsAppRolloutLauncher';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onOpenSupport: () => void;
  onOpenChatAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate, onOpenSupport, onOpenChatAdmin }) => {
  const exploreLinks: Array<{ label: string; view: AppView }> = [
    { label: 'Storefront', view: 'marketplace' },
    { label: 'Rates & Planner', view: 'budget-planner' },
    { label: 'Price Alerts', view: 'price-alerts' },
    { label: 'Agent Sites', view: 'agent-portal' },
    { label: 'About Founder', view: 'about' }
  ];

  const deskLinks: Array<{ label: string; action: () => void }> = [
    { label: 'Track Order', action: () => onNavigate('tracking') },
    { label: 'Support Tickets', action: () => onNavigate('support-tickets') },
    { label: 'Receipts Ledger', action: () => onNavigate('transactions') },
    { label: 'FAQ & Guide', action: () => onNavigate('faq') },
    { label: 'BundleBay Assistant', action: onOpenSupport }
  ];

  return (
    <footer className="border-t bb-card-border bb-surface-card text-slate-600 dark:text-slate-400 text-xs pb-20 lg:pb-0 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Brand & Founder Summary */}
          <div className="md:col-span-4 space-y-3">
            <BundleBayLogo size="md" showWordmark />
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs">
              Ghana&apos;s reliable mobile data marketplace for non-expiry MTN, Telecel, and AT packages.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold bb-theme-text hover:underline cursor-pointer"
            >
              <span>Engineered by Prince Opoku (Prixon) →</span>
            </button>
          </div>

          {/* Aligned 2-Column Link Directory */}
          <div className="md:col-span-4 grid grid-cols-2 gap-6">
            <div>
              <span className="font-bold uppercase tracking-wider text-slate-950 dark:text-white text-[11px] block mb-2.5">
                Explore
              </span>
              <ul className="space-y-1">
                {exploreLinks.map((item) => (
                  <li key={item.view}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.view)}
                      className="w-full text-left py-1 font-medium text-slate-600 dark:text-slate-400 hover:bb-theme-text transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <span className="font-bold uppercase tracking-wider text-slate-950 dark:text-white text-[11px] block mb-2.5">
                Customer Desk
              </span>
              <ul className="space-y-1">
                {deskLinks.map((item) => (
                  <li key={item.label}>
                    <button
                      type="button"
                      onClick={item.action}
                      className="w-full text-left py-1 font-medium text-slate-600 dark:text-slate-400 hover:bb-theme-text transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Direct Support & Community Card */}
          <div className="md:col-span-4 p-4 sm:p-5 rounded-2xl bb-surface-tint border bb-card-border space-y-3">
            <div>
              <span className="font-bold uppercase tracking-wider text-slate-950 dark:text-white text-[11px] block">
                Direct Support &amp; Community
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Tap WhatsApp to reveal the Community Group link or Chat Admin privately.
              </p>
            </div>
            <div className="flex items-center justify-end pt-1">
              <WhatsAppRolloutLauncher
                variant="inline"
                label="WhatsApp"
                onOpenChatAdmin={onOpenChatAdmin}
              />
            </div>
          </div>
        </div>

        {/* Clean Bottom Legal & Verification Bar */}
        <div className="pt-5 border-t bb-card-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Paystack Verified GHS Processing · © {new Date().getFullYear()} BundleBayGH</span>
          </div>

          <div className="flex items-center flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('terms')}
              className="hover:bb-theme-text transition-colors cursor-pointer"
            >
              Terms
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="hover:bb-theme-text transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onNavigate('refund-policy')}
              className="hover:bb-theme-text transition-colors cursor-pointer"
            >
              Refund Policy
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
