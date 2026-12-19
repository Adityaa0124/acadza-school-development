const { formatDMY, monthLabel } = require('../utils/dates');
const { testPercent } = require('./teachingMath');

const MAX_TEST_LINES = 10;
const num = (n) => String(Math.round(n * 100) / 100); // 86 -> '86', 43.5 -> '43.5', -4 -> '-4'
const from = (coachingName) => (coachingName && coachingName.trim() ? coachingName.trim() : 'your coaching');

function attendanceLine(a) {
  if (!a || !a.sessions) return 'Classes attended: no classes were marked this week';
  return `Classes attended: ${a.attended} of ${a.sessions}${a.late ? ` (${a.late} late)` : ''}`;
}

function syllabusLines(s) {
  if (!s || !s.topics) return ['Syllabus covered: not entered this week'];
  const lines = [`Syllabus covered: ${s.topics}`];
  if (s.remarks) lines.push(`Teacher's note: ${s.remarks}`);
  return lines;
}

function testLine(t) {
  const result = t.marks === null || t.marks === undefined
    ? 'absent'
    : `${num(t.marks)}/${t.maxMarks} (${num(testPercent(t.marks, t.maxMarks))}%)`;
  return `- ${t.name}, ${t.subject}, ${formatDMY(t.date)}: ${result}`;
}

function testLines(tests) {
  if (!tests || !tests.length) return ['Tests: no tests this week'];
  const sorted = [...tests].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const lines = ['Tests:', ...sorted.slice(0, MAX_TEST_LINES).map(testLine)];
  if (sorted.length > MAX_TEST_LINES) lines.push(`- and ${sorted.length - MAX_TEST_LINES} more`);
  return lines;
}

// input: { coachingName, studentName, batchName, week: { start, end }, attendance (attendanceCounts result),
//          syllabus: { topics, remarks } | null, tests: [{ name, subject, date, maxMarks, marks }] }
function buildWeeklyText(input) {
  return [
    `Weekly update from ${from(input.coachingName)}`,
    `Student: ${input.studentName} (${input.batchName})`,
    `Week: ${formatDMY(input.week.start)} to ${formatDMY(input.week.end)}`,
    '',
    attendanceLine(input.attendance),
    ...syllabusLines(input.syllabus),
    ...testLines(input.tests),
  ].join('\n');
}

function buildReportCardText({ coachingName, studentName, month }) {
  return `Report card of ${studentName} for ${monthLabel(month)} from ${from(coachingName)}. The PDF is attached.`;
}

module.exports = { buildWeeklyText, buildReportCardText, MAX_TEST_LINES };
