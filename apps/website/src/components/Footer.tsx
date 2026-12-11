import Link from 'next/link';
import { BotDeckIcon } from '@botdeck/ui';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-slate-200/80 bg-white/65 backdrop-blur-xl">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <BotDeckIcon size={32} />
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                Bot<span className="text-sky-600">Deck</span>
              </span>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-600">
              Turn your Telegram channel and DMs into predictable monthly revenue — automated VIP
              access, instant welcome funnels, ₹0 broadcasts, and a 24/7 AI sales assistant.
            </p>
            <div className="mt-4 space-y-1 text-xs text-slate-500">
              <p>
                Built by <strong className="text-slate-800">Emperor Smart Solutions</strong> (India)
                — part of the Emperor Smart Solutions suite alongside{' '}
                <a
                  href="https://convoza.emperorsmartsolutions.com"
                  className="font-semibold text-sky-700 hover:underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  Convoza
                </a>
                .
              </p>
              <p>
                Support:{' '}
                <a href="mailto:support@emperorsmartsolutions.com" className="font-medium text-sky-700 hover:underline">
                  support@emperorsmartsolutions.com
                </a>{' '}
                • Sales:{' '}
                <a href="mailto:sales@emperorsmartsolutions.com" className="font-medium text-sky-700 hover:underline">
                  sales@emperorsmartsolutions.com
                </a>
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Product</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li><Link href="/features" className="hover:text-slate-950">How It Works</Link></li>
              <li><Link href="/vip-monetization" className="hover:text-slate-950">Paid VIP Channels</Link></li>
              <li><Link href="/pricing" className="hover:text-slate-950">Pricing</Link></li>
              <li><Link href="/api-docs" className="hover:text-slate-950">Developer API</Link></li>
              <li><a href="/dashboard" className="hover:text-slate-950">Open Workspace</a></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Trust & Legal</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li><Link href="/privacy" className="hover:text-slate-950">Privacy Policy</Link></li>
              <li><Link href="/privacy#data-deletion" className="hover:text-slate-950">Data Deletion</Link></li>
              <li><Link href="/terms" className="hover:text-slate-950">Terms of Service</Link></li>
              <li><Link href="/contact" className="hover:text-slate-950">Contact Support</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-slate-200/80 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Emperor Smart Solutions. All rights reserved.</p>
          <p className="max-w-xl sm:text-right">
            BotDeck is an independent platform by Emperor Smart Solutions built on official Telegram
            APIs. BotDeck is not affiliated with, endorsed by, or officially connected to Telegram FZ-LLC.
          </p>
        </div>
      </div>
    </footer>
  );
}
