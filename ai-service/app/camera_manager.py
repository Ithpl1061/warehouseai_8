"""
Owns the actual RTSP connections and runs the right detection pipeline per camera,
based on the camera's assigned `function` (mirrors the CameraFunction enum in the
backend's Prisma schema: BARCODE_SCAN, INTRUSION, VEHICLE, YARD, OCR, TIME_MOTION, GENERAL).

Each camera runs in its own background thread pulling frames from OpenCV's VideoCapture
(FFMPEG backend, so it can read the NVR's RTSP/H.264 stream directly) and only keeps the
LATEST frame in memory - this avoids the queue-buildup/lag problem you get with 20+ RTSP
streams if you naively read every frame.

A camera worker has one of two sources:
  - "rtsp"  (default) - a channel on the registered NVR (e.g. 10.10.52.20), opened via
    the RTSP URL built by build_rtsp_url().
  - "local" - a webcam/USB camera physically attached to whatever machine this
    ai-service process is running on, opened by OpenCV device index (0, 1, 2...).
    Use GET /api/cameras/discover/local to see what's available before starting one.
Both sources feed into exactly the same per-function detection pipeline below, so a
laptop webcam assigned the BARCODE_SCAN function works identically to an NVR channel.

Barcode/QR scanning runs on every camera unconditionally, regardless of its assigned
function - see _process_frame below - in addition to whatever function-specific
pipeline that camera also runs.
"""
import cv2
import time
import difflib
import threading
import logging
import asyncio
from app.config import settings, build_rtsp_url
from app import database as backend
from services import barcode_service, intrusion_detection, tracking, ocr_service, image_store

logger = logging.getLogger("ai-service.camera-manager")


