const fs = require('node:fs');
const PDFDocument = require('pdfkit');
const { imagePath } = require('./fileService');
const { admissionFormRows, admissionFormFileName } = require('./admissionFormService');
const { loadScopedFee } = require('./feeService');
const { HttpError } = require('../utils/httpError');

const FONT_REGULAR = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
const FONT_BOLD = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf');
// DejaVu has no Indian scripts. A string with Devanagari is drawn whole in Noto Sans Devanagari (OFL), which also has Latin and the rupee sign.
const FONT_DEVANAGARI = require.resolve('@expo-google-fonts/noto-sans-devanagari/400Regular/NotoSansDevanagari_400Regular.ttf');
const FONT_DEVANAGARI_BOLD = require.resolve('@expo-google-fonts/noto-sans-devanagari/700Bold/NotoSansDevanagari_700Bold.ttf');
const DEVANAGARI = /[\u0900-\u097F]/;
const M = 40; // margin
const PAGE_W = 595.28; // A4 width in points
const PAGE_H = 841.89;
const CONTENT_W = PAGE_W - 2 * M;

function registerFonts(doc) {
  doc.registerFont('Regular', FONT_REGULAR);
  doc.registerFont('Bold', FONT_BOLD);
  doc.registerFont('RegularDev', FONT_DEVANAGARI);
  doc.registerFont('BoldDev', FONT_DEVANAGARI_BOLD);
}

// Sets the font for the text that is about to be drawn: weight is 'Regular' or 'Bold'.
function useFont(doc, weight, text) {
  return doc.font(DEVANAGARI.test(text) ? `${weight}Dev` : weight);
}

function existing(kind, name) {
  const p = name ? imagePath(kind, name) : null;
  return p && fs.existsSync(p) ? p : null;
}

function drawImage(doc, file, x, y, w, h) {
  try { doc.image(file, x, y, { fit: [w, h], align: 'center', valign: 'center' }); return true; } catch { return false; }
}

// Logo, coaching name and centre on the left, photo box on the right. Leaves doc.y just below the header text.
function drawHeader(doc, { logo, coachingName, centreLine, photo, photoLabel }) {
  const logoFile = existing('logo', logo);
  let textX = M;
  if (logoFile && drawImage(doc, logoFile, M, M, 56, 56)) textX = M + 66;
  const width = CONTENT_W - (textX - M) - 110;
  useFont(doc, 'Bold', coachingName).fontSize(17).fillColor('#0E2240').text(coachingName, textX, M + 4, { width });
  useFont(doc, 'Regular', centreLine).fontSize(9).fillColor('#444444').text(centreLine, textX, doc.y + 2, { width });
  const endY = doc.y;

  const boxX = PAGE_W - M - 90;
  doc.rect(boxX, M, 90, 110).lineWidth(0.8).strokeColor('#888888').stroke();
  const photoFile = existing('photo', photo);
  if (!(photoFile && drawImage(doc, photoFile, boxX + 3, M + 3, 84, 104))) {
    doc.font('Regular').fontSize(8).fillColor('#888888').text(photoLabel, boxX, M + 50, { width: 90, align: 'center' });
  }
  doc.y = endY;
}

function drawSignatures(doc, y, [left, right], footer) {
  const half = CONTENT_W / 2;
  doc.lineWidth(0.8).strokeColor('#000000');
  doc.moveTo(M, y).lineTo(M + half - 30, y).stroke();
  doc.moveTo(M + half + 30, y).lineTo(M + CONTENT_W, y).stroke();
  doc.font('Regular').fontSize(9).fillColor('#000000');
  useFont(doc, 'Regular', left).text(left, M, y + 4, { width: half - 30 });
  useFont(doc, 'Regular', right).text(right, M + half + 30, y + 4, { width: half - 30 });
  doc.font('Regular').fontSize(7.5).fillColor('#666666').text(footer, M, PAGE_H - M - 20, { width: CONTENT_W, align: 'center' });
}

