const { DataTypes } = require("sequelize");
const db = require("../config/db");

// Table definition, so a new database gets the table on sync().
db.define(
  "Match",
  {
    user1_id: { type: DataTypes.INTEGER, allowNull: false },
    user2_id: { type: DataTypes.INTEGER, allowNull: false },
  },
  {
    tableName: "matches",
    timestamps: false,
    indexes: [{ unique: true, fields: ["user1_id", "user2_id"] }],
  }
);

module.exports = {
  createMatch: async (u1, u2) => {
    // Stored in a fixed order so the same pair cannot be inserted twice.
    const pair = [Number(u1), Number(u2)].sort((a, b) => a - b);
    await db.query("INSERT IGNORE INTO matches (user1_id, user2_id) VALUES (?, ?)", {
      replacements: pair,
    });
  },

  getMatches: async (userId) => {
    const [rows] = await db.query("SELECT * FROM matches WHERE user1_id = ? OR user2_id = ?", {
      replacements: [userId, userId],
    });
    return rows;
  },
};
