"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Box,
  BrainCircuit,
  Building2,
  Cpu,
  Database,
  ExternalLink,
  FlaskConical,
  Globe,
  LayoutDashboard,
  MessageSquare,
  Server,
  Settings,
  Tag,
  TrendingUp,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { nexusApi } from "@/lib/api/client";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/hub",       label: "Hub",        icon: Globe           },
  { href: "/dashboard", label: "Dashboard",  icon: LayoutDashboard },
  { href: "/plants",    label: "Plants",     icon: Building2       },
  { href: "/assets",    label: "Assets",     icon: Cpu             },
  { href: "/telemetry", label: "Telemetry",  icon: Activity        },
  { href: "/labeling",  label: "Labeling",   icon: Tag             },
  { href: "/features",  label: "Features",   icon: Database        },
  { href: "/models",    label: "Models",     icon: BrainCircuit    },
  { href: "/alerts",    label: "Alerts",     icon: AlertTriangle   },
  { href: "/ai-query",  label: "AI Query",   icon: MessageSquare   },
  { href: "/settings",  label: "Settings",   icon: Settings        },
];

const serviceLinks = [
  { href: "/services/api",    label: "API Docs",    icon: Server,       color: "#00E676" },
  { href: "/services/mlflow", label: "MLflow",      icon: FlaskConical, color: "#A78BFA" },
  { href: "/services/minio",  label: "MinIO",       icon: Box,          color: "#F472B6" },
];

