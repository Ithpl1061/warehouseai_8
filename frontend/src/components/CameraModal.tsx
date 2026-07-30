"use client";
import { useEffect, useState } from "react";
import { X, RadioTower, Laptop } from "lucide-react";
import { AI_SERVICE_URL, BACKEND_ORIGIN } from "@/lib/api";
import useSocket from "@/lib/useSocket";

const STATUS_TONE: Record<string, string> = {
  ONLINE: "bg-success/20 text-success border-success/40",
  OFFLINE: "bg-elevated text-text-secondary border-border",
  ERROR: "bg-danger/20 text-danger border-danger/40",
};

export default function CameraModal({ camera, onClose }: { camera: any; onClose: () => void }) {
  // Cache-bust the stream URL each time the modal opens, so a stale/broken previous
  // connection (e.g. camera flipped ERROR -> ONLINE) doesn't get reused by the browser.
  const [streamKey, setStreamKey] = useState(() => Date.now());
  const isLive = camera.status === "ONLINE";
  const tone = STATUS_TONE[camera.status] || STATUS_TONE.OFFLINE;

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Reopen the MJPEG stream automatically when you switch back to this tab/app -
  // a backgrounded browser drops the connection and won't resume it on its own.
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

  // Same digital auto-zoom effect as the camera grid: on a real barcode detection
  // for this camera, briefly overlay the server-cropped, upscaled close-up.
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  useSocket<{ cameraId: string; scans: any[] }>("inventory:scan", (payload) => {
    if (payload.cameraId !== camera.id) return;
    const withZoom = payload.scans?.find((s: any) => s.zoomImagePath);
    if (!withZoom) return;
    setZoomImage(`${BACKEND_ORIGIN}/uploads/${withZoom.zoomImagePath}?t=${Date.now()}`);
    const timer = setTimeout(() => setZoomImage(null), 4000);
    return () => clearTimeout(timer);
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <div
        className="card w-full max-w-4xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-text-primary">{camera.name}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full border ${tone}`}>{camera.status}</span>
            <span className="text-xs text-text-secondary flex items-center gap-1">
              {camera.source === "LOCAL" ? <Laptop size={12} /> : <RadioTower size={12} />}
              {camera.source === "LOCAL"
                ? `Laptop/USB · device #${camera.deviceIndex}`
                : `NVR · Ch ${camera.channelNo}`}
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-text-secondary hover:text-text-primary p-1 rounded-md hover:bg-hover"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="bg-black aspect-video flex items-center justify-center relative">
          {isLive ? (
            <img
              key={streamKey}
              src={`${AI_SERVICE_URL}/api/cameras/${camera.id}/stream.mjpg?t=${streamKey}`}
              alt={camera.name}
              className="w-full h-full object-contain"
              onError={() => setTimeout(() => setStreamKey(Date.now()), 2000)}
            />
          ) : (
            <div className="text-text-secondary text-sm text-center px-6">
              This camera is currently {camera.status.toLowerCase()} - live view isn't
              available until it reconnects.
            </div>
          )}
          {zoomImage && (
            <img
              src={zoomImage}
              alt="Barcode zoom"
              className="absolute inset-0 w-full h-full object-contain bg-black animate-[zoomIn_0.3s_ease-out]"
            />
          )}
        </div>

        <div className="px-4 py-3 text-xs text-text-secondary">
          Function: <span className="text-copper">{camera.function}</span>
          {camera.location ? <> &middot; {camera.location}</> : null}
        </div>
      </div>
    </div>
  );
}
