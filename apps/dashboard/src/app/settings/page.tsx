'use client';
import { useEffect, useState } from 'react';
import { Copy, Eye, EyeOff, KeyRound, Plus, Save, Shield, Trash2, Users } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface OrgSettings {
  id: string;
  name: string;
  gstin: string | null;
  billingAddress: string | null;
  billingEmail: string | null;
  useOwnRazorpay: boolean;
  razorpayKeyId: string | null;
  hasRazorpaySecret: boolean;
}
interface TeamMember {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
}
interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [org, setOrg] = useState<OrgSettings | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [newKeyPlain, setNewKeyPlain] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [profileName, setProfileName] = useState('');
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [showRzpSecret, setShowRzpSecret] = useState(false);
  const [orgForm, setOrgForm] = useState({
    name: '',
    gstin: '',
    billingAddress: '',
    billingEmail: '',
    useOwnRazorpay: false,
    razorpayKeyId: '',
    razorpayKeySecret: '',
  });
  const [memberForm, setMemberForm] = useState({ fullName: '', email: '', password: '', role: 'AGENT' });
  const [apiKeyName, setApiKeyName] = useState('');

  const loadAll = async () => {
    const [o, t, k] = await Promise.all([
      apiFetch<OrgSettings>('/settings/organization'),
      apiFetch<TeamMember[]>('/settings/team'),
      apiFetch<ApiKeyItem[]>('/settings/api-keys'),
    ]);
    setOrg(o);
    setTeam(t);
    setKeys(k);
    setOrgForm({
      name: o.name,
      gstin: o.gstin || '',
      billingAddress: o.billingAddress || '',
      billingEmail: o.billingEmail || '',
      useOwnRazorpay: o.useOwnRazorpay,
      razorpayKeyId: o.razorpayKeyId || '',
      razorpayKeySecret: '',
    });
  };

  useEffect(() => {
    if (user) setProfileName(user.fullName);
    void loadAll().catch(() => {});
  }, [user]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/auth/profile', { method: 'PATCH', body: JSON.stringify({ fullName: profileName }) });
    await refreshUser();
    setNotice({ type: 'ok', text: 'Profile updated.' });
  };

  const changePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify(pwdForm) });
      setPwdForm({ currentPassword: '', newPassword: '' });
      setNotice({ type: 'ok', text: 'Password updated and other sessions revoked.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Password change failed.' });
    }
  };

  const saveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/settings/organization', {
        method: 'PATCH',
        body: JSON.stringify({
          name: orgForm.name,
          gstin: orgForm.gstin,
          billingAddress: orgForm.billingAddress,
          billingEmail: orgForm.billingEmail,
          useOwnRazorpay: orgForm.useOwnRazorpay,
          razorpayKeyId: orgForm.razorpayKeyId,
          razorpayKeySecret: orgForm.razorpayKeySecret || undefined,
        }),
      });
      setOrgForm((p) => ({ ...p, razorpayKeySecret: '' }));
      setNotice({ type: 'ok', text: 'Workspace & Razorpay configuration saved.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    }
  };

  const addMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/settings/team', { method: 'POST', body: JSON.stringify(memberForm) });
      setMemberForm({ fullName: '', email: '', password: '', role: 'AGENT' });
      setNotice({ type: 'ok', text: 'Team member added.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Add member failed.' });
    }
  };

  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      const created = await apiFetch<{ plaintextKey: string }>('/settings/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name: apiKeyName }),
      });
      setNewKeyPlain(created.plaintextKey);
      setApiKeyName('');
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Key generation failed.' });
    }
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Workspace Settings, Team & Integrations</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage your profile, GST details, direct Razorpay payouts, team roles, and integration keys.
          </p>
        </div>

        {notice && (
          <div className={`rounded-xl border p-4 text-sm ${notice.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
            {notice.text}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Profile & Password */}
          <div className="space-y-6">
            <form onSubmit={saveProfile} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold">Profile</h2>
              <input required value={profileName} onChange={(e) => setProfileName(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
                <Save className="h-3.5 w-3.5" /> Update Profile
              </button>
            </form>

            <form onSubmit={changePwd} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold flex items-center gap-2"><Shield className="h-4 w-4 text-cyan-500" /> Change Password</h2>
                <button
                  type="button"
                  aria-label={showPwd ? 'Hide passwords' : 'Show passwords'}
                  onClick={() => setShowPwd((s) => !s)}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showPwd ? 'Hide' : 'Show'}
                </button>
              </div>
              <input type={showPwd ? 'text' : 'password'} required placeholder="Current password" value={pwdForm.currentPassword} onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <input type={showPwd ? 'text' : 'password'} required minLength={8} placeholder="New password (min 8 chars)" value={pwdForm.newPassword} onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-cyan-500 dark:text-slate-950">
                Update Password
              </button>
            </form>
          </div>

          {/* Organization & Tenant Razorpay Keys */}
          <form onSubmit={saveOrg} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Organization, GST & Direct Razorpay Keys</h2>
            <input required placeholder="Workspace Name" value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="GSTIN (optional)" value={orgForm.gstin} onChange={(e) => setOrgForm({ ...orgForm, gstin: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <input type="email" placeholder="Billing Email" value={orgForm.billingEmail} onChange={(e) => setOrgForm({ ...orgForm, billingEmail: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <input placeholder="Billing Address" value={orgForm.billingAddress} onChange={(e) => setOrgForm({ ...orgForm, billingAddress: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            <div className="border-t border-slate-200 pt-3 dark:border-slate-800 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input type="checkbox" checked={orgForm.useOwnRazorpay} onChange={(e) => setOrgForm({ ...orgForm, useOwnRazorpay: e.target.checked })} />
                Use Own Razorpay Account for VIP Sales (0% platform commission)
              </label>
              <input placeholder="Razorpay Key ID (rzp_live_...)" value={orgForm.razorpayKeyId} onChange={(e) => setOrgForm({ ...orgForm, razorpayKeyId: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <div className="relative">
                <input
                  type={showRzpSecret ? 'text' : 'password'}
                  placeholder={org?.hasRazorpaySecret ? 'Secret Configured (leave blank to keep)' : 'Razorpay Key Secret (stored securely)'}
                  value={orgForm.razorpayKeySecret}
                  onChange={(e) => setOrgForm({ ...orgForm, razorpayKeySecret: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  aria-label={showRzpSecret ? 'Hide Razorpay secret' : 'Show Razorpay secret'}
                  onClick={() => setShowRzpSecret((s) => !s)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showRzpSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
              <Save className="h-3.5 w-3.5" /> Save Workspace Settings
            </button>
          </form>
        </div>

        {/* Team Members & Developer API Keys */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2"><Users className="h-4 w-4 text-blue-500" /> Team Members & Roles</h2>
            <form onSubmit={addMember} className="grid gap-2 sm:grid-cols-2">
              <input required placeholder="Full Name" value={memberForm.fullName} onChange={(e) => setMemberForm({ ...memberForm, fullName: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
              <input type="email" required placeholder="Email" value={memberForm.email} onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
              <input type="password" required minLength={8} placeholder="Temp Password (8+ chars)" value={memberForm.password} onChange={(e) => setMemberForm({ ...memberForm, password: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
              <div className="flex gap-2">
                <select value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })} className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                  <option value="AGENT">AGENT</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="OWNER">OWNER</option>
                </select>
                <button type="submit" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {team.map((m) => (
                <div key={m.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-semibold">{m.fullName} <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">{m.role}</span></p>
                    <p className="text-slate-500">{m.email}</p>
                  </div>
                  {m.id !== user?.id && (
                    <button onClick={async () => { await apiFetch(`/settings/team/${m.id}`, { method: 'DELETE' }); await loadAll(); }} className="text-rose-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2"><KeyRound className="h-4 w-4 text-emerald-500" /> Integration Keys (bdk_live_)</h2>
            <form onSubmit={createKey} className="flex gap-2">
              <input required placeholder="Key label (e.g. CRM Webhook Sync)" value={apiKeyName} onChange={(e) => setApiKeyName(e.target.value)} className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
              <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500">
                Generate Key
              </button>
            </form>
            {newKeyPlain && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
                <p className="font-bold text-emerald-700 dark:text-emerald-300">Copy this key now — for your security it will not be shown again:</p>
                <div className="mt-2 flex items-center justify-between gap-2 rounded bg-slate-950 p-2 font-mono text-[11px] text-cyan-300">
                  <span className="break-all">{newKeyPlain}</span>
                  <button type="button" onClick={() => void navigator.clipboard.writeText(newKeyPlain)} className="shrink-0">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {keys.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">No active API keys generated.</p>
              ) : (
                keys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-semibold">{k.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{k.keyPrefix}••••••••</p>
                    </div>
                    <button onClick={async () => { await apiFetch(`/settings/api-keys/${k.id}`, { method: 'DELETE' }); await loadAll(); }} className="text-rose-500">
                      Revoke
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