class CameraWorker(threading.Thread):
    def __init__(self, camera_id: str, function: str, loop: asyncio.AbstractEventLoop,
                 source: str = "rtsp", channel: int | None = None, device_index: int | None = None):
        super().__init__(daemon=True)
        self.camera_id = camera_id
        self.source = source  # "rtsp" or "local"
        self.channel = channel
        self.device_index = device_index
        self.function = function
        self.loop = loop
        self.latest_frame = None
        self.status = "STARTING"
        self._stop = threading.Event()
        self._last_scan_ts = 0
        # Tracks when each barcode was last captured on this camera, so an item sitting
        # in view for several seconds gets captured ONCE per pass, not once per sample.
        self._recent_barcodes: dict[str, float] = {}
        # Same idea for OCR readings (labels/plates) on OCR-function cameras.
        self._recent_ocr_texts: dict[str, float] = {}

        if source == "local":
            if device_index is None:
                raise ValueError("device_index is required when source='local'")
            self.rtsp_url = None
            # cv2 wants an int index for local devices, not a URL string
            self.video_source = device_index
            self.display_source = f"local device #{device_index}"
        else:
            if channel is None:
                raise ValueError("channel is required when source='rtsp'")
            self.rtsp_url = build_rtsp_url(channel)
            self.video_source = self.rtsp_url
            self.display_source = self.rtsp_url

    def _set_status(self, new_status: str):
        """Update in-memory status and, if it actually changed, push the update to the
        backend so the dashboard reflects real connectivity instead of a static default."""
        if self.status == new_status:
            return
        self.status = new_status
        self._submit(backend.post_camera_status(self.camera_id, new_status))

    def stop(self):
        self._stop.set()

    def _open_capture(self):
        # RTSP streams need the FFMPEG backend to speak H.264 over the network.
        # A local webcam/USB camera is opened by plain device index instead -
        # CAP_ANY lets OpenCV pick the right native backend per OS (DirectShow on
        # Windows, AVFoundation on macOS, V4L2 on Linux).
        backend = cv2.CAP_FFMPEG if self.source == "rtsp" else cv2.CAP_ANY
        return cv2.VideoCapture(self.video_source, backend)

    def run(self):
        cap = self._open_capture()
        if not cap.isOpened():
            logger.error(f"[{self.camera_id}] Could not open {self.source} source: {self.display_source}")
            self._set_status("ERROR")
            return

        self._set_status("ONLINE")
        logger.info(f"[{self.camera_id}] Connected: {self.display_source}")

        while not self._stop.is_set():
            ret, frame = cap.read()
            if not ret:
                self._set_status("ERROR")
                logger.warning(f"[{self.camera_id}] Frame read failed, retrying in 3s...")
                time.sleep(3)
                cap.release()
                cap = self._open_capture()
                continue

            self._set_status("ONLINE")
            self.latest_frame = frame

            now = time.time()
            if now - self._last_scan_ts >= settings.frame_sample_interval_sec:
                self._last_scan_ts = now
                self._process_frame(frame)

        cap.release()

    def _process_frame(self, frame):
        try:
            # Barcode scanning runs on every camera regardless of its assigned function -
            # a camera dedicated to e.g. INTRUSION or VEHICLE still auto-captures any
            # barcode/QR that shows up in its live feed, on top of its own pipeline below.
            self._run_barcode(frame)

            if self.function == "INTRUSION":
                self._run_intrusion(frame)
            elif self.function == "VEHICLE":
                self._run_vehicle(frame)
            elif self.function == "YARD":
                self._run_vehicle(frame, yard=True)
            elif self.function == "OCR":
                self._run_ocr(frame)
            elif self.function == "TIME_MOTION":
                self._run_motion(frame)
            # GENERAL: no extra pipeline beyond the barcode scan above, live view otherwise
        except Exception:
            logger.exception(f"[{self.camera_id}] detection pipeline error")

    def _run_barcode(self, frame):
        detections = barcode_service.detect_barcodes(frame)
        if not detections:
            return

        now = time.time()
        cooldown = settings.barcode_recapture_cooldown_sec

        # Only keep detections we haven't already captured within the cooldown window -
        # this is what stops one item sitting under the camera for 10s from being
        # saved as 10 separate scans with 10 duplicate images.
        new_detections = []
        for det in detections:
            last_seen = self._recent_barcodes.get(det["barcode"])
            if last_seen is None or (now - last_seen) >= cooldown:
                new_detections.append(det)
                self._recent_barcodes[det["barcode"]] = now

        # Forget barcodes that have aged out, so the dict doesn't grow forever
        self._recent_barcodes = {
            b: t for b, t in self._recent_barcodes.items() if now - t < cooldown
        }

        if new_detections:
            # Every scan batch is saved with the frame that triggered it, so the
            # inventory log always has a real captured image, not just decoded text.
            image_path = image_store.save_frame(frame, prefix="barcode")

            # These are fixed cameras with no zoom motor, so there's no physical zoom
            # to trigger. Instead, crop tight around each detected barcode and upscale
            # it - the dashboard shows this as an automatic "zoomed in" capture the
            # moment a barcode is found, without needing PTZ hardware.
            for det in new_detections:
                zoomed = barcode_service.crop_zoom(frame, det["box"])
                det["zoomImagePath"] = image_store.save_frame(zoomed, prefix="barcode_zoom")

            self._submit(backend.post_scans(self.camera_id, "UNKNOWN", new_detections, image_path=image_path))

    def _run_intrusion(self, frame):
        alerts = intrusion_detection.check_intrusions(self.camera_id, frame)
        for a in alerts:
            image_path = image_store.save_frame(frame, prefix="intrusion")
            self._submit(backend.post_alert(self.camera_id, "INTRUSION", a["message"],
                                             severity="HIGH", zone=a["zone"], image_path=image_path))

    def _run_vehicle(self, frame, yard: bool = False):
        events = tracking.track_vehicles(self.camera_id, frame)
        for e in events:
            image_path = image_store.save_frame(frame, prefix="vehicle")

            # Try to read the plate number off the same frame. This is a best-effort
            # read of the whole frame rather than a cropped plate region - good enough
            # for a fixed yard/gate camera, but crop to the vehicle's bounding box for
            # better accuracy if your camera's field of view includes a lot else.
            plate_number = None
            try:
                for reading in ocr_service.read_text(frame):
                    if ocr_service.looks_like_plate(reading["text"]):
                        plate_number = reading["text"]
                        break
            except Exception:
                logger.exception(f"[{self.camera_id}] plate OCR failed")

            self._submit(backend.post_vehicle_event(
                self.camera_id, e["event"], plate_number=plate_number, image_path=image_path,
            ))

            msg = f"Vehicle {e['event'].lower()} detected ({e['vehicleType']})"
            if plate_number:
                msg += f" - plate {plate_number}"
            self._submit(backend.post_alert(self.camera_id, "YARD" if yard else "VEHICLE", msg,
                                             severity="LOW", image_path=image_path))

    def _run_ocr(self, frame):
        readings = ocr_service.read_text(frame)
        if not readings:
            return

        now = time.time()
        cooldown = settings.barcode_recapture_cooldown_sec

        for r in readings:
            text = r["text"].strip()

            # Exact-match dedup doesn't work well for OCR: the same real sign/plate
            # rarely reads back byte-identical frame to frame (lighting, blur, a
            # half-obscured character), so a strict equality check let near-duplicate
            # misreads slip through the cooldown and flooded the uploads folder.
            # Fuzzy-match against recent readings on this camera instead - if it's a
            # close match to something already captured within the cooldown window,
            # treat it as the same real-world text and skip it.
            duplicate_key = None
            for seen_text, seen_at in self._recent_ocr_texts.items():
                if now - seen_at >= cooldown:
                    continue
                if difflib.SequenceMatcher(None, text, seen_text).ratio() >= 0.82:
                    duplicate_key = seen_text
                    break

            if duplicate_key is not None:
                self._recent_ocr_texts[duplicate_key] = now  # refresh its cooldown, don't re-save
                continue

            self._recent_ocr_texts[text] = now

            field_type = "PLATE" if ocr_service.looks_like_plate(text) else "LABEL"
            image_path = image_store.save_frame(frame, prefix="ocr")
            self._submit(backend.post_ocr(self.camera_id, text, field_type,
                                           image_path=image_path, confidence=r["confidence"]))

        self._recent_ocr_texts = {
            t: ts for t, ts in self._recent_ocr_texts.items() if now - ts < cooldown
        }

    def _run_motion(self, frame):
        result = tracking.track_people_motion(self.camera_id, frame)
        # Motion logs are high-volume; in production, batch/aggregate these before posting.
        # Left as a direct post here for simplicity - throttle via frame_sample_interval_sec.
        pass

    def _submit(self, coro):
        """Schedule an async backend call from this worker thread onto the FastAPI event loop."""
        asyncio.run_coroutine_threadsafe(coro, self.loop)


