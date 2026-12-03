import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  Loader2,
  ExternalLink,
  Bot,
  Globe,
  ArrowRight,
  RotateCcw,
  Copy,
  Check,
  Mic,
  MicOff,
  ShoppingBag,
  Layers,
  BellPlus,
  Star,
  Package,
  Compass,
  BellRing,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AssistantAction, OrderRecord } from '../types';
import { WHATSAPP_GROUP_URL, WHATSAPP_SUPPORT_URL } from '../lib/whatsapp';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { BundleBayLogo } from './BundleBayLogo';

interface AIAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  userOrders: OrderRecord[];
  onTrackOrder: (orderId: string) => void;
  onExecuteAction?: (action: AssistantAction) => Promise<string | void> | void;
  agentSlug?: string;
  brandName?: string;
  supportPhone?: string;
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  orderCard?: {
    id: string;
    status: string;
    network: string;
    bundleName: string;
    recipientPhone: string;
    eta?: string;
  };
  actions?: AssistantAction[];
  actionStatus?: Record<number, string>;
  webSources?: Array<{ title: string; uri: string }>;
  isAiGrounded?: boolean;
  time: string;
}

const URL_AND_BOLD_TOKEN_REGEX = /(https?:\/\/[^\s<]+|princexai\.ai\.studio(?:\/[^\s<]*)?|\*\*[^*\n]+\*\*)/gi;

function renderInlineTokens(text: string): React.ReactNode {
  const parts = text.split(URL_AND_BOLD_TOKEN_REGEX);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^(https?:\/\/|princexai\.ai\.studio)/i.test(part)) {
      const cleanPart = part.replace(/[.,!?;:)\]]+$/, '');
      const trailing = part.slice(cleanPart.length);
      const href = cleanPart.startsWith('http') ? cleanPart : `https://${cleanPart}`;
      return (
        <React.Fragment key={idx}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline font-bold text-sky-700 dark:text-cyan-400 hover:text-sky-900 dark:hover:text-cyan-300 break-all"
          >
            <span>{cleanPart}</span>
            <ExternalLink className="w-2.5 h-2.5 shrink-0 inline" />
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderMessageWithLinks(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const bulletMatch = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
    if (bulletMatch) {
      return (
        <div key={lineIdx} className="flex items-start gap-1.5 pl-1 mt-1 first:mt-0">
          <span className="text-sky-600 dark:text-cyan-400 font-bold shrink-0">•</span>
          <span className="flex-1">{renderInlineTokens(bulletMatch[1])}</span>
        </div>
      );
    }
    if (!line.trim()) {
      return <div key={lineIdx} className="h-1.5" />;
    }
    return (
      <div key={lineIdx} className={lineIdx > 0 ? 'mt-1' : ''}>
        {renderInlineTokens(line)}
      </div>
    );
  });
}

function getOrCreateAiSessionId(agentSlug?: string): string {
  const storageKey = agentSlug ? `agent_ai_session_${agentSlug}` : 'bundlebay_ai_session_id';
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && existing.length >= 6) return existing;
    const created = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(storageKey, created);
    return created;
  } catch {
    return 's_browser_fallback';
  }
}

function buildInitialWelcomeMessage(brandName?: string): ChatMessage {
  if (brandName) {
    return {
      id: 'msg_welcome',
      role: 'assistant',
      text: `Welcome to **${brandName}**! Ask any question at all — bundle prices, MTN/Telecel/AT rates, wallet top-ups, or general questions.`,
      time: 'Just now'
    };
  }
  return {
    id: 'msg_welcome',
    role: 'assistant',
    text: "Akwaaba! I'm the BundleBay Smart AI. **Ask me any question at all** — data bundles, Ghana telecoms, coding, math, school, business, or everyday chat.\n\nI can also automate your storefront tasks: compare live MTN/Telecel/AT rates, pre-fill 1-click single or bulk checkout, verify SIM & MoMo names, calculate wallet top-up fees (4% Paystack), track orders, or **send urgent requests straight to the Admin Control Centre**.",
    time: 'Just now'
  };
}

