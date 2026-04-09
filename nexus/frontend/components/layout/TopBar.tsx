"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bell, User } from "lucide-react";
import { nexusApi } from "@/lib/api/client";

export function TopBar() {
  const { data: alerts } = useQuery({
    queryKey: ["alerts", "open", "ticker"],
    queryFn: async () => {
      const r = await nexusApi.alerts.list({ status: "open" });
      return r.data ?? [];
    },
    refetchInterval: 30_000,
  });

  const tickerItems = (alerts ?? []).slice(0, 8);

  return (
    <header className="h-14 border-b border-nexus-border bg-nexus-panel2 flex items-center">
      <div className="flex-1 flex items-center px-4 overflow-hidden">
        <AlertTriangle className="w-4 h-4 text-nexus-warn shrink-0 mr-3" />
        <div className="flex-1 overflow-hidden relative h-6">
          {tickerItems.length > 0 ? (
            <div className="absolute whitespace-nowrap animate-ticker flex items-center gap-8 text-sm">
              {[...tickerItems, ...tickerItems].map((a, i) => (
                <span key={i} className="flex items-center gap-2">
                  <span
                    className={
                      a.severity === "P1"
                        ? "badge badge-p1"
                        : a.severity === "P2"
                        ? "badge badge-p2"
                        : a.severity === "P3"
                        ? "badge badge-p3"
                        : "badge badge-p4"
                    }
                  >
                    {a.severity}
                  </span>
                  <span className="text-nexus-text font-medium">{a.title}</span>
                  <span className="text-nexus-muted font-mono">
                    · asset #{a.asset_id}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <span className="text-sm text-nexus-muted">All systems nominal — no open alerts</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 px-4 border-l border-nexus-border h-full">
        <button className="btn btn-ghost relative">
          <Bell className="w-4 h-4" />
          {tickerItems.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-nexus-danger" />
          )}
        </button>
        <div className="flex items-center gap-2 px-2 py-1 rounded-md bg-nexus-panel border border-nexus-border">
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-nexus-accent to-nexus-info flex items-center justify-center">
            <User className="w-4 h-4 text-nexus-bg" strokeWidth={2.5} />
          </div>
          <div className="flex flex-col text-xs">
            <span className="font-medium text-nexus-text">admin@nexus.io</span>
            <span className="text-nexus-muted">Administrator</span>
          </div>
        </div>
      </div>
    </header>
  );
}
