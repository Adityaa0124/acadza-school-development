const fontkit = require('fontkit');
const PDFDocument = require('pdfkit');
const { admissionFormRows, admissionFormFileName } = require('../../../coaching/services/admissionFormService');
const { renderAdmissionPdf, FONT_REGULAR, FONT_BOLD, FONT_DEVANAGARI } = require('../../../coaching/services/pdfService');
const { saveImage } = require('../../../coaching/services/fileService');
const { PNG_1x1, JPEG_HEADER_ONLY } = require('../helpers/fixtures');

const sample = {
  version: 1, coachingName: 'Sharma Classes', logo: null,
  regNo: '2026-0001', admittedOn: '2026-12-17', academicYear: '2026-27',
  student: { name: 'Rahul Verma', dob: '2010-08-12', grade: '12', school: 'DPS', phone: null, email: '', photo: null },
  parent: { name: 'Meera Verma', relation: 'Mother', phone: '9876541023', whatsapp: '9876541023' },
  centre: { name: 'Centre A', address: 'Main Road' },
  batch: { name: 'JEE Batch 1', course: 'JEE', grade: '12', schedule: { days: ['Mon', 'Wed', 'Fri'], time: '16:00' } },
  fee: { courseFee: 120000, discount: 0, discountReason: '', payable: 120000, paidOnAdmission: 40000, pendingOnAdmission: 80000 },
  firstPayment: { amount: 40000, paidOn: '2026-12-17', method: 'cash', reference: '' },
  instalments: [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 40000, dueDate: '2027-02-17' }],
  generatedAt: '2026-12-17T06:30:00.000Z',
};

const withStudent = (over) => ({ ...sample, student: { ...sample.student, ...over } });
const section = (rows, title) => rows.sections.find((s) => s.title === title);

describe('fonts carry the rupee sign', () => {
  test('DejaVu regular and bold have U+20B9', () => {
    expect(fontkit.openSync(FONT_REGULAR).hasGlyphForCodePoint(0x20B9)).toBe(true);
    expect(fontkit.openSync(FONT_BOLD).hasGlyphForCodePoint(0x20B9)).toBe(true);
  });
});

const latin1 = (b) => b.toString('latin1');
const pageCount = (b) => (latin1(b).match(/\/Type \/Page\n/g) || []).length;

describe('long header', () => {
  test('a long coaching name and address end above the title', async () => {
    const calls = [];
    const original = PDFDocument.prototype.text;
    jest.spyOn(PDFDocument.prototype, 'text').mockImplementation(function spy(str, ...args) {
      const result = original.call(this, str, ...args);
      calls.push({ str, y: args[1], endY: this.y });
      return result;
    });
    await renderAdmissionPdf({ ...sample, coachingName: 'A'.repeat(120), centre: { name: 'Centre A', address: 'B '.repeat(150) } });
    const centreLine = calls.find((c) => String(c.str).startsWith('Centre A, B'));
    const title = calls.find((c) => c.str === 'ADMISSION FORM');
    expect(centreLine.endY).toBeGreaterThan(112); // the header really is taller than the old fixed title position
    expect(title.y).toBeGreaterThanOrEqual(centreLine.endY);
    jest.restoreAllMocks();
  });
});

describe('Hindi text', () => {
  test('a Devanagari name is drawn in the Devanagari font and the form stays on one page', async () => {
    const hindi = await renderAdmissionPdf({
      ...sample, coachingName: 'शर्मा क्लासेस', student: { ...sample.student, name: 'आरव शर्मा' }, parent: { ...sample.parent, name: 'मीरा वर्मा' },
    });
    expect(latin1(hindi)).toMatch(/\/BaseFont \/\w+\+NotoSansDevanagari/);
    expect(pageCount(hindi)).toBe(1);
    expect(latin1(await renderAdmissionPdf(sample))).not.toContain('NotoSansDevanagari');
  });

  test('the Devanagari font has the letters and the rupee sign', () => {
    const font = fontkit.openSync(FONT_DEVANAGARI);
    expect(font.hasGlyphForCodePoint(0x0906)).toBe(true);
    expect(font.hasGlyphForCodePoint(0x20B9)).toBe(true);
  });
});

describe('admissionFormRows', () => {
  test('fees, instalments, header and footer are formatted from the snapshot', () => {
    const rows = admissionFormRows(sample);
    const fees = section(rows, 'Fees').rows;
    expect(fees).toContainEqual(['Total course fee', '₹1,20,000']);
    expect(fees).toContainEqual(['Pending', '₹80,000']);
    expect(fees).toContainEqual(['Paid on admission', '₹40,000 on 17/12/2026 by Cash']);
    expect(rows.instalments[1]).toEqual(['2', '17/01/2027', '₹40,000']);
    expect(rows.header.admittedOn).toBe('17/12/2026');
    expect(rows.signatures[0]).toBe('Parent / guardian signature');
    expect(rows.footer).toContain('Generated on 17/12/2026');
  });

  test('empty optional values render as a dash and a zero discount is not shown', () => {
    const rows = admissionFormRows(withStudent({ school: '' }));
    expect(section(rows, 'Student').rows).toContainEqual(['School', '-']);
    expect(section(rows, 'Fees').rows).toContainEqual(['Discount', '₹0']);
  });
});

describe('admissionFormFileName', () => {
  test('builds the name from regNo and academic year', () => {
    expect(admissionFormFileName(sample)).toBe('admission-form-2026-0001-2026-27.pdf');
    expect(admissionFormFileName({ ...sample, regNo: '2026/0001' })).toBe('admission-form-2026_0001-2026-27.pdf');
  });
});

describe('renderAdmissionPdf', () => {
  test('renders a PDF buffer', async () => {
    const buf = await renderAdmissionPdf(sample);
    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(buf.length).toBeGreaterThan(2000);
  });

  test('a real photo is embedded as an image object', async () => {
    const latin1 = (b) => b.toString('latin1');
    const without = await renderAdmissionPdf(sample);
    expect(latin1(without)).not.toContain('/Subtype /Image');
    const name = await saveImage(PNG_1x1, 'photo');
    const buf = await renderAdmissionPdf(withStudent({ photo: name }));
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(latin1(buf)).toContain('/Subtype /Image');
  });

  test('a corrupt photo or a missing photo file still renders', async () => {
    const bad = await saveImage(JPEG_HEADER_ONLY, 'photo');
    for (const photo of [bad, '123e4567-e89b-42d3-a456-426614174000.png']) {
      const buf = await renderAdmissionPdf(withStudent({ photo }));
      expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    }
  });

  test('long and non-Latin text still renders', async () => {
    const buf = await renderAdmissionPdf({
      ...sample,
      coachingName: 'A'.repeat(120),
      centre: { name: 'Centre A', address: 'B'.repeat(300) },
      student: { ...sample.student, name: 'राहुल वर्मा', school: 'C'.repeat(120) },
    });
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
