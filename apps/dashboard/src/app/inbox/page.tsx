'use client';
import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  Bot,
  Briefcase,
  Crown,
  PauseCircle,
  PlayCircle,
  Search,
  Send,
  StickyNote,
  Tag,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch, getAccessToken } from '@/lib/api';

interface ConversationSummary {
  id: string;
  channelType: 'BOT_DM' | 'BUSINESS_DM';
  status: 'OPEN' | 'CLOSED';
  aiPaused: boolean;
  unreadCount: number;
  lastMessagePreview: string | null;
  lastMessageAt: string;
  bot: { id: string; username: string };
  subscriber: {
    id: string;
    telegramUserId: string;
    username: string | null;
    firstName: string | null;
    lastName: string | null;
    tags: string[];
    vipSubscriptions: Array<{ id: string; vipPlan: { name: string } }>;
  };
}

interface ConversationDetail extends Omit<ConversationSummary, 'subscriber'> {
  subscriber: Omit<ConversationSummary['subscriber'], 'vipSubscriptions'> & {
    sourceRef: string | null;
    isBlocked: boolean;
    vipSubscriptions: Array<{
      id: string;
      status: string;
      expiresAt: string | null;
      vipPlan: { name: string; priceInr: number };
    }>;
    notes: Array<{
      id: string;
      content: string;
      createdAt: string;
      author: { fullName: string };
    }>;
  };
  messages: Array<{
    id: string;
    direction: 'INBOUND' | 'OUTBOUND';
    senderType: string;
    text: string | null;
    mediaUrl: string | null;
    mediaType: string;
    createdAt: string;
  }>;
}

function formatDisplayText(raw: string): string {
  return raw.replace(/<\/?(?:b|strong|i|em|code|u|s)>/gi, '');
}

function getSubscriberDisplayName(sub: {
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  telegramUserId: string;
}): string {
  const full = [sub.firstName, sub.lastName].filter(Boolean).join(' ').trim();
  return full || (sub.username ? `@${sub.username}` : sub.telegramUserId);
}

