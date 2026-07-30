# Installation Guide

## 0. Prerequisites

- Node.js 20+, Python 3.11+, PostgreSQL 16 (or use the Docker path instead — see README)
- Your CP Plus NVR reachable at `10.10.52.20` on the same network as wherever the AI
  service runs (it opens direct RTSP connections to the NVR)
- `ffmpeg` installed on the machine running `ai-service` (OpenCV uses it to decode RTSP/H.264)

## 1. Verify NVR connectivity BEFORE starting the app

Test one channel with ffprobe or VLC first — this catches wrong credentials/URL patterns
early, before you debug 20 camera workers at once:

```bash
ffprobe "rtsp://admin:<your-nvr-password>@10.10.52.20:554/cam/realmonitor?channel=1&subtype=0"
```

If that fails:
- Confirm the NVR's RTSP port (default 554) is open: `nc -zv 10.10.52.20 554`
- Confirm username/password by logging into the NVR's web UI at `http://10.10.52.20`
- If your specific CP Plus model is Hikvision-firmware rather than Dahua-OEM, switch
  `AI_NVR_URL_STYLE=hikvision` in `ai-service/.env` (uses `/Streaming/Channels/N01` instead)

## 2. Database

```bash
createdb warehouse_ai   # or create it via your Postgres admin tool
cd backend
cp .env .env.local   # edit DATABASE_URL / NVR credentials as needed
npm install
npx prisma migrate dev --name init
npx prisma db seed
```

The seed script creates:
- Admin user: `admin@warehouse.local` with the password you set in ADMIN_DEFAULT_PASSWORD
- Your NVR (10.10.52.20) with 20 channels pre-registered with sensible default roles
- 3 sample products

## 3. Backend

```bash
cd backend
npm run dev      # nodemon, http://localhost:5001
```

## 4. AI service

```bash
cd ai-service
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # if you create one; otherwise edit app/config.py defaults
uvicorn app.main:app --reload --port 8000
```

On startup it calls the backend for the camera registry and opens an RTSP worker per
enabled camera. Watch the logs — each camera should log `Connected: rtsp://...`.
The first run will also download the YOLOv8n weights (~6MB) and EasyOCR models
(~100MB) automatically; make sure the machine has internet access the first time.

## 5. Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev      # http://localhost:3000
```

## 6. Assigning camera functions

Edit `backend/prisma/seed.js`'s `functionMap` to match your physical camera layout, or
update via API after the fact:

```bash
curl -X PUT http://localhost:5001/api/cameras/<id> \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"function": "INTRUSION", "zone": "loading-dock-3"}'
```

## 7. Adding this laptop's own camera (or any other USB camera)

In addition to the NVR's 20 channels, any camera physically attached to the machine
running `ai-service` — the laptop's built-in webcam, or a USB camera you plug in later —
can be detected and added the same way, running the exact same detection pipelines.

- **From the dashboard**: go to Cameras → click the **Laptop / USB Cameras** toggle →
  **Scan for Cameras**. Every working camera the ai-service host can see is listed with
  its resolution. Pick a function (e.g. `BARCODE_SCAN`) and click **Add & Start**. Switch
  back to **NVR Cameras** any time to see the 10.10.52.20 channels.
- **From the API** directly:
  ```bash
  # 1. See what's available
  curl http://localhost:5001/api/cameras/discover/local -H "Authorization: Bearer <token>"

  # 2. Register + start one
  curl -X POST http://localhost:5001/api/cameras/local \
    -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
    -d '{"name": "Laptop Webcam", "deviceIndex": 0, "function": "BARCODE_SCAN"}'
  ```
- **Plugging in a new camera later**: just plug it in and click **Rescan** — no restart
  needed. It shows up as a new device index once the OS recognizes it.
- **Running via Docker**: local webcam passthrough only works on Linux hosts, and only
  if you uncomment the `devices:` mapping in `docker/docker-compose.yml` for your
  `/dev/videoN` device. On macOS/Windows, Docker Desktop cannot pass a USB/built-in
  camera into a container — run `ai-service` directly on the host with `uvicorn`
  (step 4 above) instead of through Docker if you need this on Mac/Windows.

## 8. Registering intrusion zones

For any camera set to `INTRUSION`, define the restricted polygon in that camera's own
pixel coordinates (take a snapshot from `GET /api/cameras/{id}/snapshot.jpg` via the
ai-service and eyeball the corner coordinates, or use an image tool):

```bash
curl -X POST http://localhost:8000/api/zones/register \
  -H "Content-Type: application/json" \
  -d '{"cameraId": "<id>", "zoneName": "restricted-area-1", "points": [[100,100],[500,100],[500,400],[100,400]]}'
```

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| ai-service logs `Could not open RTSP stream` | Wrong credentials/URL pattern, or NVR channel not enabled |
| Camera shows ERROR in dashboard | Stream dropped; worker auto-retries every 3s |
| Scans not resolving to a product | Barcode not yet loaded into the `Product` table |
| High CPU on ai-service host | 20+ YOLO streams on CPU is heavy — see `docs/ARCHITECTURE.md` scaling notes |
