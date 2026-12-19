import { test, expect, vi } from 'vitest';
import { submitPayment, unresolvedPayment } from './paymentAttempt';

const err = (status, code) => Object.assign(new Error(code), { status, code });
const cash = { amount: 1000, paidOn: '2026-12-18', method: 'cash', reference: '' };

test('a lost reply keeps the same key and payload; a changed form still resends the first payment', async () => {
  const send = vi.fn().mockRejectedValueOnce(err(0, 'NETWORK')).mockRejectedValueOnce(err(409, 'ALREADY_SAVED'));
  await expect(submitPayment('f1', cash, send)).rejects.toMatchObject({ code: 'NETWORK' });
  expect(unresolvedPayment('f1')).toMatchObject(cash);
  await expect(submitPayment('f1', { ...cash, amount: 2000 }, send)).rejects.toMatchObject({ code: 'ALREADY_SAVED' });
  expect(send.mock.calls[1][0]).toEqual(send.mock.calls[0][0]); // same amount and same requestId
  expect(unresolvedPayment('f1')).toBeNull();
});

test('a success or a definite refusal clears the attempt; the next payment gets a new key', async () => {
  const send = vi.fn().mockRejectedValueOnce(err(422, 'AMOUNT_EXCEEDS_PENDING')).mockResolvedValueOnce({ admitted: false });
  await expect(submitPayment('f2', cash, send)).rejects.toMatchObject({ code: 'AMOUNT_EXCEEDS_PENDING' });
  expect(unresolvedPayment('f2')).toBeNull();
  await submitPayment('f2', cash, send);
  expect(send.mock.calls[1][0].requestId).not.toBe(send.mock.calls[0][0].requestId);
  expect(unresolvedPayment('f2')).toBeNull();
});

test('a server error or expired sign-in keeps the attempt for a retry', async () => {
  const send = vi.fn().mockRejectedValueOnce(err(500, 'INTERNAL')).mockRejectedValueOnce(err(401, 'UNAUTHENTICATED'));
  await expect(submitPayment('f3', cash, send)).rejects.toBeTruthy();
  await expect(submitPayment('f3', cash, send)).rejects.toBeTruthy();
  expect(unresolvedPayment('f3')).toMatchObject(cash);
});
