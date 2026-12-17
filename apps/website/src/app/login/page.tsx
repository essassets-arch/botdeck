'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          Array.isArray(data.message) ? data.message[0] : data.message || 'Sign in failed.',
        );
      }
      localStorage.setItem('botdeck_access_token', data.accessToken);
      localStorage.setItem('botdeck_refresh_token', data.refreshToken);
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] lg:h-[calc(100vh-72px)] lg:overflow-hidden grid lg:grid-cols-12 bg-white text-black p-0 lg:p-3 gap-0 lg:gap-3 box-border">
      {/* Left Premium Framed Hero Panel */}
      <section className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden rounded-[28px] bg-[#0B224C] text-white p-8 xl:p-10">
        <img
          src="/images/hero.jpg"
          alt="BotDeck robot holding a golden entry pass"
          className="absolute inset-0 h-full w-full object-cover object-[78%_62%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(10,30,68,0.55) 0%, rgba(10,30,68,0.18) 38%, rgba(0,0,0,0.84) 80%, #000 100%)',
          }}
        />

        {/* Refined Floating Chat Bubbles */}
        <div className="relative z-10 max-w-[330px]">
          <div className="flex flex-col gap-2 -rotate-1">
            <div className="self-start px-4 py-2 rounded-[16px_16px_16px_4px] bg-white/95 backdrop-blur text-black text-[14px] leading-snug font-medium shadow-lg">
              3 new VIP payments just landed.
            </div>
            <div className="self-end px-4 py-2 rounded-[16px_16px_4px_16px] bg-black/90 backdrop-blur text-white text-[14px] leading-snug font-medium shadow-lg">
              Private invite links sent automatically.
            </div>
            <div className="self-end px-4 py-2 rounded-[16px_16px_4px_16px] bg-[#FFC21A] text-black text-[14px] leading-snug font-semibold shadow-lg">
              AI agent handled 18 DMs for you.
            </div>
          </div>
        </div>

        {/* Bottom Display Copy */}
        <div className="relative z-10 mt-auto">
          <h2 className="m-0 text-[clamp(34px,3.6vw,54px)] leading-[0.94] tracking-[-0.05em] font-medium uppercase">
            <span className="block">RUNS WHILE</span>
            <span className="block pl-[0.75em]">YOU&apos;RE</span>
            <span className="block pl-[0.35em] text-[#FFC21A]">AWAY</span>
          </h2>
          <p className="mt-3 max-w-[40ch] text-[14px] leading-relaxed text-white/75">
            Jump back into your shared team inbox, live VIP subscriptions, join funnels, and broadcasts.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[12px] font-medium">
            <span className="rounded-full border border-white/15 bg-white/10 backdrop-blur px-3 py-1 text-white/95">
              Shared Team Inbox
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 backdrop-blur px-3 py-1 text-white/95">
              Live Renewals
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 backdrop-blur px-3 py-1 text-white/95">
              Group Shield
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 backdrop-blur px-3 py-1 text-white/95">
              Bot Flows
            </span>
          </div>
        </div>
      </section>

      {/* Right Ultra-Clean Compact Sign In Panel */}
      <section className="lg:col-span-6 flex flex-col justify-center px-6 py-6 lg:py-2 sm:px-10 lg:px-14 xl:px-20 bg-white lg:overflow-hidden">
        <div className="mx-auto w-full max-w-[410px]">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFC21A] px-3 py-1 text-[12px] font-semibold text-black">
            BotDeck Workspace
          </div>

          <h1 className="mt-3 text-[30px] sm:text-[34px] leading-[1.05] tracking-[-0.04em] font-medium text-black">
            Welcome back
          </h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-black/55">
            Sign in to manage your bots, VIP channels, and shared team inbox.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-800">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="block text-[12.5px] font-semibold text-black/85">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#FAFAFA] px-3.5 py-2.5 text-[14px] text-black placeholder:text-black/35 focus:border-black focus:bg-white focus:outline-none transition"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-[12.5px] font-semibold text-black/85">
                Password
              </label>
              <div className="relative mt-1">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-black/15 bg-[#FAFAFA] py-2.5 pl-3.5 pr-10 text-[14px] text-black placeholder:text-black/35 focus:border-black focus:bg-white focus:outline-none transition"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-black/40 hover:text-black transition"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full bg-black py-3.5 px-6 text-[15px] font-medium text-white transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in to workspace
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-[13px] text-black/55">
            New to BotDeck?{' '}
            <Link
              href="/register"
              className="font-semibold text-[#1467C6] hover:underline no-underline"
            >
              Start 7-day trial for ₹99
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
