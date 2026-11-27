const User = require("../models/User");

// Maps a verified Firebase token to our user row.
// An unverified email is never trusted: anyone can sign up to Firebase with someone else's address.
async function findUserByToken({ email, email_verified, phone_number }) {
  if (email && email_verified) return User.findOne({ where: { email } });
  if (phone_number) return User.findOne({ where: { phone: phone_number } });
  return null;
}

module.exports = { findUserByToken };
