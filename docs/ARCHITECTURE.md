# Architecture

## Data flow

1. **NVR (10.10.52.20)** streams RTSP/H.264 from 20+ CP Plus cameras.
2. **ai-service** opens one RTSP connection per enabled camera (`CameraWorker` thread,
   `app/camera_manager.py`), keeps only the latest frame in memory, and samples it at
   `AI_frame_sample_interval_sec` (default 1s) through the pipeline matching that
   camera's assigned `function`:
   - `BARCODE_SCAN` → `services/barcode_service.py` (pyzbar multi-decode)
   - `INTRUSION` → `services/intrusion_detection.py` (YOLO person detection + polygon zones)
   - `VEHICLE` / `YARD` → `services/tracking.py` (YOLO vehicle detection + centroid tracker)
   - `OCR` → `services/ocr_service.py` (EasyOCR)
   - `TIME_MOTION` → `services/tracking.py` people-counting/dwell variant
3. Any detection result is POSTed to the **backend** (`app/database.py` HTTP client) using
   a shared service key (`X-AI-Service-Key`), not a user JWT.
4. **backend** persists it via Prisma to Postgres and emits a **socket.io** event
   (`inventory:scan`, `alert:new`, `ocr:new`) so the dashboard updates live.
5. **frontend** subscribes to those socket events and also polls REST endpoints for
   historical data (`/api/reports/*`, `/api/inventory/scans`, `/api/alerts`).

## Why one AI service instead of separate services per feature

All five "adjacent" use cases (time & motion, intrusion, vehicle tracking, yard
management, OCR) share the same expensive resource: an open RTSP connection and a
loaded detection model. Running them as one service means:
- One RTSP connection per camera, not one per feature
- One shared YOLOv8 model instance (`services/object_detection.py`, `lru_cache`) reused
  by intrusion detection, vehicle tracking and motion tracking
- Camera "function" in the database is the single source of truth for which pipeline runs

## Scaling beyond this MVP

- **CPU load**: YOLOv8n on 20+ streams at 1 FPS sampling is workable on a modest CPU server;
  going higher FPS or accuracy (yolov8s/m) will want a GPU. `object_detection.get_model()`
  is the only place you'd swap `device="cuda"`.
- **Multiple ai-service replicas**: intrusion dwell-timers and trackers currently live in
  in-process memory (`_zone_state`, `_vehicle_trackers` dicts). If you run more than one
  ai-service replica, move that state to Redis so cameras aren't double-processed.
- **Tracking accuracy**: the built-in `CentroidTracker` in `services/tracking.py` is
  intentionally simple. For crowded scenes or overlapping camera FOVs, swap in
  ByteTrack/DeepSORT (both drop in cleanly since `object_detection.py` already returns
  per-frame detections in a generic format).
- **OCR/motion volume**: `TIME_MOTION` and `OCR` pipelines are high-frequency; batch/aggregate
  before posting to the backend rather than posting every sampled frame (see the `_run_motion`
  stub in `camera_manager.py`).

## Security notes

- The ai-service authenticates to the backend with a static shared key
  (`AI_SERVICE_KEY` / `X-AI-Service-Key` header) — rotate this in production and consider
  mTLS or a VPN between the two if they're not co-located.
- NVR credentials are stored in plaintext in `.env` files and the `NVR` table — this is
  standard for this class of system but make sure both are excluded from version control
  and access-restricted.
