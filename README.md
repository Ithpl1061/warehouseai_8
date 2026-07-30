# Warehouse AI Vision Platform

An AI camera-based platform that replaces manual, one-at-a-time barcode scanning in the
warehouse with multi-barcode camera scanning, and reuses the same camera/AI infrastructure
for adjacent operational needs:

- Multi-barcode scanning (inbound/outbound, conveyor & pallet level)
- Time & motion tracking
- Unauthorised-entry / intrusion detection on restricted zones
- Vehicle tracking (entry/exit)
- Yard management (dwell time at dock/yard)
- OCR-based data capture (labels, invoice numbers, plates)

It is built to plug straight into your existing CP Plus NVR at **10.10.52.20** with 20+
camera channels.

## About this build (merge notes)

This project was chosen as the base over the separately-supplied "cctv-Scanning-main"
project after review: that project's own internal audit (`enterprise_audit_report.md`)
scored it 41/100 with a **NO-GO** verdict — its barcode/vision detection was 100%
simulated (fabricated results, no real camera decoding) and its RBAC/security was not
enforced anywhere. This platform's detection pipeline is real (YOLOv8 + pyzbar/OpenCV
run against live RTSP frames), so it was kept and extended rather than building on top
of the fake pipeline.

Added in this build:
- **New Next.js frontend** (`frontend/`), replacing the old React/Vite one. Visually it's built on the design tokens
  (colors, fonts) lifted from cctv-Scanning-main's "VES" enterprise theme — dark
  surface, copper accent, Inter/IBM Plex fonts — so it has that enterprise dashboard
  look. It does **not** reuse cctv-Scanning-main's actual page code or API routes,
  because those are wired to its simulated detection pipeline (see audit note above);
  every page here calls the real backend (`:5001`) and ai-service (`:8000`) instead.
  Stack: Next.js 14 + React 18 + Tailwind (simpler/stabler than the Next 16
  canary + React 19 + Tailwind v4 combination cctv-Scanning-main used).
- **Local/USB camera support** — any camera attached to the machine running `ai-service`
  (this laptop's built-in webcam, or a USB camera plugged in later) can be scanned for,
  added, and run through the exact same detection pipelines (barcode, intrusion,
  vehicle/yard, OCR, time-and-motion) as the NVR channels. In the dashboard, Cameras
  page has an explicit **NVR Cameras / Laptop-USB Cameras** toggle so you choose which
  source you're looking at or adding to.
- The NVR is already configured for `10.10.52.20` throughout (`backend/.env`,
  `docker/.env.example`, `ai-service/.env.example`).

## Architecture

```
CP Plus NVR (10.10.52.20, 20+ channels)
        |  RTSP
        v
ai-service (Python/FastAPI)  --HTTP-->  backend (Node/Express + Postgres/Prisma) <--HTTP-- frontend (React)
   - barcode_service.py                     - REST API, auth, sockets
   - object_detection.py (YOLOv8)           - stores scans/alerts/OCR
   - intrusion_detection.py                 - real-time push via socket.io
   - tracking.py (vehicle/motion)
   - ocr_service.py (EasyOCR)
```

Full detail in `docs/ARCHITECTURE.md`.

## Quick start (the working setup: hybrid Docker + native ai-service)

Camera and barcode capture require the **ai-service to run natively** on this machine,
not inside Docker — Docker Desktop on macOS/Windows cannot pass a built-in/USB webcam
into a Linux container. Postgres, the backend, and the frontend still run in Docker.
This is a one-time setup, then a one-command start every time after.

**One-time setup:**

```bash
cd docker
cp .env.example .env
```
Edit `docker/.env` and fill in your real NVR password, a random JWT secret, a random
shared AI-service key, and a password for the default admin dashboard login. **This file
is git-ignored - never commit real credentials to version control.**

```bash
brew install python@3.11 zbar ffmpeg
cd ai-service
/opt/homebrew/opt/python@3.11/bin/python3.11 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cd ..
```

**Every time you want to run it**, from the project root:

```bash
./scripts/start-mac.sh
```

This starts Postgres, backend, and frontend in Docker, then starts ai-service natively
in the same terminal (leave this terminal open; `Ctrl+C` stops ai-service). First run
only, in a second terminal, apply migrations + seed data:

```bash
cd docker && docker compose exec backend npx prisma migrate deploy
docker compose exec backend npx prisma db seed
```

Login at http://localhost:8080 with:
- Email: `admin@warehouse.local`
- Password: whatever you set in ADMIN_DEFAULT_PASSWORD (docker/.env)

**Change this password immediately** — see `docs/INSTALL.md`.

To stop: `Ctrl+C` in the start-mac.sh terminal (stops ai-service), then
`./scripts/stop-mac.sh` (stops the Docker services).

## Manual setup (without Docker)

See `docs/INSTALL.md` for step-by-step instructions to run each service directly.

## Before you go live

1. **Set real NVR credentials.** Edit `backend/.env` and `ai-service/.env` (`CPPLUS_USERNAME`
   / `CPPLUS_PASSWORD` and `AI_NVR_USERNAME` / `AI_NVR_PASSWORD`) with your actual CP Plus
   NVR login, not the placeholder value.
2. **Confirm the RTSP URL pattern matches your NVR model.** CP Plus units are Dahua OEM, so
   the default pattern is `rtsp://user:pass@ip:554/cam/realmonitor?channel=N&subtype=0`.
   Test one channel first with VLC or ffprobe before starting all 20+ — see `docs/INSTALL.md`.
3. **Assign a function to each camera** (`BARCODE_SCAN`, `INTRUSION`, `VEHICLE`, `YARD`,
   `OCR`, `TIME_MOTION`, `GENERAL`) based on where it's physically mounted. Defaults are in
   `backend/prisma/seed.js` — edit `functionMap` there to match your floor plan.
4. **Register intrusion zones.** For cameras marked `INTRUSION`, POST the restricted-area
   polygon (in that camera's pixel coordinates) to the ai-service:
   `POST /api/zones/register {"cameraId": "...", "zoneName": "server-room", "points": [[x,y],...]}`
5. **Load real product barcodes** into the `Product` table (via `/api/inventory/products`
   or a CSV import you add) so scans resolve to real SKUs instead of "Unmatched".

## Repo layout

- `backend/` — Node.js/Express REST API, Prisma/Postgres, Socket.io real-time push
- `ai-service/` — Python/FastAPI computer-vision service (RTSP ingestion + detection)
- `frontend/` — Next.js dashboard
- `scripts/start-mac.sh` / `scripts/stop-mac.sh` — start/stop the whole stack the correct way
- `shared-uploads/` — real folder on disk shared between the Docker backend and the
  native ai-service so both see the same captured images
- `docker/` — Dockerfiles + docker-compose for the whole stack
- `nginx/` — reverse proxy config used by the frontend container in production
- `docs/` — architecture, install, and API reference
# warehouseai_8
