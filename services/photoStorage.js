const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { v2: cloudinary } = require("cloudinary");

const ROOT_DIR = path.join(__dirname, "..");
const MAX_DOWNLOAD_BYTES = 8 * 1024 * 1024;

let configured = false;

function isCloudinaryEnabled() {
  if (process.env.CLOUDINARY_URL) return true;
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function ensureCloudinary() {
  if (configured) return;
  if (
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  ) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  } else {
    cloudinary.config({ secure: true });
  }
  configured = true;
}

function isRemoteUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}

function extractCloudinaryPublicId(url) {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\/image\/upload\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z0-9]+)?$/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function removeLocalFile(filePath) {
  if (!filePath) return;
  fs.unlink(filePath, () => {});
}

/**
 * Stores a validated profile photo in Cloudinary when configured, or falls
 * back to keeping the local /uploads file for offline/local development.
 */
async function uploadProfilePhoto(file, userId) {
  if (!isCloudinaryEnabled()) {
    return `/uploads/${file.filename}`;
  }

  ensureCloudinary();
  try {
    const res = await cloudinary.uploader.upload(file.path, {
      folder: `asianlovedate/users/${userId}`,
      resource_type: "image",
      transformation: [
        { width: 1080, height: 1440, crop: "limit", quality: "auto", fetch_format: "auto" },
      ],
    });
    return res.secure_url;
  } finally {
    removeLocalFile(file.path);
  }
}

/**
 * Deletes a profile photo from Cloudinary or local /uploads disk.
 */
async function deleteStoredPhoto(photoUrl) {
  if (!photoUrl) return;
  if (isRemoteUrl(photoUrl)) {
    if (!isCloudinaryEnabled()) return;
    const publicId = extractCloudinaryPublicId(photoUrl);
    if (!publicId) return;
    ensureCloudinary();
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
    } catch (err) {
      console.warn("Cloudinary delete warning:", err.message);
    }
    return;
  }

  const localPath = path.resolve(ROOT_DIR, photoUrl.replace(/^\/+/, ""));
  if (localPath.startsWith(ROOT_DIR + path.sep)) {
    removeLocalFile(localPath);
  }
}

/**
 * Ensures Python face verification receives a readable local image file path,
 * downloading remote Cloudinary photos into a temporary file when needed.
 */
async function resolveLocalPhotoForVerify(photoUrl) {
  if (!isRemoteUrl(photoUrl)) {
    return {
      filePath: path.join(ROOT_DIR, photoUrl),
      cleanup: () => {},
    };
  }

  const res = await fetch(photoUrl, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    throw new Error(`Failed to fetch profile photo (${res.status})`);
  }

  const contentType = res.headers.get("content-type") || "";
  const ext = contentType.includes("png")
    ? ".png"
    : contentType.includes("webp")
      ? ".webp"
      : ".jpg";

  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > MAX_DOWNLOAD_BYTES) {
    throw new Error("Profile photo size invalid");
  }

  const tempPath = path.join(os.tmpdir(), `verify_ref_${crypto.randomUUID()}${ext}`);
  await fs.promises.writeFile(tempPath, buf);

  return {
    filePath: tempPath,
    cleanup: () => removeLocalFile(tempPath),
  };
}

module.exports = {
  uploadProfilePhoto,
  deleteStoredPhoto,
  resolveLocalPhotoForVerify,
};
