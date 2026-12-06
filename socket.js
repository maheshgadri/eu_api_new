const admin = require("./config/firebase");
const { findUserByToken } = require("./utils/findUser");
const User = require("./models/User");
const Conversation = require("./models/Conversation");
const Message = require("./models/Message");
const Block = require("./models/BlockedUser");

const isParticipant = (convo, userId) =>
  !!convo && (convo.user1_id === userId || convo.user2_id === userId);

module.exports = (io) => {
  // The client sends its Firebase ID token in the handshake `auth` payload or Authorization header.
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers.authorization?.split("Bearer ")[1];
      if (!token) return next(new Error("Unauthorized"));
      const user = await findUserByToken(await admin.auth().verifyIdToken(token));
      if (!user) return next(new Error("Unauthorized"));
      socket.data.userId = user.id;
      next();
    } catch (err) {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId;
    const presenceRoom = `user:${userId}`;
    socket.join(presenceRoom);

    // Socket handlers must catch their own errors, or a database failure crashes the process.
    const safe = (fn) => async (...args) => {
      try {
        await fn(...args);
      } catch (err) {
        console.error("SOCKET ERROR:", err.message);
      }
    };

    safe(() => User.update({ is_online: true }, { where: { id: userId } }))();
    io.emit("user_status", { userId, is_online: true });

    // Kept as a promise so a message sent right after join_room waits for the check to finish.
    let joining = Promise.resolve();

    socket.on("join_room", (conversationId) => {
      joining = safe(async () => {
        const convo = await Conversation.findByPk(conversationId);
        // The room name keeps the type the client sent, matching what it sends in messages.
        if (isParticipant(convo, userId)) socket.join(conversationId);
      })();
    });

    socket.on(
      "send_message",
      safe(async (data) => {
        await joining;
        const { conversation_id } = data || {};
        const convo = await Conversation.findByPk(conversation_id);
        if (!isParticipant(convo, userId)) return;

        const receiverId = convo.user1_id === userId ? convo.user2_id : convo.user1_id;
        const isBlocked = await Block.findOne({
          where: { blocker_id: receiverId, blocked_id: userId },
        });
        if (isBlocked) return;

        if (convo.status === "pending") {
          const count = await Message.count({ where: { conversation_id } });
          if (count >= 1) return;
        }

        // Keep the client's id types but never let it pretend to be someone else.
        const asSent = (original, id) => (typeof original === "string" ? String(id) : id);
        io.to(conversation_id).emit("receive_message", {
          ...data,
          sender_id: asSent(data.sender_id, userId),
          receiver_id: asSent(data.receiver_id, receiverId),
        });
      })
    );

    socket.on(
      "disconnect",
      safe(async () => {
        // Still online if the user has another open connection.
        if (io.sockets.adapter.rooms.get(presenceRoom)?.size) return;
        const lastSeen = new Date();
        await User.update(
          { is_online: false, last_seen: lastSeen },
          { where: { id: userId } }
        );
        io.emit("user_status", {
          userId,
          is_online: false,
          last_seen: lastSeen.toISOString(),
        });
      })
    );
  });
};
