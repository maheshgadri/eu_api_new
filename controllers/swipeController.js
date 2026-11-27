const Like = require("../models/Like");
const Match = require("../models/Match");
const User = require("../models/User");
const { isVerifiedUser, NOT_VERIFIED } = require("../utils/requireVerified");

module.exports.swipe = async (req, res) => {
  try {
    const sender = req.userId;
    const receiver = Number(req.body.receiver_id);
    const status = req.body.status; // like / dislike

    if (!(await isVerifiedUser(sender))) {
      return res.status(403).json(NOT_VERIFIED);
    }
    if (!["like", "dislike"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    if (!receiver || receiver === sender || !(await User.findByPk(receiver))) {
      return res.status(400).json({ error: "Invalid user" });
    }

    await Like.likeUser(sender, receiver, status);

    if (status === "like" && (await Like.checkMutualLike(receiver, sender))) {
      await Match.createMatch(sender, receiver);
      return res.json({ match: true });
    }

    res.json({ match: false });
  } catch (err) {
    console.error("Swipe Error:", err);
    res.status(500).json({ error: "Server error" });
  }
};
