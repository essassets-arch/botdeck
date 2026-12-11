'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Loader2, ArrowRight } from 'lucide-react';
import { PublicSaasPlan } from '@botdeck/shared-types';
import { formatInr } from '@botdeck/validation';

export default function PricingPage() {
  const [plans, setPlans] = useState<PublicSaasPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/public/plans')
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load live pricing plans.');
        return res.json();
      })
      .then((data: PublicSaasPlan[]) => setPlans(data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load plans'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <span className="glass-tile inline-block rounded-full px-4 py-1 text-xs font-bold text-sky-700">
          Launch Offer • 7-Day Full-Access Trial for ₹99 (incl. GST)
        </span>
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">
          One flat plan.{' '}
          <span className="font-serif italic font-normal text-emerald-700">₹0 per Telegram message.</span>
        </h1>
        <p className="mt-4 text-base text-slate-600">
          Try every Growth feature for 7 full days for just ₹99 via UPI — then keep 100% of your
          VIP sales with 0% commission using your own Razorpay or Personal UPI QR Pass. Every plan
          includes printable GST Tax Invoices from Emperor Smart Solutions.
        </p>
      </div>

      {loading ? (
        <div className="mt-16 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-sky-600" /> Loading live plans...
        </div>
      ) : error ? (
        <div className="mt-12 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
          {error}
        </div>
      ) : (
        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const highlighted = plan.code === 'growth';
            const features = Array.isArray(plan.features) ? plan.features : [];
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-[30px] p-8 transition hover:-translate-y-1 ${
                  highlighted
                    ? 'bg-slate-950 text-white shadow-2xl shadow-slate-900/20 ring-2 ring-sky-400/50'
                    : 'glass-tile-strong text-slate-900'
                }`}
              >
                {highlighted && (
                  <span className="absolute -top-3.5 right-7 rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 px-3.5 py-1 text-xs font-extrabold text-slate-950 shadow-md">
                    Most Popular
                  </span>
                )}
                <h2 className="text-xl font-extrabold">{plan.name}</h2>
                <p className={`mt-2 min-h-[44px] text-sm ${highlighted ? 'text-slate-300' : 'text-slate-600'}`}>
                  {plan.description}
                </p>
                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight">
                    {formatInr(plan.priceInr)}
                  </span>
                  <span className={`text-xs font-semibold ${highlighted ? 'text-slate-400' : 'text-slate-500'}`}>
                    / month + GST
                  </span>
                </div>
                <p className={`mt-2 text-xs font-semibold ${highlighted ? 'text-emerald-300' : 'text-sky-700'}`}>
                  Platform VIP Fee: {plan.platformFeePercent}% (or 0% with your own Razorpay)
                </p>

                <ul className={`mt-7 flex-1 space-y-3 text-sm ${highlighted ? 'text-slate-200' : 'text-slate-700'}`}>
                  {features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className={`mt-0.5 h-4 w-4 shrink-0 ${highlighted ? 'text-emerald-400' : 'text-emerald-600'}`} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href="/register"
                  className={`mt-8 inline-flex items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold transition ${
                    highlighted
                      ? 'bg-gradient-to-r from-sky-400 to-emerald-400 text-slate-950 hover:opacity-95'
                      : 'bg-slate-950 text-white hover:bg-slate-800'
                  }`}
                >
                  Start 7-Day Trial (₹99) <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
