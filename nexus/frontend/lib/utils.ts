import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatNumber(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return "—";
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return v.toFixed(digits);
}

export function severityColor(sev: string): string {
  return {
    P1: "text-red-400",
    P2: "text-orange-400",
    P3: "text-yellow-400",
    P4: "text-blue-400",
  }[sev] ?? "text-nexus-muted";
}

export function healthColor(score: number): string {
  if (score >= 85) return "#00d4aa";
  if (score >= 60) return "#f59e0b";
  return "#ef4444";
}

export function statusDot(status: string): string {
  return {
    operational: "bg-nexus-accent",
    degraded: "bg-nexus-warn",
    fault: "bg-nexus-danger",
  }[status] ?? "bg-nexus-muted";
}

export function formatTime(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function formatDateTime(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleString("en-US", { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}
