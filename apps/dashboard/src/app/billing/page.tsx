'use client';
import { useEffect, useState } from 'react';
import { Check, Printer, Receipt, Sparkles } from 'lucide-react';
import { PublicSaasPlan } from '@botdeck/shared-types';
import { formatInr } from '@botdeck/validation';
import { DashboardShell } from '@/components/DashboardShell';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface BillingOverview {
  organization: {
    id: string;
    name: string;
    gstin: string | null;
    billingAddress: string | null;
    billingEmail: string | null;
    planExpiresAt: string | null;
    plan: PublicSaasPlan;
  };
  subscriptionState: 'ACTIVE' | 'TRIAL_PENDING' | 'EXPIRED';
  daysRemaining: number | null;
  trialEligible: boolean;
  isTrialActive: boolean;
  usage: {
    bots: number;
    subscribers: number;
    vipPlans: number;
    teamMembers: number;
    broadcastsThisMonth: number;
  };
  plans: PublicSaasPlan[];
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    subtotalInr: number;
    gstRatePercent: number;
    gstAmountInr: number;
    totalInr: number;
    status: string;
    paidAt: string | null;
    createdAt: string;
    plan: { name: string; code: string };
  }>;
}

interface PrintableInvoice {
  invoiceNumber: string;
  subtotalInr: number;
  gstRatePercent: number;
  gstAmountInr: number;
  totalInr: number;
  status: string;
  razorpayPaymentId: string | null;
  periodStart: string;
  periodEnd: string;
  paidAt: string | null;
  plan: { name: string };
  organization: { name: string; gstin: string | null; billingAddress: string | null; billingEmail: string | null };
  seller: { legalEntity: string; product: string; country: string; sacCode: string; supportEmail: string };
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export default function BillingPage() {
  const { refreshUser } = useAuth();
  const [data, setData] = useState<BillingOverview | null>(null);
  const [printable, setPrintable] = useState<PrintableInvoice | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [upgradingCode, setUpgradingCode] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch<BillingOverview>('/billing/overview');
    setData(res);
  };

  useEffect(() => {
    void load().catch(() => {});
  }, []);

