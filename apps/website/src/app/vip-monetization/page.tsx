'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { IncomeCalculator } from '@/components/IncomeCalculator';

export default function VipMonetizationPage() {
  return (
    <div>
      <section className="mx-auto max-w-6xl px-4 pt-14 pb-10 sm:px-6 lg:px-8">
        <div className="glass-tile-strong grid items-center gap-10 rounded-[32px] p-8 sm:p-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="rounded-full bg-emerald-500/10 px-3.5 py-1 text-xs font-bold text-emerald-700">
              Paid Telegram VIP Engine
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl leading-[1.08]">
              Sell VIP Telegram access on{' '}
              <span className="font-serif italic font-normal text-emerald-700">total autopilot.</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Never verify a UPI screenshot or manually kick an expired member again. Share one
              clean checkout link — BotDeck handles payments, private invite links, renewal nudges,
              and clean removal automatically.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-7 py-3.5 text-sm font-bold text-white shadow-lg hover:bg-slate-800"
              >
                Create Your First VIP Plan <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/pricing"
                className="glass-tile rounded-full px-6 py-3.5 text-sm font-bold text-slate-800"
              >
                View Commission Rates
              </Link>
            </div>
          </div>

          <div className="flex justify-center lg:col-span-5">
            <motion.img
              src="/images/vip-crown-3d.jpg"
              alt="Paid VIP Telegram Crown and Keycard"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6 }}
              className="studio-3d-blend animate-gentle-bob h-60 w-60 object-contain sm:h-72 sm:w-72"
            />
          </div>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            {
              step: '01 • Checkout',
              title: 'Own Razorpay (0% Fee), Personal UPI QR, or Platform Checkout',
              desc: 'Connect your own Razorpay for 0% commission on Starter+, grant 1-click VIP invites after personal GPay/PhonePe QR payments, or use BotDeck Platform Razorpay right away.',
            },
            {
              step: '02 • Instant Access',
              title: '1-Person Anti-Leak Invite Link',
              desc: 'The moment payment succeeds, your buyer gets a unique private Telegram link valid for 1 person only. Zero shared links, zero unpaid free-loaders.',
            },
            {
              step: '03 • Retention',
              title: 'Renewal Nudges & Clean Exit',
              desc: 'BotDeck sends friendly Telegram DM reminders 3 days and 24 hours before expiry, and cleanly removes unpaid members while letting them renew anytime.',
            },
          ].map((item) => (
            <div key={item.step} className="glass-tile-strong rounded-[26px] p-6">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-700">
                {item.step}
              </span>
              <h2 className="mt-2 text-lg font-extrabold text-slate-950">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 glass-tile rounded-[26px] p-6 grid gap-3 sm:grid-cols-3 text-sm font-semibold text-slate-700">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Monthly, Quarterly, Yearly & Lifetime</span>
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Works inside Telegram via /subscribe</span>
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Hosted /vip/[your-plan] checkout URL</span>
        </div>
      </section>

      <IncomeCalculator />
    </div>
  );
}
