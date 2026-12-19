const PDFDocument = require('pdfkit');
const { formatDMY } = require('../utils/dates');
const { M, PAGE_W, PAGE_H, CONTENT_W, registerFonts, useFont, drawHeader, drawSignatures, sectionTitle } = require('./pdfService');
const num = (n) => String(Math.round(n * 100) / 100);

// Pure: the text and rows the PDF draws. No grades or labels.
function reportCardRows(view) {
  const a = view.attendance;
  return {
    title: 'MONTHLY REPORT CARD',
    header: {
      coachingName: view.coachingName || 'Coaching name not set',
      centreLine: view.centre.name,
      line: `${view.student.name} · Reg. no. ${view.student.regNo} · ${view.batch.name} · ${view.monthLabel}`,
    },
    attendance: a.sessions
      ? `${a.attended} of ${a.sessions} classes attended (${a.percent}%)${a.late ? `, ${a.late} late` : ''}`
      : 'No classes were marked this month',
    tests: view.tests.map((t) => [formatDMY(t.date), t.name, t.subject, t.marks === null ? 'Absent' : `${num(t.marks)} / ${t.maxMarks}`, t.marks === null ? '-' : `${num(t.percent)}%`]),
    noTests: 'No tests this month',
    subjects: view.subjects.map((s) => [s.subject, s.percent === null ? 'Absent in all tests' : `${num(s.percent)}%`, `${s.sat} of ${s.tests} tests`]),
    overall: view.overall.percent === null ? '-' : `${num(view.overall.percent)}%`,
    remark: view.remark ? `${view.remark.text} (${view.remark.by.name})` : 'No remark this month',
    footer: `Generated on ${formatDMY(view.generatedOn)} from the records on that day. Percentages are marks obtained out of maximum marks.`,
    signatures: ['Class teacher', `For ${view.coachingName || 'the coaching'}`],
  };
}

function para(doc, text, font = 'Regular') {
  useFont(doc, font, text).fontSize(10).fillColor('#000000').text(text, M, doc.y, { width: CONTENT_W });
  doc.moveDown(0.3);
}

// A simple table; repeats its header on a new page.
function table(doc, headers, rows, cols, widths) {
  const header = () => {
    doc.font('Bold').fontSize(9).fillColor('#444444');
    const y = doc.y;
    headers.forEach((h, i) => doc.text(h, cols[i], y, { width: widths[i] }));
    doc.y = y + 14;
  };
  header();
  for (const r of rows) {
    if (doc.y > PAGE_H - M - 60) { doc.addPage(); header(); }
    const y = doc.y;
    const fit = (cell, i) => useFont(doc, 'Regular', cell).fontSize(10).fillColor('#000000').heightOfString(cell, { width: widths[i] });
    const h = Math.max(...r.map(fit));
    r.forEach((cell, i) => { fit(cell, i); doc.text(cell, cols[i], y, { width: widths[i] }); });
    doc.y = y + h + 4;
  }
}

function renderReportCardPdf(view) {
  const v = reportCardRows(view);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4', margin: M,
      info: { Title: `Report card ${view.student.regNo} ${view.month}`, Author: v.header.coachingName },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    registerFonts(doc);
    drawHeader(doc, {
      logo: view.logo, coachingName: v.header.coachingName, centreLine: v.header.centreLine, photo: view.student.photo, photoLabel: 'Photo',
    });

    doc.y = Math.max(doc.y + 10, M + 118);
    doc.font('Bold').fontSize(14).fillColor('#000000').text(v.title, M, doc.y, { width: CONTENT_W });
    useFont(doc, 'Regular', v.header.line).fontSize(10).fillColor('#000000').text(v.header.line, M, doc.y + 4, { width: CONTENT_W });

    sectionTitle(doc, 'Attendance');
    para(doc, v.attendance);

    sectionTitle(doc, 'Tests');
    if (v.tests.length) {
      table(doc, ['Date', 'Test', 'Subject', 'Marks', '%'], v.tests, [M, M + 70, M + 240, M + 340, M + 430], [65, 165, 95, 85, 85]);
    } else {
      para(doc, v.noTests);
    }

    sectionTitle(doc, 'Subject averages');
    if (v.subjects.length) {
      table(doc, ['Subject', 'Average', 'Tests sat'], v.subjects, [M, M + 240, M + 340], [235, 95, 175]);
      doc.moveDown(0.3);
    }
    para(doc, `Overall: ${v.overall}`, 'Bold');

    sectionTitle(doc, "Teacher's remark");
    para(doc, v.remark);

    // Signatures near the bottom
    if (doc.y > PAGE_H - M - 120) doc.addPage();
    drawSignatures(doc, PAGE_H - M - 80, v.signatures, v.footer);

    doc.end();
  });
}

module.exports = { reportCardRows, renderReportCardPdf };
