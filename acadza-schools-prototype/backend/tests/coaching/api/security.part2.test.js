const request = require('supertest');
const crypto = require('node:crypto');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { expectNoPrivateData } = require('../helpers/privacy');
const { User, Batch, Fee, AttendanceSession } = require('../../../coaching/models');

let app; let w; let t1; let t2; let tNone; let sNoCentre;
const id = (x) => String(x._id);
const DATE = '2026-12-17';
const SECRET = /\$2[aby]\$|tokenVersion|"password"|"requestId"/;
const SHAPE = /"(standardFee|admittedAt|currentFeeId|history|dob|email|photo)":/;

beforeAll(async () => {
  await connectTestDb();
  app = createApp();
  jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z'));
  await f.makeSettings();
  w = await f.makeTeachingSetup();
  tNone = await f.makeTeacher({ name: 'No Batches' });
  sNoCentre = await f.makeStaff(null, { name: 'No Centre' });
  await f.makeSession(w.JEE1, DATE, [[w.aarav, 'P']], w.tA);
  await f.makeSyllabus(w.JEE1, '2026-12-14', 'Algebra', w.tA);
  t1 = await f.makeTest(w.JEE1, w.tA, { name: 'JEE Test 1' });
  t2 = await f.makeTest(w.NEET1, w.tB, { name: 'NEET Test 1' });
  await f.makeRemark(w.aarav, w.JEE1, '2026-12', 'Good work', w.tA);
});
afterAll(async () => { jest.restoreAllMocks(); await clearDb(); await closeTestDb(); });

const USERS = () => ({ superadmin: w.owner, staff: w.sA, teacher: w.tA });
const ALL = ['superadmin', 'staff', 'teacher']; const OS = ['superadmin', 'staff'];
const ROUTES = () => [
  { method: 'get', title: 'GET /teaching/batches', roles: ALL, path: () => '/teaching/batches' },
  { method: 'get', title: 'GET /teaching/batches/:id', roles: ALL, path: () => `/teaching/batches/${id(w.JEE1)}` },
  { method: 'get', title: 'GET /attendance', roles: ALL, path: () => `/attendance?batchId=${id(w.JEE1)}&date=${DATE}` },
  { method: 'put', title: 'PUT /attendance', roles: ALL, path: () => '/attendance', body: {} },
  { method: 'get', title: 'GET /attendance/sessions', roles: ALL, path: () => `/attendance/sessions?batchId=${id(w.JEE1)}` },
  { method: 'get', title: 'GET /students/:id/attendance', roles: OS, path: () => `/students/${id(w.aarav)}/attendance` },
  { method: 'get', title: 'GET /syllabus', roles: ALL, path: () => `/syllabus?batchId=${id(w.JEE1)}` },
  { method: 'put', title: 'PUT /syllabus', roles: ALL, path: () => '/syllabus', body: {} },
  { method: 'get', title: 'GET /tests', roles: ALL, path: () => `/tests?batchId=${id(w.JEE1)}` },
  { method: 'post', title: 'POST /tests', roles: ALL, path: () => '/tests', body: {} },
  { method: 'get', title: 'GET /tests/:id', roles: ALL, path: () => `/tests/${id(t1)}` },
  { method: 'put', title: 'PUT /tests/:id', roles: ALL, path: () => `/tests/${id(t1)}`, body: {} },
  { method: 'get', title: 'GET /remarks', roles: ALL, path: () => `/remarks?batchId=${id(w.JEE1)}&month=2026-12` },
  { method: 'put', title: 'PUT /remarks', roles: ALL, path: () => '/remarks', body: {} },
  { method: 'get', title: 'GET /parent-updates/weekly', roles: OS, path: () => `/parent-updates/weekly?batchId=${id(w.JEE1)}` },
  { method: 'post', title: 'POST /message-logs', roles: OS, path: () => '/message-logs', body: {} },
  { method: 'get', title: 'GET /report-cards', roles: OS, path: () => `/report-cards?batchId=${id(w.JEE1)}&month=2026-12` },
  { method: 'get', title: 'GET /report-cards/:studentId', roles: OS, path: () => `/report-cards/${id(w.aarav)}?month=2026-12` },
  { method: 'get', title: 'GET /report-cards/:studentId/pdf', roles: OS, path: () => `/report-cards/${id(w.aarav)}/pdf?month=2026-12` },
];

