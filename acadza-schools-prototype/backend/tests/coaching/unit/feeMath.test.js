const fm = require('../../../coaching/services/feeMath');

const rahul = (over = {}) => ({
  courseFee: 120000, discount: null, admittedAt: null,
  instalments: [
    { amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 40000, dueDate: '2027-02-17' },
  ],
  ...over,
});
const codeOf = (fn) => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
const admitted = (over = {}) => rahul({ admittedAt: '2026-12-17', ...over });

describe('feeMath.summarizeFee', () => {
  test('1. not admitted, nothing paid: awaiting payment, due today is not overdue', () => {
    const s = fm.summarizeFee(rahul(), 0, '2026-12-17');
    expect(s.status).toBe('awaiting_payment');
    expect(s.payable).toBe(120000);
    expect(s.pending).toBe(120000);
    expect(s.isOverdue).toBe(false);
    expect(s.nextDue).toEqual({ index: 1, amount: 40000, dueDate: '2026-12-17' });
    expect(s.instalments[0].state).toBe('due');
  });

  test('2. admitted, first instalment paid: next due is instalment 2', () => {
    const s = fm.summarizeFee(admitted(), 40000, '2026-12-17');
    expect(s.status).toBe('admitted');
    expect(s.pending).toBe(80000);
    expect(s.instalments.map((i) => i.state)).toEqual(['paid', 'due', 'due']);
    expect(s.nextDue.index).toBe(2);
  });

  test('3. part paid after due date: overdue for the uncovered part', () => {
    const s = fm.summarizeFee(admitted(), 25000, '2026-12-20');
    expect(s.instalments[0]).toMatchObject({ covered: 25000, state: 'overdue' });
    expect(s.overdueAmount).toBe(15000);
    expect(s.isOverdue).toBe(true);
    expect(s.nextDue).toEqual({ index: 1, amount: 15000, dueDate: '2026-12-17' });
  });

  test('4. part paid on the due date: part_paid, not overdue', () => {
    const s = fm.summarizeFee(admitted(), 25000, '2026-12-17');
    expect(s.instalments[0].state).toBe('part_paid');
    expect(s.isOverdue).toBe(false);
  });

  test('5. paid one instalment, second overdue: overdue amount is the second instalment', () => {
    const s = fm.summarizeFee(admitted(), 40000, '2027-01-20');
    expect(s.instalments.map((i) => i.state)).toEqual(['paid', 'overdue', 'due']);
    expect(s.overdueAmount).toBe(40000);
    expect(s.isOverdue).toBe(true);
  });

  test('6. payments fill instalments in order: instalment 2 part covered', () => {
    const s = fm.summarizeFee(admitted(), 65000, '2027-01-20');
    expect(s.instalments[1].covered).toBe(25000);
    expect(s.overdueAmount).toBe(15000);
  });

  test('7. fully paid: pending 0, all paid, nothing next due, not overdue', () => {
    const s = fm.summarizeFee(admitted(), 120000, '2027-03-01');
    expect(s.pending).toBe(0);
    expect(s.instalments.every((i) => i.state === 'paid')).toBe(true);
    expect(s.nextDue).toBeNull();
    expect(s.isOverdue).toBe(false);
  });

  test('8. not admitted is never overdue', () => {
    const s = fm.summarizeFee(rahul(), 0, '2027-03-01');
    expect(s.isOverdue).toBe(false);
    expect(s.overdueAmount).toBe(0);
  });

  test('9. approved discount lowers payable and matches the plan', () => {
    const fee = rahul({
      discount: { amount: 20000, status: 'approved' },
      instalments: [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 20000, dueDate: '2027-02-17' }],
    });
    const s = fm.summarizeFee(fee, 0, '2026-12-17');
    expect(s.payable).toBe(100000);
    expect(s.discountApproved).toBe(20000);
    expect(s.planMismatch).toBe(false);
  });

  test('10. pending discount does not reduce the planned fee', () => {
    const fee = rahul({
      discount: { amount: 20000, status: 'pending' },
      instalments: [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 20000, dueDate: '2027-02-17' }],
    });
    const s = fm.summarizeFee(fee, 0, '2026-12-17');
    expect(s.payable).toBe(120000);
    expect(s.discountPending).toBe(20000);
    expect(s.plannedTotal).toBe(100000);
    expect(s.planMismatch).toBe(true);
  });

  test('11. rejected discount leaves the plan not adding up: flagged, payable unchanged', () => {
    const fee = rahul({
      discount: { amount: 20000, status: 'rejected' },
      instalments: [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 20000, dueDate: '2027-02-17' }],
    });
    const s = fm.summarizeFee(fee, 0, '2026-12-17');
    expect(s.planMismatch).toBe(true);
    expect(s.payable).toBe(120000);
  });

  test('12. approved discount fully paid: pending 0, not overdue', () => {
    const fee = admitted({ discount: { amount: 20000, status: 'approved' } });
    const s = fm.summarizeFee(fee, 100000, '2027-03-01');
    expect(s.pending).toBe(0);
    expect(s.isOverdue).toBe(false);
    expect(s.nextDue).toBeNull();
  });

  test('20. continuation fee is continuing from the start, never awaiting payment', () => {
    const s = fm.summarizeFee(rahul({ kind: 'continuation' }), 0, '2026-12-17');
    expect(s.status).toBe('continuing');
  });

  test('21. continuation dues are followed up like any other', () => {
    const s = fm.summarizeFee(rahul({ kind: 'continuation' }), 40000, '2027-01-20');
    expect(s.isOverdue).toBe(true);
    expect(s.overdueAmount).toBe(40000);
  });
});

