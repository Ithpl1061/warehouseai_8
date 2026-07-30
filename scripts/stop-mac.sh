#!/usr/bin/env bash
# Stops the Docker side of the platform. Stop the native ai-service separately
# with Ctrl+C in whatever terminal is running scripts/start-mac.sh.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR/docker"

docker compose stop postgres backend frontend
echo "Docker services stopped. If ai-service is still running natively, press Ctrl+C in its terminal."
