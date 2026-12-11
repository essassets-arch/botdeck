'use client';
import { useEffect, useState } from 'react';
import { Bot, CheckCircle2, Eye, EyeOff, Plus, RefreshCw, Trash2, Shield, Users, AlertTriangle } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';

interface BotItem {
  id: string;
  telegramBotId: string;
  username: string;
  firstName: string;
  webhookUrl: string;
  webhookStatus: string;
  webhookLastError: string | null;
  isActive: boolean;
  lastUpdateAt: string | null;
  createdAt: string;
  _count: { subscribers: number; chats: number; vipPlans: number; businessConnections: number };
}

interface ChatItem {
  id: string;
  telegramChatId: string;
  title: string;
  username: string | null;
  type: string;
  botStatus: string;
  canInviteUsers: boolean;
  canRestrictMembers: boolean;
  canDeleteMessages: boolean;
  memberCount: number;
  bot: { id: string; username: string };
}

export default function BotsPage() {
  const [bots, setBots] = useState<BotItem[]>([]);
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [chatForm, setChatForm] = useState({ botId: '', chatIdentifier: '' });
  const [verifyingChat, setVerifyingChat] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = async () => {
    try {
      const [b, c] = await Promise.all([
        apiFetch<BotItem[]>('/bots'),
        apiFetch<ChatItem[]>('/bots/chats'),
      ]);
      setBots(b);
      setChats(c);
      if (b.length > 0 && !chatForm.botId) {
        setChatForm((prev) => ({ ...prev, botId: b[0].id }));
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load bots.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    setFeedback(null);
    try {
      const created = await apiFetch<BotItem>('/bots/connect', {
        method: 'POST',
        body: JSON.stringify({ botToken: token }),
      });
      setToken('');
      setFeedback({
        type: 'ok',
        text: `Connected @${created.username} and enabled real-time messaging automatically.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to connect bot.' });
    } finally {
      setConnecting(false);
    }
  };

  const handleResync = async (botId: string) => {
    setFeedback(null);
    try {
      await apiFetch(`/bots/${botId}/resync-webhook`, { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Bot messaging connection refreshed and active.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Webhook resync failed.' });
    }
  };

  const handleDisconnect = async (botId: string, username: string) => {
    if (!confirm(`Disconnect @${username}? This removes its webhook and deletes stored bot records.`)) {
      return;
    }
    try {
      await apiFetch(`/bots/${botId}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: `Disconnected @${username}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Disconnect failed.' });
    }
  };

  const handleVerifyChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatForm.botId || !chatForm.chatIdentifier.trim()) return;
    setVerifyingChat(true);
    setFeedback(null);
    try {
      await apiFetch('/bots/chats/verify', {
        method: 'POST',
        body: JSON.stringify(chatForm),
      });
      setChatForm((prev) => ({ ...prev, chatIdentifier: '' }));
      setFeedback({ type: 'ok', text: 'Channel/Group verified and permissions synced.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Verification failed.' });
    } finally {
      setVerifyingChat(false);
    }
  };

  const handleRefreshChat = async (chatId: string) => {
    try {
      await apiFetch(`/bots/chats/${chatId}/refresh`, { method: 'POST' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Refresh failed.' });
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Official Telegram Bots & Admin Channels
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Connect your @BotFather bot securely and auto-detect every Channel & Supergroup where it is an admin.
          </p>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border p-4 text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 1-Click Connect Form */}
        <form
          onSubmit={handleConnect}
          className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            1-Click Connect @BotFather Bot
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Create a bot via @BotFather on Telegram, copy the bot token, and paste it below.
            BotDeck verifies your bot and connects live updates automatically.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <input
                type={showToken ? 'text' : 'password'}
                required
                placeholder="Paste @BotFather token (e.g. 7123456789:AAH...)"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-4 pr-10 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                aria-label={showToken ? 'Hide bot token' : 'Show bot token'}
                onClick={() => setShowToken((s) => !s)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={connecting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" /> {connecting ? 'Validating...' : 'Connect Bot'}
            </button>
          </div>
        </form>

        {/* Connected Bots */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Connected Bots</h2>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading connected bots...</p>
          ) : bots.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
              <Bot className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                No Telegram bots connected yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Paste your @BotFather token above to connect your first official bot.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {bots.map((bot) => (
                <div
                  key={bot.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {bot.firstName}{' '}
                        <span className="font-mono text-xs text-blue-600 dark:text-cyan-400">
                          @{bot.username}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Bot ID: {bot.telegramBotId} • {bot._count.subscribers} subscribers •{' '}
                        {bot._count.chats} chats
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        bot.webhookStatus === 'ACTIVE'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {bot.webhookStatus === 'ACTIVE' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {bot.webhookStatus}
                    </span>
                  </div>
                  {bot.webhookLastError && (
                    <p className="mt-2 text-xs text-rose-500">{bot.webhookLastError}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleResync(bot.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Resync Webhook
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDisconnect(bot.id, bot.username)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Disconnect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Detected Channels & Supergroups */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Tracked Channels & Supergroups
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Auto-detected when you promote your bot to Admin, or verify manually by @username / numeric Chat ID (-100...).
              </p>
            </div>
          </div>

          {bots.length > 0 && (
            <form onSubmit={handleVerifyChat} className="mt-4 flex flex-col gap-3 sm:flex-row">
              <select
                value={chatForm.botId}
                onChange={(e) => setChatForm({ ...chatForm, botId: e.target.value })}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {bots.map((b) => (
                  <option key={b.id} value={b.id}>
                    @{b.username}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="@channel_username or -1001234567890"
                value={chatForm.chatIdentifier}
                onChange={(e) => setChatForm({ ...chatForm, chatIdentifier: e.target.value })}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={verifyingChat}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
              >
                {verifyingChat ? 'Verifying...' : 'Verify & Sync Chat'}
              </button>
            </form>
          )}

          {chats.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No Channels or Supergroups tracked yet. Add your bot as Administrator with Invite Users & Ban Users rights.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-4">Channel / Group</th>
                    <th className="py-2.5 pr-4">Bot</th>
                    <th className="py-2.5 pr-4">Permissions</th>
                    <th className="py-2.5 pr-4">Members</th>
                    <th className="py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {chats.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{c.title}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {c.type} • {c.telegramChatId}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-blue-600 dark:text-cyan-400">
                        @{c.bot.username}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap gap-1.5">
                          <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${c.canInviteUsers ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/15 text-rose-600'}`}>
                            Invite: {c.canInviteUsers ? 'YES' : 'NO'}
                          </span>
                          <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${c.canRestrictMembers ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/15 text-rose-600'}`}>
                            Ban/Kick: {c.canRestrictMembers ? 'YES' : 'NO'}
                          </span>
                          <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${c.canDeleteMessages ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                            <Shield className="mr-0.5 inline h-2.5 w-2.5" /> Del: {c.canDeleteMessages ? 'YES' : 'NO'}
                          </span>
                        </div>
                        {(!c.canInviteUsers || !c.canRestrictMembers) && (
                          <p className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                            Tip: Enable {!c.canInviteUsers ? 'Invite Users' : ''}{!c.canInviteUsers && !c.canRestrictMembers ? ' & ' : ''}{!c.canRestrictMembers ? 'Ban Users' : ''} in Telegram Admin Settings for automatic VIP expiry removal, then tap Sync.
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                          <Users className="h-3.5 w-3.5" /> {c.memberCount}
                        </span>
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => handleRefreshChat(c.id)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          Sync
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
