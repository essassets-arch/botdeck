'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

const PILLARS = [
  {
    img: '/images/vip-crown-3d.jpg',
    eyebrow: 'Paid Communities',
    title: 'Turn Private Channels & Groups Into Recurring Income',
    summary:
      'Set monthly, quarterly, yearly, or lifetime pricing in rupees and share a clean checkout link anywhere — Instagram bio, YouTube, or inside Telegram itself.',
    bullets: [
      'Accept UPI, Cards & NetBanking via Razorpay (use Platform Checkout or connect your own Razorpay account)',
      'Instant single-use 48-hour invite link so unpaid friends cannot steal access',
      'Automated Telegram DM renewal reminders 3 days & 24 hours before expiry',
      'Clean automatic removal if a member does not renew — and they can rejoin anytime',
    ],
  },
  {
    img: '/images/ai-orb-3d.jpg',
    eyebrow: '24/7 AI Concierge & Business DMs',
    title: 'Close Leads Automatically While You Focus on Creating',
    summary:
      'Stop answering the same "price kya hai?" or "how do I join?" DMs all day. Train BotDeck AI on your offers and let it answer in seconds.',
    bullets: [
      'Works inside both your Telegram Bot DMs and your personal Telegram Business account',
      'Shows natural typing indicators and remembers the subscriber conversation',
      'Automatically pauses AI the instant a human teammate steps in or a buyer asks for support',
      'Shared 3-column live Team Inbox with VIP badges, custom tags, and internal team notes',
    ],
  },
  {
    img: '/images/emerald-rupee-3d.jpg',
    eyebrow: '₹0 Broadcasts & Lead Funnels',
    title: 'Capture Every Joiner & Reach 100% of Your Audience Free',
    summary:
      'Every Telegram subscriber you capture becomes an owned audience you can message anytime without paying per-message WhatsApp fees.',
    bullets: [
      'Auto-DM welcome gifts, PDFs, or VIP offers the moment someone taps Request to Join',
      'Track exactly which YouTube video, reel, or ad link brought the most subscribers',
      'Send immediate or scheduled broadcasts to All Subscribers, Specific Tags, or Expired VIPs',
      'Track real delivery, button clicks, and auto-skip blocked accounts automatically',
    ],
  },
  {
    img: '/images/chrome-shield-3d.jpg',
    eyebrow: 'Group Protection & Menus',
    title: 'Keep Your Supergroups Clean & Interactive',
    summary:
      'Build interactive button menus for courses or FAQs while protecting your paid groups from spammers and scammers around the clock.',
    bullets: [
      'Auto-delete unauthorized promotional links while allowing your own trusted websites',
      'One-tap "I am Human" verification button to stop spam bots from flooding your group',
      'No-code interactive button menus that deliver guides, videos, PDFs, and checkout buttons',
      'Live in 2 minutes with zero Meta approval or video recording',
    ],
  },
];

export default function FeaturesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <span className="glass-tile inline-block rounded-full px-4 py-1 text-xs font-bold text-sky-700">
          How BotDeck Grows Your Telegram Business
        </span>
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">
          Built to make you money,{' '}
          <span className="font-serif italic font-normal text-sky-700">not give you homework.</span>
        </h1>
        <p className="mt-4 text-base text-slate-600">
          Everything you need to capture leads, sell paid memberships, reply with AI, and keep your
          community thriving — without touching code.
        </p>
      </div>

      <div className="mt-14 space-y-8">
        {PILLARS.map((p, idx) => (
          <motion.div
            key={p.title}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, delay: idx * 0.05 }}
            className="glass-tile-strong grid items-center gap-8 rounded-[30px] p-7 sm:p-10 lg:grid-cols-12"
          >
            <div className={`flex justify-center lg:col-span-4 ${idx % 2 === 1 ? 'lg:order-2' : ''}`}>
              <img
                src={p.img}
                alt={p.title}
                className="studio-3d-blend animate-gentle-bob h-44 w-44 object-contain sm:h-52 sm:w-52"
              />
            </div>
            <div className={`lg:col-span-8 ${idx % 2 === 1 ? 'lg:order-1' : ''}`}>
              <span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-700">
                {p.eyebrow}
              </span>
              <h2 className="mt-3 text-2xl font-extrabold text-slate-950 sm:text-3xl">{p.title}</h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{p.summary}</p>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2 text-sm text-slate-700">
                {p.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="mt-14 text-center">
        <Link
          href="/register"
          className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-8 py-4 text-sm font-bold text-white shadow-xl shadow-slate-900/15 hover:bg-slate-800"
        >
          Start Your Free Workspace <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
