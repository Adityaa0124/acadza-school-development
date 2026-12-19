const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { getConfig } = require('../config/env');
const { HttpError } = require('../utils/httpError');

const FOLDERS = { photo: 'photos', logo: 'logos' };
const NAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$/;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Trust the bytes, not the file name or the browser's mimetype.
function detectImageType(buf) {
  if (!Buffer.isBuffer(buf)) return null;
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_MAGIC)) return 'png';
  return null;
}

async function saveImage(buffer, kind) {
  const ext = detectImageType(buffer);
  if (!ext) throw new HttpError(415, 'UNSUPPORTED_FILE', 'Upload a JPEG or PNG image');
  const dir = path.join(getConfig().uploadDir, FOLDERS[kind]);
  await fs.mkdir(dir, { recursive: true });
  const name = `${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(dir, name), buffer, { flag: 'wx' }); // never overwrite
  return name;
}

function imagePath(kind, name) {
  if (!FOLDERS[kind] || typeof name !== 'string' || !NAME_RE.test(name)) return null;
  return path.join(getConfig().uploadDir, FOLDERS[kind], name);
}

// The path of a stored image, or 404. The controller sends the file.
async function findImage(kind, name) {
  const p = imagePath(kind, name);
  if (!p) throw new HttpError(404, 'NOT_FOUND', 'Image not found');
  try { await fs.access(p); } catch { throw new HttpError(404, 'NOT_FOUND', 'Image not found'); }
  return p;
}

async function removeImage(kind, name) {
  const p = imagePath(kind, name);
  if (p) await fs.rm(p, { force: true });
}

module.exports = { detectImageType, saveImage, imagePath, findImage, removeImage };
