// Floating sums like 0.1 + 0.2 are avoided by working in hundredths (marks have at most 2 decimals).
const toCents = (n) => Math.round(n * 100);

function percent1(part, whole) {
  if (!whole) return null;
  return Math.round((part * 1000) / whole) / 10;
}

function attendanceCounts(statuses) {
  const c = { sessions: statuses.length, present: 0, absent: 0, late: 0 };
  for (const s of statuses) {
    if (s === 'P') c.present += 1;
    else if (s === 'A') c.absent += 1;
    else if (s === 'L') c.late += 1;
  }
  c.attended = c.present + c.late; // Late counts as attended
  c.percent = percent1(c.attended, c.sessions);
  return c;
}

const testPercent = (marks, maxMarks) => (marks === null || marks === undefined ? null : percent1(marks, maxMarks));

// rows: { marks, maxMarks }; a null mark means the student did not sit that test.
function overallAverage(rows) {
  let sat = 0; let cents = 0; let maxMarks = 0;
  for (const r of rows) {
    if (r.marks === null || r.marks === undefined) continue;
    sat += 1; cents += toCents(r.marks); maxMarks += r.maxMarks;
  }
  return { sat, marks: cents / 100, maxMarks, percent: percent1(cents / 100, maxMarks) };
}

function subjectAverages(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = String(r.subject).trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, { subject: String(r.subject).trim(), rows: [] });
    groups.get(key).rows.push(r);
  }
  return [...groups.values()]
    .map((g) => ({ subject: g.subject, tests: g.rows.length, ...overallAverage(g.rows) }))
    .sort((a, b) => a.subject.localeCompare(b.subject));
}

module.exports = { percent1, attendanceCounts, testPercent, overallAverage, subjectAverages };
