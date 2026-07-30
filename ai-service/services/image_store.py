"""
Saves a captured frame (JPEG) to a directory shared with the backend container, so
every detection event - a barcode scan, a vehicle entry, an OCR reading - can be
linked back to the actual image that triggered it, not just a text record.
"""
import os
import cv2
import uuid
import logging
from app.config import settings

logger = logging.getLogger("ai-service.image-store")

os.makedirs(settings.upload_path, exist_ok=True)


def save_frame(frame, prefix: str = "capture") -> str | None:
    """Writes `frame` as a JPEG into the shared uploads directory and returns the
    relative filename (e.g. 'barcode_3f1c2a.jpg') for storing in the DB / serving via
    the backend's /uploads static route. Returns None if the write fails."""
    filename = f"{prefix}_{uuid.uuid4().hex[:10]}.jpg"
    full_path = os.path.join(settings.upload_path, filename)
    try:
        ok = cv2.imwrite(full_path, frame)
        if not ok:
            logger.error(f"cv2.imwrite failed for {full_path}")
            return None
        return filename
    except Exception:
        logger.exception(f"Failed to save frame to {full_path}")
        return None
