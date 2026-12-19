const mongoose = require('mongoose');
const models = require('../models');

// Only the 15 coaching models: the school collections (users, leads, logintracks, tempusers)
// share the database and their indexes are not ours to touch.
async function syncCoachingIndexes() {
  for (const model of Object.values(models).filter((m) => typeof m.syncIndexes === 'function')) {
    await model.createCollection().catch((e) => { if (e.codeName !== 'NamespaceExists') throw e; });
    await model.syncIndexes();
  }
}
async function connectDb(uri) {
  await mongoose.connect(uri);
  await syncCoachingIndexes();
}
async function disconnectDb() { await mongoose.disconnect(); }
module.exports = { connectDb, disconnectDb, syncCoachingIndexes };
