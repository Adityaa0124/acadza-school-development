const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
require('../../../coaching/models'); // registers every model

function mongoUri() {
  return process.env.TEST_MONGO_URI
    || fs.readFileSync(path.join(os.tmpdir(), 'acadza-schools-jest-mongo-uri.txt'), 'utf8').trim();
}

// Each test file gets its own database, so files can run in parallel.
async function connectTestDb() {
  const dbName = `t_${process.env.JEST_WORKER_ID || 0}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  // Jest's VM sandbox breaks the driver's dynamic import('os'), which silently
  // empties the handshake metadata (server then rejects with "missing driver").
  // Passing the os module explicitly avoids that.
  await mongoose.connect(mongoUri(), { dbName, runtimeAdapters: { os: require('node:os') } });
  // Create collections and indexes up front: unique indexes must exist, and
  // collections should not be created implicitly inside transactions.
  for (const model of Object.values(mongoose.models)) {
    await model.createCollection().catch((e) => { if (e.codeName !== 'NamespaceExists') throw e; });
    await model.syncIndexes();
  }
}

async function clearDb() {
  const cols = Object.values(mongoose.connection.collections);
  await Promise.all(cols.map((c) => c.deleteMany({})));
}

async function closeTestDb() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

module.exports = { connectTestDb, clearDb, closeTestDb };
