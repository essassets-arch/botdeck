import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { BrandSplashGate } from '@/components/BrandSplashGate';

export const metadata: Metadata = {
  title: 'BotDeck — Your Telegram Empire, Beautifully Automated',
  description:
    'Turn your Telegram channel into automatic monthly income. Accept UPI & Cards, deliver private 1-person VIP invite links, capture every join lead, broadcast for ₹0, and let AI reply in your DMs 24/7.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="aurora-canvas min-h-screen flex flex-col text-slate-900 overflow-x-hidden">
        {/* Subtle Living Ambient Aurora Orbs */}
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div className="animate-aurora-1 absolute -top-28 -left-24 h-[460px] w-[460px] rounded-full bg-sky-200/45 blur-[110px]" />
          <div className="animate-aurora-2 absolute top-16 -right-24 h-[480px] w-[480px] rounded-full bg-violet-200/45 blur-[120px]" />
          <div className="animate-aurora-1 absolute bottom-0 left-1/3 h-[420px] w-[420px] rounded-full bg-emerald-200/35 blur-[120px]" />
        </div>
        <BrandSplashGate />
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
