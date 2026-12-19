import { addDaysISO } from './format';

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parts = (iso) => iso.split('-').map(Number);
export function mondayOfISO(iso) { const [y, m, d] = parts(iso); const idx = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; return addDaysISO(iso, -idx); }
export function weekLabel(monday) {
  const end = addDaysISO(monday, 6);
  const [y1, m1, d1] = parts(monday); const [y2, m2, d2] = parts(end);
  if (y1 !== y2) return `${d1} ${SHORT[m1 - 1]} ${y1} – ${d2} ${SHORT[m2 - 1]} ${y2}`;
  if (m1 !== m2) return `${d1} ${SHORT[m1 - 1]} – ${d2} ${SHORT[m2 - 1]} ${y2}`;
  return `${d1}–${d2} ${SHORT[m1 - 1]} ${y1}`;
}
export function previousMonth(month) { const [y, m] = parts(month); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; }
export function countStatuses(rows) {
  const c = { total: rows.length, marked: 0, present: 0, absent: 0, late: 0 };
  for (const r of rows) { if (!r.status) continue; c.marked += 1; if (r.status === 'P') c.present += 1; if (r.status === 'A') c.absent += 1; if (r.status === 'L') c.late += 1; }
  return c;
}
export const percentText = (p) => (p === null || p === undefined ? 'No classes yet' : `${p}%`);
export function parseMarks(text, maxMarks) {
  const t = String(text ?? '').trim();
  if (t === '' || /^ab$/i.test(t)) return { ok: true, value: null };
  if (!/^-?\d+(\.\d+)?$/.test(t)) return { ok: false, error: 'Enter a number, or leave empty for absent' };
  if (/\.\d{3,}$/.test(t)) return { ok: false, error: 'Use at most 2 decimals' };
  const v = Number(t);
  if (v > maxMarks) return { ok: false, error: `More than ${maxMarks}` };
  if (v < -maxMarks) return { ok: false, error: `Less than -${maxMarks}` };
  return { ok: true, value: v };
}
export function greeting(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(now));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
// Opens WhatsApp in a new tab. Returns false when the browser blocked the pop-up.
export function openLink(link, win = window) {
  const w = win.open(link, '_blank');
  if (!w) return false;
  w.opener = null; // the opened page cannot control ours
  return true;
}
export const MESSAGE_STATUS_LABEL = { sent: 'Sent', failed: 'Could not send', not_sent: 'Not sent' };
// "Mon, Wed, Fri · 4:00 PM" from a batch schedule { days[], time 'HH:MM' }. '' when empty.
export function scheduleLabel(schedule) {
  const days = schedule?.days?.length ? schedule.days.join(', ') : '';
  const match = /^(\d{2}):(\d{2})$/.exec(schedule?.time || '');
  let time = '';
  if (match) {
    const h = Number(match[1]);
    time = `${h % 12 || 12}:${match[2]} ${h < 12 ? 'AM' : 'PM'}`;
  }
  return [days, time].filter(Boolean).join(' · ');
}
// Index of the first parent with no message logged yet, or 0 when every parent has one.
export function firstNotSent(items) {
  const i = items.findIndex((it) => !it.lastLog);
  return i < 0 ? 0 : i;
}
