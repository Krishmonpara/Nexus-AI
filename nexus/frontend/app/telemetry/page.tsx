"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type Asset, type Plant, type Sensor } from "@/lib/api/client";
import { cn, formatNumber } from "@/lib/utils";

const COLORS = ["#00d4aa", "#f59e0b", "#3b82f6", "#a855f7", "#ef4444"];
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

  const { data: sensorsByAsset } = useQuery({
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
  selectedAsset,
  setSelectedAsset,
  selectedSensors,
  toggleSensor,
}: {
  plant: Plant;
  assets: Asset[];
  sensorsByAsset: Sensor[];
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
      </button>
      {open && (
        <div className="ml-3 border-l border-nexus-border/50 pl-1 space-y-0.5">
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
                <span className="font-mono">{a.name}</span>
              </button>
              {selectedAsset === a.id && sensorsByAsset && (
                <div className="ml-4 border-l border-nexus-border/50 pl-1 space-y-0.5">
                  {sensorsByAsset.map((s) => (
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
                          "w-2 h-2 rounded-sm border",
                          selectedSensors.includes(s.id)
                            ? "bg-nexus-accent border-nexus-accent"
                            : "border-nexus-muted"
                        )}
                      />
                      {s.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
