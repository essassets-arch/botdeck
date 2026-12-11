'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Menu, X, ArrowRight } from 'lucide-react';
import { BotDeckIcon } from '@botdeck/ui';

const NAV_LINKS = [
  { href: '/features', label: 'How It Works' },
  { href: '/vip-monetization', label: 'Paid VIP Channels' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/api-docs', label: 'API' },
  { href: '/contact', label: 'Contact' },
];

export function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 px-4 pt-4 sm:px-6">
      <div className="glass-tile-strong mx-auto flex h-14 max-w-5xl items-center justify-between rounded-full px-4 sm:px-5">
        <Link href="/" className="bd-brand-group flex items-center gap-2.5 pl-1">
          <BotDeckIcon size={30} animated="hover" />
          <span className="text-[16px] font-extrabold tracking-tight text-slate-900">
            Bot<span className="bg-gradient-to-r from-sky-600 to-indigo-600 bg-clip-text text-transparent">Deck</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-[13px] font-semibold text-slate-600 transition hover:text-slate-950"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href="/login"
            className="rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-900/5 hover:text-slate-950"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 px-4 py-2 text-[13px] font-bold text-white shadow-md shadow-slate-900/15 transition hover:bg-slate-800"
          >
            Start ₹99 Trial <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
          className="inline-flex items-center justify-center rounded-full border border-slate-200/80 bg-white/80 p-2 text-slate-700 md:hidden"
        >
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {open && (
        <div className="glass-tile-strong mx-auto mt-2 max-w-5xl rounded-3xl p-4 md:hidden">
          <div className="flex flex-col space-y-1">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-2xl px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-900/5 hover:text-slate-950"
              >
                {l.label}
              </Link>
            ))}
            <div className="grid grid-cols-2 gap-2.5 pt-3">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="rounded-full border border-slate-300 bg-white py-2.5 text-center text-sm font-semibold text-slate-800"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                onClick={() => setOpen(false)}
                className="rounded-full bg-slate-950 py-2.5 text-center text-sm font-bold text-white"
              >
                Start ₹99 Trial
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
