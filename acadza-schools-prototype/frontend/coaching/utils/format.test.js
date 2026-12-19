import { describe, test, expect } from 'vitest';
import { formatINR, formatDate, parseRupees, todayIST, currentMonthIST, currentAcademicYear, errorText, STATUS_LABEL, batchLabel, addDaysISO, monthLabel, academicYearOptions } from './format';

test('part paid students are labelled as not admitted, never Admitted', () => {
  expect(STATUS_LABEL.part_paid_not_admitted).toBe('Part paid, not admitted');
});
test('closed never-paid fees get their own label', () => {
  expect(STATUS_LABEL.closed_never_paid).toBe('Closed, never paid');
});

test('formatINR', () => {
  expect(formatINR(130000)).toBe('₹1,30,000');
  expect(formatINR(4178500)).toBe('₹41,78,500');
  expect(formatINR(0)).toBe('₹0');
  expect(formatINR(null)).toBe('-');
});
test('formatDate', () => {
  expect(formatDate('2026-12-13')).toBe('13/12/2026');
  expect(formatDate('')).toBe('-');
});
test('parseRupees accepts whole rupees typed in any common way', () => {
  expect(parseRupees('1,30,000')).toBe(130000);
  expect(parseRupees(' ₹ 40000 ')).toBe(40000);
  expect(parseRupees('40000.50')).toBeNull();
  expect(parseRupees('-5')).toBeNull();
  expect(parseRupees('abc')).toBeNull();
  expect(parseRupees('')).toBeNull();
  expect(parseRupees('10000001')).toBeNull();
});
test('IST helpers', () => {
  expect(todayIST(new Date('2026-12-16T18:30:00.000Z'))).toBe('2026-12-17');
  expect(currentMonthIST(new Date('2026-12-31T19:00:00.000Z'))).toBe('2027-01');
  expect(currentAcademicYear('2027-04-01')).toBe('2027-28');
  expect(currentAcademicYear('2027-03-31')).toBe('2026-27');
});
test('errorText', () => {
  expect(errorText({ message: 'Wrong username or password' })).toBe('Wrong username or password');
  expect(errorText(undefined)).toBe('Something went wrong. Please try again.');
});
test('batchLabel adds the academic year so same-named batches differ', () => {
  expect(batchLabel({ name: 'JEE Batch 1', academicYear: '2026-27' })).toBe('JEE Batch 1 (2026-27)');
  expect(batchLabel({ name: 'JEE Batch 1' })).toBe('JEE Batch 1');
  expect(batchLabel({ name: 'JEE Batch 1', academicYear: '' })).toBe('JEE Batch 1');
});

test('shared date helpers (one copy each)', () => {
  expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
  expect(monthLabel('2026-12')).toBe('December 2026');
  expect(academicYearOptions('2026-12-17')).toEqual(['2025-26', '2026-27', '2027-28']);
});
