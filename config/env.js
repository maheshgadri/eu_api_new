const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const isProduction = process.env.NODE_ENV === "production";

if (isProduction) {
  const missing = ["DB_NAME", "DB_USER", "DB_PASSWORD"].filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error("Missing required environment variables: " + missing.join(", "));
  }
}

module.exports = {
  isProduction,
  port: Number(process.env.PORT) || 5001,
  // Native mobile apps do not need CORS. List web origins here if you add a web client.
  corsOrigin: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
    : !isProduction,
  // Number of reverse proxies in front of the app (1 when behind Nginx).
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
};
