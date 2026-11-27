const router = require("express").Router();
const self = require("../middleware/self");
const swipe = require("../controllers/swipeController");

router.post("/", self("body", "sender_id"), swipe.swipe);

module.exports = router;
