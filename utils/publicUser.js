// Removes private fields before one user's data is shown to another.
// email stays in the response as "" because the app expects the key.
const PRIVATE_FIELDS = ["password", "fcm_token", "phone", "photo_attempts", "photo_status"];

function publicUser(user, viewerId) {
  const data = user.toJSON ? user.toJSON() : { ...user };
  delete data.password;
  delete data.fcm_token;
  if (data.id === viewerId) return data;
  PRIVATE_FIELDS.forEach((field) => delete data[field]);
  if ("email" in data) data.email = "";
  return data;
}

module.exports = { publicUser };
