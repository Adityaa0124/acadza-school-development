const d = require('../../../coaching/utils/dates');

const now = new Date('2026-12-17T06:30:00.000Z'); // Thursday 17/12/2026 IST
const code = (fn) => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
const status = (fn) => { try { fn(); return null; } catch (e) { return e.status; } };

test('weekdayOf', () => {
  expect(d.weekdayOf('2026-12-17')).toBe('Thu');
  expect(d.weekdayOf('2026-12-14')).toBe('Mon');
  expect(d.weekdayOf('2026-12-20')).toBe('Sun');
});

test('mondayOf', () => {
  expect(d.mondayOf('2026-12-17')).toBe('2026-12-14');
  expect(d.mondayOf('2026-12-14')).toBe('2026-12-14');
  expect(d.mondayOf('2026-12-20')).toBe('2026-12-14');
  expect(d.mondayOf('2027-01-01')).toBe('2026-12-28');
});

test('early years (0-99) keep their year: weekday and Monday are right', () => {
  expect(d.weekdayOf('0001-01-01')).toBe('Mon');
  expect(d.mondayOf('0001-01-07')).toBe('0001-01-01');
  expect(d.weekdayOf('0050-03-01')).toBe('Tue');
  expect(d.mondayOf('0050-03-01')).toBe('0050-02-28');
});

test('weekRange', () => {
  expect(d.weekRange('2026-12-28')).toEqual({ start: '2026-12-28', end: '2027-01-03' });
});

test('monthLabel', () => {
  expect(d.monthLabel('2026-12')).toBe('December 2026');
  expect(d.monthLabel('2027-01')).toBe('January 2027');
});

describe('assertTeachingDate', () => {
  test('teacher: today and 7 days back are allowed', () => {
    expect(code(() => d.assertTeachingDate('2026-12-17', 'teacher', now))).toBe('OK');
    expect(code(() => d.assertTeachingDate('2026-12-10', 'teacher', now))).toBe('OK');
  });
  test('teacher and staff: 8 days back is DATE_TOO_OLD', () => {
    expect(code(() => d.assertTeachingDate('2026-12-09', 'teacher', now))).toBe('DATE_TOO_OLD');
    expect(status(() => d.assertTeachingDate('2026-12-09', 'teacher', now))).toBe(422);
    expect(code(() => d.assertTeachingDate('2026-12-09', 'staff', now))).toBe('DATE_TOO_OLD');
    expect(status(() => d.assertTeachingDate('2026-12-09', 'staff', now))).toBe(422);
  });
  test('owner: any past date is allowed', () => {
    expect(code(() => d.assertTeachingDate('2026-12-09', 'superadmin', now))).toBe('OK');
    expect(code(() => d.assertTeachingDate('2020-01-01', 'superadmin', now))).toBe('OK');
  });
  test('nobody: a future date is DATE_IN_FUTURE', () => {
    expect(code(() => d.assertTeachingDate('2026-12-18', 'superadmin', now))).toBe('DATE_IN_FUTURE');
    expect(status(() => d.assertTeachingDate('2026-12-18', 'superadmin', now))).toBe(422);
  });
  test('impossible date is 400 VALIDATION_ERROR', () => {
    expect(code(() => d.assertTeachingDate('2026-02-30', 'superadmin', now))).toBe('VALIDATION_ERROR');
    expect(status(() => d.assertTeachingDate('2026-02-30', 'superadmin', now))).toBe(400);
  });
  test('IST edge: just after midnight IST, tomorrow UTC-date is today', () => {
    const justAfterMidnightIst = new Date('2026-12-17T19:00:00.000Z'); // 18/12 00:30 IST
    expect(code(() => d.assertTeachingDate('2026-12-18', 'teacher', justAfterMidnightIst))).toBe('OK');
  });
});

describe('assertTeachingWeek', () => {
  test('weekStart must be a Monday', () => {
    expect(code(() => d.assertTeachingWeek('2026-12-15', 'teacher', now))).toBe('NOT_A_MONDAY');
    expect(status(() => d.assertTeachingWeek('2026-12-15', 'teacher', now))).toBe(422);
  });
  test('this week and the week before are allowed for teacher', () => {
    expect(code(() => d.assertTeachingWeek('2026-12-14', 'teacher', now))).toBe('OK');
    expect(code(() => d.assertTeachingWeek('2026-12-07', 'teacher', now))).toBe('OK');
  });
  test('two weeks back: staff too old, owner allowed', () => {
    expect(code(() => d.assertTeachingWeek('2026-11-30', 'staff', now))).toBe('DATE_TOO_OLD');
    expect(status(() => d.assertTeachingWeek('2026-11-30', 'staff', now))).toBe(422);
    expect(code(() => d.assertTeachingWeek('2026-11-30', 'superadmin', now))).toBe('OK');
  });
  test('future week is DATE_IN_FUTURE', () => {
    expect(code(() => d.assertTeachingWeek('2026-12-21', 'superadmin', now))).toBe('DATE_IN_FUTURE');
    expect(status(() => d.assertTeachingWeek('2026-12-21', 'superadmin', now))).toBe(422);
  });
});

describe('assertRemarkMonth', () => {
  test('current and previous month are allowed for teacher', () => {
    expect(code(() => d.assertRemarkMonth('2026-12', 'teacher', now))).toBe('OK');
    expect(code(() => d.assertRemarkMonth('2026-11', 'teacher', now))).toBe('OK');
  });
  test('two months back: teacher too old, owner allowed', () => {
    expect(code(() => d.assertRemarkMonth('2026-10', 'teacher', now))).toBe('DATE_TOO_OLD');
    expect(status(() => d.assertRemarkMonth('2026-10', 'teacher', now))).toBe(422);
    expect(code(() => d.assertRemarkMonth('2026-10', 'superadmin', now))).toBe('OK');
  });
  test('future month is DATE_IN_FUTURE; bad month is 400', () => {
    expect(code(() => d.assertRemarkMonth('2027-01', 'superadmin', now))).toBe('DATE_IN_FUTURE');
    expect(status(() => d.assertRemarkMonth('2027-01', 'superadmin', now))).toBe(422);
    expect(status(() => d.assertRemarkMonth('2026-13', 'superadmin', now))).toBe(400);
  });
});

test('canEditDate mirrors assertTeachingDate', () => {
  expect(d.canEditDate('2026-12-10', 'staff', now)).toBe(true);
  expect(d.canEditDate('2026-12-09', 'staff', now)).toBe(false);
  expect(d.canEditDate('2026-12-09', 'superadmin', now)).toBe(true);
});

describe('resolveRange', () => {
  const range = (q, days = 30) => { jest.spyOn(require('../../../coaching/utils/clock'), 'now').mockReturnValue(now); try { return d.resolveRange(q, days); } finally { jest.restoreAllMocks(); } };
  test('defaults to today and the given days back', () => {
    expect(range({})).toEqual({ from: '2026-11-17', to: '2026-12-17' });
  });
  test('92 days are allowed, 93 and a start after the end are 400', () => {
    expect(range({ from: '2026-09-17', to: '2026-12-17' }).from).toBe('2026-09-17');
    expect(() => range({ from: '2026-09-16', to: '2026-12-17' })).toThrow('Choose at most 92 days');
    expect(() => range({ from: '2026-12-18', to: '2026-12-17' })).toThrow('start date');
  });
});
