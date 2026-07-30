"""
Zone-based unauthorised-entry detection.

Each camera can have one or more restricted polygon zones (defined in pixel coordinates
of its stream). A person detected with their foot-point inside a zone for longer than
`dwell_sec` triggers an intrusion alert. State (per-camera, per-zone dwell timers) is kept
in memory per worker process - fine for a single ai-service instance; move to Redis if you
scale to multiple ai-service replicas.
"""
import time
import logging
from shapely.geometry import Point, Polygon
from services.object_detection import detect_people
from app.config import settings

logger = logging.getLogger("ai-service.intrusion")

# camera_id -> { zone_name: { "polygon": Polygon, "first_seen": ts|None } }
_zone_state: dict[str, dict] = {}


def register_zone(camera_id: str, zone_name: str, points: list[tuple[int, int]]):
    """Register/replace a restricted-area polygon for a camera. `points` are (x, y) pixel
    coordinates in the camera's native frame resolution."""
    _zone_state.setdefault(camera_id, {})[zone_name] = {
        "polygon": Polygon(points),
        "first_seen": None,
    }


def get_zones(camera_id: str):
    return _zone_state.get(camera_id, {})


def check_intrusions(camera_id: str, frame) -> list[dict]:
    """Run person detection and check dwell time inside any registered restricted zone(s).
    Returns a list of alert dicts for zones that just crossed the dwell threshold."""
    zones = _zone_state.get(camera_id)
    if not zones:
        return []

    people = detect_people(frame, conf=settings.person_conf_threshold)
    now = time.time()
    alerts = []

    for zone_name, state in zones.items():
        polygon: Polygon = state["polygon"]
        someone_inside = False

        for person in people:
            x1, y1, x2, y2 = person["box"]
            foot_point = Point((x1 + x2) / 2, y2)  # bottom-center of the bounding box
            if polygon.contains(foot_point):
                someone_inside = True
                break

        if someone_inside:
            if state["first_seen"] is None:
                state["first_seen"] = now
            elif now - state["first_seen"] >= settings.intrusion_dwell_sec:
                alerts.append({
                    "zone": zone_name,
                    "message": f"Unauthorised presence detected in restricted zone '{zone_name}'",
                })
                state["first_seen"] = now  # avoid re-alerting every frame; re-arm the timer
        else:
            state["first_seen"] = None

    return alerts
