const { normalizePhone } = require('../../utils/phone');

// Manual sender: nothing is sent by the server. It returns a link that opens WhatsApp (app or web)
// with the text filled in; staff press send themselves and then mark the result.
const channel = 'whatsapp_manual';

function whatsappLink(phone, text) {
  const ten = normalizePhone(phone);
  if (!ten) return null;
  return `https://wa.me/91${ten}?text=${encodeURIComponent(text)}`;
}

function prepare({ to, text }) {
  const ten = normalizePhone(to);
  return { channel, to: ten, link: whatsappLink(to, text) };
}

module.exports = { channel, prepare, whatsappLink };
