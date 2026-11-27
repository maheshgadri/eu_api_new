const router = require("express").Router();
const self = require("../middleware/self");
const chatController = require("../controllers/chatController");

router.post("/start", self("body", "user1_id"), chatController.startConversation);
router.get("/:conversation_id/messages", chatController.getMessages);
router.post("/send", self("body", "sender_id"), chatController.sendMessage);
router.post("/accept", self("body", "user_id"), chatController.acceptRequest);
router.post("/unlock", self("body", "user_id"), chatController.unlockMessages);

module.exports = router;
