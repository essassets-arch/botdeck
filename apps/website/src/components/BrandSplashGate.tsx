'use client';
import { useEffect, useState } from 'react';
import { BotDeckLoader } from '@botdeck/ui';

const SPLASH_SESSION_KEY = 'botdeck_intro_seen_v1';

/**
 * Displays a crisp 650ms animated BotDeck emblem reveal once per browser session
 * on public website entry, then smoothly cross-fades out with zero repeat friction.
 */
export function BrandSplashGate() {
  const [phase, setPhase] = useState<'hidden' | 'showing' | 'fading'>('hidden');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const forcePreview = new URLSearchParams(window.location.search).get('previewSplash') === '1';
    const alreadySeen = window.sessionStorage.getItem(SPLASH_SESSION_KEY) === '1';
    if (alreadySeen && !forcePreview) return;

    setPhase('showing');

    const fadeTimer = window.setTimeout(() => setPhase('fading'), forcePreview ? 1800 : 650);
    const hideTimer = window.setTimeout(() => {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      setPhase('hidden');
    }, forcePreview ? 2150 : 980);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (phase === 'hidden') return null;

  return (
    <div
      className={`fixed inset-0 z-[100] transition-opacity duration-300 ease-out ${
        phase === 'fading' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <BotDeckLoader
        fullscreen
        size={76}
        label="Automating your Telegram growth..."
      />
    </div>
  );
}
