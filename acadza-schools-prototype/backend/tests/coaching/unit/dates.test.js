const clock = require('../../../coaching/utils/clock');
const d = require('../../../coaching/utils/dates');

afterEach(() => jest.restoreAllMocks());

test('todayIST switches day at 18:30 UTC (midnight IST)', () => {
  expect(d.todayIST(new Date('2026-12-16T18:29:59.000Z'))).toBe('2026-12-16');
  expect(d.todayIST(new Date('2026-12-16T18:30:00.000Z'))).toBe('2026-12-17');
  expect(d.todayIST(new Date('2026-12-31T20:00:00.000Z'))).toBe('2027-01-01');
});

test('todayIST defaults to clock.now()', () => {
  jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z'));
  expect(d.todayIST()).toBe('2026-12-17');
});

test('isValidISODate rejects impossible dates and other formats', () => {
  expect(d.isValidISODate('2026-12-17')).toBe(true);
  expect(d.isValidISODate('2028-02-29')).toBe(true);
  expect(d.isValidISODate('2026-02-29')).toBe(false);
  expect(d.isValidISODate('2026-13-01')).toBe(false);
  expect(d.isValidISODate('17/12/2026')).toBe(false);
  expect(d.isValidISODate('2026-12-17T00:00:00Z')).toBe(false);
  expect(d.isValidISODate(20261217)).toBe(false);
});

test('addDays crosses months and years', () => {
  expect(d.addDays('2026-12-17', -7)).toBe('2026-12-10');
  expect(d.addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(d.addDays('2026-12-31', 1)).toBe('2027-01-01');
});

test('month helpers', () => {
  expect(d.monthOf('2026-12-17')).toBe('2026-12');
  expect(d.isValidMonth('2026-12')).toBe(true);
  expect(d.isValidMonth('2026-13')).toBe(false);
  expect(d.monthRange('2026-12')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  expect(d.monthRange('2027-02')).toEqual({ start: '2027-02-01', end: '2027-02-28' });
  expect(d.monthRange('2028-02')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
});

test('formatDMY', () => {
  expect(d.formatDMY('2026-12-13')).toBe('13/12/2026');
  expect(d.formatDMY(null)).toBe('');
});

describe('assertPaidOnAllowed (today is 2026-12-17 IST)', () => {
  const now = new Date('2026-12-17T06:30:00.000Z');
  const code = (fn) => { try { fn(); return 'OK'; } catch (e) { return e.code; } };

  test('staff: today and up to 7 days back are allowed', () => {
    expect(code(() => d.assertPaidOnAllowed('2026-12-17', 'staff', now))).toBe('OK');
    expect(code(() => d.assertPaidOnAllowed('2026-12-10', 'staff', now))).toBe('OK');
  });
  test('staff: 8 days back is too old', () => {
    expect(code(() => d.assertPaidOnAllowed('2026-12-09', 'staff', now))).toBe('PAID_ON_TOO_OLD');
  });
  test('owner: any past date is allowed', () => {
    expect(code(() => d.assertPaidOnAllowed('2025-04-01', 'superadmin', now))).toBe('OK');
  });
  test('nobody: a future date', () => {
    expect(code(() => d.assertPaidOnAllowed('2026-12-18', 'superadmin', now))).toBe('PAID_ON_IN_FUTURE');
    expect(code(() => d.assertPaidOnAllowed('2026-12-18', 'staff', now))).toBe('PAID_ON_IN_FUTURE');
  });
  test('just after midnight IST, "today" is the new IST day', () => {
    const justAfterMidnightIst = new Date('2026-12-16T18:45:00.000Z'); // 17 Dec 00:15 IST
    expect(code(() => d.assertPaidOnAllowed('2026-12-17', 'staff', justAfterMidnightIst))).toBe('OK');
  });
  test('invalid dates are a validation error and older dates are allowed', () => {
    expect(code(() => d.assertPaidOnAllowed('2026-02-30', 'superadmin', now))).toBe('VALIDATION_ERROR');
    expect(code(() => d.assertPaidOnAllowed('1999-12-31', 'superadmin', now))).toBe('OK');
  });
  test('errors carry HTTP status 422 / 400', () => {
    try { d.assertPaidOnAllowed('2026-12-18', 'staff', now); } catch (e) { expect(e.status).toBe(422); }
    try { d.assertPaidOnAllowed('bad', 'staff', now); } catch (e) { expect(e.status).toBe(400); }
  });
});