class CameraManager:
    def __init__(self):
        self.workers: dict[str, CameraWorker] = {}

    def start_camera(self, camera_id: str, function: str, loop,
                      source: str = "rtsp", channel: int | None = None, device_index: int | None = None):
        if camera_id in self.workers:
            self.stop_camera(camera_id)
        worker = CameraWorker(camera_id, function, loop, source=source, channel=channel, device_index=device_index)
        worker.start()
        self.workers[camera_id] = worker
        return worker

    def stop_camera(self, camera_id: str):
        worker = self.workers.pop(camera_id, None)
        if worker:
            worker.stop()

    def status(self, camera_id: str):
        worker = self.workers.get(camera_id)
        if not worker:
            return {"cameraId": camera_id, "status": "NOT_STARTED"}
        return {
            "cameraId": camera_id,
            "status": worker.status,
            "source": worker.source,
            "sourceDescription": worker.display_source,
        }

    def get_latest_frame(self, camera_id: str):
        worker = self.workers.get(camera_id)
        return worker.latest_frame if worker else None

    def start_all(self, cameras: list[dict], loop):
        """cameras: [{id, function, source, channelNo?, deviceIndex?}, ...] typically fetched
        from the backend at startup. source defaults to "rtsp" for backwards compatibility
        with existing NVR-only camera records."""
        for cam in cameras:
            self._start_from_dict(cam, loop)

    async def start_all_staggered(self, cameras: list[dict], loop, delay_sec: float = 1.5):
        """Same as start_all, but starts one camera worker at a time with a short delay
        between each. Many NVRs (including CP Plus/Dahua-OEM units) treat a burst of near-
        simultaneous RTSP login attempts as a brute-force pattern and will temporarily lock
        the account - even when the password is correct - if all cameras connect at once.
        Local cameras don't have this restriction but are staggered too, for simplicity."""
        for cam in cameras:
            self._start_from_dict(cam, loop)
            await asyncio.sleep(delay_sec)

    def _start_from_dict(self, cam: dict, loop):
        source = cam.get("source", "rtsp")
        self.start_camera(
            cam["id"],
            cam.get("function", "GENERAL"),
            loop,
            source=source,
            channel=cam.get("channelNo"),
            device_index=cam.get("deviceIndex"),
        )


manager = CameraManager()