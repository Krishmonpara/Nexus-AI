"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Cpu,
  Database,
  Heart,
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

  const { data: models } = useQuery({
    queryKey: ["models"],
    queryFn: async () => (await nexusApi.models.list()).data ?? [],
  });

  const totalAssets = assets?.length ?? 0;
  const deployedModels = models?.filter((m) => m.is_deployed).length ?? 0;
  const openAlerts = alerts?.filter((a) => a.status === "open").length ?? 0;
  const avgHealth = assets?.length
    ? assets.reduce((s, a) => s + a.health_score, 0) / assets.length
    : 0;

  // Split assets by plant
  const plant1Assets = (assets ?? []).filter((a) => a.plant_id === 1);
  const plant2Assets = (assets ?? []).filter((a) => a.plant_id === 2);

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
          LIVE · {new Date().toLocaleTimeString("en-US", { hour12: false })}
        </div>
      </div>

      {/* Row 1: KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard label="Total Assets" value={totalAssets} icon={Cpu} accent="#00d4aa" delta="+2 this week" deltaDir="up" />
        <KpiCard label="Active Sensors" value={totalAssets * 3} icon={Activity} accent="#3b82f6" delta="100% online" deltaDir="flat" />
        <KpiCard label="Alerts Today" value={openAlerts} icon={AlertTriangle} accent="#f59e0b" delta={`${openAlerts} open`} deltaDir={openAlerts > 5 ? "up" : "flat"} />
        <KpiCard label="Models Deployed" value={deployedModels} icon={BrainCircuit} accent="#a855f7" delta="Anomaly · LSTM" deltaDir="flat" />
        <KpiCard label="Data Points 24h" value={formatNumber(totalAssets * 3 * 86400, 0)} icon={Database} accent="#06b6d4" delta="1Hz stream" deltaDir="flat" />
        <KpiCard label="Avg Plant Health" value={`${avgHealth.toFixed(1)}%`} icon={Heart} accent="#00d4aa" delta={avgHealth > 85 ? "Nominal" : "Needs review"} deltaDir={avgHealth > 85 ? "up" : "down"} />
      </div>

      {/* Row 2: Live chart + health rings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel
          title="Live Signal Stream"
          action={
            <div className="flex items-center gap-2 text-xs font-mono">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-nexus-accent animate-pulse_dot" />
                <span className="text-nexus-muted">3 channels · 1Hz</span>
              </div>
            </div>
          }
          className="lg:col-span-2"
        >
          <LiveWaveform />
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

      {/* Row 3: Plant map + recent alerts */}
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
                <div
                  key={alert.id}
                  className="flex items-start gap-2 p-2 rounded-md hover:bg-nexus-border/30 border border-nexus-border/50"
                >
                  <Badge variant={alert.severity.toLowerCase() as "p1" | "p2" | "p3" | "p4"}>
                    {alert.severity}
                  </Badge>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-nexus-text truncate">
                      {alert.title}
                    </div>
                    <div className="text-[11px] text-nexus-muted font-mono">
                      asset #{alert.asset_id} · {formatDateTime(alert.created_at)}
                    </div>
                  </div>
                  <Badge variant={alert.status === "open" ? "open" : "resolved"}>
                    {alert.status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
