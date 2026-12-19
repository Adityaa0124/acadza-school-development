import { test, expect, vi, afterEach } from 'vitest';
import { api } from './endpoints';

afterEach(() => { vi.unstubAllGlobals(); });

test('getFee returns the enrolment itself (GET /fees/:id answers { enrolment })', async () => {
  const enrolment = { fee: { _id: 'f1' }, summary: { status: 'admitted' } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, ok: true, json: async () => ({ isSuccessful: true, data: { enrolment } }) })));
  expect(await api.getFee('f1')).toEqual(enrolment);
});
