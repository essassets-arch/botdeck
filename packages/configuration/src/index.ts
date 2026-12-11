export * from './crypto';

export function getEnv(name: string, fallback?: string): string {
  const val = process.env[name];
  if (val !== undefined && val !== '') {
    return val;
  }
  if (fallback !== undefined) {
    return fallback;
  }
  throw new Error(`Missing required environment variable: ${name}`);
}

export function getPublicBaseUrl(): string {
  return (process.env.PUBLIC_BASE_URL || 'https://botdeck.emperorsmartsolutions.com').replace(/\/+$/, '');
}
