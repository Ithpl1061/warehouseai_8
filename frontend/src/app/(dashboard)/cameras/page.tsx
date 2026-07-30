"use client";
import { useEffect, useState } from "react";
import { RadioTower, Laptop, ScanSearch, Plus } from "lucide-react";
import { api } from "@/lib/api";
import CameraCard from "@/components/CameraCard";
import CameraModal from "@/components/CameraModal";
import useSocket from "@/lib/useSocket";

const FUNCTIONS = ["BARCODE_SCAN", "INTRUSION", "VEHICLE", "YARD", "OCR", "TIME_MOTION", "GENERAL"];

type LocalDevice = { deviceIndex: number; name: string; width: number; height: number };

export default function CamerasPage() {
  const [cameras, setCameras] = useState<any[]>([]);
  const [source, setSource] = useState<"RTSP" | "LOCAL">("RTSP"); // <-- the NVR vs Laptop/USB toggle
  const [loading, setLoading] = useState(true);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const selectedCamera = cameras.find((c) => c.id === selectedCameraId) || null;

  // Local-camera discovery state
  const [scanning, setScanning] = useState(false);
  const [devices, setDevices] = useState<LocalDevice[] | null>(null);
  const [scanError, setScanError] = useState("");
  const [pendingFn, setPendingFn] = useState<Record<number, string>>({});
  const [adding, setAdding] = useState<number | null>(null);

  const loadCameras = async () => {
    const res = await api.get("/cameras");
    setCameras(res.data.data);
    setLoading(false);
  };

  useEffect(() => {
    loadCameras();
  }, []);

  useSocket("camera:status", ({ cameraId, status }: any) => {
    setCameras((prev) => prev.map((c) => (c.id === cameraId ? { ...c, status } : c)));
  });

  const scanLocal = async () => {
    setScanning(true);
    setScanError("");
    try {
      const res = await api.get("/cameras/discover/local");
      setDevices(res.data.data);
    } catch (err: any) {
      setScanError(err.response?.data?.message || "Could not reach the ai-service to scan for cameras.");
      setDevices([]);
    } finally {
      setScanning(false);
    }
  };

  const addLocal = async (d: LocalDevice) => {
    setAdding(d.deviceIndex);
    try {
      const res = await api.post("/cameras/local", {
        name: d.name || `Local Camera ${d.deviceIndex}`,
        deviceIndex: d.deviceIndex,
        function: pendingFn[d.deviceIndex] || "BARCODE_SCAN",
      });
      setCameras((prev) => [...prev, res.data.data]);
      setDevices((prev) => (prev || []).filter((x) => x.deviceIndex !== d.deviceIndex));
    } catch (err: any) {
      setScanError(err.response?.data?.message || "Failed to add camera");
    } finally {
      setAdding(null);
    }
  };

  if (loading) return <p className="text-text-secondary text-sm">Loading camera registry...</p>;

  const visible = cameras.filter((c) => (c.source || "RTSP") === source);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-text-primary">Cameras</h1>
      </div>

      {/* --- Source picker: choose NVR (10.10.52.20) cameras or this laptop's own camera --- */}
      <div className="flex gap-2">
        <button
          onClick={() => setSource("RTSP")}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm border ${
            source === "RTSP" ? "bg-hover border-copper text-text-primary" : "border-border-subtle text-text-secondary"
          }`}
        >
          <RadioTower size={15} /> NVR Cameras ({cameras.filter((c) => (c.source || "RTSP") === "RTSP").length})
        </button>
        <button
          onClick={() => setSource("LOCAL")}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm border ${
            source === "LOCAL" ? "bg-hover border-copper text-text-primary" : "border-border-subtle text-text-secondary"
          }`}
        >
          <Laptop size={15} /> Laptop / USB Cameras ({cameras.filter((c) => c.source === "LOCAL").length})
        </button>
      </div>

      {source === "LOCAL" && (
        <div className="card p-4 border-dashed">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="text-sm font-medium text-text-primary">This laptop's cameras</h3>
              <p className="text-xs text-text-secondary max-w-md">
                Scans the machine running the ai-service for a built-in webcam or any USB camera
                plugged in, so it can run the same detection pipelines as the NVR channels.
              </p>
            </div>
            <button
              onClick={scanLocal}
              disabled={scanning}
              className="flex items-center gap-2 bg-copper text-white text-xs font-medium px-3 py-2 rounded-md disabled:opacity-50"
            >
              <ScanSearch size={14} /> {scanning ? "Scanning..." : devices === null ? "Scan for Cameras" : "Rescan"}
            </button>
          </div>

          {scanError && <div className="mt-3 text-xs text-danger bg-danger/10 border border-danger/30 rounded-md px-3 py-2">{scanError}</div>}

          {devices !== null && devices.length === 0 && !scanError && (
            <p className="mt-3 text-xs text-text-secondary">No local camera detected right now. Plug one in and click Rescan.</p>
          )}

          {devices !== null && devices.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {devices.map((d) => (
                <li key={d.deviceIndex} className="flex items-center justify-between gap-3 bg-elevated rounded-md px-3 py-2 flex-wrap">
                  <div className="text-sm text-text-primary">
                    {d.name} <span className="text-xs text-text-secondary">&middot; device #{d.deviceIndex} &middot; {d.width}x{d.height}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={pendingFn[d.deviceIndex] || "BARCODE_SCAN"}
                      onChange={(e) => setPendingFn((prev) => ({ ...prev, [d.deviceIndex]: e.target.value }))}
                      className="bg-app border border-border rounded-md text-xs px-2 py-1.5 text-text-primary"
                    >
                      {FUNCTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <button
                      onClick={() => addLocal(d)}
                      disabled={adding === d.deviceIndex}
                      className="flex items-center gap-1 bg-success/20 text-success text-xs px-3 py-1.5 rounded-md border border-success/40 disabled:opacity-50"
                    >
                      <Plus size={13} /> {adding === d.deviceIndex ? "Adding..." : "Add & Start"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {visible.map((c) => (
          <CameraCard key={c.id} camera={c} onClick={() => setSelectedCameraId(c.id)} />
        ))}
        {visible.length === 0 && (
          <p className="text-text-secondary text-sm col-span-full">
            {source === "RTSP" ? "No NVR cameras registered yet." : "No laptop/USB cameras added yet - scan above to add one."}
          </p>
        )}
      </div>

      {selectedCamera && (
        <CameraModal camera={selectedCamera} onClose={() => setSelectedCameraId(null)} />
      )}
    </div>
  );
}
