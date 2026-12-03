"""
Face verification: compare a user's MAIN profile photo with a live selfie.

usage: verify_face.py <profile_photo> <selfie>

Prints (last line is the verdict):
  BAD_PROFILE_PHOTO  profile photo has no clear face / several faces / face too small
  BAD_SELFIE         selfie has no clear face / several faces / face too small
  NO_MATCH           faces are clearly different people
  MATCH              same person
"""
import sys
import numpy as np
from PIL import Image, ImageOps
import face_recognition

MATCH_THRESHOLD = 0.55   # lower = stricter (library default is 0.6)
MIN_FACE_AREA = 0.025    # face must cover >= 2.5% of the image (rejects tiny false detections)
MAX_IMAGE_DIM = 1280     # cap large camera photos for faster, reliable detection


def _load_rgb_image(path):
    """Load an image with EXIF orientation applied and cap oversized dimensions."""
    resample = getattr(Image, "Resampling", Image).LANCZOS
    with Image.open(path) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((MAX_IMAGE_DIM, MAX_IMAGE_DIM), resample)
        return np.array(img)


def _find_upright_face(image):
    """Detect face locations, retrying 90-degree rotations if EXIF orientation was stripped."""
    locations = face_recognition.face_locations(image)
    if locations:
        return image, locations

    for k in (1, 3, 2):  # 90, 270, 180 degrees counterclockwise
        rotated = np.ascontiguousarray(np.rot90(image, k))
        locations = face_recognition.face_locations(rotated)
        if locations:
            return rotated, locations

    return image, []


def single_clear_face(path):
    """Return the face encoding if the image has exactly one reasonably large face, else None."""
    image = _load_rgb_image(path)
    image, locations = _find_upright_face(image)
    if len(locations) != 1:          # none, or a group photo
        return None

    height, width = image.shape[:2]
    top, right, bottom, left = locations[0]
    area = ((right - left) * (bottom - top)) / float(width * height)
    if area < MIN_FACE_AREA:         # tiny "face" = pattern/object, not a real portrait
        return None

    encodings = face_recognition.face_encodings(image, known_face_locations=locations)
    return encodings[0] if encodings else None


try:
    profile_path, selfie_path = sys.argv[1], sys.argv[2]

    profile_enc = single_clear_face(profile_path)
    if profile_enc is None:
        print("BAD_PROFILE_PHOTO")
        sys.exit()

    selfie_enc = single_clear_face(selfie_path)
    if selfie_enc is None:
        print("BAD_SELFIE")
        sys.exit()

    distance = face_recognition.face_distance([profile_enc], selfie_enc)[0]
    print(distance)  # score for debugging; lower = more similar
    print("MATCH" if distance < MATCH_THRESHOLD else "NO_MATCH")

except Exception:
    print("ERROR")
