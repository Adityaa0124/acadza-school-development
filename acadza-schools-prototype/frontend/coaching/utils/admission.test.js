import { describe, it, expect } from 'vitest';
import {
  addMonthsIso, splitIntoThree, normalisePhone, isValidPhone,
  paymentMinDate, buildRegisterBody, feeToPlan, yearOpensOn,
} from './admission';

describe('instalment dates and split', () => {
  it('clamps the day to the end of a shorter month', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsIso('2026-01-31', 2)).toBe('2026-03-31');
    expect(addMonthsIso('2026-12-17', 1)).toBe('2027-01-17');
  });

  it('splits a total into 3 whole instalments with the remainder on the last', () => {
    const rows = splitIntoThree(100000, '2026-12-17');
    expect(rows.map((r) => r.amount)).toEqual(['33333', '33333', '33334']);
    expect(rows.map((r) => r.dueDate)).toEqual(['2026-12-17', '2027-01-17', '2027-02-17']);
  });
});

describe('phone and payment rules', () => {
  it('removes spaces, dashes and the +91 prefix', () => {
    expect(normalisePhone('+91 98765 43210')).toBe('9876543210');
    expect(normalisePhone('98765-43210')).toBe('9876543210');
  });

  it('accepts only 10 digits starting 6 to 9', () => {
    expect(isValidPhone('9876543210')).toBe(true);
    expect(isValidPhone('5876543210')).toBe(false);
    expect(isValidPhone('98765')).toBe(false);
  });

  it('lets the owner pick any date but limits staff to 7 days back', () => {
    expect(paymentMinDate('superadmin', '2026-12-17')).toBe('');
    expect(paymentMinDate('staff', '2026-12-17')).toBe('2026-12-10');
  });
});

describe('buildRegisterBody', () => {
  it('copies parent mobile to WhatsApp, omits empty optionals, and sends whole rupees', () => {
    const value = {
      name: ' Rahul Verma ', dob: '', grade: '12', school: '', phone: '',
      email: '', parentName: 'Suresh', parentRelation: 'Father',
      parentPhone: '+91 98765 43210', parentWhatsapp: '', sameWhatsapp: true,
      batchId: 'b1',
    };
    const body = buildRegisterBody(value, { enabled: false, amount: '', reason: '' },
      [{ amount: '1,20,000', dueDate: '2026-12-17' }], 'req-1');
    expect(body).toEqual({
      name: 'Rahul Verma', grade: '12', parentName: 'Suresh', parentRelation: 'Father',
      parentPhone: '9876543210', parentWhatsapp: '9876543210', batchId: 'b1',
      instalments: [{ amount: 120000, dueDate: '2026-12-17' }], requestId: 'req-1',
    });
  });

  it('adds the discount only when it is enabled', () => {
    const value = {
      name: 'A', dob: '2010-01-01', grade: '12', school: 'X', phone: '', email: '',
      parentName: 'P', parentRelation: 'Mother', parentPhone: '9876543210',
      parentWhatsapp: '', sameWhatsapp: true, batchId: 'b1',
    };
    const body = buildRegisterBody(value, { enabled: true, amount: '5000', reason: ' Sibling ' }, [], 'r');
    expect(body.discount).toEqual({ amount: 5000, reason: 'Sibling' });
    expect(body.dob).toBe('2010-01-01');
    expect(body.school).toBe('X');
  });
});

describe('feeToPlan', () => {
  it('takes off the typed discount only for the owner (a staff discount waits for approval)', () => {
    expect(feeToPlan(120000, 20000, 'superadmin')).toBe(100000);
    expect(feeToPlan(120000, 20000, 'staff')).toBe(120000);
  });
});

describe('yearOpensOn', () => {
  it('opens a new academic year on 1 April of its start year', () => {
    expect(yearOpensOn('2027-28')).toBe('2027-04-01');
  });
});
