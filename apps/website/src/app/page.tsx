'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { HeroBentoShowcase } from '@/components/HeroBentoShowcase';
import { MasterWalkthroughTheater } from '@/components/MasterWalkthroughTheater';
import { IncomeCalculator } from '@/components/IncomeCalculator';

const FEATURE_CARDS = [
  {
    img: '/images/vip-crown-3d.jpg',
    badge: 'Paid VIP Channels & Groups',
    title: 'Get paid automatically. Lock out link-sharers.',
    desc: 'Create monthly, quarterly, yearly, or lifetime passes in INR. When someone pays via UPI or Card, BotDeck sends a private 1-person invite link that cannot be shared with friends — and removes them cleanly if they forget to renew.',
  },
  {
    img: '/images/ai-orb-3d.jpg',
    badge: '24/7 AI Sales Concierge',
    title: 'Answer every buyer inside Bot & Founder DMs.',
    desc: 'Paste your FAQs, pricing, and offers once. Your AI assistant replies in 2 seconds inside both your Telegram bot and your personal Telegram Business DMs — and pauses automatically the moment a human teammate steps in.',
  },
  {
    img: '/images/emerald-rupee-3d.jpg',
    badge: '₹0 High-Speed Broadcasts',
    title: 'Reach 100% of your audience without per-message fees.',
    desc: 'Unlike WhatsApp charging for every promotional broadcast, send launches, daily insights, and expired-VIP win-back offers directly into subscriber DMs for ₹0 API cost.',
  },
  {
    img: '/images/chrome-shield-3d.jpg',
    badge: 'Spam-Free Groups & Lead Funnels',
    title: 'Capture every join request & keep groups spotless.',
    desc: 'Greet people privately the second they tap Request to Join, track which YouTube or Instagram link brought the most buyers, and auto-delete spam links in your Supergroups.',
  },
];

export default function HomePage() {
  return (
    <div>
      {/* 1. Spatial Aurora Glass Hero + Animated 4-Tile Bento */}
      <HeroBentoShowcase />

      {/* 1.5 Complete End-to-End Interactive Hinglish Walkthrough Theater */}
      <MasterWalkthroughTheater />

      {/* 2. Pain vs. Relief Comparison */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Stop running your community from{' '}
            <span className="font-serif italic font-normal text-rose-600">spreadsheets & screenshots</span>
          </h2>
          <p className="mt-3 text-base text-slate-600">
            See why educators, trading analysts, coaches, and B2B founders move their paid Telegram
            operations onto BotDeck.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="rounded-[28px] border border-rose-200/80 bg-white/75 p-7 backdrop-blur-xl shadow-glass"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
              <XCircle className="h-3.5 w-3.5" /> The Old Manual Way
            </span>
            <ul className="mt-5 space-y-3.5 text-sm text-slate-700">
              {[
                'Checking dozens of UPI payment screenshots manually every evening',
                'Members forwarding your channel invite link to unpaid friends',
                'Forgetting to remove expired subscribers who stay for free for months',
                'Losing hot leads who message your Telegram at 11 PM asking about pricing',
                'Paying expensive per-message fees on WhatsApp just to notify your audience',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="rounded-[28px] border border-emerald-200/90 bg-white/85 p-7 backdrop-blur-xl shadow-glass-lg"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> With BotDeck on Autopilot
            </span>
            <ul className="mt-5 space-y-3.5 text-sm text-slate-800 font-medium">
              {[
                'Hosted UPI & Card checkout verifies every rupee automatically via Razorpay',
                'Unique 1-person invite link expires in 48 hours — zero link leaks',
                'Polite renewal reminders 3 days & 24 hours early, plus clean auto-removal on expiry',
                '24/7 AI assistant answers questions and drops checkout links in Bot & Founder DMs',
                '₹0 messaging fees for unlimited segmented Telegram announcements',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </section>

      {/* 3. Bespoke 3D Product Storytelling Grid */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Four revenue engines.{' '}
            <span className="font-serif italic font-normal text-sky-700">One effortless workspace.</span>
          </h2>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {FEATURE_CARDS.map((card, i) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              whileHover={{ y: -5 }}
              className="glass-tile-strong flex flex-col sm:flex-row items-center gap-6 rounded-[28px] p-7"
            >
              <img
                src={card.img}
                alt={card.title}
                className="studio-3d-blend h-28 w-28 shrink-0 object-contain sm:h-32 sm:w-32"
              />
              <div>
                <span className="inline-block rounded-full bg-sky-500/10 px-3 py-0.5 text-[11px] font-bold text-sky-700">
                  {card.badge}
                </span>
                <h3 className="mt-2 text-lg font-extrabold text-slate-950">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{card.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 4. Interactive Income Calculator */}
      <IncomeCalculator />

      {/* 5. 2-Minute Live Setup — Zero Meta Friction */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="glass-tile-strong rounded-[32px] p-8 sm:p-12">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-700">
                <Clock className="h-3.5 w-3.5" /> Zero Waiting • Zero Video Review
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950">
                Go live in 2 minutes flat
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-600">
              No business verification delays, no screencast videos, and no template approvals.
              Connect your official Telegram bot and start earning today.
            </p>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              {
                num: '01',
                time: '60 seconds',
                title: 'Create your bot on Telegram',
                text: 'Message @BotFather on Telegram, tap /newbot, choose your brand name, and copy your instant token.',
              },
              {
                num: '02',
                time: '15 seconds',
                title: 'Paste into BotDeck',
                text: 'Drop your token into BotDeck. We connect everything live automatically — zero coding required.',
              },
              {
                num: '03',
                time: '30 seconds',
                title: 'Add to your VIP Channel & earn',
                text: 'Promote your bot as Channel Admin, set your monthly price, and share your ready-to-pay checkout link.',
              },
            ].map((s) => (
              <div
                key={s.num}
                className="rounded-3xl border border-slate-200/80 bg-white/85 p-6 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-extrabold text-sky-600">{s.num}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                    {s.time}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-extrabold text-slate-950">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-8 py-4 text-sm font-bold text-white shadow-xl shadow-slate-900/15 transition hover:bg-slate-800"
            >
              Create Your Free Workspace <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/pricing"
              className="rounded-full border border-slate-300 bg-white px-7 py-4 text-sm font-bold text-slate-800 transition hover:bg-slate-50"
            >
              Compare Plans (From ₹1,499/mo)
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
