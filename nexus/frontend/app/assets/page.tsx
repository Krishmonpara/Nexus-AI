"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/Badge";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { HealthRing } from "@/components/charts/HealthRing";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type Asset } from "@/lib/api/client";
import { Activity, BarChart2, Building2, ChevronRight, Clock, Download, X, Zap } from "lucide-react";

function AssetsPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const plantIdParam = searchParams.get("plant_id");
  const plantIdFilter = plantIdParam ? Number(plantIdParam) : null;

  const { data: assets } = useQuery({
    queryKey: ["assets"],
    queryFn: async () => (await nexusApi.assets.list()).data ?? [],
    refetchInterval: 30_000,
  });

  const { data: plants } = useQuery({
    queryKey: ["plants"],
    queryFn: async () => (await nexusApi.plants.list()).data ?? [],
  });

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ["stats-overview"],
    queryFn: async () => (await nexusApi.stats.overview()).data ?? null,
    refetchInterval: 60_000,
  });

  const plantMap = new Map((plants ?? []).map((p) => [p.id, p.name]));
  const fleet = overview?.fleet_kpis;

  const filteredAssets = plantIdFilter
    ? (assets ?? []).filter((a) => a.plant_id === plantIdFilter)
    : (assets ?? []);
  const activePlantName = plantIdFilter ? plantMap.get(plantIdFilter) : null;

  const exportCSV = () => {
    const headers = ["ID", "Name", "Type", "Model", "Plant", "Health (%)", "Status"];
    const rows = filteredAssets.map((a) => [
      a.id,
      `"${a.name}"`,
      a.asset_type,
      a.model_number ?? "",
      plantMap.get(a.plant_id) ?? `Plant #${a.plant_id}`,
      a.health_score.toFixed(1),
      a.status,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href     = url;
    link.download = `assets${plantIdFilter ? `_plant${plantIdFilter}` : ""}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const columns: Column<Asset>[] = [
    { key: "id", label: "ID", sortable: true, render: (r) => <span className="font-mono text-nexus-muted">#{r.id}</span> },
    {
      key: "name", label: "Name", sortable: true,
      render: (r) => (
        <Link href={`/assets/${r.id}`} className="font-medium text-nexus-text hover:text-nexus-accent transition-colors flex items-center gap-1 group">
          {r.name}
          <ChevronRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
        </Link>
      ),
    },
    { key: "asset_type", label: "Type", sortable: true, render: (r) => <span className="text-nexus-muted uppercase text-xs tracking-wider">{r.asset_type}</span> },
    { key: "model_number", label: "Model", render: (r) => <span className="font-mono text-xs">{r.model_number ?? "—"}</span> },
    { key: "plant_id", label: "Plant", render: (r) => <span className="text-xs">{plantMap.get(r.plant_id) ?? `#${r.plant_id}`}</span> },
    {
      key: "health_score",
      label: "Health",
      sortable: true,
      render: (r) => (
        <div className="flex items-center gap-2 min-w-[120px]">
          <div className="flex-1 h-1.5 rounded-full bg-nexus-border overflow-hidden">
            <div
              className="h-full transition-all"
              style={{
                width: `${r.health_score}%`,
                background: r.health_score >= 85 ? "#f59e0b" : r.health_score >= 60 ? "#f97316" : "#ef4444",
              }}
            />
          </div>
          <span className="font-mono text-xs w-12 text-right">{r.health_score.toFixed(1)}%</span>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (r) => (
        <Badge variant={r.status === "operational" ? "operational" : r.status === "degraded" ? "degraded" : "fault"}>
          {r.status.toUpperCase()}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-nexus-text">Assets</h1>
          <p className="text-sm text-nexus-muted mt-0.5">
            Equipment registry with real-time health monitoring
          </p>
        </div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {plantIdFilter && (
            <>
              <div className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-full border border-nexus-accent/40 bg-nexus-accent/10 text-nexus-accent">
                <Building2 className="w-3 h-3" />
                {activePlantName ?? `Plant #${plantIdFilter}`}
              </div>
              <button
                onClick={() => router.push("/assets")}
                className="flex items-center gap-1 text-xs font-mono px-2 py-1.5 rounded-full border border-nexus-border hover:border-nexus-danger/50 hover:text-nexus-danger text-nexus-muted transition-colors"
              >
                <X className="w-3 h-3" />
                Clear
              </button>
            </>
          )}
          <button
            onClick={exportCSV}
            disabled={filteredAssets.length === 0}
            className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-full border border-nexus-border hover:border-nexus-accent/50 hover:text-nexus-accent text-nexus-muted transition-colors disabled:opacity-40"
          >
            <Download className="w-3 h-3" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Fleet OEE / Reliability KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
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

      {/* Health rings overview */}
      <Panel title="Health Overview">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-0">
          {filteredAssets.slice(0, 16).map((a) => (
            <HealthRing key={a.id} value={a.health_score} label={a.name} sublabel={a.asset_type} size={96} />
          ))}
        </div>
      </Panel>

      {/* Table */}
      <Panel title={`${activePlantName ? `${activePlantName} — ` : ""}All Assets (${filteredAssets.length})`}>
        <DataTable
          columns={columns}
          rows={filteredAssets}
          rowKey={(a) => a.id}
          filterPlaceholder="Search assets..."
          exportName="assets"
        />
      </Panel>
    </div>
  );
}

export default function AssetsPage() {
  return (
    <Suspense fallback={<div className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-64" /></div>}>
      <AssetsPageInner />
    </Suspense>
  );
}
