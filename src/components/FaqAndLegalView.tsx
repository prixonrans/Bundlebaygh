import React, { useState } from 'react';
import {
  HelpCircle,
  Search,
  ChevronDown,
  ShieldCheck,
  FileText,
  Scale,
  RotateCcw,
  ArrowLeft,
  MessageCircle,
  Package,
  LifeBuoy,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AppView } from './Navbar';
import { WHATSAPP_SUPPORT_URL } from '../lib/whatsapp';

interface FaqAndLegalViewProps {
  mode: 'faq' | 'terms' | 'privacy' | 'refund-policy';
  onNavigate: (view: AppView) => void;
  onOpenChatAdmin?: () => void;
}

const FAQ_ITEMS = [
  {
    category: 'Delivery & Timing',
    question: 'How long does data delivery take after Paystack payment?',
    answer:
      'Delivery times depend on the carrier gateway queue: AT (Big Time) orders deliver in ~5 minutes, Telecel bundles average ~10 minutes, and MTN Flexi/Up2U packages deliver within 1–4 hours during active network dispatch windows.'
  },
  {
    category: 'Eligibility',
    question: 'Why did my MTN number fail eligibility verification?',
    answer:
      'MTN Up2U wholesale packages only accept standard consumer prepaid MTN Ghana SIMs. Turbonet SIMs, EVD/Agent merchant SIMs, corporate postpaid lines, and barred SIMs are rejected automatically by the carrier eligibility gateway before you are charged.'
  },
  {
    category: 'Payments',
    question: 'My MoMo account was debited, why is my order still showing Awaiting Payment?',
    answer:
      'If your mobile network briefly dropped while Paystack was confirming the prompt, open Track Order, find your Order ID (BB-XXXX-XXXX-XXX) or phone number, and tap "Verify Payment Now". Paystack also notifies our webhook automatically so verified payments never go unfulfilled.'
  },
  {
    category: 'Bundles',
    question: 'Do MTN Flexi, Telecel, and AT Big Time data bundles expire?',
    answer:
      'Standard MTN Flexi and AT Big Time packages on BundleBay are Non-Expiry unless explicitly marked as "30 Days" on the bundle card. Always check the validity badge printed on the package before checkout.'
  },
  {
    category: 'Refunds',
    question: 'What happens if I send a bundle to the wrong phone number?',
    answer:
      'Carrier top-ups are irreversible once credited to a Ghanaian mobile line. Please double-check your recipient number (and use our free Number Verifier) before paying — BundleBay does not refund orders sent to an incorrect recipient number entered by the buyer.'
  },
  {
    category: 'Tracking',
    question: 'Can I track my order without signing into an account?',
    answer:
      'Yes! BundleBay supports full guest tracking on any phone or computer. Simply visit Track Order and enter either your Order Reference (BB-XXXX-XXXX-XXX) or the 10-digit Ghanaian recipient phone number.'
  }
];

