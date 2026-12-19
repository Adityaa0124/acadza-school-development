const fs = require('node:fs');
const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const clock = require('../../../coaching/utils/clock');
const { makeOwner, makeStaff, makeCentre } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { PNG_1x1, JPEG_HEADER_ONLY, TEXT_AS_JPG } = require('../helpers/fixtures');
const path = require('node:path');
const { Setting, Fee } = require('../../../coaching/models');
const { imagePath, detectImageType } = require('../../../coaching/services/fileService');
const { MAX_IMAGE_BYTES } = require('../../../coaching/middlewares/upload');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const binary = (res, cb) => { const d = []; res.on('data', (x) => d.push(x)); res.on('end', () => cb(null, Buffer.concat(d))); };

const uploadLogo = (token, buf, opts = {}) => request(app)
  .post('/api/v1/settings/logo')
  .set(token ? { Authorization: token } : {})
  .attach('logo', buf, { filename: 'logo.png', contentType: 'image/png', ...opts });

describe('GET /settings/public', () => {
  test('is public and returns defaults when nothing is saved', async () => {
    const res = await request(app).get('/api/v1/settings/public');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ coachingName: '', hasLogo: false });
  });
});

describe('PUT /settings', () => {
  test('staff are forbidden, owner can set the coaching name', async () => {
    const centre = await makeCentre();
    const staff = await makeStaff(centre);
    const owner = await makeOwner();

    const denied = await request(app).put('/api/v1/settings').set(authHeader(staff)).send({ coachingName: 'Sharma Classes' });
    expect(denied.status).toBe(403);

    const res = await request(app).put('/api/v1/settings').set(authHeader(owner)).send({ coachingName: '  Sharma Classes  ' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ coachingName: 'Sharma Classes', hasLogo: false });

    const pub = await request(app).get('/api/v1/settings/public');
    expect(pub.body.data.coachingName).toBe('Sharma Classes');
  });

  test('rejects empty name and unknown keys', async () => {
    const owner = await makeOwner();
    const empty = await request(app).put('/api/v1/settings').set(authHeader(owner)).send({ coachingName: '' });
    expect(empty.status).toBe(400);
    expect(empty.body.code).toBe('VALIDATION_ERROR');

    const extra = await request(app).put('/api/v1/settings').set(authHeader(owner)).send({ coachingName: 'x', logo: 'y' });
    expect(extra.status).toBe(400);
  });
});

describe('logo upload', () => {
  test('owner uploads a PNG and it is served back byte for byte', async () => {
    const owner = await makeOwner();
    const up = await uploadLogo(authHeader(owner).Authorization, PNG_1x1);
    expect(up.status).toBe(200);
    expect(up.body.data.hasLogo).toBe(true);

    const res = await request(app).get('/api/v1/settings/logo').buffer(true).parse(binary);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^image\/png/);
    expect(Buffer.compare(res.body, PNG_1x1)).toBe(0);
  });

  // Rule changed (review fix D): the old file goes unless an admission form snapshot still prints it.
  test('a second upload gets a new name; the old file is deleted unless an admission form uses it', async () => {
    const owner = await makeOwner();
    const token = authHeader(owner).Authorization;
    await uploadLogo(token, PNG_1x1);
    const first = (await Setting.findById('main').lean()).logo;
    await Fee.collection.insertOne({ 'admissionForm': { snapshot: { logo: first } } });

    await uploadLogo(token, JPEG_HEADER_ONLY, { filename: 'logo.jpg', contentType: 'image/jpeg' });
    const second = (await Setting.findById('main').lean()).logo;
    expect(second).not.toBe(first);
    expect(fs.existsSync(imagePath('logo', first))).toBe(true);

    await uploadLogo(token, PNG_1x1);
    expect(fs.existsSync(imagePath('logo', second))).toBe(false);
  });

  test('if saving the logo reference fails, the new file is deleted', async () => {
    const owner = await makeOwner();
    const dir = path.dirname(imagePath('logo', '00000000-0000-0000-0000-000000000000.png'));
    const count = () => (fs.existsSync(dir) ? fs.readdirSync(dir).length : 0);
    const before = count();
    jest.spyOn(Setting, 'findOneAndUpdate').mockImplementation(() => { throw new Error('db down'); });
    const res = await uploadLogo(authHeader(owner).Authorization, PNG_1x1);
    expect(res.status).toBe(500);
    expect(count()).toBe(before);
  });

  test('the logo is revalidated on every load, so a new logo shows at once', async () => {
    const owner = await makeOwner();
    await uploadLogo(authHeader(owner).Authorization, PNG_1x1);
    const res = await request(app).get('/api/v1/settings/logo');
    expect(res.headers['cache-control']).toBe('private, no-cache');
  });

  test('wrong content, PDF and SVG are rejected with 415', async () => {
    const owner = await makeOwner();
    const token = authHeader(owner).Authorization;
    const fake = await uploadLogo(token, TEXT_AS_JPG, { contentType: 'image/png' });
    expect(fake.status).toBe(415);
    expect(fake.body.code).toBe('UNSUPPORTED_FILE');

    const pdf = await uploadLogo(token, PNG_1x1, { contentType: 'application/pdf' });
    expect(pdf.status).toBe(415);

    const svg = await uploadLogo(token, Buffer.from('<svg></svg>'), { contentType: 'image/svg+xml' });
    expect(svg.status).toBe(415);
  });

  test('a file over 2 MB is rejected with 413', async () => {
    const owner = await makeOwner();
    const big = Buffer.concat([PNG_1x1.subarray(0, 8), Buffer.alloc(MAX_IMAGE_BYTES + 1 - 8)]);
    expect(detectImageType(big)).toBe('png');
    const res = await uploadLogo(authHeader(owner).Authorization, big);
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('FILE_TOO_LARGE');
  });

  test('no file is 400, anonymous upload is 401', async () => {
    const owner = await makeOwner();
    const none = await request(app).post('/api/v1/settings/logo').set(authHeader(owner)).field('x', 'y');
    expect(none.status).toBe(400);

    const anon = await uploadLogo(null, PNG_1x1);
    expect(anon.status).toBe(401);
  });

  test('GET /settings/logo is 404 when no logo is set', async () => {
    const res = await request(app).get('/api/v1/settings/logo');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
