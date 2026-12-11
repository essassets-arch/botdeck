'use client';
import { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { CheckCircle2, ExternalLink, Loader2, Lock, ShieldCheck, Users } from 'lucide-react';
import { formatInr } from '@botdeck/validation';

interface PublicVipPlan {
  id: string;
  slug: string;
  name: string;
  description: string;
  benefits: string[];
  billingCycle: string;
  durationDays: number | null;
  priceInr: number;
  currency: string;
  creatorName: string;
  botUsername: string;
  chatTitle: string;
  chatType: string;
  memberCount: number;
}

interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function HostedVipCheckoutInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const planSlug = String(params.planSlug || '');

  const [plan, setPlan] = useState<PublicVipPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    buyerName: '',
    buyerEmail: '',
    buyerPhone: '',
    telegramUserId: searchParams.get('tg_user_id') || '',
    telegramUsername: searchParams.get('tg_username') || '',
  });
  const [paying, setPaying] = useState(false);
  const [activated, setActivated] = useState<{
    inviteLink: string;
    chatTitle: string;
    expiresAt: string | null;
  } | null>(null);

  useEffect(() => {
    if (!planSlug) return;
    fetch(`/api/v1/vip/public/${encodeURIComponent(planSlug)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'VIP Plan not found.');
        return data as PublicVipPlan;
      })
      .then((data) => setPlan(data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load plan.'))
      .finally(() => setLoading(false));
  }, [planSlug]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    setPaying(true);
    setError(null);

    try {
      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK. Check your internet connection.');
      }

      const orderRes = await fetch(`/api/v1/vip/public/${encodeURIComponent(plan.slug)}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok) {
        throw new Error(
          Array.isArray(orderData.message)
            ? orderData.message[0]
            : orderData.message || 'Could not initialize payment order.',
        );
      }

      const rzp = new window.Razorpay({
        key: orderData.razorpayKeyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: orderData.creatorName,
        description: `${orderData.planName} — VIP Telegram Access`,
        order_id: orderData.orderId,
        prefill: {
          name: form.buyerName,
          email: form.buyerEmail,
          contact: form.buyerPhone,
        },
        theme: { color: '#0F172A' },
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            const verifyRes = await fetch('/api/v1/vip/public/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                subscriptionId: orderData.subscriptionId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok) {
              throw new Error(verifyData.message || 'Payment verification failed.');
            }
            setActivated({
              inviteLink: verifyData.inviteLink,
              chatTitle: verifyData.chatTitle,
              expiresAt: verifyData.expiresAt ?? null,
            });
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Verification error.');
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-2 text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-sky-600" /> Loading VIP pass...
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center">
        <div className="glass-tile-strong rounded-[28px] p-8">
          <h1 className="text-2xl font-extrabold text-slate-950">VIP Pass Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{error || 'This checkout link is invalid or inactive.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <div className="glass-tile-strong rounded-[30px] p-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-700">
              <Lock className="h-3.5 w-3.5" /> Private Telegram {plan.chatType}
            </span>
            <h1 className="mt-4 text-2xl font-extrabold text-slate-950">{plan.name}</h1>
            <p className="mt-1 text-xs text-slate-500">
              Hosted by <strong className="text-slate-800">{plan.creatorName}</strong> •{' '}
              <strong className="text-slate-800">{plan.chatTitle}</strong>
            </p>
            <div className="mt-5 flex items-baseline gap-2 border-y border-slate-200/80 py-4">
              <span className="text-4xl font-extrabold text-slate-950">{formatInr(plan.priceInr)}</span>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                / {plan.billingCycle.replace('_', ' ')}
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">{plan.description}</p>

            {plan.benefits.length > 0 && (
              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                {plan.benefits.map((b) => (
                  <li key={b} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-6 flex items-center gap-4 border-t border-slate-200/80 pt-4 text-xs font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-sky-600" /> {plan.memberCount} members
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Verified Razorpay
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3">
          <div className="glass-tile-strong rounded-[30px] p-7 sm:p-8">
            {activated ? (
              <div className="py-6 text-center">
                <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
                <h2 className="mt-4 text-2xl font-extrabold text-slate-950">You&apos;re In! VIP Access Unlocked</h2>
                <p className="mt-2 text-sm text-slate-600">
                  Tap your private 1-person Telegram invite link below to join{' '}
                  <strong>{activated.chatTitle}</strong> (expires in 48 hours):
                </p>

                <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                  <p className="break-all font-mono text-xs text-emerald-900">
                    {activated.inviteLink}
                  </p>
                  <a
                    href={activated.inviteLink}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-500"
                  >
                    Join Private Channel Now <ExternalLink className="h-4 w-4" />
                  </a>
                </div>

                {activated.expiresAt && (
                  <p className="mt-4 text-xs text-slate-500">
                    Access valid until {new Date(activated.expiresAt).toLocaleDateString('en-IN')}.
                    You&apos;ll receive friendly Telegram reminders before expiry.
                  </p>
                )}
              </div>
            ) : (
              <form onSubmit={handleCheckout} className="space-y-4">
                <h2 className="text-lg font-extrabold text-slate-950">Unlock Instant VIP Access</h2>
                <p className="text-xs text-slate-600">
                  Pay securely via UPI, Cards, or NetBanking. Your unique private Telegram invite
                  appears instantly on screen and via @{plan.botUsername}.
                </p>

                {error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                    {error}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="vip-buyer-name" className="block text-xs font-bold text-slate-700">Full Name *</label>
                    <input
                      id="vip-buyer-name"
                      name="buyerName"
                      autoComplete="name"
                      required
                      minLength={2}
                      value={form.buyerName}
                      onChange={(e) => setForm({ ...form, buyerName: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="vip-buyer-email" className="block text-xs font-bold text-slate-700">Email Address *</label>
                    <input
                      id="vip-buyer-email"
                      name="buyerEmail"
                      type="email"
                      autoComplete="email"
                      required
                      value={form.buyerEmail}
                      onChange={(e) => setForm({ ...form, buyerEmail: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="vip-buyer-phone" className="block text-xs font-bold text-slate-700">Phone Number</label>
                    <input
                      id="vip-buyer-phone"
                      name="buyerPhone"
                      autoComplete="tel"
                      value={form.buyerPhone}
                      onChange={(e) => setForm({ ...form, buyerPhone: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="vip-telegram-username" className="block text-xs font-bold text-slate-700">
                      Telegram Username (optional)
                    </label>
                    <input
                      id="vip-telegram-username"
                      name="telegramUsername"
                      placeholder="@yourhandle"
                      value={form.telegramUsername}
                      onChange={(e) => setForm({ ...form, telegramUsername: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>

                {form.telegramUserId && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
                    Telegram account linked — your private invite link will also arrive automatically in DM!
                  </div>
                )}

                <button
                  type="submit"
                  disabled={paying}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white shadow-lg hover:bg-slate-800 disabled:opacity-60"
                >
                  {paying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Opening Razorpay Checkout...
                    </>
                  ) : (
                    <>Pay {formatInr(plan.priceInr)} & Get Instant Invite</>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HostedVipCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center gap-2 text-slate-500">
          Loading checkout...
        </div>
      }
    >
      <HostedVipCheckoutInner />
    </Suspense>
  );
}
