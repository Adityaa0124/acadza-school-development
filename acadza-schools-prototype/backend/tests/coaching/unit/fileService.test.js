const path = require('node:path');
const { detectImageType, imagePath } = require('../../../coaching/services/fileService');
const { PNG_1x1, JPEG_HEADER_ONLY, TEXT_AS_JPG } = require('../helpers/fixtures');

const VALID_NAME = '123e4567-e89b-42d3-a456-426614174000.png';

describe('detectImageType', () => {
  test('recognises PNG and JPEG by content', () => {
    expect(detectImageType(PNG_1x1)).toBe('png');
    expect(detectImageType(JPEG_HEADER_ONLY)).toBe('jpg');
  });

  test('rejects text, empty and non-buffer input', () => {
    expect(detectImageType(TEXT_AS_JPG)).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
    expect(detectImageType('not a buffer')).toBeNull();
  });
});

describe('imagePath', () => {
  test('returns a path only for our generated file names', () => {
    expect(imagePath('photo', '../../etc/passwd')).toBeNull();
    expect(imagePath('photo', 'a.jpg')).toBeNull();
    expect(imagePath('other', VALID_NAME)).toBeNull();

    const p = imagePath('photo', VALID_NAME);
    expect(p.endsWith(path.join('photos', VALID_NAME))).toBe(true);
    expect(p.startsWith(path.resolve(process.env.UPLOAD_DIR))).toBe(true);
  });
});
