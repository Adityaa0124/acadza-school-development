const { reportCardRows, renderReportCardPdf } = require('../../../coaching/services/reportCardPdf');

const sample = {
  month: '2026-12', monthLabel: 'December 2026', generatedOn: '2026-12-17',
  coachingName: 'Test Coaching', logo: null,
  student: { _id: 's1', name: 'Aarav Sharma', regNo: '2026-000001', grade: '12', photo: null },
  batch: { _id: 'b1', name: 'JEE Batch 1', academicYear: '2026-27' },
  centre: { name: 'Centre A' },
  attendance: { sessions: 3, present: 2, absent: 0, late: 1, attended: 3, percent: 100 },
  tests: [
    { name: 'Unit Test 04', subject: 'Mathematics', date: '2026-12-14', maxMarks: 100, marks: 86, percent: 86 },
    { name: 'Unit Test 05', subject: 'Physics', date: '2026-12-15', maxMarks: 100, marks: null, percent: null },
  ],
  subjects: [
    { subject: 'Mathematics', tests: 1, sat: 1, marks: 86, maxMarks: 100, percent: 86 },
    { subject: 'Physics', tests: 1, sat: 0, marks: 0, maxMarks: 0, percent: null },
  ],
  overall: { sat: 1, marks: 86, maxMarks: 100, percent: 86 },
  remark: { text: 'Consistent effort. Revise mechanics weekly.', by: { name: 'A. Mehta' } },
};

describe('reportCardRows', () => {
  test('attendance line with late count; no classes line when none marked', () => {
    expect(reportCardRows(sample).attendance).toBe('3 of 3 classes attended (100%), 1 late');
    const none = { ...sample, attendance: { sessions: 0, attended: 0, late: 0, percent: null } };
    expect(reportCardRows(none).attendance).toBe('No classes were marked this month');
  });

  test('test rows show date, marks and percent; absent row shows Absent and a dash', () => {
    const rows = reportCardRows(sample);
    expect(rows.tests[0]).toEqual(['14/12/2026', 'Unit Test 04', 'Mathematics', '86 / 100', '86%']);
    expect(rows.tests[1].slice(-2)).toEqual(['Absent', '-']);
  });

  test('all-absent subject, overall percent and no-tests case', () => {
    const rows = reportCardRows(sample);
    expect(rows.subjects[1]).toEqual(['Physics', 'Absent in all tests', '0 of 1 tests']);
    expect(rows.overall).toBe('86%');
    const none = { ...sample, tests: [], overall: { sat: 0, marks: 0, maxMarks: 0, percent: null } };
    expect(reportCardRows(none)).toMatchObject({ tests: [], overall: '-' });
  });

  test('remark with and without a remark; header line names the month', () => {
    const rows = reportCardRows(sample);
    expect(rows.remark).toBe('Consistent effort. Revise mechanics weekly. (A. Mehta)');
    expect(rows.header.line).toContain('December 2026');
    expect(reportCardRows({ ...sample, remark: null }).remark).toBe('No remark this month');
  });

  test('no grade words appear anywhere', () => {
    expect(JSON.stringify(reportCardRows(sample))).not.toMatch(/grade|on track|excellent|poor|good/i);
  });
});

describe('renderReportCardPdf', () => {
  test('renders a PDF buffer', async () => {
    const buf = await renderReportCardPdf(sample);
    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('many tests run onto more pages and still render', async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ ...sample.tests[0], name: `Test ${i}` }));
    const small = await renderReportCardPdf(sample);
    const big = await renderReportCardPdf({ ...sample, tests: many });
    expect(big.subarray(0, 5).toString()).toBe('%PDF-');
    expect(big.length).toBeGreaterThan(small.length);
  });

  test('a Hindi student name and remark are drawn in the Devanagari font, on one page', async () => {
    const buf = await renderReportCardPdf({
      ...sample, student: { ...sample.student, name: 'आरव शर्मा' }, remark: { text: 'बहुत अच्छा प्रयास', by: { name: 'A. Mehta' } },
    });
    const text = buf.toString('latin1');
    expect(text).toMatch(/\/BaseFont \/\w+\+NotoSansDevanagari/);
    expect((text.match(/\/Type \/Page\n/g) || []).length).toBe(1);
  });
});
