const PRIVATE = /parentPhone|parentWhatsapp|"phone"|courseFee|instalments|pending|payments?"|requestId|password|tokenVersion/;
function expectNoPrivateData(body) {
  const text = JSON.stringify(body);
  const m = PRIVATE.exec(text);
  if (m) throw new Error(`Private field "${m[0]}" found in a teacher response`);
}
module.exports = { expectNoPrivateData };
