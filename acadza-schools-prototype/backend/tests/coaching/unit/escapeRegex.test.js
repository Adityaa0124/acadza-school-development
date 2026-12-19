const { escapeRegex } = require('../../../coaching/utils/escapeRegex');
test('escapeRegex makes user text literal', () => {
  const s = '(.*)+[a]?\\';
  expect(new RegExp(escapeRegex(s)).test(`x${s}y`)).toBe(true);
  expect(new RegExp(escapeRegex('a.b')).test('axb')).toBe(false);
});
