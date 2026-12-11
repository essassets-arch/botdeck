export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="glass-tile-strong rounded-[30px] p-8 sm:p-10">
        <h1 className="text-3xl font-extrabold text-slate-950">Privacy Policy</h1>
        <p className="mt-2 text-sm text-slate-500">
          Effective Date: 2026 • Legal Entity: Emperor Smart Solutions (India)
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="text-lg font-bold text-slate-950">1. Data We Process</h2>
            <p className="mt-2">
              BotDeck processes workspace account details, billing records, connected Telegram bot
              metadata, and subscriber interactions authorized by workspace owners through the
              official Telegram Bot API and Telegram Business API.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-950">2. Security & Encryption</h2>
            <p className="mt-2">
              Sensitive credentials including Telegram bot tokens, webhook secrets, AI API keys,
              and payment keys are encrypted at rest with AES-256-GCM. Passwords use salted scrypt
              hashing, and developer API keys and refresh tokens are stored strictly as SHA-256 hashes.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-950">3. Payments & Razorpay</h2>
            <p className="mt-2">
              UPI, card, and net-banking details are processed securely by Razorpay Software Pvt.
              Ltd. BotDeck never stores raw card numbers, CVV codes, or banking PINs.
            </p>
          </section>

          <section id="data-deletion" className="scroll-mt-24 rounded-2xl border border-sky-200 bg-sky-50/70 p-6">
            <h2 className="text-lg font-bold text-sky-900">4. Data Deletion Instructions (#data-deletion)</h2>
            <p className="mt-2 text-slate-700">
              Workspace owners and end-users can delete their data at any time:
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              <li>
                <strong>Instant Bot Removal:</strong> Inside Dashboard → Bots & Channels, clicking{' '}
                <em>Disconnect</em> immediately removes the webhook and deletes the stored bot
                token and associated conversation/subscriber data.
              </li>
              <li>
                <strong>Full Account / Subscriber Erasure:</strong> Email{' '}
                <a href="mailto:support@emperorsmartsolutions.com" className="font-semibold text-sky-700 underline">
                  support@emperorsmartsolutions.com
                </a>{' '}
                with subject <code>Data Deletion Request — BotDeck</code>. Verified requests are
                fulfilled within 7 business days (excluding statutory GST invoice records).
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
