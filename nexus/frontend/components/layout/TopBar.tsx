"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bell, Cpu, Database, Search, Settings, Signal, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { nexusApi } from "@/lib/api/client";
import { useAuthStore } from "@/lib/stores/auth";

export function TopBar({ onCmdK }: { onCmdK?: () => void }) {
  const currentUser = useAuthStore((s) => s.user);
  const [clock, setClock] = useState("");

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClock(
        now.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: "UTC",
        }) + " UTC"
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const { data: alerts } = useQuery({
    queryKey: ["alerts", "open", "ticker"],
    queryFn: async () => {
      const r = await nexusApi.alerts.list({ status: "open" });
      return r.data ?? [];
    },
    refetchInterval: 30_000,
  });

  const { data: overview } = useQuery({
    queryKey: ["stats-overview"],
    queryFn: async () => (await nexusApi.stats.overview()).data ?? null,
    refetchInterval: 30_000,
  });

  const tickerItems = (alerts ?? []).slice(0, 10);
  const openAlerts  = overview?.open_alerts ?? tickerItems.length;
  const activeSensors = overview?.active_sensors ?? 0;
  const telemetry24h  = overview?.telemetry_24h ?? 0;

  return (
    <header className="h-12 border-b border-nexus-border bg-nexus-panel2 flex items-center shrink-0">
      {/* ⌘K search trigger */}
      {onCmdK && (
        <button
          onClick={onCmdK}
          className="flex items-center gap-2 px-3 h-full border-r border-nexus-border text-nexus-muted hover:text-nexus-text hover:bg-white/[0.02] transition-colors shrink-0"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="text-[10px] font-mono hidden sm:block">Search</span>
          <kbd className="hidden sm:flex items-center gap-0.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.1] ml-1">
            ⌘K
          </kbd>
        </button>
      )}
      {/* Alert ticker */}
      <div className="flex-1 flex items-center px-3 overflow-hidden gap-2 border-r border-nexus-border h-full">
        <AlertTriangle className="w-3.5 h-3.5 text-nexus-warn shrink-0" />
        <div className="flex-1 overflow-hidden relative h-5">
          {tickerItems.length > 0 ? (
            <div className="absolute whitespace-nowrap animate-ticker flex items-center gap-8">
              {[...tickerItems, ...tickerItems].map((a, i) => (
                <span key={i} className="flex items-center gap-1.5 text-xs font-mono">
                  <span
                    className={
                      a.severity === "P1"
                        ? "badge badge-p1"
                        : a.severity === "P2"
                        ? "badge badge-p2"
                        : a.severity === "P3"
                        ? "badge badge-p3"
                        : "badge badge-p4"
                    }
                  >
                    {a.severity}
                  </span>
                  <span className="text-nexus-text">{a.title}</span>
                  <span className="text-nexus-muted">· #{a.asset_id}</span>
                </span>
              ))}
            </div>
          ) : (
            <span className="text-xs font-mono text-nexus-accent">
              ■ ALL SYSTEMS NOMINAL — NO OPEN ALERTS
            </span>
          )}
        </div>
      </div>

      {/* Status indicators */}
      <div className="flex items-center gap-0 h-full text-[10px] font-mono shrink-0">
        <StatusCell
          icon={<AlertTriangle className="w-3 h-3" />}
          label="ALERTS"
          value={String(openAlerts)}
          color={openAlerts > 0 ? "#ef4444" : "#f59e0b"}
        />
        <StatusCell
          icon={<Signal className="w-3 h-3" />}
          label="SENSORS"
          value={activeSensors ? String(activeSensors) : "—"}
          color="#fde68a"
        />
        <StatusCell
          icon={<Database className="w-3 h-3" />}
          label="24H PTS"
          value={
            telemetry24h >= 1_000_000
              ? `${(telemetry24h / 1_000_000).toFixed(1)}M`
              : telemetry24h >= 1_000
              ? `${(telemetry24h / 1_000).toFixed(0)}K`
              : String(telemetry24h || "—")
          }
          color="#6b7280"
        />
        <StatusCell
          icon={<Cpu className="w-3 h-3" />}
          label="UTC"
          value={clock || "——:——:——"}
          color="#FF9E1B"
          mono
        />
      </div>

      {/* Service health strip */}
      <ServiceHealthStrip />

      {/* User */}
      <div className="flex items-center gap-2 px-3 border-l border-nexus-border h-full">
        <Link href="/alerts" className="btn btn-ghost relative p-1">
          <Bell className="w-3.5 h-3.5" />
          {openAlerts > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-nexus-danger" />
          )}
        </Link>
        <Link
          href="/settings"
          className="flex items-center gap-1.5 px-2 py-1 rounded bg-nexus-panel border border-nexus-border hover:border-nexus-accent/40 transition-colors"
        >
          <div className="w-5 h-5 rounded-full bg-gradient-to-br from-nexus-accent to-nexus-info flex items-center justify-center text-[9px] font-bold font-mono text-nexus-bg">
            {currentUser?.full_name?.charAt(0).toUpperCase() ?? <User className="w-3 h-3" strokeWidth={2.5} />}
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[10px] font-mono text-nexus-text">
              {currentUser?.full_name?.split(" ")[0] ?? "Guest"}
            </span>
            <span className="text-[9px] font-mono text-nexus-muted uppercase">
              {currentUser?.role ?? "—"}
            </span>
          </div>
          <Settings className="w-3 h-3 text-nexus-muted opacity-50 ml-0.5" />
        </Link>
      </div>
    </header>
  );
}

