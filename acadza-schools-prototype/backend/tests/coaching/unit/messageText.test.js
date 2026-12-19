const { buildWeeklyText, buildReportCardText, MAX_TEST_LINES } = require('../../../coaching/services/messageText');

const week = { start: '2026-12-14', end: '2026-12-20' };
const base = {
  coachingName: 'Test Coaching',
  studentName: 'Aarav Sharma',
  batchName: 'JEE Batch 1',
  week,
  attendance: { sessions: 6, attended: 5, late: 1 },
  syllabus: { topics: 'Quadratic equations; sequences and series', remarks: 'Revise at home' },
  tests: [
    { name: 'Unit Test 05', subject: 'Physics', date: '2026-12-16', maxMarks: 100, marks: null },
    { name: 'Unit Test 04', subject: 'Mathematics', date: '2026-12-14', maxMarks: 100, marks: 86 },
  ],
};

describe('buildWeeklyText', () => {
  test('full example matches the agreed text exactly', () => {
    const expected = [
      'Weekly update from Test Coaching',
      'Student: Aarav Sharma (JEE Batch 1)',
      'Week: 14/12/2026 to 20/12/2026',
      '',
      'Classes attended: 5 of 6 (1 late)',
      'Syllabus covered: Quadratic equations; sequences and series',
      "Teacher's note: Revise at home",
      'Tests:',
      '- Unit Test 04, Mathematics, 14/12/2026: 86/100 (86%)',
      '- Unit Test 05, Physics, 16/12/2026: absent',
    ].join('\n');
    expect(buildWeeklyText(base)).toBe(expected);
  });

  test('empty week gives the three plain "nothing" lines and no teacher note', () => {
    const text = buildWeeklyText({ ...base, attendance: { sessions: 0 }, syllabus: null, tests: [] });
    expect(text.split('\n').slice(4)).toEqual([
      'Classes attended: no classes were marked this week',
      'Syllabus covered: not entered this week',
      'Tests: no tests this week',
    ]);
    expect(text).not.toContain("Teacher's note");
  });

  test('no late sessions: no "(late)" text', () => {
    const text = buildWeeklyText({ ...base, attendance: { sessions: 6, attended: 6, late: 0 } });
    expect(text.split('\n')[4]).toBe('Classes attended: 6 of 6');
  });

  test('syllabus without remarks has no teacher note line', () => {
    const text = buildWeeklyText({ ...base, syllabus: { topics: 'Vectors', remarks: '' } });
    expect(text).toContain('Syllabus covered: Vectors');
    expect(text).not.toContain("Teacher's note");
  });

  test('decimals and negative marks are shown as they are', () => {
    const text = buildWeeklyText({
      ...base,
      tests: [
        { name: 'T1', subject: 'Chemistry', date: '2026-12-14', maxMarks: 60, marks: 43.5 },
        { name: 'T2', subject: 'Physics', date: '2026-12-15', maxMarks: 100, marks: -4 },
      ],
    });
    expect(text).toContain('- T1, Chemistry, 14/12/2026: 43.5/60 (72.5%)');
    expect(text).toContain('- T2, Physics, 15/12/2026: -4/100 (-4%)');
  });

  test('more than 10 tests show 10 lines and "and N more"', () => {
    const tests = Array.from({ length: 12 }, (_, i) => ({
      name: `Unit Test ${String(i + 1).padStart(2, '0')}`, subject: 'Maths', date: '2026-12-14', maxMarks: 100, marks: 50,
    }));
    const lines = buildWeeklyText({ ...base, tests }).split('\n');
    const testLines = lines.filter((l) => l.startsWith('- Unit Test'));
    expect(testLines).toHaveLength(MAX_TEST_LINES);
    expect(lines[lines.length - 1]).toBe('- and 2 more');
  });

  test('blank coaching name uses the fallback first line', () => {
    expect(buildWeeklyText({ ...base, coachingName: '  ' }).split('\n')[0]).toBe('Weekly update from your coaching');
  });

  test('names in Hindi pass through unchanged', () => {
    expect(buildWeeklyText({ ...base, studentName: 'आरव' })).toContain('Student: आरव (JEE Batch 1)');
  });
});

describe('buildReportCardText', () => {
  test('gives the exact report card line', () => {
    expect(buildReportCardText({ coachingName: 'Test Coaching', studentName: 'Aarav Sharma', month: '2026-12' }))
      .toBe('Report card of Aarav Sharma for December 2026 from Test Coaching. The PDF is attached.');
  });
});
