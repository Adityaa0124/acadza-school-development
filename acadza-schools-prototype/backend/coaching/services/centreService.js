const { Centre } = require('../models');
const { ROLES } = require('../constants');
const { centreFilter } = require('../middlewares/scope');
const { HttpError } = require('../utils/httpError');

const centreView = (c) => ({ _id: c._id, name: c.name, address: c.address, isActive: c.isActive });
const exists = () => new HttpError(409, 'CENTRE_EXISTS', 'A centre with that name already exists');

async function listCentres(actor) {
  const filter = actor.role === ROLES.OWNER ? {} : { _id: centreFilter(actor).centreId };
  const centres = await Centre.find(filter).select('name address isActive').sort({ name: 1 }).lean();
  return { centres: centres.map(centreView) };
}

async function createCentre(input) {
  try {
    const centre = await Centre.create(input);
    return { centre: centreView(centre) };
  } catch (err) {
    if (err.code === 11000) throw exists();
    throw err;
  }
}

async function updateCentre(id, patch) {
  let centre;
  try {
    centre = await Centre.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' }).lean();
  } catch (err) {
    if (err.code === 11000) throw exists();
    throw err;
  }
  if (!centre) throw new HttpError(404, 'NOT_FOUND', 'Centre not found');
  return { centre: centreView(centre) };
}

module.exports = { listCentres, createCentre, updateCentre };
