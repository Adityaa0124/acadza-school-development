// Coaching API client. The coaching backend is mounted inside the school backend at /coaching/api/v1,
// so the base is the school's NEXT_PUBLIC_API_URL plus that prefix. The coaching token lives in its
// own localStorage key, apart from the school cookies (A_TOKEN, A_USER, A_AUTHTOKEN).
const SERVER = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5200').replace(/\/+$/, '');
export const API_URL = `${SERVER}/coaching/api/v1`;
export const TOKEN_KEY = 'coaching_token';
export const LOGIN_PATH = '/login';

export class ApiError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details; }
}

const getToken = () => (typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY));

function buildUrl(path, query) {
  const url = new URL(API_URL + path);
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  return url;
}

// authRedirect: only the sign-in check on app load opts in; any other request keeps the page (and its form) open.
async function request(path, { method = 'GET', body, query, authRedirect = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (typeof FormData !== 'undefined' && body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch(buildUrl(path, query), { method, headers, body: payload }); }
  catch { throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check that the backend is running.'); }
  if (res.status === 401 && path !== '/auth/login' && typeof window !== 'undefined') {
    window.localStorage.removeItem(TOKEN_KEY);
    if (authRedirect && window.location.pathname !== LOGIN_PATH) window.location.assign(LOGIN_PATH);
  }
  return res;
}

async function fail(res) {
  const json = await res.json().catch(() => ({}));
  return new ApiError(res.status, json.code || 'ERROR', json.message || 'Something went wrong. Please try again.', json.details);
}

export async function apiFetch(path, opts) {
  const res = await request(path, opts);
  if (!res.ok) throw await fail(res);
  if (res.status === 204) return null;
  const json = await res.json();
  return json.data;
}

export async function apiBlob(path) {
  const res = await request(path);
  if (!res.ok) throw await fail(res);
  return res.blob();
}

// The file name comes from the server's Content-Disposition header.
export async function downloadFile(path) {
  const res = await request(path);
  if (!res.ok) throw await fail(res);
  const fileName = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'download.pdf';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
