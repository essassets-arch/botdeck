export default function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="glass-tile-strong rounded-[30px] p-8 sm:p-10">
        <h1 className="text-3xl font-extrabold text-slate-950">Terms of Service</h1>
        <p className="mt-2 text-sm text-slate-500">
          Legal Entity: Emperor Smart Solutions (India) • Contact: support@emperorsmartsolutions.com
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="text-lg font-bold text-slate-950">1. Official Telegram Usage</h2>
            <p className="mt-2">
              By using BotDeck, you agree to comply with Telegram&apos;s official Bot API Terms of
              Service and applicable Indian laws. Unsolicited spam, fraud, or unlawful content is
              prohibited and may result in workspace suspension.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-950">2. Paid VIP Channels & Creator Payouts</h2>
            <p className="mt-2">
              Creators using Platform Razorpay Checkout authorize Emperor Smart Solutions to collect
              VIP membership payments, deduct the applicable plan commission rate, and settle net
              balances to their bank or UPI account upon request. Creators are responsible for the
              content and delivery of their private Telegram channels and groups.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-950">3. SaaS Plans & GST Billing</h2>
            <p className="mt-2">
              BotDeck subscriptions are billed monthly in INR plus 18% GST with downloadable GST
              tax invoices (SAC 998314).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-950">4. Independence Notice</h2>
            <p className="mt-2">
              BotDeck is an independent product by Emperor Smart Solutions and is not affiliated
              with, endorsed by, or officially connected to Telegram FZ-LLC.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
