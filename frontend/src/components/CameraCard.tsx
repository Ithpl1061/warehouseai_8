import { useEffect, useState } from "react";
import { AI_SERVICE_URL, BACKEND_ORIGIN } from "@/lib/api";
import useSocket from "@/lib/useSocket";

const STATUS_TONE: Record<string, string> = {
  ONLINE: "bg-success/20 text-success border-success/40",
  OFFLINE: "bg-elevated text-text-secondary border-border",
  ERROR: "bg-danger/20 text-danger border-danger/40",
};

export default function CameraCard({ camera, onClick }: { camera: any; onClick?: () => void }) {
  const tone = STATUS_TONE[camera.status] || STATUS_TONE.OFFLINE;
  const isLive = camera.status === "ONLINE";
  // Cache-busting key so a fresh <img> mount always opens a new MJPEG connection
  // instead of the browser silently reusing/caching a dead one.
  const [streamKey, setStreamKey] = useState(() => Date.now());

  // The browser suspends/drops a background tab's MJPEG connection when you switch
  // apps or tabs. Coming back doesn't reopen it on its own, so the feed looks frozen
  // or blank until a manual refresh. Bumping streamKey forces React to unmount and
  // remount the <img>, which opens a brand new stream connection - no refresh needed.
  useEffect(() => {
    const reconnect = () => {
      if (document.visibilityState === "visible") {
        setStreamKey(Date.now());
      }
    };
    document.addEventListener("visibilitychange", reconnect);
    window.addEventListener("focus", reconnect);
    return () => {
      document.removeEventListener("visibilitychange", reconnect);
      window.removeEventListener("focus", reconnect);
    };
  }, []);

  // Digital "auto zoom": this camera has no zoom motor, so the moment a barcode is
  // decoded on it, briefly show the server-cropped, upscaled close-up of that
  // barcode over the live feed instead - same practical effect as the camera
  // physically zooming in on the code.
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  useSocket<{ cameraId: string; scans: any[] }>("inventory:scan", (payload) => {
    if (payload.cameraId !== camera.id) return;
    const withZoom = payload.scans?.find((s) => s.zoomImagePath);
    if (!withZoom) return;
    setZoomImage(`${BACKEND_ORIGIN}/uploads/${withZoom.zoomImagePath}?t=${Date.now()}`);
    const timer = setTimeout(() => setZoomImage(null), 4000);
    return () => clearTimeout(timer);
  });

  return (
    <div
      className="card overflow-hidden cursor-pointer hover:border-copper/60 transition-colors"
      onClick={onClick}
    >
      <div className="bg-black h-36 flex items-center justify-center overflow-hidden relative">
        {isLive ? (
          // stream.mjpg is a continuous multipart feed (multipart/x-mixed-replace) -
          // this is what makes the thumbnail actually LIVE, as opposed to snapshot.jpg
          // which is a single JPEG fetched once and never updates.
          <img
            key={streamKey}
            src={`${AI_SERVICE_URL}/api/cameras/${camera.id}/stream.mjpg?t=${streamKey}`}
            alt={camera.name}
            className="w-full h-full object-cover"
            onError={() => setTimeout(() => setStreamKey(Date.now()), 2000)}
          />
        ) : (
          <span className="text-text-secondary text-xs">{camera.status}</span>
        )}
        {zoomImage && (
          <img
            src={zoomImage}
            alt="Barcode zoom"
            className="absolute inset-0 w-full h-full object-contain bg-black animate-[zoomIn_0.3s_ease-out]"
          />
        )}
      </div>
      <div className="p-3 flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-text-primary">{camera.name}</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full border ${tone}`}>{camera.status}</span>
        </div>
        <div className="text-xs text-text-secondary">
          {camera.source === "LOCAL" ? `Laptop/USB \u00b7 device #${camera.deviceIndex}` : `NVR \u00b7 Ch ${camera.channelNo}`}
        </div>
        <div className="text-xs text-copper">{camera.function}</div>
      </div>
    </div>
  );
}
