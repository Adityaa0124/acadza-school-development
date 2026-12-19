const m = require('../../../coaching/services/teachingMath');

test('percent1 rounds to one decimal and is null for a zero whole', () => {
  expect(m.percent1(5, 6)).toBe(83.3);
  expect(m.percent1(2, 3)).toBe(66.7);
  expect(m.percent1(6, 6)).toBe(100);
  expect(m.percent1(0, 0)).toBeNull();
  expect(m.percent1(-4, 100)).toBe(-4);
  expect(m.percent1(72.5, 100)).toBe(72.5);
});

test('attendanceCounts: late counts as attended', () => {
  expect(m.attendanceCounts(['P', 'P', 'L', 'A'])).toEqual({ sessions: 4, present: 2, absent: 1, late: 1, attended: 3, percent: 75 });
  expect(m.attendanceCounts([])).toEqual({ sessions: 0, present: 0, absent: 0, late: 0, attended: 0, percent: null });
});

test('testPercent: null for absent', () => {
  expect(m.testPercent(86, 100)).toBe(86);
  expect(m.testPercent(null, 100)).toBeNull();
  expect(m.testPercent(43.5, 60)).toBe(72.5);
});

test('subjectAverages: absent tests are left out of the average', () => {
  expect(m.subjectAverages([
    { subject: 'Physics', marks: 79, maxMarks: 100 },
    { subject: 'Mathematics', marks: 86, maxMarks: 100 },
    { subject: 'Mathematics', marks: 30, maxMarks: 50 },
    { subject: 'Mathematics', marks: null, maxMarks: 100 },
  ])).toEqual([
    { subject: 'Mathematics', tests: 3, sat: 2, marks: 116, maxMarks: 150, percent: 77.3 },
    { subject: 'Physics', tests: 1, sat: 1, marks: 79, maxMarks: 100, percent: 79 },
  ]);
});

test('subjectAverages: a subject missed everywhere has null percent', () => {
  expect(m.subjectAverages([{ subject: 'Chemistry', marks: null, maxMarks: 100 }])).toEqual([
    { subject: 'Chemistry', tests: 1, sat: 0, marks: 0, maxMarks: 0, percent: null },
  ]);
});

test('subjectAverages: names grouped case-insensitively and trimmed', () => {
  const rows = m.subjectAverages([
    { subject: 'Physics', marks: 10, maxMarks: 20 },
    { subject: 'physics ', marks: 5, maxMarks: 20 },
  ]);
  expect(rows).toHaveLength(1);
  expect(rows[0].subject).toBe('Physics');
  expect(rows[0].tests).toBe(2);
});