function StatusCell({
  icon,
  label,
  value,
  color,
  mono,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-3 h-full border-l border-nexus-border min-w-[64px]">
      <div className="flex items-center gap-1 text-nexus-muted mb-0.5">
        {icon}
        <span className="text-[9px] tracking-widest uppercase">{label}</span>
      </div>
      <span
        className="font-mono font-semibold text-[11px] tabular-nums"
        style={{ color }}
      >
        {value}
      </span>
    </div>
  );
}

// ── Service health strip ──────────────────────────────────────────────
type SvcStatus = "up" | "down" | "checking";

const PROBE_SERVICES = [
  { key: "API",  url: "http://localhost:8000/health", href: "/services/api"    },
  { key: "MLF",  url: "http://localhost:5001",         href: "/services/mlflow" },
  { key: "S3",   url: "http://localhost:9001",         href: "/services/minio"  },
];

function useSvcStatus(url: string): SvcStatus {
  const [status, setStatus] = useState<SvcStatus>("checking");
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        await fetch(url, { mode: "no-cors", signal: AbortSignal.timeout(2000) });
        if (!cancelled) setStatus("up");
      } catch {
        if (!cancelled) setStatus("down");
      }
    };
    check();
    const id = setInterval(check, 20_000);
    return () => { cancelled = true; clearInterval(id); };
  }, [url]);
  return status;
}

function SvcDot({ url, label, href }: { url: string; label: string; href: string }) {
  const status = useSvcStatus(url);
  return (
    <Link
      href={href}
      className="flex items-center gap-1 hover:opacity-80 transition-opacity"
      title={`${label}: ${status}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          status === "up" ? "bg-nexus-accent" :
          status === "checking" ? "bg-nexus-warn animate-pulse_dot" :
          "bg-nexus-danger"
        }`}
      />
      <span
        className="text-[9px] font-mono tracking-widest"
        style={{
          color: status === "up" ? "#f59e0b" : status === "checking" ? "#f59e0b" : "#ef4444",
        }}
      >
        {label}
      </span>
    </Link>
  );
}

function ServiceHealthStrip() {
  return (
    <div className="flex items-center gap-3 px-3 border-l border-nexus-border h-full">
      {PROBE_SERVICES.map(({ key, url, href }) => (
        <SvcDot key={key} url={url} label={key} href={href} />
      ))}
    </div>
  );
}