export const FaqAndLegalView: React.FC<FaqAndLegalViewProps> = ({ mode, onNavigate, onOpenChatAdmin }) => {
  const [search, setSearch] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filteredFaqs = FAQ_ITEMS.filter(item => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.question.toLowerCase().includes(q) ||
      item.answer.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ id: 'faq' | 'terms' | 'privacy' | 'refund-policy'; label: string; icon: React.ReactNode }> = [
    { id: 'faq', label: 'FAQ & Delivery Guide', icon: <HelpCircle className="w-3.5 h-3.5" /> },
    { id: 'refund-policy', label: 'Refund Policy', icon: <RotateCcw className="w-3.5 h-3.5" /> },
    { id: 'terms', label: 'Terms of Service', icon: <Scale className="w-3.5 h-3.5" /> },
    { id: 'privacy', label: 'Privacy Policy', icon: <FileText className="w-3.5 h-3.5" /> }
  ];

  const heroMeta: Record<FaqAndLegalViewProps['mode'], { title: string; subtitle: string }> = {
    faq: {
      title: 'About BundleBay, Delivery Guide & FAQ',
      subtitle: 'Clear carrier ETAs, Paystack verification tips, and answers to every common question.'
    },
    'refund-policy': {
      title: 'Refund & Reversal Policy',
      subtitle: 'How failed carrier top-ups, duplicate charges, and wrong-number checks are handled.'
    },
    terms: {
      title: 'Terms of Service',
      subtitle: 'Marketplace operating rules, GHS pricing, and delivery expectations across Ghana.'
    },
    privacy: {
      title: 'Privacy Policy & Data Protection',
      subtitle: 'Minimal data processing aligned with Ghana Data Protection Act, 2012 (Act 843).'
    }
  };

  return (
    <div className="min-h-screen bg-[#F4FAFC] dark:bg-slate-950 pb-20">
      {/* Coastal Header Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#062838] via-[#0B4F6C] to-[#0284C7] text-white pt-8 pb-16 sm:pt-10 sm:pb-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-80 h-80 rounded-full bg-cyan-400/15 blur-3xl"
        />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 relative space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate('marketplace')}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Marketplace</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-cyan-100 transition-colors cursor-pointer"
            >
              <span>About the Founder</span>
            </button>
          </div>

          <div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              {heroMeta[mode].title}
            </h1>
            <p className="text-xs sm:text-sm text-cyan-100/90 mt-1.5 max-w-2xl">
              {heroMeta[mode].subtitle}
            </p>
          </div>

          {/* Sub-page Switcher */}
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-slate-950/35 border border-white/15 backdrop-blur-sm">
            {tabs.map(tab => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#062838] shadow-sm'
                      : 'text-cyan-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 -mt-8 relative z-10 space-y-6">
        {/* Carrier Dispatch Speed Summary Strip on FAQ view */}
        {mode === 'faq' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 font-black text-[11px]">
                MTN
              </div>
              <div>
                <p className="text-xs font-bold text-slate-950 dark:text-white">MTN Flexi / Up2U</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3 text-amber-500" /> 1–4 hours dispatch
                </p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0 font-black text-[11px]">
                TEL
              </div>
              <div>
                <p className="text-xs font-bold text-slate-950 dark:text-white">Telecel Ghana</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3 text-rose-500" /> ~10 mins average
                </p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-800 shadow-sm flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0 font-black text-[11px]">
                AT
              </div>
              <div>
                <p className="text-xs font-bold text-slate-950 dark:text-white">AT Big Time</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 tabular-nums">
                  <CheckCircle2 className="w-3 h-3 text-emerald-500" /> ~5 mins non-expiry
                </p>
              </div>
            </div>
          </div>
        )}

        {/* FAQ VIEW */}
        {mode === 'faq' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search topics (e.g. MTN, MoMo, refund, expiry, tracking)..."
                className="w-full pl-11 pr-4 py-3.5 text-xs sm:text-sm rounded-2xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-600 shadow-sm"
              />
            </div>

            <div className="space-y-3">
              {filteredFaqs.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div
                    key={item.question}
                    className="rounded-2xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="w-full p-5 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-sky-50/40 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-cyan-400">
                          {item.category}
                        </span>
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white mt-0.5">
                          {item.question}
                        </h3>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-sky-600' : ''
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="px-5 pb-5 pt-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800">
                            {item.answer}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* REFUND POLICY VIEW */}
        {mode === 'refund-policy' && (
          <article className="p-6 sm:p-8 rounded-3xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed shadow-sm">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                BundleBay Ghana Refund &amp; Reversal Policy
              </h2>
              <p className="text-xs text-slate-400 mt-1">Effective 2026 · Paystack Verified Merchant Policy</p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                1. Wrong Recipient Number Policy
              </h3>
              <p>
                Mobile data top-ups delivered to MTN, Telecel, or AT Ghana numbers are instantaneous and irreversible once credited by the telecom carrier. Customers are responsible for verifying the recipient number before checkout. Orders dispatched to an incorrect number entered by the customer are non-refundable.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                2. Failed Carrier Fulfillment Refunds
              </h3>
              <p>
                If Paystack confirms payment for your order (<code>payment_verified</code>) and our carrier dispatch gateway rejects or fails to deliver the bundle within the carrier SLA window, you are entitled to either an instant re-dispatch to an eligible number or a 100% Paystack refund back to your original Mobile Money or card channel.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                3. Duplicate Charges
              </h3>
              <p>
                Every BundleBay order carries an idempotency key so duplicate carrier top-ups are blocked automatically. If you experience a duplicate Paystack debit for the same order reference, open a Support Ticket with your Paystack reference or contact our WhatsApp desk for priority reconciliation within 24 hours.
              </p>
            </div>
          </article>
        )}

        {/* TERMS OF SERVICE VIEW */}
        {mode === 'terms' && (
          <article className="p-6 sm:p-8 rounded-3xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed shadow-sm">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                Terms of Service
              </h2>
              <p className="text-xs text-slate-400 mt-1">BundleBay Ghana Mobile Data Marketplace</p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                1. Service Scope &amp; Pricing
              </h3>
              <p>
                BundleBay provides prepaid mobile data bundles for MTN Ghana, Telecel Ghana, and AT Ghana denominated strictly in Ghana Cedis (GHS / GH₵). Prices and stock availability may update dynamically based on wholesale carrier availability.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                2. Delivery Estimates &amp; Carrier Maintenance
              </h3>
              <p>
                Displayed ETAs (AT ~5 mins, Telecel ~10 mins, MTN 1–4 hours) reflect typical dispatch speeds under normal carrier operation. During carrier maintenance or high queue volume, orders remain safely queued and trackable via your BB-XXXX-XXXX-XXX reference.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                3. Acceptable Use &amp; Account Integrity
              </h3>
              <p>
                Automated abuse, chargeback fraud, or attempts to bypass carrier eligibility checks may result in account suspension under Ghana electronic commerce standards.
              </p>
            </div>
          </article>
        )}

        {/* PRIVACY POLICY VIEW */}
        {mode === 'privacy' && (
          <article className="p-6 sm:p-8 rounded-3xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed shadow-sm">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                Privacy Policy &amp; Data Protection
              </h2>
              <p className="text-xs text-slate-400 mt-1">Aligned with Ghana Data Protection Act, 2012 (Act 843)</p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                1. Information We Collect
              </h3>
              <p>
                When you place a data order or sign in, BundleBay processes only the minimum data needed to fulfill your purchase: recipient Ghanaian phone number, selected package, optional receipt email, and Paystack payment reference.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                2. Payment Security
              </h3>
              <p>
                Mobile Money PINs and card credentials are never collected, viewed, or stored by BundleBay. All payments are processed directly by Paystack Ghana under PCI-DSS encryption.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                3. Data Retention &amp; Support
              </h3>
              <p>
                Order logs are retained solely for customer receipt lookups, carrier dispute resolution, and accounting integrity. You may request account review or support assistance anytime via Support Tickets or WhatsApp.
              </p>
            </div>
          </article>
        )}

        {/* Direct Action Strip */}
        <div className="p-5 sm:p-6 rounded-2xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3 text-xs">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="font-bold text-slate-950 dark:text-white">Still need help with an order?</p>
              <p className="text-slate-500 dark:text-slate-400">Track live progress, open a ticket, or message our team on WhatsApp.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('tracking')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-sky-200 dark:border-slate-700 bg-[#F4FAFC] dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-sky-50 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-sky-600" />
              <span>Track Order</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('support-tickets')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-sky-200 dark:border-slate-700 bg-[#F4FAFC] dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-sky-50 cursor-pointer"
            >
              <LifeBuoy className="w-3.5 h-3.5 text-indigo-600" />
              <span>Support Tickets</span>
            </button>
            {onOpenChatAdmin ? (
              <button
                type="button"
                onClick={onOpenChatAdmin}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat Admin</span>
              </button>
            ) : (
              <a
                href={WHATSAPP_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat Admin</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
