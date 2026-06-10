"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BarChart2,
  Clock,
  Cpu,
  MapPin,
  Signal,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import Link from "next/link";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type PlantSummary } from "@/lib/api/client";
import { cn } from "@/lib/utils";

const PLANT_COLORS = ["#f59e0b", "#FF9E1B", "#3b82f6", "#a855f7", "#ef4444"];

export default function PlantComparisonPage() {
  const { data: plants } = useQuery({
    queryKey: ["plants"],
    queryFn: async () => (await nexusApi.plants.list()).data ?? [],
  });

  // useQueries is the correct hook for dynamic parallel queries
  const summaryResults = useQueries({
    queries: (plants ?? []).map((p) => ({
      queryKey: ["plant-summary", p.id],
      queryFn: async () => (await nexusApi.plants.summary(p.id)).data ?? null,
      enabled: !!plants && plants.length > 0,
      refetchInterval: 60_000,
    })),
  });

  const loaded = summaryResults
    .filter((r) => r.data != null)
    .map((r) => r.data as PlantSummary);

  const loading = summaryResults.some((r) => r.isLoading);

  // Radar chart: normalised KPI scores per plant
  const radarDimensions = [
    { metric: "OEE",         kpiKey: "avg_oee_pct"          },
    { metric: "Avail",       kpiKey: "avg_availability_pct" },
    { metric: "Performance", kpiKey: "avg_performance_pct"  },
    { metric: "Quality",     kpiKey: "avg_quality_pct"      },
    { metric: "Health",      kpiKey: "_health"              },
  ];

  const radarData = radarDimensions.map(({ metric, kpiKey }) => {
    const entry: Record<string, string | number> = { metric };
    loaded.forEach((s) => {
      const val =
        kpiKey === "_health"
          ? s.avg_health
          : (s.kpis?.[kpiKey as keyof NonNullable<typeof s.kpis>] as number) ?? 0;
      entry[s.plant_name] = typeof val === "number" ? Math.round(val) : 0;
    });
    return entry;
  });

  // Alert bar data
  const alertBarData = loaded.map((s) => ({
    plant: s.plant_name.length > 10 ? s.plant_name.slice(0, 10) : s.plant_name,
    open:  s.open_alerts,
    week:  s.alerts_7d,
  }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-nexus-text">Plant Comparison</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          Side-by-side KPI benchmarking across all facilities
        </p>
      </div>

      {loading && loaded.length === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map((i) => <Skeleton key={i} className="h-56" />)}
        </div>
      )}

      {/* Per-plant KPI cards */}
      {loaded.length > 0 && (
        <div
          className={cn(
            "grid gap-4",
            loaded.length === 1 ? "grid-cols-1 max-w-sm" :
            loaded.length === 2 ? "grid-cols-2" :
            loaded.length === 3 ? "grid-cols-3" : "grid-cols-4"
          )}
        >
          {loaded.map((s, idx) => (
            <Link key={s.plant_id} href={`/assets?plant_id=${s.plant_id}`} className="block group">
              <PlantCard
                summary={s}
                color={PLANT_COLORS[idx % PLANT_COLORS.length]}
              />
            </Link>
          ))}
        </div>
      )}

      {/* Charts (only when 2+ plants) */}
      {loaded.length >= 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Radar: KPI profile */}
          <Panel title="KPI Profile — Radar">
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#1f2937" />
                  <PolarAngleAxis
                    dataKey="metric"
                    tick={{ fill: "#6b7280", fontSize: 9, fontFamily: "JetBrains Mono" }}
                  />
                  {loaded.map((s, i) => (
                    <Radar
                      key={s.plant_id}
                      name={s.plant_name}
                      dataKey={s.plant_name}
                      stroke={PLANT_COLORS[i % PLANT_COLORS.length]}
                      fill={PLANT_COLORS[i % PLANT_COLORS.length]}
                      fillOpacity={0.08}
                      strokeWidth={2}
                    />
                  ))}
                  <Tooltip
                    contentStyle={{
                      background: "#171717",
                      border: "1px solid #1f2937",
                      fontFamily: "JetBrains Mono",
                      fontSize: "10px",
                    }}
                    formatter={(v: number) => [`${v}%`]}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center gap-4 justify-center mt-1 flex-wrap">
              {loaded.map((s, i) => (
                <div key={s.plant_id} className="flex items-center gap-1.5">
                  <div className="w-4 h-0.5 rounded" style={{ background: PLANT_COLORS[i % PLANT_COLORS.length] }} />
                  <span className="text-[10px] font-mono text-nexus-muted">{s.plant_name}</span>
                </div>
              ))}
            </div>
          </Panel>

          {/* Bar chart: alert volume */}
          <Panel title="Alert Volume (7-day window)">
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={alertBarData} barCategoryGap="35%">
                  <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
                  <Tooltip
                    contentStyle={{
                      background: "#171717",
                      border: "1px solid #1f2937",
                      fontFamily: "JetBrains Mono",
                      fontSize: "10px",
                    }}
                  />
                  <Bar dataKey="week" name="7d Total" fill="#1f2937" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="open" name="Open" radius={[2, 2, 0, 0]}>
                    {alertBarData.map((_, i) => (
                      <Cell key={i} fill={PLANT_COLORS[i % PLANT_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      )}

      {/* Asset health breakdown */}
      {loaded.length > 0 && (
        <div
          className={cn(
            "grid gap-4",
            loaded.length === 1 ? "grid-cols-1 max-w-md" : "grid-cols-2"
          )}
        >
          {loaded.map((s, idx) => (
            <Panel
              key={s.plant_id}
              title={`${s.plant_name} — Asset Health`}
              action={
                <span className="text-[10px] font-mono text-nexus-muted">
                  {s.asset_count} assets · {s.sensor_count} sensors
                </span>
              }
            >
              <div className="space-y-0.5 max-h-[220px] overflow-y-auto">
                {s.assets.map((a) => (
                  <Link
                    key={a.id}
                    href={`/assets/${a.id}`}
                    className="flex items-center gap-2 py-0.5 rounded hover:bg-nexus-border/30 px-1 transition-colors group"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="font-mono text-[10px] text-nexus-muted w-5 text-right shrink-0">
                      #{a.id}
                    </span>
                    <span className="text-xs text-nexus-text truncate flex-1 font-mono group-hover:text-nexus-accent transition-colors">
                      {a.name}
                    </span>
                    <div className="w-20 h-1.5 rounded-full bg-nexus-border overflow-hidden shrink-0">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${a.health_score}%`,
                          background:
                            a.health_score >= 85
                              ? PLANT_COLORS[idx % PLANT_COLORS.length]
                              : a.health_score >= 60
                              ? "#f59e0b"
                              : "#ef4444",
                        }}
                      />
                    </div>
                    <span
                      className="text-[10px] font-mono w-9 text-right tabular-nums shrink-0"
                      style={{
                        color:
                          a.health_score >= 85
                            ? PLANT_COLORS[idx % PLANT_COLORS.length]
                            : a.health_score >= 60
                            ? "#f59e0b"
                            : "#ef4444",
                      }}
                    >
                      {a.health_score.toFixed(0)}%
                    </span>
                  </Link>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Per-plant KPI card ────────────────────────────────────────────────────────

function PlantCard({ summary: s, color }: { summary: PlantSummary; color: string }) {
  const kpi = s.kpis;
  return (
    <div
      className="bg-nexus-panel rounded-lg overflow-hidden shadow-panel border border-nexus-border transition-all duration-200 group-hover:border-nexus-accent/40 group-hover:-translate-y-0.5 group-hover:shadow-lg"
      style={{ borderTopColor: color, borderTopWidth: 3 }}
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-nexus-border">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-mono font-bold text-sm leading-tight" style={{ color }}>
              {s.plant_name}
            </div>
            <div className="text-[9px] font-mono text-nexus-muted uppercase tracking-widest mt-0.5">
              {s.industry_type}
            </div>
          </div>
          {s.location && (
            <div className="flex items-center gap-1 text-[9px] font-mono text-nexus-muted shrink-0">
              <MapPin className="w-2.5 h-2.5" />
              {s.location}
            </div>
          )}
        </div>
      </div>

      <div className="p-3 space-y-2.5">
        {/* Count row */}
        <div className="grid grid-cols-3 gap-1.5">
          <StatBox icon={<Cpu className="w-3 h-3" />}           label="Assets"  value={String(s.asset_count)}  color={color} />
          <StatBox icon={<Signal className="w-3 h-3" />}        label="Sensors" value={String(s.sensor_count)} color="#00E5FF" />
          <StatBox icon={<AlertTriangle className="w-3 h-3" />} label="Alerts"  value={String(s.open_alerts)}  color={s.open_alerts > 0 ? "#ef4444" : "#f59e0b"} />
        </div>

        {/* Health bar */}
        <div>
          <div className="flex items-center justify-between text-[9px] font-mono mb-1">
            <span className="text-nexus-muted uppercase tracking-wider">Avg Health</span>
            <span style={{ color }}>{s.avg_health.toFixed(1)}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-nexus-border overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${s.avg_health}%`, background: color }}
            />
          </div>
        </div>

        {/* KPI grid */}
        {kpi && (
          <div className="grid grid-cols-2 gap-1">
            <KpiRow icon={<BarChart2 className="w-3 h-3" />}  label="OEE"   value={`${kpi.avg_oee_pct.toFixed(1)}%`}         color={kpi.avg_oee_pct >= 75 ? color : "#f59e0b"} />
            <KpiRow icon={<Zap className="w-3 h-3" />}        label="Avail" value={`${kpi.avg_availability_pct.toFixed(1)}%`} color={kpi.avg_availability_pct >= 90 ? color : "#f59e0b"} />
            <KpiRow icon={<Clock className="w-3 h-3" />}      label="MTBF"  value={kpi.avg_mtbf_hours != null ? `${kpi.avg_mtbf_hours.toFixed(0)}h` : "—"} color={color} />
            <KpiRow icon={<Activity className="w-3 h-3" />}   label="MTTR"  value={kpi.avg_mttr_hours != null ? `${kpi.avg_mttr_hours.toFixed(1)}h` : "—"} color="#FF9E1B" />
          </div>
        )}

        {kpi && (
          <div className="flex items-center justify-between text-[9px] font-mono border-t border-nexus-border/50 pt-1.5 text-nexus-muted">
            <span>Downtime 90d</span>
            <span className="text-nexus-danger font-semibold">{kpi.total_downtime_hours.toFixed(1)}h</span>
          </div>
        )}
      </div>
    </div>
  );
}

function StatBox({
  icon, label, value, color,
}: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <div className="bg-nexus-bg/60 rounded border border-nexus-border/50 px-2 py-1.5">
      <div className="flex items-center gap-1 text-[8px] font-mono text-nexus-muted mb-0.5">
        {icon}
        <span className="uppercase tracking-wider">{label}</span>
      </div>
      <span className="font-mono font-bold text-sm tabular-nums" style={{ color }}>{value}</span>
    </div>
  );
}

function KpiRow({
  icon, label, value, color,
}: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <div className="flex items-center justify-between bg-nexus-bg/30 rounded px-1.5 py-1 border border-nexus-border/40">
      <div className="flex items-center gap-1 text-[9px] font-mono text-nexus-muted">
        {icon}
        <span className="uppercase tracking-wider">{label}</span>
      </div>
      <span className="text-[11px] font-mono font-bold tabular-nums" style={{ color }}>{value}</span>
    </div>
  );
}
