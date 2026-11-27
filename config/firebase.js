require("./env");
const path = require("path");
const admin = require("firebase-admin");

// Hosts such as Railway pass the key's JSON in a variable; otherwise it is read from a file.
function loadServiceAccount() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    try {
      return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    } catch (err) {
      // The parse error is not shown because it can quote part of the key.
      throw new Error("FIREBASE_SERVICE_ACCOUNT is not valid JSON");
    }
  }
  return require(
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH
      ? path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH)
      : path.join(__dirname, "firebaseServiceAccount.json")
  );
}

admin.initializeApp({
  credential: admin.credential.cert(loadServiceAccount()),
});

module.exports = admin;
