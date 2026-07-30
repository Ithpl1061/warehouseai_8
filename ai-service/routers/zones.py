from fastapi import APIRouter
from pydantic import BaseModel
from services import intrusion_detection

router = APIRouter(prefix="/api/zones", tags=["zones"])


class ZoneRequest(BaseModel):
    cameraId: str
    zoneName: str
    points: list[list[int]]  # [[x1,y1],[x2,y2],...] polygon in pixel coords of that camera's frame


@router.post("/register")
async def register_zone(req: ZoneRequest):
    points = [(p[0], p[1]) for p in req.points]
    intrusion_detection.register_zone(req.cameraId, req.zoneName, points)
    return {"success": True, "cameraId": req.cameraId, "zoneName": req.zoneName}


@router.get("/{camera_id}")
async def list_zones(camera_id: str):
    zones = intrusion_detection.get_zones(camera_id)
    return {"cameraId": camera_id, "zones": list(zones.keys())}
