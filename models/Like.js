const { DataTypes } = require("sequelize");
const db = require("../config/db");

// Table definition, so a new database gets the table on sync().
db.define(
  "Like",
  {
    sender_id: { type: DataTypes.INTEGER, allowNull: false },
    receiver_id: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.STRING, allowNull: false },
  },
  {
    tableName: "likes",
    timestamps: false,
    indexes: [{ unique: true, fields: ["sender_id", "receiver_id"] }],
  }
);

module.exports = {
  likeUser: async (sender, receiver, status) => {
    await db.query(
      `INSERT INTO likes (sender_id, receiver_id, status)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status)`,
      { replacements: [sender, receiver, status] }
    );
  },

  checkMutualLike: async (sender, receiver) => {
    const [rows] = await db.query(
      `SELECT 1 FROM likes
       WHERE sender_id = ? AND receiver_id = ? AND status = 'like'
       LIMIT 1`,
      { replacements: [sender, receiver] }
    );
    return rows.length > 0;
  },
};
