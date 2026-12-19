const ay = require('../../../coaching/utils/academicYear');
test('isAcademicYear', () => {
  expect(ay.isAcademicYear('2026-27')).toBe(true);
  expect(ay.isAcademicYear('2099-00')).toBe(true);
  expect(ay.isAcademicYear('2026-28')).toBe(false);
  expect(ay.isAcademicYear('2026-2027')).toBe(false);
  expect(ay.isAcademicYear(2026)).toBe(false);
});
test('start year and comparison', () => {
  expect(ay.academicYearStartYear('2026-27')).toBe(2026);
  expect(ay.compareAcademicYears('2027-28', '2026-27')).toBe(1);
  expect(ay.compareAcademicYears('2026-27', '2026-27')).toBe(0);
  expect(ay.compareAcademicYears('2025-26', '2026-27')).toBe(-1);
});
test('currentAcademicYear starts in April', () => {
  expect(ay.currentAcademicYear('2026-12-17')).toBe('2026-27');
  expect(ay.currentAcademicYear('2027-03-31')).toBe('2026-27');
  expect(ay.currentAcademicYear('2027-04-01')).toBe('2027-28');
});
