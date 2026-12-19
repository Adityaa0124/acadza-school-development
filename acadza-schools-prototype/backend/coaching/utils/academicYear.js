const AY = /^(\d{4})-(\d{2})$/;
function isAcademicYear(s) {
  if (typeof s !== 'string') return false;
  const m = AY.exec(s);
  if (!m) return false;
  return (Number(m[1]) + 1) % 100 === Number(m[2]);
}
const academicYearStartYear = (s) => Number(s.slice(0, 4));
function compareAcademicYears(a, b) {
  const x = academicYearStartYear(a); const y = academicYearStartYear(b);
  return x === y ? 0 : x > y ? 1 : -1;
}
// Indian coaching sessions run April to March. Used only for UI defaults.
function currentAcademicYear(todayIso) {
  const year = Number(todayIso.slice(0, 4));
  const month = Number(todayIso.slice(5, 7));
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
module.exports = { isAcademicYear, academicYearStartYear, compareAcademicYears, currentAcademicYear };