export default function InboxPage() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<string>('');
  const [replyText, setReplyText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'NONE' | 'PHOTO' | 'DOCUMENT'>('NONE');
  const [sending, setSending] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [newNote, setNewNote] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadList = async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (channelFilter) qs.set('channelType', channelFilter);
    const list = await apiFetch<ConversationSummary[]>(`/inbox/conversations?${qs.toString()}`);
    setConversations(list);
  };

  const loadDetail = async (id: string) => {
    const d = await apiFetch<ConversationDetail>(`/inbox/conversations/${id}`);
    setDetail(d);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  useEffect(() => {
    void loadList().catch(() => {});
  }, [search, channelFilter]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId).catch(() => {});
    }
  }, [selectedId]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    const socket: Socket = io('/', {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));

    socket.on(
      'inbox:message',
      (evt: {
        conversationId: string;
        message: ConversationDetail['messages'][0];
        conversation?: { aiPaused?: boolean };
      }) => {
        void loadList().catch(() => {});
        if (selectedRef.current === evt.conversationId) {
          setDetail((prev) => {
            if (!prev) return prev;
            const exists = prev.messages.some((m) => m.id === evt.message.id);
            return {
              ...prev,
              ...(evt.conversation?.aiPaused !== undefined
                ? { aiPaused: evt.conversation.aiPaused }
                : {}),
              messages: exists ? prev.messages : [...prev.messages, evt.message],
            };
          });
          setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
        }
      },
    );

    socket.on(
      'inbox:conversation_updated',
      (evt: { conversationId: string; aiPaused?: boolean; status?: 'OPEN' | 'CLOSED' }) => {
        void loadList().catch(() => {});
        if (selectedRef.current === evt.conversationId) {
          setDetail((prev) =>
            prev
              ? {
                  ...prev,
                  ...(evt.aiPaused !== undefined ? { aiPaused: evt.aiPaused } : {}),
                  ...(evt.status ? { status: evt.status } : {}),
                }
              : prev,
          );
        }
      },
    );

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || (!replyText.trim() && !mediaUrl.trim())) return;
    setSending(true);
    setError(null);
    try {
      await apiFetch(`/inbox/conversations/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          text: replyText.trim() || undefined,
          mediaUrl: mediaUrl.trim() || undefined,
          mediaType: mediaUrl.trim() ? (mediaType === 'NONE' ? 'PHOTO' : mediaType) : 'NONE',
        }),
      });
      setReplyText('');
      setMediaUrl('');
      setMediaType('NONE');
      await loadDetail(selectedId);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSending(false);
    }
  };

  const toggleAi = async () => {
    if (!detail) return;
    await apiFetch(`/inbox/conversations/${detail.id}/ai`, {
      method: 'PATCH',
      body: JSON.stringify({ aiPaused: !detail.aiPaused }),
    });
    await loadDetail(detail.id);
    await loadList();
  };

  const addTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !newTag.trim()) return;
    const next = Array.from(new Set([...detail.subscriber.tags, newTag.trim().toLowerCase()]));
    await apiFetch(`/inbox/subscribers/${detail.subscriber.id}/tags`, {
      method: 'PATCH',
      body: JSON.stringify({ tags: next }),
    });
    setNewTag('');
    await loadDetail(detail.id);
  };

  const removeTag = async (tag: string) => {
    if (!detail) return;
    const next = detail.subscriber.tags.filter((t) => t !== tag);
    await apiFetch(`/inbox/subscribers/${detail.subscriber.id}/tags`, {
      method: 'PATCH',
      body: JSON.stringify({ tags: next }),
    });
    await loadDetail(detail.id);
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !newNote.trim()) return;
    await apiFetch(`/inbox/subscribers/${detail.subscriber.id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ content: newNote }),
    });
    setNewNote('');
    await loadDetail(detail.id);
  };

  return (
    <DashboardShell>
      <div className="flex h-[calc(100vh-8.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Top Inbox Status Bar */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 text-xs dark:border-slate-800">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            Shared Team Inbox
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                socketConnected
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${socketConnected ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              {socketConnected ? 'Live Connected' : 'Connecting'}
            </span>
          </div>
          {error && <span className="text-rose-500">{error}</span>}
        </div>

        {/* 3-Column Layout */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Column 1: Conversations List */}
          <div className="flex min-h-0 flex-col border-r border-slate-200 dark:border-slate-800 lg:col-span-3">
            <div className="space-y-2 border-b border-slate-200 p-3 dark:border-slate-800">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  placeholder="Search subscriber..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="flex gap-1 text-[11px]">
                {[
                  ['', 'All'],
                  ['BOT_DM', 'Bot DM'],
                  ['BUSINESS_DM', 'Business'],
                ].map(([val, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setChannelFilter(val)}
                    className={`flex-1 rounded-md py-1 font-semibold ${
                      channelFilter === val
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {conversations.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No conversations yet. Messages sent to your connected bots or Business accounts appear here in real time.
                </div>
              ) : (
                conversations.map((c) => {
                  const active = c.id === selectedId;
                  const name =
                    [c.subscriber.firstName, c.subscriber.lastName].filter(Boolean).join(' ') ||
                    c.subscriber.username ||
                    c.subscriber.telegramUserId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      className={`w-full p-3 text-left transition ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-500/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1">
                          {c.channelType === 'BUSINESS_DM' ? (
                            <Briefcase className="h-3 w-3 text-indigo-500" />
                          ) : (
                            <Bot className="h-3 w-3 text-cyan-500" />
                          )}
                          {name}
                          {c.subscriber.vipSubscriptions.length > 0 && (
                            <Crown className="h-3 w-3 text-amber-500" />
                          )}
                        </p>
                        {c.unreadCount > 0 && (
                          <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {c.lastMessagePreview || 'No messages yet'}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        @{c.bot.username} • {c.aiPaused ? 'AI Paused' : 'AI Active'}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Column 2: Dark/Light Live Chat Thread */}
          <div className="flex min-h-0 flex-col bg-slate-50 dark:bg-slate-950 lg:col-span-6">
            {!detail ? (
              <div className="flex flex-1 items-center justify-center p-8 text-center text-xs text-slate-500">
                Select a conversation on the left to view messages and reply live.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {[detail.subscriber.firstName, detail.subscriber.lastName].filter(Boolean).join(' ') ||
                        detail.subscriber.username ||
                        detail.subscriber.telegramUserId}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      @{detail.bot.username} • {detail.channelType}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleAi}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      detail.aiPaused
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {detail.aiPaused ? (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" /> Resume AI
                      </>
                    ) : (
                      <>
                        <PauseCircle className="h-3.5 w-3.5" /> Pause AI
                      </>
                    )}
                  </button>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {detail.messages.map((m) => {
                    const isOut = m.direction === 'OUTBOUND';
                    return (
                      <div key={m.id} className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs shadow-sm ${
                            isOut
                              ? 'bg-blue-600 text-white dark:bg-cyan-600'
                              : 'border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <p className="mb-1 text-[10px] font-semibold opacity-75">
                            {m.senderType === 'SUBSCRIBER'
                              ? 'Subscriber'
                              : m.senderType === 'AGENT'
                                ? 'Team Agent'
                                : m.senderType === 'AI_AGENT'
                                  ? 'AI Assistant'
                                  : m.senderType === 'BOT_FLOW'
                                    ? 'Auto-Flow'
                                    : m.senderType === 'BROADCAST'
                                      ? 'Broadcast'
                                      : 'System'}
                          </p>
                          {m.mediaUrl && (
                            <a
                              href={m.mediaUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mb-1 block underline"
                            >
                              [{m.mediaType} Attachment]
                            </a>
                          )}
                          {m.text && (
                            <p className="whitespace-pre-wrap leading-relaxed">
                              {formatDisplayText(m.text)}
                            </p>
                          )}
                          <p className="mt-1 text-right text-[9px] opacity-70">
                            {new Date(m.createdAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                <form
                  onSubmit={handleSend}
                  className="border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 space-y-2"
                >
                  <div className="flex gap-2">
                    <select
                      value={mediaType}
                      onChange={(e) => setMediaType(e.target.value as 'NONE' | 'PHOTO' | 'DOCUMENT')}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="NONE">Text</option>
                      <option value="PHOTO">Photo URL</option>
                      <option value="DOCUMENT">Doc URL</option>
                    </select>
                    {mediaType !== 'NONE' && (
                      <input
                        placeholder="https://... media link"
                        value={mediaUrl}
                        onChange={(e) => setMediaUrl(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      placeholder="Reply to subscriber (auto-pauses AI on takeover)..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" /> Send
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>

          {/* Column 3: Subscriber Profile, VIP Status, Tags & Team Notes */}
          <div className="hidden min-h-0 flex-col overflow-y-auto border-l border-slate-200 p-4 dark:border-slate-800 lg:col-span-3 lg:flex space-y-5">
            {!detail ? (
              <p className="text-xs text-slate-500">Subscriber details appear here.</p>
            ) : (
              <>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Subscriber Profile
                  </h3>
                  <p className="mt-2 text-sm font-bold">
                    {getSubscriberDisplayName(detail.subscriber)}
                  </p>
                  {detail.subscriber.username && (
                    <p className="font-mono text-xs text-blue-600 dark:text-cyan-400">
                      @{detail.subscriber.username}
                    </p>
                  )}
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    TG ID: {detail.subscriber.telegramUserId}
                  </p>
                  {detail.subscriber.sourceRef && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Deep Link Source: <strong>{detail.subscriber.sourceRef}</strong>
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <Crown className="h-3.5 w-3.5 text-amber-500" /> VIP Status
                  </h3>
                  {detail.subscriber.vipSubscriptions.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">Standard Subscriber (No VIP)</p>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      {detail.subscriber.vipSubscriptions.map((v) => (
                        <div key={v.id} className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs">
                          <p className="font-semibold">{v.vipPlan.name}</p>
                          <p className="text-[11px] text-slate-500">{v.status}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" /> Tags
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detail.subscriber.tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium dark:bg-slate-800"
                      >
                        {t}
                        <button type="button" onClick={() => removeTag(t)} className="text-slate-400 hover:text-rose-500">
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <form onSubmit={addTag} className="mt-2 flex gap-1.5">
                    <input
                      placeholder="Add tag..."
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button type="submit" className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs text-white dark:bg-cyan-500 dark:text-slate-950">
                      Add
                    </button>
                  </form>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <StickyNote className="h-3.5 w-3.5" /> Internal Team Notes
                  </h3>
                  <form onSubmit={addNote} className="mt-2 space-y-1.5">
                    <textarea
                      rows={2}
                      placeholder="Private agent note..."
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button type="submit" className="w-full rounded-lg border border-slate-300 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                      Save Note
                    </button>
                  </form>
                  <div className="mt-3 space-y-2">
                    {detail.subscriber.notes.map((n) => (
                      <div key={n.id} className="rounded-lg bg-slate-100 p-2 text-[11px] dark:bg-slate-800">
                        <p className="font-semibold">{n.author.fullName}</p>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">{n.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
