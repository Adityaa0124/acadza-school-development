import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { apiFetch, downloadFile, TOKEN_KEY } from './api';

function fakeWindow() {
  const store = { [TOKEN_KEY]: 'old-token' };
  return {
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    location: { pathname: '/teaching/batches/1/remarks', assign: vi.fn() },
  };
}

const response = (status, body, headers = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
  blob: async () => new Blob(['pdf']),
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
});

beforeEach(() => { vi.stubGlobal('window', fakeWindow()); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('401 handling', () => {
  const expired = () => response(401, { code: 'UNAUTHENTICATED', message: 'Please sign in again' });

  test('only a request that opts in goes to the login page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => expired()));
    await expect(apiFetch('/auth/me', { authRedirect: true })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(window.location.assign).toHaveBeenCalledWith('/login');
  });

  test('a background GET and a save that overlap never leave the page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => expired()));
    await Promise.allSettled([
      apiFetch('/students/phone-check', { query: { phone: '9876543210' } }),
      apiFetch('/remarks', { method: 'PUT', body: {} }),
    ]);
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  test('a save that gets 401 keeps the page open and shows the error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => expired()));
    await expect(apiFetch('/remarks', { method: 'PUT', body: {} })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(window.location.assign).not.toHaveBeenCalled();
  });
});

describe('downloadFile', () => {
  test('uses the file name the server sends', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response(200, null, { 'content-disposition': 'attachment; filename="report-card-2026-0001-2026-12.pdf"' })));
    const link = { click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('document', { createElement: () => link, body: { appendChild: vi.fn() } });
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => 'blob:1', revokeObjectURL: vi.fn() }));
    await downloadFile('/report-cards/1/pdf');
    expect(link.download).toBe('report-card-2026-0001-2026-12.pdf');
    expect(link.click).toHaveBeenCalled();
  });
});
