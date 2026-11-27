const { ProfileVisit, User, UserPhoto } = require("../models");

const fail = (res, err) => {
  console.error("Visit Error:", err);
  res.status(500).json({ error: "Server error" });
};

exports.addVisit = async (req, res) => {
  try {
    const profile_user_id = Number(req.body.profile_user_id);
    const { visitor_id } = req.body; // the logged-in user
    if (profile_user_id === visitor_id) {
      return res.json({ success: true });
    }
    if (!profile_user_id || !(await User.findByPk(profile_user_id))) {
      return res.status(400).json({ error: "Invalid user" });
    }
    await ProfileVisit.create({ profile_user_id, visitor_id });
    res.json({ success: true });
  } catch (err) {
    fail(res, err);
  }
};

exports.getMyVisitors = async (req, res) => {
  try {
    const visits = await ProfileVisit.findAll({
      where: { profile_user_id: req.userId },
      include: [
        {
          model: User,
          as: "visitor",
          attributes: ["id", "fullname", "dob", "country"],
          include: [{ model: UserPhoto, as: "photos", attributes: ["photo_url"] }],
        },
      ],
      order: [["createdAt", "DESC"]],
    });
    res.json(visits);
  } catch (err) {
    fail(res, err);
  }
};

exports.getVisitCount = async (req, res) => {
  try {
    const count = await ProfileVisit.count({ where: { profile_user_id: req.userId } });
    res.json({ count });
  } catch (err) {
    fail(res, err);
  }
};

exports.getUnreadVisitCount = async (req, res) => {
  try {
    const count = await ProfileVisit.count({
      where: { profile_user_id: req.userId, is_seen: false },
    });
    res.json({ count });
  } catch (err) {
    fail(res, err);
  }
};

exports.markVisitsSeen = async (req, res) => {
  try {
    await ProfileVisit.update(
      { is_seen: true },
      { where: { profile_user_id: req.userId, is_seen: false } }
    );
    res.json({ success: true });
  } catch (err) {
    fail(res, err);
  }
};
