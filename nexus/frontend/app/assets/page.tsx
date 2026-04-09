"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/Badge";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { HealthRing } from "@/components/charts/HealthRing";
import { Panel } from "@/components/ui/Panel";
import { nexusApi, type Asset } from "@/lib/api/client";

export default function AssetsPage() {
  const { data: assets } = useQuery({
    queryKey: ["assets"],
    queryFn: async () => (await nexusApi.assets.list()).data ?? [],
    refetchInterval: 30_000,
  });

  const { data: plants } = useQuery({
    queryKey: ["plants"],
    queryFn: async () => (await nexusApi.plants.list()).data ?? [],
  });

  const plantMap = new Map((plants ?? []).map((p) => [p.id, p.name]));

  const columns: Column<Asset>[] = [
    { key: "id", label: "ID", sortable: true, render: (r) => <span className="font-mono text-nexus-muted">#{r.id}</span> },
    { key: "name", label: "Name", sortable: true, render: (r) => <span className="font-medium">{r.name}</span> },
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
                background: r.health_score >= 85 ? "#00d4aa" : r.health_score >= 60 ? "#f59e0b" : "#ef4444",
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
      <div>
        <h1 className="text-2xl font-bold text-nexus-text">Assets</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          Equipment registry with real-time health monitoring
        </p>
      </div>

      {/* Health rings overview */}
      <Panel title="Health Overview">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-0">
          {(assets ?? []).slice(0, 16).map((a) => (
            <HealthRing key={a.id} value={a.health_score} label={a.name} sublabel={a.asset_type} size={96} />
          ))}
        </div>
      </Panel>

      {/* Table */}
      <Panel title={`All Assets (${assets?.length ?? 0})`}>
        <DataTable
          columns={columns}
          rows={assets ?? []}
          rowKey={(a) => a.id}
          filterPlaceholder="Search assets..."
          exportName="assets"
        />
      </Panel>
    </div>
  );
}
