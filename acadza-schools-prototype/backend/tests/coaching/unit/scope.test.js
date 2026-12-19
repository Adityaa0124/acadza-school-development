const mongoose = require('mongoose');
const { centreFilter, effectiveCentreFilter, asAggregateMatch } = require('../../../coaching/middlewares/scope');

const CENTRE = '64b000000000000000000001';
const OTHER = '64b000000000000000000002';
const owner = { role: 'superadmin', centreId: null };
const staff = { role: 'staff', centreId: CENTRE };

describe('centreFilter', () => {
  test('owner sees every centre', () => {
    expect(centreFilter(owner)).toEqual({});
  });

  test('staff is limited to their own centre', () => {
    expect(centreFilter(staff)).toEqual({ centreId: CENTRE });
  });

  test('staff without a centre gets 403 NO_CENTRE', () => {
    try {
      centreFilter({ role: 'staff', centreId: null });
      throw new Error('expected a throw');
    } catch (err) {
      expect(err.status).toBe(403);
      expect(err.code).toBe('NO_CENTRE');
    }
  });

  test('teacher gets 403 FORBIDDEN', () => {
    try {
      centreFilter({ role: 'teacher', centreId: null });
      throw new Error('expected a throw');
    } catch (err) {
      expect(err.status).toBe(403);
      expect(err.code).toBe('FORBIDDEN');
    }
  });
});

describe('effectiveCentreFilter', () => {
  test('staff cannot pick another centre', () => {
    expect(effectiveCentreFilter(staff, OTHER)).toEqual({ centreId: CENTRE });
  });

  test('owner without a requested centre sees all', () => {
    expect(effectiveCentreFilter(owner, undefined)).toEqual({});
  });

  test('owner can narrow to a requested centre', () => {
    expect(effectiveCentreFilter(owner, 'x')).toEqual({ centreId: 'x' });
  });
});

describe('asAggregateMatch', () => {
  test('casts a string centreId to ObjectId', () => {
    expect(asAggregateMatch({ centreId: CENTRE }).centreId).toBeInstanceOf(mongoose.Types.ObjectId);
  });
});
