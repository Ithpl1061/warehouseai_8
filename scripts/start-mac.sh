#!/usr/bin/env bash
# Starts the whole Warehouse AI Platform on macOS the ONE correct way:
#   - postgres, backend, frontend  -> Docker (docker compose)
#   - ai-service                    -> native on this Mac (required for the laptop/USB
#                                      webcam - Docker Desktop cannot pass a webcam into
#                                      a Linux container - and it also gives the NVR
#                                      RTSP connection a direct network path instead of
#                                      going through Docker's virtualized network).
#
# Run this from the project root: ./scripts/start-mac.sh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Stopping any leftover Dockerized ai-service (must not run alongside the native one)..."
(cd docker && docker compose stop ai-service 2>/dev/null || true)

echo "==> Starting postgres, backend, frontend in Docker..."
(cd docker && docker compose up -d --build postgres backend frontend)

echo "==> Waiting a few seconds for backend to come up..."
sleep 5

if [ ! -d "ai-service/venv" ]; then
  echo "!! ai-service/venv not found. Run this first, one time only:"
  echo "     brew install python@3.11 zbar ffmpeg"
  echo "     cd ai-service && /opt/homebrew/opt/python@3.11/bin/python3.11 -m venv venv"
  echo "     source venv/bin/activate && pip install -r requirements.txt"
  exit 1
fi

echo "==> Reading NVR/service credentials from docker/.env..."
set -a
# shellcheck disable=SC1091
source docker/.env
set +a

echo "==> Starting ai-service natively (this terminal stays attached - Ctrl+C to stop it)..."
cd ai-service
source venv/bin/activate

mkdir -p "$ROOT_DIR/shared-uploads"

export AI_BACKEND_URL="http://localhost:5001"
export AI_AI_SERVICE_KEY="${AI_SERVICE_KEY}"
export AI_NVR_IP="${NVR_IP}"
export AI_NVR_USERNAME="${NVR_USERNAME}"
export AI_NVR_PASSWORD="${NVR_PASSWORD}"
export AI_NVR_CHANNELS="${NVR_CHANNELS}"
# Real folder on THIS Mac (not the Docker-only /data/uploads path) - matches the
# ../shared-uploads bind mount the backend container now uses, so both processes
# see the same captured images.
export AI_UPLOAD_PATH="$ROOT_DIR/shared-uploads"

echo ""
echo "Dashboard:  http://localhost:8080"
echo "Backend:    http://localhost:5001/health"
echo "AI service: http://localhost:8000/health"
echo ""

exec uvicorn app.main:app --host 0.0.0.0 --port 8000
