"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  Building2,
  Cpu,
  Database,
  LayoutDashboard,
  MessageSquare,
  Search,
  Server,
  Settings,
  Tag,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { nexusApi } from "@/lib/api/client";
import { cn } from "@/lib/utils";

// ── Static nav items ─────────────────────────────────────────────────────────

const NAV_ITEMS = [
  { label: "Dashboard",        href: "/dashboard",  icon: LayoutDashboard, group: "Pages" },
  { label: "Assets",           href: "/assets",     icon: Cpu,             group: "Pages" },
  { label: "Plants",           href: "/plants",     icon: Building2,       group: "Pages" },
  { label: "Telemetry",        href: "/telemetry",  icon: Activity,        group: "Pages" },
  { label: "Alerts",           href: "/alerts",     icon: AlertTriangle,   group: "Pages" },
  { label: "Labeling Studio",  href: "/labeling",   icon: Tag,             group: "Pages" },
  { label: "Feature Store",    href: "/features",   icon: Database,        group: "Pages" },
  { label: "Model Hub",        href: "/models",     icon: BrainCircuit,    group: "Pages" },
  { label: "AI Query",         href: "/ai-query",   icon: MessageSquare,   group: "Pages" },
  { label: "Terminal",         href: "/terminal",   icon: BarChart3,       group: "Pages" },
  { label: "Settings",         href: "/settings",   icon: Settings,        group: "Pages" },
  { label: "API Docs",         href: "/services/api",    icon: Server,     group: "Services" },
  { label: "MLflow",           href: "/services/mlflow", icon: Zap,        group: "Services" },
  { label: "MinIO Storage",    href: "/services/minio",  icon: Database,   group: "Services" },
];

interface CommandItem {
  label: string;
  sublabel?: string;
  href: string;
  icon: React.ElementType;
  group: string;
  color?: string;
}

// ── Hook: open/close on Cmd+K ────────────────────────────────────────────────

export function useCommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  return { open, setOpen };
}

