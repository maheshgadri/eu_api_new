const router = require("express").Router();
const self = require("../middleware/self");
const { getUserById, updateUserById, deleteAccount } = require("../controllers/userController");

router.get("/:id", getUserById);
router.put("/:id", self("params", "id"), updateUserById);
router.delete("/:id", self("params", "id"), deleteAccount);

module.exports = router;
