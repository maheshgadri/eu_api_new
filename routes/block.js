const router = require("express").Router();
const self = require("../middleware/self");
const blockController = require("../controllers/blockController");

router.post("/block", self("body", "blocker_id"), blockController.blockUser);
router.post("/unblock", self("body", "blocker_id"), blockController.unblockUser);
router.get("/check", blockController.checkBlock);

module.exports = router;
