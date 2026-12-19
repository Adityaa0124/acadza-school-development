import { addDaysISO, parseRupees, todayIST } from './format';

const PHONE = /^[6-9]\d{9}$/;

export function addMonthsIso(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

// Integer split: remainder goes on the last instalment. Dates: today, +1 month, +2 months.
export function splitIntoThree(total, today = todayIST()) {
  const base = Math.floor(total / 3);
  const amounts = [base, base, total - 2 * base];
  return amounts.map((amount, i) => ({ amount: String(amount), dueDate: addMonthsIso(today, i) }));
}

export function normalisePhone(text) {
  return String(text || '').replace(/[\s+-]/g, '').replace(/^91(?=\d{10}$)/, '');
}

export function isValidPhone(text) {
  return PHONE.test(normalisePhone(text));
}

// A staff discount is only a request, so the plan must cover the full fee until the owner approves it.
export function feeToPlan(standardFee, discountAmount, role) {
  return standardFee - (role === 'superadmin' ? discountAmount : 0);
}

// Decision 1 (docs/decisions/part-3-review-fixes.md): continuation and restart into a year open on 1 April of its start year.
export function yearOpensOn(academicYear) {
  return `${academicYear.slice(0, 4)}-04-01`;
}

// Owner may back-date any amount; staff only 7 days back (the backend re-checks).
export function paymentMinDate(role, today = todayIST()) {
  return role === 'superadmin' ? '' : addDaysISO(today, -7);
}

export function validateStudentStep(value, role) {
  const errors = {};
  if (!value.name.trim()) errors.name = 'Enter the student name.';
  if (!value.grade.trim()) errors.grade = 'Enter the class.';
  if (!value.parentName.trim()) errors.parentName = 'Enter the parent or guardian name.';
  if (!value.parentRelation) errors.parentRelation = 'Choose the relation.';
  if (!isValidPhone(value.parentPhone)) errors.parentPhone = 'Enter a valid 10-digit mobile number.';
  if (!value.sameWhatsapp && !isValidPhone(value.parentWhatsapp)) errors.parentWhatsapp = 'Enter a valid 10-digit mobile number.';
  if (value.phone && !isValidPhone(value.phone)) errors.phone = 'Enter a valid 10-digit mobile number.';
  if (role === 'superadmin' && !value.centreId) errors.centreId = 'Choose the centre.';
  if (!value.batchId) errors.batchId = 'Choose a batch.';
  return errors;
}

export function buildRegisterBody(value, discount, instalments, requestId) {
  const body = {
    name: value.name.trim(),
    grade: value.grade.trim(),
    parentName: value.parentName.trim(),
    parentRelation: value.parentRelation,
    parentPhone: normalisePhone(value.parentPhone),
    parentWhatsapp: normalisePhone(value.sameWhatsapp ? value.parentPhone : value.parentWhatsapp),
    batchId: value.batchId,
    instalments: instalments.map((i) => ({ amount: parseRupees(i.amount), dueDate: i.dueDate })),
    requestId,
  };
  const optional = {
    dob: value.dob,
    school: value.school.trim(),
    phone: normalisePhone(value.phone),
    email: value.email.trim(),
  };
  for (const [key, val] of Object.entries(optional)) {
    if (val) body[key] = val;
  }
  if (discount.enabled) body.discount = { amount: parseRupees(discount.amount), reason: discount.reason.trim() };
  return body;
}
