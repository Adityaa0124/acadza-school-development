const { Counter } = require('../models');

// Create the counter outside any transaction: concurrent upserts inside
// transactions can fail with duplicate-key errors that are not retried.
async function ensureCounter(year) {
  try {
    await Counter.updateOne({ _id: `regNo:${year}` }, { $setOnInsert: { seq: 0 } }, { upsert: true });
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
}

// Must be called inside a transaction (session). Concurrent callers conflict on
// the counter document; MongoDB aborts one and withTransaction retries it.
async function nextRegNo(year, session) {
  const c = await Counter.findOneAndUpdate({ _id: `regNo:${year}` }, { $inc: { seq: 1 } }, { returnDocument: 'after', session });
  if (!c) throw new Error(`Counter regNo:${year} missing; call ensureCounter first`);
  return `${year}-${String(c.seq).padStart(4, '0')}`;
}

module.exports = { ensureCounter, nextRegNo };
