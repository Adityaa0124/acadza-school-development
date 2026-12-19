const { SyllabusEntry } = require('../models');
const { todayIST, mondayOf, weekRange, assertTeachingWeek, canEditWeek, resolveRange } = require('../utils/dates');
const { loadTeachingBatch } = require('./teachingScope');

const DEFAULT_RANGE_DAYS = 56;

function entryView(entry, role) {
  return {
    _id: entry._id,
    weekStart: entry.weekStart,
    weekEnd: weekRange(entry.weekStart).end,
    topics: entry.topics,
    remarks: entry.remarks,
    updatedBy: { name: entry.updatedBy ? entry.updatedBy.name : null },
    updatedAt: entry.updatedAt,
    canEdit: canEditWeek(entry.weekStart, role),
  };
}

async function listSyllabus(actor, query) {
  const today = todayIST();
  const { from, to } = resolveRange(query, DEFAULT_RANGE_DAYS);

  const batch = await loadTeachingBatch(actor, query.batchId);
  const rows = await SyllabusEntry.find({ batchId: batch._id, weekStart: { $gte: mondayOf(from), $lte: mondayOf(to) } })
    .populate('updatedBy', 'name')
    .sort({ weekStart: -1 })
    .lean();
  return {
    batch: { _id: batch._id, name: batch.name },
    thisWeek: mondayOf(today),
    entries: rows.map((e) => entryView(e, actor.role)),
  };
}

async function upsertEntry(filter, update) {
  const opts = { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true };
  try {
    return await SyllabusEntry.findOneAndUpdate(filter, update, opts).lean();
  } catch (err) {
    if (err.code !== 11000) throw err; // two first saves of the same week at once: the second one updates
    return SyllabusEntry.findOneAndUpdate(filter, update, opts).lean();
  }
}

async function saveSyllabus(actor, body) {
  const batch = await loadTeachingBatch(actor, body.batchId);
  assertTeachingWeek(body.weekStart, actor.role);
  const entry = await upsertEntry(
    { batchId: batch._id, weekStart: body.weekStart },
    {
      $set: {
        topics: body.topics,
        remarks: body.remarks ?? '',
        updatedBy: actor.id,
        centreId: batch.centreId,
        academicYear: batch.academicYear,
      },
    },
  );
  await SyllabusEntry.populate(entry, { path: 'updatedBy', select: 'name' });
  return { entry: entryView(entry, actor.role) };
}

module.exports = { listSyllabus, saveSyllabus };
