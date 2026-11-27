const User = require("../models/User");

// True only if the user exists and has passed selfie verification.
async function isVerifiedUser(userId) {
  if (!userId) return false;
  const u = await User.findByPk(userId, { attributes: ["id", "is_verified"] });
  return !!(u && u.is_verified);
}

const NOT_VERIFIED = {
  error: "Verify your profile with a selfie to use this feature",
  code: "NOT_VERIFIED",
};

module.exports = { isVerifiedUser, NOT_VERIFIED };
