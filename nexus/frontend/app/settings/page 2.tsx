"use client";

import { useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  Building2,
  Clock,
  Database,
  Info,
  LogOut,
  Shield,
  User,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/ui/Panel";
import { useAuthStore } from "@/lib/stores/auth";
import { cn } from "@/lib/utils";

const ROLE_LABELS: Record<string, { label: string; color: string; description: string }> = {
  admin:    { label: "Administrator", color: "#ef4444", description: "Full access to all systems and configuration" },
  engineer: { label: "Engineer",      color: "#f59e0b", description: "Read/write access to assets, telemetry, and models" },
  viewer:   { label: "Viewer",        color: "#3b82f6", description: "Read-only access to dashboards and reports" },
};

const PERMISSION_MATRIX = [
  { section: "Plants & Assets",  admin: true,  engineer: true,  viewer: true  },
  { section: "Telemetry",        admin: true,  engineer: true,  viewer: true  },
  { section: "Alerts",           admin: true,  engineer: true,  viewer: true  },
  { section: "Labeling Studio",  admin: true,  engineer: true,  viewer: false },
  { section: "Feature Store",    admin: true,  engineer: true,  viewer: false },
  { section: "Model Training",   admin: true,  engineer: true,  viewer: false },
  { section: "AI Query",         admin: true,  engineer: true,  viewer: true  },
  { section: "User Management",  admin: true,  engineer: false, viewer: false },
  { section: "System Config",    admin: true,  engineer: false, viewer: false },
];

export default function SettingsPage() {
  const router   = useRouter();
  const user     = useAuthStore((s) => s.user);
  const logout   = useAuthStore((s) => s.logout);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const roleInfo = ROLE_LABELS[user?.role ?? ""] ?? ROLE_LABELS.viewer;

  const handleLogout = () => {
    if (!confirmLogout) {
      setConfirmLogout(true);
      setTimeout(() => setConfirmLogout(false), 3000);
      return;
    }
    logout();
    toast.success("Signed out successfully");
    router.push("/login");
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-nexus-text">Settings</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          Account profile, role permissions, and system information
        </p>
      </div>

      {/* Profile card */}
      <Panel title="Profile" action={
        <div
          className="flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold"
          style={{ color: roleInfo.color, background: `${roleInfo.color}15`, border: `1px solid ${roleInfo.color}30` }}
        >
          <Shield className="w-3 h-3" />
          {roleInfo.label}
        </div>
      }>
        <div className="flex items-start gap-4">
          {/* Avatar */}
          <div
            className="w-16 h-16 rounded-full border-2 flex items-center justify-center shrink-0 text-xl font-bold font-mono"
            style={{ borderColor: roleInfo.color, color: roleInfo.color, background: `${roleInfo.color}15` }}
          >
            {user?.full_name?.charAt(0).toUpperCase() ?? "?"}
          </div>
          <div className="flex-1 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-nexus-muted mb-1">Full Name</div>
                <div className="text-sm font-medium text-nexus-text">{user?.full_name ?? "—"}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-nexus-muted mb-1">Email</div>
                <div className="text-sm font-mono text-nexus-text">{user?.email ?? "—"}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-nexus-muted mb-1">Role</div>
                <div className="text-sm font-mono" style={{ color: roleInfo.color }}>{user?.role?.toUpperCase() ?? "—"}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-nexus-muted mb-1">User ID</div>
                <div className="text-sm font-mono text-nexus-muted">#{user?.id ?? "—"}</div>
              </div>
            </div>
            <div className="text-xs text-nexus-muted bg-nexus-bg/50 rounded border border-nexus-border/50 px-3 py-2">
              <Info className="w-3 h-3 inline mr-1.5 opacity-60" />
              {roleInfo.description}
            </div>
          </div>
        </div>
      </Panel>

      {/* Permission matrix */}
      <Panel title="Role Permissions" action={
        <span className="text-[10px] font-mono text-nexus-muted">Read-only — contact admin to change</span>
      }>
        <div className="overflow-hidden rounded border border-nexus-border">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="bg-nexus-panel2 border-b border-nexus-border">
                <th className="text-left px-3 py-2 text-nexus-muted font-normal uppercase tracking-widest text-[10px]">Feature</th>
                {["Admin", "Engineer", "Viewer"].map((r) => (
                  <th key={r} className="px-3 py-2 text-center text-[10px] uppercase tracking-widest font-normal text-nexus-muted">{r}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-nexus-border/50">
              {PERMISSION_MATRIX.map((row, i) => (
                <tr
                  key={i}
                  className={cn(
                    "transition-colors",
                    user?.role === "admin" && row.admin ? "bg-nexus-accent/5" :
                    user?.role === "engineer" && row.engineer ? "bg-nexus-accent/5" :
                    user?.role === "viewer" && row.viewer ? "bg-nexus-accent/5" : ""
                  )}
                >
                  <td className="px-3 py-1.5 text-nexus-text">{row.section}</td>
                  {[row.admin, row.engineer, row.viewer].map((allowed, j) => (
                    <td key={j} className="px-3 py-1.5 text-center">
                      {allowed ? (
                        <span className="text-[#22c55e]">✓</span>
                      ) : (
                        <span className="text-nexus-border">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* System info */}
      <Panel title="System Information">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {[
            { icon: Database,  label: "Platform",    value: "NEXUS v0.1.0"       },
            { icon: Zap,       label: "API",          value: "FastAPI + Python 3.11" },
            { icon: Activity,  label: "ML Engine",   value: "scikit-learn + MLflow" },
            { icon: Building2, label: "Data Store",  value: "TimescaleDB + MinIO"  },
            { icon: Bell,      label: "Alerts",      value: "Real-time polling"     },
            { icon: Clock,     label: "Time Zone",   value: "UTC (server)"          },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-2 bg-nexus-bg/50 rounded border border-nexus-border/50 px-3 py-2">
              <Icon className="w-3.5 h-3.5 text-nexus-accent shrink-0 mt-0.5" />
              <div>
                <div className="text-[9px] font-mono uppercase tracking-widest text-nexus-muted">{label}</div>
                <div className="text-xs font-mono text-nexus-text mt-0.5">{value}</div>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Danger zone */}
      <Panel title="Session">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-nexus-text">Sign Out</div>
            <div className="text-xs text-nexus-muted mt-0.5">
              End your current session and return to the login screen
            </div>
          </div>
          <button
            onClick={handleLogout}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded text-sm font-mono font-medium transition-all",
              confirmLogout
                ? "bg-nexus-danger text-white border border-nexus-danger"
                : "border border-nexus-border text-nexus-muted hover:border-nexus-danger/50 hover:text-nexus-danger"
            )}
          >
            <LogOut className="w-4 h-4" />
            {confirmLogout ? "Confirm Sign Out" : "Sign Out"}
          </button>
        </div>
      </Panel>
    </div>
  );
}
