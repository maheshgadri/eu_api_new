const admin = require("../config/firebase");
const { findUserByToken } = require("../utils/findUser");

// Requires a valid Firebase ID token and sets req.userId to the matching database user.
module.exports = async (req, res, next) => {
  const token = req.headers.authorization?.split("Bearer ")[1];
  if (!token) {
    return res.status(401).json({ error: "No token provided" });
  }

  let decoded;
  try {
    decoded = await admin.auth().verifyIdToken(token);
  } catch (err) {
    console.warn("Token rejected:", err.code || err.message);
    return res.status(401).json({ error: "Invalid Firebase token" });
  }

  try {
    const user = await findUserByToken(decoded);
    if (!user) return res.status(401).json({ error: "User not registered" });
    req.firebaseUser = decoded;
    req.userId = user.id;
    next();
  } catch (err) {
    next(err);
  }
};
