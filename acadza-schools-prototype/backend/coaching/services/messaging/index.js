const manualWhatsApp = require('./manualWhatsApp');

// The one place that decides how parent messages go out.
// Part 2: always the manual sender (staff open a wa.me link and mark it sent).
// Later, after Meta approves the WhatsApp Business API, add ./metaCloudWhatsApp.js with
//   send({ to, text, template }) -> Promise<{ channel: 'whatsapp_cloud', status: 'queued', providerMessageId }>
// and choose it here. MessageLog already has channel, status, providerMessageId and error for that.
function getSender() {
  return manualWhatsApp;
}

// Parent number: WhatsApp number if given, else the parent mobile.
const parentNumber = (student) => student.parentWhatsapp || student.parentPhone;

module.exports = { getSender, parentNumber };
