import React from 'react';
import { MobileNetwork } from '../types';

interface DeliveryTruckTrackProps {
  stopped: boolean;
  eta: string;
  network?: MobileNetwork;
  variant?: 'compact' | 'fleet';
  stoppedReason?: string;
}

const StopSignIcon: React.FC = () => (
  <span className="inline-flex flex-col items-center leading-none shrink-0" aria-hidden="true">
    <svg viewBox="0 0 28 28" className="w-4 h-4 drop-shadow-xs">
      <polygon
        points="8.5,1.5 19.5,1.5 26.5,8.5 26.5,19.5 19.5,26.5 8.5,26.5 1.5,19.5 1.5,8.5"
        fill="#DC2626"
        stroke="#FFFFFF"
        strokeWidth="1.6"
      />
      <text
        x="14"
        y="16.4"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="7"
        fontWeight="900"
        fontFamily="system-ui, sans-serif"
      >
        STOP
      </text>
    </svg>
    <span className="w-0.5 h-1.5 bg-slate-500 dark:bg-slate-400" />
  </span>
);

export const DeliveryTruckTrack: React.FC<DeliveryTruckTrackProps> = ({
  stopped,
  eta,
  network,
  variant = 'compact',
  stoppedReason = 'Out of Stock'
}) => {
  const duration =
    network === 'AT' ? '3.4s' : network === 'Telecel' ? '4.2s' : '5.2s';

  return (
    <div
      className={`rounded-xl border px-2.5 py-1.5 ${
        stopped
          ? 'border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/25'
          : 'border-sky-100 dark:border-slate-800 bg-sky-50/60 dark:bg-slate-950/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold mb-1">
        <span
          className={
            stopped
              ? 'text-rose-700 dark:text-rose-300'
              : 'text-sky-700 dark:text-cyan-400'
          }
        >
          {stopped ? `Stopped · ${stoppedReason}` : 'Delivery Route Active'}
        </span>
        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {stopped ? 'Halted' : eta}
        </span>
      </div>

      {/* Horizontal Road Line Track */}
      <div
        className={`relative ${
          variant === 'fleet' ? 'h-6' : 'h-5'
        } flex items-center overflow-hidden rounded-md bg-slate-200/75 dark:bg-slate-800/90 px-2`}
      >
        {/* Dashed Highway Lane Markings */}
        <div
          aria-hidden="true"
          className="absolute inset-x-2 top-1/2 -translate-y-1/2 border-t border-dashed border-slate-400/70 dark:border-slate-500/60"
        />

        {stopped ? (
          /* Stopped Truck + Driver standing beside cab + Red Octagonal STOP sign */
          <div className="relative z-10 w-full flex items-center justify-center gap-1.5 select-none">
            <span
              className="inline-block text-sm sm:text-base leading-none -scale-x-100"
              title="Delivery truck stopped"
            >
              🚛
            </span>
            <span
              className="inline-block text-xs sm:text-sm leading-none"
              title="Driver stepped out beside stopped truck"
            >
              🧑🏽‍🔧
            </span>
            <StopSignIcon />
          </div>
        ) : (
          /* Moving Truck gliding continuously along the delivery line */
          <div
            className="relative z-10 w-full bb-truck-lane select-none"
            style={{ '--truck-duration': duration } as React.CSSProperties}
          >
            <span
              className="inline-block text-sm sm:text-base leading-none -scale-x-100"
              title="Delivery truck in transit"
            >
              🚛
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
