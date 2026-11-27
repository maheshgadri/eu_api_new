const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

// Extra message credits a user has earned (e.g. by watching a rewarded ad)
// in one conversation. Free allowance is defined in controllers/chatController.js.
const MessageCredit = sequelize.define(
  "MessageCredit",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    conversation_id: { type: DataTypes.INTEGER, allowNull: false },
    extra: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  },
  {
    tableName: "message_credits",
    timestamps: true,
    indexes: [{ unique: true, fields: ["user_id", "conversation_id"] }],
  }
);

module.exports = MessageCredit;
