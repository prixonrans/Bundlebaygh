import React from 'react';
import { MessageCircle, ShieldCheck, Users } from 'lucide-react';
import { AppView } from './Navbar';
import { BundleBayLogo } from './BundleBayLogo';
import { WHATSAPP_GROUP_URL } from '../lib/whatsapp';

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
    <footer className="border-t border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 text-xs pb-20 lg:pb-0">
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
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-700 dark:text-cyan-400 hover:underline cursor-pointer"
            >
              <span>Engineered by Prince Opoku (Prixon) →</span>
            </button>
          </div>

          {/* Aligned 2-Column Link Directory (stays 2 columns even on phones) */}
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
                      className="w-full text-left py-1 font-medium text-slate-600 dark:text-slate-400 hover:text-sky-700 dark:hover:text-cyan-400 transition-colors cursor-pointer whitespace-nowrap"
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
                      className="w-full text-left py-1 font-medium text-slate-600 dark:text-slate-400 hover:text-sky-700 dark:hover:text-cyan-400 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Direct Support & Community Card */}
          <div className="md:col-span-4 p-4 sm:p-5 rounded-2xl bg-[#F4FAFC] dark:bg-slate-950/60 border border-sky-200/70 dark:border-slate-800 space-y-3">
            <div>
              <span className="font-bold uppercase tracking-wider text-slate-950 dark:text-white text-[11px] block">
                Direct Support &amp; Community
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Chat directly with an admin for order help or join the community for restock updates.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenChatAdmin}
                className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Chat Admin</span>
              </button>
              <a
                href={WHATSAPP_GROUP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-600/30 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold text-xs transition-colors whitespace-nowrap"
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>WhatsApp Group</span>
              </a>
            </div>
          </div>
        </div>

        {/* Clean Bottom Legal & Verification Bar */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Paystack Verified GHS Processing · © {new Date().getFullYear()} BundleBayGH</span>
          </div>

          <div className="flex items-center flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('terms')}
              className="hover:text-sky-700 dark:hover:text-cyan-400 transition-colors cursor-pointer"
            >
              Terms
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="hover:text-sky-700 dark:hover:text-cyan-400 transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onNavigate('refund-policy')}
              className="hover:text-sky-700 dark:hover:text-cyan-400 transition-colors cursor-pointer"
            >
              Refund Policy
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