  const handleCheckout = async (mode: 'trial' | string) => {
    setUpgradingCode(mode);
    setNotice(null);
    try {
      const ok = await loadRazorpay();
      if (!ok || !window.Razorpay) throw new Error('Razorpay Checkout could not be loaded.');

      const order = await apiFetch<{
        invoiceId: string;
        invoiceNumber: string;
        orderId: string;
        amountPaise: number;
        currency: string;
        razorpayKeyId: string;
        planName: string;
      }>(mode === 'trial' ? '/billing/trial/order' : '/billing/upgrade/order', {
        method: 'POST',
        body: mode === 'trial' ? JSON.stringify({}) : JSON.stringify({ planCode: mode }),
      });

      const rzp = new window.Razorpay({
        key: order.razorpayKeyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'BotDeck — Emperor Smart Solutions',
        description: `${order.planName} (${order.invoiceNumber})`,
        order_id: order.orderId,
        theme: { color: '#2563EB' },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiFetch('/billing/upgrade/verify', {
              method: 'POST',
              body: JSON.stringify({
                invoiceId: order.invoiceId,
                razorpayOrderId: resp.razorpay_order_id,
                razorpayPaymentId: resp.razorpay_payment_id,
                razorpaySignature: resp.razorpay_signature,
              }),
            });
            setNotice({
              type: 'ok',
              text:
                mode === 'trial'
                  ? '7-Day Full-Access Trial activated! Your GST Tax Invoice is ready below.'
                  : `Successfully upgraded to ${order.planName}! GST Invoice issued.`,
            });
            await Promise.all([load(), refreshUser()]);
          } catch (err) {
            setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Verification failed.' });
          } finally {
            setUpgradingCode(null);
          }
        },
        modal: { ondismiss: () => setUpgradingCode(null) },
      });
      rzp.open();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Checkout failed.' });
      setUpgradingCode(null);
    }
  };

  const openInvoice = async (id: string) => {
    const inv = await apiFetch<PrintableInvoice>(`/billing/invoices/${id}`);
    setPrintable(inv);
  };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="no-print">
          <h1 className="text-2xl font-bold">Subscription Billing & GST Tax Invoices</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Upgrade plans via verified Razorpay checkout and print compliant GST tax invoices.
          </p>
        </div>

        {notice && (
          <div className={`no-print rounded-xl border p-4 text-sm ${notice.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
            {notice.text}
          </div>
        )}

        {printable && (
          <div className="rounded-2xl border-2 border-slate-900 bg-white p-8 text-slate-900 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-300 pb-4">
              <div>
                <h2 className="text-xl font-extrabold">{printable.seller.legalEntity}</h2>
                <p className="text-xs text-slate-600">{printable.seller.product} • {printable.seller.country}</p>
                <p className="text-xs text-slate-600">{printable.seller.supportEmail} • SAC: {printable.seller.sacCode}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold uppercase">TAX INVOICE</p>
                <p className="font-mono text-xs">{printable.invoiceNumber}</p>
                <p className="text-xs text-slate-600">Status: {printable.status}</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 text-xs">
              <div>
                <p className="font-bold">Billed To:</p>
                <p>{printable.organization.name}</p>
                {printable.organization.gstin && <p>GSTIN: {printable.organization.gstin}</p>}
                {printable.organization.billingAddress && <p>{printable.organization.billingAddress}</p>}
              </div>
              <div className="text-right">
                <p>Billing Period: {new Date(printable.periodStart).toLocaleDateString('en-IN')} – {new Date(printable.periodEnd).toLocaleDateString('en-IN')}</p>
                {printable.razorpayPaymentId && <p className="font-mono">Payment Ref: {printable.razorpayPaymentId}</p>}
              </div>
            </div>
            <table className="mt-6 w-full text-left text-xs border-t border-b border-slate-300">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="py-2">Description</th>
                  <th className="py-2 text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-2">BotDeck {printable.plan.name} SaaS Subscription (Monthly)</td>
                  <td className="py-2 text-right">{formatInr(printable.subtotalInr)}</td>
                </tr>
                <tr>
                  <td className="py-2">GST ({printable.gstRatePercent}%)</td>
                  <td className="py-2 text-right">{formatInr(printable.gstAmountInr)}</td>
                </tr>
                <tr className="font-bold border-t border-slate-300">
                  <td className="py-2">Total Payable</td>
                  <td className="py-2 text-right">{formatInr(printable.totalInr)}</td>
                </tr>
              </tbody>
            </table>
            <div className="no-print mt-6 flex justify-end gap-3">
              <button onClick={() => setPrintable(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">
                Close
              </button>
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </button>
            </div>
          </div>
        )}

        {data && (
          <div className="no-print space-y-6">
            {/* ₹99 7-Day Full-Access Trial Activation Banner (First-Time Workspaces) */}
            {data.trialEligible && (
              <div className="rounded-2xl border-2 border-sky-500/60 bg-gradient-to-r from-sky-500/15 via-indigo-500/10 to-emerald-500/15 p-6 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="max-w-2xl">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-3 py-0.5 text-[11px] font-bold text-white">
                      <Sparkles className="h-3 w-3" /> Launch Offer • Instant Activation
                    </span>
                    <h2 className="mt-2 text-xl font-extrabold text-slate-950 dark:text-white">
                      Unlock Everything for 7 Full Days — Just ₹99 (incl. GST)
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      Test your live Telegram bot, Paid VIP Channels (0% fee with your own Razorpay + Manual UPI QR Pass), 24/7 AI Sales Closer, Join Funnels, and ₹0 Broadcasts for 7 days. Choose Starter (₹999/mo) or Growth (₹2,499/mo) on Day 8.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={upgradingCode === 'trial'}
                    onClick={() => handleCheckout('trial')}
                    className="rounded-full bg-slate-950 px-7 py-3.5 text-sm font-extrabold text-white shadow-xl hover:bg-slate-800 dark:bg-gradient-to-r dark:from-sky-500 dark:to-emerald-500 dark:text-slate-950 disabled:opacity-60"
                  >
                    {upgradingCode === 'trial' ? 'Opening UPI Checkout...' : 'Pay ₹99 & Start 7-Day Trial →'}
                  </button>
                </div>
              </div>
            )}

            {/* Usage Meters */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold flex items-center gap-2">
                    Current Plan: {data.organization.plan.name}
                    {data.isTrialActive && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        7-Day Trial Active
                      </span>
                    )}
                    {data.subscriptionState === 'EXPIRED' && (
                      <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300">
                        Expired
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {data.subscriptionState === 'TRIAL_PENDING'
                      ? 'Pending activation — start your ₹99 7-day trial or choose a plan below'
                      : data.organization.planExpiresAt
                        ? `${data.subscriptionState === 'EXPIRED' ? 'Expired on' : 'Valid until'} ${new Date(data.organization.planExpiresAt).toLocaleDateString('en-IN')}`
                        : 'Active Workspace Tier'}
                  </p>
                </div>
                <span className="text-lg font-extrabold text-blue-600 dark:text-cyan-400">
                  {formatInr(data.organization.plan.priceInr)} / mo
                </span>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
                {[
                  ['Bots', data.usage.bots, data.organization.plan.maxBots],
                  ['Subscribers', data.usage.subscribers, data.organization.plan.maxSubscribers],
                  ['VIP Plans', data.usage.vipPlans, data.organization.plan.maxVipPlans],
                  ['Team Seats', data.usage.teamMembers, data.organization.plan.maxTeamMembers],
                  ['Broadcasts (Mo)', data.usage.broadcastsThisMonth, data.organization.plan.maxBroadcastsPerMonth],
                ].map(([label, used, max]) => (
                  <div key={String(label)} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                    <p className="text-slate-500">{label}</p>
                    <p className="mt-1 font-bold">
                      {Number(used).toLocaleString('en-IN')} / {Number(max).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Upgrade Plans */}
            <div className="grid gap-6 lg:grid-cols-3">
              {data.plans.map((p) => {
                const isCurrent = p.code === data.organization.plan.code;
                const features = Array.isArray(p.features) ? p.features : [];
                return (
                  <div key={p.id} className={`flex flex-col rounded-2xl border p-6 ${isCurrent ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-500/10' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'}`}>
                    <h3 className="text-lg font-bold">{p.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">{p.description}</p>
                    <p className="mt-4 text-3xl font-extrabold">
                      {formatInr(p.priceInr)} <span className="text-xs font-normal text-slate-500">/mo + 18% GST</span>
                    </p>
                    <ul className="mt-5 flex-1 space-y-2 text-xs">
                      {features.map((f) => (
                        <li key={f} className="flex gap-2">
                          <Check className="h-4 w-4 shrink-0 text-emerald-500" /> {f}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      disabled={upgradingCode === p.code}
                      onClick={() => handleCheckout(p.code)}
                      className="mt-6 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                    >
                      {upgradingCode === p.code ? 'Opening Razorpay...' : isCurrent && data.subscriptionState === 'ACTIVE' && !data.isTrialActive ? 'Renew Plan via Razorpay' : `Activate ${p.name} via Razorpay`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Tax Invoices Table */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Receipt className="h-4 w-4 text-cyan-500" /> GST Tax Invoices
              </h2>
              {data.invoices.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No invoices generated yet.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-2 pr-4">Invoice #</th>
                        <th className="py-2 pr-4">Plan</th>
                        <th className="py-2 pr-4">Total (incl. GST)</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="py-3 pr-4 font-mono font-semibold">{inv.invoiceNumber}</td>
                          <td className="py-3 pr-4">{inv.plan.name}</td>
                          <td className="py-3 pr-4 font-bold">{formatInr(inv.totalInr)}</td>
                          <td className="py-3 pr-4">{inv.status}</td>
                          <td className="py-3">
                            <button onClick={() => openInvoice(inv.id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold dark:border-slate-700">
                              <Printer className="h-3 w-3" /> Tax Invoice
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
        )}
      </div>
    </DashboardShell>
  );
}
