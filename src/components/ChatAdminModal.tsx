import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  MessageCircle,
  Package,
  CreditCard,
  Layers,
  HelpCircle,
  ExternalLink,
  LifeBuoy,
  Users,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { OrderRecord } from '../types';
import { buildChatAdminUrl, WHATSAPP_GROUP_URL } from '../lib/whatsapp';

interface ChatAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders?: OrderRecord[];
  onOpenSupportTickets?: () => void;
}

type SupportTopicId = 'order' | 'payment' | 'bulk' | 'general';

interface SupportTopicOption {
  id: SupportTopicId;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
  prefix: string;
}

const SUPPORT_TOPICS: SupportTopicOption[] = [
  {
    id: 'order',
    label: 'Order & Delivery',
    hint: 'Check status or recipient delivery',
    icon: Package,
    prefix: 'Hello BundleBay Admin, I need help with an order delivery'
  },
  {
    id: 'payment',
    label: 'Payment & Wallet',
    hint: 'MoMo debit, top-up, or verification',
    icon: CreditCard,
    prefix: 'Hello BundleBay Admin, I need help with a payment or wallet top-up'
  },
  {
    id: 'bulk',
    label: 'Bulk / Custom Order',
    hint: 'Multi-recipient pricing or large orders',
    icon: Layers,
    prefix: 'Hello BundleBay Admin, I would like to place a bulk or custom order'
  },
  {
    id: 'general',
    label: 'General Question',
    hint: 'SIM eligibility, store info, or account',
    icon: HelpCircle,
    prefix: 'Hello BundleBay Admin, I have a quick question'
  }
];

export const ChatAdminModal: React.FC<ChatAdminModalProps> = ({
  isOpen,
  onClose,
  orders = [],
  onOpenSupportTickets
}) => {
  const [topicId, setTopicId] = useState<SupportTopicId>('order');
  const [orderRefInput, setOrderRefInput] = useState('');
  const [customNote, setCustomNote] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const recentOrders = useMemo(() => orders.slice(0, 4), [orders]);
  const selectedTopic = useMemo(
    () => SUPPORT_TOPICS.find((t) => t.id === topicId) || SUPPORT_TOPICS[0],
    [topicId]
  );

  const composedMessage = useMemo(() => {
    const lines = [selectedTopic.prefix];
    const cleanRef = orderRefInput.trim();
    const cleanNote = customNote.trim();
    if (cleanRef) lines.push(`Reference / Phone: ${cleanRef}`);
    if (cleanNote) lines.push(`Details: ${cleanNote}`);
    return lines.join('\n');
  }, [selectedTopic, orderRefInput, customNote]);

  const chatHref = useMemo(() => buildChatAdminUrl(composedMessage), [composedMessage]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-3 sm:p-5 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-md"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="chat-admin-modal-title"
            initial={{ opacity: 0, y: 36, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28, mass: 0.85 }}
            className="relative z-20 w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-sky-200/80 dark:border-slate-800 shadow-[0_24px_64px_-16px_rgba(2,132,199,0.28)] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Coastal Header */}
            <div className="px-5 py-4 sm:px-6 bg-gradient-to-br from-[#062838] via-[#0B4F6C] to-[#0284C7] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="chat-admin-modal-title"
                    className="font-display text-lg font-bold tracking-tight truncate"
                  >
                    Chat Admin
                  </h2>
                  <p className="text-xs text-cyan-100/90 truncate">
                    Direct BundleBay desk · Fast human reply
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Chat Admin"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
              {/* Topic Selection */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  What do you need help with?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SUPPORT_TOPICS.map((topic) => {
                    const Icon = topic.icon;
                    const active = topic.id === topicId;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => setTopicId(topic.id)}
                        className={`min-h-[56px] p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          active
                            ? 'border-sky-600 dark:border-cyan-400 bg-sky-50/80 dark:bg-cyan-950/30 text-slate-950 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 bg-[#F4FAFC]/60 dark:bg-slate-950/40 text-slate-700 dark:text-slate-300 hover:border-sky-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            active ? 'text-sky-700 dark:text-cyan-400' : 'text-slate-400'
                          }`}
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold leading-snug">
                            {topic.label}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                            {topic.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Order Reference / Recent Order Selector */}
              <div className="space-y-2">
                <label
                  htmlFor="chat-admin-order-ref"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Order ID or Ghana Number <span className="font-normal text-slate-400">(optional)</span>
                </label>

                {recentOrders.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {recentOrders.map((ord) => {
                      const active = orderRefInput.trim() === ord.id;
                      return (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => setOrderRefInput(active ? '' : ord.id)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-sky-600 dark:border-cyan-400 bg-sky-600 text-white dark:bg-cyan-500 dark:text-slate-950 font-semibold'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                          }`}
                        >
                          {ord.id} · {ord.network} {ord.bundleSize || ord.bundleName}
                        </button>
                      );
                    })}
                  </div>
                )}

                <input
                  id="chat-admin-order-ref"
                  type="text"
                  value={orderRefInput}
                  onChange={(e) => setOrderRefInput(e.target.value)}
                  placeholder="e.g. BB-XXXX-XXXX-XXX or 024XXXXXXX"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-600 dark:focus:border-cyan-400"
                />
              </div>

              {/* Optional Short Note */}
              <div className="space-y-1.5">
                <label
                  htmlFor="chat-admin-note"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Message <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  id="chat-admin-note"
                  rows={2}
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Briefly describe what happened or what you need..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-600 dark:focus:border-cyan-400 resize-none"
                />
              </div>

              {/* Privacy Note */}
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Opens a direct admin chat with your topic pre-filled for faster resolution.</span>
              </div>
            </div>

            {/* Action Footer */}
            <div className="px-5 py-4 sm:px-6 bg-[#F4FAFC] dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 space-y-2.5 shrink-0">
              <a
                href={chatHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Start Chat with Admin</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </a>

              <div className="grid grid-cols-2 gap-2">
                {onOpenSupportTickets && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSupportTickets();
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LifeBuoy className="w-3.5 h-3.5 text-sky-700 dark:text-cyan-400 shrink-0" />
                    <span>Support Ticket</span>
                  </button>
                )}

                <a
                  href={WHATSAPP_GROUP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`min-h-[40px] px-3 py-2 rounded-xl border border-emerald-600/30 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    onOpenSupportTickets ? '' : 'col-span-2'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp Group</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
