import type { Metadata } from 'next';
import './globals.css';
import Link from 'next/link';
import { ConditionalFooter } from '@/components/ConditionalFooter';

export const metadata: Metadata = {
  title: 'BotDeck — Turn Your Telegram Into Income',
  description:
    'Charge for your channel or group. BotDeck takes the payment, sends the invite and handles renewals.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className="min-h-screen flex flex-col bg-white text-black overflow-x-hidden antialiased"
        style={{ fontFamily: "'Inter Tight', 'Helvetica Neue', Arial, sans-serif" }}
      >
        <header className="sticky top-0 z-20 h-[72px] box-border px-[clamp(20px,3.4vw,56px)] flex items-center justify-between bg-white/95 backdrop-blur border-b border-black/10">
          <Link href="/" className="text-[27px] tracking-[-0.05em] font-semibold text-black no-underline">
            BotDeck
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-[17px]">
            <Link href="/#features" className="py-3 text-black/80 hover:text-black no-underline">
              Features
            </Link>
            <Link href="/#agent" className="py-3 text-black/80 hover:text-black no-underline">
              AI agent
            </Link>
            <Link href="/#pricing" className="py-3 text-black/80 hover:text-black no-underline">
              Pricing
            </Link>
            <Link href="/login" className="py-3 text-black/80 hover:text-black no-underline">
              Sign in
            </Link>
            <Link
              href="/register"
              className="px-5 py-2.5 border-[1.5px] border-black rounded-full font-medium text-black hover:bg-black hover:text-white transition-colors no-underline"
            >
              Start trial
            </Link>
          </nav>
        </header>
        <main className="flex-1">{children}</main>
        <ConditionalFooter />
      </body>
    </html>
  );
}
