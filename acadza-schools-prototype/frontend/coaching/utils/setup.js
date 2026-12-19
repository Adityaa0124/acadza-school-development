const PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function generatePassword(length = 10) {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => PASSWORD_CHARS[b % PASSWORD_CHARS.length]).join('');
}

export function fieldErrorsFrom(err) {
  if (err?.code !== 'VALIDATION_ERROR' || !Array.isArray(err.details)) return {};
  return Object.fromEntries(err.details.map((d) => [[].concat(d.path).join('.'), d.message]));
}

export function parseTarget(text) {
  const t = String(text).trim();
  if (t === '') return { value: null };
  if (!/^\d+$/.test(t) || Number(t) > 10000) return { error: 'Enter a whole number from 0 to 10000' };
  return { value: Number(t) };
}

// Sum of the filled inputs; null when none is filled ("No target").
export function sumTargets(texts) {
  let total = null;
  for (const text of texts) {
    const { value } = parseTarget(text);
    if (value != null) total = (total ?? 0) + value;
  }
  return total;
}
