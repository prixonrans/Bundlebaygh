import React, { useState } from 'react';
import {
  Receipt,
  CheckCircle2,
  AlertTriangle,
  ArrowDownLeft,
  X,
  Printer,
  ShieldCheck,
  Search,
  ExternalLink
} from 'lucide-react';
import { TransactionRecord } from '../types';

interface TransactionHistoryViewProps {
  transactions: TransactionRecord[];
  onTrackOrder: (orderId: string) => void;
}

export const TransactionHistoryView: React.FC<TransactionHistoryViewProps> = ({
  transactions,
  onTrackOrder
}) => {
  const [selectedTxn, setSelectedTxn] = useState<TransactionRecord | null>(null);
  const [searchFilter, setSearchFilter] = useState('');

  const filtered = transactions.filter(t => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      t.orderId.toLowerCase().includes(q) ||
      t.reference.toLowerCase().includes(q) ||
      t.customerPhone.includes(q) ||
      t.paymentMethod.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black font-display text-neutral-900 dark:text-white">
            Transaction History
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Official records verified independently through Paystack Ghana payment gateway.
          </p>
        </div>

        {/* Search */}
        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Search reference or order..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Transactions Table / List */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <Receipt className="w-10 h-10 text-neutral-300 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
            No transactions found
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Purchases verified on the Paystack gateway will appear in this audited ledger.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-950/40 text-neutral-400 uppercase font-bold tracking-wider text-[10px]">
                  <th className="py-3.5 px-4">Order ID</th>
                  <th className="py-3.5 px-4">Paystack Reference</th>
                  <th className="py-3.5 px-4">Payment Channel</th>
                  <th className="py-3.5 px-4">Recipient Phone</th>
                  <th className="py-3.5 px-4 text-right">Amount (GHS)</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-neutral-50/60 dark:hover:bg-neutral-800/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => onTrackOrder(t.orderId)}
                        className="font-mono font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        {t.orderId}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-neutral-600 dark:text-neutral-400 text-[11px]">
                      {t.reference}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-neutral-800 dark:text-neutral-200">
                      {t.paymentMethod}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-neutral-600 dark:text-neutral-400">
                      {t.customerPhone}
                    </td>
                    <td className="py-3.5 px-4 text-right font-black tabular-nums text-neutral-900 dark:text-white">
                      GH₵ {t.amountGhs.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4">
                      {t.status === 'success' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Verified</span>
                        </span>
                      ) : t.status === 'refunded' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Refunded</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-neutral-500 capitalize">{t.status}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setSelectedTxn(t)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                      >
                        Receipt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Official Receipt Modal */}
      {selectedTxn && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div
            onClick={() => setSelectedTxn(null)}
            className="fixed inset-0 bg-neutral-950/70 backdrop-blur-sm"
          />

          <div className="relative w-full max-w-md bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-6">
            
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-500" />
                <span className="font-bold text-sm text-neutral-900 dark:text-white">BundleBay Official Receipt</span>
              </div>
              <button
                onClick={() => setSelectedTxn(null)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center py-2 space-y-1">
              <span className="text-xs text-neutral-400">Amount Paid</span>
              <div className="text-3xl font-black text-neutral-900 dark:text-white tabular-nums">
                GH₵ {selectedTxn.amountGhs.toFixed(2)}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified Transaction ({selectedTxn.currency})</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-500">Order ID:</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-white">{selectedTxn.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Payment Reference:</span>
                <span className="font-mono text-neutral-700 dark:text-neutral-300">{selectedTxn.reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Payment Method:</span>
                <span className="font-medium text-neutral-900 dark:text-white">{selectedTxn.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Subscriber Phone:</span>
                <span className="font-mono text-neutral-900 dark:text-white">{selectedTxn.customerPhone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Timestamp:</span>
                <span className="text-neutral-700 dark:text-neutral-300">{new Date(selectedTxn.paidAt).toLocaleString('en-GB')}</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => window.print()}
                className="w-1/2 py-2.5 px-4 text-xs font-semibold rounded-xl border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                onClick={() => {
                  onTrackOrder(selectedTxn.orderId);
                  setSelectedTxn(null);
                }}
                className="w-1/2 py-2.5 px-4 text-xs font-bold rounded-xl bg-amber-400 hover:bg-amber-500 text-neutral-950 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Track Order</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
