import React, { useState, useEffect, useCallback } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Trash2,
  Edit3,
  Plus,
  RefreshCw,
  ArrowRight,
  Clock,
  Info,
  AlertCircle
} from 'lucide-react';
import { DataBundle, MobileNetwork, PriceAlert } from '../types';
import { useAuth } from '../context/AuthContext';
import { getCustomerAuthHeaders } from '../lib/authHeaders';

interface PriceAlertsViewProps {
  products: DataBundle[];
  preselectedBundleId?: string;
  onOpenAuth: () => void;
  onBuyBundle: (bundle: DataBundle) => void;
}

export const PriceAlertsView: React.FC<PriceAlertsViewProps> = ({
  products,
  preselectedBundleId,
  onOpenAuth,
  onBuyBundle
}) => {
  const { user, isAuthenticated } = useAuth();

  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [telemetry, setTelemetry] = useState<{ schedulerActive?: boolean; intervalSeconds?: number; lastRunAt?: string }>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create form
  const [networkFilter, setNetworkFilter] = useState<MobileNetwork>('MTN');
  const [selectedBundleId, setSelectedBundleId] = useState<string>(preselectedBundleId || '');
  const [targetPriceInput, setTargetPriceInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline Edit
  const [editingAlertId, setEditingAlertId] = useState<string | null>(null);
  const [editTargetInput, setEditTargetInput] = useState<string>('');

  // List filter
  const [statusTab, setStatusTab] = useState<'all' | 'active' | 'triggered' | 'paused'>('all');

  useEffect(() => {
    if (preselectedBundleId) {
      const found = products.find(p => p.id === preselectedBundleId);
      if (found) {
        setNetworkFilter(found.network);
        setSelectedBundleId(found.id);
        setTargetPriceInput(Math.max(1, Number((found.priceGhs * 0.9).toFixed(2))).toString());
      }
    } else if (!selectedBundleId && products.length > 0) {
      const firstNet = products.find(p => p.network === networkFilter) || products[0];
      if (firstNet) {
        setSelectedBundleId(firstNet.id);
        setTargetPriceInput(Math.max(1, Number((firstNet.priceGhs * 0.9).toFixed(2))).toString());
      }
    }
  }, [preselectedBundleId, products, networkFilter]);

  const getIdentityHeaders = () =>
    getCustomerAuthHeaders({
      'x-user-id': user?.uid || '',
      'x-user-email': user?.email || '',
      'x-user-name': user?.displayName || ''
    });

  const fetchAlerts = useCallback(async () => {
    if (!isAuthenticated || !user) return;
    setIsLoading(true);
    setError(null);
    try {
      const headers = await getIdentityHeaders();
      const res = await fetch('/api/price-alerts', { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load price alerts.');
      setAlerts(data.alerts || []);
      setTelemetry(data.monitorTelemetry || {});
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  const handleBundleChange = (bundleId: string) => {
    setSelectedBundleId(bundleId);
    const b = products.find(p => p.id === bundleId);
    if (b) {
      setTargetPriceInput(Math.max(1, Number((b.priceGhs * 0.9).toFixed(2))).toString());
    }
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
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
      const res = await fetch('/api/price-alerts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bundleId: selectedBundleId,
          targetPriceGhs: Number(targetPriceInput)
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to create price alert.');
      setSuccessMsg('Price alert activated and added to server-side monitoring.');
      await fetchAlerts();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (alert: PriceAlert) => {
    const nextStatus = alert.status === 'active' ? 'paused' : 'active';
    try {
      const headers = await getIdentityHeaders();
      const res = await fetch(`/api/price-alerts/${alert.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) fetchAlerts();
    } catch (e) {
      // silent
    }
  };

  const handleSaveEdit = async (alertId: string) => {
    setError(null);
    try {
      const headers = await getIdentityHeaders();
      const res = await fetch(`/api/price-alerts/${alertId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ targetPriceGhs: Number(editTargetInput) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update target price.');
      setEditingAlertId(null);
      setSuccessMsg('Target price updated.');
      fetchAlerts();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteAlert = async (alertId: string) => {
    try {
      const headers = await getIdentityHeaders();
      const res = await fetch(`/api/price-alerts/${alertId}`, {
        method: 'DELETE',
        headers
      });
      if (res.ok) {
        setAlerts(prev => prev.filter(a => a.id !== alertId));
      }
    } catch (e) {
      // silent
    }
  };

  const networkBundles = products.filter(p => p.network === networkFilter);
  const selectedBundleObj = products.find(p => p.id === selectedBundleId);

  const visibleAlerts = alerts.filter(a => statusTab === 'all' || a.status === statusTab);

  return (
    <div className="min-h-screen bg-[#F4FAFC] dark:bg-slate-950 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-sky-200/80 dark:border-slate-800 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-cyan-400 mb-2">
              <BellRing className="w-4 h-4" />
              <span>Automated Bundle Price Monitor</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-black text-slate-950 dark:text-white tracking-tight">
              Price Drop Alerts
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
              Set a target Ghana Cedis price for any MTN, Telecel, or AT data package. Our backend monitors catalogue prices continuously even when your browser is closed.
            </p>
          </div>

          {isAuthenticated && (
            <button
              onClick={fetchAlerts}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-sky-800 dark:text-cyan-300 hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Monitor Status</span>
            </button>
          )}
        </div>

        {/* Channel Disclosure Banner */}
        <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/90 dark:bg-sky-950/30 text-xs text-sky-900 dark:text-cyan-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-sky-700 dark:text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Notification Delivery Channel: </span>
              <span>
                Triggered price alerts create verified in-app notifications immediately in your dashboard feed (external SMS/email relay is not configured).
              </span>
            </div>
          </div>
          {telemetry.lastRunAt && (
            <div className="shrink-0 font-mono text-[11px] text-sky-800 dark:text-cyan-300 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 rounded-lg border border-sky-200 dark:border-slate-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Last check: {new Date(telemetry.lastRunAt).toLocaleTimeString()}</span>
            </div>
          )}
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Create Alert Card */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 shadow-sm p-6 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-sky-700 dark:text-cyan-400" />
                <span>Create New Price Alert</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Select a network and data volume, then enter your desired target price.
              </p>
            </div>

            {/* Network Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                1. Carrier Network
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['MTN', 'Telecel', 'AT'] as MobileNetwork[]).map(net => (
                  <button
                    key={net}
                    type="button"
                    onClick={() => {
                      setNetworkFilter(net);
                      const first = products.find(p => p.network === net);
                      if (first) handleBundleChange(first.id);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      networkFilter === net
                        ? 'bg-sky-700 text-white border-sky-700 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                    }`}
                  >
                    {net}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateAlert} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  2. Data Bundle Package
                </label>
                <select
                  value={selectedBundleId}
                  onChange={(e) => handleBundleChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-600"
                >
                  {networkBundles.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.validity}) — Now GH₵ {b.priceGhs.toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedBundleObj && (
                <div className="p-3.5 rounded-xl bg-[#F4FAFC] dark:bg-slate-800/70 border border-sky-100 dark:border-slate-700 flex items-center justify-between text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Current Storefront Price</p>
                    <p className="font-bold text-slate-900 dark:text-white text-base tabular-nums">
                      GH₵ {selectedBundleObj.priceGhs.toFixed(2)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-500 dark:text-slate-400">Status</p>
                    <p className={`font-bold ${selectedBundleObj.inStock ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {selectedBundleObj.inStock ? 'In Stock' : 'Out of Stock'}
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  3. Target Alert Price (GH₵)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.50"
                  required
                  value={targetPriceInput}
                  onChange={(e) => setTargetPriceInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-600"
                  placeholder="e.g. 4.20"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  You will be alerted the instant the admin lowers this bundle to or below your target price.
                </p>
              </div>

              {isAuthenticated ? (
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedBundleId}
                  className="w-full py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Activating Alert...' : 'Activate Price Alert'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="w-full py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
                >
                  Sign In to Activate Price Alert
                </button>
              )}
            </form>
          </div>

          {/* User's Alerts List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                Your Monitored Alerts ({alerts.length})
              </h2>

              <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-sky-100 dark:border-slate-800 text-xs">
                {(['all', 'active', 'triggered', 'paused'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setStatusTab(tab)}
                    className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer transition-colors ${
                      statusTab === tab
                        ? 'bg-sky-700 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {!isAuthenticated ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 p-10 text-center space-y-4">
                <Bell className="w-10 h-10 text-sky-600 mx-auto" />
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Sign in to view & manage your Price Alerts
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Price alerts are privately tied to your customer account so we can notify you as soon as prices drop.
                </p>
                <button
                  onClick={onOpenAuth}
                  className="px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
                >
                  Sign In / Create Account
                </button>
              </div>
            ) : visibleAlerts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-sky-200 dark:border-slate-800 p-12 text-center space-y-2">
                <Bell className="w-9 h-9 text-slate-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">No price alerts in this view</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Use the form on the left to watch any MTN, Telecel, or AT data bundle.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleAlerts.map(alert => {
                  const bundleObj = products.find(p => p.id === alert.bundleId);
                  const isEditing = editingAlertId === alert.id;

                  return (
                    <div
                      key={alert.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 p-5 shadow-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-sky-700 dark:text-cyan-400">
                              {alert.network}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-[11px] text-slate-500">{alert.id}</span>
                          </div>
                          <h3 className="font-display text-base font-extrabold text-slate-950 dark:text-white mt-0.5">
                            {alert.bundleName}
                          </h3>
                        </div>

                        <span
                          className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md ${
                            alert.status === 'triggered'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : alert.status === 'paused'
                              ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-cyan-300'
                          }`}
                        >
                          {alert.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-3 border-y border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <p className="text-slate-500 dark:text-slate-400">Target Price</p>
                          {isEditing ? (
                            <div className="flex items-center gap-1.5 mt-1">
                              <input
                                type="number"
                                step="0.01"
                                value={editTargetInput}
                                onChange={(e) => setEditTargetInput(e.target.value)}
                                className="w-20 px-2 py-1 text-xs font-mono font-bold border border-sky-400 rounded bg-white dark:bg-slate-950"
                              />
                              <button
                                onClick={() => handleSaveEdit(alert.id)}
                                className="px-2 py-1 bg-sky-700 text-white rounded text-[11px] font-bold cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <p className="font-bold font-mono text-sm text-sky-800 dark:text-cyan-300 tabular-nums">
                              GH₵ {alert.targetPriceGhs.toFixed(2)}
                            </p>
                          )}
                        </div>

                        <div>
                          <p className="text-slate-500 dark:text-slate-400">Current Price</p>
                          <p className="font-bold font-mono text-sm text-slate-900 dark:text-white tabular-nums">
                            GH₵ {alert.currentPriceGhs.toFixed(2)}
                          </p>
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <p className="text-slate-500 dark:text-slate-400">Last Checked</p>
                          <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                            {new Date(alert.lastCheckedAt).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      {alert.status === 'triggered' && (
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                            Target reached at GH₵ {(alert.triggeredPriceGhs ?? alert.currentPriceGhs).toFixed(2)}!
                          </span>
                          {bundleObj && bundleObj.inStock && (
                            <button
                              onClick={() => onBuyBundle(bundleObj)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                            >
                              <span>Buy at This Price</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setEditingAlertId(isEditing ? null : alert.id);
                              setEditTargetInput(alert.targetPriceGhs.toString());
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isEditing ? 'Cancel Edit' : 'Edit Target'}</span>
                          </button>

                          <button
                            onClick={() => handleToggleStatus(alert)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {alert.status === 'active' ? (
                              <>
                                <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="w-3.5 h-3.5 text-sky-600" />
                                <span>{alert.status === 'triggered' ? 'Re-arm Alert' : 'Resume'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        <button
                          onClick={() => handleDeleteAlert(alert.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
