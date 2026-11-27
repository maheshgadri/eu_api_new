const router = require("express").Router();
const { Op } = require("sequelize");
const User = require("../models/User");
const UserPhoto = require("../models/UserPhoto");
const Block = require("../models/BlockedUser");
const self = require("../middleware/self");
const { publicUser } = require("../utils/publicUser");
const { MIN_AGE } = require("../utils/onboarding");

const MAX_AGE = 100;

// Ids hidden from this user: people they blocked and people who blocked them.
async function getBlockedIds(userId) {
  const blocked = await Block.findAll({
    where: { [Op.or]: [{ blocker_id: userId }, { blocked_id: userId }] },
  });
  return blocked.map((b) => (b.blocker_id === userId ? b.blocked_id : b.blocker_id));
}

async function findFeedUsers(viewerId, filters = {}) {
  const users = await User.findAll({
    where: {
      ...filters,
      is_verified: true,
      id: { [Op.ne]: viewerId, [Op.notIn]: await getBlockedIds(viewerId) },
    },
    attributes: [
      "id", "fullname", "email", "gender", "dob", "is_online", "last_seen",
      "country", "looking_for", "marital_status", "is_verified",
    ],
    include: [{ model: UserPhoto, as: "photos", attributes: ["id", "photo_url"], limit: 3 }],
  });
  return users.map((u) => publicUser(u, viewerId));
}

// Date of birth of someone turning `age` today.
function dobForAge(age) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - age);
  return d.toISOString().split("T")[0];
}

const clampAge = (value, fallback) => {
  const age = Number(value) || fallback;
  return Math.min(Math.max(Math.floor(age), MIN_AGE), MAX_AGE);
};

// Keep above "/:id", otherwise "filter" is treated as an id.
router.get("/filter", self("query", "excludeUserId"), async (req, res) => {
  try {
    const { minAge, maxAge, lookingFor, onlineOnly } = req.query;
    const filters = {
      dob: {
        [Op.between]: [
          dobForAge(clampAge(maxAge, MAX_AGE)),
          dobForAge(clampAge(minAge, MIN_AGE)),
        ],
      },
    };
    if (typeof lookingFor === "string" && lookingFor) filters.gender = lookingFor;
    if (onlineOnly === "true") filters.is_online = true;

    res.json({ users: await findFeedUsers(req.userId, filters) });
  } catch (err) {
    console.error("Filter Error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:id", self("params", "id"), async (req, res) => {
  try {
    res.json({ users: await findFeedUsers(req.userId) });
  } catch (err) {
    console.error("Feed Error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
