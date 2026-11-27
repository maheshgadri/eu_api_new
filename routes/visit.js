const router = require("express").Router();
const self = require("../middleware/self");
const { addVisit, getMyVisitors } = require("../controllers/visitController");

router.post("/add", self("body", "visitor_id"), addVisit);
router.get("/:userId", self("params", "userId"), getMyVisitors);

module.exports = router;
