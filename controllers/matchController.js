const Match = require("../models/Match");

module.exports.getMatches = async (req, res) => {
  try {
    const matches = await Match.getMatches(req.userId);
    res.json({ matches });
  } catch (err) {
    console.error("Matches Error:", err);
    res.status(500).json({ error: "Server error" });
  }
};
