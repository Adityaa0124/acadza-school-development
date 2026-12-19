const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { User } = require('../../../coaching/models');
const { createOwner } = require('../../../coaching/services/bootstrapService');
const { verifyPassword } = require('../../../coaching/services/authService');
const f = require('../helpers/factories');

beforeAll(async () => { await connectTestDb(); });
afterEach(async () => { await clearDb(); });
afterAll(async () => { await closeTestDb(); });

describe('createOwner (owner bootstrap)', () => {
  test('creates the first owner with a hashed password', async () => {
    const owner = await createOwner({ username: 'Owner', name: 'Owner', password: 'Secret@1234' });
    expect(owner.role).toBe('superadmin');
    expect(owner.username).toBe('owner');
    expect(owner.centreId).toBeNull();
    const stored = await User.findById(owner._id).select('+password');
    expect(stored.password.startsWith('$2')).toBe(true);
    expect(stored.password).not.toBe('Secret@1234');
  });

  test('refuses to create a second owner', async () => {
    await createOwner({ username: 'owner', name: 'Owner', password: 'Secret@1234' });
    await expect(createOwner({ username: 'other', name: 'Other', password: 'Secret@1234' }))
      .rejects.toThrow(/already exists/);
  });

  test('reset changes the password and bumps tokenVersion', async () => {
    await createOwner({ username: 'owner', name: 'Owner', password: 'Secret@1234' });
    const owner = await createOwner({ username: 'owner', password: 'NewSecret@1234', reset: true });
    expect(owner.tokenVersion).toBe(1);
    const stored = await User.findById(owner._id).select('+password');
    expect(await verifyPassword('NewSecret@1234', stored.password)).toBe(true);
  });

  test('reset with an unknown username is rejected', async () => {
    await expect(createOwner({ username: 'ghost', password: 'NewSecret@1234', reset: true }))
      .rejects.toThrow('No owner account named');
  });

  test('short password is rejected', async () => {
    await expect(createOwner({ username: 'owner', name: 'Owner', password: 'short' }))
      .rejects.toThrow('At least 8 characters');
  });

  test('a staff account does not block creating the owner', async () => {
    const centre = await f.makeCentre();
    await f.makeStaff(centre, { username: 'staffone' });
    const owner = await createOwner({ username: 'owner', name: 'Owner', password: 'Secret@1234' });
    expect(owner.role).toBe('superadmin');
  });
});
