import cv2
import numpy as np
from fastapi import APIRouter, UploadFile, File

from services.barcode_service import detect_barcodes

router = APIRouter(prefix="/api/barcode", tags=["barcode"])


@router.post("/scan-image")
async def scan_image(file: UploadFile = File(...)):
    """Test/debug endpoint: upload a still image and get back every barcode found in it.
    Useful for validating camera placement/focus before wiring up live RTSP scanning."""
    contents = await file.read()
    frame = cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR)
    detections = detect_barcodes(frame)
    return {"count": len(detections), "detections": detections}
