const { approvedDiscount } = require('./feeMath');
const { formatINR } = require('../utils/money');
const { formatDMY, todayIST } = require('../utils/dates');

function buildAdmissionSnapshot({ settings, student, centre, batch, fee, summary, payment, generatedAt }) {
  const discount = approvedDiscount(fee);
  return {
    version: 1, coachingName: String(settings.coachingName || ''), logo: settings.logo ?? null,
    regNo: String(student.regNo || ''), admittedOn: payment.paidOn, academicYear: fee.academicYear,
    student: { name: String(student.name || ''), dob: student.dob ?? null, grade: String(student.grade || ''), school: String(student.school || ''), phone: student.phone ?? null, email: String(student.email || ''), photo: student.photo ?? null },
    parent: { name: String(student.parentName || ''), relation: String(student.parentRelation || ''), phone: student.parentPhone ?? null, whatsapp: student.parentWhatsapp ?? null },
    centre: { name: String(centre.name || ''), address: String(centre.address || '') },
    batch: { name: String(batch.name || ''), course: String(batch.course || ''), grade: String(batch.grade || ''), schedule: { days: [...(batch.schedule?.days || [])], time: String(batch.schedule?.time || '') } },
    fee: { courseFee: fee.courseFee, discount, discountReason: discount ? String(fee.discount.reason || '') : '', payable: summary.payable, paidOnAdmission: summary.paid, pendingOnAdmission: summary.pending },
    firstPayment: { amount: payment.amount, paidOn: payment.paidOn, method: payment.method, reference: String(payment.reference || '') },
    instalments: fee.instalments.map(({ amount, dueDate }) => ({ amount, dueDate })), generatedAt: generatedAt.toISOString(),
  };
}

const METHOD_LABEL = { cash: 'Cash', cheque: 'Cheque', transfer: 'Bank transfer', online: 'Online' };
const dash = (v) => (v === null || v === undefined || v === '' ? '-' : String(v));

function admissionFormRows(s) {
  const schedule = s.batch.schedule && s.batch.schedule.days && s.batch.schedule.days.length
    ? `${s.batch.schedule.days.join(', ')}${s.batch.schedule.time ? ` at ${s.batch.schedule.time}` : ''}` : '-';
  const pay = s.firstPayment;
  return {
    title: 'ADMISSION FORM',
    header: {
      coachingName: s.coachingName || 'Coaching name not set',
      centreLine: [s.centre.name, s.centre.address].filter(Boolean).join(', '),
      regNo: s.regNo, academicYear: s.academicYear, admittedOn: formatDMY(s.admittedOn),
    },
    sections: [
      { title: 'Student', rows: [
        ['Name', dash(s.student.name)], ['Date of birth', dash(formatDMY(s.student.dob))],
        ['Class', dash(s.student.grade)], ['School', dash(s.student.school)],
        ['Mobile', dash(s.student.phone)], ['Email', dash(s.student.email)],
      ] },
      { title: 'Parent / guardian', rows: [
        ['Name', dash(s.parent.name)], ['Relation', dash(s.parent.relation)],
        ['Mobile', dash(s.parent.phone)], ['WhatsApp', dash(s.parent.whatsapp)],
      ] },
      { title: 'Course', rows: [
        ['Centre', dash(s.centre.name)], ['Batch', dash(s.batch.name)],
        ['Course', dash(s.batch.course)], ['Class', dash(s.batch.grade)],
        ['Academic year', dash(s.academicYear)], ['Schedule', schedule],
      ] },
      { title: 'Fees', rows: [
        ['Total course fee', formatINR(s.fee.courseFee)],
        ['Discount', s.fee.discount ? `${formatINR(s.fee.discount)} (${dash(s.fee.discountReason)})` : formatINR(0)],
        ['Fee payable', formatINR(s.fee.payable)],
        ['Paid on admission', `${formatINR(s.fee.paidOnAdmission)} on ${formatDMY(pay.paidOn)} by ${METHOD_LABEL[pay.method] || pay.method}${pay.reference ? ` (ref. ${pay.reference})` : ''}`],
        ['Pending', formatINR(s.fee.pendingOnAdmission)],
      ] },
    ],
    instalments: s.instalments.map((i, k) => [String(k + 1), formatDMY(i.dueDate), formatINR(i.amount)]),
    signatures: ['Parent / guardian signature', `For ${s.coachingName || 'the coaching'} (authorised signatory)`],
    footer: `Generated on ${formatDMY(todayIST(new Date(s.generatedAt)))} from the admission record. This form shows the admission day and does not change after later payments.`,
  };
}

const admissionFormFileName = (s) => `admission-form-${s.regNo}-${s.academicYear}.pdf`.replace(/[^A-Za-z0-9._-]/g, '_');

module.exports = { buildAdmissionSnapshot, admissionFormRows, admissionFormFileName };
