'use client';
import { useEffect, useState } from 'react';
import { Copy, Crown, ExternalLink, IndianRupee, RefreshCw, Ban, Plus, Trash2 } from 'lucide-react';
import { formatInr } from '@botdeck/validation';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';

interface BotItem { id: string; username: string }
interface ChatItem { id: string; botId: string; title: string; type: string }
interface VipPlanItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  billingCycle: string;
  priceInr: number;
  isActive: boolean;
  bot: { username: string };
  chat: { title: string; type: string };
  _count: { subscriptions: number };
}
interface VipSubItem {
  id: string;
  buyerName: string;
  buyerEmail: string;
  telegramUserId: string | null;
  telegramUsername: string | null;
  status: string;
  paymentMode: string;
  grossAmountInr: number;
  platformFeeInr: number;
  creatorNetInr: number;
  inviteLink: string | null;
  expiresAt: string | null;
  createdAt: string;
  vipPlan: { name: string; chat: { title: string } };
}
interface PayoutLedger {
  totalGrossInr: number;
  totalPlatformFeeInr: number;
  totalEarnedNetInr: number;
  paidTotalInr: number;
  availableBalanceInr: number;
  salesCount: number;
  payouts: Array<{
    id: string;
    amountInr: number;
    status: string;
    payoutReference: string | null;
    adminNotes: string | null;
    createdAt: string;
  }>;
}

