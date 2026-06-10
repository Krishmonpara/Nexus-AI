"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart2,
  CheckCircle2,
  Cpu,
  Radio,
  RefreshCw,
  Signal,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type Alert, type Sensor, type TelemetryStats } from "@/lib/api/client";
import { cn, formatDateTime } from "@/lib/utils";

const SEV_COLORS: Record<string, string> = {
  P1: "#ef4444", P2: "#f97316", P3: "#f59e0b", P4: "#3b82f6",
};
const SENSOR_COLORS = ["#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ef4444"];

const RANGES = [
  { label: "1h", minutes: 60 },
  { label: "6h", minutes: 360 },
  { label: "24h", minutes: 1440 },
  { label: "7d", minutes: 10080 },
];

function healthColor(score: number) {
  if (score >= 85) return "#f59e0b";
  if (score >= 60) return "#f97316";
  return "#ef4444";
}

export default function AssetDetailPage() {
  const { id } = useParams<{ id: string }>();
  const assetId = Number(id);
  const validId = !isNaN(assetId) && assetId > 0;
  const qc = useQueryClient();
  const [selectedSensor, setSelectedSensor] = useState<number | null>(null);
  const [rangeMinutes, setRangeMinutes] = useState(60);

  // ── Data queries ────────────────────────────────────────────────────
  const { data: asset, isLoading: assetLoading } = useQuery({
    queryKey: ["asset-detail", assetId],
    queryFn: async () => (await nexusApi.assets.detail(assetId)).data ?? null,
    enabled: validId,
  });

  const { data: sensors, isLoading: sensorsLoading } = useQuery({
    queryKey: ["asset-sensors", assetId],
    queryFn: async () => {
      const res = await nexusApi.assets.sensors(assetId);
      const list = res.data ?? [];
      if (list.length > 0 && selectedSensor === null) {
        setSelectedSensor(list[0].id);
      }
      return list;
    },
    enabled: validId,
  });

  const { data: alerts, isLoading: alertsLoading } = useQuery({
    queryKey: ["asset-alerts", assetId],
    queryFn: async () => {
      const all = (await nexusApi.alerts.list({ status: "open" })).data ?? [];
      return all.filter((a) => a.asset_id === assetId);
    },
    refetchInterval: 15_000,
    enabled: validId,
  });

  const { data: kpis } = useQuery({
    queryKey: ["asset-kpis", assetId],
    queryFn: async () => (await nexusApi.assets_kpis.get(assetId)).data ?? null,
    enabled: validId,
  });

  const from = useMemo(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - rangeMinutes);
    return d;
  }, [rangeMinutes]);

  const { data: telemetry, isLoading: telLoading, refetch: refetchTel } = useQuery({
    queryKey: ["asset-telemetry", selectedSensor, rangeMinutes],
    queryFn: async () => {
      if (!selectedSensor) return null;
      const agg = rangeMinutes <= 60 ? "1m" : rangeMinutes <= 360 ? "5m" : rangeMinutes <= 1440 ? "15m" : "1h";
      return (await nexusApi.telemetry.query(selectedSensor, from, new Date(), agg)).data ?? null;
    },
    enabled: !!selectedSensor,
    refetchInterval: 30_000,
  });

  const { data: stats } = useQuery({
    queryKey: ["asset-tel-stats", selectedSensor, rangeMinutes],
    queryFn: async () => {
      if (!selectedSensor) return null;
      return (await nexusApi.telemetry.stats(selectedSensor, from, new Date())).data ?? null;
    },
    enabled: !!selectedSensor,
  });

  const resolveMutation = useMutation({
    mutationFn: (alertId: number) => nexusApi.alerts.resolve(alertId),
    onSuccess: () => {
      toast.success("Alert resolved");
      qc.invalidateQueries({ queryKey: ["asset-alerts", assetId] });
    },
  });

  // ── Chart data ───────────────────────────────────────────────────────
  const chartData = useMemo(() => {
    if (!telemetry?.points) return [];
    return telemetry.points.map((p) => ({
      t: new Date(p.t).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
      v: parseFloat(p.v.toFixed(3)),
    }));
  }, [telemetry]);

  const activeSensor = sensors?.find((s) => s.id === selectedSensor);

  // ── Loading state ────────────────────────────────────────────────────
  if (assetLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20" />)}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <AlertTriangle className="w-10 h-10 text-nexus-danger mb-3" />
        <div className="font-mono text-base text-nexus-text mb-1">Asset not found</div>
        <div className="font-mono text-xs text-nexus-muted mb-6">Asset #{assetId} does not exist</div>
        <Link href="/assets" className="btn btn-primary text-xs">← Back to Assets</Link>
      </div>
    );
  }

  const hColor = healthColor(asset.health_score);

  return (
    <div className="space-y-5">
      {/* ── Breadcrumb + header ──────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 text-[10px] font-mono text-nexus-muted mb-3">
          <Link href="/assets" className="hover:text-nexus-text transition-colors">Assets</Link>
          <span>/</span>
          <span className="text-nexus-text">{asset.name}</span>
        </div>

        <div className="flex items-start justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: `${hColor}18`, border: `1px solid ${hColor}35` }}
            >
              <Cpu className="w-5 h-5" style={{ color: hColor }} strokeWidth={1.8} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-mono font-bold text-nexus-text">{asset.name}</h1>
                <Badge
                  variant={
                    asset.status === "operational" ? "operational" :
                    asset.status === "degraded" ? "degraded" : "fault"
                  }
                >
                  {asset.status.toUpperCase()}
                </Badge>
              </div>
              <div className="text-xs font-mono text-nexus-muted mt-0.5">
                {asset.asset_type.toUpperCase()}
                {asset.model_number ? ` · ${asset.model_number}` : ""}
                {" · "}Asset #{asset.id}
              </div>
            </div>
          </div>

          <Link
            href="/assets"
            className="flex items-center gap-1.5 text-[10px] font-mono text-nexus-muted hover:text-nexus-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </Link>
        </div>
      </div>

      {/* ── KPI row ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Health score */}
        <div
          className="flex flex-col gap-2 px-4 py-3.5 rounded-xl relative overflow-hidden"
          style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          <div className="absolute top-0 right-0 w-16 h-16 pointer-events-none"
            style={{ background: `radial-gradient(circle, ${hColor}25 0%, transparent 65%)`, transform: "translate(30%, -30%)" }} />
          <div className="flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-widest text-white/35">
            <Activity className="w-3 h-3" />Health Score
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums" style={{ color: hColor }}>
            {asset.health_score.toFixed(1)}%
          </div>
          <div className="h-1 rounded-full bg-nexus-border overflow-hidden">
            <div className="h-full transition-all" style={{ width: `${asset.health_score}%`, background: hColor }} />
          </div>
        </div>

        {/* Active alerts */}
        <div
          className="flex flex-col gap-2 px-4 py-3.5 rounded-xl relative overflow-hidden"
          style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          <div className="flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-widest text-white/35">
            <AlertTriangle className="w-3 h-3" />Open Alerts
          </div>
          <div
            className="text-2xl font-mono font-bold tabular-nums"
            style={{ color: (alerts?.length ?? 0) > 0 ? "#ef4444" : "#f59e0b" }}
          >
            {alertsLoading ? "—" : (alerts?.length ?? 0)}
          </div>
          <div className="text-[10px] font-mono text-white/25">
            {alerts?.filter(a => a.severity === "P1").length ?? 0} P1 critical
          </div>
        </div>

        {/* OEE */}
        <div
          className="flex flex-col gap-2 px-4 py-3.5 rounded-xl"
          style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          <div className="flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-widest text-white/35">
            <BarChart2 className="w-3 h-3" />OEE
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-nexus-accent">
            {kpis?.oee_pct != null ? `${kpis.oee_pct.toFixed(1)}%` : "—"}
          </div>
          <div className="text-[10px] font-mono text-white/25">
            Avail · Perf · Quality
          </div>
        </div>

        {/* Sensor count */}
        <div
          className="flex flex-col gap-2 px-4 py-3.5 rounded-xl"
          style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          <div className="flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-widest text-white/35">
            <Signal className="w-3 h-3" />Sensors
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-[#3b82f6]">
            {sensorsLoading ? "—" : (sensors?.length ?? 0)}
          </div>
          <div className="text-[10px] font-mono text-white/25">
            {sensors?.filter(s => s.is_active).length ?? 0} active
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4">
        {/* ── Sensor list ───────────────────────────────────── */}
        <Panel title="Sensors">
          <div className="space-y-1">
            {sensorsLoading ? (
              [...Array(4)].map((_, i) => <Skeleton key={i} className="h-10" />)
            ) : sensors?.length === 0 ? (
              <div className="text-xs text-nexus-muted py-3 text-center">No sensors found</div>
            ) : (
              sensors?.map((s, i) => (
                <button
                  key={s.id}
                  onClick={() => setSelectedSensor(s.id)}
                  className={cn(
                    "w-full text-left px-3 py-2.5 rounded-lg border transition-all duration-150 cursor-pointer",
                    selectedSensor === s.id
                      ? "border-nexus-accent/40 bg-nexus-accent/8"
                      : "border-nexus-border/40 hover:bg-nexus-border/20"
                  )}
                >
                  <div className="flex items-center gap-2 mb-0.5">
                    <div
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: s.is_active ? SENSOR_COLORS[i % SENSOR_COLORS.length] : "#666" }}
                    />
                    <span className="font-mono text-xs text-nexus-text truncate">{s.name}</span>
                  </div>
                  <div className="pl-3.5 flex items-center justify-between">
                    <span className="text-[9px] font-mono text-nexus-muted uppercase tracking-wider">
                      {s.signal_type}
                    </span>
                    <span className="text-[9px] font-mono text-nexus-dim">{s.unit}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </Panel>

        {/* ── Telemetry chart ───────────────────────────────── */}
        <Panel
          title={`Telemetry${activeSensor ? ` · ${activeSensor.name}` : ""}`}
          action={
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-nexus-panel2 rounded-md p-0.5">
                {RANGES.map((r) => (
                  <button
                    key={r.label}
                    onClick={() => setRangeMinutes(r.minutes)}
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-mono transition-all cursor-pointer",
                      rangeMinutes === r.minutes
                        ? "bg-nexus-accent/20 text-nexus-accent"
                        : "text-nexus-muted hover:text-nexus-text"
                    )}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => refetchTel()}
                className="p-1 rounded text-nexus-muted hover:text-nexus-text transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          }
        >
          {/* Stats row */}
          {stats && (
            <div className="grid grid-cols-5 gap-2 mb-4 pb-4 border-b border-nexus-border/40">
              {[
                { label: "Mean", value: stats.mean.toFixed(2), unit: activeSensor?.unit },
                { label: "Std Dev", value: stats.std.toFixed(3) },
                { label: "Min", value: stats.min.toFixed(2) },
                { label: "Max", value: stats.max.toFixed(2) },
                { label: "Samples", value: String(stats.sample_count) },
              ].map((s) => (
                <div key={s.label}>
                  <div className="text-[9px] font-mono uppercase tracking-widest text-nexus-muted mb-0.5">{s.label}</div>
                  <div className="text-sm font-mono font-bold text-nexus-text tabular-nums">
                    {s.value}{s.unit ? <span className="text-[10px] text-nexus-muted ml-0.5">{s.unit}</span> : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Chart */}
          {telLoading ? (
            <Skeleton className="h-52" />
          ) : chartData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-nexus-muted text-xs font-mono">
              No data for selected range
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="telGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="2 4" />
                  <XAxis
                    dataKey="t"
                    stroke="rgba(255,255,255,0.15)"
                    tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9, fontFamily: "JetBrains Mono" }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    stroke="rgba(255,255,255,0.15)"
                    tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9, fontFamily: "JetBrains Mono" }}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#171717",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: 8,
                      fontFamily: "JetBrains Mono",
                      fontSize: 11,
                    }}
                    labelStyle={{ color: "rgba(255,255,255,0.5)" }}
                    itemStyle={{ color: "#f59e0b" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="v"
                    stroke="#f59e0b"
                    strokeWidth={1.5}
                    fill="url(#telGrad)"
                    dot={false}
                    activeDot={{ r: 3, fill: "#f59e0b" }}
                    name={activeSensor?.unit ?? "value"}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      {/* ── Active Alerts ────────────────────────────────────── */}
      <Panel
        title={`Active Alerts (${alerts?.length ?? 0})`}
        action={
          alerts && alerts.length > 0 ? (
            <Link href="/alerts" className="text-[10px] font-mono text-nexus-cyan hover:text-nexus-text transition-colors">
              View All →
            </Link>
          ) : null
        }
      >
        {alertsLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => <Skeleton key={i} className="h-12" />)}
          </div>
        ) : !alerts || alerts.length === 0 ? (
          <div className="flex items-center gap-2 py-4 justify-center text-xs font-mono text-nexus-accent">
            <CheckCircle2 className="w-4 h-4" />
            No open alerts — asset is nominal
          </div>
        ) : (
          <div className="space-y-1.5">
            {alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center gap-3 px-4 py-2.5 rounded-lg border text-xs font-mono"
                style={{
                  background: "rgba(255,255,255,0.02)",
                  borderColor: "rgba(255,255,255,0.06)",
                  borderLeft: `2px solid ${SEV_COLORS[a.severity] ?? "#6b7280"}`,
                }}
              >
                <span
                  className="text-[9px] px-1.5 py-0.5 rounded-full border shrink-0"
                  style={{
                    color: SEV_COLORS[a.severity],
                    borderColor: `${SEV_COLORS[a.severity]}40`,
                    backgroundColor: `${SEV_COLORS[a.severity]}12`,
                  }}
                >
                  {a.severity}
                </span>
                <span className="flex-1 text-nexus-text truncate">{a.title}</span>
                <span className="text-nexus-muted shrink-0 text-[10px]">{formatDateTime(a.created_at)}</span>
                <button
                  onClick={() => resolveMutation.mutate(a.id)}
                  disabled={resolveMutation.isPending}
                  className="shrink-0 text-[9px] px-2 py-0.5 rounded border font-mono transition-colors cursor-pointer hover:bg-nexus-accent/10 hover:border-nexus-accent/40 hover:text-nexus-accent"
                  style={{ borderColor: "rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.35)" }}
                >
                  Resolve
                </button>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* ── Sensor detail table ──────────────────────────────── */}
      <Panel title="Sensor Registry">
        {sensorsLoading ? (
          <Skeleton className="h-32" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-nexus-border/40">
                  {["ID", "Name", "Type", "Unit", "Rate (Hz)", "Range", "Status"].map((h) => (
                    <th key={h} className="text-left px-3 py-2 text-[9px] uppercase tracking-widest text-nexus-muted">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sensors?.map((s, i) => (
                  <tr
                    key={s.id}
                    className={cn(
                      "border-b border-nexus-border/20 transition-colors cursor-pointer",
                      selectedSensor === s.id ? "bg-nexus-accent/5" : "hover:bg-nexus-border/20"
                    )}
                    onClick={() => setSelectedSensor(s.id)}
                  >
                    <td className="px-3 py-2 text-nexus-muted">#{s.id}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <div
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ background: s.is_active ? SENSOR_COLORS[i % SENSOR_COLORS.length] : "#555" }}
                        />
                        <span className="text-nexus-text">{s.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-nexus-muted uppercase tracking-wider text-[9px]">
                      {s.signal_type}
                    </td>
                    <td className="px-3 py-2 text-nexus-muted">{s.unit}</td>
                    <td className="px-3 py-2 text-nexus-text tabular-nums">{s.sample_rate_hz}</td>
                    <td className="px-3 py-2 text-nexus-muted tabular-nums">
                      {s.min_val.toFixed(1)} – {s.max_val.toFixed(1)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded-full border"
                        style={
                          s.is_active
                            ? { color: "#22c55e", borderColor: "#22c55e40", background: "#22c55e12" }
                            : { color: "#666", borderColor: "#33333360", background: "transparent" }
                        }
                      >
                        {s.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
