const router = require('express').Router();
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const auth = require('../middleware/auth');

const useCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
);
const uploadsDir = path.join(__dirname, '../uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

if (useCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const cloudinaryStorage = {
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

const diskStorage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadsDir),
  filename: (_req, file, callback) => {
    const ext = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' })[file.mimetype];
    callback(null, `${crypto.randomUUID()}${ext || ''}`);
  },
});
const upload = multer({
  storage: useCloudinary ? cloudinaryStorage : diskStorage,
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype))
      return callback(new Error('Choose a JPG, PNG, or WebP image'));
    callback(null, true);
  },
});

router.post('/', auth, (req, res, next) => {
  upload.array('images', 10)(req, res, (error) => {
    if (error) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({
        error: error.code === 'LIMIT_FILE_SIZE'
          ? 'Each image must be 10MB or smaller'
          : (error.message || 'Unable to upload image'),
      });
    }
    next();
  });
}, (req, res) => {
  if (!req.files || req.files.length === 0)
    return res.status(400).json({ error: 'Choose at least one image to upload' });
  const urls = req.files.map(file => useCloudinary ? file.path : `/uploads/${file.filename}`);
  res.json({ urls, storage: useCloudinary ? 'cloudinary' : 'server' });
});

module.exports = router;
