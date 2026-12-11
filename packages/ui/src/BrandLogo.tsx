import * as React from 'react';

export type BrandLogoAnimation = 'none' | 'hover' | 'loop';

export interface BotDeckIconProps {
  size?: number;
  className?: string;
  animated?: BrandLogoAnimation;
}

export interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
  animated?: BrandLogoAnimation;
}

const BOTDECK_ICON_STYLES = `
@keyframes bd-deck-bottom {
  0%, 100% { transform: translateY(0px); opacity: 0.52; }
  45% { transform: translateY(-2.4px); opacity: 0.92; }
}
@keyframes bd-deck-mid {
  0%, 100% { transform: translateY(0px); opacity: 0.78; }
  45% { transform: translateY(-3.3px); opacity: 1; }
}
@keyframes bd-deck-top {
  0%, 100% { transform: translateY(0px) scale(1); }
  45% { transform: translateY(-4.4px) scale(1.03); }
}
@keyframes bd-core-pulse {
  0%, 100% { transform: scale(1); fill: #2563EB; }
  45% { transform: scale(1.18); fill: #06B6D4; }
}
@keyframes bd-radar-ripple {
  0% { transform: scale(0.75); opacity: 0.85; stroke-width: 2.2; }
  75% { transform: scale(2.45); opacity: 0; stroke-width: 0.6; }
  100% { transform: scale(2.45); opacity: 0; stroke-width: 0.6; }
}
@keyframes bd-glass-sheen {
  0%, 18% { transform: translateX(-78px) skewX(-22deg); opacity: 0; }
  32% { opacity: 0.42; }
  56% { transform: translateX(84px) skewX(-22deg); opacity: 0; }
  100% { transform: translateX(84px) skewX(-22deg); opacity: 0; }
}
.bd-icon-loop .bd-layer-bottom {
  transform-box: fill-box;
  transform-origin: center;
  animation: bd-deck-bottom 1.9s cubic-bezier(0.42, 0, 0.2, 1) infinite;
}
.bd-icon-loop .bd-layer-mid {
  transform-box: fill-box;
  transform-origin: center;
  animation: bd-deck-mid 1.9s cubic-bezier(0.42, 0, 0.2, 1) 0.14s infinite;
}
.bd-icon-loop .bd-layer-top {
  transform-box: fill-box;
  transform-origin: center;
  animation: bd-deck-top 1.9s cubic-bezier(0.42, 0, 0.2, 1) 0.28s infinite;
}
.bd-icon-loop .bd-core-dot {
  transform-box: fill-box;
  transform-origin: center;
  animation: bd-core-pulse 1.9s cubic-bezier(0.42, 0, 0.2, 1) 0.28s infinite;
}
.bd-icon-loop .bd-radar-ring {
  transform-box: fill-box;
  transform-origin: center;
  animation: bd-radar-ripple 1.9s cubic-bezier(0.22, 1, 0.36, 1) 0.28s infinite;
}
.bd-icon-loop .bd-sheen {
  animation: bd-glass-sheen 2.6s ease-in-out infinite;
}
.bd-icon-hover .bd-layer-bottom,
.bd-icon-hover .bd-layer-mid,
.bd-icon-hover .bd-layer-top,
.bd-icon-hover .bd-core-dot {
  transform-box: fill-box;
  transform-origin: center;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease, fill 280ms ease;
}
.bd-icon-hover .bd-sheen {
  transform: translateX(-78px) skewX(-22deg);
  opacity: 0;
  transition: transform 550ms cubic-bezier(0.22, 1, 0.36, 1), opacity 250ms ease;
}
.bd-brand-group:hover .bd-icon-hover .bd-layer-bottom,
.bd-icon-hover:hover .bd-layer-bottom {
  transform: translateY(1.4px);
  opacity: 0.78;
}
.bd-brand-group:hover .bd-icon-hover .bd-layer-mid,
.bd-icon-hover:hover .bd-layer-mid {
  transform: translateY(-0.6px);
  opacity: 0.96;
}
.bd-brand-group:hover .bd-icon-hover .bd-layer-top,
.bd-icon-hover:hover .bd-layer-top {
  transform: translateY(-2.8px) scale(1.03);
}
.bd-brand-group:hover .bd-icon-hover .bd-core-dot,
.bd-icon-hover:hover .bd-core-dot {
  transform: scale(1.16);
  fill: #06B6D4;
}
.bd-brand-group:hover .bd-icon-hover .bd-sheen,
.bd-icon-hover:hover .bd-sheen {
  transform: translateX(84px) skewX(-22deg);
  opacity: 0.42;
}
@media (prefers-reduced-motion: reduce) {
  .bd-icon-loop *, .bd-icon-hover * {
    animation: none !important;
    transition: none !important;
  }
}
`;

/**
 * Original geometric BotDeck emblem: stacked isometric command deck tiles
 * with an active neural signal core, diagonal glass sheen, and GPU cascade motion.
 * Completely independent of Telegram's logo.
 */
export function BotDeckIcon({
  size = 32,
  className = '',
  animated = 'none',
}: BotDeckIconProps) {
  const gradId = React.useId();
  const animClass =
    animated === 'loop'
      ? 'bd-icon-loop'
      : animated === 'hover'
        ? 'bd-icon-hover'
        : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${animClass} ${className}`.trim()}
      aria-label="BotDeck Logo"
    >
      {animated !== 'none' && <style>{BOTDECK_ICON_STYLES}</style>}
      <defs>
        <linearGradient id={`${gradId}-bg`} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06B6D4" />
          <stop offset="52%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id={`${gradId}-deck`} x1="16" y1="14" x2="48" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={`${gradId}-sheen`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${gradId}-clip`}>
          <rect x="4" y="4" width="56" height="56" rx="16" />
        </clipPath>
      </defs>

      {/* Rounded Aurora Squircle */}
      <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#${gradId}-bg)`} />

      {/* Clipped Diagonal Glass Sheen Sweep */}
      {animated !== 'none' && (
        <g clipPath={`url(#${gradId}-clip)`}>
          <rect
            className="bd-sheen"
            x="18"
            y="0"
            width="20"
            height="64"
            fill={`url(#${gradId}-sheen)`}
            opacity="0"
          />
        </g>
      )}

      {/* Bottom Deck Layer */}
      <path
        className="bd-layer-bottom"
        d="M16 41.5L32 49.5L48 41.5"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Middle Deck Layer */}
      <path
        className="bd-layer-mid"
        d="M16 33.5L32 41.5L48 33.5"
        stroke="rgba(255,255,255,0.82)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Top Command Deck Diamond + Signal Core */}
      <g className="bd-layer-top">
        <path
          d="M32 14.5L48.5 22.75L32 31L15.5 22.75L32 14.5Z"
          fill={`url(#${gradId}-deck)`}
        />
        {animated === 'loop' && (
          <circle
            className="bd-radar-ring"
            cx="32"
            cy="22.75"
            r="3.4"
            fill="none"
            stroke="#06B6D4"
            opacity="0"
          />
        )}
        <circle className="bd-core-dot" cx="32" cy="22.75" r="3.4" fill="#2563EB" />
      </g>
    </svg>
  );
}

export function BrandLogo({
  size = 32,
  showWordmark = true,
  subtitle,
  className = '',
  animated = 'hover',
}: BrandLogoProps) {
  return (
    <span className={`bd-brand-group inline-flex items-center gap-2.5 select-none ${className}`}>
      <BotDeckIcon size={size} animated={animated} />
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Bot<span className="text-blue-600 dark:text-cyan-400">Deck</span>
          </span>
          {subtitle && (
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
