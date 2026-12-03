import React, { useEffect, useRef, useState } from 'react';

const GLOBAL_BOTTOM_BUBBLES = [
  { left: '4%', size: 12, duration: '11.5s', delay: '0s', drift: '14px' },
  { left: '11%', size: 18, duration: '14.2s', delay: '2.1s', drift: '-12px' },
  { left: '19%', size: 9, duration: '9.8s', delay: '4.4s', drift: '10px' },
  { left: '27%', size: 22, duration: '15.0s', delay: '1.2s', drift: '18px' },
  { left: '35%', size: 14, duration: '12.4s', delay: '6.0s', drift: '-14px' },
  { left: '43%', size: 10, duration: '10.6s', delay: '3.0s', drift: '12px' },
  { left: '51%', size: 20, duration: '13.8s', delay: '5.2s', drift: '-16px' },
  { left: '59%', size: 12, duration: '11.0s', delay: '0.7s', drift: '14px' },
  { left: '67%', size: 16, duration: '13.2s', delay: '4.0s', drift: '-10px' },
  { left: '75%', size: 11, duration: '10.2s', delay: '2.6s', drift: '15px' },
  { left: '83%', size: 24, duration: '15.6s', delay: '0.4s', drift: '-18px' },
  { left: '90%', size: 13, duration: '11.8s', delay: '3.5s', drift: '11px' },
  { left: '96%', size: 15, duration: '12.8s', delay: '1.8s', drift: '-12px' }
];

export const StorefrontAtmosphere: React.FC = () => {
  const [waveKey, setWaveKey] = useState<number>(0);
  const [isWaveWashing, setIsWaveWashing] = useState(false);
  const lastTriggeredSlotRef = useRef<string | null>(null);
  const waveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const triggerWaveWash = () => {
      if (waveTimeoutRef.current) clearTimeout(waveTimeoutRef.current);
      setWaveKey((k) => k + 1);
      setIsWaveWashing(true);
      waveTimeoutRef.current = setTimeout(() => {
        setIsWaveWashing(false);
      }, 7350);
    };

    const checkFiveMinuteClock = () => {
      const now = new Date();
      const mins = now.getMinutes();
      const secs = now.getSeconds();
      // Trigger whenever clock minute is a multiple of 5 (e.g. 9:05, 01:35, 12:00)
      if (mins % 5 === 0 && secs <= 4) {
        const slot = `${now.getHours()}:${mins}`;
        if (lastTriggeredSlotRef.current !== slot) {
          lastTriggeredSlotRef.current = slot;
          triggerWaveWash();
        }
      }
    };

    // Check immediately on mount in case user opens on a :x0/:x5 mark
    checkFiveMinuteClock();

    const clockInterval = setInterval(checkFiveMinuteClock, 1000);
    // Backup 5-minute interval guarantee
    const fiveMinBackup = setInterval(() => {
      const now = new Date();
      const slot = `interval-${now.getHours()}:${now.getMinutes()}`;
      if (lastTriggeredSlotRef.current !== slot) {
        lastTriggeredSlotRef.current = slot;
        triggerWaveWash();
      }
    }, 5 * 60 * 1000);

    return () => {
      clearInterval(clockInterval);
      clearInterval(fiveMinBackup);
      if (waveTimeoutRef.current) clearTimeout(waveTimeoutRef.current);
    };
  }, []);

  return (
    <>
      {/* Continuous Ocean Bubbles Floating From the Very Bottom of the Webpage */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-10 overflow-hidden no-print"
      >
        {GLOBAL_BOTTOM_BUBBLES.map((bubble, idx) => (
          <span
            key={idx}
            className="bb-bubble-global"
            style={
              {
                left: bubble.left,
                width: `${bubble.size}px`,
                height: `${bubble.size}px`,
                '--bubble-duration': bubble.duration,
                '--bubble-delay': bubble.delay,
                '--bubble-drift': bubble.drift
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Scheduled Every-5-Minutes Realistic Ocean Wave Swash (Gushes all the way up, then draws all the way down) */}
      {isWaveWashing && (
        <div
          key={waveKey}
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-20 overflow-hidden no-print"
        >
          <div className="bb-sea-wash-body absolute inset-x-0 -bottom-[14vh] h-[130vh]">
            {/* Back secondary swell crest */}
            <svg
              className="absolute top-0 left-0 w-[180%] h-28 sm:h-36 text-sky-400/20 dark:text-sky-500/20 bb-sea-crest-reverse"
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
            >
              <path
                fill="currentColor"
                d="M0,70 C180,22 360,108 540,56 C720,8 900,104 1080,52 C1260,12 1350,86 1440,58 L1440,120 L0,120 Z"
              />
            </svg>

            {/* Leading primary ocean crest with subtle seafoam highlight stroke */}
            <svg
              className="absolute top-2 left-0 w-[180%] h-28 sm:h-36 bb-sea-crest-flow"
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="bbOceanWashCrest" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(165, 243, 252, 0.34)" />
                  <stop offset="100%" stopColor="rgba(14, 165, 233, 0.24)" />
                </linearGradient>
              </defs>
              <path
                fill="url(#bbOceanWashCrest)"
                d="M0,58 C200,104 400,14 600,62 C800,106 1000,16 1200,60 C1320,84 1380,44 1440,58 L1440,120 L0,120 Z"
              />
              <path
                fill="none"
                stroke="rgba(255, 255, 255, 0.55)"
                strokeWidth="3"
                d="M0,58 C200,104 400,14 600,62 C800,106 1000,16 1200,60 C1320,84 1380,44 1440,58"
              />
            </svg>

            {/* Seamless ocean water body extending all the way down beneath the crest */}
            <div
              className="absolute inset-x-0 top-[118px] sm:top-[150px] bottom-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(14, 165, 233, 0.24) 0%, rgba(2, 132, 199, 0.22) 48%, rgba(7, 89, 133, 0.28) 100%)'
              }}
            />
          </div>
        </div>
      )}
    </>
  );
};
