"use client";
import { useEffect, useState } from "react";
import { api, BACKEND_ORIGIN } from "@/lib/api";
import useSocket from "@/lib/useSocket";

export default function InventoryPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [scans, setScans] = useState<any[]>([]);
  const [tab, setTab] = useState<"products" | "scans">("scans");

  const load = async () => {
    const [p, s] = await Promise.all([
      api.get("/inventory/products"),
      api.get("/inventory/scans", { params: { limit: 50 } }),
    ]);
    setProducts(p.data.data);
    setScans(s.data.data.scans);
  };

  useEffect(() => {
    load();
  }, []);

  useSocket("inventory:scan", load);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-text-primary">Inventory & Scans</h1>
        <div className="flex gap-2 text-xs">
          <button onClick={() => setTab("scans")} className={`px-3 py-1.5 rounded-md border ${tab === "scans" ? "bg-hover border-copper text-text-primary" : "border-border-subtle text-text-secondary"}`}>Barcode Scans</button>
          <button onClick={() => setTab("products")} className={`px-3 py-1.5 rounded-md border ${tab === "products" ? "bg-hover border-copper text-text-primary" : "border-border-subtle text-text-secondary"}`}>Products</button>
        </div>
      </div>

      {tab === "scans" && (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-elevated text-text-secondary text-xs">
              <tr>
                <th className="text-left px-3 py-2">Image</th>
                <th className="text-left px-3 py-2">Barcode</th>
                <th className="text-left px-3 py-2">Symbology</th>
                <th className="text-left px-3 py-2">Camera</th>
                <th className="text-left px-3 py-2">Product</th>
                <th className="text-left px-3 py-2">Time</th>
              </tr>
            </thead>
            <tbody>
              {scans.map((s) => (
                <tr key={s.id} className="border-t border-border-subtle text-text-primary">
                  <td className="px-3 py-2">
                    {s.imagePath ? (
                      <a href={`${BACKEND_ORIGIN}/uploads/${s.imagePath}`} target="_blank" rel="noreferrer">
                        <img
                          src={`${BACKEND_ORIGIN}/uploads/${s.imagePath}`}
                          alt="captured"
                          className="w-14 h-10 object-cover rounded-sm border border-border-subtle"
                        />
                      </a>
                    ) : (
                      <span className="text-text-secondary text-xs">-</span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{s.barcode}</td>
                  <td className="px-3 py-2 text-xs text-text-secondary">{s.symbology}</td>
                  <td className="px-3 py-2 text-xs">{s.camera?.name}</td>
                  <td className="px-3 py-2 text-xs">{s.product?.name || <span className="text-warning">Unmatched</span>}</td>
                  <td className="px-3 py-2 text-xs text-text-secondary">{new Date(s.createdAt).toLocaleTimeString()}</td>
                </tr>
              ))}
              {scans.length === 0 && (
                <tr><td colSpan={6} className="text-center py-6 text-text-secondary text-xs">No scans yet - point a BARCODE_SCAN camera at a product.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "products" && (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-elevated text-text-secondary text-xs">
              <tr>
                <th className="text-left px-3 py-2">SKU</th>
                <th className="text-left px-3 py-2">Name</th>
                <th className="text-left px-3 py-2">Barcode</th>
                <th className="text-left px-3 py-2">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className={`border-t border-border-subtle text-text-primary ${p.quantity <= p.reorderAt ? "bg-danger/10" : ""}`}>
                  <td className="px-3 py-2 text-xs font-mono">{p.sku}</td>
                  <td className="px-3 py-2 text-xs">{p.name}</td>
                  <td className="px-3 py-2 text-xs font-mono">{p.barcode}</td>
                  <td className="px-3 py-2 text-xs">{p.quantity}{p.quantity <= p.reorderAt && <span className="text-danger ml-2">low stock</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
