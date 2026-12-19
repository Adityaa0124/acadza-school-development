const { Batch, Centre, Target } = require('../models');
const { HttpError } = require('../utils/httpError');
const { sumOrNull } = require('../utils/money');

// Batches shown for a month: active ones plus any batch that has a target that month.
async function getTargets(month) {
  const targets = await Target.find({ month }).lean();
  const targetByBatch = new Map(targets.map((t) => [String(t.batchId), t.target]));
  const batches = await Batch.find({ $or: [{ isActive: true }, { _id: { $in: targets.map((t) => t.batchId) } }] }).lean();
  const centres = await Centre.find({ _id: { $in: batches.map((b) => b.centreId) } }).sort({ name: 1 }).lean();

  const centreList = centres.map((c) => {
    const rows = batches
      .filter((b) => String(b.centreId) === String(c._id))
      .sort((x, y) => x.name.localeCompare(y.name))
      .map((b) => ({
        batchId: String(b._id), name: b.name, academicYear: b.academicYear, course: b.course,
        target: targetByBatch.has(String(b._id)) ? targetByBatch.get(String(b._id)) : null,
      }));
    return { centreId: String(c._id), name: c.name, target: sumOrNull(rows.map((r) => r.target)), batches: rows };
  });
  return { month, total: sumOrNull(centreList.map((c) => c.target)), centres: centreList };
}

async function putTargets(actor, { month, targets }) {
  const ids = [...new Set(targets.map((t) => t.batchId))];
  const found = await Batch.countDocuments({ _id: { $in: ids } });
  if (found !== ids.length) throw new HttpError(404, 'NOT_FOUND', 'A batch was not found');
  for (const { batchId, target } of targets) {
    if (target === null) {
      await Target.deleteOne({ batchId, month });
    } else {
      await Target.updateOne({ batchId, month }, { $set: { target, setBy: actor.id } }, { upsert: true });
    }
  }
  return getTargets(month);
}

module.exports = { getTargets, putTargets };
