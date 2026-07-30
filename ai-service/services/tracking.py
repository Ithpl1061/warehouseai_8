"""
Lightweight centroid tracker used for three adjacent use-cases sharing the same primitive:
  1. Vehicle tracking (yard entry/exit) - tracks trucks/cars across frames, fires ENTRY/EXIT
  2. Yard management - measures how long a tracked vehicle dwells in the yard
  3. Time & motion tracking - counts people per zone and their average dwell time

A full multi-object tracker (ByteTrack/DeepSORT) is a drop-in upgrade if you need robust
re-identification; this centroid tracker is intentionally simple and dependency-light,
and is good enough for fixed, non-overlapping warehouse camera views.
"""
import time
import math
import logging
from services.object_detection import detect_vehicles, detect_people

logger = logging.getLogger("ai-service.tracking")

MAX_MATCH_DISTANCE = 80   # pixels; tune to camera resolution/FOV
MAX_MISSED_FRAMES = 15    # how many consecutive misses before we consider a track gone


class CentroidTracker:
    def __init__(self):
        self.next_id = 1
        self.tracks = {}  # id -> {"centroid": (x,y), "missed": int, "first_seen": ts, "label": str}

    def update(self, detections: list[dict]):
        centroids = [self._centroid(d["box"]) for d in detections]
        unmatched_track_ids = set(self.tracks.keys())
        events = []  # {"id", "type": "NEW"/"LOST", "label"}

        for i, c in enumerate(centroids):
            best_id, best_dist = None, MAX_MATCH_DISTANCE
            for tid in unmatched_track_ids:
                d = math.dist(c, self.tracks[tid]["centroid"])
                if d < best_dist:
                    best_id, best_dist = tid, d

            if best_id is not None:
                self.tracks[best_id]["centroid"] = c
                self.tracks[best_id]["missed"] = 0
                unmatched_track_ids.discard(best_id)
            else:
                tid = self.next_id
                self.next_id += 1
                self.tracks[tid] = {"centroid": c, "missed": 0, "first_seen": time.time(),
                                     "label": detections[i]["label"]}
                events.append({"id": tid, "type": "NEW", "label": detections[i]["label"]})

        for tid in unmatched_track_ids:
            self.tracks[tid]["missed"] += 1
            if self.tracks[tid]["missed"] > MAX_MISSED_FRAMES:
                dwell = time.time() - self.tracks[tid]["first_seen"]
                events.append({"id": tid, "type": "LOST", "label": self.tracks[tid]["label"], "dwell_sec": dwell})
                del self.tracks[tid]

        return events

    @staticmethod
    def _centroid(box):
        x1, y1, x2, y2 = box
        return ((x1 + x2) / 2, (y1 + y2) / 2)


# One tracker per camera, kept in memory for the life of the ai-service process
_vehicle_trackers: dict[str, CentroidTracker] = {}
_people_trackers: dict[str, CentroidTracker] = {}


def track_vehicles(camera_id: str, frame, conf: float = 0.45):
    """Returns ENTRY/EXIT events for vehicles seen in this frame."""
    tracker = _vehicle_trackers.setdefault(camera_id, CentroidTracker())
    detections = detect_vehicles(frame, conf=conf)
    events = tracker.update(detections)

    mapped = []
    for e in events:
        mapped.append({
            "trackId": e["id"],
            "event": "ENTRY" if e["type"] == "NEW" else "EXIT",
            "vehicleType": e["label"],
            "dwellSeconds": e.get("dwell_sec"),
        })
    return mapped


def track_people_motion(camera_id: str, frame, conf: float = 0.45):
    """Returns current person count + any completed dwell measurements for time & motion analytics."""
    tracker = _people_trackers.setdefault(camera_id, CentroidTracker())
    detections = detect_people(frame, conf=conf)
    events = tracker.update(detections)

    completed_dwells = [e["dwell_sec"] for e in events if e["type"] == "LOST" and e.get("dwell_sec")]
    avg_dwell = sum(completed_dwells) / len(completed_dwells) if completed_dwells else 0.0

    return {
        "personCount": len(detections),
        "avgDwellSeconds": avg_dwell,
    }
