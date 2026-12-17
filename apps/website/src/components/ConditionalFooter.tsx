'use client';
import { usePathname } from 'next/navigation';
import Link from 'next/link';

export function ConditionalFooter() {
  const pathname = usePathname();
  if (pathname === '/login' || pathname === '/register') return null;

  return (
    <footer className="px-[clamp(20px,3.4vw,56px)] py-8 border-t border-black/10 text-sm text-black/60 flex flex-wrap items-center justify-between gap-4">
      <span>© 2026 Emperor Smart Solutions. All rights reserved.</span>
      <div className="flex items-center gap-6">
        <Link href="/privacy" className="hover:text-black no-underline">Privacy</Link>
        <Link href="/terms" className="hover:text-black no-underline">Terms</Link>
        <Link href="/contact" className="hover:text-black no-underline">Contact</Link>
      </div>
    </footer>
  );
}
