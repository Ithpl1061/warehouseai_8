"use client";
import { useEffect, useState } from "react";
import { Camera, Bell, PackageCheck, AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import StatCard from "@/components/StatCard";
import useSocket from "@/lib/useSocket";

type Stats = {
  totalCameras: number;
  onlineCameras: number;
  openAlerts: number;
  totalScansToday: number;
  lowStockProducts: number;
};

export default function OverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentAlerts, setRecentAlerts] = useState<any[]>([]);

  const load = async () => {
    const [camerasRes, alertsRes, scansRes, productsRes] = await Promise.all([
      api.get("/cameras"),
      api.get("/alerts", { params: { resolved: false, limit: 5 } }),
      api.get("/inventory/scans", { params: { limit: 1 } }),
      api.get("/inventory/products"),
    ]);

    const cameras = camerasRes.data.data as any[];
    const products = productsRes.data.data as any[];

    setStats({
      totalCameras: cameras.length,
      onlineCameras: cameras.filter((c) => c.status === "ONLINE").length,
      openAlerts: alertsRes.data.data.total,
      totalScansToday: scansRes.data.data.total,
      lowStockProducts: products.filter((p) => p.quantity <= p.reorderAt).length,
    });
    setRecentAlerts(alertsRes.data.data.alerts);
  };

  useEffect(() => {
    load();
  }, []);

  // Live-refresh on real backend socket events instead of polling
  useSocket("camera:status", load);
  useSocket("alert:new", load);
  useSocket("inventory:scan", load);

  if (!stats) return <p className="text-text-secondary text-sm">Loading dashboard...</p>;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-lg font-semibold text-text-primary">Overview</h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Cameras Online" value={`${stats.onlineCameras}/${stats.totalCameras}`} icon={Camera} />
        <StatCard label="Open Alerts" value={stats.openAlerts} icon={Bell} tone={stats.openAlerts > 0 ? "warning" : "success"} />
        <StatCard label="Scans (total)" value={stats.totalScansToday} icon={PackageCheck} tone="success" />
        <StatCard label="Low Stock Products" value={stats.lowStockProducts} icon={AlertTriangle} tone={stats.lowStockProducts > 0 ? "danger" : "default"} />
      </div>

      <div className="card p-4">
        <h2 className="text-sm font-medium text-text-primary mb-3">Recent unresolved alerts</h2>
        {recentAlerts.length === 0 && <p className="text-xs text-text-secondary">No open alerts.</p>}
        <ul className="flex flex-col gap-2">
          {recentAlerts.map((a) => (
            <li key={a.id} className="flex items-center justify-between text-sm border-b border-border-subtle pb-2 last:border-0">
              <span className="text-text-primary">{a.message}</span>
              <span className="text-xs text-text-secondary">{a.type} &middot; {a.severity}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
