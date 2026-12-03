import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { BundleBayLogo } from './BundleBayLogo';

interface BundleBaySplashProps {
  isVisible: boolean;
  onFinish: () => void;
}

const SPLASH_BUBBLES = [
  { left: '5%', size: 18, duration: '7.5s', delay: '0s', drift: '14px' },
  { left: '13%', size: 11, duration: '5.8s', delay: '0.6s', drift: '-10px' },
  { left: '22%', size: 24, duration: '8.4s', delay: '0.2s', drift: '18px' },
  { left: '34%', size: 14, duration: '6.2s', delay: '0.9s', drift: '-14px' },
  { left: '46%', size: 20, duration: '7.4s', delay: '0.4s', drift: '12px' },
  { left: '58%', size: 13, duration: '6.0s', delay: '1.3s', drift: '-15px' },
  { left: '69%', size: 22, duration: '7.8s', delay: '0.3s', drift: '12px' },
  { left: '79%', size: 12, duration: '5.5s', delay: '0.7s', drift: '-16px' },
  { left: '88%', size: 26, duration: '9.0s', delay: '0.1s', drift: '-12px' },
  { left: '94%', size: 11, duration: '6.4s', delay: '1.1s', drift: '10px' }
];

export const BundleBaySplash: React.FC<BundleBaySplashProps> = ({ isVisible, onFinish }) => {
  // Randomize loading screen duration once per launch between 4.0s and 7.0s
  const totalDurationMs = useMemo(() => 4000 + Math.floor(Math.random() * 3001), []);
  const [progress, setProgress] = useState(4);
  const [statusLabel, setStatusLabel] = useState('Connecting MTN, Telecel & AT channels...');

  // Keep latest callback and monotonic high-water mark in refs so parent re-renders never reset progress
  const onFinishRef = React.useRef(onFinish);
  onFinishRef.current = onFinish;
  const highWaterRef = React.useRef(4);
  const startedAtRef = React.useRef<number | null>(null);
  const finishedRef = React.useRef(false);

  useEffect(() => {
    if (!isVisible) return;

    if (startedAtRef.current === null) {
      startedAtRef.current = performance.now();
    }

    let rafId = 0;
    let lastTick = 0;

    const step = (now: number) => {
      if (finishedRef.current) return;
      const elapsed = Math.max(0, now - (startedAtRef.current ?? now));
      const ratio = Math.min(elapsed / totalDurationMs, 1);
      // Smooth monotonic ease-out curve from 4% -> 100%
      const eased = 1 - Math.pow(1 - ratio, 1.65);
      const rawPct = Math.max(4, Math.min(100, Math.round(4 + eased * 96)));
      const nextProgress = Math.max(highWaterRef.current, rawPct);

      if (nextProgress > highWaterRef.current || now - lastTick >= 60) {
        lastTick = now;
        if (nextProgress > highWaterRef.current) {
          highWaterRef.current = nextProgress;
          setProgress(nextProgress);
        }

        if (ratio < 0.34) {
          setStatusLabel('Connecting MTN, Telecel & AT channels...');
        } else if (ratio < 0.68) {
          setStatusLabel('Syncing live Ghana Cedis data rates...');
        } else if (ratio < 0.94) {
          setStatusLabel('Verifying Paystack & SIM MoMo routing...');
        } else {
          setStatusLabel('Wholesale storefront ready!');
        }
      }

      if (ratio >= 1) {
        finishedRef.current = true;
        highWaterRef.current = 100;
        setProgress(100);
        setStatusLabel('Wholesale storefront ready!');
        onFinishRef.current();
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isVisible, totalDurationMs]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Loading BundleBayGH"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#041824] via-[#073B4C] to-[#0B4F6C] text-white px-6 py-8 sm:py-10 select-none"
        >
          {/* Ambient Ocean Bubbles floating from the very bottom */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {SPLASH_BUBBLES.map((bubble, idx) => (
              <span
                key={idx}
                className="bb-bubble-splash"
                style={
                  {
                    left: bubble.left,
                    bottom: '-34px',
                    width: `${bubble.size}px`,
                    height: `${bubble.size}px`,
                    '--bubble-duration': bubble.duration,
                    '--bubble-delay': bubble.delay,
                    '--bubble-drift': bubble.drift
                  } as React.CSSProperties
                }
              />
            ))}

            {/* Subtle Coastal Horizon Wave Layer */}
            <svg
              className="absolute bottom-0 left-0 w-[200%] h-28 sm:h-36 text-cyan-300/[0.08] bb-wave-slow"
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
            >
              <path
                fill="currentColor"
                d="M0,64 C240,120 480,8 720,64 C960,120 1200,8 1440,64 L1440,120 L0,120 Z"
              />
            </svg>
          </div>

          {/* Top Bar: Subtle Skip Action */}
          <div className="relative z-10 flex items-center justify-between max-w-4xl w-full mx-auto">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-cyan-200/75">
              Ghana Mobile Data Marketplace
            </span>
            <button
              type="button"
              onClick={onFinish}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <span>Enter Store</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Centerpiece: BundleBayGH Emblem + Sonar Rings + Progress */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center my-auto space-y-6">
            <div className="relative flex items-center justify-center">
              {/* Expanding Concentric Signal Rings */}
              <span
                aria-hidden="true"
                className="absolute w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border border-cyan-300/35 bb-sonar-ring"
              />
              <span
                aria-hidden="true"
                className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-[2rem] border border-sky-300/20 bb-sonar-ring-delayed"
              />

              <motion.div
                initial={{ scale: 0.72, opacity: 0, y: 14 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 280, damping: 20 }}
                className="relative p-2 rounded-[26px] bg-white/10 backdrop-blur-md border border-white/20 shadow-2xl shadow-cyan-950/50"
              >
                <BundleBayLogo size="xl" />
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-2"
            >
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight">
                <span>Bundle</span>
                <span className="text-cyan-300">Bay</span>
                <span className="text-amber-300 ml-1">GH</span>
              </h1>
              <p className="text-xs sm:text-sm text-sky-100/80 max-w-md mx-auto">
                Wholesale MTN, Telecel &amp; AT non-expiry data bundles with instant SIM MoMo verification.
              </p>
            </motion.div>

            {/* Sleek Smooth Progress Meter (4-7s randomized duration) */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.22 }}
              className="w-full max-w-xs space-y-2.5 pt-2"
            >
              <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-sky-300 to-amber-300 transition-[width] duration-100 ease-linear"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-medium text-cyan-100/80">
                <span className="truncate">{statusLabel}</span>
                <span className="font-mono font-bold tabular-nums text-amber-300 shrink-0 ml-2">
                  {progress}%
                </span>
              </div>
            </motion.div>
          </div>

          {/* Highlighted Bottom Credit: Engineered by Prince Opoku */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.24 }}
            className="relative z-10 flex flex-col items-center gap-2 text-center"
          >
            <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-white/12 via-cyan-400/15 to-amber-400/15 border border-cyan-200/30 backdrop-blur-md shadow-lg shadow-black/20">
              <BundleBayLogo size="xs" />
              <span className="text-xs sm:text-sm text-sky-100/90 font-medium tracking-wide">
                Engineered by{' '}
                <strong className="font-display font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-300 to-cyan-200">
                  Prince Opoku
                </strong>
              </span>
              <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-widest text-cyan-200/80 border-l border-white/20 pl-2.5">
                Prixon
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
