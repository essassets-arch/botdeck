'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bot,
  Crown,
  IndianRupee,
  Send,
  Users,
  ArrowRight,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { formatInr } from '@botdeck/validation';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';

interface OverviewData {
  kpis: {
    activeBots: number;
    connectedChats: number;
    totalSubscribers: number;
    activeVipMembers: number;
    totalVipGrossInr: number;
    totalCreatorNetInr: number;
    broadcastMessagesSent: number;
    broadcastClicks: number;
    pendingJoinRequests: number;
    unreadConversations: number;
  };
  timeSeries: Array<{ date: string; subscribers: number; vipRevenueInr: number }>;
  recentVipSales: Array<{
    id: string;
    buyerName: string;
    grossAmountInr: number;
    status: string;
    createdAt: string;
    vipPlan: { name: string };
  }>;
  recentCampaigns: Array<{
    id: string;
    name: string;
    status: string;
    totalRecipients: number;
    sentCount: number;
    blockedCount: number;
    createdAt: string;
  }>;
}

export default function DashboardOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<OverviewData>('/settings/dashboard-overview')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load overview'))
      .finally(() => setLoading(false));
  }, []);

  const maxSubs = Math.max(1, ...(data?.timeSeries.map((d) => d.subscribers) ?? [1]));
  const maxRev = Math.max(1, ...(data?.timeSeries.map((d) => d.vipRevenueInr) ?? [1]));

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
              Workspace Home
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Live revenue, paying VIP members, and Telegram community growth.
            </p>
          </div>
          <Link
            href="/bots"
            className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-slate-800 dark:bg-gradient-to-r dark:from-sky-500 dark:to-indigo-500"
          >
            <Bot className="h-4 w-4" /> Connect Telegram Bot
          </Link>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-3xl border border-white/80 bg-white/70 dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : (
          <>
            {/* Friendly 3-Step Launch Checklist when workspace has 0 bots */}
            {data.kpis.activeBots === 0 && (
              <div className="rounded-[28px] border border-white/90 bg-white/85 p-6 shadow-[0_12px_36px_rgba(15,23,42,0.06)] backdrop-blur-2xl dark:border-slate-800 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Sparkles className="h-3 w-3" /> 2-Minute Launch Guide • Zero Approval Wait
                    </span>
                    <h2 className="mt-2 text-lg font-extrabold text-slate-950 dark:text-white">
                      Get your first Paid Telegram Channel live in 3 clicks
                    </h2>
                  </div>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-3">
                  <Link
                    href="/bots"
                    className="group rounded-2xl border border-sky-200/80 bg-sky-50/60 p-4 transition hover:-translate-y-0.5 dark:border-sky-500/30 dark:bg-sky-500/10"
                  >
                    <p className="text-[11px] font-extrabold text-sky-700 dark:text-cyan-400">STEP 1 • 60 SEC</p>
                    <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">Connect Your Telegram Bot</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Create a bot via @BotFather, paste the token, and add it as Admin in your channel.
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-sky-700 dark:text-cyan-400">
                      Connect now <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>

                  <Link
                    href="/vip"
                    className="group rounded-2xl border border-slate-200/80 bg-white/80 p-4 transition hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <p className="text-[11px] font-extrabold text-slate-500">STEP 2 • 60 SEC</p>
                    <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">Publish a Paid VIP Pass</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      Set your monthly INR price and get a hosted UPI & Card checkout page immediately.
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                      Create VIP plan <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>

                  <Link
                    href="/ai-agent"
                    className="group rounded-2xl border border-slate-200/80 bg-white/80 p-4 transition hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <p className="text-[11px] font-extrabold text-slate-500">STEP 3 • OPTIONAL</p>
                    <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">Turn On 24/7 AI Replies</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      Add your FAQs so AI answers buyer questions in Bot & Telegram Business DMs automatically.
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                      Configure AI <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </div>
              </div>
            )}

            {/* Spatial Glass Bento KPI Cards (Clickable Command Center) */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {[
                { label: 'Active Bots', href: '/bots', value: String(data.kpis.activeBots), sub: `${data.kpis.connectedChats} ${data.kpis.connectedChats === 1 ? 'channel' : 'channels'}`, icon: Bot, color: 'text-sky-600 dark:text-cyan-400' },
                { label: 'Subscribers', href: '/inbox', value: data.kpis.totalSubscribers.toLocaleString('en-IN'), sub: 'Owned audience', icon: Users, color: 'text-indigo-600 dark:text-indigo-400' },
                { label: 'Paying VIPs', href: '/vip', value: String(data.kpis.activeVipMembers), sub: 'Active passes', icon: Crown, color: 'text-amber-500' },
                { label: 'VIP Revenue', href: '/vip', value: formatInr(data.kpis.totalVipGrossInr), sub: `Net ${formatInr(data.kpis.totalCreatorNetInr)}`, icon: IndianRupee, color: 'text-emerald-600 dark:text-emerald-400' },
                { label: 'Broadcasts', href: '/campaigns', value: data.kpis.broadcastMessagesSent.toLocaleString('en-IN'), sub: `${data.kpis.broadcastClicks} clicks • ₹0 fee`, icon: Send, color: 'text-sky-600 dark:text-sky-400' },
                { label: 'Needs Attention', href: data.kpis.pendingJoinRequests > 0 ? '/join-funnels' : '/inbox', value: String(data.kpis.pendingJoinRequests + data.kpis.unreadConversations), sub: `${data.kpis.pendingJoinRequests} joins • ${data.kpis.unreadConversations} DMs`, icon: MessageSquare, color: 'text-rose-500' },
              ].map((card) => (
                <Link
                  key={card.label}
                  href={card.href}
                  className="group rounded-3xl border border-white/90 bg-white/80 p-4 shadow-[0_8px_28px_rgba(15,23,42,0.05)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-sky-300/80 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-cyan-500/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200">
                      {card.label}
                    </span>
                    <card.icon className={`h-4 w-4 ${card.color}`} />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">
                    {card.value}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{card.sub}</p>
                </Link>
              ))}
            </div>

            {/* 14-Day Real DB Charts */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-[28px] border border-white/90 bg-white/80 p-6 shadow-[0_8px_28px_rgba(15,23,42,0.05)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  14-Day New Telegram Subscribers
                </h2>
                <div className="mt-4 flex h-44 items-end gap-1.5">
                  {data.timeSeries.map((pt) => {
                    const pct = Math.max(4, Math.round((pt.subscribers / maxSubs) * 100));
                    return (
                      <div key={pt.date} className="group flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] font-semibold text-slate-500 opacity-0 group-hover:opacity-100">
                          {pt.subscribers}
                        </span>
                        <div
                          className="w-full rounded-t-lg bg-gradient-to-t from-sky-600 to-indigo-500 transition-all"
                          style={{ height: `${pt.subscribers === 0 ? 4 : pct}%` }}
                          title={`${pt.date}: ${pt.subscribers} subscribers`}
                        />
                        <span className="text-[9px] text-slate-400">{pt.date.slice(8)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[28px] border border-white/90 bg-white/80 p-6 shadow-[0_8px_28px_rgba(15,23,42,0.05)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  14-Day Paid VIP Revenue (INR)
                </h2>
                <div className="mt-4 flex h-44 items-end gap-1.5">
                  {data.timeSeries.map((pt) => {
                    const pct = Math.max(4, Math.round((pt.vipRevenueInr / maxRev) * 100));
                    return (
                      <div key={pt.date} className="group flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] font-semibold text-slate-500 opacity-0 group-hover:opacity-100">
                          {pt.vipRevenueInr > 0 ? `₹${pt.vipRevenueInr}` : '0'}
                        </span>
                        <div
                          className="w-full rounded-t-lg bg-gradient-to-t from-emerald-600 to-teal-400 transition-all"
                          style={{ height: `${pt.vipRevenueInr === 0 ? 4 : pct}%` }}
                          title={`${pt.date}: ₹${pt.vipRevenueInr}`}
                        />
                        <span className="text-[9px] text-slate-400">{pt.date.slice(8)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Recent Activity */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-[28px] border border-white/90 bg-white/80 p-6 shadow-[0_8px_28px_rgba(15,23,42,0.05)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Recent VIP Sales</h2>
                  <Link href="/vip" className="text-xs font-bold text-sky-700 dark:text-cyan-400 hover:underline">
                    Manage VIPs
                  </Link>
                </div>
                {data.recentVipSales.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    No VIP sales yet. Publish your first Paid VIP Pass to get a shareable UPI checkout link.
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {data.recentVipSales.map((s) => (
                      <div key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{s.buyerName}</p>
                          <p className="text-slate-500 dark:text-slate-400">{s.vipPlan.name}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-extrabold text-emerald-600 dark:text-emerald-400">
                            {formatInr(s.grossAmountInr)}
                          </p>
                          <p className="text-[10px] text-slate-400">{s.status}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-[28px] border border-white/90 bg-white/80 p-6 shadow-[0_8px_28px_rgba(15,23,42,0.05)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Recent Broadcasts
                  </h2>
                  <Link href="/campaigns" className="text-xs font-bold text-sky-700 dark:text-cyan-400 hover:underline">
                    Send Broadcast
                  </Link>
                </div>
                {data.recentCampaigns.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    No broadcasts sent yet. Reach all your subscribers anytime for ₹0 message fees.
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {data.recentCampaigns.map((c) => (
                      <div key={c.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{c.name}</p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {c.sentCount}/{c.totalRecipients} sent • {c.blockedCount} blocked
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {c.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