// ── Component ────────────────────────────────────────────────────────────────

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);

  // Fetch assets and alerts for dynamic search results
  const { data: assets } = useQuery({
    queryKey: ["assets"],
    queryFn: async () => (await nexusApi.assets.list()).data ?? [],
    staleTime: 30_000,
  });
  const { data: alerts } = useQuery({
    queryKey: ["alerts-recent"],
    queryFn: async () => (await nexusApi.alerts.list({ status: "open" })).data ?? [],
    staleTime: 15_000,
  });

  // Build searchable items
  const allItems: CommandItem[] = useMemo(() => {
    const dynamicAssets: CommandItem[] = (assets ?? []).map((a) => ({
      label: a.name,
      sublabel: `${a.asset_type} · Health ${a.health_score.toFixed(0)}%`,
      href: `/assets/${a.id}`,
      icon: Cpu,
      group: "Assets",
      color: a.health_score >= 85 ? "#f59e0b" : a.health_score >= 60 ? "#f97316" : "#ef4444",
    }));

    const dynamicAlerts: CommandItem[] = (alerts ?? []).slice(0, 10).map((a) => ({
      label: a.title,
      sublabel: `${a.severity} · Asset #${a.asset_id}`,
      href: `/alerts`,
      icon: AlertTriangle,
      group: "Open Alerts",
      color: a.severity === "P1" ? "#ef4444" : a.severity === "P2" ? "#f97316" : "#f59e0b",
    }));

    return [...NAV_ITEMS, ...dynamicAssets, ...dynamicAlerts];
  }, [assets, alerts]);

  const filtered = useMemo(() => {
    if (!query.trim()) return NAV_ITEMS; // default: show nav only
    const q = query.toLowerCase();
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sublabel?.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [query, allItems]);

  // Group results
  const groups = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    filtered.forEach((item) => {
      if (!map.has(item.group)) map.set(item.group, []);
      map.get(item.group)!.push(item);
    });
    return map;
  }, [filtered]);

  // Flat index for keyboard nav
  const flatList = useMemo(() => filtered, [filtered]);

  // Focus input on open
  useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // Reset selection when results change
  useEffect(() => setSelected(0), [query]);

  const navigate = useCallback(
    (item: CommandItem) => {
      router.push(item.href);
      onClose();
    },
    [router, onClose]
  );

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelected((s) => Math.min(s + 1, flatList.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelected((s) => Math.max(s - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (flatList[selected]) navigate(flatList[selected]);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, flatList, selected, navigate]);

  if (!open) return null;

  let flatIdx = 0;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[9998] bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Palette */}
      <div
        className="fixed z-[9999] top-[15vh] left-1/2 -translate-x-1/2 w-full max-w-[560px] px-4"
        style={{ animation: "palette-in 0.15s ease" }}
      >
        <style>{`
          @keyframes palette-in {
            from { opacity: 0; transform: translate(-50%, -8px); }
            to   { opacity: 1; transform: translate(-50%, 0); }
          }
        `}</style>

        <div
          className="rounded-2xl overflow-hidden shadow-2xl"
          style={{
            background: "#0f0f14",
            border: "1px solid rgba(245,158,11,0.2)",
            boxShadow: "0 0 0 1px rgba(245,158,11,0.08), 0 32px 80px rgba(0,0,0,0.8)",
          }}
        >
          {/* Input */}
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.06]">
            <Search className="w-4 h-4 text-nexus-muted shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Navigate to page, search assets, alerts…"
              className="flex-1 bg-transparent text-sm font-mono text-nexus-text placeholder-nexus-muted outline-none"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <kbd className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.1] text-nexus-muted">ESC</kbd>
              <button onClick={onClose} className="text-nexus-muted hover:text-nexus-text transition-colors">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Results */}
          <div className="max-h-[60vh] overflow-y-auto py-2">
            {filtered.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs font-mono text-nexus-muted">
                No results for &quot;{query}&quot;
              </div>
            ) : (
              Array.from(groups.entries()).map(([groupName, items]) => (
                <div key={groupName}>
                  <div className="px-4 py-1.5 text-[9px] font-mono uppercase tracking-[0.2em] text-nexus-muted/60">
                    {groupName}
                  </div>
                  {items.map((item) => {
                    const myIdx = flatIdx++;
                    const isActive = myIdx === selected;
                    const Icon = item.icon;
                    return (
                      <button
                        key={`${groupName}-${item.label}-${item.href}`}
                        className={cn(
                          "w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors",
                          isActive ? "bg-nexus-accent/10" : "hover:bg-white/[0.03]"
                        )}
                        onClick={() => navigate(item)}
                        onMouseEnter={() => setSelected(myIdx)}
                      >
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            background: item.color
                              ? `${item.color}18`
                              : isActive
                              ? "rgba(245,158,11,0.12)"
                              : "rgba(255,255,255,0.04)",
                            border: `1px solid ${item.color ? `${item.color}30` : "rgba(255,255,255,0.06)"}`,
                          }}
                        >
                          <Icon
                            className="w-3.5 h-3.5"
                            style={{ color: item.color ?? (isActive ? "#f59e0b" : "#6b7280") }}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div
                            className="text-sm font-mono font-medium truncate"
                            style={{ color: isActive ? "#f9fafb" : "#d1d5db" }}
                          >
                            {item.label}
                          </div>
                          {item.sublabel && (
                            <div className="text-[10px] font-mono text-nexus-muted truncate mt-0.5">
                              {item.sublabel}
                            </div>
                          )}
                        </div>
                        {isActive && (
                          <kbd className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-nexus-accent/20 border border-nexus-accent/30 text-nexus-accent shrink-0">
                            ↵
                          </kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-4 py-2 border-t border-white/[0.04] text-[9px] font-mono text-nexus-muted/50">
            <div className="flex items-center gap-3">
              <span><kbd className="text-[9px]">↑↓</kbd> navigate</span>
              <span><kbd className="text-[9px]">↵</kbd> open</span>
              <span><kbd className="text-[9px]">ESC</kbd> close</span>
            </div>
            <span>⌘K to toggle</span>
          </div>
        </div>
      </div>
    </>
  );
}
