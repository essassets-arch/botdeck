'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Play, Sparkles, Video } from 'lucide-react';

interface ChapterItem {
  id: string;
  timeLabel: string;
  title: string;
  subtitle: string;
  startSec: number;
}

const CHAPTERS: ChapterItem[] = [
  {
    id: 'intro',
    timeLabel: '0:00',
    title: 'Welcome Intro',
    subtitle: '2-minute overview with Rhea',
    startSec: 0,
  },
  {
    id: 'problems',
    timeLabel: '0:07',
    title: 'All 6 Problems Solved',
    subtitle: 'UPI checks, link leaks, freeloaders & ₹8,800 WhatsApp fees',
    startSec: 7.25,
  },
  {
    id: 'signup',
    timeLabel: '0:48',
    title: 'Step 1: ₹99 Trial',
    subtitle: '30-sec signup & 7-day full Growth access',
    startSec: 47.96,
  },
  {
    id: 'botfather',
    timeLabel: '1:06',
    title: 'Step 2: @BotFather',
    subtitle: 'Create bot, copy token & connect in 1 click',
    startSec: 66.1,
  },
  {
    id: 'admin',
    timeLabel: '1:38',
    title: 'Step 3: Channel Admin',
    subtitle: 'Exact 2 permissions: Invite + Ban Users',
    startSec: 97.85,
  },
  {
    id: 'vip',
    timeLabel: '1:59',
    title: 'Step 4: Paid VIP & QR',
    subtitle: '0% Own Razorpay, 1-Click Manual QR & auto-kick',
    startSec: 118.58,
  },
  {
    id: 'ai',
    timeLabel: '2:48',
    title: 'Step 5: AI & Funnels',
    subtitle: 'Join funnels, group shield, 24/7 AI closer & Inbox',
    startSec: 167.68,
  },
  {
    id: 'broadcasts',
    timeLabel: '3:24',
    title: 'Step 6: ₹0 Broadcasts',
    subtitle: 'Reach 10,000+ subscribers with ₹0 message fees',
    startSec: 204.4,
  },
];

const PROBLEMS_SOLVED = [
  'Zero manual UPI screenshot checking',
  '1-person private invite links — zero forwarding',
  'Expired VIP members auto-removed cleanly',
  '24/7 AI replies to late-night leads + human handoff',
  '₹0 Telegram broadcasts vs ₹8,800 WhatsApp fees',
  'Spam links blocked & join requests auto-greeted',
];

export function MasterWalkthroughTheater() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [activeId, setActiveId] = useState<string>('intro');

  const jumpToChapter = (chapter: ChapterItem) => {
    setActiveId(chapter.id);
    setHasStarted(true);
    const v = videoRef.current;
    if (!v) return;
    if (v.readyState >= 1) {
      v.currentTime = chapter.startSec;
      v.play().catch(() => {});
    } else {
      pendingSeekRef.current = chapter.startSec;
      v.load();
      v.play().catch(() => {});
    }
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (v && pendingSeekRef.current !== null) {
      v.currentTime = pendingSeekRef.current;
      pendingSeekRef.current = null;
      v.play().catch(() => {});
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    let current = CHAPTERS[0].id;
    for (const ch of CHAPTERS) {
      if (t >= ch.startSec - 0.15) current = ch.id;
    }
    if (current !== activeId) setActiveId(current);
  };

  const handlePlayClick = () => {
    setHasStarted(true);
    videoRef.current?.play().catch(() => {});
  };

  return (
    <section id="how-it-works-video" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.55 }}
        className="glass-tile-strong overflow-hidden rounded-[32px] p-5 sm:p-8 lg:p-10"
      >
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3.5 py-1 text-xs font-bold text-sky-700">
              <Video className="h-3.5 w-3.5" /> Complete Hinglish Walkthrough • 3 Min 56 Sec
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
              Watch how to go live{' '}
              <span className="font-serif italic font-normal text-sky-700">step-by-step</span>
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
              See every problem BotDeck solves and watch the complete screen-by-screen setup from{' '}
              <strong className="text-slate-900">@BotFather</strong> to automated paid VIP access,
              24/7 AI replies, and ₹0 broadcasts — jump straight to any chapter below.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800"
          >
            Start 7-Day Trial — ₹99 <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Widescreen 16:9 Theater Player */}
        <div className="relative mt-7 overflow-hidden rounded-[24px] border border-slate-900/15 bg-slate-950 shadow-2xl aspect-video">
          <video
            ref={videoRef}
            src="/videos/botdeck-master-walkthrough-hi.mp4"
            poster="/videos/botdeck-walkthrough-poster.jpg"
            controls={hasStarted}
            playsInline
            preload="metadata"
            onPlay={() => setHasStarted(true)}
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            className="h-full w-full object-cover"
          />

          {!hasStarted && (
            <button
              type="button"
              onClick={handlePlayClick}
              aria-label="Play complete BotDeck Hinglish walkthrough video"
              className="group absolute inset-0 flex flex-col items-center justify-center bg-slate-950/35 transition hover:bg-slate-950/25"
            >
              <span className="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 via-indigo-500 to-emerald-400 text-slate-950 shadow-[0_0_50px_rgba(56,189,248,0.65)] transition duration-200 group-hover:scale-110">
                <Play className="ml-1 h-9 w-9 sm:h-10 sm:w-10 fill-slate-950 text-slate-950" />
              </span>
              <span className="mt-4 rounded-full border border-white/25 bg-slate-950/80 px-5 py-2 text-xs sm:text-sm font-bold text-white backdrop-blur-md">
                Watch Full End-to-End Walkthrough (Hinglish • 3:56)
              </span>
            </button>
          )}
        </div>

        {/* Interactive Chapter Jump Grid */}
        <div className="mt-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-sky-600" /> Click any chapter to jump straight to that step
          </div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {CHAPTERS.map((ch) => {
              const isActive = activeId === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => jumpToChapter(ch)}
                  className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                    isActive
                      ? 'border-sky-500 bg-slate-950 text-white shadow-lg shadow-sky-950/15'
                      : 'border-slate-200/90 bg-white/80 text-slate-900 hover:border-sky-300 hover:bg-white'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                        isActive
                          ? 'bg-emerald-400/20 text-emerald-300'
                          : 'bg-sky-500/10 text-sky-700'
                      }`}
                    >
                      {ch.timeLabel}
                    </span>
                    <Play
                      className={`h-3.5 w-3.5 ${
                        isActive ? 'fill-emerald-400 text-emerald-400' : 'text-slate-400'
                      }`}
                    />
                  </div>
                  <div className="mt-2 text-sm font-extrabold leading-tight">{ch.title}</div>
                  <div
                    className={`mt-1 text-xs leading-snug ${
                      isActive ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {ch.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick 6-Problem Relief Strip */}
        <div className="mt-6 grid gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {PROBLEMS_SOLVED.map((item) => (
            <div key={item} className="flex items-start gap-2 text-xs font-semibold text-slate-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </motion.div>
    </section>
  );
}
