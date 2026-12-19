const { buildAdmissionSnapshot } = require('../../../coaching/services/admissionFormService');

test('snapshot is plain data and excludes a pending discount', () => {
  const fee = { academicYear: '2026-27', courseFee: 120000, discount: { amount: 10000, status: 'pending', reason: 'x' }, instalments: [{ amount: 120000, dueDate: '2026-12-17' }] };
  const payment = { amount: 40000, paidOn: '2026-12-17', method: 'cash' };
  const s = buildAdmissionSnapshot({ settings: { coachingName: 'Sharma Classes', logo: null }, student: { regNo: '2026-0001', photo: 'p.png' }, centre: {}, batch: { schedule: { days: [], time: '' } }, fee, summary: { payable: 120000, paid: 40000, pending: 80000 }, payment, generatedAt: new Date('2026-12-17T06:30:00.000Z') });
  expect(s).toMatchObject({ version: 1, regNo: '2026-0001', admittedOn: payment.paidOn, student: { photo: 'p.png' }, fee: { discount: 0, paidOnAdmission: 40000, pendingOnAdmission: 80000 }, generatedAt: '2026-12-17T06:30:00.000Z' });
  expect(s.instalments).toEqual(fee.instalments);
  expect(JSON.parse(JSON.stringify(s))).toEqual(s);
});

test('approved discount and reason appear on the form', () => { const s = buildAdmissionSnapshot({ settings: {}, student: {}, centre: {}, batch: {}, fee: { courseFee: 120000, discount: { amount: 10000, status: 'approved', reason: 'Sibling' }, instalments: [] }, summary: { payable: 110000, paid: 1, pending: 109999 }, payment: { amount: 1, paidOn: '2026-12-17', method: 'cash' }, generatedAt: new Date('2026-12-17T06:30:00.000Z') }); expect(s.fee).toMatchObject({ discount: 10000, discountReason: 'Sibling' }); });
