"""
Shared YOLOv8 object detector used by intrusion detection, vehicle tracking and
time-and-motion tracking. Loaded once and reused across all camera workers.
"""
import logging
from functools import lru_cache
from ultralytics import YOLO

logger = logging.getLogger("ai-service.detection")

# COCO class ids we care about
PERSON_CLASS = 0
VEHICLE_CLASSES = {2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}


@lru_cache(maxsize=1)
def get_model():
    """Lazily load the YOLOv8 nano model (fast enough for 20+ camera streams on CPU;
    swap to yolov8s/m + GPU for higher accuracy if hardware allows)."""
    logger.info("Loading YOLOv8n weights...")
    model = YOLO("yolov8n.pt")
    return model


def detect_objects(frame, classes: list[int] | None = None, conf: float = 0.4):
    """Run detection on a single frame. Returns list of dicts:
    {class_id, label, conf, box: [x1,y1,x2,y2]}"""
    model = get_model()
    results = model.predict(frame, classes=classes, conf=conf, verbose=False)

    detections = []
    for r in results:
        for box in r.boxes:
            cls_id = int(box.cls[0])
            detections.append({
                "class_id": cls_id,
                "label": model.names.get(cls_id, str(cls_id)),
                "conf": float(box.conf[0]),
                "box": [int(v) for v in box.xyxy[0].tolist()],
            })
    return detections


def detect_people(frame, conf: float = 0.45):
    return detect_objects(frame, classes=[PERSON_CLASS], conf=conf)


def detect_vehicles(frame, conf: float = 0.45):
    return detect_objects(frame, classes=list(VEHICLE_CLASSES.keys()), conf=conf)
