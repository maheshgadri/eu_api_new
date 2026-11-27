const router = require("express").Router();
const auth = require("../controllers/authController");
const requireAuth = require("../middleware/firebaseAuth");
const self = require("../middleware/self");

router.post("/firebase-login", auth.firebaseLogin); // verifies the token itself (may create the user)
router.post("/save-token", requireAuth, self("body", "userId"), auth.saveFcmToken);

module.exports = router;
