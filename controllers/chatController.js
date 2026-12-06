const { isVerifiedUser, NOT_VERIFIED } = require("../utils/requireVerified");
const { Op } = require("sequelize");
const Block = require("../models/BlockedUser");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
// Video ads / message limit disabled for launch (unlimited chat):
// const MessageCredit = require("../models/MessageCredit");
const User = require("../models/User");
const admin = require("../config/firebase");

// const FREE_MESSAGES = 5;      // free messages per sender, per conversation
// const MESSAGES_PER_AD = 5;    // messages unlocked by one rewarded ad
const MAX_MESSAGE_LENGTH = 2000;

const isParticipant = (convo, userId) =>
  !!convo && (convo.user1_id === userId || convo.user2_id === userId);

// Video ads / message limit disabled for launch (unlimited chat):
// async function getQuota(conversation_id, user_id) {
//   const sent = await Message.count({ where: { conversation_id, sender_id: user_id } });
//   const credit = await MessageCredit.findOne({ where: { conversation_id, user_id } });
//   const allowed = FREE_MESSAGES + (credit ? credit.extra : 0);
//   return { sent, allowed, remaining: Math.max(allowed - sent, 0) };
// }

exports.startConversation = async (req, res) => {
  const user1_id = req.userId;
  const user2_id = Number(req.body.user2_id);
  try {
    if (!(await isVerifiedUser(user1_id))) {
      return res.status(403).json(NOT_VERIFIED);
    }
    if (!user2_id || user2_id === user1_id || !(await User.findByPk(user2_id))) {
      return res.status(400).json({ error: "Invalid user" });
    }

    let convo = await Conversation.findOne({
      where: {
        [Op.or]: [
          { user1_id, user2_id },
          { user1_id: user2_id, user2_id: user1_id },
        ],
      },
    });

    if (!convo) {
      convo = await Conversation.create({ user1_id, user2_id, status: "accepted" });
    }

    // Video ads / message limit disabled for launch (unlimited chat):
    // const quota = await getQuota(convo.id, user1_id);

    return res.json({
      conversation_id: convo.id,
      status: convo.status,
      user2_id: convo.user2_id,
      // remaining: quota.remaining,
    });
  } catch (error) {
    console.error("START CONVERSATION ERROR:", error);
    return res.status(500).json({ error: "Server error" });
  }
};

exports.getMessages = async (req, res) => {
  const { conversation_id } = req.params;
  try {
    const convo = await Conversation.findByPk(conversation_id);
    if (!isParticipant(convo, req.userId)) {
      return res.status(403).json({ error: "Not authorized" });
    }
    await Message.update(
      { is_read: true },
      {
        where: {
          conversation_id: convo.id,
          sender_id: { [Op.ne]: req.userId },
          is_read: false,
        },
      }
    );

    const messages = await Message.findAll({
      where: { conversation_id: convo.id },
      order: [["id", "ASC"]],
    });
    return res.json(messages);
  } catch (error) {
    console.error("GET MESSAGES ERROR:", error);
    return res.status(500).json({ error: "Server error" });
  }
};

exports.markAsRead = async (req, res) => {
  const { conversation_id } = req.params;
  try {
    const convo = await Conversation.findByPk(conversation_id);
    if (!isParticipant(convo, req.userId)) {
      return res.status(403).json({ error: "Not authorized" });
    }
    await Message.update(
      { is_read: true },
      {
        where: {
          conversation_id: convo.id,
          sender_id: { [Op.ne]: req.userId },
          is_read: false,
        },
      }
    );
    return res.json({ message: "Marked as read" });
  } catch (error) {
    console.error("MARK READ ERROR:", error);
    return res.status(500).json({ error: "Server error" });
  }
};

