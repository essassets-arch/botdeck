export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

export function sanitizeDeepLinkPayload(input: string): string {
  // Telegram /start payload allows A-Za-z0-9_- up to 64 chars
  return input
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .slice(0, 64);
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function extractUrlsFromText(text: string): string[] {
  const regex = /(?:https?:\/\/|t\.me\/|www\.)[^\s<>()]+/gi;
  return text.match(regex) ?? [];
}

export function isAllowedLink(url: string, allowedDomains: string[]): boolean {
  const normalized = url.startsWith('http') ? url : `https://${url}`;
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    return allowedDomains.some((d) => {
      const clean = d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!clean) return false;
      return host === clean || host.endsWith(`.${clean}`);
    });
  } catch {
    return false;
  }
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
