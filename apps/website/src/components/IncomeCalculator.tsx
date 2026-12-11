'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { formatInr } from '@botdeck/validation';

export function IncomeCalculator() {
  const [members, setMembers] = useState(250);
  const [price, setPrice] = useState(999);

  const monthlyIncome = members * price;
  const yearlyIncome = monthlyIncome * 12;
  // Rough WhatsApp marketing conversation savings for 4 monthly broadcasts to same audience (~₹0.85/msg)
  const whatsappSavedMonthly = Math.round(members * 4 * 0.85);

  return (
    <section id="calculator" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.55 }}
        className="glass-tile-strong overflow-hidden rounded-[32px] p-7 sm:p-10"
      >
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" /> Interactive VIP Revenue Estimator
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
                See what your Telegram community can earn every month
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Move the sliders to match your target audience. BotDeck automates checkout, private
                invites, reminders, and renewals so you never chase a member manually.
              </p>
            </div>

            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between text-sm">
                  <label className="font-bold text-slate-800">Paying VIP Members</label>
                  <span className="rounded-full bg-sky-50 px-3 py-0.5 font-extrabold text-sky-700">
                    {members.toLocaleString('en-IN')} members
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={2500}
                  step={25}
                  value={members}
                  onChange={(e) => setMembers(Number(e.target.value))}
                  className="mt-2.5 h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-sky-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-sm">
                  <label className="font-bold text-slate-800">Monthly VIP Subscription Price</label>
                  <span className="rounded-full bg-emerald-50 px-3 py-0.5 font-extrabold text-emerald-700">
                    {formatInr(price)} / mo
                  </span>
                </div>
                <input
                  type="range"
                  min={199}
                  max={4999}
                  step={100}
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  className="mt-2.5 h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-emerald-600"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-[26px] bg-slate-950 p-7 text-white shadow-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Estimated Monthly VIP Revenue
              </p>
              <p className="mt-2 text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
                {formatInr(monthlyIncome)}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-5 text-xs">
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-slate-400">Annual Potential</p>
                  <p className="mt-1 text-base font-extrabold text-emerald-400">
                    {formatInr(yearlyIncome)}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-slate-400">Broadcast Fees</p>
                  <p className="mt-1 text-base font-extrabold text-sky-300">
                    ₹0 <span className="text-[10px] font-medium text-slate-400">(saves ~{formatInr(whatsappSavedMonthly)}/mo)</span>
                  </p>
                </div>
              </div>
              <Link
                href="/register"
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 py-3.5 text-sm font-extrabold text-slate-950 transition hover:opacity-95"
              >
                Launch Your Paid Channel Free <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
