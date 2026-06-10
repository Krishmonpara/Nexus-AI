"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertOctagon,
  CheckCircle2,
  ChevronRight,
  Clock,
  Filter,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { nexusApi, type Alert, type AlertNarrative } from "@/lib/api/client";
import { cn, formatDateTime } from "@/lib/utils";

const SEVERITY_COLORS: Record<string, string> = {
  P1: "#ef4444",
  P2: "#f97316",
  P3: "#f59e0b",
  P4: "#3b82f6",
};

const URGENCY_COLOR: Record<string, string> = {
  immediate: "#ef4444",
  high:      "#f97316",
  medium:    "#f59e0b",
};

const ACK_KEY = "nexus_acked_alerts";
function loadAcked(): Set<number> {
  try { return new Set(JSON.parse(sessionStorage.getItem(ACK_KEY) ?? "[]")); } catch { return new Set(); }
}
function saveAcked(s: Set<number>) {
  sessionStorage.setItem(ACK_KEY, JSON.stringify([...s]));
}

function AlertsPageInner() {
  const qc = useQueryClient();
  const searchParams  = useSearchParams();
  const router        = useRouter();

  // Filters synced to URL params
  const severityFilter = searchParams.get("severity");
  const statusFilter   = searchParams.get("status") ?? "open";

  const setSeverityFilter = (v: string | null) => {
    const p = new URLSearchParams(searchParams.toString());
    if (v) p.set("severity", v); else p.delete("severity");
    router.replace(`/alerts?${p}`);
  };
  const setStatusFilter = (v: string | null) => {
    const p = new URLSearchParams(searchParams.toString());
    if (v) p.set("status", v); else p.delete("status");
    router.replace(`/alerts?${p}`);
  };

  const [selectedAlert, setSelectedAlert]   = useState<Alert | null>(null);
  const [ackedIds, setAckedIds]             = useState<Set<number>>(new Set());

  useEffect(() => { setAckedIds(loadAcked()); }, []);

  const acknowledge = (id: number) => {
    setAckedIds((prev) => {
      const next = new Set(prev).add(id);
      saveAcked(next);
      return next;
    });
    toast.success("Alert acknowledged");
    setSelectedAlert(null);
  };

  const { data: alerts } = useQuery({
    queryKey: ["alerts", severityFilter, statusFilter],
    queryFn: async () => {
      const res = await nexusApi.alerts.list({
        severity: severityFilter ?? undefined,
        status:   statusFilter   ?? undefined,
      });
      return res.data ?? [];
    },
    refetchInterval: 15_000,
  });

  const resolveMutation = useMutation({
    mutationFn: async (id: number) => nexusApi.alerts.resolve(id),
    onSuccess: () => {
      toast.success("Alert resolved");
      qc.invalidateQueries({ queryKey: ["alerts"] });
      setSelectedAlert(null);
    },
  });

  // Stats
  const stats = useMemo(() => {
    if (!alerts) return { byDay: [], bySeverity: [] };
    const byDayMap = new Map<string, number>();
    const bySevMap = new Map<string, number>();
    alerts.forEach((a) => {
      const day = new Date(a.created_at).toISOString().slice(0, 10);
      byDayMap.set(day, (byDayMap.get(day) ?? 0) + 1);
      bySevMap.set(a.severity, (bySevMap.get(a.severity) ?? 0) + 1);
    });
    const byDay = Array.from(byDayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, count]) => ({ day: day.slice(5), count }));
    const bySeverity = Array.from(bySevMap.entries()).map(([name, value]) => ({
      name,
      value,
      color: SEVERITY_COLORS[name] ?? "#6b7280",
    }));
    return { byDay, bySeverity };
  }, [alerts]);

  const columns: Column<Alert>[] = [
    {
      key: "severity",
      label: "Sev",
      sortable: true,
      render: (r) => (
        <Badge variant={r.severity.toLowerCase() as "p1" | "p2" | "p3" | "p4"}>
          {r.severity}
        </Badge>
      ),
    },
    { key: "asset_id", label: "Asset", sortable: true, render: (r) => <span className="font-mono">#{r.asset_id}</span> },
    { key: "title", label: "Title", sortable: true },
    { key: "message", label: "Message" },
    {
      key: "created_at",
      label: "Time",
      sortable: true,
      render: (r) => <span className="font-mono text-xs">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (r) => {
        if (r.status === "resolved") return <Badge variant="resolved">RESOLVED</Badge>;
        if (ackedIds.has(r.id)) return (
          <span className="inline-flex items-center gap-1 text-[9px] font-mono px-2 py-0.5 rounded-full border"
            style={{ color: "#f59e0b", borderColor: "#f59e0b40", background: "#f59e0b10" }}>
            <Clock className="w-2.5 h-2.5" />ACK
          </span>
        );
        return <Badge variant="open">OPEN</Badge>;
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-nexus-text">Alerts</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          Real-time alert feed with AI-powered anomaly narratives
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Alerts by Day">
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byDay}>
                <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
                <XAxis dataKey="day" stroke="#6b7280" fontSize={10} tick={{ fontFamily: "JetBrains Mono" }} />
                <YAxis stroke="#6b7280" fontSize={10} tick={{ fontFamily: "JetBrains Mono" }} />
                <Tooltip
                  contentStyle={{ background: "#171717", border: "1px solid #404040", fontFamily: "JetBrains Mono", fontSize: "11px" }}
                />
                <Bar dataKey="count" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Severity Distribution">
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.bySeverity}
                  dataKey="value"
                  cx="50%"
                  cy="50%"
                  outerRadius={70}
                  innerRadius={40}
                  label={(entry) => `${entry.name}: ${entry.value}`}
                  labelLine={false}
                >
                  {stats.bySeverity.map((entry, i) => (
                    <Cell key={i} fill={entry.color} stroke="#171717" strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: "#171717", border: "1px solid #404040", fontFamily: "JetBrains Mono", fontSize: "11px" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Filters + table */}
      <Panel
        title="Alert Feed"
        action={
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-nexus-muted" />
            <select
              value={severityFilter ?? ""}
              onChange={(e) => setSeverityFilter(e.target.value || null)}
              className="input text-xs"
            >
              <option value="">All severities</option>
              <option value="P1">P1 Critical</option>
              <option value="P2">P2 High</option>
              <option value="P3">P3 Medium</option>
              <option value="P4">P4 Low</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value || null)}
              className="input text-xs"
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        }
      >
        <DataTable
          columns={columns}
          rows={alerts ?? []}
          rowKey={(a) => a.id}
          filterPlaceholder="Search alerts..."
          exportName="alerts"
          emptyMessage="No alerts match the current filters"
          onRowClick={setSelectedAlert}
        />
      </Panel>

      {/* Detail drawer */}
      {selectedAlert && (
        <AlertDetailDrawer
          alert={selectedAlert}
          isAcked={ackedIds.has(selectedAlert.id)}
          onClose={() => setSelectedAlert(null)}
          onAcknowledge={() => acknowledge(selectedAlert.id)}
          onResolve={() => resolveMutation.mutate(selectedAlert.id)}
          resolving={resolveMutation.isPending}
        />
      )}
    </div>
  );
}

