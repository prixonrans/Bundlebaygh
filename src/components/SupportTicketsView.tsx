import React, { useState, useEffect, useCallback } from 'react';
import {
  LifeBuoy,
  Plus,
  Send,
  Search,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  AlertCircle,
  MessageCircle,
  Users
} from 'lucide-react';
import { OrderRecord, SupportTicket, TicketCategory, TicketStatus } from '../types';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { WHATSAPP_GROUP_URL, WHATSAPP_SUPPORT_URL } from '../lib/whatsapp';

interface SupportTicketsViewProps {
  orders: OrderRecord[];
  onOpenAuth: () => void;
  onOpenChatAdmin?: () => void;
}

const CATEGORIES: TicketCategory[] = [
  'Payment issue',
  'Bundle not received',
  'Wrong recipient number',
  'Number verification',
  'Account problem',
  'Refund request',
  'Other'
];

export const SupportTicketsView: React.FC<SupportTicketsViewProps> = ({
  orders,
  onOpenAuth,
  onOpenChatAdmin
}) => {
  const { user, isAuthenticated } = useAuth();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create Ticket Form State
  const [showCreateForm, setShowCreateForm] = useState(true);
  const [category, setCategory] = useState<TicketCategory>('Bundle not received');
  const [subject, setSubject] = useState('');
  const [orderReference, setOrderReference] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reply State
  const [replyText, setReplyText] = useState('');
  const [isReplying, setIsReplying] = useState(false);

  // Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatus>('ALL');

  const getIdentityHeaders = () =>
    getCustomerAuthHeaders({
      'x-user-id': user?.uid || '',
      'x-user-email': user?.email || '',
      'x-user-name': user?.displayName || ''
    });

  const fetchTickets = useCallback(async () => {
    if (!isAuthenticated || !user) return;
    setIsLoading(true);
    setError(null);
    try {
      const headers = await getIdentityHeaders();
      const res = await fetch('/api/support/tickets', { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load support tickets.');
      setTickets(data.tickets || []);
      if (data.tickets?.length > 0 && !selectedTicketId) {
        setSelectedTicketId(data.tickets[0].id);
        setShowCreateForm(false);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user, selectedTicketId]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onOpenAuth();
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const headers = await getIdentityHeaders();
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          category,
          subject,
          description,
          orderReference: orderReference.trim() || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to submit support ticket.');
      setSubject('');
      setDescription('');
      setOrderReference('');
      setShowCreateForm(false);
      setSuccessMsg(`Support ticket ${data.ticket.id} opened.`);
      setSelectedTicketId(data.ticket.id);
      await fetchTickets();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId || !replyText.trim()) return;
    setError(null);
    setIsReplying(true);
    try {
      const headers = await getIdentityHeaders();
      const res = await fetch(`/api/support/tickets/${selectedTicketId}/reply`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ body: replyText })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to post reply.');
      setReplyText('');
      setTickets(prev => prev.map(t => (t.id === selectedTicketId ? data.ticket : t)));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsReplying(false);
    }
  };

  const handleCloseTicket = async (ticketId: string) => {
    try {
      const headers = await getIdentityHeaders();
      const res = await fetch(`/api/support/tickets/${ticketId}/close`, {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (res.ok && data.ticket) {
        setTickets(prev => prev.map(t => (t.id === ticketId ? data.ticket : t)));
      }
    } catch (e) {
      // silent
    }
  };

  const statusBadgeClass = (status: TicketStatus) => {
    switch (status) {
      case 'Open':
        return 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-cyan-300';
      case 'In Progress':
        return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300';
      case 'Awaiting Customer':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
      case 'Resolved':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
      case 'Closed':
        return 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
    }
  };

  const filteredTickets = tickets.filter(t => {
    if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        t.id.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.orderReference || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeTicket = tickets.find(t => t.id === selectedTicketId) || null;

  return (
    <div className="min-h-screen bg-[#F4FAFC] dark:bg-slate-950 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-sky-200/80 dark:border-slate-800 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-cyan-400 mb-2">
              <LifeBuoy className="w-4 h-4" />
              <span>Customer Support Desk</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-black text-slate-950 dark:text-white tracking-tight">
              Support Tickets
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Open a structured support ticket with optional order reference and track real-time replies from BundleBay Operations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAuthenticated && (
              <>
                <button
                  onClick={() => setShowCreateForm(!showCreateForm)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showCreateForm ? 'View Ticket Thread' : 'New Support Ticket'}</span>
                </button>
                <button
                  onClick={fetchTickets}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                </button>
              </>
            )}
            {onOpenChatAdmin ? (
              <button
                type="button"
                onClick={onOpenChatAdmin}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Chat Admin</span>
              </button>
            ) : (
              <a
                href={WHATSAPP_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Chat Admin</span>
              </a>
            )}
            <a
              href={WHATSAPP_GROUP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-600/30 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
            >
              <Users className="w-4 h-4" />
              <span>WhatsApp Group</span>
            </a>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {!isAuthenticated ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 p-12 text-center space-y-4">
            <LifeBuoy className="w-12 h-12 text-sky-700 dark:text-cyan-400 mx-auto" />
            <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
              Sign in to submit and track Support Tickets
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Every ticket is strictly protected by owner access so only you and authorized BundleBay Support staff can view your order details and conversation thread.
            </p>
            <button
              onClick={onOpenAuth}
              className="px-6 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
            >
              Sign In / Create Account
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Sidebar: Ticket List */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 p-4 space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ticket ID, subject, order ref..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Awaiting Customer">Awaiting Customer</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>

              <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                {filteredTickets.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-sky-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                    No support tickets found. Create your first ticket using the panel.
                  </div>
                ) : (
                  filteredTickets.map(ticket => (
                    <button
                      key={ticket.id}
                      onClick={() => {
                        setSelectedTicketId(ticket.id);
                        setShowCreateForm(false);
                      }}
                      className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                        selectedTicketId === ticket.id && !showCreateForm
                          ? 'bg-sky-50/90 dark:bg-sky-950/40 border-sky-500 shadow-sm'
                          : 'bg-white dark:bg-slate-900 border-sky-100 dark:border-slate-800 hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-mono text-xs font-bold text-sky-700 dark:text-cyan-400">
                          {ticket.id}
                        </span>
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${statusBadgeClass(ticket.status)}`}>
                          {ticket.status}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-950 dark:text-white line-clamp-1">
                        {ticket.subject}
                      </h3>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                        <span>{ticket.category}</span>
                        <span>{new Date(ticket.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Right Main Column: Create Form or Active Ticket Conversation */}
            <div className="lg:col-span-7">
              {showCreateForm || !activeTicket ? (
                <form
                  onSubmit={handleCreateTicket}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-5"
                >
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-slate-950 dark:text-white">
                      Open a New Support Ticket
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Provide accurate order information if applicable so support can resolve your request faster.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Issue Category
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as TicketCategory)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {CATEGORIES.map(c => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Order Reference (Optional)
                      </label>
                      <input
                        type="text"
                        list="user-order-refs"
                        value={orderReference}
                        onChange={(e) => setOrderReference(e.target.value)}
                        placeholder="e.g. BB-XXXX-XXXX-XXX"
                        className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                      <datalist id="user-order-refs">
                        {orders.slice(0, 10).map(o => (
                          <option key={o.id} value={o.id}>
                            {o.bundleName} ({o.recipientPhone})
                          </option>
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Subject
                    </label>
                    <input
                      type="text"
                      required
                      minLength={4}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Brief summary of the issue..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Detailed Description
                    </label>
                    <textarea
                      required
                      minLength={10}
                      rows={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe what happened, including recipient number or payment reference if relevant..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Submitting Ticket...' : 'Submit Support Ticket'}
                  </button>
                </form>
              ) : (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
                  {/* Ticket Detail Header */}
                  <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-[#F4FAFC] dark:bg-slate-950/50 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-sky-700 dark:text-cyan-400">
                          {activeTicket.id}
                        </span>
                        <span className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded ${statusBadgeClass(activeTicket.status)}`}>
                          {activeTicket.status}
                        </span>
                      </div>

                      {activeTicket.status !== 'Closed' && (
                        <button
                          onClick={() => handleCloseTicket(activeTicket.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Close Ticket</span>
                        </button>
                      )}
                    </div>

                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white">
                      {activeTicket.subject}
                    </h2>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <span>Category: <strong className="text-slate-700 dark:text-slate-200">{activeTicket.category}</strong></span>
                      {activeTicket.orderReference && (
                        <span>Order Ref: <strong className="font-mono text-sky-700 dark:text-cyan-400">{activeTicket.orderReference}</strong></span>
                      )}
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Opened {new Date(activeTicket.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Conversation Thread */}
                  <div className="p-6 space-y-4 max-h-[420px] overflow-y-auto">
                    {activeTicket.messages.map(msg => {
                      const isAdminMsg = msg.senderRole === 'admin';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isAdminMsg ? 'items-start' : 'items-end'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl p-4 text-xs sm:text-sm leading-relaxed ${
                              isAdminMsg
                                ? 'bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-slate-900 dark:text-slate-100'
                                : 'bg-sky-700 text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-4 mb-1 text-[11px] opacity-80 font-semibold">
                              <span>{isAdminMsg ? 'BundleBay Support' : msg.senderName}</span>
                              <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <p className="whitespace-pre-wrap">{msg.body}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Reply Input */}
                  {activeTicket.status !== 'Closed' ? (
                    <form onSubmit={handleSendReply} className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write a reply to BundleBay Support..."
                        className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={isReplying || !replyText.trim()}
                        className="px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Reply</span>
                      </button>
                    </form>
                  ) : (
                    <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-center text-xs text-slate-500">
                      This ticket is closed. Open a new ticket if you need further assistance.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
