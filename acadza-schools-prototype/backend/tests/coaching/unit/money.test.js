const { isRupees, sumRupees, formatINR, MAX_RUPEES } = require('../../../coaching/utils/money');

test('isRupees accepts whole non-negative rupees only', () => {
  expect(isRupees(0)).toBe(true);
  expect(isRupees(120000)).toBe(true);
  expect(isRupees(MAX_RUPEES)).toBe(true);
  expect(isRupees(MAX_RUPEES + 1)).toBe(false);
  expect(isRupees(-1)).toBe(false);
  expect(isRupees(40000.5)).toBe(false);
  expect(isRupees('40000')).toBe(false);
  expect(isRupees(NaN)).toBe(false);
  expect(isRupees(null)).toBe(false);
});

test('sumRupees adds integers exactly', () => {
  expect(sumRupees([40000, 40000, 40000])).toBe(120000);
  expect(sumRupees([])).toBe(0);
  expect(() => sumRupees([1, 0.5])).toThrow();
});

test('formatINR uses Indian grouping and the rupee sign', () => {
  expect(formatINR(130000)).toBe('₹1,30,000');
  expect(formatINR(4178500)).toBe('₹41,78,500');
  expect(formatINR(100000)).toBe('₹1,00,000');
  expect(formatINR(999)).toBe('₹999');
  expect(formatINR(0)).toBe('₹0');
  expect(formatINR(-500)).toBe('-₹500');
});
