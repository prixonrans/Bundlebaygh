import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  BarChart3,
  Package,
  Users,
  Settings,
  Receipt,
  LifeBuoy,
  BellRing,
  ShieldCheck,
  FileText,
  LogOut,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Send,
  Lock
} from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './firebase';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

type PortalTab =
  | 'overview'
  | 'orders'
  | 'customers'
  | 'catalogue'
  | 'transactions'
  | 'tickets'
  | 'price_alerts'
  | 'verifications'
  | 'team'
  | 'settings'
  | 'audit';

export default function App() {
  const [adminUser, setAdminUser] = useState<any>(null);
  const [adminToken, setAdminToken] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [secretInput, setSecretInput] = useState('');
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [isLoading, setIsLoading] = useState(false);

  // Operational State
  const [analytics, setAnalytics] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<any[]>([]);
  const [verificationLogs, setVerificationLogs] = useState<any[]>([]);
  const [teamAdmins, setTeamAdmins] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [systemConfig, setSystemConfig] = useState<any>(null);

  // Interactive Controls
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [internalNoteBody, setInternalNoteBody] = useState('');

  const headers = useCallback(
    async () => {
      const h: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-admin-token': adminToken,
        'x-admin-role': adminUser?.role || 'admin',
        'x-admin-email': adminUser?.email || ''
      };
      try {
        if (auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken();
          if (idToken) h['Authorization'] = `Bearer ${idToken}`;
        }
      } catch {
        // Ignore if authenticated via access key instead of Firebase
      }
      return h;
    },
    [adminToken, adminUser]
  );

  const loadAll = useCallback(async () => {
    if (!adminUser || !adminToken) return;
    setIsLoading(true);
    try {
      const h = await headers();
      const [anR, ordR, custR, prodR, txnR, tktR, altR, verR, teamR, cfgR] = await Promise.all([
        fetch(`${API_BASE}/api/admin/analytics`, { headers: h }),
        fetch(`${API_BASE}/api/admin/orders`, { headers: h }),
        fetch(`${API_BASE}/api/admin/customers`, { headers: h }),
        fetch(`${API_BASE}/api/products`),
        fetch(`${API_BASE}/api/admin/transactions`, { headers: h }),
        fetch(`${API_BASE}/api/admin/tickets`, { headers: h }),
        fetch(`${API_BASE}/api/admin/price-alerts`, { headers: h }),
        fetch(`${API_BASE}/api/admin/verifications`, { headers: h }),
        fetch(`${API_BASE}/api/admin/team`, { headers: h }),
        fetch(`${API_BASE}/api/config`)
      ]);

      if (anR.status === 401 || anR.status === 403 || ordR.status === 401 || ordR.status === 403) {
        setAdminUser(null);
        setAdminToken('');
        setAuthError('Administrative session expired or unauthorized. Please sign in again.');
        return;
      }

      if (anR.ok) setAnalytics(await anR.json());
      if (ordR.ok) setOrders((await ordR.json()).orders || []);
      if (custR.ok) setCustomers((await custR.json()).customers || []);
      if (prodR.ok) setProducts((await prodR.json()).products || []);
      if (txnR.ok) setTransactions((await txnR.json()).transactions || []);
      if (tktR.ok) setTickets((await tktR.json()).tickets || []);
      if (altR.ok) setPriceAlerts((await altR.json()).alerts || []);
      if (verR.ok) setVerificationLogs((await verR.json()).logs || []);
      if (teamR.ok) {
        const td = await teamR.json();
        setTeamAdmins(td.admins || []);
        setAuditLogs(td.auditLogs || []);
      }
      if (cfgR.ok) setSystemConfig(await cfgR.json());
    } finally {
      setIsLoading(false);
    }
  }, [adminUser, adminToken, headers]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleGoogleAdminSignIn = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const verifyRes = await fetch(`${API_BASE}/api/admin/firebase-auth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ idToken })
      });
      const data = await verifyRes.json();
      if (!verifyRes.ok || !data.success || !data.adminUser) {
        await signOut(auth).catch(() => {});
        setAuthError(data.error || `Access denied: "${cred.user.email || 'Account'}" is not an authorized BundleBay Administrator.`);
        return;
      }
      setAdminUser(data.adminUser);
      setAdminToken(data.adminToken || data.token || '');
    } catch (err: any) {
      setAuthError(err.message || 'Google Admin authentication failed.');
    }
  };

  const handleSecretKeySignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/access-link/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: secretInput.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Invalid Control Centre access key.');
      }
      setSecretInput('');
      setAdminUser(data.adminUser);
      setAdminToken(data.adminToken || data.token || '');
    } catch (err: any) {
      setAuthError(err.message);
    }
  };

  const handleToggleNetwork = async (network: string, enabled: boolean) => {
    const h = await headers();
    await fetch(`${API_BASE}/api/admin/network/toggle`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ network, enabled, adminEmail: adminUser?.email })
    });
    loadAll();
  };

  const handleCancelOrder = async (orderId: string) => {
    const code = window.prompt('Enter administrative cancellation security code:');
    if (!code) return;
    const h = await headers();
    await fetch(`${API_BASE}/api/admin/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        confirmationCode: code,
        reason: 'Cancelled from standalone Control Centre',
        adminEmail: adminUser?.email
      })
    });
    loadAll();
  };

  const handleUpdatePrice = async (bundleId: string, currentPrice: number) => {
    const raw = window.prompt('Enter new price (GH₵):', String(currentPrice));
    if (!raw) return;
    const priceGhs = Number(raw);
    if (!Number.isFinite(priceGhs) || priceGhs <= 0) return;
    const h = await headers();
    await fetch(`${API_BASE}/api/admin/products/update`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ bundleId, priceGhs, adminEmail: adminUser?.email })
    });
    loadAll();
  };

  const handleTicketReply = async (ticketId: string) => {
    if (!replyBody.trim()) return;
    const h = await headers();
    await fetch(`${API_BASE}/api/admin/tickets/${ticketId}/reply`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        body: replyBody.trim(),
        nextStatus: 'Awaiting Customer',
        adminEmail: adminUser?.email,
        adminName: adminUser?.displayName || 'BundleBay Support'
      })
    });
    setReplyBody('');
    loadAll();
  };

  const handleInternalNote = async (ticketId: string) => {
    if (!internalNoteBody.trim()) return;
    const h = await headers();
    await fetch(`${API_BASE}/api/admin/tickets/${ticketId}/internal-note`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        body: internalNoteBody.trim(),
        adminEmail: adminUser?.email,
        adminName: adminUser?.displayName
      })
    });
    setInternalNoteBody('');
    loadAll();
  };

  if (!adminUser) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 space-y-6 shadow-2xl">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-sky-600 text-white flex items-center justify-center mx-auto shadow-lg">
              <Shield className="w-7 h-7" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-white">
              BundleBay Control Centre
            </h1>
            <p className="text-xs text-slate-400">
              Dedicated administrative operations portal. Ordinary customer accounts are rejected.
            </p>
          </div>

          <button
            onClick={handleGoogleAdminSignIn}
            className="w-full py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs cursor-pointer"
          >
            Sign In with Authorized Google Admin Account
          </button>

          <div className="relative flex items-center justify-center text-[11px] text-slate-500">
            <span className="px-2 bg-slate-900">OR ACCESS TOKEN GATEWAY</span>
          </div>

          <form onSubmit={handleSecretKeySignIn} className="space-y-3">
            <input
              type="password"
              required
              value={secretInput}
              onChange={(e) => setSecretInput(e.target.value)}
              placeholder="Enter backend admin access key..."
              className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-700 bg-slate-950 text-white"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer flex items-center justify-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Enter Control Centre</span>
            </button>
          </form>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const navItems: { id: PortalTab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'catalogue', label: 'Catalogue & Outages', icon: Settings },
    { id: 'transactions', label: 'Transactions', icon: Receipt },
    { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
    { id: 'price_alerts', label: 'Price Alerts Monitor', icon: BellRing },
    { id: 'verifications', label: 'Number Verifier Logs', icon: ShieldCheck },
    { id: 'team', label: 'Admins & Permissions', icon: Shield },
    { id: 'audit', label: 'Audit Logs', icon: FileText }
  ];

  const activeTicket = tickets.find(t => t.id === selectedTicketId) || tickets[0];

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 flex flex-col">
      <header className="h-16 border-b border-slate-800 bg-slate-900/95 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-base font-extrabold text-white">
              BundleBay Control Centre
            </h1>
            <p className="text-[11px] text-cyan-400">
              {adminUser.email} · {adminUser.role}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadAll}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            onClick={() => {
              signOut(auth).catch(() => {});
              setAdminUser(null);
              setAdminToken('');
            }}
            className="px-3 py-1.5 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <aside className="w-60 border-r border-slate-800 bg-slate-900/60 p-3 space-y-1 shrink-0 overflow-y-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  activeTab === item.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'overview' && analytics && (
            <div className="space-y-6">
              <h2 className="font-display text-xl font-bold text-white">Operations Overview</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
                  <span className="text-xs text-slate-400">Verified Payment Revenue</span>
                  <div className="text-2xl font-black text-cyan-400 tabular-nums mt-1">
                    GH₵ {(analytics.verifiedPaymentRevenueGhs ?? 0).toFixed(2)}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
                  <span className="text-xs text-slate-400">Delivered Order Value</span>
                  <div className="text-2xl font-black text-emerald-400 tabular-nums mt-1">
                    GH₵ {(analytics.deliveredRevenueGhs ?? 0).toFixed(2)}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
                  <span className="text-xs text-slate-400">Open Support Tickets</span>
                  <div className="text-2xl font-black text-sky-400 tabular-nums mt-1">
                    {analytics.openTicketsCount ?? 0}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
                  <span className="text-xs text-slate-400">Active Price Alerts</span>
                  <div className="text-2xl font-black text-white tabular-nums mt-1">
                    {analytics.activeAlertsCount ?? 0} ({analytics.triggeredAlertsCount ?? 0} triggered)
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Order ID</th>
                    <th className="p-3">Recipient</th>
                    <th className="p-3">Bundle</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {orders.map(o => (
                    <tr key={o.id}>
                      <td className="p-3 font-mono text-cyan-400 font-bold">{o.id}</td>
                      <td className="p-3 font-mono">{o.recipientPhone}</td>
                      <td className="p-3">{o.bundleName}</td>
                      <td className="p-3 text-right font-mono">GH₵ {Number(o.priceGhs).toFixed(2)}</td>
                      <td className="p-3 uppercase text-[10px] font-bold">{o.lifecycleStatus}</td>
                      <td className="p-3 text-right">
                        {o.lifecycleStatus !== 'refunded' && (
                          <button
                            onClick={() => handleCancelOrder(o.id)}
                            className="px-2.5 py-1 rounded bg-rose-900/60 text-rose-200 text-[11px] font-bold cursor-pointer"
                          >
                            Cancel / Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'customers' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Name / Email</th>
                    <th className="p-3">Phone</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-center">Orders</th>
                    <th className="p-3 text-right">Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {customers.map(c => (
                    <tr key={c.uid}>
                      <td className="p-3">
                        <div className="font-bold text-white">{c.displayName}</div>
                        <div className="font-mono text-slate-400">{c.email}</div>
                      </td>
                      <td className="p-3 font-mono">{c.phone}</td>
                      <td className="p-3 uppercase text-[10px] font-bold">{c.status}</td>
                      <td className="p-3 text-center font-bold">{c.orderCount}</td>
                      <td className="p-3 text-right font-mono text-cyan-400">GH₵ {Number(c.totalSpentGhs || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'catalogue' && (
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-4">
                {(['MTN', 'Telecel', 'AT'] as const).map(net => {
                  const enabled =
                    net === 'MTN'
                      ? systemConfig?.mtnEnabled
                      : net === 'Telecel'
                      ? systemConfig?.telecelEnabled
                      : systemConfig?.atEnabled;
                  return (
                    <div key={net} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-sm text-white">{net} Network</p>
                        <p className="text-xs text-slate-400">{enabled ? 'Online' : 'Marked Out of Stock'}</p>
                      </div>
                      <button
                        onClick={() => handleToggleNetwork(net, !enabled)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          enabled ? 'bg-emerald-600 text-white' : 'bg-rose-700 text-white'
                        }`}
                      >
                        {enabled ? 'Turn Off' : 'Turn On'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Network</th>
                      <th className="p-3">Bundle</th>
                      <th className="p-3 text-right">Price (GH₵)</th>
                      <th className="p-3">Stock</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {products.map(p => (
                      <tr key={p.id}>
                        <td className="p-3 font-bold">{p.network}</td>
                        <td className="p-3">{p.name}</td>
                        <td className="p-3 text-right font-mono font-bold text-cyan-400">GH₵ {Number(p.priceGhs).toFixed(2)}</td>
                        <td className="p-3">{p.inStock ? 'In Stock' : 'Out of Stock'}</td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => handleUpdatePrice(p.id, p.priceGhs)}
                            className="px-2.5 py-1 rounded bg-sky-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Edit Price
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'transactions' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Reference</th>
                    <th className="p-3">Order ID</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Verified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {transactions.map(t => (
                    <tr key={t.id}>
                      <td className="p-3 font-mono">{t.reference}</td>
                      <td className="p-3 font-mono text-cyan-400">{t.orderId}</td>
                      <td className="p-3 text-right font-mono">GH₵ {Number(t.amountGhs).toFixed(2)}</td>
                      <td className="p-3">{t.paymentMethod}</td>
                      <td className="p-3">{t.verified ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : 'No'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'tickets' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-4 space-y-2">
                {tickets.map(t => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedTicketId(t.id)}
                    className={`w-full text-left p-4 rounded-xl border cursor-pointer ${
                      activeTicket?.id === t.id ? 'border-sky-500 bg-sky-950/40' : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <div className="flex justify-between text-xs font-mono text-cyan-400">
                      <span>{t.id}</span>
                      <span>{t.status}</span>
                    </div>
                    <p className="text-xs font-bold text-white mt-1">{t.subject}</p>
                  </button>
                ))}
              </div>
              <div className="lg:col-span-8">
                {activeTicket && (
                  <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                    <h3 className="font-bold text-white">{activeTicket.subject}</h3>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {(activeTicket.messages || []).map((m: any) => (
                        <div key={m.id} className="p-3 rounded-xl bg-slate-950 text-xs">
                          <span className="font-bold text-cyan-400">{m.senderName}: </span>
                          <span>{m.body}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder="Reply to customer..."
                        className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-700"
                      />
                      <button
                        onClick={() => handleTicketReply(activeTicket.id)}
                        className="px-4 py-2 rounded-xl bg-sky-600 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Send className="w-3.5 h-3.5" /> Reply
                      </button>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-800/40 space-y-2">
                      <p className="text-[11px] font-bold text-amber-300">Private Admin Notes (Hidden from Customer)</p>
                      {(activeTicket.internalNotes || []).map((n: any) => (
                        <p key={n.id} className="text-xs text-amber-100">{n.body}</p>
                      ))}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={internalNoteBody}
                          onChange={(e) => setInternalNoteBody(e.target.value)}
                          placeholder="Add private note..."
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-slate-950 border border-amber-800/40"
                        />
                        <button
                          onClick={() => handleInternalNote(activeTicket.id)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'price_alerts' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Bundle</th>
                    <th className="p-3 text-right">Target</th>
                    <th className="p-3 text-right">Current</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {priceAlerts.map(a => (
                    <tr key={a.id}>
                      <td className="p-3 font-mono">{a.userEmail}</td>
                      <td className="p-3">{a.bundleName}</td>
                      <td className="p-3 text-right font-mono text-cyan-400">GH₵ {Number(a.targetPriceGhs).toFixed(2)}</td>
                      <td className="p-3 text-right font-mono">GH₵ {Number(a.currentPriceGhs).toFixed(2)}</td>
                      <td className="p-3 uppercase text-[10px] font-bold">{a.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'verifications' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Phone</th>
                    <th className="p-3">Network</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Accepted</th>
                    <th className="p-3">Checked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {verificationLogs.map(v => (
                    <tr key={v.id}>
                      <td className="p-3 font-mono">{v.normalized || v.phone}</td>
                      <td className="p-3">{v.network}</td>
                      <td className="p-3 font-mono text-cyan-300">{v.apiStatus}</td>
                      <td className="p-3">{v.accepted ? 'YES' : 'NO'}</td>
                      <td className="p-3 text-slate-400">{new Date(v.checkedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'team' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Admin Email</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {teamAdmins.map(a => (
                    <tr key={a.uid}>
                      <td className="p-3 font-mono">{a.email}</td>
                      <td className="p-3 uppercase">{a.role}</td>
                      <td className="p-3">{a.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Admin</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {auditLogs.map(l => (
                    <tr key={l.id}>
                      <td className="p-3 text-slate-400">{new Date(l.timestamp).toLocaleString()}</td>
                      <td className="p-3 font-mono">{l.adminEmail}</td>
                      <td className="p-3 font-bold text-cyan-400">{l.action}</td>
                      <td className="p-3 font-mono">{l.targetRecord || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
