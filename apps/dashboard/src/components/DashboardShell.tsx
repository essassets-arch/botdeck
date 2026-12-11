'use client';
import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Bot,
  Crown,
  UserPlus,
  Workflow,
  Sparkles,
  Inbox,
  Send,
  Receipt,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  CheckCheck,
  ShieldAlert,
} from 'lucide-react';
import { BotDeckLoader, BrandLogo, ThemeToggle } from '@botdeck/ui';
import { useAuth } from '@/lib/auth';
import { apiFetch } from '@/lib/api';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

const NAV = [
  { href: '/', label: 'Home', icon: LayoutDashboard },
  { href: '/bots', label: 'Telegram Bots', icon: Bot },
  { href: '/vip', label: 'Paid VIP Passes', icon: Crown },
  { href: '/join-funnels', label: 'Join Funnels', icon: UserPlus },
  { href: '/automations', label: 'Flows & Shield', icon: Workflow },
  { href: '/ai-agent', label: 'AI Sales Agent', icon: Sparkles },
  { href: '/inbox', label: 'Team Inbox', icon: Inbox },
  { href: '/campaigns', label: 'Broadcasts', icon: Send },
  { href: '/billing', label: 'Billing & GST', icon: Receipt },
  { href: '/settings', label: 'Settings & API', icon: Settings },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);

  React.useEffect(() => {
    if (!loading && !user) {
      window.location.href = '/dashboard/login';
    }
  }, [loading, user]);

  const loadNotifications = React.useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<NotificationItem[]>('/settings/notifications');
      setNotifications(data);
    } catch {
      // ignore
    }
  }, [user]);

  React.useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllRead = async () => {
    await apiFetch('/settings/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  if (loading || !user) {
    return <BotDeckLoader fullscreen label="Opening your BotDeck workspace..." />;
  }

  return (
    <div className="flex min-h-screen text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Desktop Fixed Frosted Glass Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-white/80 bg-white/80 backdrop-blur-2xl dark:border-slate-800/90 dark:bg-slate-900/90 lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex transition-colors duration-200">
        <div className="flex h-16 shrink-0 items-center border-b border-slate-200/70 px-5 dark:border-slate-800">
          <Link href="/">
            <BrandLogo size={30} subtitle="Workspace" />
          </Link>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/' || pathname === '/dashboard'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold transition-all duration-200 ${
                  active
                    ? 'bg-slate-950 text-white shadow-md shadow-slate-900/15 dark:bg-gradient-to-r dark:from-sky-500 dark:to-indigo-500'
                    : 'text-slate-600 hover:bg-white/90 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                }`}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200/70 p-4 dark:border-slate-800">
          <div className="rounded-2xl border border-slate-200/70 bg-white/80 p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-800/70">
            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
              {user.organizationName}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {user.planName} Plan • {user.role}
            </p>
            {user.isSuperAdmin && (
              <a
                href="/admin"
                className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-700 dark:text-cyan-400 hover:underline"
              >
                <ShieldAlert className="h-3.5 w-3.5" /> Open Super Admin
              </a>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="relative flex w-64 flex-col bg-white/95 backdrop-blur-xl dark:bg-slate-900 shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
              <BrandLogo size={28} />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV.map((item) => {
                const active =
                  item.href === '/'
                    ? pathname === '/' || pathname === '/dashboard'
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold ${
                      active
                        ? 'bg-slate-950 text-white dark:bg-sky-600'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/80 bg-white/75 px-4 backdrop-blur-2xl dark:border-slate-800/90 dark:bg-slate-900/80 sm:px-6 transition-colors duration-200">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                {user.organizationName}
              </span>
              <span className="rounded-full bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                {user.planName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Live Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  if (!notifOpen) void loadNotifications();
                }}
                aria-label="Notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/90 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors duration-200"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-3xl border border-white/90 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900 z-50">
                  <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Workspace Alerts
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-cyan-400 hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" /> Mark read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        All caught up! New VIP sales, join requests, and AI handoffs appear here in real time.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 text-xs ${
                            n.isRead ? '' : 'bg-sky-50/70 dark:bg-sky-500/10'
                          }`}
                        >
                          <p className="font-bold text-slate-900 dark:text-white">{n.title}</p>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-400">{n.body}</p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {new Date(n.createdAt).toLocaleString('en-IN')}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <ThemeToggle />

            <div className="hidden border-l border-slate-200/80 pl-3 dark:border-slate-800 sm:block">
              <p className="text-xs font-bold text-slate-900 dark:text-white">{user.fullName}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>

            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/90 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 transition-colors duration-200"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {!user.isSuperAdmin &&
            user.subscriptionState === 'ACTIVE' &&
            user.daysRemaining !== null &&
            user.daysRemaining <= 7 && (
              <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs">
                <span className="font-semibold text-amber-800 dark:text-amber-200">
                  Your {user.planName} access has {user.daysRemaining}{' '}
                  {user.daysRemaining === 1 ? 'day' : 'days'} remaining. Pick a monthly plan anytime to stay uninterrupted.
                </span>
                <Link
                  href="/billing"
                  className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-amber-400"
                >
                  Choose Monthly Plan
                </Link>
              </div>
            )}

          {!user.isSuperAdmin &&
          (user.subscriptionState === 'TRIAL_PENDING' || user.subscriptionState === 'EXPIRED') &&
          !pathname.startsWith('/billing') &&
          !pathname.startsWith('/settings') ? (
            <div className="mx-auto my-8 max-w-xl rounded-[28px] border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-slate-800 dark:bg-slate-900">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3.5 py-1 text-xs font-bold text-sky-700 dark:text-cyan-300">
                {user.subscriptionState === 'TRIAL_PENDING'
                  ? '7-Day Full-Access Launch Trial'
                  : 'Subscription Renewal Required'}
              </span>
              <h2 className="mt-4 text-2xl font-extrabold text-slate-950 dark:text-white">
                {user.subscriptionState === 'TRIAL_PENDING'
                  ? 'Activate Your Workspace for ₹99'
                  : 'Your BotDeck Access Has Ended'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {user.subscriptionState === 'TRIAL_PENDING'
                  ? 'Unlock every Growth feature for 7 full days — Paid VIP Channels (0% fee with Own Razorpay), Manual QR VIP Passes, 24/7 AI Sales Closer, Join Funnels, and ₹0 Broadcasts — for just ₹99 (incl. GST) via UPI.'
                  : 'Your trial or monthly billing period has expired and live automations are paused. Renew on Starter (₹999/mo), Growth (₹2,499/mo), or Enterprise (₹7,999/mo) to resume immediately.'}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href="/billing"
                  className="inline-flex items-center justify-center rounded-full bg-blue-600 px-7 py-3 text-sm font-bold text-white shadow-lg hover:bg-blue-500"
                >
                  {user.subscriptionState === 'TRIAL_PENDING'
                    ? 'Activate 7-Day Trial — ₹99 →'
                    : 'Renew Plan in Billing →'}
                </Link>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
