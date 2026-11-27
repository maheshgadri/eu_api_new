const FORBIDDEN = { error: "Not authorized" };

// The user id at req[source][key] must belong to the logged-in user.
// For body and params it is then replaced with the trusted numeric id.
module.exports = (source, key) => (req, res, next) => {
  const value = req[source]?.[key];
  if (value !== undefined && Number(value) !== req.userId) {
    return res.status(403).json(FORBIDDEN);
  }
  if (source !== "query") {
    req[source] = req[source] || {};
    req[source][key] = req.userId;
  }
  next();
};
