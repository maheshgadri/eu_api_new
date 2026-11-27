const User = require("../models/User");
const UserPhoto = require("../models/UserPhoto");
const { calcAge, getNextStep, MIN_AGE } = require("../utils/onboarding");
const { publicUser } = require("../utils/publicUser");

exports.getUserById = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      include: [{ model: UserPhoto, as: "photos", attributes: ["id", "photo_url"] }],
    });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    res.json(publicUser(user, req.userId));
  } catch (err) {
    console.error("Get User Error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

const ALLOWED_UPDATE_FIELDS = [
  "fullname", "dob", "gender", "about", "hobbies", "job_title", "education",
  "weight", "height", "interests", "relationship_goal", "smoking", "drinking",
  "country", "looking_for", "marital_status",
];

exports.updateUserById = async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const updates = {};
    for (const key of ALLOWED_UPDATE_FIELDS) {
      if (req.body?.[key] !== undefined) updates[key] = req.body[key];
    }

    if (updates.dob !== undefined) {
      const age = calcAge(updates.dob);
      if (age === null) return res.status(400).json({ error: "Invalid date of birth" });
      if (age < MIN_AGE) return res.status(400).json({ error: "You must be 18 or older" });
    }

    await user.update({ ...updates, profile_completed: true });
    const photoCount = await UserPhoto.count({ where: { user_id: user.id } });

    res.json({
      message: "Profile updated",
      user: publicUser(user, req.userId),
      next_step: getNextStep(user, photoCount),
    });
  } catch (err) {
    console.error("Update Error:", err);
    res.status(500).json({ error: "Server error" });
  }
};
