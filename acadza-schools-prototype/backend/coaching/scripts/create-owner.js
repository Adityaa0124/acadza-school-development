// Usage (Git Bash):  OWNER_PASSWORD='choose-a-strong-one' npm run create-owner -- --username owner --name "Owner Name" [--phone 98xxxxxxxx] [--reset]
// The password is read from the OWNER_PASSWORD environment variable so it is not saved in shell history arguments.
const { getConfig, assertConfig } = require('../config/env');
const { connectDb, disconnectDb } = require('../config/db');
const { createOwner } = require('../services/bootstrapService');

function arg(name) { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : undefined; }

(async () => {
  const cfg = getConfig(); assertConfig(cfg);
  await connectDb(cfg.mongoUri);
  const owner = await createOwner({
    username: arg('username'), name: arg('name'), phone: arg('phone'),
    password: process.env.OWNER_PASSWORD, reset: process.argv.includes('--reset'),
  });
  console.log(`Owner account ready: ${owner.username}`);
  await disconnectDb();
})().catch(async (e) => { console.error(`Failed: ${e.message}`); await disconnectDb().catch(() => {}); process.exit(1); });
