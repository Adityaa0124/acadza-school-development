import { test, expect } from 'vitest';
import { isCoachingLogin, startCoachingSession } from './loginHandoff';
import { TOKEN_KEY } from './services/api';

test('a coaching login is told apart from a school login by orgType', () => {
  expect(isCoachingLogin({ orgType: 'coaching', token: 't' })).toBe(true);
  expect(isCoachingLogin({ user: { orgType: 'coaching' } })).toBe(true);
  expect(isCoachingLogin({ user: { role: 'admin' } })).toBe(false);
  expect(isCoachingLogin(undefined)).toBe(false);
});

test('the coaching token goes to its own key, not the school cookies', () => {
  const store = {};
  startCoachingSession('abc', { localStorage: { setItem: (k, v) => { store[k] = v; } } });
  expect(store).toEqual({ [TOKEN_KEY]: 'abc' });
});
