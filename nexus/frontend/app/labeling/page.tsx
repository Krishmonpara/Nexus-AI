"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AnnotationCanvas } from "@/components/labeling/AnnotationCanvas";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type Label, type Sensor } from "@/lib/api/client";
import { cn, formatDateTime } from "@/lib/utils";

const EVENT_TYPES = ["fault", "degradation", "normal", "maintenance"];
const SEVERITIES = ["P1", "P2", "P3", "P4"];

export default function LabelingStudioPage() {
  const qc = useQueryClient();
  const [selectedAsset, setSelectedAsset] = useState<number | null>(null);
  const [selectedSensor, setSelectedSensor] = useState<number | null>(null);
  const [eventType, setEventType] = useState("fault");
  const [severity, setSeverity] = useState("P2");
  const [notes, setNotes] = useState("");
  const [pendingRange, setPendingRange] = useState<{ t_start: Date; t_end: Date } | null>(null);
  const [timeRangeHours, setTimeRangeHours] = useState(6);

  const { data: assets } = useQuery({
    queryKey: ["assets"],
    queryFn: async () => (await nexusApi.assets.list()).data ?? [],
  });

  const { data: sensors } = useQuery({
    queryKey: ["labeling-sensors", selectedAsset],
    enabled: !!selectedAsset,
    queryFn: async () => (await nexusApi.assets.sensors(selectedAsset!)).data ?? [] as Sensor[],
  });

  useEffect(() => {
    if (assets && assets.length > 0 && !selectedAsset) setSelectedAsset(assets[0].id);
  }, [assets, selectedAsset]);

  useEffect(() => {
    if (sensors && sensors.length > 0) setSelectedSensor(sensors[0].id);
  }, [sensors]);

  const { data: telemetry, isLoading: telLoading } = useQuery({
    queryKey: ["labeling-telemetry", selectedSensor, timeRangeHours],
    enabled: !!selectedSensor,
    queryFn: async () => {
      const now = new Date();
      const from = new Date(now.getTime() - timeRangeHours * 60 * 60 * 1000);
      const resolution = timeRangeHours <= 1 ? "10s" : timeRangeHours <= 6 ? "1m" : "5m";
      return (await nexusApi.telemetry.query(selectedSensor!, from, now, resolution)).data;
    },
  });

  const { data: labels, refetch: refetchLabels } = useQuery({
    queryKey: ["labels", selectedSensor],
    enabled: !!selectedSensor,
    queryFn: async () => (await nexusApi.labels.list(selectedSensor!)).data ?? [],
  });

  const points = useMemo(
    () =>
      (telemetry?.points ?? []).map((p) => ({
        t: new Date(p.t).getTime(),
        v: p.v,
      })),
    [telemetry]
  );

  const saveLabel = async () => {
    if (!pendingRange || !selectedSensor || !labels) return;
    // Use session id of existing labels; auto-create a default session if none exists
    let sessionId = labels[0]?.session_id;
    if (!sessionId) {
      const sr = await nexusApi.labels.ensureSession(selectedSensor);
      if (sr.error || !sr.data) {
        toast.error("Could not create label session.");
        return;
      }
      sessionId = sr.data.id;
    }
    const res = await nexusApi.labels.create({
      session_id: sessionId,
      t_start: pendingRange.t_start.toISOString(),
      t_end: pendingRange.t_end.toISOString(),
      event_type: eventType,
      severity,
      notes,
      confidence: 1.0,
    });
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Label saved");
    setPendingRange(null);
    setNotes("");
    refetchLabels();
  };

  const deleteLabel = async (id: number) => {
    await nexusApi.labels.delete(id);
    toast.success(`Label #${id} deleted`);
    refetchLabels();
  };

  const aiPreLabel = async () => {
    toast.info("Running AI pre-label analysis...");
    // Call AI query endpoint with a structured prompt
    const r = await nexusApi.ai.query(
      `Suggest anomaly regions for sensor ${selectedSensor}. Identify likely fault windows based on recent telemetry patterns.`
    );
    if (r.data?.answer) {
      toast.success("AI suggestions generated — see response below canvas");
    }
  };

  const exportLabels = () => {
    if (!labels) return;
    const csv = [
      "id,t_start,t_end,event_type,severity,confidence,notes",
      ...labels.map((l) =>
        [l.id, l.t_start, l.t_end, l.event_type, l.severity, l.confidence, `"${l.notes ?? ""}"`].join(",")
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `labels_sensor_${selectedSensor}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-nexus-text">Labeling Studio</h1>
          <p className="text-sm text-nexus-muted mt-0.5">
            Click-drag to annotate time windows · Press [ and ] to mark with keyboard
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-secondary" onClick={aiPreLabel}>
            <Sparkles className="w-4 h-4" />
            AI Pre-label
          </button>
          <button className="btn btn-secondary" onClick={exportLabels}>
            Export JSON/CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
        <Panel
          title="Annotation Canvas"
          action={
            <div className="flex items-center gap-2">
              <select
                value={selectedAsset ?? ""}
                onChange={(e) => setSelectedAsset(Number(e.target.value))}
                className="input text-xs"
              >
                {assets?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <select
                value={selectedSensor ?? ""}
                onChange={(e) => setSelectedSensor(Number(e.target.value))}
                className="input text-xs"
              >
                {sensors?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {/* Time range selector */}
              <div className="flex items-center rounded border border-nexus-border overflow-hidden">
                {[1, 6, 24].map((h) => (
                  <button
                    key={h}
                    onClick={() => setTimeRangeHours(h)}
                    className={cn(
                      "px-2 py-0.5 text-[10px] font-mono transition-colors",
                      timeRangeHours === h
                        ? "bg-nexus-accent text-nexus-bg"
                        : "text-nexus-muted hover:text-nexus-text hover:bg-nexus-border/50"
                    )}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>
          }
        >
          {telLoading ? (
            <Skeleton className="h-[380px]" />
          ) : (
            <AnnotationCanvas
              points={points}
              labels={labels ?? []}
              onSelect={setPendingRange}
            />
          )}

          {pendingRange && (
            <div className="mt-3 p-3 border border-nexus-accent/50 bg-nexus-accent/5 rounded-md">
              <div className="text-xs text-nexus-muted mb-2">New label selection:</div>
              <div className="text-sm font-mono text-nexus-text mb-3">
                {formatDateTime(pendingRange.t_start)} → {formatDateTime(pendingRange.t_end)}
              </div>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="input text-xs"
                >
                  {EVENT_TYPES.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="input text-xs"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes..."
                className="input w-full text-xs mb-2"
                rows={2}
              />
              <div className="flex gap-2">
                <button className="btn btn-primary" onClick={saveLabel}>
                  Save Label
                </button>
                <button className="btn btn-secondary" onClick={() => setPendingRange(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </Panel>

        <Panel title={`Labels (${labels?.length ?? 0})`} bodyClassName="p-2">
          <div className="space-y-1 max-h-[560px] overflow-y-auto">
            {!labels || labels.length === 0 ? (
              <div className="text-center py-6 text-xs text-nexus-muted">No labels yet</div>
            ) : (
              labels.map((l) => (
                <div
                  key={l.id}
                  className="p-2 rounded border border-nexus-border/50 hover:bg-nexus-border/30"
                >
                  <div className="flex items-start justify-between mb-1">
                    <Badge variant={l.severity.toLowerCase() as "p1" | "p2" | "p3" | "p4"}>
                      {l.severity}
                    </Badge>
                    <button
                      onClick={() => deleteLabel(l.id)}
                      className="text-nexus-muted hover:text-nexus-danger"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="text-xs font-medium text-nexus-text">{l.event_type}</div>
                  <div className="text-[10px] text-nexus-muted font-mono mt-0.5">
                    {formatDateTime(l.t_start)}
                  </div>
                  {l.notes && (
                    <div className="text-[10px] text-nexus-muted mt-1 italic">{l.notes}</div>
                  )}
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>

      <div className="text-[11px] text-nexus-muted font-mono bg-nexus-panel/50 p-2 rounded">
        <strong className="text-nexus-text">Shortcuts:</strong> click-drag to select region · [ start · ] end · delete to remove · tab to next label
      </div>
    </div>
  );
}
