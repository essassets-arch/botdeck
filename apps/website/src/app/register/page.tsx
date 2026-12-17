'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

type VerifyStatus = 'PENDING' | 'AWAITING_PHONE' | 'VERIFIED' | 'CONSUMED' | 'EXPIRED';

interface VerifySession {
  verificationToken: string;
  botUsername: string;
  deepLink: string;
  expiresAt: string;
}

export default function RegisterPage() {
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState({
    fullName: '',
    organizationName: '',
    email: '',
    password: '',
  });
  const [verifySession, setVerifySession] = useState<VerifySession | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<VerifyStatus>('PENDING');
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (step !== 2 || !verifySession) return;
    if (verifyStatus === 'VERIFIED' || verifyStatus === 'EXPIRED' || verifyStatus === 'CONSUMED') {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/v1/auth/telegram-verify/status?token=${encodeURIComponent(verifySession.verificationToken)}`,
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        if (data.status) setVerifyStatus(data.status as VerifyStatus);
        if (data.maskedPhone) setMaskedPhone(data.maskedPhone);
      } catch {
        // retry silently on next tick
      }
    };

    poll();
    const timer = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [step, verifySession, verifyStatus]);

  const handleStartVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/telegram-verify/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          Array.isArray(data.message) ? data.message[0] : data.message || 'Unable to start verification.',
        );
      }
      setVerifySession(data);
      setVerifyStatus('PENDING');
      setMaskedPhone(null);
      setOtpCode('');
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Telegram verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifySession) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          verificationToken: verifySession.verificationToken,
          otpCode: otpCode.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          Array.isArray(data.message) ? data.message[0] : data.message || 'Registration failed.',
        );
      }
      localStorage.setItem('botdeck_access_token', data.accessToken);
      localStorage.setItem('botdeck_refresh_token', data.refreshToken);
      window.location.href = '/dashboard/billing';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!verifySession) return;
    try {
      await navigator.clipboard.writeText(verifySession.deepLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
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
              How do I join the VIP group?
            </div>
            <div className="self-end px-4 py-2 rounded-[16px_16px_4px_16px] bg-black/90 backdrop-blur text-white text-[14px] leading-snug font-medium shadow-lg">
              Pick a plan and pay here.
            </div>
            <div className="self-end px-4 py-2 rounded-[16px_16px_4px_16px] bg-[#FFC21A] text-black text-[14px] leading-snug font-semibold shadow-lg">
              Payment received. Invite ready.
            </div>
          </div>
        </div>

        {/* Bottom Display Copy — compact so everything fits in 1 laptop viewport */}
        <div className="relative z-10 mt-auto">
          <h2 className="m-0 text-[clamp(34px,3.6vw,54px)] leading-[0.94] tracking-[-0.05em] font-medium uppercase">
            <span className="block">TURN YOUR</span>
            <span className="block pl-[0.75em]">TELEGRAM</span>
            <span className="block pl-[0.35em] text-[#FFC21A]">INTO INCOME</span>
          </h2>
          <p className="mt-3 max-w-[40ch] text-[14px] leading-relaxed text-white/75">
            Charge via Razorpay or UPI, send private 48-hour invites, and automate renewals.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[12px] font-medium">
            <span className="rounded-full border border-white/15 bg-white/10 backdrop-blur px-3 py-1 text-white/95">
              Razorpay &amp; UPI
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 backdrop-blur px-3 py-1 text-white/95">
              48h Private Invites
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 backdrop-blur px-3 py-1 text-white/95">
              24/7 AI Agent
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 backdrop-blur px-3 py-1 text-white/95">
              ₹0 Broadcasts
            </span>
          </div>
        </div>
      </section>

      {/* Right Ultra-Clean Compact Form Panel */}
      <section className="lg:col-span-6 flex flex-col justify-center px-6 py-6 lg:py-2 sm:px-10 lg:px-14 xl:px-20 bg-white lg:overflow-hidden">
        <div className="mx-auto w-full max-w-[400px]">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFC21A] px-3 py-0.5 text-[11.5px] font-semibold text-black">
            7-Day Full Trial • ₹99
          </div>

          <h1 className="mt-2.5 text-[28px] sm:text-[32px] leading-[1.05] tracking-[-0.04em] font-medium text-black">
            {step === 1 ? 'Create your workspace' : 'Verify on Telegram'}
          </h1>
          <p className="mt-1 text-[13.5px] leading-snug text-black/55">
            {step === 1
              ? 'Set up your account in 30 seconds and verify your Telegram number for free.'
              : 'One tap inside Telegram confirms your number and unlocks your ₹99 trial.'}
          </p>

          {error && (
            <div className="mt-2.5 rounded-xl border border-rose-500/30 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-800">
              {error}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleStartVerification} className="mt-4 space-y-2.5">
              <div>
                <label htmlFor="reg-fullname" className="block text-[12px] font-semibold text-black/85">
                  Your name
                </label>
                <input
                  id="reg-fullname"
                  required
                  minLength={2}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="e.g. Aarav Mehta"
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#FAFAFA] px-3.5 py-2 text-[13.5px] text-black placeholder:text-black/35 focus:border-black focus:bg-white focus:outline-none transition"
                />
              </div>

              <div>
                <label htmlFor="reg-org" className="block text-[12px] font-semibold text-black/85">
                  Brand or channel name
                </label>
                <input
                  id="reg-org"
                  required
                  minLength={2}
                  value={form.organizationName}
                  onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                  placeholder="e.g. Pro Traders Club"
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#FAFAFA] px-3.5 py-2 text-[13.5px] text-black placeholder:text-black/35 focus:border-black focus:bg-white focus:outline-none transition"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-[12px] font-semibold text-black/85">
                  Email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@domain.com"
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#FAFAFA] px-3.5 py-2 text-[13.5px] text-black placeholder:text-black/35 focus:border-black focus:bg-white focus:outline-none transition"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-[12px] font-semibold text-black/85">
                  Password <span className="font-normal text-black/45">(min. 8 characters)</span>
                </label>
                <div className="relative mt-1">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Create a strong password"
                    className="w-full rounded-xl border border-black/15 bg-[#FAFAFA] py-2 pl-3.5 pr-10 text-[13.5px] text-black placeholder:text-black/35 focus:border-black focus:bg-white focus:outline-none transition"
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
                className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full bg-black py-3 px-6 text-[14.5px] font-medium text-white transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing Telegram verification...
                  </>
                ) : (
                  <>
                    Verify on Telegram &amp; continue
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <p className="flex items-center justify-center gap-1.5 pt-0.5 text-[12px] text-black/50">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0B6B45]" />
                Instant 1-tap verification via Telegram • ₹0 OTP cost
              </p>
            </form>
          ) : (
            <div className="mt-5 space-y-3.5">
              <div className="rounded-2xl bg-[#1467C6] p-4 text-white">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFC21A] text-black">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold leading-snug">
                      Open Telegram &amp; tap &ldquo;Share My Phone Number&rdquo;
                    </div>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-white/85">
                      Open <strong>@{verifySession?.botUsername}</strong>, tap <strong>Start</strong>,
                      and share your number to get your 6-digit code.
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-2">
                  <a
                    href={verifySession?.deepLink || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-[14px] font-semibold text-black transition-transform hover:scale-[1.01] no-underline"
                  >
                    Open Telegram to get OTP <ExternalLink className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/30 bg-white/10 py-2 text-[12.5px] font-medium text-white hover:bg-white/15 transition"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedLink ? 'Verification link copied!' : 'Copy link to open on phone'}
                  </button>
                </div>
              </div>

              {verifyStatus === 'VERIFIED' ? (
                <div className="flex items-center gap-2.5 rounded-xl bg-[#0B6B45] p-3 text-[12.5px] font-medium text-white">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FFC21A]" />
                  <span>
                    Phone verified ({maskedPhone || 'Telegram verified'})! Enter your 6-digit code below.
                  </span>
                </div>
              ) : verifyStatus === 'EXPIRED' ? (
                <div className="rounded-xl bg-[#FFC21A] p-3 text-[12.5px] font-semibold text-black">
                  This link expired. Click &ldquo;Back to edit details&rdquo; below to generate a fresh link.
                </div>
              ) : (
                <div className="flex items-center gap-2.5 rounded-xl border border-black/10 bg-black/[0.03] p-3 text-[12.5px] font-medium text-black/70">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#1467C6]" />
                  <span>
                    {verifyStatus === 'AWAITING_PHONE'
                      ? 'Bot opened! Tap "Share My Phone Number & Get OTP" inside Telegram...'
                      : 'Waiting for you to tap Start inside Telegram...'}
                  </span>
                </div>
              )}

              <form onSubmit={handleCompleteRegistration} className="space-y-3">
                <div>
                  <label htmlFor="reg-otp" className="block text-[12.5px] font-semibold text-black/85">
                    6-digit Telegram verification code
                  </label>
                  <input
                    id="reg-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="mt-1 w-full rounded-xl border border-black/20 bg-[#FAFAFA] px-4 py-3 text-center text-xl font-semibold tracking-[0.4em] text-black placeholder:text-black/25 focus:border-black focus:bg-white focus:outline-none transition"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6 || verifyStatus !== 'VERIFIED'}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-black py-3.5 px-6 text-[15px] font-medium text-white transition-transform hover:scale-[1.01] disabled:opacity-40"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating verified workspace...
                    </>
                  ) : (
                    <>
                      Verify &amp; continue to ₹99 trial
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setError(null);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 py-1 text-[12.5px] font-medium text-black/55 hover:text-black transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to edit details
                </button>
              </form>
            </div>
          )}

          <p className="mt-5 text-center text-[13px] text-black/55">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-[#1467C6] hover:underline no-underline">
              Sign in
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
