import asyncio
import cv2
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Literal, Optional
from app.camera_manager import manager
from app.local_camera_discovery import discover_local_cameras

router = APIRouter(prefix="/api/cameras", tags=["cameras"])


class StartCameraRequest(BaseModel):
    cameraId: str
    function: str = "GENERAL"
    source: Literal["rtsp", "local"] = "rtsp"
    channelNo: Optional[int] = None      # required when source == "rtsp"
    deviceIndex: Optional[int] = None    # required when source == "local"


@router.post("/start")
async def start_camera(req: StartCameraRequest):
    if req.source == "rtsp" and req.channelNo is None:
        raise HTTPException(422, "channelNo is required when source is 'rtsp'")
    if req.source == "local" and req.deviceIndex is None:
        raise HTTPException(422, "deviceIndex is required when source is 'local'")

    loop = asyncio.get_event_loop()
    manager.start_camera(
        req.cameraId, req.function, loop,
        source=req.source, channel=req.channelNo, device_index=req.deviceIndex,
    )
    return {"success": True, "cameraId": req.cameraId, "source": req.source}


@router.get("/discover/local")
async def discover_local():
    """Scan this machine for attached webcams/USB cameras (does not register or start
    anything - just reports what's physically available so the dashboard can offer it
    as an option, e.g. 'Add this laptop's built-in camera as a barcode scanner')."""
    devices = discover_local_cameras()
    return {"success": True, "devices": devices}


@router.post("/{camera_id}/stop")
async def stop_camera(camera_id: str):
    manager.stop_camera(camera_id)
    return {"success": True}


@router.get("/{camera_id}/status")
async def camera_status(camera_id: str):
    return manager.status(camera_id)


@router.get("/{camera_id}/snapshot.jpg")
async def snapshot(camera_id: str):
    """Single current JPEG frame - handy for <img> polling on the dashboard."""
    frame = manager.get_latest_frame(camera_id)
    if frame is None:
        raise HTTPException(404, "No frame available yet for this camera")
    ok, buf = cv2.imencode(".jpg", frame)
    if not ok:
        raise HTTPException(500, "Failed to encode frame")
    return StreamingResponse(iter([buf.tobytes()]), media_type="image/jpeg")


@router.get("/{camera_id}/stream.mjpg")
async def mjpeg_stream(camera_id: str):
    """Simple MJPEG stream the frontend can point an <img> tag at directly for live view."""
    def gen():
        import time
        while True:
            frame = manager.get_latest_frame(camera_id)
            if frame is not None:
                ok, buf = cv2.imencode(".jpg", frame)
                if ok:
                    yield (b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + buf.tobytes() + b"\r\n")
            time.sleep(0.1)

    return StreamingResponse(gen(), media_type="multipart/x-mixed-replace; boundary=frame")
