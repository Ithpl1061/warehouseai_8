"""
Scans this machine (the one running the ai-service) for attached local cameras -
the laptop's built-in webcam and/or any USB camera plugged in - so they can show up
in the dashboard as an alternative/additional source to the NVR channels.

This is intentionally simple and dependency-free (just OpenCV, which the service
already depends on for RTSP + barcode/vision pipelines): it tries to open each
device index in turn, reads a single frame to confirm it's a real working camera
(an index can "open" on some platforms even if nothing is attached), and reports
back resolution + a friendly name where the OS exposes one.
"""
import logging
import platform
import cv2

logger = logging.getLogger("ai-service.local-discovery")

# Most laptops/USB hubs won't have more than a handful of video devices; scanning
# beyond this is slow (each failed open can take ~1s) for no real benefit.
MAX_INDEX_TO_SCAN = 8


def _v4l2_names() -> dict[int, str]:
    """Best-effort friendly names on Linux via /sys/class/video4linux. Not required -
    if it fails (non-Linux, no sysfs), we just fall back to generic labels below."""
    names: dict[int, str] = {}
    if platform.system() != "Linux":
        return names
    import glob
    for path in glob.glob("/sys/class/video4linux/video*/name"):
        try:
            idx = int(path.split("video4linux/video")[1].split("/")[0])
            with open(path) as f:
                names[idx] = f.read().strip()
        except Exception:
            continue
    return names


def discover_local_cameras(max_index: int = MAX_INDEX_TO_SCAN) -> list[dict]:
    """Probe device indices 0..max_index-1. Returns a list of dicts for every index
    that actually produced a frame:
    {deviceIndex, name, width, height, alreadyInUse: bool}
    """
    friendly_names = _v4l2_names()
    found = []

    # CAP_DSHOW on Windows avoids a slow MSMF fallback probe; on Linux/Mac the
    # default backend is fine. cv2.CAP_ANY lets OpenCV pick the right one per-OS.
    backend = cv2.CAP_ANY

    for idx in range(max_index):
        cap = cv2.VideoCapture(idx, backend)
        try:
            if not cap.isOpened():
                continue
            ok, frame = cap.read()
            if not ok or frame is None:
                continue
            height, width = frame.shape[:2]
            found.append({
                "deviceIndex": idx,
                "name": friendly_names.get(idx, f"Camera {idx}"),
                "width": int(width),
                "height": int(height),
            })
        except Exception:
            logger.exception(f"Error probing local camera index {idx}")
        finally:
            cap.release()

    logger.info(f"Local camera scan complete: {len(found)} device(s) found "
                f"({[d['deviceIndex'] for d in found]})")
    return found
