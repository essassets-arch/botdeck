const ACCESS_KEY = 'botdeck_admin_access_token';
const REFRESH_KEY = 'botdeck_admin_refresh_token';

export function getAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function setAdminTokens(accessToken: string, refreshToken: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearAdminTokens() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

async function refreshAdminToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const rt = localStorage.getItem(REFRESH_KEY);
  if (!rt) return null;
  try {
    const res = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!res.ok) {
      clearAdminTokens();
      return null;
    }
    const data = await res.json();
    if (!data.user?.isSuperAdmin) {
      clearAdminTokens();
      return null;
    }
    setAdminTokens(data.accessToken, data.refreshToken);
    return data.accessToken as string;
  } catch {
    return null;
  }
}

export async function adminFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const token = getAdminToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`/api/v1${path}`, { ...options, headers });

  if ((res.status === 401 || res.status === 403) && retry) {
    if (res.status === 401) {
      const fresh = await refreshAdminToken();
      if (fresh) return adminFetch<T>(path, options, false);
    }
    clearAdminTokens();
    if (typeof window !== 'undefined' && !window.location.pathname.endsWith('/login')) {
      window.location.href = '/admin/login';
    }
    throw new Error('Super Admin authentication required.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message[0] : data.message || `Error ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}