function call(method, path, user, body) {
  let req = request(app)[method](`/api/v1${path}`);
  if (user) req = req.set(authHeader(user));
  if (body !== undefined) req = req.send(body);
  return req;
}

// Teaching routes for one batch, with valid write bodies so a scope 404 is reached (not a 400).
function teachingCalls(batch, student, test) {
  const b = id(batch); const s = id(student);
  return [
    ['get', `/teaching/batches/${b}`],
    ['get', `/attendance?batchId=${b}&date=${DATE}`],
    ['put', '/attendance', { batchId: b, date: DATE, records: [{ studentId: s, status: 'P' }] }],
    ['get', `/attendance/sessions?batchId=${b}`],
    ['get', `/syllabus?batchId=${b}`],
    ['put', '/syllabus', { batchId: b, weekStart: '2026-12-14', topics: 'Biology' }],
    ['get', `/tests?batchId=${b}`],
    ['post', '/tests', { batchId: b, name: 'X', subject: 'Biology', date: DATE, maxMarks: 100, remark: '', marks: [], requestId: crypto.randomUUID() }],
    ['get', `/tests/${id(test)}`],
    ['put', `/tests/${id(test)}`, { name: 'X', subject: 'Biology', date: '2026-12-14', maxMarks: 100, remark: '', marks: [] }],
    ['delete', `/tests/${id(test)}`],
    ['get', `/remarks?batchId=${b}&month=2026-12`],
    ['put', '/remarks', { batchId: b, month: '2026-12', remarks: [{ studentId: s, text: 'x' }] }],
  ];
}

// Staff-only routes (owner and own-centre staff only; a teacher gets 403 here).
function staffCalls(batch, student) {
  const b = id(batch); const s = id(student);
  return [
    ['get', `/students/${s}/attendance`],
    ['get', `/parent-updates/weekly?batchId=${b}`],
    ['post', '/message-logs', { kind: 'weekly', studentId: s, batchId: b, period: '2026-12-14', status: 'sent', requestId: crypto.randomUUID() }],
    ['get', `/report-cards?batchId=${b}&month=2026-12`],
    ['get', `/report-cards/${s}?month=2026-12`],
    ['get', `/report-cards/${s}/pdf?month=2026-12`],
  ];
}

describe('A. role table', () => {
  describe.each(ROUTES())('$method $title', (r) => {
    test('no token gets 401 UNAUTHENTICATED', async () => {
      const res = await call(r.method, r.path(), null, r.body);
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    });

    const denied = ['superadmin', 'staff', 'teacher'].filter((role) => !r.roles.includes(role));
    if (denied.length) {
      test.each(denied)('role %s gets 403', async (role) => {
        const res = await call(r.method, r.path(), USERS()[role], r.body);
        expect(res.status).toBe(403);
      });
    }

    test.each(r.roles)('role %s is allowed past the gate (no 401/403/500, no secrets in success bodies)', async (role) => {
      const res = await call(r.method, r.path(), USERS()[role], r.body);
      expect([401, 403]).not.toContain(res.status);
      expect(res.status).not.toBe(500);
      if (res.status < 300) expect(JSON.stringify(res.body)).not.toMatch(SECRET);
    });
  });
});

