const path = require("path");
const router = require("express").Router();
const photoController = require("../controllers/photoController");
const self = require("../middleware/self");
const { createUpload, imagesOnly } = require("../middleware/imageUpload");

const root = path.join(__dirname, "..");
const upload = createUpload(path.join(root, "uploads"));
// Selfies are biometric data: store outside the public /uploads folder.
const selfieUpload = createUpload(path.join(root, "private", "selfies"));

router.post(
  "/upload/:id",
  self("params", "id"),
  upload.array("photos", 3),
  imagesOnly,
  photoController.uploadPhotos
);

router.get("/:id", photoController.getPhotos);

router.delete("/:photoId", photoController.deletePhoto); // ownership checked in the controller

router.post(
  "/verify/:id",
  self("params", "id"),
  selfieUpload.single("selfie"),
  imagesOnly,
  photoController.verifySelfie
);

module.exports = router;
