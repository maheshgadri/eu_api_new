const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");
const UserPhoto = require("../models/UserPhoto");
const { MAX_SELFIE_ATTEMPTS, getNextStep } = require("../utils/onboarding");

const PYTHON_BIN = process.env.PYTHON_BIN || path.join(__dirname, "..", "venv", "bin", "python");
const User = require("../models/User");
const photoModel = require("../models/photoModel");
const {
  uploadProfilePhoto,
  deleteStoredPhoto,
  resolveLocalPhotoForVerify,
} = require("../services/photoStorage");

module.exports.uploadPhotos = async (req, res) => {
    try {
        const userId = req.params.id;

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: "No photos uploaded" });
        }

        if (req.query.replace === "true") {
            const current = await User.findByPk(userId);
            if (current && !current.is_verified) {
                const old = await UserPhoto.findAll({ where: { user_id: userId } });
                for (const o of old) {
                    await deleteStoredPhoto(o.photo_url);
                }
                await UserPhoto.destroy({ where: { user_id: userId } });
            }
        }

        let uploaded = [];

        for (const file of req.files) {
            const fileUrl = await uploadProfilePhoto(file, userId);
            await photoModel.addPhoto(userId, fileUrl);
            uploaded.push(fileUrl);
        }

        const user = await User.findByPk(userId);
        const photoCount = await UserPhoto.count({ where: { user_id: userId } });

        res.json({
            message: "Photos uploaded successfully",
            photos: uploaded,
            next_step: user ? getNextStep(user, photoCount) : "home"
        });

    } catch (err) {
        console.error("Upload Error:", err);
        res.status(500).json({ error: "Upload failed" });
    }
};

module.exports.getPhotos = async (req, res) => {
    try {
        const photos = await photoModel.getPhotos(req.params.id);
        res.json({ photos });
    } catch (err) {
        console.error("Get Photo Error:", err);
        res.status(500).json({ error: "Server error" });
    }
};

module.exports.deletePhoto = async (req, res) => {
  try {
    const photo = await UserPhoto.findByPk(req.params.photoId);
    // Same answer for "missing" and "someone else's", so ids cannot be probed.
    if (!photo || photo.user_id !== req.userId) {
      return res.status(404).json({ error: "Photo not found" });
    }
    await photo.destroy();
    await deleteStoredPhoto(photo.photo_url);
    res.json({ message: "Photo deleted successfully" });
  } catch (err) {
    console.error("Delete Photo Error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// Face matching uses a lot of CPU and memory, so only a few run at once.
const MAX_FACE_JOBS = Number(process.env.MAX_FACE_JOBS) || 2;
let runningJobs = 0;
const waiting = [];

async function withFaceSlot(job) {
  if (runningJobs >= MAX_FACE_JOBS) {
    await new Promise((resolve) => waiting.push(resolve)); // slot is handed over directly
  } else {
    runningJobs++;
  }
  try {
    return await job();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else runningJobs--;
  }
}

function runFaceMatch(storedPath, selfiePath) {
  return new Promise((resolve, reject) => {
    execFile(
      PYTHON_BIN,
      [path.join(__dirname, "..", "verify_face.py"), storedPath, selfiePath],
      { timeout: 60000 },
      (err, stdout) => {
        if (err) return reject(err);
        const out = stdout.trim();
        if (out.includes("BAD_PROFILE_PHOTO")) return resolve("BAD_PROFILE_PHOTO");
        if (out.includes("BAD_SELFIE")) return resolve("BAD_SELFIE");
        if (out.includes("NO_MATCH")) return resolve("NO_MATCH");
        if (out.includes("MATCH")) return resolve("MATCH");
        if (out.includes("ERROR")) return reject(new Error("face script error"));
        return reject(new Error("Unexpected face-match output: " + out));
      }
    );
  });
}

const removeFile = (p) => fs.unlink(p, () => {});

module.exports.verifySelfie = async (req, res) => {
  const selfiePath = req.file && req.file.path;
  let keepSelfie = false;
  let cleanupRefPhoto = () => {};

  try {
    const userId = req.params.id;
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    if (!req.file) return res.status(400).json({ error: "Selfie required" });

    if (user.is_verified) {
      return res.json({ verified: true, photo_status: "verified", attempts_left: 0, next_step: "home" });
    }

    if (user.photo_status === "manual_review" || user.photo_attempts >= MAX_SELFIE_ATTEMPTS) {
      return res.json({
        verified: false,
        photo_status: "manual_review",
        attempts_left: 0,
        next_step: "manual_review",
        message: "Your profile is under review. We'll notify you soon.",
      });
    }

    const photos = await photoModel.getPhotos(userId);
    if (!photos.length) {
      return res.status(400).json({
        error: "Please upload a profile photo first",
        next_step: "upload_photos",
      });
    }

    const mainPhoto = [...photos].sort((a, b) => a.id - b.id)[0];
    const refPhoto = await resolveLocalPhotoForVerify(mainPhoto.photo_url);
    cleanupRefPhoto = refPhoto.cleanup;
    const result = await withFaceSlot(() => runFaceMatch(refPhoto.filePath, selfiePath));

    if (result === "BAD_PROFILE_PHOTO") {
      return res.json({
        verified: false,
        photo_status: "none",
        attempts_left: Math.max(MAX_SELFIE_ATTEMPTS - user.photo_attempts, 0),
        next_step: "selfie",
        message: "Your main profile photo must clearly show only your face. Tap 'Change photo' and upload a clear photo of yourself.",
      });
    }

    if (result === "MATCH") {
      await user.update({
        is_verified: true,
        photo_status: "verified",
        photo_attempts: user.photo_attempts + 1,
      });
      return res.json({ verified: true, photo_status: "verified", attempts_left: 0, next_step: "home" });
    }

    const attempts = user.photo_attempts + 1;
    const attemptsLeft = Math.max(MAX_SELFIE_ATTEMPTS - attempts, 0);
    const toReview = attempts >= MAX_SELFIE_ATTEMPTS;

    await user.update({
      photo_attempts: attempts,
      photo_status: toReview ? "manual_review" : "none",
    });

    if (toReview) keepSelfie = true; // keep the last selfie (private dir) for the reviewer

    const message = toReview
      ? "We couldn't verify automatically. Your profile has been sent for manual review."
      : result === "BAD_SELFIE"
        ? "We couldn't see a clear, single face in your selfie. Use good lighting and look straight at the camera."
        : "Face did not match your profile photos. Please try again.";

    return res.json({
      verified: false,
      photo_status: toReview ? "manual_review" : "none",
      attempts_left: attemptsLeft,
      next_step: toReview ? "manual_review" : "selfie",
      message,
    });
  } catch (err) {
    console.error("Verify selfie error:", err);
    return res.status(500).json({ error: "Photo is not Matched. Please try again." });
  } finally {
    cleanupRefPhoto();
    if (selfiePath && !keepSelfie) removeFile(selfiePath);
  }
};
