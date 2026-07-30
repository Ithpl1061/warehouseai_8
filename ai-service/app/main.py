import asyncio
import logging
import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.camera_manager import manager
from routers import cameras, barcode, ocr, zones

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("ai-service.main")

app = FastAPI(title="Warehouse AI Vision Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(cameras.router)
app.include_router(barcode.router)
app.include_router(ocr.router)
app.include_router(zones.router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "ai-service", "activeCameras": len(manager.workers)}


@app.on_event("startup")
async def startup_event():
    """On boot, ask the backend for the registered camera list (from the CP Plus NVR,
    10.10.52.20, 20+ channels) and start an RTSP worker + detection pipeline per camera.

    Retries with backoff for up to ~30s, since in docker-compose the backend container
    (which itself waits on Postgres + runs migrations) can take a few seconds longer to
    become ready than this service does."""
    loop = asyncio.get_event_loop()
    cameras_payload = []
    max_attempts = 6
    delay = 2.0

    for attempt in range(1, max_attempts + 1):
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    f"{settings.backend_url}/api/cameras",
                    headers={"X-AI-Service-Key": settings.ai_service_key},
                )
                resp.raise_for_status()
                cameras_payload = resp.json().get("data", [])
                break
        except Exception as exc:
            logger.warning(f"Attempt {attempt}/{max_attempts}: could not fetch camera list "
                            f"from backend ({exc}). Retrying in {delay:.0f}s...")
            if attempt == max_attempts:
                logger.warning("Giving up for now. Start cameras manually via POST /api/cameras/start, "
                                "or restart this service once the backend is confirmed up.")
                return
            await asyncio.sleep(delay)
            delay = min(delay * 1.5, 10.0)

    active = [c for c in cameras_payload if c.get("enabled", True)]
    logger.info(f"Starting {len(active)} camera workers with a staggered delay "
                f"(to avoid tripping the NVR's brute-force login protection)...")
    await manager.start_all_staggered(
        [{
            "id": c["id"],
            "function": c["function"],
            # Camera.source in the backend schema is "RTSP" or "LOCAL" (uppercase);
            # the ai-service's own convention is lowercase - normalize here.
            "source": c.get("source", "RTSP").lower(),
            "channelNo": c.get("channelNo"),
            "deviceIndex": c.get("deviceIndex"),
        } for c in active],
        loop,
    )
    logger.info(f"Started {len(active)} camera workers from backend registry.")


@app.on_event("shutdown")
async def shutdown_event():
    for camera_id in list(manager.workers.keys()):
        manager.stop_camera(camera_id)
