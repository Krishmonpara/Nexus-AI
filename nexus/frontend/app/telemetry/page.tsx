"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Download, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type Asset, type Plant, type Sensor, type SensorQualityData } from "@/lib/api/client";
import { cn, formatNumber } from "@/lib/utils";

const COLORS = ["#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ef4444"];
const RANGES = [
  { label: "1h", minutes: 60 },
  { label: "6h", minutes: 360 },
  { label: "24h", minutes: 1440 },
  { label: "7d", minutes: 10080 },
];

export default function TelemetryExplorerPage() {
  const [selectedPlant, setSelectedPlant] = useState<number | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<number | null>(null);
  const [selectedSensors, setSelectedSensors] = useState<number[]>([]);
  const [rangeMinutes, setRangeMinutes] = useState(60);

  const { data: plants } = useQuery({
    queryKey: ["plants"],
    queryFn: async () => (await nexusApi.plants.list()).data ?? [],
  });

  const { data: assets } = useQuery({
    queryKey: ["assets"],
    queryFn: async () => (await nexusApi.assets.list()).data ?? [],
  });

  const { data: sensorsByAsset, isLoading: sensorsLoading } = useQuery({
    queryKey: ["sensors-by-asset", selectedAsset],
    enabled: !!selectedAsset,
    queryFn: async () => {
      if (!selectedAsset) return [] as Sensor[];
      const r = await nexusApi.assets.sensors(selectedAsset);
      return r.data ?? [];
    },
  });

  useEffect(() => {
    if (plants && plants.length > 0 && !selectedPlant) {
      setSelectedPlant(plants[0].id);
    }
  }, [plants, selectedPlant]);

  useEffect(() => {
    // Auto-select first asset of first plant, first sensor
    if (assets && assets.length > 0 && !selectedAsset) {
      setSelectedAsset(assets[0].id);
    }
  }, [assets, selectedAsset]);

  useEffect(() => {
    if (sensorsByAsset && sensorsByAsset.length > 0 && selectedSensors.length === 0) {
      setSelectedSensors([sensorsByAsset[0].id]);
    }
  }, [sensorsByAsset, selectedSensors.length]);

  const toggleSensor = (id: number) => {
    setSelectedSensors((prev) => {
      if (prev.includes(id)) return prev.filter((s) => s !== id);
      if (prev.length >= 5) {
        toast.warning("Maximum 5 channels can be overlaid");
        return prev;
      }
      return [...prev, id];
    });
  };

  // Query telemetry for all selected sensors
  const { data: seriesData, isLoading: seriesLoading } = useQuery({
    queryKey: ["telemetry-multi", selectedSensors, rangeMinutes],
    enabled: selectedSensors.length > 0,
    queryFn: async () => {
      const now = new Date();
      const from = new Date(now.getTime() - rangeMinutes * 60_000);
      const results = await Promise.all(
        selectedSensors.map((sid) => nexusApi.telemetry.query(sid, from, now, rangeMinutes > 1440 ? "1h" : "1m"))
      );
      return results.map((r) => r.data);
    },
    refetchInterval: rangeMinutes <= 60 ? 15_000 : false,
  });

  const { data: statsData } = useQuery({
    queryKey: ["telemetry-stats-multi", selectedSensors, rangeMinutes],
    enabled: selectedSensors.length > 0,
    queryFn: async () => {
      const now = new Date();
      const from = new Date(now.getTime() - rangeMinutes * 60_000);
      const results = await Promise.all(
        selectedSensors.map((sid) => nexusApi.telemetry.stats(sid, from, now))
      );
      return results.map((r) => r.data);
    },
  });

  // Quality snapshots + forecast for the primary selected sensor only
  const primarySensor = selectedSensors[0] ?? null;
  const primaryAsset  = selectedAsset;

  const { data: qualityData } = useQuery({
    queryKey: ["sensor-quality", primarySensor],
    enabled: !!primarySensor,
    queryFn: async () => {
      if (!primarySensor) return null as SensorQualityData | null;
      return (await nexusApi.telemetry.quality(primarySensor)).data ?? null;
    },
    refetchInterval: 5 * 60_000, // match beat cadence
  });

  const { data: forecastData, isLoading: forecastLoading } = useQuery({
    queryKey: ["sensor-forecast", primaryAsset, primarySensor],
    enabled: !!primarySensor && !!primaryAsset,
    queryFn: async () => {
      if (!primarySensor || !primaryAsset) return null;
      return (await nexusApi.forecast.get(primaryAsset, primarySensor, 12)).data ?? null;
    },
    refetchInterval: 15 * 60_000,
    retry: false,
  });

  const chartSeries = useMemo(() => {
    if (!seriesData || !sensorsByAsset) return [];
    return seriesData.map((sd, i) => {
      const sensor = sensorsByAsset.find((s) => s.id === selectedSensors[i]);
      return {
        name: `${sensor?.name ?? "Sensor"} (${sensor?.unit ?? ""})`,
        color: COLORS[i % COLORS.length],
        data: sd?.points ?? [],
      };
    });
  }, [seriesData, sensorsByAsset, selectedSensors]);

  const exportCsv = () => {
    if (!chartSeries.length) return;
    const header = ["timestamp", ...chartSeries.map((s) => s.name)].join(",");
    const tMap = new Map<string, Record<string, number>>();
    chartSeries.forEach((s, i) => {
      s.data.forEach((p) => {
        const existing = tMap.get(String(p.t)) ?? ({} as Record<string, number>);
        existing[`col${i}`] = p.v;
        tMap.set(String(p.t), existing);
      });
    });
    const rows = Array.from(tMap.entries()).sort(([a], [b]) => a.localeCompare(b));
    const body = rows
      .map(([t, vals]) => [t, ...chartSeries.map((_, i) => vals[`col${i}`] ?? "")].join(","))
      .join("\n");
    const blob = new Blob([header + "\n" + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `telemetry_export_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported telemetry to CSV");
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-nexus-text">Telemetry Explorer</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          Multi-channel time-series signal analysis
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr_280px] gap-4">
        {/* Sensor tree */}
        <Panel title="Sensor Tree" bodyClassName="p-2">
          <div className="space-y-1 max-h-[680px] overflow-y-auto">
            {plants?.map((plant) => (
              <PlantNode
                key={plant.id}
                plant={plant}
                assets={(assets ?? []).filter((a) => a.plant_id === plant.id)}
                sensorsByAsset={sensorsByAsset ?? []}
                sensorsLoading={sensorsLoading}
                selectedAsset={selectedAsset}
                setSelectedAsset={setSelectedAsset}
                selectedSensors={selectedSensors}
                toggleSensor={toggleSensor}
              />
            ))}
          </div>
        </Panel>

        {/* Main chart */}
        <Panel
          title="Signal Viewer"
          action={
            <div className="flex items-center gap-2">
              <div className="flex items-center border border-nexus-border rounded-md overflow-hidden">
                {RANGES.map((r) => (
                  <button
                    key={r.label}
                    className={cn(
                      "px-3 py-1 text-xs font-mono transition-colors",
                      rangeMinutes === r.minutes
                        ? "bg-nexus-accent text-nexus-bg"
                        : "text-nexus-muted hover:text-nexus-text hover:bg-nexus-border"
                    )}
                    onClick={() => setRangeMinutes(r.minutes)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <button className="btn btn-secondary" onClick={exportCsv}>
                <Download className="w-4 h-4" />
                CSV
              </button>
            </div>
          }
        >
          {seriesLoading ? (
            <Skeleton className="h-[380px]" />
          ) : selectedSensors.length === 0 ? (
            <div className="h-[380px] flex items-center justify-center text-nexus-muted text-sm">
              Select one or more sensors from the tree to begin
            </div>
          ) : (
            <TimeSeriesChart series={chartSeries} height={380} />
          )}
        </Panel>

        {/* Right: metadata + stats */}
        <div className="space-y-4">
          <Panel title="Selected Channels">
            <div className="space-y-2">
              {selectedSensors.length === 0 && (
                <div className="text-xs text-nexus-muted">None selected</div>
              )}
              {selectedSensors.map((sid, i) => {
                const sensor = sensorsByAsset?.find((s) => s.id === sid);
                return (
                  <div key={sid} className="flex items-center gap-2 text-xs">
                    <div className="w-3 h-3 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="font-mono text-nexus-text truncate flex-1">
                      {sensor?.name ?? `Sensor ${sid}`}
                    </span>
                    <span className="text-nexus-muted font-mono">{sensor?.unit}</span>
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* Data Quality panel — only shown when a sensor is selected */}
          {primarySensor && (
            <Panel title="Data Quality">
              {qualityData?.overall_score != null ? (
                <div className="space-y-2 text-xs font-mono">
                  {/* Overall score bar */}
                  <div>
                    <div className="flex justify-between mb-0.5">
                      <span className="text-nexus-muted">Overall</span>
                      <span
                        style={{
                          color:
                            qualityData.overall_score >= 80
                              ? "#22c55e"
                              : qualityData.overall_score >= 50
                              ? "#f59e0b"
                              : "#ef4444",
                        }}
                      >
                        {qualityData.overall_score.toFixed(1)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-nexus-border overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${qualityData.overall_score}%`,
                          background:
                            qualityData.overall_score >= 80
                              ? "#22c55e"
                              : qualityData.overall_score >= 50
                              ? "#f59e0b"
                              : "#ef4444",
                        }}
                      />
                    </div>
                  </div>
                  <StatPair
                    label="completeness"
                    value={qualityData.completeness != null ? `${(qualityData.completeness * 100).toFixed(1)}%` : "—"}
                  />
                  <StatPair
                    label="freshness"
                    value={
                      qualityData.freshness_seconds != null
                        ? qualityData.freshness_seconds < 120
                          ? `${qualityData.freshness_seconds.toFixed(0)}s`
                          : `${(qualityData.freshness_seconds / 60).toFixed(1)}m`
                        : "—"
                    }
                    accent={
                      qualityData.freshness_seconds != null &&
                      qualityData.freshness_seconds < 120
                    }
                  />
                  <StatPair
                    label="noise rate"
                    value={
                      qualityData.noise_rate != null
                        ? `${(qualityData.noise_rate * 100).toFixed(1)}%`
                        : "—"
                    }
                  />
                  <StatPair
                    label="samples"
                    value={qualityData.sample_count != null ? formatNumber(qualityData.sample_count, 0) : "—"}
                  />
                </div>
              ) : (
                <div className="text-xs text-nexus-muted">
                  Pending first quality run (every 5 min)
                </div>
              )}
            </Panel>
          )}

          {/* 12-hour Holt's forecast panel */}
          {primarySensor && (
            <Panel
              title="12h Forecast"
              action={
                forecastData && (
                  <div className="flex items-center gap-1 text-[10px] font-mono">
                    {forecastData.trend_direction === "up" ? (
                      <TrendingUp className="w-3 h-3 text-nexus-accent" />
                    ) : forecastData.trend_direction === "down" ? (
                      <TrendingDown className="w-3 h-3 text-red-400" />
                    ) : (
                      <Minus className="w-3 h-3 text-nexus-muted" />
                    )}
                    <span
                      className={
                        forecastData.trend_direction === "up"
                          ? "text-nexus-accent"
                          : forecastData.trend_direction === "down"
                          ? "text-red-400"
                          : "text-nexus-muted"
                      }
                    >
                      {forecastData.trend_direction}
                    </span>
                  </div>
                )
              }
            >
              {forecastLoading ? (
                <Skeleton className="h-[160px]" />
              ) : !forecastData ? (
                <div className="text-xs text-nexus-muted text-center py-6">
                  Insufficient data (need ≥ 4 telemetry buckets)
                </div>
              ) : (
                <ForecastMiniChart forecastData={forecastData} />
              )}
            </Panel>
          )}

          <Panel title="Rolling Statistics">
            {statsData && statsData.length > 0 ? (
              <div className="space-y-3">
                {statsData.map((s, i) => {
                  if (!s) return null;
                  const sensor = sensorsByAsset?.find((se) => se.id === selectedSensors[i]);
                  return (
                    <div key={i} className="text-xs font-mono border-b border-nexus-border/50 pb-2 last:border-b-0">
                      <div className="text-nexus-muted mb-1">{sensor?.name}</div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                        <StatPair label="last" value={formatNumber(s.last_value)} accent />
                        <StatPair label="μ" value={formatNumber(s.mean)} />
                        <StatPair label="σ" value={formatNumber(s.std)} />
                        <StatPair label="n" value={formatNumber(s.sample_count, 0)} />
                        <StatPair label="min" value={formatNumber(s.min)} />
                        <StatPair label="max" value={formatNumber(s.max)} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-nexus-muted">No data</div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function ForecastMiniChart({ forecastData }: { forecastData: import("@/lib/api/client").ForecastResult }) {
  // Combine last 12 history points + all forecast points for a single chart
  const historyPoints = forecastData.history.slice(-12).map((p: { t: string; v: number }) => ({
    t: new Date(p.t).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
    actual: p.v,
    yhat: null as number | null,
    yhat_lo: null as number | null,
    yhat_hi: null as number | null,
    isForecast: false,
  }));

  const forecastPoints = forecastData.forecast.map((p: { t: string; yhat: number; yhat_lo: number; yhat_hi: number }) => ({
    t: new Date(p.t).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
    actual: null as number | null,
    yhat: p.yhat,
    yhat_lo: p.yhat_lo,
    yhat_hi: p.yhat_hi,
    isForecast: true,
  }));

  const chartData = [...historyPoints, ...forecastPoints];
  const splitIdx = historyPoints.length;

  return (
    <div className="h-[160px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ left: 0, right: 4, top: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="bandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.15} />
              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
          <XAxis dataKey="t" stroke="#6b7280" fontSize={9} interval="preserveStartEnd" />
          <YAxis stroke="#6b7280" fontSize={9} width={36} tickFormatter={(v) => v?.toFixed(1)} />
          <Tooltip
            contentStyle={{
              background: "#171717",
              border: "1px solid #404040",
              fontFamily: "JetBrains Mono",
              fontSize: "10px",
            }}
          />
          {/* Confidence band */}
          <Area
            type="monotone"
            dataKey="yhat_hi"
            stroke="none"
            fill="url(#bandGrad)"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="yhat_lo"
            stroke="none"
            fill="#060621"
            isAnimationActive={false}
          />
          {/* Actual history */}
          <Area
            type="monotone"
            dataKey="actual"
            stroke="#f59e0b"
            strokeWidth={1.5}
            fill="none"
            dot={false}
            isAnimationActive={false}
          />
          {/* Forecast line */}
          <Area
            type="monotone"
            dataKey="yhat"
            stroke="#f59e0b"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            fill="none"
            dot={false}
            isAnimationActive={false}
          />
          {/* Divider between history and forecast */}
          <ReferenceLine x={chartData[splitIdx - 1]?.t} stroke="#6b7280" strokeDasharray="2 2" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function StatPair({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-nexus-muted">{label}</span>
      <span className={accent ? "text-nexus-accent" : "text-nexus-text"}>{value}</span>
    </div>
  );
}

function PlantNode({
  plant,
  assets,
  sensorsByAsset,
  sensorsLoading,
  selectedAsset,
  setSelectedAsset,
  selectedSensors,
  toggleSensor,
}: {
  plant: Plant;
  assets: Asset[];
  sensorsByAsset: Sensor[];
  sensorsLoading: boolean;
  selectedAsset: number | null;
  setSelectedAsset: (id: number) => void;
  selectedSensors: number[];
  toggleSensor: (id: number) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div>
      <button
        className="flex items-center gap-1 px-2 py-1 w-full text-left text-xs font-semibold text-nexus-text hover:bg-nexus-border/30 rounded"
        onClick={() => setOpen(!open)}
      >
        {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        <span>{plant.name}</span>
        <span className="ml-auto text-[9px] font-normal text-nexus-muted">{assets.length}</span>
      </button>
      {open && (
        <div className="ml-3 border-l border-nexus-border/50 pl-1 space-y-0.5">
          {assets.length === 0 && (
            <div className="px-2 py-1 text-[10px] font-mono text-nexus-muted italic">No assets</div>
          )}
          {assets.map((a) => (
            <div key={a.id}>
              <button
                className={cn(
                  "flex items-center gap-1 px-2 py-1 w-full text-left text-[11px] rounded transition-colors",
                  selectedAsset === a.id
                    ? "bg-nexus-accent/10 text-nexus-accent"
                    : "text-nexus-muted hover:bg-nexus-border/30 hover:text-nexus-text"
                )}
                onClick={() => setSelectedAsset(a.id)}
              >
                <ChevronRight className={cn("w-2.5 h-2.5 transition-transform shrink-0", selectedAsset === a.id && "rotate-90")} />
                <span className="font-mono truncate">{a.name}</span>
              </button>
              {selectedAsset === a.id && (
                <div className="ml-4 border-l border-nexus-border/50 pl-1 space-y-0.5">
                  {sensorsLoading ? (
                    <div className="px-2 py-1 text-[10px] font-mono text-nexus-muted flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-nexus-accent animate-pulse_dot" />
                      Loading sensors…
                    </div>
                  ) : sensorsByAsset.length === 0 ? (
                    <div className="px-2 py-1 text-[10px] font-mono text-nexus-muted italic">No sensors</div>
                  ) : (
                    sensorsByAsset.map((s) => (
                      <button
                        key={s.id}
                        className={cn(
                          "flex items-center gap-2 px-2 py-1 w-full text-left text-[11px] rounded font-mono transition-colors",
                          selectedSensors.includes(s.id)
                            ? "text-nexus-accent bg-nexus-accent/5"
                            : "text-nexus-muted hover:text-nexus-text hover:bg-nexus-border/30"
                        )}
                        onClick={() => toggleSensor(s.id)}
                      >
                        <span
                          className={cn(
                            "w-2 h-2 rounded-sm border shrink-0",
                            selectedSensors.includes(s.id)
                              ? "bg-nexus-accent border-nexus-accent"
                              : "border-nexus-muted"
                          )}
                        />
                        <span className="truncate">{s.name}</span>
                        {s.unit && (
                          <span className="ml-auto text-[9px] text-nexus-muted shrink-0">{s.unit}</span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
