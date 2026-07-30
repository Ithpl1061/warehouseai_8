"""
OCR capture for labels, invoice/dispatch-note numbers, shipping tags, and vehicle plates.
Uses EasyOCR (CPU-friendly, no external binary dependency like Tesseract).
"""
import logging
from functools import lru_cache
import numpy as np

logger = logging.getLogger("ai-service.ocr")


@lru_cache(maxsize=1)
def get_reader():
    import easyocr
    logger.info("Loading EasyOCR reader (en)...")
    return easyocr.Reader(["en"], gpu=False)


def read_text(frame: np.ndarray, min_confidence: float = 0.4) -> list[dict]:
    """Run OCR on a frame (or a cropped region of interest, e.g. a label or plate crop).
    Returns list of {text, confidence, box}."""
    reader = get_reader()
    results = reader.readtext(frame)

    readings = []
    for box, text, conf in results:
        text = text.strip()
        if not text or conf < min_confidence:
            continue
        readings.append({"text": text, "confidence": float(conf), "box": box})
    return readings


def looks_like_plate(text: str) -> bool:
    """Very loose heuristic for Indian-style number plates (e.g. MH12AB1234) to tag
    OCR readings from vehicle-facing cameras as fieldType=PLATE. Not a strict validator."""
    cleaned = "".join(ch for ch in text.upper() if ch.isalnum())
    return 8 <= len(cleaned) <= 11 and any(ch.isdigit() for ch in cleaned) and any(ch.isalpha() for ch in cleaned)
