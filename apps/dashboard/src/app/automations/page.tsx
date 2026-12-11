'use client';
import { useEffect, useState } from 'react';
import { Copy, Link2, Plus, Shield, Sparkles, Trash2, Workflow, X } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';

interface BotItem { id: string; username: string }
interface ChatItem { id: string; botId: string; title: string; type: string }
interface FlowItem {
  id: string;
  name: string;
  triggerType: string;
  triggerValue: string;
  responseText: string;
  triggerCount: number;
  isActive: boolean;
  bot: { username: string };
}
interface DeepLinkItem {
  id: string;
  name: string;
  payload: string;
  clicks: number;
  conversions: number;
  bot: { username: string };
}
interface ShieldRuleItem {
  id: string;
  isEnabled: boolean;
  blockLinks: boolean;
  allowedDomains: string[];
  requireHumanVerify: boolean;
  blockedCount: number;
  verifiedCount: number;
  bot: { username: string };
  chat: { id: string; title: string };
}

export default function AutomationsPage() {
  const [tab, setTab] = useState<'flows' | 'deeplinks' | 'shield'>('flows');
  const [bots, setBots] = useState<BotItem[]>([]);
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [flows, setFlows] = useState<FlowItem[]>([]);
  const [deepLinks, setDeepLinks] = useState<DeepLinkItem[]>([]);
  const [shields, setShields] = useState<ShieldRuleItem[]>([]);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [flowForm, setFlowForm] = useState({
    botId: '',
    name: '',
    triggerType: 'KEYWORD_CONTAINS',
    triggerValue: '',
    responseText: '',
    mediaUrl: '',
    mediaType: 'NONE',
    buttons: [{ text: '', type: 'URL', value: '' }] as Array<{ text: string; type: string; value: string }>,
    tagsCsv: '',
  });

  const [linkForm, setLinkForm] = useState({
    botId: '',
    name: '',
    payload: '',
    welcomeText: '',
    tagsCsv: '',
  });

  const [shieldForm, setShieldForm] = useState({
    botId: '',
    chatId: '',
    isEnabled: true,
    blockLinks: true,
    allowedDomainsCsv: '',
    requireHumanVerify: true,
    verifyPromptText: 'Welcome! Tap the button below to verify you are human.',
    deleteServiceMessages: false,
  });

  const loadAll = async () => {
    const [b, c, f, dl, sh] = await Promise.all([
      apiFetch<BotItem[]>('/bots'),
      apiFetch<ChatItem[]>('/bots/chats'),
      apiFetch<FlowItem[]>('/automations/flows'),
      apiFetch<DeepLinkItem[]>('/automations/deep-links'),
      apiFetch<ShieldRuleItem[]>('/automations/shield'),
    ]);
    setBots(b);
    setChats(c);
    setFlows(f);
    setDeepLinks(dl);
    setShields(sh);
    if (b.length > 0 && !flowForm.botId) {
      const firstChat = c.find((x) => x.botId === b[0].id);
      setFlowForm((p) => ({ ...p, botId: b[0].id }));
      setLinkForm((p) => ({ ...p, botId: b[0].id }));
      setShieldForm((p) => ({ ...p, botId: b[0].id, chatId: firstChat?.id || '' }));
    }
  };

  useEffect(() => {
    void loadAll().catch(() => {});
  }, []);

  const applyCoachPreset = (preset: 'menu' | 'syllabus' | 'fees') => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://botdeck.emperorsmartsolutions.com';
    if (preset === 'menu') {
      setFlowForm((p) => ({
        ...p,
        name: 'Coach Welcome Menu',
        triggerType: 'COMMAND',
        triggerValue: '/menu',
        responseText:
          'Hey {{first_name}}! Welcome to our Coaching & VIP Community.\n\nChoose what you would like to explore below:',
        mediaType: 'NONE',
        mediaUrl: '',
        tagsCsv: 'coach_prospect',
        buttons: [
          { text: '📚 View 6-Week Syllabus', type: 'CALLBACK', value: 'coach_syllabus' },
          { text: '💰 Batch Dates & Fees', type: 'CALLBACK', value: 'coach_fees' },
          { text: '👑 Join VIP Pass Now', type: 'URL', value: `${origin}/vip/vip-inner-circle` },
        ],
      }));
    } else if (preset === 'syllabus') {
      setFlowForm((p) => ({
        ...p,
        name: 'Cohort Syllabus Breakdown',
        triggerType: 'CALLBACK',
        triggerValue: 'coach_syllabus',
        responseText:
          '📚 6-Week Cohort Curriculum for {{first_name}}:\n\n• Week 1–2: Core Foundations & Offer Positioning\n• Week 3–4: Paid Community Funnel & Automated Onboarding\n• Week 5–6: Live Weekly Q&A, Templates & Scaling Playbook\n\nTap below to check batch dates & fees or unlock instant access.',
        mediaType: 'NONE',
        mediaUrl: '',
        tagsCsv: 'viewed_syllabus',
        buttons: [
          { text: '💰 See Batch Fees', type: 'CALLBACK', value: 'coach_fees' },
          { text: '👑 Unlock VIP Pass', type: 'URL', value: `${origin}/vip/vip-inner-circle` },
        ],
      }));
    } else {
      setFlowForm((p) => ({
        ...p,
        name: 'Cohort Fees & Next Batch',
        triggerType: 'CALLBACK',
        triggerValue: 'coach_fees',
        responseText:
          '💰 Upcoming Live Cohort & VIP Pass:\n\n• Monthly VIP Access: ₹999/month (UPI, Cards & NetBanking)\n• Instant 1-person private channel invite after checkout\n• Weekly live Q&A + full recordings library\n\nHave a specific question? Just type it here or reply "human" to talk directly with our counselor.',
        mediaType: 'NONE',
        mediaUrl: '',
        tagsCsv: 'pricing_intent',
        buttons: [
          { text: '👑 Pay & Get Instant Invite', type: 'URL', value: `${origin}/vip/vip-inner-circle` },
        ],
      }));
    }
  };

  const createFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      const buttons = flowForm.buttons
        .filter((b) => b.text.trim() && b.value.trim())
        .map((b) => [{ text: b.text.trim(), type: b.type, value: b.value.trim() }]);
      await apiFetch('/automations/flows', {
        method: 'POST',
        body: JSON.stringify({
          botId: flowForm.botId,
          name: flowForm.name,
          triggerType: flowForm.triggerType,
          triggerValue: flowForm.triggerValue,
          responseText: flowForm.responseText,
          mediaUrl: flowForm.mediaUrl || undefined,
          mediaType: flowForm.mediaType,
          buttons,
          assignTags: flowForm.tagsCsv.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setFlowForm((p) => ({
        ...p,
        name: '',
        triggerValue: '',
        responseText: '',
        mediaUrl: '',
        tagsCsv: '',
        buttons: [{ text: '', type: 'URL', value: '' }],
      }));
      setNotice({ type: 'ok', text: 'Bot Flow published live.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save flow.' });
    }
  };

  const createDeepLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/automations/deep-links', {
        method: 'POST',
        body: JSON.stringify({
          botId: linkForm.botId,
          name: linkForm.name,
          payload: linkForm.payload,
          welcomeText: linkForm.welcomeText || undefined,
          assignTags: linkForm.tagsCsv.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setLinkForm((p) => ({ ...p, name: '', payload: '', welcomeText: '', tagsCsv: '' }));
      setNotice({ type: 'ok', text: 'Attribution deep link created.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create deep link.' });
    }
  };

  const saveShield = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/automations/shield', {
        method: 'POST',
        body: JSON.stringify({
          botId: shieldForm.botId,
          chatId: shieldForm.chatId,
          isEnabled: shieldForm.isEnabled,
          blockLinks: shieldForm.blockLinks,
          allowedDomains: shieldForm.allowedDomainsCsv.split(',').map((s) => s.trim()).filter(Boolean),
          requireHumanVerify: shieldForm.requireHumanVerify,
          verifyPromptText: shieldForm.verifyPromptText,
          deleteServiceMessages: shieldForm.deleteServiceMessages,
        }),
      });
      setNotice({ type: 'ok', text: 'Group Shield rule saved and enforcing.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save rule.' });
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Automations, Deep Links & Group Shield</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No-code keyword/button menus, /start attribution links, and Supergroup anti-spam protection.
            </p>
          </div>
          <div className="flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {[
              ['flows', 'Bot Flows'],
              ['deeplinks', 'Deep Links'],
              ['shield', 'Group Shield'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id as typeof tab)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
                  tab === id ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <div className={`rounded-xl border p-4 text-sm ${notice.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
            {notice.text}
          </div>
        )}

        {tab === 'flows' && (
          <div className="grid gap-6 lg:grid-cols-5">
            <form onSubmit={createFlow} className="lg:col-span-2 space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">Create Bot Flow</h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-cyan-400">
                  <Sparkles className="h-3 w-3" /> Coach Templates
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['menu', 'Welcome Menu'],
                  ['syllabus', 'Syllabus Step'],
                  ['fees', 'Fees & Batch'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyCoachPreset(key as 'menu' | 'syllabus' | 'fees')}
                    className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300"
                  >
                    + {label}
                  </button>
                ))}
              </div>
              <select required value={flowForm.botId} onChange={(e) => setFlowForm({ ...flowForm, botId: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">Select Bot</option>
                {bots.map((b) => <option key={b.id} value={b.id}>@{b.username}</option>)}
              </select>
              <input required placeholder="Flow Name" value={flowForm.name} onChange={(e) => setFlowForm({ ...flowForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-2">
                <select value={flowForm.triggerType} onChange={(e) => setFlowForm({ ...flowForm, triggerType: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                  <option value="COMMAND">Command (/menu)</option>
                  <option value="KEYWORD_EXACT">Exact Keyword</option>
                  <option value="KEYWORD_CONTAINS">Contains Keyword</option>
                  <option value="CALLBACK">Button Tap Action</option>
                </select>
                <input required placeholder="Trigger value (e.g. /menu)" value={flowForm.triggerValue} onChange={(e) => setFlowForm({ ...flowForm, triggerValue: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <textarea required rows={3} placeholder="Reply message text (supports {{first_name}})" value={flowForm.responseText} onChange={(e) => setFlowForm({ ...flowForm, responseText: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <div className="grid grid-cols-3 gap-2">
                <select value={flowForm.mediaType} onChange={(e) => setFlowForm({ ...flowForm, mediaType: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                  <option value="NONE">No Media</option>
                  <option value="PHOTO">Photo</option>
                  <option value="DOCUMENT">PDF / Doc</option>
                </select>
                <input placeholder="Media / PDF URL (optional)" value={flowForm.mediaUrl} onChange={(e) => setFlowForm({ ...flowForm, mediaUrl: e.target.value })} className="col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Interactive Reply Buttons
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFlowForm((p) => ({
                        ...p,
                        buttons: [...p.buttons, { text: '', type: 'CALLBACK', value: '' }],
                      }))
                    }
                    className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-cyan-400"
                  >
                    + Add Button
                  </button>
                </div>
                {flowForm.buttons.map((btn, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      placeholder="Label"
                      value={btn.text}
                      onChange={(e) => {
                        const next = [...flowForm.buttons];
                        next[idx] = { ...next[idx], text: e.target.value };
                        setFlowForm({ ...flowForm, buttons: next });
                      }}
                      className="col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <select
                      value={btn.type}
                      onChange={(e) => {
                        const next = [...flowForm.buttons];
                        next[idx] = { ...next[idx], type: e.target.value };
                        setFlowForm({ ...flowForm, buttons: next });
                      }}
                      className="col-span-3 rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="URL">Link</option>
                      <option value="CALLBACK">Action</option>
                    </select>
                    <input
                      placeholder={btn.type === 'URL' ? 'https://...' : 'action_key'}
                      value={btn.value}
                      onChange={(e) => {
                        const next = [...flowForm.buttons];
                        next[idx] = { ...next[idx], value: e.target.value };
                        setFlowForm({ ...flowForm, buttons: next });
                      }}
                      className="col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      aria-label="Remove button"
                      onClick={() => {
                        const next = flowForm.buttons.filter((_, i) => i !== idx);
                        setFlowForm({
                          ...flowForm,
                          buttons: next.length > 0 ? next : [{ text: '', type: 'URL', value: '' }],
                        });
                      }}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <input placeholder="Auto-assign subscriber tags (comma-separated)" value={flowForm.tagsCsv} onChange={(e) => setFlowForm({ ...flowForm, tagsCsv: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500">
                <Plus className="h-4 w-4" /> Save Bot Flow
              </button>
            </form>

            <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold">Published Bot Flows</h2>
              {flows.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  <Workflow className="mx-auto mb-2 h-8 w-8 text-slate-400" />
                  No flows configured yet. Add keyword triggers or inline menu steps.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {flows.map((f) => (
                    <div key={f.id} className="flex items-start justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                      <div>
                        <p className="font-bold text-sm">{f.name}</p>
                        <p className="text-xs text-slate-500">
                          @{f.bot.username} • {f.triggerType}: <code className="text-blue-600 dark:text-cyan-400">{f.triggerValue}</code> • {f.triggerCount} {f.triggerCount === 1 ? 'hit' : 'hits'}
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{f.responseText}</p>
                      </div>
                      <button type="button" aria-label={`Delete flow ${f.name}`} onClick={async () => { await apiFetch(`/automations/flows/${f.id}`, { method: 'DELETE' }); await loadAll(); }} className="text-rose-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'deeplinks' && (
          <div className="grid gap-6 lg:grid-cols-5">
            <form onSubmit={createDeepLink} className="lg:col-span-2 space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold">Create /start Deep Link</h2>
              <select required value={linkForm.botId} onChange={(e) => setLinkForm({ ...linkForm, botId: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">Select Bot</option>
                {bots.map((b) => <option key={b.id} value={b.id}>@{b.username}</option>)}
              </select>
              <input required placeholder="Campaign Name (e.g. YouTube Bio)" value={linkForm.name} onChange={(e) => setLinkForm({ ...linkForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <input required placeholder="Payload ref (e.g. yt_bio_2026)" value={linkForm.payload} onChange={(e) => setLinkForm({ ...linkForm, payload: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <textarea rows={3} placeholder="Custom welcome message for this campaign (optional)" value={linkForm.welcomeText} onChange={(e) => setLinkForm({ ...linkForm, welcomeText: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <input placeholder="Auto-assign tags (comma-separated)" value={linkForm.tagsCsv} onChange={(e) => setLinkForm({ ...linkForm, tagsCsv: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500">
                <Link2 className="h-4 w-4" /> Generate Tracking Link
              </button>
            </form>

            <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold">Tracked Attribution Links</h2>
              {deepLinks.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">No deep links created yet.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {deepLinks.map((dl) => {
                    const url = `https://t.me/${dl.bot.username}?start=${dl.payload}`;
                    return (
                      <div key={dl.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                        <div>
                          <p className="font-bold text-sm">{dl.name}</p>
                          <p className="font-mono text-xs text-blue-600 dark:text-cyan-400">{url}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {dl.clicks} {dl.clicks === 1 ? 'click' : 'clicks'} • <strong>{dl.conversions}</strong> unique {dl.conversions === 1 ? 'subscriber' : 'subscribers'} attributed
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => { void navigator.clipboard.writeText(url); setNotice({ type: 'ok', text: `Copied ${url}` }); }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium dark:border-slate-700"
                          >
                            <Copy className="h-3.5 w-3.5" /> Copy
                          </button>
                          <button type="button" aria-label={`Delete deep link ${dl.name}`} onClick={async () => { await apiFetch(`/automations/deep-links/${dl.id}`, { method: 'DELETE' }); await loadAll(); }} className="text-rose-500 px-1.5">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'shield' && (
          <div className="grid gap-6 lg:grid-cols-5">
            <form onSubmit={saveShield} className="lg:col-span-2 space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold">Supergroup Anti-Spam Shield</h2>
              <select required value={shieldForm.botId} onChange={(e) => { const next = e.target.value; const ch = chats.find((x) => x.botId === next); setShieldForm({ ...shieldForm, botId: next, chatId: ch?.id || '' }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">Select Bot</option>
                {bots.map((b) => <option key={b.id} value={b.id}>@{b.username}</option>)}
              </select>
              <select required value={shieldForm.chatId} onChange={(e) => setShieldForm({ ...shieldForm, chatId: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">Select Supergroup</option>
                {chats.filter((c) => c.botId === shieldForm.botId).map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={shieldForm.blockLinks} onChange={(e) => setShieldForm({ ...shieldForm, blockLinks: e.target.checked })} />
                Auto-delete unauthorized external links
              </label>
              <input placeholder="Allowlisted domains (comma-separated, e.g. youtube.com)" value={shieldForm.allowedDomainsCsv} onChange={(e) => setShieldForm({ ...shieldForm, allowedDomainsCsv: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={shieldForm.requireHumanVerify} onChange={(e) => setShieldForm({ ...shieldForm, requireHumanVerify: e.target.checked })} />
                Require 1-tap human verification for new members
              </label>
              <input placeholder="Verification prompt text" value={shieldForm.verifyPromptText} onChange={(e) => setShieldForm({ ...shieldForm, verifyPromptText: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={shieldForm.deleteServiceMessages} onChange={(e) => setShieldForm({ ...shieldForm, deleteServiceMessages: e.target.checked })} />
                Auto-clean join/leave service messages
              </label>
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500">
                <Shield className="h-4 w-4" /> Save Shield Rule
              </button>
            </form>

            <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold">Protected Supergroups</h2>
              {shields.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">No Group Shield rules active yet.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {shields.map((sh) => (
                    <div key={sh.id} className="flex items-start justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                      <div>
                        <p className="font-bold text-sm">{sh.chat.title}</p>
                        <p className="text-xs text-slate-500">
                          @{sh.bot.username} • Link Blocking: {sh.blockLinks ? 'ON' : 'OFF'} • Human Verify: {sh.requireHumanVerify ? 'ON' : 'OFF'}
                        </p>
                        <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                          {sh.blockedCount} spam links deleted • {sh.verifiedCount} humans verified
                        </p>
                      </div>
                      <button type="button" aria-label={`Delete shield rule for ${sh.chat.title}`} onClick={async () => { await apiFetch(`/automations/shield/${sh.id}`, { method: 'DELETE' }); await loadAll(); }} className="text-rose-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
