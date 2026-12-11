'use client';
import { useEffect, useState } from 'react';
import { Check, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';

interface BotItem { id: string; username: string }
interface ChatItem { id: string; botId: string; title: string; type: string }
interface FunnelItem {
  id: string;
  name: string;
  mode: string;
  welcomeMessage: string;
  mediaUrl: string | null;
  approveButtonText: string;
  isActive: boolean;
  totalRequests: number;
  totalApproved: number;
  bot: { username: string };
  chat: { title: string };
}
interface JoinReqItem {
  id: string;
  telegramUserId: string;
  username: string | null;
  firstName: string | null;
  status: string;
  dmDelivered: boolean;
  createdAt: string;
  chat: { title: string };
  bot: { username: string };
}

export default function JoinFunnelsPage() {
  const [bots, setBots] = useState<BotItem[]>([]);
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [funnels, setFunnels] = useState<FunnelItem[]>([]);
  const [requests, setRequests] = useState<JoinReqItem[]>([]);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [form, setForm] = useState({
    botId: '',
    chatId: '',
    name: '',
    mode: 'BUTTON_APPROVE',
    welcomeMessage: 'Hi {{first_name}}! Tap below to verify and join {{channel}}.',
    mediaUrl: '',
    approveButtonText: 'Verify & Join Channel',
    ctaButtonText: '',
    ctaButtonUrl: '',
    tagsCsv: '',
  });

  const loadAll = async () => {
    const [b, c, f, r] = await Promise.all([
      apiFetch<BotItem[]>('/bots'),
      apiFetch<ChatItem[]>('/bots/chats'),
      apiFetch<FunnelItem[]>('/join-funnels'),
      apiFetch<JoinReqItem[]>('/join-funnels/requests'),
    ]);
    setBots(b);
    setChats(c);
    setFunnels(f);
    setRequests(r);
    if (b.length > 0 && !form.botId) {
      const ch = c.find((x) => x.botId === b[0].id);
      setForm((prev) => ({ ...prev, botId: b[0].id, chatId: ch?.id || '' }));
    }
  };

  useEffect(() => {
    void loadAll().catch(() => {});
  }, []);

  const createFunnel = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/join-funnels', {
        method: 'POST',
        body: JSON.stringify({
          botId: form.botId,
          chatId: form.chatId,
          name: form.name,
          mode: form.mode,
          welcomeMessage: form.welcomeMessage,
          mediaUrl: form.mediaUrl || undefined,
          approveButtonText: form.approveButtonText,
          ctaButtonText: form.ctaButtonText || undefined,
          ctaButtonUrl: form.ctaButtonUrl || undefined,
          assignTags: form.tagsCsv.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setForm((p) => ({ ...p, name: '', mediaUrl: '', ctaButtonText: '', ctaButtonUrl: '' }));
      setNotice({ type: 'ok', text: 'Request-to-Join Funnel saved and active.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    }
  };

  const resolveReq = async (id: string, action: 'approve' | 'decline') => {
    try {
      await apiFetch(`/join-funnels/requests/${id}/${action}`, { method: 'POST' });
      setNotice({ type: 'ok', text: `Join request ${action}d.` });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const deleteFunnel = async (id: string) => {
    await apiFetch(`/join-funnels/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Request-to-Join Lead Capture & Auto-DM Funnels</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Automatically greet every person who requests to join your channel or group, deliver your lead magnet via DM, and approve instantly, on button tap, or manually.
          </p>
        </div>

        {notice && (
          <div className={`rounded-xl border p-4 text-sm ${notice.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
            {notice.text}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-5">
          <form onSubmit={createFunnel} className="lg:col-span-2 space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Configure Join Funnel</h2>
            <select
              required
              value={form.botId}
              onChange={(e) => {
                const next = e.target.value;
                const ch = chats.find((x) => x.botId === next);
                setForm({ ...form, botId: next, chatId: ch?.id || '' });
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Select Bot</option>
              {bots.map((b) => <option key={b.id} value={b.id}>@{b.username}</option>)}
            </select>
            <select
              required
              value={form.chatId}
              onChange={(e) => setForm({ ...form, chatId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Select Channel / Group</option>
              {chats.filter((c) => c.botId === form.botId).map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <input
              required
              placeholder="Funnel Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={form.mode}
              onChange={(e) => setForm({ ...form, mode: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="BUTTON_APPROVE">Approve on Inline Button Click</option>
              <option value="AUTO_APPROVE">Instant Auto-Approve + DM</option>
              <option value="MANUAL">Hold for Manual Review + DM</option>
            </select>
            <textarea
              required
              rows={3}
              placeholder="Auto-DM Welcome Text (supports {{first_name}}, {{channel}})"
              value={form.welcomeMessage}
              onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              placeholder="Welcome Image URL (optional)"
              value={form.mediaUrl}
              onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              placeholder="Approve Button Label"
              value={form.approveButtonText}
              onChange={(e) => setForm({ ...form, approveButtonText: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Extra CTA Button Text"
                value={form.ctaButtonText}
                onChange={(e) => setForm({ ...form, ctaButtonText: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                placeholder="CTA URL (https://...)"
                value={form.ctaButtonUrl}
                onChange={(e) => setForm({ ...form, ctaButtonUrl: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <input
              placeholder="Auto-Assign Tags (comma-separated, e.g. join_lead,yt)"
              value={form.tagsCsv}
              onChange={(e) => setForm({ ...form, tagsCsv: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500">
              <Plus className="h-4 w-4" /> Save Funnel
            </button>
          </form>

          <div className="lg:col-span-3 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold">Active Funnels</h2>
              {funnels.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  <UserPlus className="mx-auto mb-2 h-7 w-7 text-slate-400" />
                  No join-request funnels configured yet.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {funnels.map((f) => (
                    <div key={f.id} className="flex items-start justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                      <div>
                        <p className="font-bold text-sm">{f.name}</p>
                        <p className="text-xs text-slate-500">
                          {f.chat.title} • @{f.bot.username} • Mode: <strong>{f.mode}</strong>
                        </p>
                        <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                          {f.totalRequests} requests captured • {f.totalApproved} approved
                        </p>
                      </div>
                      <button onClick={() => deleteFunnel(f.id)} className="text-rose-500 hover:text-rose-400">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold">Join Request Review Queue</h2>
              {requests.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Incoming Telegram join requests will appear here live.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {requests.map((r) => (
                    <div key={r.id} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <p className="font-semibold">
                          {r.firstName || 'Telegram User'}{' '}
                          {r.username ? <span className="text-blue-600 dark:text-cyan-400">@{r.username}</span> : ''}
                        </p>
                        <p className="text-slate-500">
                          {r.chat.title} • DM Sent: {r.dmDelivered ? 'Yes' : 'No'} • {r.status}
                        </p>
                      </div>
                      {r.status === 'PENDING' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => resolveReq(r.id, 'approve')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => resolveReq(r.id, 'decline')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-semibold text-white hover:bg-rose-500"
                          >
                            <X className="h-3.5 w-3.5" /> Decline
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