describe('B. teacher scope leaks', () => {
  test('tA on NEET1 (teaching routes): all 404', async () => {
    for (const [method, path, body] of teachingCalls(w.NEET1, w.neetStudent, t2)) {
      const res = await call(method, path, w.tA, body);
      expect({ method, path, status: res.status }).toEqual({ method, path, status: 404 });
    }
  });

  test('tNone on JEE1 (teaching routes): all 404', async () => {
    for (const [method, path, body] of teachingCalls(w.JEE1, w.aarav, t1)) {
      const res = await call(method, path, tNone, body);
      expect({ method, path, status: res.status }).toEqual({ method, path, status: 404 });
    }
  });

  test('after reassigning JEE1 to tB: tA gets 404, tB gets 200 (restored afterwards)', async () => {
    await Batch.updateOne({ _id: w.JEE1._id }, { coachingTeacherId: w.tB._id });
    try {
      expect((await call('get', `/teaching/batches/${id(w.JEE1)}`, w.tA)).status).toBe(404);
      expect((await call('get', `/teaching/batches/${id(w.JEE1)}`, w.tB)).status).toBe(200);
    } finally {
      await Batch.updateOne({ _id: w.JEE1._id }, { coachingTeacherId: w.tA._id });
    }
    expect((await call('get', `/teaching/batches/${id(w.JEE1)}`, w.tA)).status).toBe(200);
  });

  test('tA cannot write a NEET student into a JEE1 record: 422 STUDENT_NOT_IN_BATCH, nothing saved', async () => {
    const res = await call('put', '/attendance', w.tA, {
      batchId: id(w.JEE1), date: DATE, records: [{ studentId: id(w.neetStudent), status: 'A' }],
    });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('STUDENT_NOT_IN_BATCH');
    const session = await AttendanceSession.findOne({ batchId: w.JEE1._id, date: DATE }).lean();
    expect(session.records.map((r) => String(r.studentId))).not.toContain(id(w.neetStudent));
  });

  test('tA lists exactly one batch', async () => {
    const res = await call('get', '/teaching/batches', w.tA);
    expect(res.status).toBe(200);
    const list = Array.isArray(res.body.data) ? res.body.data : res.body.data.batches;
    expect(list).toHaveLength(1);
  });

  test('a blocked teacher gets 401 on the next call (restored afterwards)', async () => {
    await User.updateOne({ _id: w.tA._id }, { isBlocked: true });
    try {
      const res = await call('get', '/teaching/batches', w.tA);
      expect(res.status).toBe(401);
    } finally {
      await User.updateOne({ _id: w.tA._id }, { isBlocked: false });
    }
  });
});

describe('C. staff scope', () => {
  test('sB on JEE1 and Aarav: every teaching and staff route is 404', async () => {
    for (const [method, path, body] of [...teachingCalls(w.JEE1, w.aarav, t1), ...staffCalls(w.JEE1, w.aarav)]) {
      const res = await call(method, path, w.sB, body);
      expect({ method, path, status: res.status }).toEqual({ method, path, status: 404 });
    }
  });

  test('staff without centre gets 403 NO_CENTRE on teaching, parent updates and report cards', async () => {
    for (const path of ['/teaching/batches', `/parent-updates/weekly?batchId=${id(w.JEE1)}`, `/report-cards?batchId=${id(w.JEE1)}&month=2026-12`]) {
      const res = await call('get', path, sNoCentre);
      expect({ path, status: res.status, code: res.body.code }).toEqual({ path, status: 403, code: 'NO_CENTRE' });
    }
  });
});

describe('D. private data', () => {
  test('every teacher GET response on JEE1 passes the private-data check and has no fee or account keys', async () => {
    const gets = [
      `/teaching/batches/${id(w.JEE1)}`,
      `/attendance?batchId=${id(w.JEE1)}&date=${DATE}`,
      `/attendance/sessions?batchId=${id(w.JEE1)}`,
      `/syllabus?batchId=${id(w.JEE1)}`,
      `/tests?batchId=${id(w.JEE1)}`,
      `/tests/${id(t1)}`,
      `/remarks?batchId=${id(w.JEE1)}&month=2026-12`,
    ];
    for (const path of gets) {
      const res = await call('get', path, w.tA);
      expect({ path, status: res.status }).toEqual({ path, status: 200 });
      expectNoPrivateData(res.body);
      expect(JSON.stringify(res.body)).not.toMatch(SHAPE);
    }
  });

  test('teachers get 403 on Part 1 routes', async () => {
    const fee = await Fee.findOne({ studentId: w.aarav._id }).lean();
    for (const path of ['/students', `/students/${id(w.aarav)}`, `/fees/${String(fee._id)}`, '/batches', '/dues', `/students/${id(w.aarav)}/photo`]) {
      const res = await call('get', path, w.tA);
      expect({ path, status: res.status }).toEqual({ path, status: 403 });
    }
  });

  test('no success response in the sweep carries a password, token version, hash or requestId', async () => {
    const gets = [
      ['/teaching/batches', w.tA], [`/teaching/batches/${id(w.JEE1)}`, w.owner],
      [`/tests?batchId=${id(w.JEE1)}`, w.sA], [`/report-cards?batchId=${id(w.JEE1)}&month=2026-12`, w.owner],
      [`/parent-updates/weekly?batchId=${id(w.JEE1)}`, w.sA], [`/remarks?batchId=${id(w.JEE1)}&month=2026-12`, w.owner],
    ];
    for (const [path, user] of gets) {
      const res = await call('get', path, user);
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(SECRET);
    }
  });
});

