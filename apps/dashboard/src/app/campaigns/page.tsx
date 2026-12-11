'use client';
import { useEffect, useState } from 'react';
import { Calendar, Send, Trash2, Users, XCircle } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';

interface BotItem { id: string; username: string }
interface CampaignItem {
  id: string;
  name: string;
  messageText: string;
  audienceType: string;
  audienceTags: string[];
  status: string;
  scheduledAt: string | null;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  blockedCount: number;
  clickedCount: number;
  createdAt: string;
  bot: { username: string };
}

export default function CampaignsPage() {
  const [bots, setBots] = useState<BotItem[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    botId: '',
    name: '',
    messageText: '',
    mediaType: 'NONE',
    mediaUrl: '',
    btnText: '',
    btnType: 'URL',
    btnValue: '',
    audienceType: 'ALL',
    tagsCsv: '',
    scheduledAt: '',
  });

  const loadAll = async () => {
    const [b, c] = await Promise.all([
      apiFetch<BotItem[]>('/bots'),
      apiFetch<CampaignItem[]>('/campaigns'),
    ]);
    setBots(b);
    setCampaigns(c);
    if (b.length > 0 && !form.botId) {
      setForm((p) => ({ ...p, botId: b[0].id }));
    }
  };

  useEffect(() => {
    void loadAll().catch(() => {});
  }, []);

  useEffect(() => {
    if (!form.botId) return;
    const qs = new URLSearchParams({
      botId: form.botId,
      audienceType: form.audienceType,
      tags: form.tagsCsv,
    });
    apiFetch<{ count: number }>(`/campaigns/audience-count?${qs.toString()}`)
      .then((res) => setAudienceCount(res.count))
      .catch(() => setAudienceCount(null));
  }, [form.botId, form.audienceType, form.tagsCsv]);

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const buttons =
        form.btnText && form.btnValue
          ? [[{ text: form.btnText, type: form.btnType, value: form.btnValue }]]
          : [];
      await apiFetch('/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          botId: form.botId,
          name: form.name,
          messageText: form.messageText,
          mediaType: form.mediaType,
          mediaUrl: form.mediaUrl || undefined,
          buttons,
          audienceType: form.audienceType,
          audienceTags: form.tagsCsv.split(',').map((s) => s.trim()).filter(Boolean),
          scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : undefined,
        }),
      });
      setForm((p) => ({ ...p, name: '', messageText: '', mediaUrl: '', btnText: '', btnValue: '', scheduledAt: '' }));
      setNotice({ type: 'ok', text: 'Broadcast queued and delivering now!' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Broadcast creation failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Broadcast Campaigns (₹0 Message Fees)</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Send targeted bulk or scheduled updates with smart pacing, automatic retry, and live delivery & button-click tracking. Supports {'{{first_name}}'} personalization.
          </p>
        </div>

        {notice && (
          <div className={`rounded-xl border p-4 text-sm ${notice.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
            {notice.text}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-5">
          <form onSubmit={handleLaunch} className="lg:col-span-2 space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Compose Broadcast</h2>
            <select required value={form.botId} onChange={(e) => setForm({ ...form, botId: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="">Select Bot</option>
              {bots.map((b) => <option key={b.id} value={b.id}>@{b.username}</option>)}
            </select>
            <input required placeholder="Campaign Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            <select value={form.audienceType} onChange={(e) => setForm({ ...form, audienceType: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="ALL">All Unblocked Subscribers</option>
              <option value="TAGS">Specific Tags</option>
              <option value="VIP_ACTIVE">Active VIP Members Only</option>
              <option value="VIP_EXPIRED">Expired VIP Members (Winback)</option>
            </select>
            {form.audienceType === 'TAGS' && (
              <input placeholder="Tags (comma-separated)" value={form.tagsCsv} onChange={(e) => setForm({ ...form, tagsCsv: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            )}
            {audienceCount !== null && (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-cyan-400">
                <Users className="h-3.5 w-3.5" /> Estimated Reach: {audienceCount} active subscribers
              </p>
            )}
            <textarea required rows={4} placeholder="Broadcast message text..." value={form.messageText} onChange={(e) => setForm({ ...form, messageText: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            <div className="grid grid-cols-3 gap-2">
              <select value={form.mediaType} onChange={(e) => setForm({ ...form, mediaType: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                <option value="NONE">Text Only</option>
                <option value="PHOTO">Photo</option>
                <option value="DOCUMENT">Document</option>
              </select>
              <input placeholder="Optional Media URL" value={form.mediaUrl} onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })} className="col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input placeholder="CTA Button Label" value={form.btnText} onChange={(e) => setForm({ ...form, btnText: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
              <select value={form.btnType} onChange={(e) => setForm({ ...form, btnType: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                <option value="URL">URL</option>
                <option value="CALLBACK">Tracked Click</option>
              </select>
              <input placeholder="https://... or key" value={form.btnValue} onChange={(e) => setForm({ ...form, btnValue: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5" /> Schedule For Later (leave blank to send immediately)
              </label>
              <input type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <button type="submit" disabled={submitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60">
              <Send className="h-4 w-4" /> {submitting ? 'Enqueuing...' : form.scheduledAt ? 'Schedule Broadcast' : 'Send Broadcast Now'}
            </button>
          </form>

          <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Broadcast History & Delivery Telemetry</h2>
            {campaigns.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                No broadcasts created yet. Launch an immediate or scheduled campaign on the left.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {campaigns.map((c) => (
                  <div key={c.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm">{c.name}</p>
                        <p className="text-xs text-slate-500">
                          @{c.bot.username} • Audience: {c.audienceType}
                          {c.scheduledAt ? ` • Scheduled: ${new Date(c.scheduledAt).toLocaleString('en-IN')}` : ''}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold dark:bg-slate-800">
                        {c.status}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                      <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-950">
                        <p className="text-[10px] text-slate-500">Total</p>
                        <p className="font-bold">{c.totalRecipients}</p>
                      </div>
                      <div className="rounded-lg bg-emerald-500/10 p-2">
                        <p className="text-[10px] text-emerald-600 dark:text-emerald-400">Sent</p>
                        <p className="font-bold text-emerald-600 dark:text-emerald-400">{c.sentCount}</p>
                      </div>
                      <div className="rounded-lg bg-amber-500/10 p-2">
                        <p className="text-[10px] text-amber-600 dark:text-amber-400">Blocked</p>
                        <p className="font-bold text-amber-600 dark:text-amber-400">{c.blockedCount}</p>
                      </div>
                      <div className="rounded-lg bg-blue-500/10 p-2">
                        <p className="text-[10px] text-blue-600 dark:text-cyan-400">Clicks</p>
                        <p className="font-bold text-blue-600 dark:text-cyan-400">{c.clickedCount}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      {['SCHEDULED', 'QUEUED', 'SENDING'].includes(c.status) && (
                        <button onClick={async () => { await apiFetch(`/campaigns/${c.id}/cancel`, { method: 'POST' }); await loadAll(); }} className="inline-flex items-center gap-1 rounded-lg border border-amber-400 px-2.5 py-1 text-xs text-amber-600">
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </button>
                      )}
                      <button onClick={async () => { await apiFetch(`/campaigns/${c.id}`, { method: 'DELETE' }); await loadAll(); }} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-rose-500">
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
