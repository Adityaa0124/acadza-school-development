// Money is whole rupees as integer Numbers. Never floats, never strings.
const MAX_RUPEES = 10000000;

function isRupees(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= MAX_RUPEES;
}

function sumRupees(values) {
  let total = 0;
  for (const v of values) {
    if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw new Error(`Not whole rupees: ${v}`);
    total += v;
  }
  return total;
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
function formatINR(n) {
  const sign = n < 0 ? '-' : '';
  return `${sign}₹${inr.format(Math.abs(n))}`;
}

// Sum of the numbers, or null when every value is null (no target set).
const sumOrNull = (vals) => (vals.some((v) => v !== null) ? vals.reduce((s, v) => s + (v || 0), 0) : null);

module.exports = { MAX_RUPEES, isRupees, sumRupees, sumOrNull, formatINR };
