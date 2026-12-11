'use client';
import { useEffect, useState } from 'react';
import { Briefcase, Eye, EyeOff, Save, Sparkles, Terminal } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';

interface BotItem { id: string; username: string; firstName: string }
interface AiConfigItem {
  id: string;
  botId: string;
  isEnabled: boolean;
  enableBotDm: boolean;
  enableBusinessMode: boolean;
  endpointUrl: string;
  hasApiKey: boolean;
  modelName: string;
  systemPrompt: string;
  knowledgeBaseText: string;
  temperature: number;
  maxTokens: number;
  handoffKeywords: string[];
  handoffMessage: string;
}
interface BusinessConnItem {
  id: string;
  connectionId: string;
  username: string | null;
  firstName: string | null;
  canReply: boolean;
  isEnabled: boolean;
  connectedAt: string;
  bot: { username: string };
}

export default function AiAgentPage() {
  const [bots, setBots] = useState<BotItem[]>([]);
  const [configs, setConfigs] = useState<AiConfigItem[]>([]);
  const [bizConns, setBizConns] = useState<BusinessConnItem[]>([]);
  const [selectedBotId, setSelectedBotId] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    isEnabled: true,
    enableBotDm: true,
    enableBusinessMode: true,
    endpointUrl: 'https://api.openai.com/v1/chat/completions',
    apiKey: '',
    modelName: 'gpt-4o-mini',
    systemPrompt: 'You are a helpful, concise customer support and sales assistant for our Telegram community.',
    knowledgeBaseText: '',
    temperature: 0.4,
    maxTokens: 500,
    handoffKeywordsCsv: 'human, agent, support, refund',
    handoffMessage: 'I have notified our team. A human specialist will reply shortly.',
  });

  const [testPrompt, setTestPrompt] = useState('');
  const [testResult, setTestResult] = useState<{ reply: string; latencyMs: number } | null>(null);
  const [testing, setTesting] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const applyCoachAiPreset = () => {
    setForm((p) => ({
      ...p,
      isEnabled: true,
      enableBotDm: true,
      enableBusinessMode: true,
      systemPrompt:
        'You are the friendly Enrollment Advisor for our Coaching & Paid VIP Telegram Community. Answer questions clearly in 2–4 concise lines using only the course facts provided. Always guide ready buyers to type /subscribe to unlock instant VIP access. If someone asks for a refund, custom corporate pricing, or a phone call, politely hand off to a human.',
      knowledgeBaseText:
        'Program: Pro Creators & Builders 6-Week Live Cohort + VIP Telegram Community\n' +
        'Pricing: ₹999/month (UPI, Cards & NetBanking) with instant single-use invite link delivery.\n' +
        'Schedule: Live sessions every Saturday & Sunday at 11:00 AM IST + full recordings.\n' +
        'Includes: Weekly Q&A office hours, ready-to-use templates, private peer network, and direct mentor feedback.\n' +
        'How to enroll: Type /subscribe right here in Telegram for the instant checkout button.',
      handoffKeywordsCsv: 'human, agent, counselor, call, refund',
      handoffMessage:
        'I have notified our team counselor right away. A human advisor will reply to you here shortly!',
    }));
  };

  const hydrateBotForm = (botId: string, list: AiConfigItem[]) => {
    const existing = list.find((c) => c.botId === botId);
    if (existing) {
      setForm({
        isEnabled: existing.isEnabled,
        enableBotDm: existing.enableBotDm,
        enableBusinessMode: existing.enableBusinessMode,
        endpointUrl: existing.endpointUrl,
        apiKey: '',
        modelName: existing.modelName,
        systemPrompt: existing.systemPrompt,
        knowledgeBaseText: existing.knowledgeBaseText,
        temperature: Number(Number(existing.temperature).toFixed(2)),
        maxTokens: existing.maxTokens,
        handoffKeywordsCsv: existing.handoffKeywords.join(', '),
        handoffMessage: existing.handoffMessage,
      });
    }
  };

  const loadAll = async () => {
    const [b, c, bc] = await Promise.all([
      apiFetch<BotItem[]>('/bots'),
      apiFetch<AiConfigItem[]>('/ai-agent/configs'),
      apiFetch<BusinessConnItem[]>('/ai-agent/business-connections'),
    ]);
    setBots(b);
    setConfigs(c);
    setBizConns(bc);
    if (b.length > 0) {
      const target = selectedBotId || b[0].id;
      setSelectedBotId(target);
      hydrateBotForm(target, c);
    }
  };

  useEffect(() => {
    void loadAll().catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBotId) return;
    setSaving(true);
    setNotice(null);
    try {
      await apiFetch('/ai-agent/configs', {
        method: 'PUT',
        body: JSON.stringify({
          botId: selectedBotId,
          isEnabled: form.isEnabled,
          enableBotDm: form.enableBotDm,
          enableBusinessMode: form.enableBusinessMode,
          endpointUrl: form.endpointUrl,
          apiKey: form.apiKey || undefined,
          modelName: form.modelName,
          systemPrompt: form.systemPrompt,
          knowledgeBaseText: form.knowledgeBaseText,
          temperature: Number(form.temperature),
          maxTokens: Number(form.maxTokens),
          handoffKeywords: form.handoffKeywordsCsv.split(',').map((s) => s.trim()).filter(Boolean),
          handoffMessage: form.handoffMessage,
        }),
      });
      setForm((p) => ({ ...p, apiKey: '' }));
      setNotice({ type: 'ok', text: 'AI Assistant settings saved securely.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const runTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBotId || !testPrompt.trim()) return;
    setTesting(true);
    setTestResult(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ reply: string; latencyMs: number }>('/ai-agent/test', {
        method: 'POST',
        body: JSON.stringify({ botId: selectedBotId, prompt: testPrompt }),
      });
      setTestResult(res);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Test call failed.' });
    } finally {
      setTesting(false);
    }
  };

  const currentCfg = configs.find((c) => c.botId === selectedBotId);

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">24/7 AI Sales & Support Assistant</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Train your assistant on your course, pricing, and FAQs so it answers buyers around the clock in Bot DMs and Telegram Business chats with instant human handoff.
          </p>
        </div>

        {notice && (
          <div className={`rounded-xl border p-4 text-sm ${notice.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
            {notice.text}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-5">
          <form onSubmit={handleSave} className="lg:col-span-3 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-cyan-500" /> AI Assistant Setup
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      endpointUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
                      modelName: 'gemini-3.5-flash-lite',
                    }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Google Gemini
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      endpointUrl: 'https://api.openai.com/v1/chat/completions',
                      modelName: 'gpt-4o-mini',
                    }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  OpenAI
                </button>
                <button
                  type="button"
                  onClick={applyCoachAiPreset}
                  className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300"
                >
                  + Coach Advisor Template
                </button>
                <select
                  value={selectedBotId}
                  onChange={(e) => {
                    setSelectedBotId(e.target.value);
                    hydrateBotForm(e.target.value, configs);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
                >
                  {bots.length === 0 && <option value="">Connect a bot first</option>}
                  {bots.map((b) => <option key={b.id} value={b.id}>@{b.username}</option>)}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs">
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={form.isEnabled} onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })} />
                Enable AI Assistant
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={form.enableBotDm} onChange={(e) => setForm({ ...form, enableBotDm: e.target.checked })} />
                Reply in Bot DMs
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={form.enableBusinessMode} onChange={(e) => setForm({ ...form, enableBusinessMode: e.target.checked })} />
                Reply in Telegram Business Mode
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">AI Provider URL</label>
                <input required value={form.endpointUrl} onChange={(e) => setForm({ ...form, endpointUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Model Name</label>
                <input required value={form.modelName} onChange={(e) => setForm({ ...form, modelName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Provider Key (stored securely){currentCfg?.hasApiKey ? ' — Saved (leave blank to keep)' : ''}
                </label>
                <div className="relative mt-1">
                  <input
                    type={showKey ? 'text' : 'password'}
                    placeholder={currentCfg?.hasApiKey ? '••••••••••••' : 'Paste your Gemini or OpenAI key'}
                    value={form.apiKey}
                    onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    aria-label={showKey ? 'Hide key' : 'Show key'}
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Creativity</label>
                <input type="number" step="0.05" min={0} max={2} value={form.temperature} onChange={(e) => setForm({ ...form, temperature: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Assistant Role & Tone</label>
              <textarea required rows={3} value={form.systemPrompt} onChange={(e) => setForm({ ...form, systemPrompt: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Course, Pricing & FAQ Knowledge Base</label>
              <textarea rows={4} placeholder="Paste pricing, batch schedule, refund policy, or community rules..." value={form.knowledgeBaseText} onChange={(e) => setForm({ ...form, knowledgeBaseText: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Handoff Words (auto-pauses AI)</label>
                <input value={form.handoffKeywordsCsv} onChange={(e) => setForm({ ...form, handoffKeywordsCsv: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Handoff Reply Message</label>
                <input value={form.handoffMessage} onChange={(e) => setForm({ ...form, handoffMessage: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </div>
            </div>

            <button type="submit" disabled={saving || !selectedBotId} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60">
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Assistant Settings'}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-6">
            <form onSubmit={runTest} className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Terminal className="h-4 w-4 text-blue-500" /> Test Your AI Reply Live
              </h2>
              <textarea required rows={3} placeholder="Ask a real buyer question (e.g. When is the next batch and what is the fee?)..." value={testPrompt} onChange={(e) => setTestPrompt(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <button type="submit" disabled={testing || !selectedBotId} className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-cyan-500 dark:text-slate-950">
                {testing ? 'Testing reply...' : 'Run Live Test'}
              </button>
              {testResult && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
                  <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Response ({testResult.latencyMs}ms):
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-200">{testResult.reply}</p>
                </div>
              )}
            </form>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-indigo-500" /> Connected Telegram Business Accounts
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Enable Business Mode in @BotFather, then link your bot in Telegram Settings → Telegram Business → Chatbots.
              </p>
              {bizConns.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No Telegram Business accounts linked yet.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {bizConns.map((bc) => (
                    <div key={bc.id} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                      <p className="font-bold">
                        {bc.firstName || 'Founder'} {bc.username ? `(@${bc.username})` : ''}
                      </p>
                      <p className="text-slate-500">
                        Bot: @{bc.bot.username} • Can Reply: {bc.canReply ? 'Yes' : 'No'} • {bc.isEnabled ? 'Active' : 'Paused'}
                      </p>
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
