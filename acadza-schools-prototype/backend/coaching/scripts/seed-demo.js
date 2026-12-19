// Demo data for local testing: 2 centres, staff, a teacher, 4 batches.
// Usage (Git Bash):  npm run seed:demo        (optional: SEED_PASSWORD='...' for the demo password)
// Refuses to run in production or when any centre already exists. Never prints passwords.
const { getConfig, assertConfig } = require('../config/env');
const { connectDb, disconnectDb } = require('../config/db');
const { Centre, Batch, User, Setting } = require('../models');
const { hashPassword } = require('../services/authService');
const { currentAcademicYear } = require('../utils/academicYear');
const { todayIST } = require('../utils/dates');

(async () => {
  const cfg = getConfig();
  if (cfg.nodeEnv === 'production') throw new Error('Refusing to seed demo data in production');
  assertConfig(cfg);
  await connectDb(cfg.mongoUri);
  try {
    if (await Centre.exists({})) {
      console.log('Database already has centres; seed skipped');
      process.exitCode = 1;
      return;
    }
    const password = await hashPassword(process.env.SEED_PASSWORD || 'Password@123');
    const academicYear = currentAcademicYear(todayIST());

    const centreA = await Centre.create({ name: 'Centre A', address: 'Demo address A' });
    const centreB = await Centre.create({ name: 'Centre B', address: 'Demo address B' });
    const teacher = await User.create({ name: 'A. Mehta', username: 'teacher.mehta', role: 'teacher', password });
    const staffA = await User.create({ name: 'Staff A', username: 'staff.a', role: 'staff', centreId: centreA._id, password });
    const staffB = await User.create({ name: 'Staff B', username: 'staff.b', role: 'staff', centreId: centreB._id, password });

    const schedule = { days: ['Mon', 'Wed', 'Fri'], time: '16:00' };
    await Batch.create([
      { centreId: centreA._id, name: 'JEE Batch 1', academicYear, course: 'JEE', grade: '12', coachingTeacherId: teacher._id, schedule, standardFee: 120000 },
      { centreId: centreA._id, name: 'NEET Batch 1', academicYear, course: 'NEET', grade: '12', coachingTeacherId: teacher._id, standardFee: 130000 },
      { centreId: centreB._id, name: 'JEE Batch 2', academicYear, course: 'JEE', grade: '11', coachingTeacherId: teacher._id, standardFee: 110000 },
      { centreId: centreB._id, name: 'Foundation 1', academicYear, course: 'Foundation', grade: '10', coachingTeacherId: teacher._id, standardFee: 60000 },
    ]);

    const settings = await Setting.findById('main').lean();
    if (!settings || !settings.coachingName) {
      await Setting.findByIdAndUpdate('main', { coachingName: 'Demo Coaching' }, { upsert: true });
    }

    console.log('Demo data created. Usernames (password is the seed password):');
    for (const u of [teacher, staffA, staffB]) console.log(`  ${u.role}: ${u.username}`);
  } finally {
    await disconnectDb();
  }
})().catch((err) => {
  console.error(`Failed: ${err.message}`);
  process.exitCode = 1;
});
