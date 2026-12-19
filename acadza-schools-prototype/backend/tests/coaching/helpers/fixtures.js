// A real 1x1 PNG (pdfkit can draw it).
const PNG_1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
// Starts with JPEG magic bytes; enough for upload type checks (not a drawable image).
const JPEG_HEADER_ONLY = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const TEXT_AS_JPG = Buffer.from('this is not an image');
module.exports = { PNG_1x1, JPEG_HEADER_ONLY, TEXT_AS_JPG };
