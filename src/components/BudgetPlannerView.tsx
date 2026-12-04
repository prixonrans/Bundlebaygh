import React from 'react';
import { ArrowLeft, Layers, Scale } from 'lucide-react';
import { DataBundle } from '../types';
import { CarrierRateComparator } from './CarrierRateComparator';

interface BudgetPlannerViewProps {
  products: DataBundle[];
  networkStatus: {
    mtnEnabled: boolean;
    telecelEnabled: boolean;
    atEnabled: boolean;
  };
  onSelectBundle: (bundle: DataBundle) => void;
  onCreatePriceAlert: (bundle: DataBundle) => void;
  onOpenBulkPurchase: () => void;
  onBackToStore: () => void;
}

export const BudgetPlannerView: React.FC<BudgetPlannerViewProps> = ({
  products,
  networkStatus,
  onSelectBundle,
  onCreatePriceAlert,
  onOpenBulkPurchase,
  onBackToStore
}) => {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b bb-card-border">
        <div className="flex items-start sm:items-center gap-3">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border bb-card-border bb-surface-card text-xs font-semibold bb-theme-text hover:bb-surface-tint transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Store</span>
          </button>

          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold bb-theme-text">
              <Scale className="w-3.5 h-3.5" />
              <span>BundleBay Rate Tools</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
              Budget Optimizer &amp; Live Carrier Rates
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenBulkPurchase}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bb-btn-cta text-xs font-bold transition-all cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Bulk Order</span>
        </button>
      </div>

      <CarrierRateComparator
        products={products}
        networkStatus={networkStatus}
        onSelectBundle={onSelectBundle}
        onCreatePriceAlert={onCreatePriceAlert}
      />
    </section>
  );
};
