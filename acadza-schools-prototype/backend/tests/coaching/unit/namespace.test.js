const mongoose = require('mongoose');
const models = require('../../../coaching/models');

// The coaching app must be able to share a database and a process with the school app without any name clash.
test('every coaching model and collection carries the coaching prefix', () => {
  const list = Object.values(models).filter((m) => typeof m.syncIndexes === 'function');
  expect(list).toHaveLength(15);
  for (const m of list) {
    expect(m.modelName).toMatch(/^Coaching[A-Z]/);
    expect(m.collection.name).toMatch(/^coaching_[a-z]+$/);
  }
  expect(Object.keys(mongoose.models).every((n) => n.startsWith('Coaching'))).toBe(true);
});

test('coaching users are stored apart from school users and tagged with their product', () => {
  const user = new models.User({ username: 'x' });
  expect(user.orgType).toBe('coaching');
  expect(models.User.collection.name).toBe('coaching_users');
});

/* ---- One app with the school prototype: nothing coaching may touch or reuse school names. ---- */
const fs = require('node:fs');
const path = require('node:path');

const SCHOOL_COLLECTIONS = ['users', 'leads', 'logintracks', 'tempusers'];
const SCHOOL_MODELS = ['User', 'Lead', 'LoginTrack', 'TempUser'];
const COACHING_DIR = path.resolve(__dirname, '../../../coaching');
const coachingModels = () => Object.values(models).filter((m) => typeof m.syncIndexes === 'function');

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : jsFiles(p);
    return e.name.endsWith('.js') ? [p] : [];
  });
}

test('no coaching collection uses a school collection name', () => {
  for (const m of coachingModels()) expect(SCHOOL_COLLECTIONS).not.toContain(m.collection.name);
});

// Every path with a ref, sub-documents included: [model, path, ref].
function refs() {
  const out = [];
  const walk = (modelName, schema, prefix) => schema.eachPath((p, type) => {
    const inner = type.embeddedSchemaType || type.caster;
    const ref = type.options.ref || (inner && inner.options && inner.options.ref);
    if (ref) out.push([modelName, `${prefix}${p}`, ref]);
    if (type.schema) walk(modelName, type.schema, `${prefix}${p}.`);
  });
  for (const m of coachingModels()) walk(m.modelName, m.schema, '');
  return out;
}

test('every reference in a coaching model points at a coaching model', () => {
  const list = refs();
  expect(list.length).toBeGreaterThanOrEqual(44); // the sub-document refs (records.studentId, ...) are seen too
  for (const [model, p, ref] of list) expect(`${model}.${p} -> ${ref}`).toMatch(/-> Coaching[A-Z]/);
});

test('an id field that points at a coaching person is named coaching...Id', () => {
  const people = refs().filter(([, p, ref]) => ref === 'CoachingUser' && p.endsWith('Id'));
  expect(people.map(([m, p]) => `${m}.${p}`)).toContain('CoachingBatch.coachingTeacherId');
  for (const [m, p] of people) expect(`${m}.${p}`).toMatch(/(^|\.)coaching[A-Z]\w*Id$/);
});

test('coaching code never requires school code nor names a school collection or model', () => {
  const files = jsFiles(COACHING_DIR);
  expect(files.length).toBeGreaterThan(50);
  const bad = [];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    for (const [, spec] of src.matchAll(/require\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
      const target = path.resolve(path.dirname(file), spec);
      if (!target.startsWith(COACHING_DIR + path.sep)) bad.push(`${file}: requires ${spec}`);
    }
    for (const name of SCHOOL_COLLECTIONS) {
      if (new RegExp(`(['"\`])${name}\\1`).test(src)) bad.push(`${file}: names school collection ${name}`);
    }
    for (const name of SCHOOL_MODELS) {
      if (new RegExp(`(model\\(|ref:)\\s*['"]${name}['"]`).test(src)) bad.push(`${file}: uses school model ${name}`);
    }
  }
  expect(bad).toEqual([]);
});
