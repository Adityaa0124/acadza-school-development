const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const { makeOwner, makeStaff, makeTeacher, makeCentre, makeBatch, makeStudentWithFee } = require('../helpers/factories');
const { User } = require('../../../coaching/models');

let app;
let owner; let staff; let teacher; let staffNoCentre; let centre; let batch; let student; let fee;

beforeAll(async () => {
  await connectTestDb();
  app = createApp();
  centre = await makeCentre();
  batch = await makeBatch(centre);
  owner = await makeOwner();
  staff = await makeStaff(centre);
  teacher = await makeTeacher();
  staffNoCentre = await makeStaff(null);
  ({ student, fee } = await makeStudentWithFee(batch));
});
afterAll(async () => { await clearDb(); await closeTestDb(); });

const X = '0123456789abcdef01234567'; // valid ObjectId that matches nothing
const R = (method, path, roles) => ({ method, path, roles }); // roles allowed (others must get 403)
const routes = [
  R('get', '/auth/me', ['superadmin', 'staff', 'teacher']),
  R('get', '/users', ['superadmin']), R('post', '/users', ['superadmin']),
  R('patch', '/users/X', ['superadmin']), R('post', '/users/X/reset-password', ['superadmin']),
  R('put', '/settings', ['superadmin']), R('post', '/settings/logo', ['superadmin']),
  R('get', '/centres', ['superadmin', 'staff']), R('post', '/centres', ['superadmin']), R('patch', '/centres/X', ['superadmin']),
  R('get', '/batches', ['superadmin', 'staff']), R('get', '/batches/X', ['superadmin', 'staff']),
  R('post', '/batches', ['superadmin']), R('patch', '/batches/X', ['superadmin']), R('delete', '/batches/X', ['superadmin']),
  R('get', '/students', ['superadmin', 'staff']), R('post', '/students', ['superadmin', 'staff']),
  R('get', '/students/phone-check', ['superadmin', 'staff']),
  R('get', '/students/X', ['superadmin', 'staff']), R('patch', '/students/X', ['superadmin', 'staff']),
  R('get', '/students/X/photo', ['superadmin', 'staff']), R('post', '/students/X/photo', ['superadmin', 'staff']),
  R('post', '/students/X/enrolments', ['superadmin', 'staff']), R('post', '/students/X/change-batch', ['superadmin', 'staff']),
  R('get', '/fees/discount-requests', ['superadmin']),
  R('get', '/fees/X', ['superadmin', 'staff']), R('put', '/fees/X/instalments', ['superadmin', 'staff']),
  R('post', '/fees/X/discount', ['superadmin', 'staff']),
  R('post', '/fees/X/discount/approve', ['superadmin']), R('post', '/fees/X/discount/reject', ['superadmin']),
  R('get', '/fees/X/payments', ['superadmin', 'staff']), R('post', '/fees/X/payments', ['superadmin', 'staff']),
  R('get', '/fees/X/admission-form', ['superadmin', 'staff']),
  R('get', '/targets', ['superadmin']), R('put', '/targets', ['superadmin']),
  R('get', '/dashboard', ['superadmin']), R('get', '/dues', ['superadmin', 'staff']),
];

const ROLE_USER = () => ({ superadmin: owner, staff, teacher });
const LEAK = /"password"|tokenVersion|\$2[aby]\$|paymentSeq|"snapshot"/;
const ROLES = ['superadmin', 'staff', 'teacher'];

function call(route, path, user) {
  const req = request(app)[route.method](`/api/v1${path}`);
  return user ? req.set(authHeader(user)) : req;
}

describe.each(routes)('$method $path', (route) => {
  test('anonymous gets 401', async () => {
    const res = await call(route, route.path.replace('X', X));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  const denied = ROLES.filter((r) => !route.roles.includes(r));
  if (denied.length) {
    test.each(denied)('role %s gets 403', async (role) => {
      const res = await call(route, route.path.replace('X', X), ROLE_USER()[role]);
      expect(res.status).toBe(403);
    });
  }

  test.each(route.roles)('role %s is allowed past the gate (no 401/403/500, no secrets in body)', async (role) => {
    const res = await call(route, route.path.replace('X', X), ROLE_USER()[role]);
    expect([401, 403]).not.toContain(res.status);
    expect(res.status).not.toBe(500);
    // Only success bodies can leak data; a 400 may name the field "password" in its details.
    if (res.status < 300) expect(JSON.stringify(res.body)).not.toMatch(LEAK);
  });
});

test('public routes never return 401', async () => {
  for (const [method, path] of [['get', '/api/v1/health'], ['get', '/api/v1/settings/public'], ['get', '/api/v1/settings/logo']]) {
    const res = await request(app)[method](path);
    expect(res.status).not.toBe(401);
  }
  const login = await request(app).post('/api/v1/auth/login').send({});
  expect(login.status).not.toBe(401);
});

test('real records: responses never carry password, token version, hash or snapshot', async () => {
  const checks = [
    [owner, '/api/v1/users'], [owner, '/api/v1/dashboard'], [owner, '/api/v1/batches'],
    [owner, `/api/v1/students/${student._id}`], [owner, `/api/v1/fees/${fee._id}`],
    [staff, `/api/v1/students/${student._id}`], [staff, `/api/v1/fees/${fee._id}`],
    [staff, `/api/v1/fees/${fee._id}/payments`], [staff, '/api/v1/students?q=Rahul'],
    [staff, '/api/v1/dues'], [staff, '/api/v1/auth/me'],
  ];
  for (const [user, path] of checks) {
    const res = await request(app).get(path).set(authHeader(user));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(LEAK);
  }
});

test('staff with no centre gets 403 NO_CENTRE on students, batches and dues', async () => {
  for (const path of ['/api/v1/students', '/api/v1/batches', '/api/v1/dues']) {
    const res = await request(app).get(path).set(authHeader(staffNoCentre));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('NO_CENTRE');
  }
});

test('role is read from the database on every request', async () => {
  const user = await makeStaff(centre);
  const first = await request(app).get('/api/v1/students').set(authHeader(user));
  expect(first.status).toBe(200);
  await User.updateOne({ _id: user._id }, { $set: { role: 'teacher' } });
  const after = await request(app).get('/api/v1/students').set(authHeader(user));
  expect(after.status).toBe(403);
});
