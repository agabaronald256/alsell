const router = require('express').Router();
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const auth = require('../middleware/auth');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = {
  _handleFile(req, file, callback) {
    let finished = false;
    const finish = (error, result) => {
      if (finished) return;
      finished = true;
      callback(error, result);
    };

    const stream = cloudinary.uploader.upload_stream({
      folder: 'alsel',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      transformation: [{ width: 1000, height: 1000, crop: 'limit', quality: 'auto' }],
    }, (error, result) => {
      if (error) return finish(error);
      finish(null, {
        filename: result.public_id,
        path: result.secure_url,
        size: result.bytes,
      });
    });

    stream.on('error', error => finish(error));
    file.stream.on('error', error => stream.destroy(error));
    file.stream.pipe(stream);
  },

  _removeFile(req, file, callback) {
    if (!file.filename) return callback(null);
    cloudinary.uploader.destroy(file.filename).then(() => callback(null)).catch(callback);
  },
};

const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024, files: 10 } });

router.post('/', auth, upload.array('images', 10), (req, res) => {
  if (!req.files || req.files.length === 0)
    return res.status(400).json({ error: 'No files uploaded' });
  const urls = req.files.map(f => f.path);
  res.json({ urls });
});

module.exports = router;
