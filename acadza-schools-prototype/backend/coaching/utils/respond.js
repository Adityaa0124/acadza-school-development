function ok(res, data, status = 200) { return res.status(status).json({ isSuccessful: true, data }); }
function sendImageFile(res, file) {
  res.type(file.endsWith('.png') ? 'image/png' : 'image/jpeg');
  res.set('Cache-Control', 'private, no-cache'); // the URL stays the same when the image is replaced
  res.sendFile(file);
}
module.exports = { ok, sendImageFile };
