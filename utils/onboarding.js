// Single source of truth for "where should this user go next?"
// Used by login, photo upload, selfie verification and profile APIs so the
// Flutter app never has to guess the onboarding step.

const MAX_SELFIE_ATTEMPTS = 7;
const MIN_AGE = 18;

function calcAge(dob) {
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

// Returns one of:
// complete_profile | upload_photos | selfie | manual_review | rejected | home
function getNextStep(user, photoCount) {
  if (!user.profile_completed) return "complete_profile";
  if (!photoCount) return "upload_photos";
  if (user.is_verified) return "home";
  if (user.photo_status === "manual_review") return "manual_review";
  if (user.photo_status === "rejected") return "rejected";
  return "selfie";
}

module.exports = { MAX_SELFIE_ATTEMPTS, MIN_AGE, calcAge, getNextStep };
