"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  Box,
  Cpu,
  Database,
  ExternalLink,
  FlaskConical,
  Globe,
  LayoutDashboard,
  Server,
  TrendingUp,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ElementType, useEffect, useState } from "react";
import { GlowButton } from "@/components/ui/glowing-button";
import { SplineScene } from "@/components/ui/splite";
import { Spotlight } from "@/components/ui/spotlight";
import { nexusApi } from "@/lib/api/client";
import { cn } from "@/lib/utils";

// ── Service definitions ──────────────────────────────────────────────
interface ServiceDef {
  key: string;
  label: string;
  subtitle: string;
  href: string;
  external: boolean;
  probeUrl?: string;
  icon: ElementType;
  color: string;
  badge?: string;
}

const SERVICES: ServiceDef[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    subtitle: "Fleet overview · KPIs · health scores",
    href: "/dashboard",
    external: false,
    icon: LayoutDashboard,
    color: "#fde68a",
    badge: "INTERNAL",
  },
  {
    key: "terminal",
    label: "Bloomberg Terminal",
    subtitle: "Real-time market-style telemetry view",
    href: "/terminal",
    external: false,
    icon: TrendingUp,
    color: "#FF9E1B",
    badge: "TERMINAL",
  },
  {
    key: "backend",
    label: "Backend API",
    subtitle: "FastAPI · REST docs · OpenAPI spec",
    href: "/services/api",
    external: false,
    probeUrl: "http://localhost:8000/health",
    icon: Server,
    color: "#00E676",
    badge: "PORT 8000",
  },
  {
    key: "mlflow",
    label: "MLflow",
    subtitle: "Experiment tracking · model registry",
    href: "/services/mlflow",
    external: false,
    probeUrl: "http://localhost:5001",
    icon: FlaskConical,
    color: "#A78BFA",
    badge: "PORT 5001",
  },
  {
    key: "minio",
    label: "MinIO",
    subtitle: "Object storage · artifact repository",
    href: "/services/minio",
    external: false,
    probeUrl: "http://localhost:9001/minio/health/live",
    icon: Box,
    color: "#F472B6",
    badge: "PORT 9001",
  },
  {
    key: "ai-query",
    label: "AI Query",
    subtitle: "Natural language fleet intelligence",
    href: "/ai-query",
    external: false,
    icon: Bot,
    color: "#FCD34D",
    badge: "AGENT",
  },
];

// ── Health probe hook ─────────────────────────────────────────────────
type HealthStatus = "up" | "down" | "checking";

