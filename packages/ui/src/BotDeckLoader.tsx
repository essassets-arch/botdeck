import * as React from 'react';
import { BotDeckIcon } from './BrandLogo';

export interface BotDeckLoaderProps {
  fullscreen?: boolean;
  label?: string;
  subtitle?: string;
  size?: number;
  className?: string;
}

const LOADER_STYLES = `
@keyframes bd-halo-breathe {
  0%, 100% { transform: scale(0.92); opacity: 0.45; }
  50% { transform: scale(1.12); opacity: 0.8; }
}
@keyframes bd-rail-sweep {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(260%); }
}
.bd-loader-halo {
  animation: bd-halo-breathe 2.2s ease-in-out infinite;
}
.bd-loader-rail-bar {
  animation: bd-rail-sweep 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
@media (prefers-reduced-motion: reduce) {
  .bd-loader-halo, .bd-loader-rail-bar {
    animation: none !important;
  }
}
`;

export function BotDeckLoader({
  fullscreen = true,
  label = 'Loading BotDeck...',
  subtitle,
  size = 72,
  className = '',
}: BotDeckLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={`${
        fullscreen ? 'min-h-screen w-full px-6 py-12' : 'w-full py-16 px-4'
      } flex flex-col items-center justify-center bg-[#f6f8fc] text-slate-900 dark:bg-[#07090f] dark:text-slate-100 transition-colors duration-200 ${className}`.trim()}
    >
      <style>{LOADER_STYLES}</style>

      <div className="relative flex items-center justify-center">
        {/* Soft Ambient Aurora Halo */}
        <div
          className="bd-loader-halo pointer-events-none absolute rounded-full blur-2xl"
          style={{
            width: size * 1.9,
            height: size * 1.9,
            background:
              'radial-gradient(circle, rgba(6,182,212,0.34) 0%, rgba(37,99,235,0.22) 52%, transparent 74%)',
          }}
        />

        {/* Glass Emblem Pedestal */}
        <div className="relative flex items-center justify-center rounded-[26px] border border-white/90 bg-white/80 p-4 shadow-[0_20px_50px_rgba(37,99,235,0.14)] backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/85 dark:shadow-[0_20px_55px_rgba(6,182,212,0.16)]">
          <BotDeckIcon size={size} animated="loop" />
        </div>
      </div>

      {/* Wordmark */}
      <div className="mt-6 text-xl font-extrabold tracking-tight text-slate-950 dark:text-white">
        Bot<span className="text-blue-600 dark:text-cyan-400">Deck</span>
      </div>

      {/* Indeterminate Shimmer Progress Rail */}
      <div className="mt-4 h-[3px] w-36 overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
        <div
          className="bd-loader-rail-bar h-full w-16 rounded-full"
          style={{
            background: 'linear-gradient(90deg, #06B6D4 0%, #2563EB 55%, #10B981 100%)',
          }}
        />
      </div>

      {/* Crisp Human-Friendly Status Label */}
      {label && (
        <p className="mt-3.5 text-center text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
      )}
      {subtitle && (
        <p className="mt-1 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {subtitle}
        </p>
      )}
    </div>
  );
}
