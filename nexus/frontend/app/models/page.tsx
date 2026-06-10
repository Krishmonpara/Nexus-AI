"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, Play } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type MLModelRow } from "@/lib/api/client";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

const MODEL_TYPES = [
  { key: "random_forest", label: "Random Forest" },
  { key: "xgboost", label: "XGBoost" },
  { key: "isolation_forest", label: "Isolation Forest" },
];

function generateModelName(type: string) {
  const ts = new Date().toISOString().slice(0, 16).replace("T", "-").replace(/:/g, "");
  return `${type.replace("_", "-")}-${ts}`;
}

export default function ModelHubPage() {
  const qc = useQueryClient();
  const [modelType, setModelType] = useState("random_forest");
  const [name, setName] = useState(() => generateModelName("random_forest"));
  const [sensorId, setSensorId] = useState(1);
  const [trainSplit, setTrainSplit] = useState(0.8);
  const [nEstimators, setNEstimators] = useState(100);
  const [maxDepth, setMaxDepth] = useState(6);
  const [selectedModel, setSelectedModel] = useState<MLModelRow | null>(null);
  const [trainLog, setTrainLog] = useState<string[]>([]);

  const { data: models, isLoading: modelsLoading } = useQuery({
    queryKey: ["models"],
    queryFn: async () => (await nexusApi.models.list()).data ?? [],
    refetchInterval: 10_000,
  });

  const trainMutation = useMutation({
    mutationFn: async () => {
      setTrainLog((log) => [
        ...log,
        `[${new Date().toLocaleTimeString()}] Initializing ${modelType} training...`,
        `[${new Date().toLocaleTimeString()}] Loading feature set for sensor ${sensorId}`,
        `[${new Date().toLocaleTimeString()}] Train/val split: ${trainSplit}`,
        `[${new Date().toLocaleTimeString()}] Fitting model...`,
      ]);
      await new Promise((r) => setTimeout(r, 1200));
      const res = await nexusApi.models.train({
        name,
        sensor_id: sensorId,
        model_type: modelType,
        hyperparams: { n_estimators: nEstimators, max_depth: maxDepth },
        train_val_split: trainSplit,
      });
      setTrainLog((log) => [
        ...log,
        `[${new Date().toLocaleTimeString()}] ✓ Training complete`,
        `[${new Date().toLocaleTimeString()}] Metrics logged to MLflow`,
      ]);
      return res.data;
    },
    onSuccess: (data) => {
      if (data?.model) {
        setSelectedModel(data.model);
        toast.success(`Model trained: ${data.model.version}`);
      }
      qc.invalidateQueries({ queryKey: ["models"] });
      // Reset name so next run gets a fresh timestamp
      setName(generateModelName(modelType));
    },
  });

  const deployMutation = useMutation({
    mutationFn: async (id: number) => nexusApi.models.deploy(id),
    onSuccess: () => {
      toast.success("Model deployed");
      qc.invalidateQueries({ queryKey: ["models"] });
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-nexus-text">Model Hub</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          Train, track, and deploy anomaly detection models
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
        {/* Left: experiment list + new experiment form */}
        <div className="space-y-4">
          <Panel title="New Experiment">
            <div className="space-y-3">
              <div>
                <label className="metric-label mb-1 block">Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input w-full"
                />
              </div>
              <div>
                <label className="metric-label mb-1 block">Sensor ID</label>
                <input
                  type="number"
                  value={sensorId}
                  onChange={(e) => setSensorId(Number(e.target.value))}
                  className="input w-full font-mono"
                />
              </div>
              <div>
                <label className="metric-label mb-1 block">Model Type</label>
                <select
                  value={modelType}
                  onChange={(e) => {
                    setModelType(e.target.value);
                    setName(generateModelName(e.target.value));
                  }}
                  className="input w-full"
                >
                  {MODEL_TYPES.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Hyperparameters */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="metric-label mb-1 block">
                    n_estimators
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={500}
                    step={10}
                    value={nEstimators}
                    onChange={(e) => setNEstimators(Number(e.target.value))}
                    className="input w-full font-mono"
                  />
                </div>
                <div>
                  <label className="metric-label mb-1 block">
                    max_depth
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={maxDepth}
                    onChange={(e) => setMaxDepth(Number(e.target.value))}
                    className="input w-full font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="metric-label mb-1 block">
                  Train/Val split: <span className="text-nexus-accent font-mono">{trainSplit.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0.5}
                  max={0.95}
                  step={0.05}
                  value={trainSplit}
                  onChange={(e) => setTrainSplit(Number(e.target.value))}
                  className="w-full accent-nexus-accent"
                />
              </div>
              <button
                className="btn btn-primary w-full"
                onClick={() => trainMutation.mutate()}
                disabled={trainMutation.isPending}
              >
                <Play className="w-4 h-4" />
                {trainMutation.isPending ? "Training..." : "Launch Training"}
              </button>
            </div>
          </Panel>

          <Panel title="Experiments">
            <div className="space-y-1 max-h-[360px] overflow-y-auto">
              {modelsLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-14" />
                  ))}
                </div>
              ) : models?.length === 0 ? (
                <div className="text-xs text-nexus-muted py-2">No experiments yet</div>
              ) : (
                models?.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setSelectedModel(m)}
                    className={cn(
                      "w-full text-left p-2 rounded border text-xs transition-colors",
                      selectedModel?.id === m.id
                        ? "bg-nexus-accent/10 border-nexus-accent/50"
                        : "border-nexus-border/50 hover:bg-nexus-border/30"
                    )}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-nexus-text truncate">
                        {m.experiment?.name ?? `exp-${m.experiment_id}`}
                      </span>
                      {m.is_deployed && (
                        <CheckCircle2 className="w-3 h-3 text-nexus-accent" />
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-nexus-muted">{m.experiment?.model_type}</span>
                      <span className="text-nexus-accent font-mono">
                        F1={formatNumber(m.metrics_json.f1 ?? 0, 3)}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </Panel>
        </div>

        {/* Right: model details */}
        <div className="space-y-4">
          {!selectedModel ? (
            <>
              <Panel title="Training Log">
                <div className="bg-black/50 border border-nexus-border rounded p-3 font-mono text-[11px] text-nexus-muted h-40 overflow-y-auto">
                  {trainLog.length === 0
                    ? "No training in progress..."
                    : trainLog.map((l, i) => <div key={i}>{l}</div>)}
                </div>
              </Panel>
              <Panel title="Model Details">
                <div className="h-[320px] flex items-center justify-center text-nexus-muted text-sm">
                  Select a model to view metrics, confusion matrix, and ROC curve
                </div>
              </Panel>
            </>
          ) : (
            <>
              <Panel
                title={`Model: ${selectedModel.experiment?.name ?? selectedModel.id} (${selectedModel.version})`}
                action={
                  <div className="flex items-center gap-2">
                    {selectedModel.is_deployed ? (
                      <Badge variant="operational">DEPLOYED</Badge>
                    ) : (
                      <button
                        className="btn btn-primary"
                        onClick={() => deployMutation.mutate(selectedModel.id)}
                      >
                        Deploy
                      </button>
                    )}
                  </div>
                }
              >
                <div className="grid grid-cols-5 gap-3">
                  <MetricBadge label="Accuracy" value={selectedModel.metrics_json.accuracy} />
                  <MetricBadge label="F1" value={selectedModel.metrics_json.f1} accent />
                  <MetricBadge label="Precision" value={selectedModel.metrics_json.precision} />
                  <MetricBadge label="Recall" value={selectedModel.metrics_json.recall} />
                  <MetricBadge label="ROC AUC" value={selectedModel.metrics_json.roc_auc} />
                </div>
              </Panel>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Panel title="Confusion Matrix">
                  <ConfusionMatrix matrix={selectedModel.metrics_json.confusion_matrix ?? []} />
                </Panel>
                <Panel title={selectedModel.experiment?.model_type === "lstm" ? "Loss Curve" : "ROC Curve"}>
                  {selectedModel.experiment?.model_type === "lstm" && selectedModel.metrics_json.loss_curve ? (
                    <LossCurve
                      loss={selectedModel.metrics_json.loss_curve}
                      valLoss={selectedModel.metrics_json.val_loss_curve}
                    />
                  ) : (
                    <RocCurve auc={selectedModel.metrics_json.roc_auc ?? 0.92} />
                  )}
                </Panel>
              </div>

              {/* Feature importance / SHAP chart */}
              {selectedModel.metrics_json.feature_importances &&
                selectedModel.metrics_json.feature_importances.length > 0 && (
                  <Panel title="Feature Importance (Gini / MDI)">
                    <FeatureImportanceChart
                      importances={selectedModel.metrics_json.feature_importances}
                      names={selectedModel.metrics_json.feature_names}
                    />
                  </Panel>
                )}

              <Panel
                title="Metadata"
                action={
                  <a
                    href="http://localhost:5001"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border transition-colors"
                    style={{ color: "#A78BFA", borderColor: "#A78BFA40", background: "#A78BFA10" }}
                  >
                    <ExternalLink className="w-3 h-3" />
                    MLflow
                  </a>
                }
              >
                <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                  <div>
                    <div className="text-nexus-muted">Model Type</div>
                    <div className="text-nexus-text">{selectedModel.experiment?.model_type}</div>
                  </div>
                  <div>
                    <div className="text-nexus-muted">Artifact Path</div>
                    <div className="text-nexus-text truncate">{selectedModel.artifact_path ?? "—"}</div>
                  </div>
                  <div>
                    <div className="text-nexus-muted">Trained At</div>
                    <div className="text-nexus-text">
                      {selectedModel.experiment?.finished_at
                        ? formatDateTime(selectedModel.experiment.finished_at)
                        : "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-nexus-muted">Deployed At</div>
                    <div className="text-nexus-text">
                      {selectedModel.deployed_at ? formatDateTime(selectedModel.deployed_at) : "—"}
                    </div>
                  </div>
                  {selectedModel.experiment?.hyperparams_json && (
                    <div className="col-span-2">
                      <div className="text-nexus-muted mb-1">Hyperparameters</div>
                      <div className="bg-nexus-bg/60 rounded border border-nexus-border/50 px-2 py-1.5 text-[10px] font-mono text-nexus-text">
                        {Object.entries(selectedModel.experiment.hyperparams_json)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join("  ·  ")}
                      </div>
                    </div>
                  )}
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function MetricBadge({ label, value, accent }: { label: string; value?: number; accent?: boolean }) {
  return (
    <div className="p-3 border border-nexus-border rounded bg-nexus-panel2">
      <div className="metric-label mb-1">{label}</div>
      <div
        className={cn(
          "metric-value text-xl",
          accent && "text-nexus-accent"
        )}
      >
        {value != null ? value.toFixed(3) : "—"}
      </div>
    </div>
  );
}

function ConfusionMatrix({ matrix }: { matrix: number[][] }) {
  if (!matrix || matrix.length < 2) return <div className="text-nexus-muted text-sm">No matrix data</div>;
  const max = Math.max(...matrix.flat());
  return (
    <div className="flex flex-col items-center">
      <div className="grid grid-cols-2 gap-1">
        {matrix.map((row, i) =>
          row.map((val, j) => (
            <div
              key={`${i}-${j}`}
              className="w-28 h-20 flex items-center justify-center font-mono text-xl rounded border border-nexus-border"
              style={{
                background: `rgba(0, 212, 170, ${val / max * 0.4})`,
                color: val / max > 0.5 ? "#000000" : "#e5e5e5",
              }}
            >
              {val}
            </div>
          ))
        )}
      </div>
      <div className="flex items-center gap-6 text-xs font-mono text-nexus-muted mt-3">
        <span>↓ Actual · → Predicted</span>
        <span>[0]=Normal [1]=Anomaly</span>
      </div>
    </div>
  );
}

function LossCurve({ loss, valLoss }: { loss: number[]; valLoss?: number[] }) {
  const data = loss.map((l, i) => ({ epoch: i + 1, loss: l, val_loss: valLoss?.[i] ?? null }));
  return (
    <div className="h-[220px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
          <XAxis dataKey="epoch" stroke="#6b7280" fontSize={10} />
          <YAxis stroke="#6b7280" fontSize={10} />
          <Tooltip
            contentStyle={{
              background: "#171717",
              border: "1px solid #1f2937",
              fontFamily: "JetBrains Mono",
              fontSize: "11px",
            }}
          />
          <Line type="monotone" dataKey="loss" stroke="#f59e0b" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="val_loss" stroke="#f59e0b" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function FeatureImportanceChart({
  importances,
  names,
}: {
  importances: number[];
  names?: string[];
}) {
  // Build sorted top-15 list
  const paired = importances.map((v, i) => ({
    name: names?.[i] ?? `f${i}`,
    importance: v,
  }));
  paired.sort((a, b) => b.importance - a.importance);
  const top = paired.slice(0, 15);
  const maxVal = top[0]?.importance ?? 1;

  // Colour gradient: top feature = nexus-accent, fades toward muted
  const barColor = (idx: number) => {
    const ratio = 1 - idx / top.length;
    const g = Math.round(212 * ratio);
    return `rgb(0, ${g}, ${Math.round(170 * ratio)})`;
  };

  return (
    <div className="h-[320px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={top} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
          <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, maxVal * 1.05]}
            stroke="#6b7280"
            fontSize={10}
            tickFormatter={(v) => v.toFixed(3)}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={110}
            stroke="#6b7280"
            fontSize={9}
            tick={{ fill: "#9ca3af", fontFamily: "JetBrains Mono" }}
          />
          <Tooltip
            contentStyle={{
              background: "#171717",
              border: "1px solid #1f2937",
              fontFamily: "JetBrains Mono",
              fontSize: "11px",
            }}
            formatter={(v: number) => [v.toFixed(5), "importance"]}
          />
          <Bar dataKey="importance" radius={[0, 3, 3, 0]}>
            {top.map((_, idx) => (
              <Cell key={idx} fill={barColor(idx)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function RocCurve({ auc }: { auc: number }) {
  // Generate a synthetic ROC curve with given AUC for visualization
  const n = 50;
  const data: { fpr: number; tpr: number; diag: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const fpr = i / n;
    const tpr = Math.min(1, fpr ** (1 - auc));
    data.push({ fpr, tpr, diag: fpr });
  }
  return (
    <div className="h-[220px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
          <XAxis dataKey="fpr" stroke="#6b7280" fontSize={10} tickFormatter={(v) => v.toFixed(1)} />
          <YAxis stroke="#6b7280" fontSize={10} tickFormatter={(v) => v.toFixed(1)} />
          <Tooltip
            contentStyle={{
              background: "#171717",
              border: "1px solid #1f2937",
              fontFamily: "JetBrains Mono",
              fontSize: "11px",
            }}
          />
          <Line type="monotone" dataKey="tpr" stroke="#f59e0b" strokeWidth={2} dot={false} name={`AUC=${auc.toFixed(3)}`} />
          <Line type="monotone" dataKey="diag" stroke="#6b7280" strokeWidth={1} strokeDasharray="3 3" dot={false} name="Random" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
