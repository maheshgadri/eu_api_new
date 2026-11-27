const router = require("express").Router();
const self = require("../middleware/self");
const {
  addVisit,
  getMyVisitors,
  getVisitCount,
  getUnreadVisitCount,
  markVisitsSeen,
} = require("../controllers/visitController");

const own = self("params", "userId");

router.post("/add", self("body", "visitor_id"), addVisit);
router.get("/count/:userId", own, getVisitCount);
router.get("/unread-count/:userId", own, getUnreadVisitCount);
router.put("/mark-seen/:userId", own, markVisitsSeen);
router.get("/:userId", own, getMyVisitors);

module.exports = router;
