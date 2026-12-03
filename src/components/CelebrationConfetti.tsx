import React, { useMemo } from 'react';
import { motion } from 'motion/react';

interface CelebrationConfettiProps {
  density?: 'burst' | 'ambient';
}

interface ConfettiPiece {
  id: number;
  emoji: '🎊' | '🎉';
  leftPercent: number;
  startTopPercent: number;
  driftX: number;
  duration: number;
  delay: number;
  sizePx: number;
  rotateStart: number;
  rotateEnd: number;
}

export const CelebrationConfetti: React.FC<CelebrationConfettiProps> = ({
  density = 'burst'
}) => {
  const pieces = useMemo<ConfettiPiece[]>(() => {
    const count = density === 'burst' ? 22 : 12;
    return Array.from({ length: count }, (_, idx) => {
      const emoji: '🎊' | '🎉' = idx % 2 === 0 ? '🎊' : '🎉';
      const spread = (idx / count) * 92 + 4;
      const jitter = ((idx * 17) % 9) - 4;
      return {
        id: idx,
        emoji,
        leftPercent: Math.min(96, Math.max(4, spread + jitter)),
        startTopPercent: density === 'burst' ? 62 + ((idx * 13) % 34) : 70 + ((idx * 11) % 24),
        driftX: (idx % 2 === 0 ? 1 : -1) * (18 + ((idx * 7) % 26)),
        duration: 3.4 + ((idx * 5) % 18) * 0.14,
        delay: (idx % 7) * 0.32,
        sizePx: density === 'burst' ? 20 + ((idx * 3) % 14) : 18 + ((idx * 3) % 10),
        rotateStart: ((idx * 23) % 40) - 20,
        rotateEnd: ((idx * 31) % 60) - 30
      };
    });
  }, [density]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
    >
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{
            opacity: 0,
            y: 26,
            x: 0,
            scale: 0.45,
            rotate: p.rotateStart
          }}
          animate={{
            opacity: [0, 1, 0.95, 0.85, 0],
            y: [26, -45, -120, -195, -260],
            x: [0, p.driftX * 0.65, -p.driftX * 0.45, p.driftX * 0.85, p.driftX * 0.25],
            scale: [0.45, 1.15, 1.0, 1.05, 0.85],
            rotate: [p.rotateStart, p.rotateEnd, -p.rotateStart, p.rotateEnd * 1.1]
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: [0.22, 1, 0.36, 1]
          }}
          style={{
            position: 'absolute',
            left: `${p.leftPercent}%`,
            top: `${p.startTopPercent}%`,
            fontSize: `${p.sizePx}px`,
            lineHeight: 1,
            willChange: 'transform, opacity'
          }}
        >
          {p.emoji}
        </motion.span>
      ))}
    </div>
  );
};
