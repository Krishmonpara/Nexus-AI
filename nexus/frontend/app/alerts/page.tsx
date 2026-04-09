"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Filter, X } from "lucide-react";
import { useMemo, useState } from "react";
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
import { nexusApi, type Alert } from "@/lib/api/client";
import { cn, formatDateTime } from "@/lib/utils";

const SEVERITY_COLORS: Record<string, string> = {
  P1: "#ef4444",
  P2: "#f97316",
  P3: "#f59e0b",
  P4: "#3b82f6",
};

export default function AlertsPage() {
  const qc = useQueryClient();
  const [severityFilter, setSeverityFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>("open");
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);

  const { data: alerts } = useQuery({
    queryKey: ["alerts", severityFilter, statusFilter],
    queryFn: async () => {
      const res = await nexusApi.alerts.list({
        severity: severityFilter ?? undefined,
        status: statusFilter ?? undefined,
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

  // Stats: group by day + severity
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
      render: (r) => (
        <Badge variant={r.status === "open" ? "open" : "resolved"}>{r.status}</Badge>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-nexus-text">Alerts</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          Real-time alert feed with filtering and correlation analysis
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
                  contentStyle={{
                    background: "#0a0f1e",
                    border: "1px solid #1f2937",
                    fontFamily: "JetBrains Mono",
                    fontSize: "11px",
                  }}
                />
                <Bar dataKey="count" fill="#00d4aa" />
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
                    <Cell key={i} fill={entry.color} stroke="#0a0f1e" strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "#0a0f1e",
                    border: "1px solid #1f2937",
                    fontFamily: "JetBrains Mono",
                    fontSize: "11px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Filters */}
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
              value={statusFilter ?? ""}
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
        <div
          className="fixed inset-0 bg-black/50 z-50 flex justify-end"
          onClick={() => setSelectedAlert(null)}
        >
          <div
            className="w-[480px] h-full bg-nexus-panel border-l border-nexus-border overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <Badge variant={selectedAlert.severity.toLowerCase() as "p1" | "p2" | "p3" | "p4"}>
                  {selectedAlert.severity}
                </Badge>
                <span className="text-sm font-semibold">Alert #{selectedAlert.id}</span>
              </div>
              <button className="btn btn-ghost" onClick={() => setSelectedAlert(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <div className="metric-label mb-1">Title</div>
                <div className="text-nexus-text">{selectedAlert.title}</div>
              </div>
              <div>
                <div className="metric-label mb-1">Message</div>
                <div className="text-nexus-text text-sm">{selectedAlert.message}</div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <div>
                  <div className="text-nexus-muted">Asset</div>
                  <div className="text-nexus-text">#{selectedAlert.asset_id}</div>
                </div>
                <div>
                  <div className="text-nexus-muted">Sensor</div>
                  <div className="text-nexus-text">#{selectedAlert.sensor_id ?? "—"}</div>
                </div>
                <div>
                  <div className="text-nexus-muted">Created</div>
                  <div className="text-nexus-text">{formatDateTime(selectedAlert.created_at)}</div>
                </div>
                <div>
                  <div className="text-nexus-muted">Resolved</div>
                  <div className="text-nexus-text">
                    {selectedAlert.resolved_at ? formatDateTime(selectedAlert.resolved_at) : "—"}
                  </div>
                </div>
              </div>

              {selectedAlert.status === "open" && (
                <button
                  className="btn btn-primary w-full"
                  onClick={() => resolveMutation.mutate(selectedAlert.id)}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Mark Resolved
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
