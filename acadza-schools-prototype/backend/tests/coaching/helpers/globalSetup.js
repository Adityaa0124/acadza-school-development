const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

module.exports = async () => {
  // A one-node replica set: MongoDB transactions need a replica set.
  const rs = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  globalThis.__MONGO_RS__ = rs;
  process.env.TEST_MONGO_URI = rs.getUri();
  fs.writeFileSync(path.join(os.tmpdir(), 'acadza-schools-jest-mongo-uri.txt'), rs.getUri());
};