function row(doc, label, value, x, width) {
  const labelW = 120; const valueW = width - labelW - 6; const y = doc.y;
  doc.font('Bold').fontSize(9).fillColor('#444444');
  const h1 = doc.heightOfString(label, { width: labelW });
  doc.text(label, x, y, { width: labelW });
  useFont(doc, 'Regular', value).fontSize(10).fillColor('#000000');
  const h2 = doc.heightOfString(value, { width: valueW });
  doc.text(value, x + labelW + 6, y, { width: valueW });
  doc.y = y + Math.max(h1, h2) + 4;
}

function sectionTitle(doc, title, width = CONTENT_W) {
  doc.moveDown(0.4);
  doc.font('Bold').fontSize(11).fillColor('#0E2240').text(title.toUpperCase(), M, doc.y, { width });
  doc.moveTo(M, doc.y + 1).lineTo(M + width, doc.y + 1).lineWidth(0.5).strokeColor('#C8D0DC').stroke();
  doc.y += 5;
}

function renderAdmissionPdf(snapshot) {
  const v = admissionFormRows(snapshot);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4', margin: M,
      info: { Title: `Admission form ${v.header.regNo}`, Author: v.header.coachingName, CreationDate: new Date(snapshot.generatedAt) },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    registerFonts(doc);

    drawHeader(doc, {
      logo: snapshot.logo, coachingName: v.header.coachingName, centreLine: v.header.centreLine, photo: snapshot.student.photo, photoLabel: 'Affix photo',
    });

    // Title and key line
    // The header text can be several lines (long name or address): the title starts below what was really drawn.
    doc.y = Math.max(doc.y + 8, M + 72);
    doc.font('Bold').fontSize(14).fillColor('#000000').text(v.title, M, doc.y, { width: CONTENT_W - 100 });
    doc.font('Regular').fontSize(10).text(
      `Registration no.: ${v.header.regNo}     Academic year: ${v.header.academicYear}     Admitted on: ${v.header.admittedOn}`,
      M, doc.y + 4, { width: CONTENT_W - 100 },
    );
    doc.y = Math.max(doc.y, M + 118);

    for (const s of v.sections) {
      sectionTitle(doc, s.title, CONTENT_W);
      for (const [label, value] of s.rows) row(doc, label, value, M, CONTENT_W);
    }

    // Instalment table
    sectionTitle(doc, 'Instalment plan', CONTENT_W);
    const cols = [M, M + 60, M + 200];
    doc.font('Bold').fontSize(9).fillColor('#444444');
    const hy = doc.y;
    doc.text('No.', cols[0], hy); doc.text('Due date', cols[1], hy); doc.text('Amount', cols[2], hy);
    doc.y = hy + 14;
    doc.font('Regular').fontSize(10).fillColor('#000000');
    for (const [no, date, amount] of v.instalments) {
      const y = doc.y;
      doc.text(no, cols[0], y); doc.text(date, cols[1], y); doc.text(amount, cols[2], y);
      doc.y = y + 15;
    }

    // Signatures near the bottom
    const sigY = Math.max(doc.y + 40, PAGE_H - M - 80);
    if (sigY > PAGE_H - M - 40) doc.addPage();
    drawSignatures(doc, Math.min(sigY, PAGE_H - M - 80), v.signatures, v.footer);

    doc.end();
  });
}

async function getAdmissionFormPdf(actor, feeId) {
  const fee = await loadScopedFee(actor, feeId);
  if (fee.kind === 'continuation') {
    throw new HttpError(409, 'NOT_AN_ADMISSION', 'This year is a continuation. The admission form is on the year the student was admitted.');
  }
  if (!fee.admissionForm || !fee.admissionForm.generatedAt) {
    throw new HttpError(409, 'FORM_NOT_READY', 'The admission form is created when the first instalment is fully paid');
  }
  const snapshot = fee.admissionForm.snapshot;
  return { buffer: await renderAdmissionPdf(snapshot), fileName: admissionFormFileName(snapshot) };
}

module.exports = {
  renderAdmissionPdf, getAdmissionFormPdf, FONT_REGULAR, FONT_BOLD, FONT_DEVANAGARI, FONT_DEVANAGARI_BOLD,
  M, PAGE_W, PAGE_H, CONTENT_W, registerFonts, useFont, drawHeader, drawSignatures, sectionTitle,
};
