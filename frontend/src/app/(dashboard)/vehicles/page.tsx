"use client";
import { useEffect, useState } from "react";
import { api, BACKEND_ORIGIN } from "@/lib/api";
import useSocket from "@/lib/useSocket";

const EVENT_TONE: Record<string, string> = {
  ENTRY: "bg-success/20 text-success border-success/40",
  EXIT: "bg-warning/20 text-warning border-warning/40",
};

export default function VehiclesPage() {
  const [events, setEvents] = useState<any[]>([]);

  const load = async () => {
    const res = await api.get("/vehicles", { params: { limit: 100 } });
    setEvents(res.data.data.events);
  };

  useEffect(() => {
    load();
  }, []);

  useSocket("vehicle:event", load);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-text-primary">Vehicle Log</h1>
      <p className="text-xs text-text-secondary -mt-2">
        Every vehicle entry/exit detected on a VEHICLE or YARD camera, with the plate
        number (when OCR could read one) and the frame that triggered the detection.
      </p>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-elevated text-text-secondary text-xs">
            <tr>
              <th className="text-left px-3 py-2">Image</th>
              <th className="text-left px-3 py-2">Event</th>
              <th className="text-left px-3 py-2">Plate Number</th>
              <th className="text-left px-3 py-2">Camera</th>
              <th className="text-left px-3 py-2">Time</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="border-t border-border-subtle text-text-primary">
                <td className="px-3 py-2">
                  {e.imagePath ? (
                    <a href={`${BACKEND_ORIGIN}/uploads/${e.imagePath}`} target="_blank" rel="noreferrer">
                      <img
                        src={`${BACKEND_ORIGIN}/uploads/${e.imagePath}`}
                        alt="captured"
                        className="w-16 h-11 object-cover rounded-sm border border-border-subtle"
                      />
                    </a>
                  ) : (
                    <span className="text-text-secondary text-xs">-</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border ${EVENT_TONE[e.event] || ""}`}>{e.event}</span>
                </td>
                <td className="px-3 py-2 font-mono text-xs">
                  {e.plateNumber || <span className="text-text-secondary">Not read</span>}
                </td>
                <td className="px-3 py-2 text-xs">{e.camera?.name}</td>
                <td className="px-3 py-2 text-xs text-text-secondary">{new Date(e.createdAt).toLocaleString()}</td>
              </tr>
            ))}
            {events.length === 0 && (
              <tr><td colSpan={5} className="text-center py-6 text-text-secondary text-xs">No vehicle events yet - point a VEHICLE or YARD camera at a gate/dock.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