export default function VipMonetizationPage() {
  const [tab, setTab] = useState<'plans' | 'members' | 'payouts'>('plans');
  const [bots, setBots] = useState<BotItem[]>([]);
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [plans, setPlans] = useState<VipPlanItem[]>([]);
  const [subs, setSubs] = useState<VipSubItem[]>([]);
  const [ledger, setLedger] = useState<PayoutLedger | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [form, setForm] = useState({
    botId: '',
    chatId: '',
    name: '',
    slug: '',
    description: '',
    benefitsText: '',
    billingCycle: 'MONTHLY',
    priceInr: 999,
  });

  const [payoutForm, setPayoutForm] = useState({
    amountInr: 500,
    accountHolder: '',
    upiId: '',
    accountNumber: '',
    ifsc: '',
  });

  const [manualForm, setManualForm] = useState({
    vipPlanId: '',
    buyerName: '',
    buyerEmail: '',
    buyerPhone: '',
    telegramUserId: '',
    telegramUsername: '',
    paymentReference: '',
  });
  const [grantingManual, setGrantingManual] = useState(false);
  const [lastManualInvite, setLastManualInvite] = useState<{
    buyerName: string;
    inviteLink: string;
    planName: string;
  } | null>(null);

  const loadAll = async () => {
    try {
      const [b, c, p, s, l] = await Promise.all([
        apiFetch<BotItem[]>('/bots'),
        apiFetch<ChatItem[]>('/bots/chats'),
        apiFetch<VipPlanItem[]>('/vip/plans'),
        apiFetch<VipSubItem[]>('/vip/subscriptions'),
        apiFetch<PayoutLedger>('/vip/payouts'),
      ]);
      setBots(b);
      setChats(c);
      setPlans(p);
      setSubs(s);
      setLedger(l);
      if (b.length > 0 && !form.botId) {
        const firstChat = c.find((ch) => ch.botId === b[0].id);
        setForm((prev) => ({ ...prev, botId: b[0].id, chatId: firstChat?.id || '' }));
      }
      if (p.length > 0 && !manualForm.vipPlanId) {
        setManualForm((prev) => ({ ...prev, vipPlanId: p[0].id }));
      }
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load VIP data.' });
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const filteredChats = chats.filter((c) => c.botId === form.botId);

  const createPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch('/vip/plans', {
        method: 'POST',
        body: JSON.stringify({
          botId: form.botId,
          chatId: form.chatId,
          name: form.name,
          slug: form.slug || undefined,
          description: form.description,
          benefits: form.benefitsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          billingCycle: form.billingCycle,
          priceInr: Number(form.priceInr),
        }),
      });
      setForm((prev) => ({ ...prev, name: '', slug: '', description: '', benefitsText: '' }));
      setMsg({ type: 'ok', text: 'VIP Plan created! Hosted checkout link is live.' });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Could not create plan.' });
    }
  };

  const deletePlan = async (id: string) => {
    if (!confirm('Delete this VIP plan?')) return;
    await apiFetch(`/vip/plans/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const resendInvite = async (id: string) => {
    try {
      const updated = await apiFetch<{ inviteLink: string }>(`/vip/subscriptions/${id}/resend-invite`, {
        method: 'POST',
      });
      setMsg({ type: 'ok', text: `New 1-person invite link minted: ${updated.inviteLink}` });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Invite generation failed.' });
    }
  };

  const revokeSub = async (id: string) => {
    if (!confirm('Revoke VIP membership and kick member cleanly from Telegram?')) return;
    await apiFetch(`/vip/subscriptions/${id}/revoke`, { method: 'POST' });
    setMsg({ type: 'ok', text: 'Membership revoked and member removed.' });
    await loadAll();
  };

  const grantManualPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.vipPlanId) return;
    setGrantingManual(true);
    setMsg(null);
    setLastManualInvite(null);
    try {
      const created = await apiFetch<{
        buyerName: string;
        inviteLink: string;
        vipPlan: { name: string };
      }>('/vip/subscriptions/manual', {
        method: 'POST',
        body: JSON.stringify({
          vipPlanId: manualForm.vipPlanId,
          buyerName: manualForm.buyerName,
          buyerEmail: manualForm.buyerEmail,
          buyerPhone: manualForm.buyerPhone || undefined,
          telegramUserId: manualForm.telegramUserId || undefined,
          telegramUsername: manualForm.telegramUsername || undefined,
          paymentReference: manualForm.paymentReference || undefined,
        }),
      });
      setLastManualInvite({
        buyerName: created.buyerName,
        inviteLink: created.inviteLink,
        planName: created.vipPlan.name,
      });
      setManualForm((prev) => ({
        ...prev,
        buyerName: '',
        buyerEmail: '',
        buyerPhone: '',
        telegramUserId: '',
        telegramUsername: '',
        paymentReference: '',
      }));
      setMsg({
        type: 'ok',
        text: `1-person VIP invite created for ${created.buyerName} with automatic renewal reminders & expiry removal!`,
      });
      await loadAll();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not grant manual VIP pass.',
      });
    } finally {
      setGrantingManual(false);
    }
  };

  const requestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch('/vip/payouts', {
        method: 'POST',
        body: JSON.stringify({ ...payoutForm, amountInr: Number(payoutForm.amountInr) }),
      });
      setMsg({ type: 'ok', text: 'Creator payout request submitted for settlement.' });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Payout request failed.' });
    }
  };

  const copyCheckoutUrl = (slug: string) => {
    const url = `${window.location.origin}/vip/${slug}`;
    void navigator.clipboard.writeText(url);
    setMsg({ type: 'ok', text: `Copied checkout link: ${url}` });
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Paid VIP Channels & Subscriptions
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Razorpay hosted checkout (/vip/[slug]), Telegram /subscribe menu, single-use invites & automated expiry removal.
            </p>
          </div>
          <div className="flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {(['plans', 'members', 'payouts'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold capitalize ${
                  tab === t
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {t === 'plans' ? 'VIP Plans' : t === 'members' ? 'Subscribers' : 'Creator Payouts'}
              </button>
            ))}
          </div>
        </div>

        {msg && (
          <div
            className={`rounded-xl border p-4 text-sm ${
              msg.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            {msg.text}
          </div>
        )}

        {tab === 'plans' && (
          <div className="grid gap-6 lg:grid-cols-5">
            <form
              onSubmit={createPlan}
              className="lg:col-span-2 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Create VIP Plan</h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Bot</label>
                <select
                  required
                  value={form.botId}
                  onChange={(e) => {
                    const nextBot = e.target.value;
                    const first = chats.find((c) => c.botId === nextBot);
                    setForm({ ...form, botId: nextBot, chatId: first?.id || '' });
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">Select bot</option>
                  {bots.map((b) => (
                    <option key={b.id} value={b.id}>@{b.username}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Target Channel / Supergroup
                </label>
                <select
                  required
                  value={form.chatId}
                  onChange={(e) => setForm({ ...form, chatId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">Select admin channel/group</option>
                  {filteredChats.map((c) => (
                    <option key={c.id} value={c.id}>{c.title} ({c.type})</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Plan Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">URL Slug (optional)</label>
                  <input
                    placeholder="gold-signals"
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Billing Cycle</label>
                  <select
                    value={form.billingCycle}
                    onChange={(e) => setForm({ ...form, billingCycle: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="MONTHLY">Monthly (30 days)</option>
                    <option value="QUARTERLY">Quarterly (90 days)</option>
                    <option value="YEARLY">Yearly (365 days)</option>
                    <option value="ONE_TIME">One-Time Lifetime</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Price (INR ₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.priceInr}
                    onChange={(e) => setForm({ ...form, priceInr: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Description</label>
                <textarea
                  required
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Member Benefits (one per line)
                </label>
                <textarea
                  rows={3}
                  value={form.benefitsText}
                  onChange={(e) => setForm({ ...form, benefitsText: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" /> Publish VIP Plan
              </button>
            </form>

            <div className="lg:col-span-3 space-y-4">
              {plans.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
                  <Crown className="mx-auto h-9 w-9 text-amber-500" />
                  <p className="mt-3 text-sm font-semibold">No VIP Membership Plans yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Connect a bot & admin channel first, then publish your first paid VIP tier here.
                  </p>
                </div>
              ) : (
                plans.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{p.name}</h3>
                        <p className="text-xs text-slate-500">
                          {p.chat.title} ({p.chat.type}) • @{p.bot.username} • {p._count.subscriptions} orders
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatInr(p.priceInr)}
                        </p>
                        <p className="text-[11px] uppercase text-slate-500">{p.billingCycle}</p>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{p.description}</p>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyCheckoutUrl(p.slug)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy /vip/{p.slug}
                      </button>
                      <a
                        href={`/vip/${p.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-500/15 dark:text-cyan-300"
                      >
                        Preview Checkout <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => deletePlan(p.id)}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'members' && (
          <div className="space-y-6">
            {/* 1-Click Manual QR / Personal UPI Grant VIP Pass */}
            <form
              onSubmit={grantManualPass}
              className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Grant VIP Pass (Personal UPI / QR Payment)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Collected payment on your own GPay/PhonePe QR? Grant access in 1 click to mint a private 1-person invite link with automatic 3-day &amp; 24-hour renewal reminders and Day-30 auto-removal.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  required
                  value={manualForm.vipPlanId}
                  onChange={(e) => setManualForm({ ...manualForm, vipPlanId: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">Select VIP Plan *</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatInr(p.priceInr)})
                    </option>
                  ))}
                </select>
                <input
                  required
                  minLength={2}
                  placeholder="Buyer Full Name *"
                  value={manualForm.buyerName}
                  onChange={(e) => setManualForm({ ...manualForm, buyerName: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="email"
                  required
                  placeholder="Buyer Email *"
                  value={manualForm.buyerEmail}
                  onChange={(e) => setManualForm({ ...manualForm, buyerEmail: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  placeholder="UPI UTR / Ref (optional)"
                  value={manualForm.paymentReference}
                  onChange={(e) => setManualForm({ ...manualForm, paymentReference: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  placeholder="Telegram Username (@handle)"
                  value={manualForm.telegramUsername}
                  onChange={(e) => setManualForm({ ...manualForm, telegramUsername: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  placeholder="Telegram User ID (optional for auto-DM)"
                  value={manualForm.telegramUserId}
                  onChange={(e) => setManualForm({ ...manualForm, telegramUserId: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  placeholder="Phone (optional)"
                  value={manualForm.buyerPhone}
                  onChange={(e) => setManualForm({ ...manualForm, buyerPhone: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="submit"
                  disabled={grantingManual || plans.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {grantingManual ? 'Minting Invite...' : 'Mint 1-Person VIP Link'}
                </button>
              </div>

              {lastManualInvite && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs">
                  <div>
                    <p className="font-bold text-emerald-700 dark:text-emerald-300">
                      Private 1-Person Invite Ready for {lastManualInvite.buyerName} ({lastManualInvite.planName})
                    </p>
                    <p className="mt-0.5 break-all font-mono text-[11px] text-slate-700 dark:text-slate-200">
                      {lastManualInvite.inviteLink}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(lastManualInvite.inviteLink);
                      setMsg({ type: 'ok', text: 'Copied private 1-person invite link!' });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Invite Link
                  </button>
                </div>
              )}
            </form>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">VIP Subscriptions</h2>
            {subs.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No VIP subscriptions yet. Verified Razorpay orders and Manual QR passes appear here automatically.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-4">Subscriber</th>
                      <th className="py-2 pr-4">VIP Plan</th>
                      <th className="py-2 pr-4">Amount / Net</th>
                      <th className="py-2 pr-4">Status / Expiry</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {subs.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold">{s.buyerName}</p>
                          <p className="text-[11px] text-slate-500">
                            {s.buyerEmail} {s.telegramUsername ? `• @${s.telegramUsername}` : ''}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-medium">{s.vipPlan.name}</p>
                          <p className="text-[11px] text-slate-500">{s.vipPlan.chat.title}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-semibold">{formatInr(s.grossAmountInr)}</p>
                          <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                            Net {formatInr(s.creatorNetInr)} ({s.paymentMode})
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold dark:bg-slate-800">
                            {s.status}
                          </span>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {s.expiresAt ? new Date(s.expiresAt).toLocaleDateString('en-IN') : 'Lifetime'}
                          </p>
                        </td>
                        <td className="py-3 flex gap-2">
                          {s.status === 'ACTIVE' && (
                            <>
                              <button
                                type="button"
                                onClick={() => resendInvite(s.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                              >
                                <RefreshCw className="h-3 w-3" /> Invite
                              </button>
                              <button
                                type="button"
                                onClick={() => revokeSub(s.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-500/10"
                              >
                                <Ban className="h-3 w-3" /> Kick
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          </div>
        )}

        {tab === 'payouts' && ledger && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Platform Gross Sales', formatInr(ledger.totalGrossInr)],
                ['Platform Commission', formatInr(ledger.totalPlatformFeeInr)],
                ['Total Paid Out', formatInr(ledger.paidTotalInr)],
                ['Available to Withdraw', formatInr(ledger.availableBalanceInr)],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{val}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-5">
              <form
                onSubmit={requestPayout}
                className="lg:col-span-2 space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <IndianRupee className="h-4 w-4 text-emerald-500" /> Request Creator Payout
                </h3>
                <input
                  type="number"
                  min={500}
                  required
                  placeholder="Amount (INR, min ₹500)"
                  value={payoutForm.amountInr}
                  onChange={(e) => setPayoutForm({ ...payoutForm, amountInr: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  required
                  placeholder="Account Holder Legal Name"
                  value={payoutForm.accountHolder}
                  onChange={(e) => setPayoutForm({ ...payoutForm, accountHolder: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  placeholder="UPI ID (optional)"
                  value={payoutForm.upiId}
                  onChange={(e) => setPayoutForm({ ...payoutForm, upiId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Bank A/C Number"
                    value={payoutForm.accountNumber}
                    onChange={(e) => setPayoutForm({ ...payoutForm, accountNumber: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    placeholder="IFSC Code"
                    value={payoutForm.ifsc}
                    onChange={(e) => setPayoutForm({ ...payoutForm, ifsc: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  Submit Withdrawal Request
                </button>
              </form>

              <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-bold">Payout Settlement History</h3>
                {ledger.payouts.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    No payout requests submitted yet.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {ledger.payouts.map((p) => (
                      <div key={p.id} className="flex items-center justify-between py-3 text-xs">
                        <div>
                          <p className="font-bold">{formatInr(p.amountInr)}</p>
                          <p className="text-slate-500">
                            {new Date(p.createdAt).toLocaleDateString('en-IN')}
                            {p.payoutReference ? ` • UTR: ${p.payoutReference}` : ''}
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold dark:bg-slate-800">
                          {p.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