exports.sendMessage = async (req, res) => {
  const sender_id = req.userId;
  const { conversation_id, message } = req.body;
  try {
    if (!conversation_id || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Missing data" });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ error: "Message is too long" });
    }
    if (!(await isVerifiedUser(sender_id))) {
      return res.status(403).json(NOT_VERIFIED);
    }

    const convo = await Conversation.findByPk(conversation_id);
    if (!convo) {
      return res.status(404).json({ error: "Conversation not found" });
    }
    if (!isParticipant(convo, sender_id)) {
      return res.status(403).json({ error: "Not authorized" });
    }

    const receiverId = convo.user1_id === sender_id ? convo.user2_id : convo.user1_id;

    const isBlocked = await Block.findOne({
      where: { blocker_id: receiverId, blocked_id: sender_id },
    });
    if (isBlocked) {
      return res.status(403).json({ error: "You are blocked by this user" });
    }

    // Video ads / message limit disabled for launch (unlimited chat):
    // const quota = await getQuota(convo.id, sender_id);
    // if (quota.remaining <= 0) {
    //   return res.status(403).json({
    //     code: "LIMIT_REACHED",
    //     error: "Message limit reached. Watch an ad to send more.",
    //     remaining: 0,
    //   });
    // }

    const msg = await Message.create({
      conversation_id: convo.id,
      sender_id,
      message,
      is_read: false,
    });

    const receiver = await User.findByPk(receiverId);
    const sender = await User.findByPk(sender_id);

    const io = req.app.get("io");
    if (io) {
      io.to(`user:${receiverId}`).emit("new_message_notification", {
        conversation_id: convo.id,
        sender_id,
        senderName: sender?.fullname || "",
        message: message.slice(0, 200),
      });
    }

    if (receiver?.fcm_token) {
      // A failed push (e.g. old/uninstalled device token) must not fail the message.
      try {
        await admin.messaging().send({
          token: receiver.fcm_token,
          notification: {
            title: sender?.fullname || "New message",
            body: message.slice(0, 200),
          },
          data: {
            senderId: String(sender_id),
            senderName: sender?.fullname || "",
            conversationId: String(convo.id),
          },
          android: {
            priority: "high",
          },
          apns: {
            payload: {
              aps: {
                sound: "default",
              },
            },
          },
        });
      } catch (pushErr) {
        console.warn("PUSH FAILED:", pushErr.code || pushErr.message);
        if (pushErr.code === "messaging/registration-token-not-registered") {
          await User.update({ fcm_token: null }, { where: { id: receiverId } });
        }
      }
    }

    return res.json({ message: "Message sent", data: msg /*, remaining: quota.remaining - 1 */ });
  } catch (error) {
    console.error("SEND MESSAGE ERROR:", error);
    return res.status(500).json({ error: "Server error" });
  }
};

exports.acceptRequest = async (req, res) => {
  try {
    const convo = await Conversation.findByPk(req.body.conversation_id);
    if (!convo) {
      return res.status(404).json({ error: "Conversation not found" });
    }
    if (convo.user2_id !== req.userId) {
      return res.status(403).json({ error: "Not authorized" });
    }
    convo.status = "accepted";
    await convo.save();
    return res.json({ message: "Request accepted" });
  } catch (error) {
    console.error("ACCEPT ERROR:", error);
    return res.status(500).json({ error: "Server error" });
  }
};

// Video ads / message limit disabled for launch (unlimited chat):
// // Called by the app after a rewarded ad is watched to the end.
// // TODO: this trusts the app. Verify the reward server-side (e.g. AdMob SSV) before relying on it.
// exports.unlockMessages = async (req, res) => {
//   const user_id = req.userId;
//   const { conversation_id } = req.body;
//   try {
//     if (!conversation_id) {
//       return res.status(400).json({ error: "Missing data" });
//     }
//     const convo = await Conversation.findByPk(conversation_id);
//     if (!isParticipant(convo, user_id)) {
//       return res.status(403).json({ error: "Not authorized" });
//     }
//     const [credit] = await MessageCredit.findOrCreate({
//       where: { conversation_id: convo.id, user_id },
//       defaults: { extra: 0 },
//     });
//     await credit.increment("extra", { by: MESSAGES_PER_AD });
//     const quota = await getQuota(convo.id, user_id);
//     return res.json({ remaining: quota.remaining });
//   } catch (error) {
//     console.error("UNLOCK ERROR:", error);
//     return res.status(500).json({ error: "Server error" });
//   }
// };