describe('E. mass assignment (write bodies are strict)', () => {
  const attendance = { batchId: () => id(w.JEE1), date: DATE, records: [{ studentId: () => id(w.aarav), status: 'P' }] };
  const withExtra = (base, extra) => ({ ...base, ...extra });
  const build = (base) => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, typeof v === 'function' ? v() : v]));

  test('PUT /attendance rejects takenBy, centreId and editCount', async () => {
    for (const extra of [{ takenBy: id(w.tA) }, { centreId: id(w.A) }, { editCount: 1 }]) {
      const res = await call('put', '/attendance', w.tA, withExtra(build(attendance), extra));
      expect(res.status).toBe(400);
    }
  });

  test('PUT /syllabus rejects updatedBy', async () => {
    const res = await call('put', '/syllabus', w.tA, { batchId: id(w.JEE1), weekStart: '2026-12-14', topics: 'Algebra', updatedBy: id(w.tA) });
    expect(res.status).toBe(400);
  });

  test('POST /tests rejects createdBy and centreId', async () => {
    const base = { batchId: id(w.JEE1), name: 'X', subject: 'Maths', date: DATE, maxMarks: 100, remark: '', marks: [], requestId: crypto.randomUUID() };
    for (const extra of [{ createdBy: id(w.tA) }, { centreId: id(w.A) }]) {
      const res = await call('post', '/tests', w.tA, { ...base, ...extra });
      expect(res.status).toBe(400);
    }
  });

  test('POST /message-logs rejects text, to, channel and status delivered', async () => {
    const base = { kind: 'weekly', studentId: id(w.aarav), batchId: id(w.JEE1), period: '2026-12-14', status: 'sent', requestId: crypto.randomUUID() };
    for (const extra of [{ text: 'hi' }, { to: '919999999999' }, { channel: 'whatsapp_cloud' }, { status: 'delivered' }]) {
      const res = await call('post', '/message-logs', w.sA, { ...base, ...extra });
      expect(res.status).toBe(400);
    }
  });
});

describe('F. owner may edit an older remark month', () => {
  test('owner PUT /remarks for a month older than the window is 200; teacher gets DATE_TOO_OLD', async () => {
    const { student: old } = await f.makeAdmittedStudent(w.JEE1, { name: 'Older Student', admittedAt: '2026-09-01' });
    const body = { batchId: id(w.JEE1), month: '2026-10', remarks: [{ studentId: id(old), text: 'Steady' }] };
    expect((await call('put', '/remarks', w.owner, body)).status).toBe(200);
    expect((await call('put', '/remarks', w.tA, body)).body.code).toBe('DATE_TOO_OLD');
  });
});

// Last: this test deletes t1.
describe('G. delete', () => {
  test('DELETE /tests/:id: other teacher 404, other-centre staff 404, own teacher 204', async () => {
    expect((await call('delete', `/tests/${id(t1)}`, w.tB)).status).toBe(404);
    expect((await call('delete', `/tests/${id(t1)}`, w.sB)).status).toBe(404);
    expect((await call('delete', `/tests/${id(t1)}`, w.tA)).status).toBe(204);
  });
});
