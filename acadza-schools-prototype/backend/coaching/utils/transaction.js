const mongoose = require('mongoose');

// Runs fn inside a transaction; fn gets the session, and its return value is returned.
async function inTransaction(fn) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => { result = await fn(session); });
  } finally {
    await session.endSession();
  }
  return result;
}

module.exports = { inTransaction };
