const geoip = require("geoip-lite");
const countries = require("i18n-iso-countries");
countries.registerLocale(require("i18n-iso-countries/langs/en.json"));
const admin = require("../config/firebase");
const User = require("../models/User");
const UserPhoto = require("../models/UserPhoto");
const { getNextStep } = require("../utils/onboarding");
const { findUserByToken } = require("../utils/findUser");

module.exports.saveFcmToken = async (req, res) => {
  try {
    const { fcmToken } = req.body;
    if (!fcmToken) {
      return res.status(400).json({ error: "Missing data" });
    }
    // One device belongs to one account: stop pushes to whoever used it before.
    await User.update({ fcm_token: null }, { where: { fcm_token: fcmToken } });
    await User.update({ fcm_token: fcmToken }, { where: { id: req.userId } });
    return res.json({ message: "FCM token saved" });
  } catch (err) {
    console.error("SAVE TOKEN ERROR:", err);
    res.status(500).json({ error: "Server error" });
  }
};

module.exports.firebaseLogin = async (req, res) => {
  const token = req.headers.authorization?.split("Bearer ")[1];
  if (!token) {
    return res.status(401).json({ error: "No token provided" });
  }

  let decoded;
  try {
    decoded = await admin.auth().verifyIdToken(token);
  } catch (err) {
    console.warn("Login token rejected:", err.code, err.message);
    return res.status(401).json({ error: "Invalid Firebase token" });
  }

  try {
    const { uid, email, email_verified, phone_number, name } = decoded;
    const verifiedEmail = email && email_verified ? email : null;
    if (!verifiedEmail && !phone_number) {
      return res.status(403).json({
        error: "Please verify your email address to continue",
        code: "EMAIL_NOT_VERIFIED",
      });
    }

    let user = await findUserByToken(decoded);
    if (!user) {
      // Session-restore calls from AuthGate must not silently recreate a deleted MySQL account.
      if (req.body?.restore === true) {
        return res.status(401).json({ error: "User not registered" });
      }
      // On Railway, req.ip can be a proxy's address; its edge puts the client's in X-Real-IP.
      // Elsewhere that header is not trusted, and req.ip follows TRUST_PROXY.
      const ip = (process.env.RAILWAY_ENVIRONMENT && req.get("x-real-ip")) || req.ip;
      const geo = geoip.lookup(ip);
      user = await User.create({
        fullname: name || "User",
        email: verifiedEmail,
        phone: phone_number || null,
        password: "firebase", // unused: Firebase handles sign-in
        gender: "Other",
        dob: "2000-01-01",
        is_verified: false, // becomes true only after selfie verification
        country: countries.getName(geo?.country || "", "en") || "India",
      });
    }

    const photoCount = await UserPhoto.count({ where: { user_id: user.id } });

    return res.json({
      message: "Login success",
      token,
      userId: user.id,
      firebaseUid: uid,
      is_verified: user.is_verified,
      photo_status: user.photo_status,
      photo_attempts: user.photo_attempts,
      next_step: getNextStep(user, photoCount),
      fullname: user.fullname,
      email: user.email,
      phone: user.phone,
      gender: user.gender,
      dob: user.dob,
      about: user.about,
      country: user.country,
      profile_completed: user.profile_completed,
    });
  } catch (err) {
    console.error("FIREBASE LOGIN ERROR:", err);
    return res.status(500).json({ error: "Login failed" });
  }
};

//test dec