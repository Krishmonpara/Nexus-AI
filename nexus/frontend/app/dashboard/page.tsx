"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Cpu,
  Database,
  Heart,
  BarChart2,
  Clock,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { PlantMap } from "@/components/dashboard/PlantMap";
import { HealthRing } from "@/components/charts/HealthRing";
import { LiveWaveform } from "@/components/charts/LiveWaveform";
import { Panel } from "@/components/ui/Panel";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type Asset } from "@/lib/api/client";
import { formatDateTime, formatNumber } from "@/lib/utils";

export default function DashboardPage() {
  // Ticking clock
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const { data: plants } = useQuery({
    queryKey: ["plants"],
    queryFn: async () => (await nexusApi.plants.list()).data ?? [],
  });

  const { data: assets, isLoading: assetsLoading } = useQuery({
    queryKey: ["assets"],
    queryFn: async () => (await nexusApi.assets.list()).data ?? [],
    refetchInterval: 30_000,
  });

  const { data: alerts } = useQuery({
    queryKey: ["alerts-recent"],
    queryFn: async () => (await nexusApi.alerts.list()).data ?? [],
    refetchInterval: 15_000,
  });

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ["stats-overview"],
    queryFn: async () => (await nexusApi.stats.overview()).data ?? null,
    refetchInterval: 30_000,
  });

  // Split assets by plant
  const plant1Assets = (assets ?? []).filter((a) => a.plant_id === 1);

  // Fetch sensors for the first asset to power the real waveform
  const firstAssetId = (assets ?? [])[0]?.id ?? null;
  const { data: firstAssetSensors } = useQuery({
    queryKey: ["dashboard-waveform-sensors", firstAssetId],
    enabled: !!firstAssetId,
    queryFn: async () => (await nexusApi.assets.sensors(firstAssetId!)).data ?? [],
    staleTime: 60_000,
  });
  // Take up to 3 sensors for the waveform, preserving name metadata
  const waveformSensors = (firstAssetSensors ?? []).slice(0, 3).map((s) => ({
    id: s.id,
    name: s.name,
    unit: s.unit ?? "",
  }));
  const waveformSensorIds = waveformSensors.map((s) => s.id);

  const openAlerts = overview?.open_alerts ?? (alerts?.filter((a) => a.status === "open").length ?? 0);
  const fleet = overview?.fleet_kpis;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-nexus-text">Operations Dashboard</h1>
          <p className="text-sm text-nexus-muted mt-0.5">
            Real-time telemetry intelligence across all facilities
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-nexus-muted">
          <div className="w-2 h-2 rounded-full bg-nexus-accent animate-pulse_dot" />
          LIVE · {now.toLocaleTimeString("en-US", { hour12: false })}
        </div>
      </div>

      {/* Row 1: Core operational KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard
          label="Total Assets"
          value={overview?.total_assets ?? (assets?.length ?? 0)}
          icon={Cpu}
          accent="#f59e0b"
          delta={assets ? `${assets.filter(a => a.status === "operational").length} operational` : "—"}
          deltaDir="flat"
        />
        <KpiCard
          label="Active Sensors"
          value={overview?.active_sensors ?? "—"}
          icon={Activity}
          accent="#3b82f6"
          delta={overview?.active_sensors ? `across ${overview.total_assets ?? "—"} assets` : "—"}
          deltaDir="flat"
        />
        <KpiCard
          label="Alerts Open"
          value={openAlerts}
          icon={AlertTriangle}
          accent={openAlerts > 0 ? "#ef4444" : "#f59e0b"}
          delta={openAlerts > 0 ? `${(alerts ?? []).filter(a => a.severity === "P1").length} P1 critical` : "All systems nominal"}
          deltaDir={openAlerts > 5 ? "down" : openAlerts > 0 ? "down" : "flat"}
        />
        <KpiCard
          label="Models Deployed"
          value={overview?.deployed_models ?? "—"}
          icon={BrainCircuit}
          accent="#a855f7"
          delta={overview?.deployed_models ? `of ${(assets?.length ?? 0) > 0 ? "active" : "—"} experiments` : "No models yet"}
          deltaDir="flat"
        />
        <KpiCard
          label="Points 24h"
          value={formatNumber(overview?.telemetry_24h ?? 0, 0)}
          icon={Database}
          accent="#06b6d4"
          delta={overview?.active_sensors ? `${overview.active_sensors} sensors` : "—"}
          deltaDir="flat"
        />
        <KpiCard
          label="Avg Plant Health"
          value={overview ? `${overview.avg_health.toFixed(1)}%` : "—"}
          icon={Heart}
          accent="#f59e0b"
          delta={
            overview
              ? overview.avg_health > 85
                ? "Nominal"
                : "Needs review"
              : "—"
          }
          deltaDir={overview ? (overview.avg_health > 85 ? "up" : "down") : "flat"}
        />
      </div>

      {/* Row 2: OEE / Reliability KPI strip */}
      {(fleet || overviewLoading) && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 gap-3">
          {overviewLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)
          ) : fleet ? (
            <>
              <KpiCard
                label="Fleet OEE"
                value={`${fleet.avg_oee_pct.toFixed(1)}%`}
                icon={BarChart2}
                accent="#f59e0b"
                delta="A × P × Q"
                deltaDir={fleet.avg_oee_pct >= 75 ? "up" : "down"}
              />
              <KpiCard
                label="Availability"
                value={`${fleet.avg_availability_pct.toFixed(1)}%`}
                icon={Zap}
                accent="#3b82f6"
                delta="uptime ratio"
                deltaDir={fleet.avg_availability_pct >= 90 ? "up" : "down"}
              />
              <KpiCard
                label="MTBF"
                value={fleet.avg_mtbf_hours != null ? `${fleet.avg_mtbf_hours.toFixed(0)}h` : "—"}
                icon={Clock}
                accent="#a855f7"
                delta="mean time between failures"
                deltaDir="flat"
              />
              <KpiCard
                label="MTTR"
                value={fleet.avg_mttr_hours != null ? `${fleet.avg_mttr_hours.toFixed(1)}h` : "—"}
                icon={Activity}
                accent="#f59e0b"
                delta={`${fleet.total_failure_events} failure events`}
                deltaDir="flat"
              />
            </>
          ) : null}
        </div>
      )}

      {/* Row 3: Live chart + health rings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel
          title="Live Signal Stream"
          action={
            <div className="flex items-center gap-2 text-xs font-mono">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-nexus-accent animate-pulse_dot" />
                <span className="text-nexus-muted">
                  {waveformSensorIds.length > 0
                    ? `${waveformSensorIds.length} real sensors · 15s refresh`
                    : `${overview?.active_sensors ?? "…"} sensors · simulated`
                  }
                </span>
              </div>
              {waveformSensorIds.length > 0 && (
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-nexus-accent/15 border border-nexus-accent/30 text-nexus-accent font-mono">
                  LIVE
                </span>
              )}
            </div>
          }
          className="lg:col-span-2"
        >
          <LiveWaveform
            sensorIds={waveformSensorIds.length > 0 ? waveformSensorIds : undefined}
            sensors={waveformSensors.length > 0 ? waveformSensors : undefined}
          />
        </Panel>

        <Panel title="Asset Health Rings">
          {assetsLoading ? (
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-0 max-h-[260px] overflow-y-auto">
              {(assets ?? []).slice(0, 9).map((a) => (
                <HealthRing key={a.id} value={a.health_score} label={a.name} sublabel={a.asset_type} size={90} />
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Row 4: Plant map + recent alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel
          title={plants?.[0]?.name ?? "Plant Floor"}
          action={
            <div className="text-xs font-mono text-nexus-muted">
              {plant1Assets.length} assets · {plant1Assets.filter((a) => a.status === "operational").length} operational
            </div>
          }
          className="lg:col-span-2"
          bodyClassName="p-0"
        >
          {assetsLoading ? (
            <Skeleton className="h-[320px] m-4" />
          ) : (
            <PlantMap assets={plant1Assets.length ? plant1Assets : (assets ?? [])} />
          )}
        </Panel>

        <Panel
          title="Recent Alerts"
          action={
            <Link href="/alerts" className="text-xs text-nexus-accent hover:underline font-mono">
              view all →
            </Link>
          }
        >
          <div className="space-y-2 max-h-[320px] overflow-y-auto">
            {!alerts || alerts.length === 0 ? (
              <div className="text-center py-8 text-nexus-muted text-sm">No alerts</div>
            ) : (
              alerts.slice(0, 10).map((alert) => (
                <Link
                  key={alert.id}
                  href={`/assets/${alert.asset_id}`}
                  className="flex items-start gap-2 p-2 rounded-md hover:bg-nexus-border/30 border border-nexus-border/50 transition-colors group"
                >
                  <Badge variant={alert.severity.toLowerCase() as "p1" | "p2" | "p3" | "p4"}>
                    {alert.severity}
                  </Badge>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-nexus-text truncate group-hover:text-nexus-accent transition-colors">
                      {alert.title}
                    </div>
                    <div className="text-[11px] text-nexus-muted font-mono">
                      asset #{alert.asset_id} · {formatDateTime(alert.created_at)}
                    </div>
                  </div>
                  <Badge variant={alert.status === "open" ? "open" : "resolved"}>
                    {alert.status}
                  </Badge>
                </Link>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
