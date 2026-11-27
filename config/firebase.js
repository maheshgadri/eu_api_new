require("./env");
const path = require("path");
const admin = require("firebase-admin");

const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH
  ? path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH)
  : path.join(__dirname, "firebaseServiceAccount.json");

admin.initializeApp({
  credential: admin.credential.cert(require(keyPath)),
});

module.exports = admin;
