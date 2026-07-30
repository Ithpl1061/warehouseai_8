"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Camera, Bell, Package, LogOut, ShieldCheck, Truck } from "lucide-react";
import { useAuth } from "@/lib/auth";

const NAV = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/cameras", label: "Cameras", icon: Camera },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/inventory", label: "Inventory & Scans", icon: Package },
  { href: "/vehicles", label: "Vehicle Log", icon: Truck },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <aside className="w-60 shrink-0 h-screen bg-surface border-r border-border-subtle flex flex-col">
      <div className="flex items-center gap-2 px-5 py-5 border-b border-border-subtle">
        <ShieldCheck className="text-copper" size={22} />
        <span className="font-semibold text-text-primary text-sm">Warehouse AI Vision</span>
      </div>

      <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
                active
                  ? "bg-hover text-text-primary border border-border"
                  : "text-text-secondary hover:bg-hover hover:text-text-primary"
              }`}
            >
              <Icon size={16} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-border-subtle text-xs text-text-secondary">
        <div className="mb-2">
          <div className="text-text-primary text-sm">{user?.name}</div>
          <div>{user?.role}</div>
        </div>
        <button onClick={logout} className="flex items-center gap-2 text-danger hover:opacity-80">
          <LogOut size={14} /> Sign out
        </button>
      </div>
    </aside>
  );
}
