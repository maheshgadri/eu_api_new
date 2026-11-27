const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const MAX_BYTES = 8 * 1024 * 1024;

// Detect the type from the file contents; the client's filename and MIME type are not trusted.
function detectExtension(file) {
  const head = Buffer.alloc(12);
  const fd = fs.openSync(file, "r");
  try {
    fs.readSync(fd, head, 0, 12, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return ".jpg";
  if (head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ".png";
  if (head.toString("ascii", 0, 4) === "RIFF" && head.toString("ascii", 8, 12) === "WEBP") return ".webp";
  return null;
}

function createUpload(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, dir),
      filename: (req, file, cb) => cb(null, `${Date.now()}_${crypto.randomBytes(16).toString("hex")}`),
    }),
    limits: { fileSize: MAX_BYTES, files: 3 },
  });
}

// Runs after multer: rejects non-images and adds the correct extension.
function imagesOnly(req, res, next) {
  const files = req.files || (req.file ? [req.file] : []);
  const extensions = files.map((f) => detectExtension(f.path));
  if (extensions.includes(null)) {
    files.forEach((f) => fs.rmSync(f.path, { force: true }));
    return res.status(400).json({ error: "Only JPEG, PNG or WebP images are allowed" });
  }
  files.forEach((f, i) => {
    const newPath = f.path + extensions[i];
    fs.renameSync(f.path, newPath);
    f.path = newPath;
    f.filename = path.basename(newPath);
  });
  next();
}

module.exports = { createUpload, imagesOnly };
