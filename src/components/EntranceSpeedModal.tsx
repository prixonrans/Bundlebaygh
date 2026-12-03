import React, { useState, useEffect } from 'react';
import { Zap, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { NetworkSpeedNotice } from '../types';

interface EntranceSpeedModalProps {
  speedNotices: NetworkSpeedNotice[];
  canOpen?: boolean;
}

export const EntranceSpeedModal: React.FC<EntranceSpeedModalProps> = ({
  speedNotices,
  canOpen = true
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    if (!canOpen) return;
    const isDismissed = localStorage.getItem('bundlebay_dismissed_entrance_notice') === 'true';
    if (!isDismissed) {
      const timer = setTimeout(() => {
        setIsOpen(true);
      }, 320);
      return () => clearTimeout(timer);
    }
  }, [canOpen]);

  const handleClose = () => {
    if (dontShowAgain) {
      localStorage.setItem('bundlebay_dismissed_entrance_notice', 'true');
    }
    setIsOpen(false);
  };

  const activeNotices = speedNotices && speedNotices.length > 0
    ? speedNotices.filter(n => n.enabled)
    : [
        {
          network: 'MTN' as const,
          headline: 'MTN High-Speed Priority — Flexi Dispatch',
          subtext: 'Average top-up time within 1-4 hours across Ghana',
          speedEta: '1-4 hours',
          enabled: true
        },
        {
          network: 'Telecel' as const,
          headline: 'Telecel on the fast lane — new orders within ~10 mins.',
          subtext: 'Live carrier dispatch queue active across Ghana',
          speedEta: '~10 mins',
          enabled: true
        },
        {
          network: 'AT' as const,
          headline: 'AT Big Time Direct Dispatch Active',
          subtext: 'All Big Time non-expiry bundles delivered within 5 mins',
          speedEta: '5 mins',
          enabled: true
        }
      ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-end sm:items-center justify-center">
          {/* Smooth Backdrop Fade */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={handleClose}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-md"
          />

          {/* Silk-Smooth Slide-In Popup */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="entrance-speed-title"
            initial={{ opacity: 0, y: 56, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.95 }}
            transition={{
              type: 'spring',
              stiffness: 320,
              damping: 28,
              mass: 0.85
            }}
            className="relative w-full max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl shadow-[0_24px_64px_-12px_rgba(2,132,199,0.22)] dark:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.65)] border border-sky-200/80 dark:border-slate-800 p-6 sm:p-7 space-y-5 overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <motion.div
                  initial={{ scale: 0.75, rotate: -10 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 20, delay: 0.08 }}
                  className="w-10 h-10 rounded-2xl bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-cyan-400 flex items-center justify-center shrink-0"
                >
                  <Zap className="w-5 h-5 fill-current" />
                </motion.div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wide text-sky-700 dark:text-cyan-400 block">
                    Live Carrier Dispatch Advisory
                  </span>
                  <h3
                    id="entrance-speed-title"
                    className="font-display text-lg font-bold text-slate-950 dark:text-white tracking-tight"
                  >
                    Today&apos;s Delivery Speed Status
                  </h3>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={handleClose}
                aria-label="Close delivery notice"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            {/* Staggered Notices Cards */}
            <div className="space-y-3">
              {activeNotices.map((notice, idx) => (
                <motion.div
                  key={`${notice.network}-${idx}`}
                  initial={{ opacity: 0, y: 14, x: -8 }}
                  animate={{ opacity: 1, y: 0, x: 0 }}
                  transition={{
                    duration: 0.35,
                    delay: 0.08 + idx * 0.06,
                    ease: [0.16, 1, 0.3, 1]
                  }}
                  className={`p-3.5 rounded-2xl border text-xs flex items-start justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5 ${
                    notice.network === 'Telecel'
                      ? 'bg-rose-50/75 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-900/60 text-rose-950 dark:text-rose-200'
                      : notice.network === 'MTN'
                      ? 'bg-amber-50/75 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-900/60 text-amber-950 dark:text-amber-200'
                      : 'bg-sky-50/75 dark:bg-sky-950/30 border-sky-200/80 dark:border-sky-900/60 text-sky-950 dark:text-sky-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        data-carrier-badge="true"
                        className={`text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-md ${
                          notice.network === 'Telecel'
                            ? 'bg-rose-600 text-white'
                            : notice.network === 'MTN'
                            ? 'bg-yellow-400 text-slate-950'
                            : 'bg-sky-600 text-white'
                        }`}
                      >
                        {notice.network}
                      </span>
                      <span className="font-semibold">{notice.headline}</span>
                    </div>
                    <p className="text-[11px] opacity-80 leading-relaxed">
                      {notice.subtext}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-semibold opacity-65 block">
                      Est. Delivery
                    </span>
                    <span className="text-xs font-semibold font-mono tabular-nums">
                      {notice.speedEta}
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Action Controls & Don't Show Again */}
            <div className="pt-3 space-y-3 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dontShowAgain}
                  onChange={(e) => setDontShowAgain(e.target.checked)}
                  className="w-4 h-4 rounded accent-sky-600 border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <span>Don&apos;t show this popup again (re-enable anytime in Profile &amp; Settings)</span>
              </label>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.985 }}
                type="button"
                onClick={handleClose}
                className="w-full py-3.5 px-4 text-xs font-semibold rounded-xl bg-[var(--theme-accent)] hover:bg-[var(--theme-accent-hover)] text-white transition-all shadow-md shadow-sky-700/15 cursor-pointer"
              >
                Continue to Marketplace
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
