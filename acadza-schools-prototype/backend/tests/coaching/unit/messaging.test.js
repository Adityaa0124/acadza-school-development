const { whatsappLink } = require('../../../coaching/services/messaging/manualWhatsApp');
const { getSender, parentNumber } = require('../../../coaching/services/messaging');

describe('whatsappLink', () => {
  test('encodes the text into a wa.me link', () => {
    expect(whatsappLink('9876500001', 'Hi there & you')).toBe('https://wa.me/919876500001?text=Hi%20there%20%26%20you');
  });

  test('newlines and rupee sign are encoded', () => {
    const link = whatsappLink('9876500001', 'a\nb ₹');
    expect(link).toContain('a%0Ab%20%E2%82%B9');
  });

  test('accepts +91 and dashes; rejects a short number', () => {
    expect(whatsappLink('+91 98765-00001', 'x')).toBe('https://wa.me/919876500001?text=x');
    expect(whatsappLink('12345', 'x')).toBeNull();
  });
});

describe('manual sender and parent number', () => {
  test('prepare returns the manual channel and link', () => {
    expect(getSender().prepare({ to: '9876500001', text: 'x' }))
      .toEqual({ channel: 'whatsapp_manual', to: '9876500001', link: 'https://wa.me/919876500001?text=x' });
  });

  test('prepare with an invalid number gives no link', () => {
    expect(getSender().prepare({ to: '123', text: 'x' })).toEqual({ channel: 'whatsapp_manual', to: null, link: null });
  });

  test('parentNumber uses parentWhatsapp when set, else parentPhone', () => {
    expect(parentNumber({ parentPhone: '9876500001', parentWhatsapp: null })).toBe('9876500001');
    expect(parentNumber({ parentPhone: '9876500001', parentWhatsapp: '9123456780' })).toBe('9123456780');
  });
});
