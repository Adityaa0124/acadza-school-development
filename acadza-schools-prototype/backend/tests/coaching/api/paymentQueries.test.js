const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeOwner, makeBatch, makeStudentWithFee, makePayment } = require('../helpers/factories');
const { paidForFee, paidTotals } = require('../../../coaching/services/paymentQueries');

beforeAll(async () => { await connectTestDb(); });
afterEach(async () => { await clearDb(); });
afterAll(async () => { await closeTestDb(); });

describe('paymentQueries', () => {
  test('paidForFee sums valid payments and ignores cancelled ones', async () => {
    const centre = await makeCentre();
    const owner = await makeOwner();
    const batch = await makeBatch(centre);
    const { fee } = await makeStudentWithFee(batch);
    await makePayment(fee, { amount: 40000, recordedBy: owner._id });
    await makePayment(fee, { amount: 25000, recordedBy: owner._id });
    await makePayment(fee, { amount: 10000, status: 'cancelled', recordedBy: owner._id });
    expect(await paidForFee(fee._id)).toBe(65000);
  });

  test('paidForFee is 0 for a fee with no payments', async () => {
    const centre = await makeCentre();
    const batch = await makeBatch(centre);
    const { fee } = await makeStudentWithFee(batch);
    expect(await paidForFee(fee._id)).toBe(0);
  });

  test('paidTotals returns a Map keyed by String(feeId), with no entry for fees without payments', async () => {
    const centre = await makeCentre();
    const owner = await makeOwner();
    const batch = await makeBatch(centre);
    const a = await makeStudentWithFee(batch);
    const b = await makeStudentWithFee(batch, { fee: { academicYear: '2027-28' } });
    await makePayment(a.fee, { amount: 40000, recordedBy: owner._id });
    await makePayment(a.fee, { amount: 25000, recordedBy: owner._id });
    const totals = await paidTotals([a.fee._id, b.fee._id]);
    expect(totals.get(String(a.fee._id))).toBe(65000);
    expect(totals.has(String(b.fee._id))).toBe(false);
  });
});
