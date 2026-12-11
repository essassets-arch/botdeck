'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { BotDeckIcon } from '@botdeck/ui';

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

  // Poll Telegram verification status smoothly while user completes 1-tap phone share in Telegram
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
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12">
      <div className="glass-tile-strong rounded-[30px] p-7 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <BotDeckIcon size={44} animated="hover" />
          <h1 className="mt-4 text-2xl font-extrabold text-slate-950">Start Your 7-Day Trial — ₹99</h1>
          <p className="mt-1 text-sm text-slate-600">
            {step === 1
              ? 'Create your workspace in 30 seconds and verify your Telegram account for free'
              : 'Verify your Telegram number to unlock your workspace & ₹99 7-day full trial'}
          </p>

          {/* 2-Step Progress Indicator */}
          <div className="mt-5 flex w-full items-center gap-2">
            <div className="flex-1 rounded-full bg-slate-950 py-1 text-[11px] font-bold text-white">
              1. Workspace Details
            </div>
            <div
              className={`flex-1 rounded-full py-1 text-[11px] font-bold transition ${
                step === 2
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-200/80 text-slate-500'
              }`}
            >
              2. Telegram OTP
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleStartVerification} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reg-fullname" className="block text-xs font-bold text-slate-700">
                Your Name
              </label>
              <input
                id="reg-fullname"
                required
                minLength={2}
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="e.g. Aarav Mehta"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-org" className="block text-xs font-bold text-slate-700">
                Brand / Channel Name
              </label>
              <input
                id="reg-org"
                required
                minLength={2}
                value={form.organizationName}
                onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                placeholder="e.g. Pro Traders Club"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-email" className="block text-xs font-bold text-slate-700">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@domain.com"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reg-password" className="block text-xs font-bold text-slate-700">
                Password (min. 8 characters)
              </label>
              <div className="relative mt-1.5">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white/90 py-2.5 pl-3.5 pr-10 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white shadow-lg hover:bg-slate-800 disabled:opacity-60"
            >
              {loading ? 'Preparing Telegram verification...' : 'Verify on Telegram & Continue →'}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Instant 1-tap verification via Telegram • ₹0 OTP cost
            </p>
          </form>
        ) : (
          <div className="mt-6 space-y-5">
            {/* Step 2A: Open Telegram Bot & Share Phone */}
            <div className="rounded-2xl border border-sky-200 bg-sky-50/75 p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
                  <Smartphone className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-extrabold text-slate-950">
                    Open Telegram & tap &ldquo;Share My Phone Number&rdquo;
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Tap the button below to open <strong>@{verifySession?.botUsername}</strong>, tap{' '}
                    <strong>Start</strong>, and share your Telegram number to receive your 6-digit
                    code instantly.
                  </p>
                </div>
              </div>

              <div className="mt-3.5 flex flex-col gap-2">
                <a
                  href={verifySession?.deepLink || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-sky-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-sky-600/20 transition hover:bg-sky-700"
                >
                  Open Telegram to Get OTP <ExternalLink className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedLink ? 'Verification Link Copied!' : 'Copy Link to Open on Phone'}
                </button>
              </div>
            </div>

            {/* Live Verification Status Banner */}
            {verifyStatus === 'VERIFIED' ? (
              <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Phone verified ({maskedPhone || 'Telegram verified'})! Enter the 6-digit code from
                  Telegram below.
                </span>
              </div>
            ) : verifyStatus === 'EXPIRED' ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-bold text-amber-800">
                This link expired. Click &ldquo;Edit details&rdquo; below to generate a fresh
                Telegram link.
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white/80 p-3.5 text-xs font-semibold text-slate-600">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-600" />
                <span>
                  {verifyStatus === 'AWAITING_PHONE'
                    ? 'Bot opened! Now tap "Share My Phone Number & Get OTP" inside Telegram...'
                    : 'Waiting for you to tap Start inside Telegram...'}
                </span>
              </div>
            )}

            {/* Step 2B: Enter 6-Digit OTP & Complete Signup */}
            <form onSubmit={handleCompleteRegistration} className="space-y-4">
              <div>
                <label htmlFor="reg-otp" className="block text-xs font-bold text-slate-700">
                  6-Digit Telegram Verification Code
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
                  placeholder="Enter 6-digit code"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/95 px-4 py-3 text-center text-lg font-extrabold tracking-[0.35em] text-slate-950 placeholder:text-sm placeholder:font-semibold placeholder:tracking-normal focus:border-sky-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading || otpCode.length !== 6 || verifyStatus !== 'VERIFIED'}
                className="w-full rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white shadow-lg hover:bg-slate-800 disabled:opacity-50"
              >
                {loading ? 'Creating verified workspace...' : 'Verify & Continue to ₹99 Trial →'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setError(null);
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 py-1 text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to edit details
              </button>
            </form>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-600">
          Already have an account?{' '}
          <Link href="/login" className="font-bold text-sky-700 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
