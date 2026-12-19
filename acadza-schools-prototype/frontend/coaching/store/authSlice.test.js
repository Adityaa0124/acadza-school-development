import { describe, test, expect, vi, afterEach } from 'vitest';
import reducer, { bootstrapAuth, logout, logoutUser } from './authSlice';
import { ApiError, TOKEN_KEY } from '../services/api';
import { api } from '../services/endpoints';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test('the logout reducer only clears the user (no side effects)', () => {
  const removeItem = vi.fn();
  vi.stubGlobal('window', { localStorage: { removeItem } });
  const state = reducer({ user: { name: 'A' }, status: 'ready', settings: {} }, logout());
  expect(state.user).toBeNull();
  expect(removeItem).not.toHaveBeenCalled();
});

test('logoutUser removes the token and clears the user', () => {
  const removeItem = vi.fn();
  vi.stubGlobal('window', { localStorage: { removeItem } });
  const dispatch = vi.fn();
  logoutUser()(dispatch);
  expect(removeItem).toHaveBeenCalledWith(TOKEN_KEY);
  expect(dispatch).toHaveBeenCalledWith(logout());
});

describe('bootstrapAuth', () => {
  const run = async (meError) => {
    const store = { [TOKEN_KEY]: 't' };
    vi.stubGlobal('window', { localStorage: { getItem: (k) => store[k] ?? null, removeItem: (k) => { delete store[k]; } } });
    vi.spyOn(api, 'me').mockRejectedValue(meError);
    const action = await bootstrapAuth()(vi.fn(), () => ({}), undefined);
    return { store, state: reducer(undefined, action) };
  };

  test('a network or server error keeps the token and shows a retry state', async () => {
    const { store, state } = await run(new ApiError(0, 'NETWORK', 'Cannot reach the server.'));
    expect(store[TOKEN_KEY]).toBe('t');
    expect(state.status).toBe('error');
    expect(state.user).toBeNull();
  });

  test('a rejected sign-in (401) clears the token', async () => {
    const { store, state } = await run(new ApiError(401, 'UNAUTHENTICATED', 'Please sign in again'));
    expect(store[TOKEN_KEY]).toBeUndefined();
    expect(state.status).toBe('ready');
  });
});
