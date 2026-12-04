import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  Loader2,
  BellRing,
  CheckCircle2,
  Clock,
  MessageSquare,
  RotateCcw,
  Copy,
  Check,
  RefreshCw,
  Mail,
  Phone,
  Package,
  AlertTriangle,
  X,
  Zap
} from 'lucide-react';
import { AdminAiRequestNotification } from '../types';
import { BundleBayLogo } from './BundleBayLogo';

interface AdminAiCopilotPanelProps {
  requests: AdminAiRequestNotification[];
  getHeaders: () => Promise<Record<string, string>>;
  onRefreshRequests: () => Promise<void> | void;
  onStoreMutated: () => Promise<void> | void;
  onNotifyToast: (type: 'success' | 'error', message: string) => void;
  adminName?: string;
}

interface CopilotMsg {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  actionsExecuted?: string[];
  time: string;
}

const PRIORITY_STYLE: Record<string, string> = {
  urgent: 'bg-rose-50 dark:bg-rose-950/90 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700',
  high: 'bg-amber-50 dark:bg-amber-950/90 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-700',
  normal: 'bg-sky-50 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  low: 'bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 border-slate-200 dark:border-neutral-700'
};

const STATUS_STYLE: Record<string, string> = {
  new: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40',
  acknowledged: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/40',
  resolved: 'bg-slate-100 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400 border-slate-200 dark:border-neutral-700'
};

const CATEGORY_LABEL: Record<string, string> = {
  order_issue: 'Order Issue',
  custom_bulk_quote: 'Custom Bulk Quote',
  wallet_billing: 'Wallet & Billing',
  network_outage: 'Network Outage',
  feature_request: 'Feature Request',
  general_escalation: 'Customer Request'
};

function renderFormattedText(text: string): React.ReactNode {
  return text.split('\n').map((line, i) => {
    const bullet = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
    const renderBold = (raw: string) =>
      raw.split(/(\*\*[^*\n]+\*\*)/g).map((part, idx) =>
        part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
          <strong key={idx} className="font-bold">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      );

    if (bullet) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1 mt-1 first:mt-0">
          <span className="bb-theme-text font-bold shrink-0">•</span>
          <span className="flex-1">{renderBold(bullet[1])}</span>
        </div>
      );
    }
    if (!line.trim()) return <div key={i} className="h-1.5" />;
    return (
      <div key={i} className={i > 0 ? 'mt-1' : ''}>
        {renderBold(line)}
      </div>
    );
  });
}

