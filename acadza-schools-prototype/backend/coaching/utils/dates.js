const clock = require('./clock');
const { HttpError } = require('./httpError');
const { ROLES } = require('../constants');

const IST_TZ = 'Asia/Kolkata';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const STAFF_BACKDATE_DAYS = 7;

const istParts = new Intl.DateTimeFormat('en-GB', { timeZone: IST_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

// Calendar date in India for a moment in time, as 'YYYY-MM-DD'.
function todayIST(now = clock.now()) {
  const p = Object.fromEntries(istParts.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

function isValidISODate(s) {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  dt.setUTCHours(0, 0, 0, 0);
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// UTC midnight for (year, 0-based month, day). Date.UTC maps years 0-99 to 1900-1999, so set the year explicitly.
function utcDate(y, monthIndex, d) {
  const dt = new Date(0);
  dt.setUTCFullYear(y, monthIndex, d);
  return dt;
}

function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return utcDate(y, m - 1, d + n).toISOString().slice(0, 10);
}

const inclusiveDays = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000 + 1;

const MAX_RANGE_DAYS = 92;
// Default is `defaultDays` back from `to`, which defaults to today. One rule for every list screen.
function resolveRange({ from, to }, defaultDays) {
  const end = to ?? todayIST();
  const start = from ?? addDays(end, -defaultDays);
  if (start > end) throw new HttpError(400, 'VALIDATION_ERROR', 'The start date must be on or before the end date');
  if (inclusiveDays(start, end) > MAX_RANGE_DAYS) throw new HttpError(400, 'VALIDATION_ERROR', `Choose at most ${MAX_RANGE_DAYS} days`);
  return { from: start, to: end };
}

const monthOf = (iso) => iso.slice(0, 7);
const isValidMonth = (m) => typeof m === 'string' && MONTH.test(m);

function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  const lastDay = utcDate(y, m, 0).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(lastDay).padStart(2, '0')}` };
}

function formatDMY(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

// Decision: staff may date a payment up to 7 days back, the owner any past date, nobody a future date.
function assertPaidOnAllowed(paidOn, role, now = clock.now()) {
  if (!isValidISODate(paidOn)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Payment date must be a real date (YYYY-MM-DD)');
  }
  const today = todayIST(now);
  if (paidOn > today) {
    throw new HttpError(422, 'PAID_ON_IN_FUTURE', 'Payment date cannot be in the future');
  }
  if (role !== ROLES.OWNER && paidOn < addDays(today, -STAFF_BACKDATE_DAYS)) {
    throw new HttpError(422, 'PAID_ON_TOO_OLD', `Staff can enter payments dated up to ${STAFF_BACKDATE_DAYS} days back. Ask the owner for older dates.`);
  }
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TEACHING_EDIT_DAYS = 7;

function dayIndex(iso) { // 0 = Monday ... 6 = Sunday
  const [y, m, d] = iso.split('-').map(Number);
  return (utcDate(y, m - 1, d).getUTCDay() + 6) % 7;
}
const weekdayOf = (iso) => WEEKDAYS[dayIndex(iso)];
const mondayOf = (iso) => addDays(iso, -dayIndex(iso));
const weekRange = (monday) => ({ start: monday, end: addDays(monday, 6) });
function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

const tooOld = () => new HttpError(422, 'DATE_TOO_OLD', `Teachers and staff can change records up to ${TEACHING_EDIT_DAYS} days back. Ask the owner for older dates.`);
const inFuture = (what) => new HttpError(422, 'DATE_IN_FUTURE', `${what} cannot be in the future`);

function assertNotFutureDate(date, now = clock.now()) {
  if (date > todayIST(now)) throw inFuture('The date');
}
function assertTeachingDate(date, role, now = clock.now()) {
  if (!isValidISODate(date)) throw new HttpError(400, 'VALIDATION_ERROR', 'Date must be a real date (YYYY-MM-DD)');
  assertNotFutureDate(date, now);
  const today = todayIST(now);
  if (role !== ROLES.OWNER && date < addDays(today, -TEACHING_EDIT_DAYS)) throw tooOld();
}
function canEditDate(date, role, now = clock.now()) {
  try { assertTeachingDate(date, role, now); return true; } catch { return false; }
}
function assertTeachingWeek(weekStart, role, now = clock.now()) {
  if (!isValidISODate(weekStart)) throw new HttpError(400, 'VALIDATION_ERROR', 'Week must be a real date (YYYY-MM-DD)');
  if (dayIndex(weekStart) !== 0) throw new HttpError(422, 'NOT_A_MONDAY', 'A week starts on a Monday');
  const thisMonday = mondayOf(todayIST(now));
  if (weekStart > thisMonday) throw inFuture('The week');
  if (role !== ROLES.OWNER && weekStart < addDays(thisMonday, -7)) throw tooOld();
}
function canEditWeek(weekStart, role, now = clock.now()) {
  try { assertTeachingWeek(weekStart, role, now); return true; } catch { return false; }
}
function assertNotFutureMonth(month, now = clock.now()) {
  if (month > monthOf(todayIST(now))) throw inFuture('The month');
}
function assertRemarkMonth(month, role, now = clock.now()) {
  if (!isValidMonth(month)) throw new HttpError(400, 'VALIDATION_ERROR', 'Month must be YYYY-MM');
  const thisMonth = monthOf(todayIST(now));
  assertNotFutureMonth(month, now);
  const previous = monthOf(addDays(`${thisMonth}-01`, -1));
  if (role !== ROLES.OWNER && month < previous) throw tooOld();
}
function canEditMonth(month, role, now = clock.now()) {
  try { assertRemarkMonth(month, role, now); return true; } catch { return false; }
}

module.exports = {
  todayIST, isValidISODate, addDays, inclusiveDays, monthOf, isValidMonth, monthRange, formatDMY, assertPaidOnAllowed,
  TEACHING_EDIT_DAYS, weekdayOf, mondayOf, weekRange, monthLabel, assertTeachingDate, assertTeachingWeek, assertRemarkMonth, canEditDate, canEditWeek, canEditMonth, assertNotFutureDate, assertNotFutureMonth, resolveRange,
};
