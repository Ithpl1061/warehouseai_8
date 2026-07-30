"""
Multi-barcode / QR detection & decoding from a single frame.

This is the core of the "scan multiple products simultaneously" requirement: instead of
an operator scanning one barcode at a time with a handheld scanner, a camera frame covering
a pallet, conveyor section or shelf is decoded in one pass and can return many barcodes at once.
"""
import cv2
import numpy as np
from pyzbar import pyzbar
import logging

logger = logging.getLogger("ai-service.barcode")


def _preprocess_variants(frame: np.ndarray):
    """Yield a few preprocessed versions of the frame to maximize decode hit-rate
    under warehouse lighting (glare, low contrast, motion blur)."""
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    yield gray

    # Adaptive threshold helps with uneven lighting on shrink-wrap / glossy labels
    thresh = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 5)
    yield thresh

    # Mild sharpening helps with slight motion blur from conveyor movement
    blur = cv2.GaussianBlur(gray, (0, 0), 3)
    sharpened = cv2.addWeighted(gray, 1.5, blur, -0.5, 0)
    yield sharpened


def detect_barcodes(frame: np.ndarray) -> list[dict]:
    """Detect & decode all barcodes/QR codes in a frame.

    Returns a de-duplicated list of dicts: {barcode, symbology, box: [x,y,w,h]}
    """
    found = {}

    for variant in _preprocess_variants(frame):
        for obj in pyzbar.decode(variant):
            try:
                data = obj.data.decode("utf-8").strip()
            except UnicodeDecodeError:
                continue
            if not data:
                continue
            key = data  # de-dupe by decoded value; same box can be picked up by multiple variants
            if key not in found:
                x, y, w, h = obj.rect
                found[key] = {
                    "barcode": data,
                    "symbology": obj.type,
                    "box": [x, y, w, h],
                }

    return list(found.values())


def crop_zoom(frame: np.ndarray, box: list[int], padding_ratio: float = 0.6, upscale: float = 3.0) -> np.ndarray:
    """Digital zoom for fixed (non-PTZ) cameras: crops tightly around a detected
    barcode's box with a bit of padding for context, then upscales it so it reads
    like the camera actually zoomed in on it. This is a software substitute for
    optical zoom - these lenses have no motor, so there is no physical zoom to
    trigger; this is the equivalent the dashboard can actually show.
    """
    frame_h, frame_w = frame.shape[:2]
    x, y, w, h = box

    pad_x, pad_y = int(w * padding_ratio), int(h * padding_ratio)
    x1 = max(0, x - pad_x)
    y1 = max(0, y - pad_y)
    x2 = min(frame_w, x + w + pad_x)
    y2 = min(frame_h, y + h + pad_y)

    crop = frame[y1:y2, x1:x2]
    if crop.size == 0:
        return frame  # fallback: box was degenerate, just return the full frame

    new_w, new_h = int(crop.shape[1] * upscale), int(crop.shape[0] * upscale)
    return cv2.resize(crop, (new_w, new_h), interpolation=cv2.INTER_CUBIC)


def annotate_frame(frame: np.ndarray, detections: list[dict]) -> np.ndarray:
    """Draw boxes + decoded values on a copy of the frame, useful for the live-view / debug endpoint."""
    out = frame.copy()
    for det in detections:
        x, y, w, h = det["box"]
        cv2.rectangle(out, (x, y), (x + w, y + h), (0, 200, 0), 2)
        cv2.putText(out, det["barcode"], (x, max(y - 8, 0)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 200, 0), 2)
    return out