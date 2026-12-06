const fs = require("fs");
const path = require("path");
const { Op } = require("sequelize");
const admin = require("../config/firebase");
const User = require("../models/User");
const UserPhoto = require("../models/UserPhoto");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const MessageCredit = require("../models/MessageCredit");
const BlockedUser = require("../models/BlockedUser");
const ProfileVisit = require("../models/ProfileVisit");
const Like = require("../models/Like");
const Match = require("../models/Match");
const { calcAge, getNextStep, MIN_AGE } = require("../utils/onboarding");
const { publicUser } = require("../utils/publicUser");

exports.getUserById = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      include: [{ model: UserPhoto, as: "photos", attributes: ["id", "photo_url"] }],
    });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    res.json(publicUser(user, req.userId));
  } catch (err) {
    console.error("Get User Error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

const ALLOWED_UPDATE_FIELDS = [
  "fullname", "dob", "gender", "about", "hobbies", "job_title", "education",
  "weight", "height", "interests", "relationship_goal", "smoking", "drinking",
  "country", "looking_for", "marital_status",
];

exports.updateUserById = async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const updates = {};
    for (const key of ALLOWED_UPDATE_FIELDS) {
      if (req.body?.[key] !== undefined) updates[key] = req.body[key];
    }

    if (updates.dob !== undefined) {
      const age = calcAge(updates.dob);
      if (age === null) return res.status(400).json({ error: "Invalid date of birth" });
      if (age < MIN_AGE) return res.status(400).json({ error: "You must be 18 or older" });
    }

    await user.update({ ...updates, profile_completed: true });
    const photoCount = await UserPhoto.count({ where: { user_id: user.id } });

    res.json({
      message: "Profile updated",
      user: publicUser(user, req.userId),
      next_step: getNextStep(user, photoCount),
    });
  } catch (err) {
    console.error("Update Error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

exports.deleteAccount = async (req, res) => {
  const userId = req.userId;
  const uid = req.firebaseUser?.uid;
  try {
    const photos = await UserPhoto.findAll({ where: { user_id: userId } });
    for (const p of photos) {
      fs.unlink(path.join(__dirname, "..", p.photo_url), () => {});
    }

    const convos = await Conversation.findAll({
      where: { [Op.or]: [{ user1_id: userId }, { user2_id: userId }] },
      attributes: ["id"],
    });
    const convoIds = convos.map((c) => c.id);
    if (convoIds.length) {
      await Message.destroy({ where: { conversation_id: { [Op.in]: convoIds } } });
      await MessageCredit.destroy({ where: { conversation_id: { [Op.in]: convoIds } } });
      await Conversation.destroy({ where: { id: { [Op.in]: convoIds } } });
    }

    await UserPhoto.destroy({ where: { user_id: userId } });
    await BlockedUser.destroy({
      where: { [Op.or]: [{ blocker_id: userId }, { blocked_id: userId }] },
    });
    await ProfileVisit.destroy({
      where: { [Op.or]: [{ profile_user_id: userId }, { visitor_id: userId }] },
    });
    await Like.destroy({
      where: { [Op.or]: [{ from_user_id: userId }, { to_user_id: userId }] },
    });
    await Match.destroy({
      where: { [Op.or]: [{ user1_id: userId }, { user2_id: userId }] },
    });
    await User.destroy({ where: { id: userId } });

    if (uid) {
      try {
        await admin.auth().deleteUser(uid);
      } catch (fbErr) {
        if (fbErr.code !== "auth/user-not-found") {
          console.warn("Firebase deleteUser warning:", fbErr.code || fbErr.message);
        }
      }
    }

    return res.json({ message: "Account deleted" });
  } catch (err) {
    console.error("Delete Account Error:", err);
    return res.status(500).json({ error: "Server error" });
  }
};
