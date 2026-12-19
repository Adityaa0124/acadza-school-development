import { newRequestId } from './requestId';

// A payment whose outcome is unknown (lost reply, server error, expired sign-in), per fee.
// Module-level so it survives closing the modal and switching fee tabs.
const unresolved = new Map();

export const unresolvedPayment = (feeId) => unresolved.get(feeId) || null;

// Sends a payment with a one-time requestId. While an earlier attempt is unresolved, that exact
// attempt (same payload, same key) is sent again instead, so "already saved" always means this payment.
export async function submitPayment(feeId, payload, send) {
  const attempt = unresolved.get(feeId) || { ...payload, requestId: newRequestId() };
  try {
    const res = await send(attempt);
    unresolved.delete(feeId);
    return res;
  } catch (err) {
    const unknown = err.code !== 'ALREADY_SAVED' && (!err.status || err.status === 401 || err.status >= 500);
    if (unknown) unresolved.set(feeId, attempt); else unresolved.delete(feeId);
    throw err;
  }
}
