import { LucideIcon } from "lucide-react";

export default function StatCard({
  label, value, icon: Icon, tone = "default",
}: { label: string; value: string | number; icon: LucideIcon; tone?: "default" | "success" | "warning" | "danger" }) {
  const toneColor = { default: "text-copper", success: "text-success", warning: "text-warning", danger: "text-danger" }[tone];
  return (
    <div className="card p-4 flex items-center gap-4">
      <div className={`p-2 rounded-lg bg-elevated ${toneColor}`}>
        <Icon size={20} />
      </div>
      <div>
        <div className="text-xl font-semibold text-text-primary">{value}</div>
        <div className="text-xs text-text-secondary">{label}</div>
      </div>
    </div>
  );
}
