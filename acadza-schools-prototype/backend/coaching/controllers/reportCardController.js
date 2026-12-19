const reportCardService = require('../services/reportCardService');
const { ok } = require('../utils/respond');

const list = async (req, res) => ok(res, await reportCardService.listReportCards(req.user, req.valid.query.batchId, req.valid.query.month));
const get = async (req, res) => ok(res, await reportCardService.buildReportCard(req.user, req.valid.params.studentId, req.valid.query.month));

async function pdf(req, res) {
  const { buffer, fileName } = await reportCardService.getReportCardPdf(req.user, req.valid.params.studentId, req.valid.query.month);
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${fileName}"`,
    'Cache-Control': 'no-store',
  });
  res.send(buffer);
}

module.exports = { list, get, pdf };
