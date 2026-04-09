import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: string | number;
  delta?: string;
  deltaDir?: "up" | "down" | "flat";
  icon: LucideIcon;
  accent?: string;
}

export function KpiCard({ label, value, delta, deltaDir, icon: Icon, accent = "#00d4aa" }: KpiCardProps) {
  return (
    <div className="panel p-4 relative overflow-hidden group">
      <div
        className="absolute top-0 right-0 w-24 h-24 opacity-5 blur-2xl rounded-full pointer-events-none"
        style={{ backgroundColor: accent }}
      />
      <div className="flex items-start justify-between mb-3 relative">
        <div className="metric-label">{label}</div>
        <Icon className="w-4 h-4" style={{ color: accent }} />
      </div>
      <div className="metric-value">{value}</div>
      {delta && (
        <div
          className={cn(
            "text-xs mt-1 font-mono",
            deltaDir === "up" && "text-nexus-accent",
            deltaDir === "down" && "text-nexus-danger",
            deltaDir === "flat" && "text-nexus-muted"
          )}
        >
          {deltaDir === "up" && "▲ "}
          {deltaDir === "down" && "▼ "}
          {delta}
        </div>
      )}
    </div>
  );
}
