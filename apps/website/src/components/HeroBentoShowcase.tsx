'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Bell, CheckCircle2, Play, Sparkles, Lock } from 'lucide-react';

const CHAT_STEPS = [
  { id: 1, label: 'Lead asks' },
  { id: 2, label: 'AI typing' },
  { id: 3, label: 'AI sends VIP link' },
  { id: 4, label: 'UPI Paid & Unlocked' },
];

export function HeroBentoShowcase() {
  const [step, setStep] = useState(1);
  const [funnelPulse, setFunnelPulse] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStep((prev) => (prev >= 4 ? 1 : prev + 1));
    }, 2600);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const ft = setInterval(() => {
      setFunnelPulse((p) => (p + 1) % 3);
    }, 1800);
    return () => clearInterval(ft);
  }, []);

  return (
    <section className="relative mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 lg:px-8 lg:pt-16">
      {/* Centered Hero Copy */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto max-w-3xl text-center"
      >
        <div className="glass-tile inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          Live in 2 minutes • No Meta approval • No video review • ₹0 message fees
        </div>

        <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-6xl leading-[1.06]">
          Your Telegram Empire,
          <br />
          <span className="font-serif italic font-normal bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 bg-clip-text text-transparent">
            Beautifully Automated.
          </span>
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-base sm:text-lg leading-relaxed text-slate-600">
          Turn your Telegram channel into predictable monthly income. Collect UPI & card payments,
          deliver private 1-person invite links, auto-remove expired members, and let AI close leads
          in your DMs 24/7.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <Link
            href="/register"
            className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-7 py-3.5 text-sm font-bold text-white shadow-xl shadow-slate-900/20 transition hover:scale-[1.02] hover:bg-slate-800"
          >
            Start 7-Day Trial — ₹99 <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="#how-it-works-video"
            className="glass-tile-strong inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold text-slate-800 transition hover:scale-[1.02]"
          >
            <Play className="h-3.5 w-3.5 fill-sky-600 text-sky-600" /> Watch 3-Min Full Walkthrough
          </a>
        </div>
      </motion.div>

      {/* 4-Tile Asymmetrical Spatial Frosted-Glass Bento Grid */}
      <div className="mt-14 grid gap-5 lg:grid-cols-12">
        {/* TILE 1 (Left Tall): Interactive Animated iPhone Telegram AI Closer */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          whileHover={{ y: -4 }}
          className="glass-tile-strong relative flex flex-col justify-between overflow-hidden rounded-[28px] p-6 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
                <Sparkles className="h-3 w-3" /> 24/7 AI Sales Agent
              </span>
              <h2 className="mt-2 text-lg font-extrabold text-slate-950">
                Replies in 2 seconds. Closes while you sleep.
              </h2>
            </div>
          </div>

          {/* Sleek Titanium Phone Mockup with Living Chat Loop */}
          <div className="mx-auto mt-5 w-full max-w-[295px] rounded-[34px] border-[6px] border-slate-900 bg-white p-3.5 shadow-[0_24px_50px_rgba(15,23,42,0.16)]">
            {/* Dynamic Island */}
            <div className="mx-auto mb-3 h-4 w-20 rounded-full bg-slate-950" />

            {/* Chat Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-xs font-extrabold text-white">
                  BD
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">Your Brand Assistant</p>
                  <p className="text-[10px] font-semibold text-emerald-600">● Online • AI + Business DM</p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-500">
                LIVE
              </span>
            </div>

            {/* Animated Message Stream */}
            <div className="mt-3 flex min-h-[215px] flex-col gap-2.5 text-[11.5px]">
              {/* Buyer Bubble */}
              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="self-start max-w-[85%] rounded-2xl rounded-tl-sm bg-slate-100 px-3 py-2 text-slate-800"
              >
                Hi! How do I join the VIP Signals channel?
              </motion.div>

              <AnimatePresence mode="wait">
                {step === 2 && (
                  <motion.div
                    key="typing"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="self-end rounded-2xl bg-sky-50 px-3 py-2 text-[11px] font-medium text-sky-700 flex items-center gap-1"
                  >
                    <span>AI replying</span>
                    <span className="inline-flex gap-0.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-bounce" />
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-bounce [animation-delay:120ms]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-bounce [animation-delay:240ms]" />
                    </span>
                  </motion.div>
                )}

                {step >= 3 && (
                  <motion.div
                    key="reply"
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className="self-end max-w-[92%] space-y-2 rounded-2xl rounded-tr-sm bg-gradient-to-br from-sky-600 to-indigo-600 p-3 text-white shadow-md"
                  >
                    <p className="leading-snug">
                      Hey! Instant access unlocks right after UPI payment. Tap below to get your
                      private invite:
                    </p>
                    <div className="rounded-xl bg-white/20 px-3 py-1.5 text-center text-[11px] font-bold backdrop-blur-sm">
                      Join VIP — ₹999/mo →
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {step === 4 && (
                  <motion.div
                    key="paid"
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="mt-auto flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="leading-tight">
                      <p className="text-[11px] font-extrabold">₹999 Paid via UPI!</p>
                      <p className="text-[10px] text-emerald-700">1-person private link delivered ✓</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Interactive Step Dots */}
            <div className="mt-3 flex items-center justify-center gap-1.5 pt-2 border-t border-slate-100">
              {CHAT_STEPS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  title={s.label}
                  className={`h-1.5 rounded-full transition-all ${
                    step === s.id ? 'w-5 bg-sky-600' : 'w-1.5 bg-slate-300'
                  }`}
                />
              ))}
            </div>
          </div>
        </motion.div>

        {/* RIGHT 7 COLUMNS: Top Wide Tile + 2 Bottom Split Tiles */}
        <div className="grid gap-5 lg:col-span-7 lg:grid-rows-2">
          {/* TILE 2 (Wide Top-Right): Rising Monthly Income + 3D Emerald Rupee Coin */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.18 }}
            whileHover={{ y: -4 }}
            className="glass-tile-strong relative flex flex-col justify-between overflow-hidden rounded-[28px] p-6 sm:flex-row sm:items-center gap-6"
          >
            <div className="flex items-center gap-5 sm:max-w-[56%]">
              <img
                src="/images/emerald-rupee-3d.jpg"
                alt="Automatic Monthly UPI & Card VIP Revenue"
                className="studio-3d-blend animate-gentle-bob h-28 w-28 shrink-0 object-contain sm:h-32 sm:w-32"
              />
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Paid VIP Subscriptions
                </span>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight text-slate-950">
                  Rising Monthly Income, Zero Chasing
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Accept UPI & Cards, send single-use invite links, nudge renewals 3 days early, and
                  remove expired members automatically.
                </p>
              </div>
            </div>

            {/* Animated Rising Revenue Wave SVG */}
            <div className="w-full sm:w-[44%]">
              <svg viewBox="0 0 240 110" className="w-full overflow-visible">
                <defs>
                  <linearGradient id="revArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                  </linearGradient>
                  <linearGradient id="revStroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#0EA5E9" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
                <motion.path
                  d="M 8 92 C 42 84, 58 64, 92 68 C 126 72, 146 38, 178 40 C 204 42, 220 22, 234 12 L 234 104 L 8 104 Z"
                  fill="url(#revArea)"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.9, delay: 0.35 }}
                />
                <motion.path
                  d="M 8 92 C 42 84, 58 64, 92 68 C 126 72, 146 38, 178 40 C 204 42, 220 22, 234 12"
                  fill="none"
                  stroke="url(#revStroke)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray="360"
                  initial={{ strokeDashoffset: 360 }}
                  animate={{ strokeDashoffset: 0 }}
                  transition={{ duration: 1.4, delay: 0.25, ease: 'easeOut' }}
                />
                <motion.circle
                  cx="234"
                  cy="12"
                  r="5"
                  fill="#10B981"
                  initial={{ scale: 0 }}
                  animate={{ scale: [0, 1.3, 1] }}
                  transition={{ delay: 1.5, duration: 0.4 }}
                />
              </svg>
              <div className="flex justify-between px-1 text-[10px] font-semibold text-slate-400">
                <span>Month 1</span>
                <span>Auto-Renewals</span>
                <span className="text-emerald-600">Recurring Growth</span>
              </div>
            </div>
          </motion.div>

          {/* Bottom Split Row: Tile 3 + Tile 4 */}
          <div className="grid gap-5 sm:grid-cols-12">
            {/* TILE 3 (Bottom-Middle): Animated Auto-DM Join Funnel */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.26 }}
              whileHover={{ y: -4 }}
              className="glass-tile-strong flex flex-col justify-between rounded-[28px] p-6 sm:col-span-7"
            >
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                  Auto-DM Join Funnel
                </span>
                <h2 className="mt-2 text-lg font-extrabold text-slate-950">
                  Greet every new joiner automatically
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  The second someone requests to join your channel, send them a welcome gift or VIP
                  offer in DM before approving.
                </p>
              </div>

              {/* Animated Step Flow */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <div
                  className={`flex items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-bold transition-all duration-300 ${
                    funnelPulse === 0
                      ? 'border-sky-300 bg-sky-50 text-sky-900 shadow-sm scale-[1.03]'
                      : 'border-slate-200 bg-white/80 text-slate-600'
                  }`}
                >
                  <Bell className="h-3.5 w-3.5 text-sky-600" /> Request to Join
                </div>

                <ArrowRight className="h-4 w-4 text-sky-500 shrink-0" />

                <div
                  className={`flex items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-bold transition-all duration-300 ${
                    funnelPulse === 1
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-900 shadow-sm scale-[1.03]'
                      : 'border-slate-200 bg-white/80 text-slate-600'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" /> Welcome DM Sent
                </div>

                <ArrowRight className="h-4 w-4 text-emerald-500 shrink-0" />

                <div
                  className={`flex items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-bold transition-all duration-300 ${
                    funnelPulse === 2
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 shadow-sm scale-[1.03]'
                      : 'border-slate-200 bg-white/80 text-slate-600'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5 text-emerald-600" /> Approved ✓
                </div>
              </div>
            </motion.div>

            {/* TILE 4 (Bottom-Right): 3D Brushed Steel Shield + ₹0 Broadcast Fees */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.34 }}
              whileHover={{ y: -4 }}
              className="glass-tile-strong flex flex-col items-center justify-center rounded-[28px] p-6 text-center sm:col-span-5"
            >
              <img
                src="/images/chrome-shield-3d.jpg"
                alt="Spam-Free Groups and Zero Broadcast Fees"
                className="studio-3d-blend animate-gentle-bob h-24 w-24 object-contain"
              />
              <div className="mt-2 inline-flex items-baseline gap-1.5 rounded-2xl bg-emerald-500/10 px-4 py-1.5">
                <span className="text-3xl font-extrabold tracking-tight text-slate-950">₹0</span>
                <span className="text-xs font-bold text-emerald-700">Broadcast Fees</span>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                Message 100% of subscribers free + auto-block group spam links.
              </p>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
