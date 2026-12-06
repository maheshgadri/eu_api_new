const env = require("./config/env");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const path = require("path");
const http = require("http");
const { Server } = require("socket.io");
const { DataTypes } = require("sequelize");
const sequelize = require("./config/db");
const requireAuth = require("./middleware/firebaseAuth");

// MODELS (registered before sync)
const User = require("./models/User");
require("./models");
require("./models/Conversation");
const Message = require("./models/Message");
require("./models/MessageCredit");
require("./models/BlockedUser");
require("./models/Like");
require("./models/Match");

const app = express();
app.set("trust proxy", env.trustProxy);
// Photos may be shown by a web client on another origin.
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: env.corsOrigin }));

app.get("/health", async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ status: "ok" });
  } catch (err) {
    res.status(503).json({ status: "database unavailable" });
  }
});

// Public profile photos (served before the rate limiter: one screen loads many images)
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const limit = (max) =>
  rateLimit({ windowMs: 60 * 1000, limit: max, standardHeaders: "draft-7", legacyHeaders: false });

app.use(limit(600));
app.use("/auth", limit(30));
app.use("/photos/verify", limit(10));
app.use(express.json({ limit: "100kb" }));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: env.corsOrigin } });
require("./socket")(io);
app.set("io", io);

// ROUTES: everything except /auth/firebase-login requires a Firebase token
app.use("/auth", require("./routes/auth"));
app.use("/photos", requireAuth, require("./routes/photo"));
app.use("/swipe", requireAuth, require("./routes/swipe"));
app.use("/matches", requireAuth, require("./routes/match"));
app.use(["/feed", "/api/feed"], requireAuth, require("./routes/feed"));
app.use("/api/users", requireAuth, require("./routes/user"));
app.use("/api/chat", requireAuth, require("./routes/chatRoutes"));
app.use("/api/inbox", requireAuth, require("./routes/inbox"));
app.use("/api/block", requireAuth, require("./routes/block"));
app.use("/api/visits", requireAuth, require("./routes/visit"));
app.use("/api/profile-visits", requireAuth, require("./routes/profileVisitRoutes"));

app.use((req, res) => res.status(404).json({ error: "Not found" }));

// Errors not handled by a route: log the detail, send a generic message.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(req.method, req.path, err);
  res.status(status).json({ error: status === 500 ? "Server error" : "Bad request" });
});

// sync() does not change existing tables, so apply these small changes ourselves.
async function updateUsersTable() {
  const qi = sequelize.getQueryInterface();
  const cols = await qi.describeTable("users");

  if (!cols.photo_status) {
    await qi.addColumn("users", "photo_status", {
      type: DataTypes.STRING, allowNull: false, defaultValue: "none",
    });
    // users already verified before this change
    await sequelize.query("UPDATE users SET photo_status='verified' WHERE is_verified = 1");
    console.log("Added users.photo_status");
  }
  if (!cols.photo_attempts) {
    await qi.addColumn("users", "photo_attempts", {
      type: DataTypes.INTEGER, allowNull: false, defaultValue: 0,
    });
    console.log("Added users.photo_attempts");
  }
  // Phone-login users have no email. (Raw SQL keeps the existing unique index as it is.)
  if (!cols.email.allowNull) {
    await sequelize.query("ALTER TABLE users MODIFY email VARCHAR(255) NULL");
    console.log("users.email is now optional");
  }
}

async function updateMessagesTable() {
  const qi = sequelize.getQueryInterface();
  const tableName = Message.getTableName();
  const cols = await qi.describeTable(tableName);

  if (!cols.is_read) {
    await qi.addColumn(tableName, "is_read", {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });
    // Keep new messages defaulting to unread at DB level after backfilling old rows as read.
    await qi.changeColumn(tableName, "is_read", {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });
    console.log("Added Messages.is_read");
  }
}

async function start() {
  await sequelize.sync();
  await updateUsersTable();
  await updateMessagesTable();
  // No sockets are connected yet, so clear flags left over from the last run.
  await User.update({ is_online: false }, { where: { is_online: true }, silent: true });
  server.listen(env.port, () => console.log(`API running with Socket.io on port ${env.port}`));
}

start().catch((err) => {
  console.error("Startup failed:", err);
  process.exit(1);
});

function shutdown() {
  io.close(() => sequelize.close().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
