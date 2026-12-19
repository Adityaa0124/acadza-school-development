// Read-only check that the coaching module left the school collections alone.
// Usage: node scripts/verify-school-collections.js <mongoUri>      (prints a report, exit 1 on a problem)
// It only lists indexes and reads documents; it never writes.
const os = require('node:os');
const mongoose = require('mongoose');

// The school indexes as the school schemas define them (unchanged since the prototype).
const EXPECTED_INDEXES = {
  users: ['_id_'],
  leads: ['_id_', 'due_1', 'leadId_1', 'phone_1', 'stage_1'],
  logintracks: ['_id_'],
  tempusers: ['_id_', 'updatedAt_1'],
};
const SCHEMAS = {
  users: () => require('../models/user').schema,
  leads: () => require('../models/lead').schema,
  logintracks: () => require('../models/loginTrack').schema,
  tempusers: () => require('../models/tempUser').schema,
};

async function verifySchoolCollections(db) {
  const problems = [];
  const report = {};
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const [name, expected] of Object.entries(EXPECTED_INDEXES)) {
    if (!existing.has(name)) { report[name] = 'not created yet'; continue; }
    const indexes = (await db.collection(name).indexes()).map((i) => i.name).sort();
    const extra = indexes.filter((i) => !expected.includes(i));
    if (extra.length) problems.push(`${name}: unexpected indexes ${extra.join(', ')}`);
    const allowed = new Set(Object.keys(SCHEMAS[name]().paths).map((p) => p.split('.')[0]).concat(['_id', '__v']));
    const seen = new Set();
    for await (const doc of db.collection(name).find({}, { limit: 1000 })) Object.keys(doc).forEach((k) => seen.add(k));
    const unknown = [...seen].filter((k) => !allowed.has(k));
    if (unknown.length) problems.push(`${name}: fields not in the school schema: ${unknown.join(', ')}`);
    report[name] = { indexes, fields: [...seen].sort() };
  }
  const strangers = [...existing].filter((n) => !EXPECTED_INDEXES[n] && !n.startsWith('coaching_') && !n.startsWith('system.'));
  return { ok: problems.length === 0, problems, report, otherCollections: strangers };
}

module.exports = { verifySchoolCollections, EXPECTED_INDEXES };

if (require.main === module) {
  (async () => {
    const uri = process.argv[2];
    if (!uri) throw new Error('Usage: node scripts/verify-school-collections.js <mongoUri>');
    const conn = await mongoose.createConnection(uri, { runtimeAdapters: { os } }).asPromise();
    try {
      const result = await verifySchoolCollections(conn.db);
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.ok ? 0 : 1;
    } finally { await conn.close(); }
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