function useServiceHealth(probeUrl?: string): HealthStatus {
  const [status, setStatus] = useState<HealthStatus>(probeUrl ? "checking" : "up");

  useEffect(() => {
    if (!probeUrl) return;

    let cancelled = false;
    const check = async () => {
      try {
        await fetch(probeUrl, { mode: "no-cors", signal: AbortSignal.timeout(2000) });
        if (!cancelled) setStatus("up");
      } catch {
        if (!cancelled) setStatus("down");
      }
    };

    check();
    const id = setInterval(check, 15_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [probeUrl]);

  return status;
}

// ── Sub-components ────────────────────────────────────────────────────

function ServiceCard({ svc, featured = false }: { svc: ServiceDef; featured?: boolean }) {
  const health = useServiceHealth(svc.probeUrl);
  const Icon = svc.icon;

  return (
    <Link
      href={svc.href}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border cursor-pointer",
        "transition-all duration-200",
        featured ? "p-6 min-h-[156px]" : "p-4 min-h-[130px]",
      )}
      style={{
        background: "rgba(255,255,255,0.025)",
        borderColor: "rgba(255,255,255,0.07)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.borderColor = `${svc.color}50`;
        (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.045)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.borderColor = "rgba(255,255,255,0.07)";
        (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.025)";
      }}
    >
      {/* Ambient hover glow */}
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse at 50% -10%, ${svc.color}18 0%, transparent 65%)`,
        }}
      />

      {/* Header row */}
      <div className="flex items-start justify-between relative z-10 mb-auto">
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
          style={{
            backgroundColor: `${svc.color}14`,
            border: `1px solid ${svc.color}30`,
          }}
        >
          <Icon className="w-5 h-5" style={{ color: svc.color }} strokeWidth={1.8} />
        </div>

        <div className="flex items-center gap-2">
          {svc.badge && (
            <span
              className="text-[9px] font-mono tracking-widest px-2 py-0.5 rounded-full border"
              style={{
                color: svc.color,
                borderColor: `${svc.color}30`,
                backgroundColor: `${svc.color}0e`,
              }}
            >
              {svc.badge}
            </span>
          )}
          {svc.probeUrl && (
            <span
              className={cn(
                "w-1.5 h-1.5 rounded-full",
                health === "up" ? "bg-emerald-400 animate-pulse_dot" :
                health === "checking" ? "bg-amber-400 animate-pulse" :
                "bg-red-500"
              )}
            />
          )}
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 mt-4">
        <div className="font-mono font-bold text-sm text-white/85 group-hover:text-white transition-colors duration-150 mb-1">
          {svc.label}
        </div>
        <div className="text-[11px] font-mono text-white/35 leading-relaxed">
          {svc.subtitle}
        </div>
      </div>

      {/* Footer */}
      <div className="relative z-10 flex items-center justify-between mt-4">
        <span
          className={cn(
            "text-[10px] font-mono",
            health === "up" || !svc.probeUrl ? "" : health === "checking" ? "text-amber-400" : "text-red-400"
          )}
          style={{ color: health === "up" || !svc.probeUrl ? `${svc.color}bb` : undefined }}
        >
          {svc.probeUrl
            ? (health === "up" ? "● ONLINE" : health === "checking" ? "◌ PROBING" : "○ OFFLINE")
            : "● READY"}
        </span>

        <div
          className="flex items-center gap-1 text-[10px] font-mono opacity-0 group-hover:opacity-100 transition-all duration-200 translate-x-2 group-hover:translate-x-0"
          style={{ color: svc.color }}
        >
          <span>OPEN</span>
          <ArrowRight className="w-3 h-3" />
        </div>
      </div>

      {/* Bottom gradient line */}
      <div
        className="absolute bottom-0 left-0 right-0 h-px opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: `linear-gradient(90deg, transparent, ${svc.color}80, transparent)` }}
      />
    </Link>
  );
}

function KpiCell({
  label, value, color, icon: Icon,
}: {
  label: string; value: string; color: string; icon: ElementType;
}) {
  return (
    <div
      className="relative flex flex-col gap-2 px-5 py-4 rounded-xl overflow-hidden"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.07)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06)",
      }}
    >
      {/* Corner glow */}
      <div
        className="absolute top-0 right-0 w-20 h-20 pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${color}20 0%, transparent 65%)`,
          transform: "translate(40%, -40%)",
        }}
      />

      {/* Icon + label */}
      <div className="flex items-center gap-2 relative z-10">
        <div
          className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${color}18`, border: `1px solid ${color}28` }}
        >
          <Icon className="w-3.5 h-3.5" style={{ color }} strokeWidth={2} />
        </div>
        <span className="text-[9px] font-mono uppercase tracking-widest text-white/35">{label}</span>
      </div>

      {/* Value */}
      <div
        className="text-2xl font-mono font-bold tabular-nums relative z-10 leading-none"
        style={{ color }}
      >
        {value}
      </div>
    </div>
  );
}

function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <div className="w-1 h-3.5 rounded-full" style={{ background: "rgba(245,158,11,0.6)" }} />
      <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/40">
        {children}
      </span>
      <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.05)" }} />
      {right && <span className="text-[9px] font-mono text-white/25">{right}</span>}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────
export default function HubPage() {
  const router = useRouter();
  const { data: overview } = useQuery({
    queryKey: ["stats-overview"],
    queryFn: async () => (await nexusApi.stats.overview()).data ?? null,
    refetchInterval: 15_000,
  });

  const { data: alerts } = useQuery({
    queryKey: ["alerts", "open", "hub"],
    queryFn: async () => (await nexusApi.alerts.list({ status: "open" })).data ?? [],
    refetchInterval: 15_000,
  });

  const p1Count = (alerts ?? []).filter((a) => a.severity === "P1").length;
  const openAlerts = overview?.open_alerts ?? 0;
  const avgHealth = overview?.avg_health ?? 0;
  const oee = overview?.fleet_kpis?.avg_oee_pct ?? null;
  const sensors = overview?.active_sensors ?? 0;
  const tele = overview?.telemetry_24h ?? 0;

  const teleStr =
    tele >= 1_000_000 ? `${(tele / 1_000_000).toFixed(1)}M` :
    tele >= 1_000 ? `${(tele / 1_000).toFixed(0)}K` :
    String(tele || "—");

  const SEV_COLORS: Record<string, string> = {
    P1: "#ef4444", P2: "#f97316", P3: "#f59e0b", P4: "#6b7280",
  };

  return (
    <div className="space-y-6">

      {/* ── Page header ─────────────────────────────────────────── */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <BarChart3 className="w-5 h-5 text-nexus-accent" strokeWidth={2} />
            <h1 className="text-xl font-mono font-bold text-white/90 tracking-tight">
              NEXUS HUB
            </h1>
            <span
              className="text-[9px] font-mono tracking-widest px-2.5 py-0.5 rounded-full border"
              style={{
                color: "#f59e0b",
                borderColor: "rgba(245,158,11,0.35)",
                backgroundColor: "rgba(245,158,11,0.08)",
              }}
            >
              COMMAND CENTER
            </span>
          </div>
          <p className="text-[11px] font-mono text-white/35">
            Unified access to all platform services, tools &amp; integrations
          </p>
        </div>
        <LiveClock />
      </div>

      {/* ── Hero banner ─────────────────────────────────────────── */}
      <div
        className="w-full h-[420px] rounded-2xl overflow-hidden relative"
        style={{
          background: "linear-gradient(135deg, #0a0a0f 0%, #0f0f14 40%, #060608 100%)",
          border: "1px solid rgba(255,255,255,0.07)",
        }}
      >
        {/* Ambient amber glow blob */}
        <div
          className="absolute pointer-events-none"
          style={{
            left: "25%",
            top: "20%",
            width: 400,
            height: 400,
            background: "radial-gradient(circle, rgba(245,158,11,0.12) 0%, transparent 65%)",
            transform: "translate(-50%, -50%)",
          }}
        />

        <Spotlight className="-top-40 left-0 md:left-60 md:-top-20" fill="#f59e0b" />

        <div className="flex h-full">
          {/* Left — copy */}
          <div className="flex-1 p-10 relative z-10 flex flex-col justify-center">
            {/* Live badge */}
            <div className="flex items-center gap-2 mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse_dot" />
              <span
                className="text-[10px] font-mono uppercase tracking-[0.25em]"
                style={{ color: "#f59e0b" }}
              >
                NEXUS · Industrial Intelligence
              </span>
            </div>

            {/* Heading */}
            <h1
              className="text-5xl font-bold font-mono leading-[1.1] mb-5"
              style={{
                background: "linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.45) 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Real-Time<br />Industrial<br />Telemetry
            </h1>

            <p className="text-[13px] font-mono text-white/40 max-w-[280px] leading-relaxed mb-8">
              Monitor assets, detect anomalies, train ML models and query your fleet with AI — all in one platform.
            </p>

            <div className="flex gap-3">
              <GlowButton
                glowColor="#f59e0b"
                onClick={() => router.push("/dashboard")}
                className="font-mono font-semibold text-xs !px-6"
              >
                OPEN DASHBOARD
              </GlowButton>
              <GlowButton
                glowColor="#fde68a"
                onClick={() => router.push("/terminal")}
                className="font-mono text-xs !px-6"
              >
                BLOOMBERG VIEW
              </GlowButton>
            </div>
          </div>

          {/* Right — 3D scene */}
          <div className="flex-1 relative">
            <SplineScene
              scene="https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode"
              className="w-full h-full"
            />
          </div>
        </div>
      </div>

      {/* ── KPI strip ───────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiCell
          label="Fleet Health"
          value={overview ? `${avgHealth.toFixed(0)}%` : "—"}
          color={avgHealth >= 80 ? "#f59e0b" : avgHealth >= 60 ? "#f97316" : "#ef4444"}
          icon={Activity}
        />
        <KpiCell
          label="Avg OEE"
          value={oee != null ? `${oee.toFixed(0)}%` : "—"}
          color={oee != null && oee >= 75 ? "#f59e0b" : "#f97316"}
          icon={BarChart3}
        />
        <KpiCell
          label="Open Alerts"
          value={`${openAlerts}${p1Count > 0 ? ` (${p1Count} P1)` : ""}`}
          color={openAlerts > 0 ? "#ef4444" : "#f59e0b"}
          icon={AlertTriangle}
        />
        <KpiCell
          label="Active Sensors"
          value={String(sensors || "—")}
          color="#fde68a"
          icon={Cpu}
        />
      </div>

      {/* ── Services bento grid ──────────────────────────────────── */}
      <div>
        <SectionLabel right={`${SERVICES.length} available`}>
          Services &amp; Integrations
        </SectionLabel>

        {/* Bento: featured row + regular row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Featured: Dashboard spans 2 cols */}
          <div className="lg:col-span-2">
            <ServiceCard svc={SERVICES[0]} featured />
          </div>
          {/* Featured: Terminal spans 2 cols */}
          <div className="lg:col-span-2">
            <ServiceCard svc={SERVICES[1]} featured />
          </div>
          {/* Regular: 4 small cards */}
          {SERVICES.slice(2).map((svc) => (
            <div key={svc.key} className="lg:col-span-1">
              <ServiceCard svc={svc} />
            </div>
          ))}
        </div>
      </div>

      {/* ── Recent alerts ────────────────────────────────────────── */}
      <div>
        <SectionLabel
          right={
            <Link href="/alerts" className="text-nexus-accent hover:text-white transition-colors duration-150">
              VIEW ALL →
            </Link>
          }
        >
          Recent Open Alerts
        </SectionLabel>

        <div className="space-y-1.5">
          {!alerts || alerts.length === 0 ? (
            <div
              className="text-center py-5 text-[11px] font-mono rounded-xl border"
              style={{
                color: "#f59e0b",
                background: "rgba(245,158,11,0.04)",
                borderColor: "rgba(245,158,11,0.12)",
              }}
            >
              ■ ALL SYSTEMS NOMINAL — NO OPEN ALERTS
            </div>
          ) : (
            (alerts ?? []).slice(0, 5).map((a) => (
              <Link
                key={a.id}
                href={`/assets/${a.asset_id}`}
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl border text-xs font-mono transition-colors duration-150 hover:border-white/20 hover:bg-white/[0.04]"
                style={{
                  background: "rgba(255,255,255,0.02)",
                  borderColor: "rgba(255,255,255,0.06)",
                  borderLeft: `2px solid ${SEV_COLORS[a.severity] ?? "#6b7280"}`,
                }}
              >
                <span
                  className="text-[9px] px-1.5 py-0.5 rounded-full border font-mono shrink-0"
                  style={{
                    color: SEV_COLORS[a.severity],
                    borderColor: `${SEV_COLORS[a.severity]}40`,
                    backgroundColor: `${SEV_COLORS[a.severity]}12`,
                  }}
                >
                  {a.severity}
                </span>
                <span className="flex-1 text-white/70 truncate">{a.title}</span>
                <span
                  className="text-[10px] shrink-0 px-2 py-0.5 rounded-md"
                  style={{ color: "rgba(255,255,255,0.35)", background: "rgba(255,255,255,0.04)" }}
                >
                  Asset #{a.asset_id} →
                </span>
              </Link>
            ))
          )}
        </div>
      </div>

      {/* ── Data pipeline footer ─────────────────────────────────── */}
      <div
        className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3.5 rounded-xl border text-[11px] font-mono"
        style={{
          background: "rgba(255,255,255,0.02)",
          borderColor: "rgba(255,255,255,0.06)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
        }}
      >
        <div className="flex items-center gap-2">
          <Database className="w-3.5 h-3.5" style={{ color: "#f59e0b" }} />
          <span className="text-white/50 font-semibold tracking-widest text-[10px]">DATA PIPELINE</span>
        </div>

        <div className="w-px h-3 bg-white/10 hidden sm:block" />

        <span className="text-white/35">
          Telemetry (24h):&nbsp;
          <span className="text-nexus-accent font-bold">{teleStr}</span>
        </span>

        <div className="w-px h-3 bg-white/10 hidden sm:block" />

        <span className="text-white/35">
          Models deployed:&nbsp;
          <span style={{ color: "#00E676" }} className="font-bold">{overview?.deployed_models ?? 0}</span>
        </span>

        <div className="w-px h-3 bg-white/10 hidden sm:block" />

        <span className="text-white/35">
          Assets monitored:&nbsp;
          <span style={{ color: "#fde68a" }} className="font-bold">
            {overview?.total_assets ?? "—"}
          </span>
        </span>

        <div className="flex-1" />

        <Link
          href="/telemetry"
          className="flex items-center gap-1 text-nexus-accent hover:text-white transition-colors duration-150"
        >
          <span>LIVE TELEMETRY</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
    </div>
  );
}

function LiveClock() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () =>
      setTime(
        new Date().toLocaleTimeString("en-US", {
          hour: "2-digit", minute: "2-digit", second: "2-digit",
          hour12: false, timeZone: "UTC",
        }) + " UTC"
      );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="text-right">
      <div className="text-sm font-mono font-bold tabular-nums" style={{ color: "#f59e0b" }}>{time}</div>
      <div className="text-[9px] font-mono text-white/25 mt-0.5 tracking-widest">SYSTEM CLOCK</div>
    </div>
  );
}