describe('feeMath.statusOf and fee helpers', () => {
  test('22. statusOf: awaiting without admittedAt, admitted with it', () => {
    expect(fm.statusOf({ kind: 'admission', admittedAt: null })).toBe('awaiting_payment');
    expect(fm.statusOf({ admittedAt: '2026-12-17' })).toBe('admitted');
  });

  test('payableOf ignores a rejected discount', () => {
    expect(fm.payableOf(rahul({ discount: { amount: 20000, status: 'rejected' } }))).toBe(120000);
  });
});

describe('feeMath.validateInstalments', () => {
  test('13. wrong number of instalments is rejected', () => {
    expect(codeOf(() => fm.validateInstalments([], 120000))).toBe('INSTALMENT_COUNT');
    const four = [1, 2, 3, 4].map((k) => ({ amount: 30000, dueDate: `2027-0${k}-17` }));
    expect(codeOf(() => fm.validateInstalments(four, 120000))).toBe('INSTALMENT_COUNT');
  });

  test('14. sum mismatch is rejected and the message shows both totals', () => {
    const plan = [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 70000, dueDate: '2027-01-17' }];
    expect(codeOf(() => fm.validateInstalments(plan, 120000))).toBe('INSTALMENT_SUM_MISMATCH');
    expect(() => fm.validateInstalments(plan, 120000)).toThrow(/₹1,10,000.*₹1,20,000/);
  });

  test('15. same dates are rejected', () => {
    const plan = [{ amount: 60000, dueDate: '2026-12-17' }, { amount: 60000, dueDate: '2026-12-17' }];
    expect(codeOf(() => fm.validateInstalments(plan, 120000))).toBe('INSTALMENT_DATES_ORDER');
  });

  test('16. fractional amount or impossible date is a validation error', () => {
    const frac = [{ amount: 40000.5, dueDate: '2026-12-17' }, { amount: 79999.5, dueDate: '2027-01-17' }];
    const badDate = [{ amount: 120000, dueDate: '2026-02-30' }];
    expect(codeOf(() => fm.validateInstalments(frac, 120000))).toBe('VALIDATION_ERROR');
    expect(codeOf(() => fm.validateInstalments(badDate, 120000))).toBe('VALIDATION_ERROR');
  });

  test('17. a valid plan comes back as clean copies', () => {
    const plan = rahul().instalments;
    expect(fm.validateInstalments(plan, 120000)).toEqual(plan);
  });
});

describe('feeMath.validateDiscount', () => {
  test('18. discount must be at least 1 and below the course fee', () => {
    expect(codeOf(() => fm.validateDiscount({ courseFee: 120000, amount: 120000, paid: 0 }))).toBe('DISCOUNT_TOO_LARGE');
    expect(codeOf(() => fm.validateDiscount({ courseFee: 120000, amount: 0, paid: 0 }))).toBe('DISCOUNT_TOO_LARGE');
  });

  test('19. discount may not push payable below what is paid', () => {
    expect(codeOf(() => fm.validateDiscount({ courseFee: 120000, amount: 90000, paid: 40000 }))).toBe('DISCOUNT_BELOW_PAID');
    expect(codeOf(() => fm.validateDiscount({ courseFee: 120000, amount: 80000, paid: 40000 }))).toBe('OK');
  });
});

test('nextDue never asks for more than is pending after an approved discount', () => {
  const s = fm.summarizeFee(admitted({ discount: { amount: 20000, status: 'approved' } }), 80000, '2026-12-17');
  expect(s.pending).toBe(20000);
  expect(s.nextDue.amount).toBe(20000);
});

test('coversAdmission and summarizeFee agree on the admission threshold', () => {
  const fee = rahul();
  expect(fm.admissionThreshold(fee)).toBe(40000);
  for (const [paid, covers] of [[39999, false], [40000, true], [40001, true]]) {
    expect(fm.coversAdmission(fee, paid)).toBe(covers);
    expect(fm.summarizeFee(fee, paid, '2026-12-17').admissionRemaining === 0).toBe(covers);
  }
  expect(fm.admissionThreshold(rahul({ discount: { amount: 90000, status: 'approved' } }))).toBe(30000);
});

test('buildDiscount: owner approves at once, staff only requests', () => {
  const now = new Date('2026-12-17T06:30:00.000Z');
  const input = { amount: 10000, reason: 'Merit' };
  expect(fm.buildDiscount({ id: 'o1', role: 'superadmin' }, input, now)).toEqual({ amount: 10000, reason: 'Merit', status: 'approved', requestedBy: 'o1', requestedAt: now, approvedBy: 'o1', decidedBy: 'o1', decidedAt: now });
  expect(fm.buildDiscount({ id: 's1', role: 'staff' }, input, now)).toEqual({ amount: 10000, reason: 'Merit', status: 'pending', requestedBy: 's1', requestedAt: now, approvedBy: null, decidedBy: null, decidedAt: null });
});
