const router = require("express").Router();
const self = require("../middleware/self");
const match = require("../controllers/matchController");

router.get("/:id", self("params", "id"), match.getMatches);

module.exports = router;
