import cv2
import numpy as np
from fastapi import APIRouter, UploadFile, File

from services.ocr_service import read_text, looks_like_plate

router = APIRouter(prefix="/api/ocr", tags=["ocr"])


@router.post("/read-image")
async def read_image(file: UploadFile = File(...)):
    contents = await file.read()
    frame = cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR)
    readings = read_text(frame)
    for r in readings:
        r["fieldType"] = "PLATE" if looks_like_plate(r["text"]) else "LABEL"
    return {"count": len(readings), "readings": readings}
