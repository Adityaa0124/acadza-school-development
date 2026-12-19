const { getAdmissionFormPdf } = require('../services/pdfService');

async function download(req, res) {
  const { buffer, fileName } = await getAdmissionFormPdf(req.user, req.valid.params.feeId);
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${fileName}"`,
    'Cache-Control': 'no-store',
  });
  res.send(buffer);
}

module.exports = { download };
