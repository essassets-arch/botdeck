'use client';
import { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Building2,
  Crown,
  FileSearch,
  LogOut,
  RefreshCw,
  Server,
  Settings2,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { BotDeckLoader, BrandLogo, ThemeToggle } from '@botdeck/ui';
import { formatInr } from '@botdeck/validation';
import { adminFetch, clearAdminTokens, getAdminToken } from '@/lib/api';

type ModuleKey =
  | 'overview'
  | 'orgs'
  | 'users'
  | 'bots'
  | 'vip'
  | 'plans'
  | 'system'
  | 'audit';

const MODULES: Array<{ id: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: '1. Command Center', icon: Activity },
  { id: 'orgs', label: '2. Organizations', icon: Building2 },
  { id: 'users', label: '3. Users & Sessions', icon: Users },
  { id: 'bots', label: '4. Global Bots & Chats', icon: Bot },
  { id: 'vip', label: '5. VIP & Payouts', icon: Crown },
  { id: 'plans', label: '6. Plans & Razorpay', icon: Settings2 },
  { id: 'system', label: '7. Outbox & Inquiries', icon: Server },
  { id: 'audit', label: '8. Security Audit Logs', icon: FileSearch },
];

export default function SuperAdminControlPlanePage() {
  const [authReady, setAuthReady] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [activeMod, setActiveMod] = useState<ModuleKey>('overview');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Module data states
  const [overview, setOverview] = useState<any>(null);
  const [orgs, setOrgs] = useState<any[]>([]);
  const [orgSearch, setOrgSearch] = useState('');
  const [drawerOrg, setDrawerOrg] = useState<any>(null);
  const [drawerForm, setDrawerForm] = useState({
    planId: '',
    planExpiresAt: '',
    commissionOverridePercent: '',
    isSuspended: false,
    suspendedReason: '',
  });

  const [users, setUsers] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [globalBots, setGlobalBots] = useState<{ bots: any[]; chats: any[] }>({ bots: [], chats: [] });
  const [globalVip, setGlobalVip] = useState<{ subscriptions: any[]; payouts: any[] }>({ subscriptions: [], payouts: [] });
  const [plans, setPlans] = useState<any[]>([]);
  const [settings, setSettings] = useState<any[]>([]);
  const [settingsEdits, setSettingsEdits] = useState<Record<string, string>>({});
  const [sysData, setSysData] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditSearch, setAuditSearch] = useState('');

  const notify = (type: 'ok' | 'err', text: string) => setToast({ type, text });

  useEffect(() => {
    if (!getAdminToken()) {
      window.location.href = '/admin/login';
      return;
    }
    adminFetch<{ email: string; isSuperAdmin: boolean }>('/auth/me')
      .then((me) => {
        if (!me.isSuperAdmin) {
          clearAdminTokens();
          window.location.href = '/admin/login';
          return;
        }
        setAdminEmail(me.email);
        setAuthReady(true);
      })
      .catch(() => {
        window.location.href = '/admin/login';
      });
  }, []);

  const loadModule = async (mod: ModuleKey) => {
    try {
      if (mod === 'overview') {
        setOverview(await adminFetch('/admin/overview'));
      } else if (mod === 'orgs') {
        const [o, p] = await Promise.all([
          adminFetch<any[]>(`/admin/organizations?search=${encodeURIComponent(orgSearch)}`),
          adminFetch<any[]>('/admin/plans'),
        ]);
        setOrgs(o);
        setPlans(p);
      } else if (mod === 'users') {
        const [u, s] = await Promise.all([
          adminFetch<any[]>('/admin/users'),
          adminFetch<any[]>('/admin/sessions'),
        ]);
        setUsers(u);
        setSessions(s);
      } else if (mod === 'bots') {
        setGlobalBots(await adminFetch('/admin/bots'));
      } else if (mod === 'vip') {
        setGlobalVip(await adminFetch('/admin/vip'));
      } else if (mod === 'plans') {
        const [p, st] = await Promise.all([
          adminFetch<any[]>('/admin/plans'),
          adminFetch<any[]>('/admin/settings'),
        ]);
        setPlans(p);
        setSettings(st);
        const init: Record<string, string> = {};
        for (const row of st) init[row.key] = row.value || '';
        setSettingsEdits(init);
      } else if (mod === 'system') {
        setSysData(await adminFetch('/admin/system'));
      } else if (mod === 'audit') {
        setAuditLogs(
          await adminFetch<any[]>(`/admin/audit-logs?search=${encodeURIComponent(auditSearch)}`),
        );
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to load module data.');
    }
  };

  useEffect(() => {
    if (authReady) void loadModule(activeMod);
  }, [authReady, activeMod]);

  const openTenantDrawer = async (orgId: string) => {
    const detail = await adminFetch<any>(`/admin/organizations/${orgId}`);
    setDrawerOrg(detail);
    setDrawerForm({
      planId: detail.planId,
      planExpiresAt: detail.planExpiresAt ? detail.planExpiresAt.slice(0, 10) : '',
      commissionOverridePercent:
        detail.commissionOverridePercent !== null && detail.commissionOverridePercent !== undefined
          ? String(detail.commissionOverridePercent)
          : '',
      isSuspended: detail.isSuspended,
      suspendedReason: detail.suspendedReason || '',
    });
  };

  const saveTenantDrawer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerOrg) return;
    try {
      await adminFetch(`/admin/organizations/${drawerOrg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          planId: drawerForm.planId,
          planExpiresAt: drawerForm.planExpiresAt ? new Date(drawerForm.planExpiresAt).toISOString() : null,
          commissionOverridePercent:
            drawerForm.commissionOverridePercent === ''
              ? null
              : Number(drawerForm.commissionOverridePercent),
          isSuspended: drawerForm.isSuspended,
          suspendedReason: drawerForm.suspendedReason || null,
        }),
      });
      notify('ok', `Updated organization ${drawerOrg.name}.`);
      setDrawerOrg(null);
      await loadModule('orgs');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleLogout = async () => {
    await adminFetch('/auth/logout', { method: 'POST' }, false).catch(() => {});
    clearAdminTokens();
    window.location.href = '/admin/login';
  };

  if (!authReady) {
    return <BotDeckLoader fullscreen label="Opening BotDeck Control Plane..." />;
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200">
      {/* Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white/85 backdrop-blur-2xl dark:border-slate-800 dark:bg-slate-900/90 lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-slate-200 px-5 dark:border-slate-800">
          <BrandLogo size={30} subtitle="Super Admin" />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveMod(m.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-colors duration-200 ${
                activeMod === m.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <m.icon className="h-4 w-4 shrink-0" />
              {m.label}
            </button>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-xs dark:border-slate-800">
          <p className="font-semibold flex items-center gap-1.5 text-indigo-600 dark:text-cyan-400">
            <ShieldAlert className="h-3.5 w-3.5" /> Emperor Smart Solutions
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-500">{adminEmail}</p>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold">
              {MODULES.find((m) => m.id === activeMod)?.label}
            </span>
            <button
              type="button"
              onClick={() => loadModule(activeMod)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Refresh Live Data"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2.5">
            <select
              value={activeMod}
              onChange={(e) => setActiveMod(e.target.value as ModuleKey)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs lg:hidden dark:border-slate-700 dark:bg-slate-900"
            >
              {MODULES.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-500/10"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 space-y-6">
          {toast && (
            <div className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-medium ${toast.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
              <span>{toast.text}</span>
              <button onClick={() => setToast(null)}><X className="h-4 w-4" /></button>
            </div>
          )}

          {/* MODULE 1: Executive Command Center */}
          {activeMod === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['SaaS MRR (30d)', formatInr(overview.kpis.saasMrrInr), `Total incl. GST: ${formatInr(overview.kpis.saasBilled30dInr)}`],
                  ['Gross VIP GMV', formatInr(overview.kpis.grossVipGmvInr), `${overview.kpis.activeVipSubscriptions} active VIP subs`],
                  ['Platform Commission', formatInr(overview.kpis.platformCommissionInr), `Creator Net: ${formatInr(overview.kpis.creatorNetEarnedInr)}`],
                  ['Active Bots / Chats', `${overview.kpis.activeBots} / ${overview.kpis.totalChats}`, `${overview.kpis.totalSubscribers.toLocaleString('en-IN')} total subscribers`],
                  ['Organizations', String(overview.kpis.totalOrganizations), `${overview.kpis.suspendedOrganizations} suspended`],
                  ['Live User Sessions', String(overview.kpis.liveSessions), `${overview.kpis.totalUsers} total users`],
                  ['Pending Payouts', formatInr(overview.kpis.pendingPayoutsInr), `${overview.kpis.pendingPayoutsCount} open requests`],
                  ['New Contact Inquiries', String(overview.kpis.newContactInquiries), 'From website /contact'],
                ].map(([label, val, sub]) => (
                  <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className="mt-2 text-2xl font-extrabold">{val}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-bold">Server & API Process Telemetry</h2>
                  <dl className="mt-4 grid grid-cols-2 gap-4 text-xs">
                    <div><dt className="text-slate-500">CPU Cores / Load Avg</dt><dd className="font-mono font-bold mt-0.5">{overview.telemetry.cpuCores} cores • [{overview.telemetry.loadAvg.join(', ')}]</dd></div>
                    <div><dt className="text-slate-500">System RAM Used</dt><dd className="font-mono font-bold mt-0.5">{overview.telemetry.systemRamUsedMb} / {overview.telemetry.systemRamTotalMb} MB</dd></div>
                    <div><dt className="text-slate-500">API Container RSS / Heap</dt><dd className="font-mono font-bold mt-0.5">{overview.telemetry.apiRssMb} MB / {overview.telemetry.apiHeapUsedMb} MB</dd></div>
                    <div><dt className="text-slate-500">API Uptime</dt><dd className="font-mono font-bold mt-0.5">{Math.floor(overview.telemetry.uptimeSec / 60)} min</dd></div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-bold">Transactional Outbox Queue Status</h2>
                  <div className="mt-4 grid grid-cols-5 gap-2 text-center text-xs">
                    {Object.entries(overview.telemetry.queueStats).map(([k, v]) => (
                      <div key={k} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                        <p className="text-[10px] font-semibold text-slate-500">{k}</p>
                        <p className="mt-1 text-lg font-extrabold">{String(v)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 2: Organizations & Tenant Drill-Down Drawer */}
          {activeMod === 'orgs' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold">All Tenant Organizations</h2>
                <div className="flex gap-2">
                  <input
                    placeholder="Search org name or slug..."
                    value={orgSearch}
                    onChange={(e) => setOrgSearch(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button onClick={() => loadModule('orgs')} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">
                    Search
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-4">Organization</th>
                      <th className="py-2 pr-4">Plan / Commission</th>
                      <th className="py-2 pr-4">Usage</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {orgs.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 pr-4">
                          <p className="font-bold">{o.name}</p>
                          <p className="text-[11px] text-slate-500">{o.slug} • {o.billingEmail || '—'}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-semibold">{o.plan.name}</p>
                          <p className="text-[11px] text-slate-500">
                            Fee: {o.commissionOverridePercent ?? o.plan.platformFeePercent}%
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-[11px]">
                          {o._count.bots} bots • {o._count.subscribers} subs • {o._count.users} users
                        </td>
                        <td className="py-3 pr-4">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${o.isSuspended ? 'bg-rose-500/15 text-rose-600' : 'bg-emerald-500/15 text-emerald-600'}`}>
                            {o.isSuspended ? 'SUSPENDED' : 'ACTIVE'}
                          </span>
                        </td>
                        <td className="py-3">
                          <button onClick={() => openTenantDrawer(o.id)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                            Drill-Down
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MODULE 3: Users & Live Sessions */}
          {activeMod === 'users' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-bold">Active Live Sessions ({sessions.length})</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-2 pr-4">User</th>
                        <th className="py-2 pr-4">Workspace</th>
                        <th className="py-2 pr-4">IP / Last Used</th>
                        <th className="py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {sessions.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-4 font-semibold">{s.user.email}</td>
                          <td className="py-2.5 pr-4">{s.user.organization.name}</td>
                          <td className="py-2.5 pr-4 font-mono text-[11px]">{s.ipAddress || '—'} • {new Date(s.lastUsedAt).toLocaleString('en-IN')}</td>
                          <td className="py-2.5">
                            <button
                              onClick={async () => {
                                await adminFetch(`/admin/sessions/${s.id}/revoke`, { method: 'POST' });
                                notify('ok', `Session revoked for ${s.user.email}.`);
                                await loadModule('users');
                              }}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                            >
                              Force Logout
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-bold">All Registered Users ({users.length})</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-2 pr-4">User</th>
                        <th className="py-2 pr-4">Workspace / Role</th>
                        <th className="py-2 pr-4">Flags</th>
                        <th className="py-2">Governance Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 pr-4">
                            <p className="font-bold">{u.fullName}</p>
                            <p className="text-slate-500">{u.email}</p>
                          </td>
                          <td className="py-3 pr-4">{u.organization.name} ({u.role})</td>
                          <td className="py-3 pr-4">
                            {u.isSuperAdmin && <span className="mr-1 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-cyan-300">SUPER_ADMIN</span>}
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${u.isActive ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'}`}>
                              {u.isActive ? 'ACTIVE' : 'DISABLED'}
                            </span>
                          </td>
                          <td className="py-3 flex flex-wrap gap-1.5">
                            <button
                              onClick={async () => {
                                await adminFetch(`/admin/users/${u.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ isSuperAdmin: !u.isSuperAdmin }),
                                });
                                notify('ok', `Updated Super Admin role for ${u.email}.`);
                                await loadModule('users');
                              }}
                              className="rounded border border-slate-300 px-2 py-1 text-[11px] dark:border-slate-700"
                            >
                              {u.isSuperAdmin ? 'Revoke SA' : 'Grant SA'}
                            </button>
                            <button
                              onClick={async () => {
                                const pwd = prompt(`Enter new password (min 8 chars) for ${u.email}:`);
                                if (!pwd || pwd.length < 8) return;
                                await adminFetch(`/admin/users/${u.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ newPassword: pwd }),
                                });
                                notify('ok', `Password reset & sessions revoked for ${u.email}.`);
                              }}
                              className="rounded border border-slate-300 px-2 py-1 text-[11px] dark:border-slate-700"
                            >
                              Reset Pwd
                            </button>
                            <button
                              onClick={async () => {
                                await adminFetch(`/admin/users/${u.id}/revoke-all-sessions`, { method: 'POST' });
                                notify('ok', `Revoked all sessions for ${u.email}.`);
                                await loadModule('users');
                              }}
                              className="rounded bg-rose-600 px-2 py-1 text-[11px] text-white"
                            >
                              Kill Sessions
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 4: Global Bots & Channels Monitor */}
          {activeMod === 'bots' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-bold">Global Connected Bots ({globalBots.bots.length})</h2>
                {globalBots.bots.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No bots connected across any tenant yet.</p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                        <tr>
                          <th className="py-2 pr-4">Bot</th>
                          <th className="py-2 pr-4">Tenant</th>
                          <th className="py-2 pr-4">Webhook / Stats</th>
                          <th className="py-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {globalBots.bots.map((b) => (
                          <tr key={b.id}>
                            <td className="py-3 pr-4 font-bold">@{b.username}</td>
                            <td className="py-3 pr-4">{b.organization.name}</td>
                            <td className="py-3 pr-4 text-[11px]">
                              {b.webhookStatus} • {b._count.subscribers} subs • {b._count.chats} chats
                            </td>
                            <td className="py-3 flex gap-2">
                              <button
                                onClick={async () => {
                                  await adminFetch(`/admin/bots/${b.id}/toggle`, { method: 'POST' });
                                  await loadModule('bots');
                                }}
                                className="rounded border border-slate-300 px-2 py-1 text-[11px] dark:border-slate-700"
                              >
                                {b.isActive ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                onClick={async () => {
                                  await adminFetch(`/admin/bots/${b.id}/resync-webhook`, { method: 'POST' });
                                  notify('ok', `Webhook resynced for @${b.username}`);
                                  await loadModule('bots');
                                }}
                                className="rounded bg-blue-600 px-2 py-1 text-[11px] text-white"
                              >
                                Resync
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-bold">Tracked Channels & Supergroups ({globalBots.chats.length})</h2>
                {globalBots.chats.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No channels or supergroups registered yet.</p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                    {globalBots.chats.map((c) => (
                      <div key={c.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-bold">{c.title} ({c.type})</p>
                          <p className="text-slate-500">{c.organization.name} • @{c.bot.username}</p>
                        </div>
                        <span className="font-mono text-[11px]">{c.memberCount} members</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODULE 5: VIP Subscriptions & Creator Payout Ledger */}
          {activeMod === 'vip' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-bold">Creator Payout Ledger ({globalVip.payouts.length})</h2>
                {globalVip.payouts.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No creator payout requests yet.</p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                        <tr>
                          <th className="py-2 pr-4">Creator Org</th>
                          <th className="py-2 pr-4">Amount</th>
                          <th className="py-2 pr-4">Bank / UPI</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2">Settle</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {globalVip.payouts.map((p) => (
                          <tr key={p.id}>
                            <td className="py-3 pr-4 font-bold">{p.organization.name}</td>
                            <td className="py-3 pr-4 font-extrabold">{formatInr(p.amountInr)}</td>
                            <td className="py-3 pr-4 font-mono text-[11px]">
                              {p.bankDetails?.accountHolder} • {p.bankDetails?.upiId || `${p.bankDetails?.accountNumber}/${p.bankDetails?.ifsc}`}
                            </td>
                            <td className="py-3 pr-4">{p.status} {p.payoutReference ? `(${p.payoutReference})` : ''}</td>
                            <td className="py-3 flex gap-1.5">
                              {p.status !== 'PAID' && (
                                <button
                                  onClick={async () => {
                                    const ref = prompt('Enter Bank UTR / Transaction Reference:');
                                    if (!ref) return;
                                    await adminFetch(`/admin/payouts/${p.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ status: 'PAID', payoutReference: ref }),
                                    });
                                    notify('ok', 'Payout marked PAID.');
                                    await loadModule('vip');
                                  }}
                                  className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                                >
                                  Mark Paid
                                </button>
                              )}
                              {p.status === 'REQUESTED' && (
                                <button
                                  onClick={async () => {
                                    const note = prompt('Rejection reason:') || 'Rejected by admin';
                                    await adminFetch(`/admin/payouts/${p.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ status: 'REJECTED', adminNotes: note }),
                                    });
                                    await loadModule('vip');
                                  }}
                                  className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                                >
                                  Reject
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-bold">Global VIP Subscriptions ({globalVip.subscriptions.length})</h2>
                {globalVip.subscriptions.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No VIP subscriptions recorded yet.</p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                    {globalVip.subscriptions.map((s) => (
                      <div key={s.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-bold">{s.buyerName} — {s.vipPlan.name}</p>
                          <p className="text-slate-500">{s.organization.name} • {s.paymentMode} • {s.status}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">{formatInr(s.grossAmountInr)}</p>
                          <p className="text-[11px] text-emerald-600">Fee: {formatInr(s.platformFeeInr)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODULE 6: SaaS Plans, Commission Rates & Razorpay Keys */}
          {activeMod === 'plans' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-bold">SaaS Plans & Platform Commission Rates</h2>
                <div className="mt-4 grid gap-4 lg:grid-cols-3">
                  {plans.map((p) => (
                    <div key={p.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-sm">{p.name} ({p.code})</p>
                        <span className="font-extrabold text-blue-600 dark:text-cyan-400">{formatInr(p.priceInr)}</span>
                      </div>
                      <p className="text-slate-500">
                        Max Bots: {p.maxBots} • Subs: {p.maxSubscribers.toLocaleString('en-IN')} • VIP Fee: {p.platformFeePercent}%
                      </p>
                      <button
                        onClick={async () => {
                          const newPrice = prompt(`New monthly price INR for ${p.name}:`, String(p.priceInr));
                          const newFee = prompt(`New Platform VIP Commission % for ${p.name}:`, String(p.platformFeePercent));
                          if (newPrice === null || newFee === null) return;
                          await adminFetch(`/admin/plans/${p.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({
                              priceInr: Number(newPrice),
                              platformFeePercent: Number(newFee),
                            }),
                          });
                          notify('ok', `Updated ${p.name} pricing & commission.`);
                          await loadModule('plans');
                        }}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        Edit Price / Commission
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const items = Object.entries(settingsEdits).map(([key, value]) => ({ key, value }));
                  await adminFetch('/admin/settings', {
                    method: 'PUT',
                    body: JSON.stringify({ items }),
                  });
                  notify('ok', 'Platform settings & encrypted Razorpay keys saved.');
                  await loadModule('plans');
                }}
                className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4"
              >
                <h2 className="text-base font-bold">Platform System Settings & Razorpay Credentials</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {settings.map((s) => (
                    <div key={s.key}>
                      <label className="block text-xs font-semibold">
                        {s.key}{' '}
                        {s.isSecret && (
                          <span className="ml-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                            ({s.isConfigured ? 'Encrypted secret stored — leave blank to keep' : 'Not configured'})
                          </span>
                        )}
                      </label>
                      <p className="text-[11px] text-slate-500">{s.description}</p>
                      <input
                        type={s.isSecret ? 'password' : 'text'}
                        placeholder={s.isSecret ? 'Enter new secret to encrypt via AES-256-GCM...' : ''}
                        value={settingsEdits[s.key] ?? ''}
                        onChange={(e) => setSettingsEdits({ ...settingsEdits, [s.key]: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  ))}
                </div>
                <button type="submit" className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500">
                  Save Live Platform Settings
                </button>
              </form>
            </div>
          )}

          {/* MODULE 7: Outbox Queue Manager + Contact Inquiries */}
          {activeMod === 'system' && sysData && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold">Transactional Outbox Queue Manager</h2>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        const r = await adminFetch<{ requeued: number }>('/admin/outbox/retry-failed', { method: 'POST' });
                        notify('ok', `Requeued ${r.requeued} failed/dead outbox messages.`);
                        await loadModule('system');
                      }}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Retry Failed/Dead
                    </button>
                    <button
                      onClick={async () => {
                        const r = await adminFetch<{ deleted: number }>('/admin/outbox/purge-dead', { method: 'POST' });
                        notify('ok', `Purged ${r.deleted} dead outbox messages.`);
                        await loadModule('system');
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Purge Dead
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-2 text-center text-xs">
                  {Object.entries(sysData.queueStats).map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      <p className="text-[10px] text-slate-500">{k}</p>
                      <p className="mt-1 text-lg font-extrabold">{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-bold">Website Contact Inquiries ({sysData.inquiries.length})</h2>
                {sysData.inquiries.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No inquiries submitted on /contact yet.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {sysData.inquiries.map((inq: any) => (
                      <div key={inq.id} className="rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-bold">{inq.subject} — {inq.fullName} ({inq.email})</p>
                            <p className="text-slate-500">{inq.company || 'No company'} • {inq.phone || 'No phone'}</p>
                          </div>
                          <select
                            value={inq.status}
                            onChange={async (e) => {
                              await adminFetch(`/admin/inquiries/${inq.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: e.target.value }),
                              });
                              await loadModule('system');
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value="NEW">NEW</option>
                            <option value="IN_PROGRESS">IN_PROGRESS</option>
                            <option value="RESOLVED">RESOLVED</option>
                            <option value="SPAM">SPAM</option>
                          </select>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-slate-600 dark:text-slate-300">{inq.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODULE 8: Security Audit Logs */}
          {activeMod === 'audit' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold">Security Audit Trail</h2>
                <div className="flex gap-2">
                  <input
                    placeholder="Filter action or email..."
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button onClick={() => loadModule('audit')} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">
                    Filter
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-4">Timestamp</th>
                      <th className="py-2 pr-4">Action</th>
                      <th className="py-2 pr-4">Actor</th>
                      <th className="py-2 pr-4">Resource</th>
                      <th className="py-2">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 font-mono text-[11px]">{new Date(log.createdAt).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 pr-4 font-mono font-bold text-indigo-600 dark:text-cyan-400">{log.action}</td>
                        <td className="py-2.5 pr-4">{log.actorEmail || 'system'}</td>
                        <td className="py-2.5 pr-4">{log.resourceType} {log.resourceId ? `(${log.resourceId.slice(-6)})` : ''}</td>
                        <td className="py-2.5 font-mono text-[11px]">{log.ipAddress || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Tenant Drill-Down Slide-Over Drawer */}
      {drawerOrg && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold">{drawerOrg.name}</h2>
                <p className="text-xs text-slate-500">{drawerOrg.slug}</p>
              </div>
              <button onClick={() => setDrawerOrg(null)} className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveTenantDrawer} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold">SaaS Plan Override</label>
                <select
                  value={drawerForm.planId}
                  onChange={(e) => setDrawerForm({ ...drawerForm, planId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({formatInr(p.priceInr)})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold">Plan Expiry Override</label>
                  <input
                    type="date"
                    value={drawerForm.planExpiresAt}
                    onChange={(e) => setDrawerForm({ ...drawerForm, planExpiresAt: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold">VIP Commission % Override</label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Blank = plan default"
                    value={drawerForm.commissionOverridePercent}
                    onChange={(e) => setDrawerForm({ ...drawerForm, commissionOverridePercent: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-semibold text-rose-600">
                <input
                  type="checkbox"
                  checked={drawerForm.isSuspended}
                  onChange={(e) => setDrawerForm({ ...drawerForm, isSuspended: e.target.checked })}
                />
                Suspend Workspace (immediately blocks API, webhooks & workers)
              </label>
              {drawerForm.isSuspended && (
                <input
                  placeholder="Suspension reason shown to tenant..."
                  value={drawerForm.suspendedReason}
                  onChange={(e) => setDrawerForm({ ...drawerForm, suspendedReason: e.target.value })}
                  className="w-full rounded-lg border border-rose-400 bg-white px-3 py-2 dark:bg-slate-950"
                />
              )}
              <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 font-semibold text-white hover:bg-indigo-500">
                Apply Tenant Overrides
              </button>
            </form>

            <div className="border-t border-slate-200 pt-4 text-xs dark:border-slate-800 space-y-3">
              <p className="font-bold">Users ({drawerOrg.users.length})</p>
              {drawerOrg.users.map((u: any) => (
                <div key={u.id} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-950">
                  {u.fullName} ({u.email}) — {u.role}
                </div>
              ))}
              <p className="font-bold pt-2">Connected Bots ({drawerOrg.bots.length})</p>
              {drawerOrg.bots.map((b: any) => (
                <div key={b.id} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-950">
                  @{b.username} • {b.webhookStatus} • {b._count.subscribers} subs
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
