// Rows with an _id -> Map keyed by the id as a string.
module.exports = (rows) => new Map(rows.map((r) => [String(r._id), r]));
