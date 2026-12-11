const KEY = 'brgy-token';
let memory = null;
export const session = {
  get token() { try { return sessionStorage.getItem(KEY) || memory; } catch { return memory; } },
  set token(v) { memory = v; try { sessionStorage.setItem(KEY, v); } catch { /* memory only */ } },
  clear() { memory = null; try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } },
};

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(session.token && { Authorization: `Bearer ${session.token}` }) },
    body: body && JSON.stringify(body),
  });
  if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event('session-expired'));
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Request failed (${res.status})`);
  return res;
}
export const api = (path, options) => request(path, options).then((r) => r.json());
export async function openDocument(userId) {
  const blob = await (await request(`/users/${userId}/residency`)).blob();
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: `residency-proof-${userId}.${blob.type.split('/')[1]}` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
