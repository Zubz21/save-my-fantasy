export async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
    ...init
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({ error: res.statusText })))?.error || 'Request failed');
  return res.json();
}