export default function AlertsPage() {
  return (
    <Suspense fallback={<div className="space-y-4"><div className="h-8 w-48 bg-nexus-border/40 rounded animate-pulse" /><div className="h-64 bg-nexus-border/20 rounded animate-pulse" /></div>}>
      <AlertsPageInner />
    </Suspense>
  );
}

// ── Alert detail drawer with narrative ───────────────────────────────────────

function AlertDetailDrawer({
  alert,
  isAcked,
  onClose,
  onAcknowledge,
  onResolve,
  resolving,
}: {
  alert: Alert;
  isAcked: boolean;
  onClose: () => void;
  onAcknowledge: () => void;
  onResolve: () => void;
  resolving: boolean;
}) {
  const isHighSeverity = alert.severity === "P1" || alert.severity === "P2";

  const {
    data: narrative,
    mutate: fetchNarrative,
    isPending: narrativeFetching,
  } = useMutation({
    mutationFn: async () => {
      const res = await nexusApi.alerts.narrative(alert.id);
      return res.data as AlertNarrative | null;
    },
  });

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-[520px] h-full bg-nexus-panel border-l border-nexus-border overflow-y-auto flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="panel-header shrink-0">
          <div className="flex items-center gap-2">
            <Badge variant={alert.severity.toLowerCase() as "p1" | "p2" | "p3" | "p4"}>
              {alert.severity}
            </Badge>
            <span className="text-sm font-semibold">Alert #{alert.id}</span>
          </div>
          <button className="btn btn-ghost" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 flex-1">
          {/* Alert metadata */}
          <div>
            <div className="metric-label mb-1">Title</div>
            <div className="text-nexus-text font-medium">{alert.title}</div>
          </div>
          <div>
            <div className="metric-label mb-1">Message</div>
            <div className="text-nexus-text text-sm font-mono bg-nexus-bg/40 rounded p-2 border border-nexus-border/50">
              {alert.message}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            <div>
              <div className="text-nexus-muted">Asset</div>
              <Link
                href={`/assets/${alert.asset_id}`}
                onClick={onClose}
                className="text-nexus-accent hover:underline"
              >
                #{alert.asset_id} →
              </Link>
            </div>
            <div>
              <div className="text-nexus-muted">Sensor</div>
              <div className="text-nexus-text">#{alert.sensor_id ?? "—"}</div>
            </div>
            <div>
              <div className="text-nexus-muted">Created</div>
              <div className="text-nexus-text">{formatDateTime(alert.created_at)}</div>
            </div>
            <div>
              <div className="text-nexus-muted">Resolved</div>
              <div className="text-nexus-text">
                {alert.resolved_at ? formatDateTime(alert.resolved_at) : "—"}
              </div>
            </div>
          </div>

          {/* AI narrative — P1/P2 only */}
          {isHighSeverity && (
            <div className="border border-nexus-border rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-nexus-panel2 border-b border-nexus-border">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-nexus-accent" />
                  <span className="text-nexus-text">AI Anomaly Analysis</span>
                  {narrative?.mock && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-nexus-warn/20 text-nexus-warn font-mono">
                      mock
                    </span>
                  )}
                </div>
                {!narrative && !narrativeFetching && (
                  <button
                    onClick={() => fetchNarrative()}
                    className="btn btn-ghost text-xs flex items-center gap-1"
                  >
                    <Zap className="w-3 h-3" />
                    Generate
                  </button>
                )}
              </div>

              <div className="p-3">
                {narrativeFetching ? (
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-5/6" />
                  </div>
                ) : narrative ? (
                  <NarrativeCard narrative={narrative} />
                ) : (
                  <div className="text-xs text-nexus-muted text-center py-4">
                    Click "Generate" to get an AI-powered root-cause analysis
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          {alert.status === "open" && (
            <div className="space-y-2">
              {!isAcked && (
                <button
                  className="btn btn-ghost w-full border border-nexus-border hover:border-nexus-warn/50 hover:text-nexus-warn"
                  onClick={onAcknowledge}
                >
                  <Clock className="w-4 h-4" />
                  Acknowledge
                </button>
              )}
              <button
                className="btn btn-primary w-full"
                onClick={onResolve}
                disabled={resolving}
              >
                <CheckCircle2 className="w-4 h-4" />
                {resolving ? "Resolving…" : "Mark Resolved"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NarrativeCard({ narrative }: { narrative: AlertNarrative }) {
  return (
    <div className="space-y-3 text-xs">
      {/* Urgency badge */}
      <div className="flex items-center gap-2">
        <AlertOctagon
          className="w-3.5 h-3.5"
          style={{ color: URGENCY_COLOR[narrative.urgency] ?? "#f59e0b" }}
        />
        <span
          className="font-mono font-semibold uppercase tracking-wider"
          style={{ color: URGENCY_COLOR[narrative.urgency] ?? "#f59e0b" }}
        >
          {narrative.urgency} urgency
        </span>
      </div>

      {/* Root cause */}
      <div>
        <div className="metric-label mb-1">Root Cause Hypothesis</div>
        <div className="text-nexus-text leading-relaxed">{narrative.root_cause}</div>
      </div>

      {/* Impact */}
      <div>
        <div className="metric-label mb-1">Impact Assessment</div>
        <div className="text-nexus-text leading-relaxed">{narrative.impact}</div>
      </div>

      {/* Actions */}
      <div>
        <div className="metric-label mb-1">Recommended Actions</div>
        <ul className="space-y-1">
          {narrative.recommended_actions.map((action, i) => (
            <li key={i} className="flex items-start gap-2 text-nexus-text">
              <ChevronRight className="w-3 h-3 text-nexus-accent mt-0.5 shrink-0" />
              {action}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
