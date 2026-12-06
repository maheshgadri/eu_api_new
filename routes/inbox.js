const express = require("express");
const router = express.Router();

const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const UserPhoto = require("../models/UserPhoto");
const { Op } = require("sequelize");
const self = require("../middleware/self");

router.get("/unread-count/:userId", self("params", "userId"), async (req, res) => {
  const userId = req.userId;
  try {
    const conversations = await Conversation.findAll({
      where: {
        [Op.or]: [{ user1_id: userId }, { user2_id: userId }],
      },
      attributes: ["id"],
    });
    const convoIds = conversations.map((c) => c.id);
    if (!convoIds.length) {
      return res.json({ count: 0 });
    }
    const count = await Message.count({
      where: {
        conversation_id: { [Op.in]: convoIds },
        sender_id: { [Op.ne]: userId },
        is_read: false,
      },
    });
    return res.json({ count });
  } catch (err) {
    console.error("UNREAD MESSAGE COUNT ERROR:", err);
    return res.status(500).json({ error: "Failed to load unread count" });
  }
});

router.get("/:userId", self("params", "userId"), async (req, res) => {
  const userId = req.userId;

  try {
    const conversations = await Conversation.findAll({
      where: {
        [Op.or]: [
          { user1_id: userId },
          { user2_id: userId }
        ]
      }
    });

    let inbox = [];

    for (const convo of conversations) {

      let friendId =
        convo.user1_id == userId ? convo.user2_id :
        convo.user2_id == userId ? convo.user1_id :
        null;

      if (!friendId || friendId == userId) continue;

      const friend = await User.findByPk(friendId, {
        include: [
          { model: UserPhoto, as: "photos" }
        ]
      });

      if (!friend) continue;

      const lastMsg = await Message.findOne({
  where: {
    conversation_id: convo.id
  },
  order: [["created_at", "DESC"]]
});

      if (!lastMsg) continue;

      const hoursAgo = Math.floor(
        (Date.now() - new Date(lastMsg.created_at)) / 3600000
      );

    
      const unreadCount = await Message.count({
        where: {
          conversation_id: convo.id,
          sender_id: { [Op.ne]: userId },
          is_read: false,
        },
      });

          inbox.push({
        user: {
  id: friend.id || 0,
  fullname: friend.fullname || "",
  email: "",                       // private; key kept for the app
  gender: friend.gender || "",     // ✅ REQUIRED
  dob: friend.dob || "",           // ✅ REQUIRED
  is_online: !!friend.is_online,   // green dot in messages list
  last_seen: friend.last_seen || null,
  is_verified: !!friend.is_verified,
  photos: (friend.photos || []).map(p => ({
    photoUrl: p.photo_url || ""
  }))
},
        lastMessage: lastMsg.message,
        unreadCount,
        time: hoursAgo + " hr",
        timeRaw: lastMsg.created_at   // ✅ ADD THIS
      });
    }

    inbox.sort((a, b) => {
      return new Date(b.timeRaw) - new Date(a.timeRaw);
    });

    res.json(inbox);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Inbox loading failed" });
  }
});

module.exports = router;
