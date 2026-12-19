import { describe, it, expect, vi, afterEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import { newRequestId } from './requestId';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newRequestId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns a v4 UUID', () => {
    expect(newRequestId()).toMatch(V4);
  });

  it('returns a different value on each call', () => {
    expect(newRequestId()).not.toBe(newRequestId());
  });

  it('still returns a v4 UUID when crypto.randomUUID is missing (http LAN pages)', () => {
    vi.stubGlobal('crypto', { getRandomValues: webcrypto.getRandomValues.bind(webcrypto), randomUUID: undefined });
    expect(newRequestId()).toMatch(V4);
  });
});
