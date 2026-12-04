import React, { useId } from 'react';

interface BundleBayLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  inverted?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20'
};

export const BundleBayLogo: React.FC<BundleBayLogoProps> = ({
  size = 'md',
  showWordmark = false,
  inverted = false,
  className = ''
}) => {
  const uid = useId().replace(/:/g, '');
  const baseGradId = `bb-bg-${uid}`;
  const bevelGradId = `bb-bevel-${uid}`;
  const ribbonFrontId = `bb-front-${uid}`;
  const ribbonBackId = `bb-back-${uid}`;
  const sparkGradId = `bb-spark-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`${SIZE_MAP[size]} shrink-0 drop-shadow-sm`}
      >
        <defs>
          {/* Theme-Reactive Emblem Backdrop */}
          <linearGradient id={baseGradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--bb-logo-dark)" />
            <stop offset="52%" stopColor="var(--bb-logo-mid)" />
            <stop offset="100%" stopColor="var(--bb-logo-bright)" />
          </linearGradient>

          {/* Specular Edge Bezel */}
          <linearGradient id={bevelGradId} x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--bb-logo-glow)" stopOpacity="0.72" />
            <stop offset="45%" stopColor="var(--bb-logo-bright)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--bb-logo-glow)" stopOpacity="0.58" />
          </linearGradient>

          {/* Crisp Ice-White Primary Ribbon B */}
          <linearGradient id={ribbonFrontId} x1="12" y1="14" x2="36" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="var(--bb-logo-glow)" stopOpacity="0.92" />
          </linearGradient>

          {/* Layered Theme-Tinted Interlocked B */}
          <linearGradient id={ribbonBackId} x1="28" y1="14" x2="54" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--bb-logo-glow)" />
            <stop offset="100%" stopColor="var(--bb-400)" />
          </linearGradient>

          {/* Precision Beacon Spark */}
          <linearGradient id={sparkGradId} x1="46" y1="8" x2="56" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>

        {/* Architectural Chamfered Squircle Frame */}
        <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${baseGradId})`} />
        <rect
          x="2.75"
          y="2.75"
          width="58.5"
          height="58.5"
          rx="15.25"
          stroke={`url(#${bevelGradId})`}
          strokeWidth="1.5"
        />

        {/* Subtle Inner Signal Curve */}
        <path
          d="M8 46C18 54 42 54 56 38"
          stroke="var(--bb-logo-glow)"
          strokeOpacity="0.22"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Secondary Layered B */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M31.5 16H42.2C47.1 16 50.4 18.8 50.4 23.1C50.4 25.9 48.8 28.1 46.2 29.1C49.5 30.1 51.6 32.8 51.6 36.6C51.6 41.9 47.7 46 42 46H31.5L34.5 40.6H41.4C44.2 40.6 45.7 39 45.7 36.2C45.7 33.4 44.1 31.8 41.2 31.8H33.6L35.4 26.8H41.1C43.5 26.8 44.8 25.5 44.8 23.3C44.8 21.1 43.4 19.9 41.1 19.9H31.5V16Z"
          fill={`url(#${ribbonBackId})`}
        />

        {/* Dynamic Slanted Spine Linking Dual B Monogram */}
        <path
          d="M27.8 16H33.4L30.8 46H25.2L27.8 16Z"
          fill="var(--bb-logo-bright)"
          fillOpacity="0.5"
        />

        {/* Primary Interlocked Architectural B */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M13 16H24.6C29.4 16 32.5 18.7 32.5 22.9C32.5 25.8 30.9 28 28.3 29C31.7 30 33.8 32.8 33.8 36.7C33.8 41.9 29.9 46 24.1 46H13V16ZM18.7 20.6V26.7H23.9C26 26.7 27.1 25.5 27.1 23.6C27.1 21.7 26 20.6 23.9 20.6H18.7ZM18.7 32V41.3H24.3C26.7 41.3 28 39.7 28 36.6C28 33.5 26.7 32 24.3 32H18.7Z"
          fill={`url(#${ribbonFrontId})`}
        />

        {/* 4-Point Precision Spark */}
        <path
          d="M50.5 7.5L52 11.5L56 13L52 14.5L50.5 18.5L49 14.5L45 13L49 11.5L50.5 7.5Z"
          fill={`url(#${sparkGradId})`}
        />
      </svg>

      {showWordmark && (
        <span
          className={`font-display font-extrabold tracking-tight leading-none inline-flex items-baseline ${
            size === 'xl'
              ? 'text-3xl sm:text-4xl'
              : size === 'lg'
              ? 'text-2xl'
              : size === 'md'
              ? 'text-xl sm:text-[22px]'
              : 'text-lg sm:text-xl'
          } ${inverted ? 'text-[var(--bb-hero-text)]' : 'text-slate-950 dark:text-white'}`}
        >
          <span>Bundle</span>
          <span className={inverted ? 'bb-hero-muted' : 'bb-theme-text'}>Bay</span>
          <span
            className={`ml-0.5 font-mono font-bold tracking-normal ${
              size === 'xl' ? 'text-sm sm:text-base' : 'text-[11px]'
            } ${inverted ? 'bb-hero-subtext' : 'text-amber-600 dark:text-amber-400'}`}
          >
            GH
          </span>
        </span>
      )}
    </span>
  );
};