export const AdminAiCopilotPanel: React.FC<AdminAiCopilotPanelProps> = ({
  requests,
  getHeaders,
  onRefreshRequests,
  onStoreMutated,
  onNotifyToast,
  adminName
}) => {
  const [messages, setMessages] = useState<CopilotMsg[]>([
    {
      id: 'copilot_welcome',
      role: 'assistant',
      text: `Hello ${adminName || 'Admin'}! I'm your BundleBay Control Centre AI Copilot.\n\n• **Talk to me like normal** about anything — strategy, coding, general questions, or drafting customer replies.\n• **Automate store operations**: ask me to check live revenue/orders, summarize or resolve incoming customer AI requests, pause/enable MTN/Telecel/AT, toggle maintenance mode, update bundle prices, manage promos, or adjust wallets.`,
      time: 'Ready'
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [focusedRequestId, setFocusedRequestId] = useState<string | null>(null);

  const [reqFilter, setReqFilter] = useState<'ALL' | 'new' | 'acknowledged' | 'resolved'>('ALL');
  const [updatingReqId, setUpdatingReqId] = useState<string | null>(null);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');

  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const loadHistory = async () => {
      try {
        const headers = await getHeaders();
        const res = await fetch('/api/admin/ai-chat/history', { headers });
        const data = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && Array.isArray(data.messages) && data.messages.length > 0) {
          const restored: CopilotMsg[] = data.messages.map((m: any) => ({
            id: m.id || `adm_hist_${Math.random().toString(36).slice(2)}`,
            role: m.role === 'user' ? 'user' : 'assistant',
            text: String(m.text || ''),
            actionsExecuted: Array.isArray(m.actionsExecuted) ? m.actionsExecuted : undefined,
            time: m.createdAt
              ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Saved'
          }));
          setMessages(prev => [prev[0], ...restored]);
        }
      } catch {
        // non-blocking history restore
      }
    };
    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [getHeaders]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  const focusedRequest = focusedRequestId
    ? requests.find(r => r.id === focusedRequestId) || null
    : null;

  const unreadCount = requests.filter(r => r.status === 'new').length;
  const filteredRequests = requests.filter(r => (reqFilter === 'ALL' ? true : r.status === reqFilter));

  const handleSendChat = async (overrideText?: string) => {
    const text = (overrideText || inputText).trim();
    if (!text || isSending) return;

    const userMsg: CopilotMsg = {
      id: `adm_u_${Date.now()}`,
      role: 'user',
      text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setMessages(prev => [...prev, userMsg]);
    if (!overrideText) setInputText('');
    setIsSending(true);

    try {
      const headers = await getHeaders();
      const res = await fetch('/api/admin/ai-chat', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: text,
          conversationHistory: messages.map(m => ({ role: m.role, content: m.text })),
          focusedRequestId
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessages(prev => [
          ...prev,
          {
            id: `adm_err_${Date.now()}`,
            role: 'assistant',
            text: data.error || 'Admin Copilot request failed. Please try again.',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        return;
      }

      const actionsExecuted = Array.isArray(data.actionsExecuted) ? data.actionsExecuted : [];
      setMessages(prev => [
        ...prev,
        {
          id: `adm_a_${Date.now()}`,
          role: 'assistant',
          text: data.reply || 'Done.',
          actionsExecuted,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);

      if (data.didMutateStore) {
        await onStoreMutated();
      }
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: `adm_net_${Date.now()}`,
          role: 'assistant',
          text: 'Network error reaching the Control Centre AI Copilot. Please retry.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleUpdateRequest = async (
    reqId: string,
    payload: { status?: 'new' | 'acknowledged' | 'resolved'; adminNote?: string; adminReply?: string }
  ) => {
    setUpdatingReqId(reqId);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/admin/ai-requests/${encodeURIComponent(reqId)}/status`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotifyToast('error', data.error || 'Could not update request status.');
        return;
      }
      await onRefreshRequests();
      if (payload.adminReply) {
        setReplyOpenId(null);
        setReplyDraft('');
        setNoteDraft('');
        onNotifyToast(
          'success',
          data.notifiedCustomer
            ? `Reply sent as customer notification & ${reqId} updated.`
            : `${reqId} updated (guest customer had no account email for push alert).`
        );
      } else {
        onNotifyToast('success', `${reqId} marked ${payload.status || 'updated'}.`);
      }
    } catch {
      onNotifyToast('error', 'Failed to update customer request.');
    } finally {
      setUpdatingReqId(null);
    }
  };

  const handleDiscussWithAi = (reqItem: AdminAiRequestNotification) => {
    setFocusedRequestId(reqItem.id);
    setInputText(`Let's review customer request ${reqItem.id} ("${reqItem.title}"). Suggest next steps or draft a reply.`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-white">
              AI Copilot &amp; Customer Request Notifications
            </h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                {unreadCount} New
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Converse normally with your Control Centre AI or trigger live storefront automations, and manage real-time customer requests sent by the storefront AI.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRefreshRequests()}
          className="self-start inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border bb-card-border bb-surface-card bb-card-border-hover text-xs font-semibold text-slate-700 dark:text-neutral-300 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 bb-theme-text" />
          <span>Sync Requests</span>
        </button>
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Conversational Admin AI Copilot */}
        <section className="xl:col-span-7 rounded-2xl border bb-card-border bb-surface-card flex flex-col h-[640px] overflow-hidden shadow-lg">
          {/* Chat Header */}
          <div className="px-4 py-3 border-b bb-card-border bb-drawer-head flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <BundleBayLogo size="sm" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">BundleBay Admin Copilot</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold">
                    BundleBay AI · 36 Tools
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400">Ask anything or issue full store commands (persisted)</p>
              </div>
            </div>

            {messages.length > 1 && (
              <button
                type="button"
                disabled={isSending}
                onClick={async () => {
                  setMessages([messages[0]]);
                  setFocusedRequestId(null);
                  try {
                    const headers = await getHeaders();
                    await fetch('/api/admin/ai-chat/history', { method: 'DELETE', headers });
                    onNotifyToast('success', 'Admin AI conversation cleared.');
                  } catch {
                    // ignore
                  }
                }}
                title="Reset conversation"
                className="p-1.5 rounded-lg text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Admin Prompt Chips */}
          <div className="px-3 py-2 border-b bb-card-border bb-surface-tint flex items-center gap-2 overflow-x-auto text-[11px]">
            <button
              type="button"
              onClick={() => handleSendChat('Summarize all unread customer AI requests and recommend priority actions.')}
              className="px-2.5 py-1 rounded-full bb-surface-card border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 whitespace-nowrap cursor-pointer"
            >
              Summarize unread requests
            </button>
            <button
              type="button"
              onClick={() => handleSendChat('Give me a live snapshot of store revenue, orders, wallet balances, and network status.')}
              className="px-2.5 py-1 rounded-full bb-surface-card border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 whitespace-nowrap cursor-pointer"
            >
              Live store metrics
            </button>
            <button
              type="button"
              onClick={() => handleSendChat('Check if any orders are currently in manual_review or failed status.')}
              className="px-2.5 py-1 rounded-full bb-surface-card border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 whitespace-nowrap cursor-pointer"
            >
              Flagged / failed orders
            </button>
            <button
              type="button"
              onClick={() => setInputText('Create a promo code ')}
              className="px-2.5 py-1 rounded-full bb-surface-card border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 whitespace-nowrap cursor-pointer"
            >
              + Promo via AI
            </button>
          </div>

          {/* Focused Request Banner */}
          {focusedRequest && (
            <div className="px-4 py-2 bb-theme-soft-badge border-b bb-card-border flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Focused on <strong className="font-mono">{focusedRequest.id}</strong>: {focusedRequest.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFocusedRequestId(null)}
                className="opacity-80 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Messages */}
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {messages.map(m => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl p-3.5 leading-relaxed ${
                    m.role === 'user'
                      ? 'bb-btn-cta font-semibold rounded-tr-none'
                      : 'bb-surface-tint text-slate-800 dark:text-neutral-200 border bb-card-border rounded-tl-none'
                  }`}
                >
                  <div className="break-words">{renderFormattedText(m.text)}</div>

                  {m.actionsExecuted && m.actionsExecuted.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t bb-card-border flex flex-wrap gap-1.5">
                      {m.actionsExecuted.map((act, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold"
                        >
                          <Zap className="w-2.5 h-2.5" />
                          <span>{act}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-slate-500 dark:text-neutral-500">
                  <span>{m.time}</span>
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(m.text);
                        setCopiedId(m.id);
                        setTimeout(() => setCopiedId(prev => (prev === m.id ? null : prev)), 1500);
                      }}
                      className="inline-flex items-center gap-0.5 hover:text-slate-700 dark:hover:text-neutral-300 cursor-pointer"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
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
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-slate-500 dark:text-neutral-400 text-xs py-1">
                <Loader2 className="w-4 h-4 animate-spin bb-theme-text" />
                <span>Thinking &amp; running live admin tools...</span>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={e => {
              e.preventDefault();
              handleSendChat();
            }}
            className="p-3 border-t bb-card-border bb-drawer-head flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              placeholder="Talk normally or ask AI to inspect orders, update bundles, reply to requests..."
              className="flex-1 px-3.5 py-2.5 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isSending}
              className="p-2.5 rounded-xl bb-btn-cta disabled:opacity-50 font-bold cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* RIGHT: Customer AI Request Notifications Inbox */}
        <section className="xl:col-span-5 rounded-2xl border bb-card-border bb-surface-card flex flex-col h-[640px] overflow-hidden shadow-lg">
          <div className="px-4 py-3 border-b bb-card-border bb-drawer-head flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">Customer AI Requests Inbox</h3>
            </div>

            <div className="flex items-center gap-1 text-[10px]">
              {(['ALL', 'new', 'acknowledged', 'resolved'] as const).map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setReqFilter(f)}
                  className={`px-2 py-1 rounded-lg font-bold capitalize cursor-pointer ${
                    reqFilter === f
                      ? 'bb-btn-cta'
                      : 'bb-surface-card text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white border bb-card-border'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {filteredRequests.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12 text-slate-500 dark:text-neutral-500 text-xs space-y-2">
                <BellRing className="w-8 h-8 text-slate-300 dark:text-neutral-700" />
                <p className="font-semibold text-slate-700 dark:text-neutral-400">No customer AI requests in this filter yet.</p>
                <p>
                  Whenever a customer asks the storefront AI to notify admin, report an issue, or request a custom bulk quote, it appears here immediately.
                </p>
              </div>
            ) : (
              filteredRequests.map(item => {
                const isUpdating = updatingReqId === item.id;
                const isReplying = replyOpenId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                      item.status === 'new'
                        ? 'bb-surface-card border-emerald-500/40'
                        : 'bb-surface-tint bb-card-border'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold bb-theme-text">{item.id}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold uppercase ${PRIORITY_STYLE[item.priority] || PRIORITY_STYLE.normal}`}>
                            {item.priority}
                          </span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold uppercase ${STATUS_STYLE[item.status] || STATUS_STYLE.new}`}>
                            {item.status}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-neutral-400 font-medium">
                            {CATEGORY_LABEL[item.category] || item.category}
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">{item.title}</h4>
                      </div>
                      <span className="text-[10px] text-slate-500 dark:text-neutral-500 shrink-0">
                        {new Date(item.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-700 dark:text-neutral-300 leading-relaxed">{item.summary}</p>

                    {item.customerMessage && item.customerMessage !== item.summary && (
                      <div className="p-2 rounded-lg bb-surface-card border bb-card-border text-[11px] text-slate-600 dark:text-neutral-400 italic">
                        “{item.customerMessage}”
                      </div>
                    )}

                    {/* Customer metadata */}
                    <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-600 dark:text-neutral-400">
                      {(item.customerName || item.customerEmail) && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3 bb-theme-text" />
                          <span>{item.customerName ? `${item.customerName} · ` : ''}{item.customerEmail || ''}</span>
                        </span>
                      )}
                      {item.customerPhone && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>{item.customerPhone}</span>
                        </span>
                      )}
                      {item.relatedOrderId && (
                        <span className="inline-flex items-center gap-1 font-mono bb-theme-text">
                          <Package className="w-3 h-3" />
                          <span>{item.relatedOrderId}</span>
                        </span>
                      )}
                    </div>

                    {item.adminReply && (
                      <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-[11px] text-emerald-800 dark:text-emerald-200">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">Admin Reply Sent:</span> {item.adminReply}
                      </div>
                    )}

                    {item.adminNote && (
                      <div className="text-[10px] text-slate-600 dark:text-neutral-400">
                        <span className="font-bold text-slate-800 dark:text-neutral-300">Note:</span> {item.adminNote}
                      </div>
                    )}

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t bb-card-border">
                      <button
                        type="button"
                        onClick={() => handleDiscussWithAi(item)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bb-theme-soft-badge border text-[10px] font-bold cursor-pointer"
                      >
                        <Bot className="w-3 h-3" />
                        <span>Ask AI</span>
                      </button>

                      {item.status === 'new' && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleUpdateRequest(item.id, { status: 'acknowledged' })}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bb-surface-card border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-200 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Clock className="w-3 h-3 bb-theme-text" />
                          <span>Acknowledge</span>
                        </button>
                      )}

                      {item.status !== 'resolved' && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleUpdateRequest(item.id, { status: 'resolved' })}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Resolve</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (isReplying) {
                            setReplyOpenId(null);
                          } else {
                            setReplyOpenId(item.id);
                            setReplyDraft(item.adminReply || '');
                            setNoteDraft(item.adminNote || '');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bb-surface-card border bb-card-border bb-card-border-hover bb-theme-text text-[10px] font-bold cursor-pointer ml-auto"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>Reply / Note</span>
                      </button>
                    </div>

                    {isReplying && (
                      <div className="pt-2 space-y-2 border-t bb-card-border">
                        <textarea
                          rows={2}
                          value={replyDraft}
                          onChange={e => setReplyDraft(e.target.value)}
                          placeholder={
                            item.customerEmail
                              ? `Send in-app notification reply to ${item.customerEmail}...`
                              : 'Save resolution message (guest has no account email for push alert)...'
                          }
                          className="w-full px-2.5 py-2 text-[11px] rounded-lg bb-surface-card border bb-card-border text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                        />
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={e => setNoteDraft(e.target.value)}
                          placeholder="Optional internal admin note..."
                          className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bb-surface-card border bb-card-border text-slate-900 dark:text-neutral-200 focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReplyOpenId(null)}
                            className="px-2.5 py-1 text-[10px] text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isUpdating || (!replyDraft.trim() && !noteDraft.trim())}
                            onClick={() =>
                              handleUpdateRequest(item.id, {
                                status: replyDraft.trim() ? 'resolved' : 'acknowledged',
                                adminReply: replyDraft.trim() || undefined,
                                adminNote: noteDraft.trim() || undefined
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bb-btn-cta disabled:opacity-50 text-[10px] font-bold cursor-pointer"
                          >
                            {isUpdating ? <Loader2 className="w-3 h-3 animate-spin" /> : <AlertTriangle className="w-3 h-3 hidden" />}
                            <span>Send &amp; Save</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
