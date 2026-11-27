const { Op } = require("sequelize");
const Block = require("../models/BlockedUser");

exports.blockUser = async (req, res) => {
  const { blocker_id, blocked_id } = req.body; // blocker_id is the logged-in user
  try {
    if (!Number(blocked_id) || Number(blocked_id) === blocker_id) {
      return res.status(400).json({ error: "Invalid user" });
    }
    const exists = await Block.findOne({ where: { blocker_id, blocked_id } });
    if (exists) {
      return res.json({ message: "Already blocked" });
    }
    await Block.create({ blocker_id, blocked_id });
    res.json({ message: "User blocked successfully" });
  } catch (err) {
    console.error("Block Error:", err);
    res.status(500).json({ error: "Block failed" });
  }
};

exports.unblockUser = async (req, res) => {
  const { blocker_id, blocked_id } = req.body;
  try {
    if (!Number(blocked_id)) {
      return res.status(400).json({ error: "Invalid user" });
    }
    await Block.destroy({ where: { blocker_id, blocked_id } });
    res.json({ message: "User unblocked" });
  } catch (err) {
    console.error("Unblock Error:", err);
    res.status(500).json({ error: "Unblock failed" });
  }
};

exports.checkBlock = async (req, res) => {
  const user1 = Number(req.query.user1);
  const user2 = Number(req.query.user2);
  try {
    if (!user1 || !user2) {
      return res.status(400).json({ error: "Invalid user" });
    }
    if (user1 !== req.userId && user2 !== req.userId) {
      return res.status(403).json({ error: "Not authorized" });
    }
    const block = await Block.findOne({
      where: {
        [Op.or]: [
          { blocker_id: user1, blocked_id: user2 },
          { blocker_id: user2, blocked_id: user1 },
        ],
      },
    });
    res.json({ blocked: !!block });
  } catch (err) {
    console.error("Check Block Error:", err);
    res.status(500).json({ error: "Check failed" });
  }
};
