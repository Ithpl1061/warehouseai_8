"use client";
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { api } from "@/lib/api";
import useSocket from "@/lib/useSocket";

const SEVERITY_COLOR: Record<string, string> = {
  LOW: "border-l-text-secondary",
  MEDIUM: "border-l-warning",
  HIGH: "border-l-copper",
  CRITICAL: "border-l-danger",
};

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [showResolved, setShowResolved] = useState(false);

  const load = async () => {
    const res = await api.get("/alerts", { params: { resolved: showResolved, limit: 100 } });
    setAlerts(res.data.data.alerts);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showResolved]);

  useSocket("alert:new", () => { if (!showResolved) load(); });

  const resolve = async (id: string) => {
    await api.put(`/alerts/${id}/resolve`);
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-text-primary">Alerts</h1>
        <div className="flex gap-2 text-xs">
          <button onClick={() => setShowResolved(false)} className={`px-3 py-1.5 rounded-md border ${!showResolved ? "bg-hover border-copper text-text-primary" : "border-border-subtle text-text-secondary"}`}>Open</button>
          <button onClick={() => setShowResolved(true)} className={`px-3 py-1.5 rounded-md border ${showResolved ? "bg-hover border-copper text-text-primary" : "border-border-subtle text-text-secondary"}`}>Resolved</button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {alerts.length === 0 && <p className="text-text-secondary text-sm">No {showResolved ? "resolved" : "open"} alerts.</p>}
        {alerts.map((a) => (
          <div key={a.id} className={`card border-l-4 ${SEVERITY_COLOR[a.severity] || SEVERITY_COLOR.MEDIUM} p-3 flex items-center justify-between gap-3`}>
            <div>
              <div className="text-sm text-text-primary">{a.message}</div>
              <div className="text-xs text-text-secondary mt-1">
                {a.type} &middot; {a.severity} &middot; {a.camera?.name || "Unknown camera"} &middot; {new Date(a.createdAt).toLocaleString()}
              </div>
            </div>
            {!showResolved && (
              <button onClick={() => resolve(a.id)} className="flex items-center gap-1 text-xs text-success hover:opacity-80 shrink-0">
                <CheckCircle2 size={14} /> Resolve
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
