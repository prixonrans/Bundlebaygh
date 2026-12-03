import React, { useState, useEffect, useCallback } from 'react';
import {
  Store,
  Copy,
  Check,
  ExternalLink,
  Plus,
  Users,
  ShoppingBag,
  TrendingUp,
  Save,
  ArrowLeft,
  Loader2,
  Edit2,
  Gift
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { AgentCustomerRecord, AgentSite, DataBundle, GiftVoucherRecord } from '../types';

interface AgentSiteWithDetails extends AgentSite {
  customers?: AgentCustomerRecord[];
  vouchers?: GiftVoucherRecord[];
}

interface AgentPortalViewProps {
  products: DataBundle[];
  onOpenAuth: () => void;
  onBackToStore: () => void;
}

export const AgentPortalView: React.FC<AgentPortalViewProps> = ({
  products,
  onOpenAuth,
  onBackToStore
}) => {
  const { isAuthenticated, user } = useAuth();
  const [sites, setSites] = useState<AgentSiteWithDetails[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Create / Edit Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [storeName, setStoreName] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [tagline, setTagline] = useState('Fast & Affordable Mobile Data Bundles');
  const [supportPhone, setSupportPhone] = useState(user?.phone || '');
  const [supportEmail, setSupportEmail] = useState(user?.email || '');
  const [markupPercent, setMarkupPercent] = useState('5');
  const [markupFixedGhs, setMarkupFixedGhs] = useState('0');
  const [expandedCustomersSiteId, setExpandedCustomersSiteId] = useState<string | null>(null);
  const [mintAmountBySite, setMintAmountBySite] = useState<Record<string, string>>({});
  const [mintRecipientBySite, setMintRecipientBySite] = useState<Record<string, string>>({});
  const [mintingSiteId, setMintingSiteId] = useState<string | null>(null);
  const [copiedVoucherCode, setCopiedVoucherCode] = useState<string | null>(null);

  const loadMySites = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/agent-sites/mine', { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.sites)) {
        setSites(data.sites);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadMySites();
  }, [loadMySites]);

  useEffect(() => {
    if (user?.phone && !supportPhone) setSupportPhone(user.phone);
    if (user?.email && !supportEmail) setSupportEmail(user.email);
  }, [user, supportPhone, supportEmail]);

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);

    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/agent-sites/mine', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: editingId || undefined,
          storeName: storeName.trim(),
          slug: editingId ? undefined : slugInput.trim() || storeName.trim(),
          tagline: tagline.trim(),
          supportPhone: supportPhone.trim(),
          supportEmail: supportEmail.trim(),
          markupPercent: Number(markupPercent) || 0,
          markupFixedGhs: Number(markupFixedGhs) || 0
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not save your storefront.');
      }

      setFeedback({
        type: 'success',
        text: editingId
          ? `Updated storefront settings for ${data.site.storeName}.`
          : `Created white-label storefront "/agent/${data.site.slug}".`
      });
      setEditingId(null);
      setStoreName('');
      setSlugInput('');
      await loadMySites();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not save storefront.' });
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (site: AgentSiteWithDetails) => {
    setEditingId(site.id);
    setStoreName(site.storeName);
    setSlugInput(site.slug);
    setTagline(site.tagline || '');
    setSupportPhone(site.supportPhone);
    setSupportEmail(site.supportEmail || '');
    setMarkupPercent(String(site.markupPercent ?? 5));
    setMarkupFixedGhs(String(site.markupFixedGhs ?? 0));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMintStoreVoucher = async (site: AgentSiteWithDetails) => {
    const rawAmt = Number(mintAmountBySite[site.id] || '10');
    if (!Number.isFinite(rawAmt) || rawAmt < 5) {
      setFeedback({ type: 'error', text: 'Enter at least GH₵ 5.00 to mint a store gift voucher from your wallet.' });
      return;
    }
    setMintingSiteId(site.id);
    setFeedback(null);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/vouchers/create', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amountGhs: rawAmt,
          recipientHint: (mintRecipientBySite[site.id] || '').trim() || undefined,
          agentSlug: site.slug,
          note: `${site.storeName} customer reward voucher`
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not create store gift voucher.');
      setMintRecipientBySite(prev => ({ ...prev, [site.id]: '' }));
      setFeedback({
        type: 'success',
        text: `Minted store voucher ${data.voucher.code} (GH₵ ${data.voucher.amountGhs.toFixed(2)}) exclusively for ${site.storeName}.`
      });
      await loadMySites();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to mint store voucher.' });
    } finally {
      setMintingSiteId(null);
    }
  };

  const handleCopyUrl = (siteSlug: string) => {
    const url = `${window.location.origin}/agent/${siteSlug}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedSlug(siteSlug);
      setTimeout(() => setCopiedSlug(prev => (prev === siteSlug ? null : prev)), 2500);
    }).catch(() => {});
  };

  const previewMarkup = (base: number) => {
    const pct = Math.max(0, Number(markupPercent) || 0);
    const fixed = Math.max(0, Number(markupFixedGhs) || 0);
    return Number((base + (base * pct) / 100 + fixed).toFixed(2));
  };

  const sampleProducts = products.slice(0, 4);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-cyan-400 hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Marketplace</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Store className="w-6 h-6 text-sky-700 dark:text-cyan-400" />
            <span>Agent Storefront Portal</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Launch your own independent white-label data website with your custom profit markup and mandatory customer registration.
          </p>
        </div>
      </div>

      {!isAuthenticated ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
          <Store className="w-10 h-10 text-sky-700 dark:text-cyan-400 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Sign in to Manage Your Agent Storefront</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Create your own branded storefront link, set custom GH₵ / % profit margins, and track your registered customers &amp; orders.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
          >
            Sign In / Create Account
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Create or Edit Storefront Form */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {editingId ? <Edit2 className="w-4 h-4 text-sky-600" /> : <Plus className="w-4 h-4 text-sky-600" />}
                <span>{editingId ? 'Edit Your Agent Storefront' : 'Launch New Agent Storefront'}</span>
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setStoreName('');
                    setSlugInput('');
                  }}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-xl text-xs border ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <form onSubmit={handleSaveSite} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Your Store Brand Name
                </label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g. Kofi Data Express"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              {!editingId && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Store URL Slug
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                    <span className="px-2.5 py-2 text-slate-500 font-mono text-[11px] border-r border-slate-200 dark:border-slate-800">
                      /agent/
                    </span>
                    <input
                      type="text"
                      value={slugInput}
                      onChange={(e) => setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                      placeholder="kofi-data"
                      className="flex-1 px-2.5 py-2 bg-transparent text-slate-900 dark:text-white font-mono focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Store Tagline
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Fast Mobile Data Storefront"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Support Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={supportPhone}
                    onChange={(e) => setSupportPhone(e.target.value)}
                    placeholder="059XXXXXXX"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Support Email
                  </label>
                  <input
                    type="email"
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    placeholder="support@yourstore.gh"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Markup (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    step="0.5"
                    value={markupPercent}
                    onChange={(e) => setMarkupPercent(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fixed (GH₵)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={markupFixedGhs}
                    onChange={(e) => setMarkupFixedGhs(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              {sampleProducts.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500">Customer Price Preview</div>
                  {sampleProducts.map((p) => (
                    <div key={p.id} className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-400">
                        {p.name} (Base ₵{p.priceGhs.toFixed(2)})
                      </span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        Sell: GH₵ {previewMarkup(p.priceGhs).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{editingId ? 'Save Storefront Changes' : 'Create Agent Storefront'}</span>
              </button>
            </form>
          </div>

          {/* Right: Existing Agent Sites & Metrics */}
          <div className="lg:col-span-7 space-y-4">
            {loading ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
                Loading your storefronts...
              </div>
            ) : sites.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
                <Store className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No Agent Storefronts Yet</p>
                <p className="text-xs text-slate-500">
                  Fill out the form on the left to generate your dedicated customer storefront URL.
                </p>
              </div>
            ) : (
              sites.map((site) => {
                const publicUrl = `${window.location.origin}/agent/${site.slug}`;
                const custList = site.customers || [];
                const isExpanded = expandedCustomersSiteId === site.id;

                return (
                  <div
                    key={site.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">{site.storeName}</h3>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                              site.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {site.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono">{publicUrl}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyUrl(site.slug)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {copiedSlug === site.slug ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>

                        <a
                          href={`/agent/${site.slug}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Visit</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => handleStartEdit(site)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                        <span className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" /> Customers
                        </span>
                        <span className="text-base font-bold text-slate-900 dark:text-white mt-0.5 block">
                          {site.registeredCustomersCount}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                        <span className="text-[11px] text-slate-500 flex items-center gap-1">
                          <ShoppingBag className="w-3.5 h-3.5" /> Orders
                        </span>
                        <span className="text-base font-bold text-slate-900 dark:text-white mt-0.5 block">
                          {site.ordersCount} ({site.completedOrdersCount} done)
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                        <span className="text-[11px] text-slate-500 flex items-center gap-1">
                          <TrendingUp className="w-3.5 h-3.5" /> Markup Earned
                        </span>
                        <span className="text-base font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5 block">
                          GH₵ {Number(site.totalMarkupEarnedGhs || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                      <span className="text-slate-500">
                        Pricing Rule: +{site.markupPercent}%{site.markupFixedGhs ? ` + GH₵ ${site.markupFixedGhs.toFixed(2)}` : ''}
                      </span>

                      <button
                        type="button"
                        onClick={() => setExpandedCustomersSiteId(isExpanded ? null : site.id)}
                        className="text-sky-700 dark:text-cyan-400 font-semibold hover:underline cursor-pointer"
                      >
                        {isExpanded ? 'Hide Registered Customers' : `View Registered Customers (${custList.length})`}
                      </button>
                    </div>

                    {/* White-Label Store Gift Vouchers (Locked to this Agent Store) */}
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" />
                          <span>Store Gift Vouchers (White-Label GIFT- Codes)</span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {(site.vouchers || []).length} issued
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min="5"
                          step="1"
                          value={mintAmountBySite[site.id] ?? '10'}
                          onChange={(e) => setMintAmountBySite(prev => ({ ...prev, [site.id]: e.target.value }))}
                          placeholder="GH₵"
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                        <input
                          type="text"
                          value={mintRecipientBySite[site.id] ?? ''}
                          onChange={(e) => setMintRecipientBySite(prev => ({ ...prev, [site.id]: e.target.value }))}
                          placeholder="Customer label (optional)"
                          className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          disabled={mintingSiteId === site.id}
                          onClick={() => handleMintStoreVoucher(site)}
                          className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold cursor-pointer whitespace-nowrap"
                        >
                          {mintingSiteId === site.id ? 'Minting...' : 'Mint Store Voucher'}
                        </button>
                      </div>
                      {(site.vouchers || []).length > 0 && (
                        <div className="space-y-1 max-h-28 overflow-y-auto pt-1">
                          {(site.vouchers || []).slice(0, 8).map((v) => (
                            <div key={v.id} className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                                {v.code} · GH₵ {v.amountGhs.toFixed(2)}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="text-slate-500 capitalize">{v.status}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(v.code);
                                    setCopiedVoucherCode(v.code);
                                    setTimeout(() => setCopiedVoucherCode(null), 2000);
                                  }}
                                  className="text-sky-700 dark:text-cyan-400 font-semibold cursor-pointer"
                                >
                                  {copiedVoucherCode === v.code ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase text-slate-500">
                            <tr>
                              <th className="py-2 px-3">Customer</th>
                              <th className="py-2 px-3">Phone</th>
                              <th className="py-2 px-3 text-center">Orders</th>
                              <th className="py-2 px-3 text-right">Spent</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {custList.map((c) => (
                              <tr key={c.id}>
                                <td className="py-2 px-3">
                                  <div className="font-semibold">{c.displayName}</div>
                                  <div className="text-[11px] text-slate-500">{c.email}</div>
                                </td>
                                <td className="py-2 px-3 font-mono">{c.phone}</td>
                                <td className="py-2 px-3 text-center font-bold">{c.ordersCount}</td>
                                <td className="py-2 px-3 text-right font-mono">GH₵ {c.totalSpentGhs.toFixed(2)}</td>
                              </tr>
                            ))}
                            {custList.length === 0 && (
                              <tr>
                                <td colSpan={4} className="py-4 text-center text-slate-500">
                                  No customers have registered under this storefront yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
