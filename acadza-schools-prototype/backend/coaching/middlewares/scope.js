const mongoose = require('mongoose');
const { ROLES } = require('../constants');
const { HttpError } = require('../utils/httpError');

const isOwner = (user) => user.role === ROLES.OWNER;

// Filter for any centre-owned collection (batches, students, fees, payments).
function centreFilter(user) {
  if (user.role === ROLES.OWNER) return {};
  if (user.role === ROLES.STAFF) {
    if (!user.centreId) throw new HttpError(403, 'NO_CENTRE', 'Your account is not linked to a centre. Please ask the owner.');
    return { centreId: user.centreId };
  }
  throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this');
}

// Owner may narrow to one centre with ?centreId=; staff are always forced to their own.
function effectiveCentreFilter(user, requestedCentreId) {
  if (user.role === ROLES.OWNER) return requestedCentreId ? { centreId: requestedCentreId } : {};
  return centreFilter(user);
}

// Aggregation pipelines do NOT cast strings to ObjectId. Use this for $match stages.
function asAggregateMatch(filter) {
  const out = { ...filter };
  if (typeof out.centreId === 'string') out.centreId = new mongoose.Types.ObjectId(out.centreId);
  return out;
}

module.exports = { isOwner, centreFilter, effectiveCentreFilter, asAggregateMatch };
