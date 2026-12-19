export const STATUS_LABEL = {
  awaiting_payment: 'Awaiting payment',
  part_paid_not_admitted: 'Part paid, not admitted',
  admitted: 'Admitted',
  continuing: 'Continuing',
  closed_never_paid: 'Closed, never paid',
};
export const METHOD_LABEL = { cash: 'Cash', cheque: 'Cheque', transfer: 'Bank transfer', online: 'Online' };
export const ROLE_LABEL = { superadmin: 'Owner', staff: 'Staff', teacher: 'Teacher' };

const MAX_RUPEES = 10000000;

export function formatINR(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '-';
  const digits = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.abs(n));
  return `${n < 0 ? '-' : ''}₹${digits}`;
}

export function formatDate(iso) {
  if (!iso) return '-';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function parseRupees(text) {
  const cleaned = String(text).replace(/[\s,₹]/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value <= MAX_RUPEES ? value : null;
}

export function todayIST(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function currentMonthIST(now = new Date()) {
  return todayIST(now).slice(0, 7);
}

export function currentAcademicYear(todayIso = todayIST()) {
  const year = Number(todayIso.slice(0, 4));
  const month = Number(todayIso.slice(5, 7));
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

export function errorText(err) {
  return err?.message || 'Something went wrong. Please try again.';
}
// "JEE Batch 1 (2026-27)": the year tells apart batches that share a name.
export function batchLabel(batch) {
  return batch.academicYear ? `${batch.name} (${batch.academicYear})` : batch.name;
}

export function addDaysISO(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

// Previous, current and next academic year.
export function academicYearOptions(today = todayIST()) {
  const start = Number(currentAcademicYear(today).slice(0, 4));
  return [start - 1, start, start + 1].map((y) => `${y}-${String(y + 1).slice(-2)}`);
}
