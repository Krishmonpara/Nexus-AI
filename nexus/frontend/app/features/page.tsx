"use client";

import { useQuery } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi } from "@/lib/api/client";
import { cn, formatNumber } from "@/lib/utils";

const FEATURE_OPTIONS = [
  { key: "mean", label: "Mean" },
  { key: "std", label: "Std Dev" },
  { key: "rms", label: "RMS" },
  { key: "peak_to_peak", label: "Peak-to-Peak" },
  { key: "kurtosis", label: "Kurtosis" },
  { key: "skewness", label: "Skewness" },
  { key: "fft_top5", label: "FFT Top 5" },
  { key: "zero_crossing_rate", label: "Zero Crossing" },
  { key: "entropy", label: "Entropy" },
];

export default function FeaturesPage() {
  const [selectedAsset, setSelectedAsset] = useState<number | null>(null);
  const [selectedSensor, setSelectedSensor] = useState<number | null>(null);
  const [windowSize, setWindowSize] = useState(60);
  const [stepSize, setStepSize] = useState(30);
  const [features, setFeatures] = useState<string[]>(FEATURE_OPTIONS.map((f) => f.key));
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewRows, setPreviewRows] = useState<Record<string, number>[] | null>(null);
  const [activeFeatureSetId, setActiveFeatureSetId] = useState<number | null>(null);

  const { data: assets } = useQuery({
    queryKey: ["assets"],
    queryFn: async () => (await nexusApi.assets.list()).data ?? [],
  });

  const { data: sensors } = useQuery({
    queryKey: ["feature-sensors", selectedAsset],
    enabled: !!selectedAsset,
    queryFn: async () => (await nexusApi.assets.sensors(selectedAsset!)).data ?? [],
  });

  const { data: existingFeatureSets, refetch: refetchSets } = useQuery({
    queryKey: ["feature-sets", selectedSensor],
    enabled: !!selectedSensor,
    queryFn: async () => (await nexusApi.features.list(selectedSensor!)).data ?? [],
  });

  useEffect(() => {
    if (assets && !selectedAsset) setSelectedAsset(assets[0]?.id ?? null);
  }, [assets, selectedAsset]);

  useEffect(() => {
    if (sensors && sensors.length) setSelectedSensor(sensors[0].id);
  }, [sensors]);

  const toggleFeature = (key: string) => {
    setFeatures((prev) =>
      prev.includes(key) ? prev.filter((f) => f !== key) : [...prev, key]
    );
  };

  const generate = async () => {
    if (!selectedSensor) return;
    setGenerating(true);
    setProgress(0);

    // Simulate progress
    const timer = setInterval(() => {
      setProgress((p) => Math.min(p + 10, 95));
    }, 150);

    const res = await nexusApi.features.generate({
      sensor_id: selectedSensor,
      name: `features-${Date.now()}`,
      window_size: windowSize,
      step_size: stepSize,
      features,
    });

    clearInterval(timer);
    setProgress(100);
    setTimeout(() => {
      setGenerating(false);
      setProgress(0);
    }, 500);

    if (res.data) {
      toast.success(`Feature set created: ${res.data.feature_count} features`);
      setActiveFeatureSetId(res.data.id);
      refetchSets();
      const preview = await nexusApi.features.preview(res.data.id);
      if (preview.data) setPreviewRows(preview.data.rows);
    } else {
      toast.error(res.error?.message ?? "Generation failed");
    }
  };

  // Feature importance (mock, derived from preview std dev)
  const importanceData = previewRows && previewRows.length > 0
    ? Object.keys(previewRows[0])
        .filter((k) => k !== "window_idx")
        .map((k) => {
          const values = previewRows.map((r) => r[k] ?? 0);
          const mean = values.reduce((a, b) => a + b, 0) / values.length;
          const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
          return { name: k, importance: Math.sqrt(variance) };
        })
        .sort((a, b) => b.importance - a.importance)
    : [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-nexus-text">Feature Engineering</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          Extract time-domain, frequency-domain, and statistical features from sensor signals
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4">
        <Panel title="Configuration">
          <div className="space-y-4">
            <div>
              <label className="metric-label mb-1 block">Asset</label>
              <select
                value={selectedAsset ?? ""}
                onChange={(e) => setSelectedAsset(Number(e.target.value))}
                className="input w-full"
              >
                {assets?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="metric-label mb-1 block">Sensor</label>
              <select
                value={selectedSensor ?? ""}
                onChange={(e) => setSelectedSensor(Number(e.target.value))}
                className="input w-full"
              >
                {sensors?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="metric-label mb-1 block">Window size</label>
                <input
                  type="number"
                  value={windowSize}
                  onChange={(e) => setWindowSize(Number(e.target.value))}
                  className="input w-full font-mono"
                />
              </div>
              <div>
                <label className="metric-label mb-1 block">Step size</label>
                <input
                  type="number"
                  value={stepSize}
                  onChange={(e) => setStepSize(Number(e.target.value))}
                  className="input w-full font-mono"
                />
              </div>
            </div>
            <div>
              <label className="metric-label mb-2 block">Features</label>
              <div className="grid grid-cols-2 gap-1.5">
                {FEATURE_OPTIONS.map((f) => (
                  <button
                    key={f.key}
                    onClick={() => toggleFeature(f.key)}
                    className={cn(
                      "px-2 py-1 text-xs rounded font-mono border transition-colors text-left",
                      features.includes(f.key)
                        ? "bg-nexus-accent/10 text-nexus-accent border-nexus-accent/50"
                        : "bg-nexus-panel2 text-nexus-muted border-nexus-border hover:text-nexus-text"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={generate}
              disabled={generating || !selectedSensor}
              className="btn btn-primary w-full"
            >
              <Play className="w-4 h-4" />
              {generating ? "Generating..." : "Generate Features"}
            </button>

            {generating && (
              <div className="space-y-1">
                <div className="h-1.5 rounded-full bg-nexus-border overflow-hidden">
                  <div
                    className="h-full bg-nexus-accent transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="text-[10px] font-mono text-nexus-muted text-right">
                  {progress}%
                </div>
              </div>
            )}
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Feature Matrix Preview">
            {!previewRows ? (
              <div className="h-[240px] flex items-center justify-center text-nexus-muted text-sm">
                Generate a feature set to preview extracted features
              </div>
            ) : previewRows.length === 0 ? (
              <div className="h-[240px] flex items-center justify-center text-nexus-muted text-sm">
                Not enough data to compute features
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[280px]">
                <table className="w-full text-xs font-mono">
                  <thead className="sticky top-0 bg-nexus-panel">
                    <tr className="border-b border-nexus-border">
                      {Object.keys(previewRows[0]).map((k) => (
                        <th key={k} className="text-left px-2 py-1.5 text-nexus-muted uppercase">
                          {k}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, i) => (
                      <tr key={i} className="border-b border-nexus-border/30 hover:bg-nexus-border/30">
                        {Object.keys(previewRows[0]).map((k) => (
                          <td key={k} className="px-2 py-1 text-nexus-text">
                            {typeof row[k] === "number" ? formatNumber(row[k], 3) : row[k]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Feature Importance (Variance-based)">
            {importanceData.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-nexus-muted text-sm">
                Run feature extraction to compute importance
              </div>
            ) : (
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={importanceData} layout="vertical" margin={{ left: 60 }}>
                    <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
                    <XAxis type="number" stroke="#6b7280" fontSize={10} tick={{ fill: "#6b7280", fontFamily: "JetBrains Mono" }} />
                    <YAxis
                      dataKey="name"
                      type="category"
                      stroke="#6b7280"
                      fontSize={10}
                      tick={{ fill: "#6b7280", fontFamily: "JetBrains Mono" }}
                      width={80}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#0a0f1e",
                        border: "1px solid #1f2937",
                        fontFamily: "JetBrains Mono",
                        fontSize: "11px",
                      }}
                    />
                    <Bar dataKey="importance" fill="#00d4aa">
                      {importanceData.map((_, i) => (
                        <Cell key={i} fill={`hsl(${170 - i * 10}, 70%, ${50 - i * 2}%)`} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>

          <Panel title={`Saved Feature Sets (${existingFeatureSets?.length ?? 0})`}>
            <div className="space-y-1 max-h-[160px] overflow-y-auto">
              {existingFeatureSets?.length === 0 ? (
                <div className="text-xs text-nexus-muted py-2">No feature sets yet</div>
              ) : (
                existingFeatureSets?.map((fs) => (
                  <div
                    key={fs.id}
                    className="flex items-center justify-between p-2 text-xs border border-nexus-border/50 rounded font-mono"
                  >
                    <span className="text-nexus-text">#{fs.id} · {fs.name}</span>
                    <span className="text-nexus-accent">{fs.feature_count} features</span>
                  </div>
                ))
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
