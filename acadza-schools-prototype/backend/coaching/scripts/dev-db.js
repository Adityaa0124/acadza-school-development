// Starts a local one-node MongoDB replica set with data kept in backend/.data/db.
// Usage: npm run db   (leave the window open; Ctrl+C to stop)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const mongoose = require('mongoose');
const { MongoBinary } = require('mongodb-memory-server');

const PORT = Number(process.env.DEV_DB_PORT || 27117);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const dbPath = path.resolve(__dirname, '../..', '.data', 'db');
  fs.mkdirSync(dbPath, { recursive: true });
  const bin = await MongoBinary.getPath();
  const child = spawn(bin, ['--replSet', 'rs0', '--dbpath', dbPath, '--port', String(PORT), '--bind_ip', '127.0.0.1'], { stdio: 'inherit' });
  child.on('exit', (code) => process.exit(code ?? 0));
  process.on('SIGINT', () => child.kill('SIGINT'));

  const client = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${PORT}/?directConnection=true`);
  for (let i = 0; i < 30; i += 1) {
    try { await client.connect(); break; } catch { await sleep(1000); }
  }
  const admin = client.db('admin');
  try {
    await admin.command({ replSetGetStatus: 1 });
  } catch (e) {
    if (e.code !== 94) throw e; // 94 = NotYetInitialized: first start only
    await admin.command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${PORT}` }] } });
  }
  await client.close();
  console.log(`\nMongoDB ready: mongodb://127.0.0.1:${PORT}/lms_integration?replicaSet=rs0\n`);
})().catch((err) => { console.error(err); process.exit(1); });
