const { Setting, Fee } = require('../models');
const { saveImage, removeImage } = require('./fileService');

const MAIN = 'main';

async function getSettings() {
  const doc = await Setting.findById(MAIN).lean();
  return { coachingName: doc?.coachingName || '', logo: doc?.logo || null };
}

async function publicSettings() {
  const { coachingName, logo } = await getSettings();
  return { coachingName, hasLogo: Boolean(logo) };
}

async function updateSettings({ coachingName }) {
  await Setting.findByIdAndUpdate(MAIN, { coachingName }, { upsert: true, returnDocument: 'after' });
  return publicSettings();
}

async function replaceLogo(buffer) {
  const name = await saveImage(buffer, 'logo');
  let before;
  try {
    before = await Setting.findOneAndUpdate({ _id: MAIN }, { logo: name }, { upsert: true, returnDocument: 'before' }).lean();
  } catch (err) {
    await removeImage('logo', name);
    throw err;
  }
  // Admission forms print the logo from their snapshot, so keep a file any form still names.
  const old = before && before.logo;
  if (old && !(await Fee.exists({ 'admissionForm.snapshot.logo': old }))) await removeImage('logo', old);
  return publicSettings();
}

module.exports = { getSettings, publicSettings, updateSettings, replaceLogo };
