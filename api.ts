// Client API wrapper. Session Bearer tokens stay strictly in JS memory
// (never persisted to localStorage or sessionStorage).

let activeSessionToken = '';

export function setSessionToken(token: string) {
  activeSessionToken = token;
}

export function clearSessionToken() {
  activeSessionToken = '';
}

export function getSessionToken(): string {
  return activeSessionToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (activeSessionToken) {
    headers.set('Authorization', `Bearer ${activeSessionToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}