export const AIAssistantModal: React.FC<AIAssistantModalProps> = ({
  isOpen,
  onClose,
  userOrders,
  onTrackOrder,
  onExecuteAction,
  agentSlug,
  brandName,
  supportPhone
}) => {
  const { user, walletBalanceGhs } = useAuth();
  const [sessionId] = useState<string>(() => getOrCreateAiSessionId(agentSlug));
  const [messages, setMessages] = useState<ChatMessage[]>(() => [buildInitialWelcomeMessage(brandName)]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [aiMode, setAiMode] = useState<'grounded' | 'offline'>('grounded');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [runningActionKey, setRunningActionKey] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const supportsSpeech =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadPersistedHistory = async () => {
      try {
        const headers = await getCustomerAuthHeaders();
        const params = new URLSearchParams({ sessionId });
        if (agentSlug) params.set('agentSlug', agentSlug);
        const res = await fetch(`/api/support/ai-chat/history?${params.toString()}`, { headers });
        const data = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && Array.isArray(data.messages) && data.messages.length > 0) {
          const restored: ChatMessage[] = data.messages.map((m: any) => ({
            id: m.id || `hist_${Math.random().toString(36).slice(2)}`,
            role: m.role === 'user' ? 'user' : 'assistant',
            text: String(m.text || ''),
            actions: Array.isArray(m.actions) ? m.actions : undefined,
            isAiGrounded: m.role === 'assistant',
            time: m.createdAt
              ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Saved'
          }));
          setMessages([buildInitialWelcomeMessage(brandName), ...restored]);
        }
      } catch {
        // non-blocking history restore
      }
    };

    loadPersistedHistory();
    return () => {
      cancelled = true;
    };
  }, [isOpen, sessionId, agentSlug, brandName, user?.uid]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore speech cleanup errors
      }
    };
  }, []);

  const handleToggleVoice = () => {
    if (!supportsSpeech) return;
    if (isListening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechCtor) return;

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'en-GH';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event: any) => {
        const transcript = String(event?.results?.[0]?.[0]?.transcript || '').trim();
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId((prev) => (prev === id ? null : prev)), 2000);
    }).catch(() => {});
  };

  const handleRunAction = async (msgId: string, actionIdx: number, action: AssistantAction) => {
    if (!onExecuteAction) {
      if (action.type === 'track_order') {
        onTrackOrder(action.orderId);
        onClose();
      }
      return;
    }

    const key = `${msgId}_${actionIdx}`;
    setRunningActionKey(key);
    try {
      const statusMsg = await onExecuteAction(action);
      if (statusMsg) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? { ...m, actionStatus: { ...(m.actionStatus || {}), [actionIdx]: statusMsg } }
              : m
          )
        );
      }
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionStatus: {
                  ...(m.actionStatus || {}),
                  [actionIdx]: err?.message || 'Action could not complete'
                }
              }
            : m
        )
      );
    } finally {
      setRunningActionKey(null);
    }
  };

  const getActionIcon = (type: AssistantAction['type']) => {
    switch (type) {
      case 'open_checkout':
        return <ShoppingBag className="w-3.5 h-3.5 shrink-0" />;
      case 'open_bulk_checkout':
        return <Layers className="w-3.5 h-3.5 shrink-0" />;
      case 'create_price_alert':
        return <BellPlus className="w-3.5 h-3.5 shrink-0" />;
      case 'save_favorite_number':
        return <Star className="w-3.5 h-3.5 shrink-0" />;
      case 'track_order':
        return <Package className="w-3.5 h-3.5 shrink-0" />;
      case 'notify_admin':
        return <BellRing className="w-3.5 h-3.5 shrink-0 text-emerald-500" />;
      case 'clear_failed_orders':
        return <Trash2 className="w-3.5 h-3.5 shrink-0 text-rose-500" />;
      default:
        return <Compass className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  const handleResetChat = async () => {
    if (isLoading) return;
    setMessages([
      {
        ...buildInitialWelcomeMessage(brandName),
        id: `msg_welcome_${Date.now()}`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    setInputText('');
    try {
      const headers = await getCustomerAuthHeaders();
      const params = new URLSearchParams({ sessionId });
      if (agentSlug) params.set('agentSlug', agentSlug);
      await fetch(`/api/support/ai-chat/history?${params.toString()}`, {
        method: 'DELETE',
        headers
      });
    } catch {
      // ignore reset errors
    }
  };

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      role: 'user',
      text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    setIsLoading(true);

    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/support/ai-chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: text,
          sessionId,
          agentSlug: agentSlug || undefined,
          conversationHistory: messages.map(m => ({ role: m.role, content: m.text })),
          context: {
            orders: userOrders,
            customer: user
              ? {
                  uid: user.uid,
                  name: user.displayName,
                  email: user.email,
                  phone: user.phone,
                  walletBalanceGhs
                }
              : null
          }
        })
      });

      const activeBrandLabel = brandName || (agentSlug ? 'Storefront' : 'BundleBay');
      const activeSupportContact = brandName || agentSlug
        ? (supportPhone ? `WhatsApp at ${supportPhone}` : `${activeBrandLabel} support`)
        : 'our Chat Admin support desk';

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiMode('offline');
        const errMsg: ChatMessage = {
          id: `bot_limit_${Date.now()}`,
          role: 'assistant',
          text: data.error || `Our support line is busy right now. Please wait a moment or message ${activeSupportContact}.`,
          orderCard: data.matchedOrder || undefined,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setMessages(prev => [...prev, errMsg]);
        return;
      }

      setAiMode(data.isAiGrounded ? 'grounded' : 'offline');
      const actionsList: AssistantAction[] | undefined = Array.isArray(data.actions) ? data.actions : undefined;
      const clearedIds: string[] = Array.isArray(data.clearedOrderIds) ? data.clearedOrderIds : [];
      const initialActionStatus: Record<number, string> = {};

      if (clearedIds.length > 0 && onExecuteAction) {
        try {
          const clearedStatus = await onExecuteAction({
            type: 'clear_failed_orders',
            label: `Clear ${clearedIds.length} Failed Order${clearedIds.length === 1 ? '' : 's'}`,
            clearedIds
          });
          if (actionsList) {
            actionsList.forEach((act, idx) => {
              if (act.type === 'clear_failed_orders') {
                initialActionStatus[idx] = clearedStatus || `Cleared ${clearedIds.length} failed ${clearedIds.length === 1 ? 'order' : 'orders'}`;
              }
            });
          }
        } catch {
          // non-blocking
        }
      }

      const botMsg: ChatMessage = {
        id: `bot_${Date.now()}`,
        role: 'assistant',
        text: data.reply || `I'm here to assist with your ${activeBrandLabel} orders. If you need urgent live support, contact ${activeSupportContact}.`,
        orderCard: data.matchedOrder || undefined,
        actions: actionsList,
        actionStatus: Object.keys(initialActionStatus).length > 0 ? initialActionStatus : undefined,
        webSources: data.webSources || undefined,
        isAiGrounded: Boolean(data.isAiGrounded),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, botMsg]);
    } catch {
      const activeSupportContact = brandName || agentSlug
        ? (supportPhone ? `WhatsApp at ${supportPhone}` : `${brandName || 'store'} support`)
        : 'our Chat Admin support desk';
      setMessages(prev => [
        ...prev,
        {
          id: `bot_err_${Date.now()}`,
          role: 'assistant',
          text: `Our AI support link is currently reconnecting. For urgent assistance, please contact ${activeSupportContact}.`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex items-end sm:items-center justify-end sm:justify-center p-0 sm:p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-md"
          />

          {/* Smooth Slide-In Assistant Window */}
          <motion.div
            initial={{ opacity: 0, y: 52, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 330, damping: 28 }}
            className="relative z-10 w-full sm:max-w-md h-[90vh] sm:h-[620px] bg-white/98 dark:bg-slate-900/98 backdrop-blur-xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-sky-200/80 dark:border-slate-800 flex flex-col overflow-hidden"
          >
        
        {/* Header */}
        <div className="p-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-950/50">
          <div className="flex items-center gap-2.5">
            {brandName || agentSlug ? (
              <div className="w-8 h-8 rounded-full bg-neutral-900 text-white flex items-center justify-center font-bold shadow-sm">
                <Bot className="w-4 h-4" />
              </div>
            ) : (
              <BundleBayLogo size="sm" />
            )}
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                  {brandName ? `${brandName} Assistant` : 'BundleBay Assistant'}
                </h3>
                <span className={`flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${
                  aiMode === 'grounded'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                }`}>
                  <Globe className="w-2.5 h-2.5" />{' '}
                  {aiMode === 'grounded' ? (brandName ? `${brandName} AI` : 'BundleBay AI') : 'AI Unavailable'}
                </span>
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Smart AI · Ask Anything &amp; Storefront Automation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {messages.length > 1 && (
              <button
                type="button"
                onClick={handleResetChat}
                disabled={isLoading}
                title="Start New Conversation"
                className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quick prompt chips */}
        <div className="px-3 py-2 bg-neutral-100/70 dark:bg-neutral-800/40 border-b border-neutral-200/60 dark:border-neutral-800 flex items-center gap-2 overflow-x-auto text-[11px] no-scrollbar">
          <button
            onClick={() => handleSend("What is the best value data bundle I can get for GH₵ 50?")}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 whitespace-nowrap text-neutral-700 dark:text-neutral-300 hover:border-amber-400 cursor-pointer"
          >
            Best for GH₵ 50
          </button>
          <button
            onClick={() => handleSend("Prepare quick checkout for 10GB MTN data")}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 whitespace-nowrap text-neutral-700 dark:text-neutral-300 hover:border-amber-400 cursor-pointer"
          >
            Quick Buy 10GB MTN
          </button>
          <button
            onClick={() => handleSend("Split GH₵ 100 across 0591234567 MTN and 0501234567 Telecel")}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 whitespace-nowrap text-neutral-700 dark:text-neutral-300 hover:border-amber-400 cursor-pointer"
          >
            Smart Split GH₵ 100
          </button>
          <button
            onClick={() => handleSend("Verify network & MoMo registration for 0591234567")}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 whitespace-nowrap text-neutral-700 dark:text-neutral-300 hover:border-amber-400 cursor-pointer"
          >
            Check SIM &amp; MoMo
          </button>
          <button
            onClick={() => handleSend("Are there any active promo codes right now?")}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 whitespace-nowrap text-neutral-700 dark:text-neutral-300 hover:border-amber-400 cursor-pointer"
          >
            Active Promos
          </button>
          <button
            onClick={() => setInputText("Notify Admin about my request: ")}
            className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 whitespace-nowrap text-emerald-800 dark:text-emerald-300 font-semibold hover:border-emerald-400 cursor-pointer"
          >
            Notify Admin
          </button>
          {userOrders[0] && (
            <button
              onClick={() => handleSend(`Track my order ${userOrders[0].id}`)}
              className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 whitespace-nowrap text-amber-900 dark:text-amber-300 font-bold cursor-pointer"
            >
              Track {userOrders[0].id}
            </button>
          )}
          {(() => {
            const failedCount = userOrders.filter(
              (o) => o.lifecycleStatus === 'failed' && o.paymentStatus !== 'verified'
            ).length;
            if (failedCount === 0) return null;
            return (
              <button
                onClick={() => handleSend('Clear my failed orders')}
                className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 whitespace-nowrap text-rose-700 dark:text-rose-300 font-semibold hover:border-rose-400 cursor-pointer"
              >
                Clear Failed ({failedCount})
              </button>
            );
          })()}
        </div>

        {/* Message Thread */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {messages.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl p-3 leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-amber-500 text-neutral-950 font-medium rounded-tr-none'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-tl-none border border-neutral-200 dark:border-neutral-700/60'
                }`}
              >
                <div className="break-words">{renderMessageWithLinks(m.text)}</div>

                {/* Web Citations */}
                {m.webSources && m.webSources.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-neutral-200/60 dark:border-neutral-700/60 text-[10px] space-y-1">
                    <span className="text-neutral-400 font-semibold block">Sources & Web Knowledge:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {m.webSources.map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-amber-700 dark:text-amber-400 hover:underline"
                        >
                          <Globe className="w-2.5 h-2.5" />
                          <span className="max-w-[150px] truncate">{src.title}</span>
                          <ExternalLink className="w-2 h-2" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Automated Action Buttons */}
                {m.actions && m.actions.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-neutral-200/60 dark:border-neutral-700/60 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-cyan-400 block">
                      Quick Actions
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {m.actions.map((act, idx) => {
                        const actionKey = `${m.id}_${idx}`;
                        const doneText = m.actionStatus?.[idx];
                        const isBusy = runningActionKey === actionKey;
                        const isPrimary =
                          act.type === 'open_checkout' || act.type === 'open_bulk_checkout';
                        return (
                          <button
                            key={actionKey}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRunAction(m.id, idx, act)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer disabled:opacity-60 ${
                              isPrimary
                                ? 'bg-sky-700 hover:bg-sky-800 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 shadow-xs'
                                : 'bg-white dark:bg-neutral-900 hover:bg-sky-50 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-600'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : doneText ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : (
                              getActionIcon(act.type)
                            )}
                            <span>{doneText || act.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Optional attached order inspection card */}
                {m.orderCard && (
                  <div className="mt-3 p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-left space-y-2 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-black text-amber-600 dark:text-amber-400 text-xs">
                        {m.orderCard.id}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                        {m.orderCard.network} Ghana
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
                      <span className="font-semibold text-neutral-900 dark:text-white">{m.orderCard.bundleName}</span> to <span className="font-mono">{m.orderCard.recipientPhone}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-neutral-100 dark:border-neutral-800 text-[11px]">
                      <span className="font-semibold capitalize text-neutral-900 dark:text-white flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${m.orderCard.status === 'completed' ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
                        {m.orderCard.status.replace('_', ' ')}
                      </span>
                      <button
                        onClick={() => {
                          onTrackOrder(m.orderCard!.id);
                          onClose();
                        }}
                        className="text-amber-600 dark:text-amber-400 hover:underline font-bold cursor-pointer flex items-center gap-1"
                      >
                        Track Live Stepper <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1 px-1">
                <span className="text-[10px] text-neutral-400">{m.time}</span>
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(m.id, m.text)}
                    className="inline-flex items-center gap-0.5 text-[10px] text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                    title="Copy reply"
                  >
                    {copiedMsgId === m.id ? (
                      <>
                        <Check className="w-2.5 h-2.5 text-emerald-500" />
                        <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-2.5 h-2.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </motion.div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 text-neutral-400 text-xs py-2">
              <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
              <span>Thinking with live storefront &amp; telecom data...</span>
            </div>
          )}
        </div>

        {/* Escalation bar */}
        <div className="px-4 py-2 bg-neutral-50 dark:bg-neutral-950/40 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-neutral-500">Need human help or updates?</span>
          <div className="flex items-center gap-3">
            {!agentSlug && (
              <a
                href={WHATSAPP_GROUP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-600 dark:text-cyan-400 hover:underline font-bold flex items-center gap-1"
              >
                Join WA Group <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {(!agentSlug || Boolean(supportPhone)) && (
              <a
                href={
                  supportPhone
                    ? `https://wa.me/${supportPhone.replace(/\D/g, '').replace(/^0/, '233')}`
                    : WHATSAPP_SUPPORT_URL
                }
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-600 dark:text-emerald-400 hover:underline font-bold flex items-center gap-1"
              >
                {brandName || agentSlug ? `Support (${supportPhone})` : 'Chat Admin'}{' '}
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-neutral-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-center gap-2"
        >
          {supportsSpeech && (
            <button
              type="button"
              onClick={handleToggleVoice}
              title={isListening ? 'Stop voice input' : 'Speak your request'}
              className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                isListening
                  ? 'bg-rose-500 border-rose-500 text-white animate-pulse'
                  : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isListening
                ? 'Listening for your voice...'
                : 'Ask anything — bundles, MoMo checks, admin requests, coding, or life...'
            }
            className="flex-1 px-3.5 py-2.5 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || isLoading}
            className="p-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-neutral-950 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

