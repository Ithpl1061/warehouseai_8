"""
The ai-service does not talk to Postgres directly. It reports everything (scans, alerts,
OCR readings) to the Node/Express backend over HTTP, which owns the database (Prisma).
This module is a thin, reusable HTTP client for that reporting.
"""
import httpx
import logging
from app.config import settings

logger = logging.getLogger("ai-service.backend-client")

HEADERS = {"X-AI-Service-Key": settings.ai_service_key, "Content-Type": "application/json"}


async def post_scans(camera_id: str, direction: str, detections: list, image_path: str | None = None):
    payload = {"cameraId": camera_id, "direction": direction, "detections": detections, "imagePath": image_path}
    return await _post("/api/inventory/scans", payload)


async def post_alert(camera_id: str | None, alert_type: str, message: str, severity: str = "MEDIUM",
                      image_path: str | None = None, zone: str | None = None):
    payload = {
        "cameraId": camera_id, "type": alert_type, "message": message,
        "severity": severity, "imagePath": image_path, "zone": zone,
    }
    return await _post("/api/alerts", payload)


async def post_ocr(camera_id: str, text: str, field_type: str | None = None,
                    image_path: str | None = None, confidence: float | None = None):
    payload = {"cameraId": camera_id, "text": text, "fieldType": field_type,
               "imagePath": image_path, "confidence": confidence}
    return await _post("/api/vision/ocr", payload)


async def post_vehicle_event(camera_id: str, event: str, plate_number: str | None = None,
                              image_path: str | None = None, dock_number: str | None = None):
    """Records a vehicle entry/exit (with plate number + captured image when available)
    so every vehicle movement is a real, queryable record - not just a text alert."""
    payload = {
        "cameraId": camera_id, "event": event, "plateNumber": plate_number,
        "imagePath": image_path, "dockNumber": dock_number,
    }
    return await _post("/api/vehicles", payload)


async def post_camera_status(camera_id: str, status: str):
    """Push a live connection-status change (ONLINE/OFFLINE/ERROR) so the dashboard
    reflects real RTSP connectivity instead of the database's static default."""
    url = f"{settings.backend_url}/api/cameras/{camera_id}/status"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.put(url, json={"status": status}, headers=HEADERS)
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error(f"Failed to PUT {url}: {exc}")
        return None


async def _post(path: str, payload: dict):
    url = f"{settings.backend_url}{path}"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(url, json=payload, headers=HEADERS)
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error(f"Failed to POST {url}: {exc}")
        return None
