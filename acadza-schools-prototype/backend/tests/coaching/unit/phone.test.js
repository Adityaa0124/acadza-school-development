const { normalizePhone } = require('../../../coaching/utils/phone');
test('normalizePhone keeps 10-digit Indian mobiles', () => {
  expect(normalizePhone('9876541023')).toBe('9876541023');
  expect(normalizePhone('+91 98765 41023')).toBe('9876541023');
  expect(normalizePhone('919876541023')).toBe('9876541023');
  expect(normalizePhone('09876541023')).toBe('9876541023');
  expect(normalizePhone('98765-41023')).toBe('9876541023');
});
test('normalizePhone rejects non-mobiles', () => {
  expect(normalizePhone('12345')).toBeNull();
  expect(normalizePhone('5876541023')).toBeNull(); // Indian mobiles start 6-9
  expect(normalizePhone('')).toBeNull();
  expect(normalizePhone(null)).toBeNull();
  expect(normalizePhone({ $ne: null })).toBeNull();
});