export function Sidebar() {
  const pathname = usePathname();
  const knownAlertIds = useRef<Set<number>>(new Set());
  const initialized = useRef(false);

  const { data: overview } = useQuery({
    queryKey: ["stats-overview"],
    queryFn: async () => (await nexusApi.stats.overview()).data ?? null,
    refetchInterval: 30_000,
  });

  // Real-time P1 alert toast notifications
  const { data: liveAlerts } = useQuery({
    queryKey: ["sidebar-alerts-live"],
    queryFn: async () => (await nexusApi.alerts.list({ status: "open" })).data ?? [],
    refetchInterval: 15_000,
  });

  useEffect(() => {
    if (!liveAlerts) return;
    if (!initialized.current) {
      // Seed known IDs silently on first load — don't toast stale alerts
      liveAlerts.forEach((a) => knownAlertIds.current.add(a.id));
      initialized.current = true;
      return;
    }
    liveAlerts.forEach((a) => {
      if (!knownAlertIds.current.has(a.id)) {
        knownAlertIds.current.add(a.id);
        if (a.severity === "P1") {
          toast.error(`🔴 P1 ALERT: ${a.title}`, {
            description: `Asset #${a.asset_id} · ${a.message?.slice(0, 80) ?? ""}`,
            duration: 8000,
            action: { label: "View", onClick: () => { window.location.href = "/alerts"; } },
          });
        } else if (a.severity === "P2") {
          toast.warning(`P2: ${a.title}`, {
            description: `Asset #${a.asset_id}`,
            duration: 5000,
          });
        }
      }
    });
  }, [liveAlerts]);

  const openAlerts = overview?.open_alerts ?? 0;
  const avgHealth  = overview?.avg_health ?? 0;
  const oee        = overview?.fleet_kpis?.avg_oee_pct ?? null;

  return (
    <aside className="w-52 border-r border-nexus-border bg-nexus-panel2 flex flex-col shrink-0">
      {/* Logo */}
      <div className="px-4 py-3 border-b border-nexus-border">
        <Link href="/dashboard" className="flex items-center gap-2 group">
          <div className="w-7 h-7 rounded bg-nexus-accent flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4 text-nexus-bg" strokeWidth={2.5} />
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-mono font-bold text-base tracking-tight text-nexus-text group-hover:text-nexus-accent transition-colors">
              NEXUS
            </span>
            <span className="text-[9px] uppercase tracking-widest text-nexus-muted mt-0.5">
              Industrial Intel
            </span>
          </div>
        </Link>
      </div>

      {/* Live fleet pulse */}
      <div className="px-3 py-2 border-b border-nexus-border space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[9px] uppercase tracking-widest text-nexus-muted font-mono">Fleet Status</span>
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-nexus-accent animate-pulse_dot" />
            <span className="text-[9px] font-mono text-nexus-accent">LIVE</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1">
          <MiniStat
            label="Health"
            value={overview ? `${avgHealth.toFixed(0)}%` : "—"}
            color={avgHealth >= 80 ? "#f59e0b" : avgHealth >= 60 ? "#f97316" : "#ef4444"}
          />
          <MiniStat
            label="OEE"
            value={oee != null ? `${oee.toFixed(0)}%` : "—"}
            color={oee != null && oee >= 75 ? "#f59e0b" : "#f97316"}
          />
          <MiniStat
            label="Alerts"
            value={String(openAlerts)}
            color={openAlerts > 0 ? "#ef4444" : "#f59e0b"}
          />
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-2 space-y-px overflow-y-auto">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname?.startsWith(href + "/");
          const isAlerts = href === "/alerts";
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center justify-between px-2.5 py-1.5 rounded text-xs font-medium transition-all group",
                active
                  ? "bg-nexus-accent/10 text-nexus-accent border-l-2 border-nexus-accent"
                  : "text-nexus-muted hover:text-nexus-text hover:bg-nexus-border/50 border-l-2 border-transparent"
              )}
            >
              <div className="flex items-center gap-2">
                <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={active ? 2.5 : 2} />
                <span className="font-mono">{label}</span>
              </div>
              {isAlerts && openAlerts > 0 && (
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-nexus-danger/20 text-nexus-danger border border-nexus-danger/30">
                  {openAlerts}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom: external services + terminal + version */}
      <div className="p-3 border-t border-nexus-border space-y-1.5">
        {/* Bloomberg terminal */}
        <Link
          href="/terminal"
          className="flex items-center gap-2 px-2 py-1.5 rounded text-[10px] font-mono text-nexus-cyan hover:bg-nexus-border/40 transition-colors border border-nexus-border/50"
        >
          <TrendingUp className="w-3 h-3" />
          <span>Bloomberg View</span>
        </Link>

        {/* External service quick-links */}
        <div className="pt-0.5 pb-0.5">
          <div className="text-[8px] font-mono uppercase tracking-widest text-nexus-dim px-1 mb-1">
            Integrations
          </div>
          {serviceLinks.map(({ href, label, icon: Icon, color }) => {
            const active = pathname === href || pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center justify-between px-2 py-1 rounded text-[10px] font-mono transition-colors",
                  active
                    ? "bg-nexus-border/40 text-nexus-text"
                    : "text-nexus-muted hover:text-nexus-text hover:bg-nexus-border/30"
                )}
              >
                <div className="flex items-center gap-1.5">
                  <Icon className="w-3 h-3 shrink-0" style={{ color }} strokeWidth={1.8} />
                  <span>{label}</span>
                </div>
                <ExternalLink className="w-2.5 h-2.5 opacity-40" />
              </Link>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[9px] font-mono text-nexus-dim px-1 pt-0.5">
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-nexus-accent" />
            <span>NEXUS v0.1.0 · ONLINE</span>
          </div>
          <kbd className="px-1.5 py-0.5 rounded bg-nexus-border/70 border border-nexus-border text-nexus-muted text-[9px]">
            ⌘K
          </kbd>
        </div>
      </div>
    </aside>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-nexus-bg/60 rounded px-1.5 py-1 border border-nexus-border/50">
      <div className="text-[8px] font-mono uppercase text-nexus-muted tracking-widest mb-0.5">{label}</div>
      <div className="text-[11px] font-mono font-semibold tabular-nums" style={{ color }}>
        {value}
      </div>
    </div>
  );
}
