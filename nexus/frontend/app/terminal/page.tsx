"use client";

/**
 * NEXUS Terminal — Bloomberg-style live dashboard
 *
 * Data sources:
 *   - /api/v1/stats/overview    → KPI strip, top bar, service health
 *   - /api/v1/assets            → asset blotter + plant heat map
 *   - /api/v1/alerts            → alert ticker + alert log + inspect queue
 *   - /api/v1/models            → model table
 *   - /api/v1/plants            → plant name lookup
 *   - http://localhost:5001     → MLflow health probe
 *   - http://localhost:9001     → MinIO health probe
 *
 * Visual components (Panel, Spark, Delta, etc.) and animated panels
 * (SignalChart, SystemDiag) remain unchanged from the original design.
 */

import { useQuery } from "@tanstack/react-query";
import { nexusApi } from "@/lib/api/client";
import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

const DEMO_CLOCK = new Date("2026-04-15T14:02:13Z");

// ─────────────────────────────────────────────────────────────────────────
// Color palette
// ─────────────────────────────────────────────────────────────────────────
const C = {
  // ── Backgrounds & structure (pure black + neutral dark) ──────────
  bg:          "#000000",
  panel:       "#0c0c0c",
  panelHi:     "#111111",
  panelHeader: "#161616",
  border:      "#2a2a2a",
  borderDim:   "#1a1a1a",
  // ── Text (neutral white — no blue tint) ─────────────────────────
  text:        "#f0f0f0",
  textDim:     "#c0c0c0",
  muted:       "#666666",
  dim:         "#333333",
  // ── Data / stat colours — UNCHANGED ─────────────────────────────
  amber:       "#FF9E1B",
  amberDim:    "#B86E00",
  green:       "#00E676",
  greenDim:    "#00A050",
  red:         "#FF1744",
  redDim:      "#B00020",
  yellow:      "#FFEB3B",
  cyan:        "#00E5FF",
  cyanDim:     "#0096AA",
  magenta:     "#FF4081",
  purple:      "#B388FF",
  white:       "#FFFFFF",
} as const;

// ─────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const fmt = (n: number, d = 2) => n.toFixed(d);
const jitter = (seed: number) =>
  ((Math.sin(seed * 9301 + 49297) * 233280) % 1 + 1) % 1;
const makeSpark = (base: number, amp: number, len = 24) =>
  Array.from({ length: len }, (_, i) => base + amp * Math.sin(i / 3) + amp * 0.4 * jitter(i));

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });

const ageSec = (iso: string) =>
  Math.floor((Date.now() - new Date(iso).getTime()) / 1000);

const ageStr = (s: number) => {
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
};

// ─────────────────────────────────────────────────────────────────────────
// Primitives
// ─────────────────────────────────────────────────────────────────────────

function Panel({
  title, sub, action, children, style, bodyStyle, accent = C.cyan,
}: {
  title: string; sub?: string; action?: ReactNode; children: ReactNode;
  style?: CSSProperties; bodyStyle?: CSSProperties; accent?: string;
}) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, display: "flex", flexDirection: "column", minHeight: 0, minWidth: 0, ...style }}>
      <div style={{ background: C.panelHeader, borderBottom: `1px solid ${C.border}`, height: 18, padding: "0 6px", display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 10, letterSpacing: "0.6px", textTransform: "uppercase", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ background: accent, color: C.bg, padding: "0 4px", fontWeight: 700, fontSize: 9, letterSpacing: "0.5px" }}>{title}</span>
          {sub && <span style={{ color: C.muted, fontSize: 9 }}>{sub}</span>}
        </div>
        {action && <div style={{ color: C.muted, fontSize: 9, display: "flex", gap: 8 }}>{action}</div>}
      </div>
      <div style={{ flex: 1, overflow: "hidden", minHeight: 0, minWidth: 0, ...bodyStyle }}>{children}</div>
    </div>
  );
}

function Delta({ v, pct = false, d = 2, width }: { v: number; pct?: boolean; d?: number; width?: number }) {
  const color = v > 0 ? C.green : v < 0 ? C.red : C.muted;
  const sign = v > 0 ? "+" : "";
  const arrow = v > 0 ? "▲" : v < 0 ? "▼" : "•";
  return (
    <span style={{ color, fontVariantNumeric: "tabular-nums", display: "inline-block", textAlign: "right", width }}>
      {arrow} {sign}{v.toFixed(d)}{pct ? "%" : ""}
    </span>
  );
}

function Spark({ data, color = C.amber, w = 64, h = 14 }: { data: number[]; color?: string; w?: number; h?: number }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const rng = max - min || 1;
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - 1 - ((v - min) / rng) * (h - 2)).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} style={{ display: "inline-block", verticalAlign: "middle" }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1} />
    </svg>
  );
}

function Dot({ color, blink = false }: { color: string; blink?: boolean }) {
  return (
    <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: 6, background: color, marginRight: 4, verticalAlign: 1, animation: blink ? "term-pulse 1.2s ease-in-out infinite" : undefined }} />
  );
}

function SevPill({ sev }: { sev: "P1" | "P2" | "P3" | "P4" }) {
  const color = sev === "P1" ? C.red : sev === "P2" ? C.amber : sev === "P3" ? C.yellow : C.cyan;
  return <span style={{ color: C.bg, background: color, padding: "0 4px", fontWeight: 700, fontSize: 9, letterSpacing: "0.5px" }}>{sev}</span>;
}

type TermStatus = "OPER" | "DEGR" | "FAULT" | "OFFL" | "MAINT";

function StatusPill({ s }: { s: TermStatus }) {
  const map: Record<string, { bg: string; fg: string }> = {
    OPER:  { bg: C.greenDim, fg: C.green },
    DEGR:  { bg: C.amberDim, fg: C.amber },
    FAULT: { bg: C.redDim,   fg: C.red   },
    OFFL:  { bg: C.dim,      fg: C.muted },
    MAINT: { bg: C.cyanDim,  fg: C.cyan  },
  };
  const { fg } = map[s] ?? map.OPER;
  return <span style={{ color: fg, fontWeight: 600 }}><Dot color={fg} />{s}</span>;
}

// ─────────────────────────────────────────────────────────────────────────
// Terminal-local data types
// ─────────────────────────────────────────────────────────────────────────

type TermAsset = {
  id: number; name: string; type: string; plant: string;
  health: number; status: TermStatus; alerts: number;
  delta24h: number; lastSeen: string; spark: number[];
};

type TermAlert = {
  id: number; time: string; sev: "P1" | "P2" | "P3" | "P4";
  asset: string; aid: number; type: string; msg: string;
  ageSec: number; status: "OPEN" | "ACK" | "RES";
};

type TermModel = {
  id: number; name: string; type: string;
  f1: number; auc: number; acc: number; prec: number; rec: number;
  state: "ACTIVE" | "TRAINING" | "STAGING" | "ARCHIVED"; deployed: boolean;
};

type KpiDef = {
  label: string; value: string; delta: number; unit?: string;
  spark: number[]; color: string; pct?: boolean;
};

// ─────────────────────────────────────────────────────────────────────────
// Layout-bar primitives
// ─────────────────────────────────────────────────────────────────────────

function TopStrip({ clock, stats }: { clock: Date; stats: { label: string; value: string; color?: string }[] }) {
  return (
    <div style={{ height: 22, background: C.panelHeader, borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", fontSize: 10, letterSpacing: "0.5px", flexShrink: 0 }}>
      <div style={{ background: C.amber, color: C.bg, padding: "0 8px", height: "100%", display: "flex", alignItems: "center", fontWeight: 800, letterSpacing: "1px" }}>NEXUS</div>
      <div style={{ padding: "0 8px", color: C.muted, borderRight: `1px solid ${C.border}`, height: "100%", display: "flex", alignItems: "center" }}>TELEMETRY INTEL · v0.1.0</div>
      {stats.map((s, i) => (
        <div key={i} style={{ padding: "0 10px", borderRight: `1px solid ${C.border}`, height: "100%", display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: C.muted }}>{s.label}</span>
          <span style={{ color: s.color ?? C.text, fontWeight: 600 }}>{s.value}</span>
        </div>
      ))}
      <div style={{ flex: 1 }} />
      <div style={{ padding: "0 10px", height: "100%", display: "flex", alignItems: "center", gap: 10, color: C.cyan, borderLeft: `1px solid ${C.border}` }}>
        <span style={{ color: C.green, animation: "term-pulse 1.5s ease-in-out infinite" }}>●</span>
        <span>LIVE</span>
        <span style={{ color: C.text, fontVariantNumeric: "tabular-nums" }}>
          {clock.toISOString().slice(0, 10)} {pad(clock.getUTCHours(), 2)}:{pad(clock.getUTCMinutes(), 2)}:{pad(clock.getUTCSeconds(), 2)} UTC
        </span>
      </div>
    </div>
  );
}

function TickerBar({ items }: { items: { sev: string; text: string; val?: string; color?: string }[] }) {
  const all = [...items, ...items];
  return (
    <div style={{ height: 20, background: C.panel, borderBottom: `1px solid ${C.border}`, overflow: "hidden", position: "relative", flexShrink: 0, display: "flex", alignItems: "center" }}>
      <div style={{ background: C.red, color: C.white, padding: "0 6px", height: "100%", display: "flex", alignItems: "center", fontSize: 10, fontWeight: 700, letterSpacing: "1px", flexShrink: 0 }}>ALERTS</div>
      <div style={{ flex: 1, overflow: "hidden", position: "relative", height: "100%" }}>
        <div style={{ display: "inline-flex", alignItems: "center", whiteSpace: "nowrap", animation: "term-ticker 90s linear infinite", height: "100%" }}>
          {all.map((it, i) => {
            const color = it.sev === "P1" ? C.red : it.sev === "P2" ? C.amber : it.sev === "P3" ? C.yellow : C.cyan;
            return (
              <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 8, marginRight: 40, fontSize: 10 }}>
                <SevPill sev={it.sev as "P1" | "P2" | "P3" | "P4"} />
                <span style={{ color: C.text }}>{it.text}</span>
                {it.val && <span style={{ color: it.color ?? color, fontWeight: 600 }}>{it.val}</span>}
                <span style={{ color: C.dim }}>│</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function FunctionKeyBar({ cmd, setCmd }: { cmd: string; setCmd: (s: string) => void }) {
  const keys = [
    { k: "F1", l: "HELP", c: C.cyan }, { k: "F2", l: "DASH", c: C.amber },
    { k: "F3", l: "TLM",  c: C.cyan }, { k: "F4", l: "LBL",  c: C.cyan },
    { k: "F5", l: "FEAT", c: C.cyan }, { k: "F6", l: "MDL",  c: C.cyan },
    { k: "F7", l: "ALRT", c: C.red  }, { k: "F8", l: "AI",   c: C.green },
    { k: "F9", l: "CFG",  c: C.cyan }, { k: "F10", l: "LOG", c: C.cyan  },
    { k: "F12", l: "EXIT", c: C.muted },
  ];
  return (
    <div style={{ height: 22, background: C.panelHeader, borderTop: `1px solid ${C.border}`, display: "flex", alignItems: "center", fontSize: 10, letterSpacing: "0.3px", flexShrink: 0 }}>
      {keys.map((k) => (
        <div key={k.k} style={{ padding: "0 8px", height: "100%", display: "flex", alignItems: "center", gap: 4, borderRight: `1px solid ${C.border}`, cursor: "pointer" }}>
          <span style={{ color: k.c, fontWeight: 700 }}>{k.k}</span>
          <span style={{ color: C.textDim }}>{k.l}</span>
        </div>
      ))}
      <div style={{ flex: 1, height: "100%", display: "flex", alignItems: "center", padding: "0 8px", gap: 6, borderRight: `1px solid ${C.border}` }}>
        <span style={{ color: C.amber, fontWeight: 700 }}>:</span>
        <input
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          placeholder="type command  e.g.  dash  asset 7  alert p1  ai list open p1"
          style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: C.text, fontFamily: "inherit", fontSize: 11, letterSpacing: "0.2px" }}
        />
        <span style={{ color: C.amber, animation: "term-blink 1s steps(1) infinite" }}>▊</span>
      </div>
      <div style={{ padding: "0 8px", height: "100%", display: "flex", alignItems: "center", color: C.muted }}>ENTER ▸ EXEC</div>
    </div>
  );
}

function Seg({ label, value, vColor }: { label: string; value: ReactNode; vColor?: string }) {
  return (
    <div style={{ padding: "0 10px", height: "100%", display: "flex", alignItems: "center", gap: 6, borderRight: `1px solid ${C.border}` }}>
      {label && <span style={{ color: C.muted }}>{label}</span>}
      <span style={{ color: vColor ?? C.text }}>{value}</span>
    </div>
  );
}

function StatusBar({ clock, svc }: { clock: Date; svc: { db: boolean; ws: boolean; mq: boolean; mlf: boolean; s3: boolean } }) {
  const dot = (ok: boolean, label: string) => (
    <span style={{ color: ok ? C.green : C.red }}>● {label}</span>
  );
  return (
    <div style={{ height: 22, background: C.panelHeader, borderTop: `1px solid ${C.border}`, display: "flex", alignItems: "center", fontSize: 10, flexShrink: 0 }}>
      <Seg label="USR" value="admin@nexus.io" vColor={C.cyan} />
      <Seg label="TNT" value="nexus-prod" />
      <Seg label="SVC" value={<span style={{ display: "inline-flex", gap: 8 }}>{dot(svc.db,"DB")} {dot(svc.ws,"WS")} {dot(svc.mq,"MQ")} {dot(svc.mlf,"MLF")} {dot(svc.s3,"S3")}</span>} />
      <div style={{ flex: 1 }} />
      <Seg label="MLFLOW" value={<a href="http://localhost:5001" target="_blank" rel="noreferrer" style={{ color: svc.mlf ? C.cyan : C.muted, textDecoration: "none" }}>:5001</a>} />
      <Seg label="MINIO"  value={<a href="http://localhost:9001" target="_blank" rel="noreferrer" style={{ color: svc.s3 ? C.cyan : C.muted, textDecoration: "none" }}>:9001</a>} />
      <Seg label="API"    value={<a href="http://localhost:8000/docs" target="_blank" rel="noreferrer" style={{ color: C.cyan, textDecoration: "none" }}>:8000/docs</a>} />
      <Seg label="" value={<span style={{ color: C.amber, fontWeight: 700 }}>{pad(clock.getHours(), 2)}:{pad(clock.getMinutes(), 2)}:{pad(clock.getSeconds(), 2)}</span>} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Content panels
// ─────────────────────────────────────────────────────────────────────────

function KpiStrip({ kpis }: { kpis: KpiDef[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${kpis.length}, 1fr)`, gap: 1, height: "100%", background: C.border }}>
      {kpis.map((k) => (
        <div key={k.label} style={{ background: C.panel, padding: "4px 8px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 2, minWidth: 0 }}>
          <div style={{ color: C.muted, fontSize: 9, letterSpacing: "0.7px" }}>{k.label}</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
            <span style={{ color: k.color, fontSize: 18, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{k.value}</span>
            <span style={{ color: C.muted, fontSize: 10 }}>{k.unit}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 10 }}><Delta v={k.delta} pct={k.pct} /></span>
            <Spark data={k.spark} color={k.color} w={48} h={12} />
          </div>
        </div>
      ))}
    </div>
  );
}

function SignalChart() {
  const [d1, setD1] = useState(() => Array.from({ length: 180 }, (_, i) => 50 + 22 * Math.sin(i / 7) + 6 * jitter(i)));
  const [d2, setD2] = useState(() => Array.from({ length: 180 }, (_, i) => 40 + 14 * Math.cos(i / 5) + 8 * Math.sin(i / 3) + 4 * jitter(i + 7)));
  const [d3, setD3] = useState(() => Array.from({ length: 180 }, (_, i) => 70 + 8 * Math.sin(i / 11) + 3 * jitter(i + 13)));

  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now() / 500;
      setD1((a) => [...a.slice(1), 50 + 22 * Math.sin(now) + (Math.random() - 0.5) * 10]);
      setD2((a) => [...a.slice(1), 40 + 14 * Math.cos(now * 1.3) + 8 * Math.sin(now * 2) + (Math.random() - 0.5) * 8]);
      setD3((a) => [...a.slice(1), 70 + 8 * Math.sin(now * 0.7) + (Math.random() - 0.5) * 4]);
    }, 150);
    return () => clearInterval(t);
  }, []);

  const svgPath = (data: number[]) =>
    data.map((v, i) => `${i === 0 ? "M" : "L"} ${((i / (data.length - 1)) * 1000).toFixed(1)} ${(100 - v).toFixed(2)}`).join(" ");

  const curD1 = d1[d1.length - 1];
  const curD2 = d2[d2.length - 1];
  const curD3 = d3[d3.length - 1];

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", minHeight: 0 }}>
      <svg width="100%" height="100%" viewBox="0 0 1000 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, display: "block" }}>
        {[25, 50, 75].map((y) => <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke={C.borderDim} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />)}
        {Array.from({ length: 12 }).map((_, i) => <line key={i} x1={(i * 1000) / 12} y1="0" x2={(i * 1000) / 12} y2="100" stroke={C.borderDim} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />)}
        <rect x="0" y="10" width="1000" height="15" fill={C.red} opacity="0.06" />
        <line x1="0" y1="25" x2="1000" y2="25" stroke={C.red} strokeDasharray="3 3" strokeWidth="0.5" vectorEffect="non-scaling-stroke" opacity="0.6" />
        <path d={svgPath(d1)} fill="none" stroke={C.amber} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <path d={svgPath(d2)} fill="none" stroke={C.cyan}  strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <path d={svgPath(d3)} fill="none" stroke={C.green} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div style={{ position: "absolute", top: 4, right: 4, fontSize: 10, background: C.panel + "EE", padding: "3px 6px", border: `1px solid ${C.border}`, lineHeight: 1.5, fontVariantNumeric: "tabular-nums" }}>
        <div style={{ color: C.amber }}><Dot color={C.amber} /> VIB.X  {fmt(curD1, 2).padStart(6, " ")} g</div>
        <div style={{ color: C.cyan }}><Dot color={C.cyan} /> VIB.Y  {fmt(curD2, 2).padStart(6, " ")} g</div>
        <div style={{ color: C.green }}><Dot color={C.green} /> TEMP   {fmt(curD3, 2).padStart(6, " ")} °C</div>
      </div>
      <div style={{ position: "absolute", left: 2, top: 0, bottom: 0, width: 24, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "2px 0", fontSize: 9, color: C.muted }}>
        <span>100</span><span>75</span><span>50</span><span>25</span><span>0</span>
      </div>
      <div style={{ position: "absolute", left: 24, right: 8, bottom: 2, display: "flex", justifyContent: "space-between", fontSize: 9, color: C.muted }}>
        <span>-60s</span><span>-45s</span><span>-30s</span><span>-15s</span><span>now</span>
      </div>
    </div>
  );
}

function PlantHeat({ assets }: { assets: TermAsset[] }) {
  const healthColor = (h: number, status: string) => {
    if (status === "OFFL") return C.dim;
    if (h >= 85) return C.green;
    if (h >= 70) return C.cyan;
    if (h >= 50) return C.yellow;
    return C.red;
  };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gridAutoRows: "1fr", gap: 2, padding: 4, height: "100%" }}>
      {assets.map((a) => {
        const col = healthColor(a.health, a.status);
        return (
          <div key={a.id} style={{ background: col + "1F", border: `1px solid ${col}`, padding: "3px 5px", display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 0, minWidth: 0 }}>
            <div style={{ color: C.textDim, fontSize: 9, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</div>
            <div style={{ color: col, fontSize: 16, fontWeight: 700, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{a.status === "OFFL" ? "---" : fmt(a.health, 1)}</div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: C.muted }}>
              <span>{a.type}</span>
              <span style={{ color: a.alerts > 0 ? C.amber : C.dim }}>{a.alerts > 0 ? `⚠ ${a.alerts}` : "—"}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AssetGrid({ assets }: { assets: TermAsset[] }) {
  const cols: { k: string; label: string; w: string; align?: string; render: (a: TermAsset) => ReactNode }[] = [
    { k: "id",     label: "ID",     w: "32px",  align: "right", render: (a) => <span style={{ color: C.muted }}>#{a.id}</span> },
    { k: "name",   label: "NAME",   w: "1fr",   render: (a) => <span style={{ color: C.text }}>{a.name}</span> },
    { k: "type",   label: "TYPE",   w: "60px",  render: (a) => <span style={{ color: C.muted }}>{a.type}</span> },
    { k: "plant",  label: "PLT",    w: "40px",  render: (a) => <span style={{ color: C.cyan }}>{a.plant}</span> },
    { k: "health", label: "HLTH",   w: "54px",  align: "right", render: (a) => {
        const c = a.status === "OFFL" ? C.dim : a.health >= 85 ? C.green : a.health >= 70 ? C.cyan : a.health >= 50 ? C.yellow : C.red;
        return <span style={{ color: c, fontWeight: 600 }}>{a.status === "OFFL" ? "---" : fmt(a.health, 1)}</span>;
    }},
    { k: "status", label: "STAT",   w: "60px",  render: (a) => <StatusPill s={a.status} /> },
    { k: "alerts", label: "ALRT",   w: "34px",  align: "right", render: (a) => (
        <span style={{ color: a.alerts === 0 ? C.dim : a.alerts >= 3 ? C.red : C.amber, fontWeight: 600 }}>{a.alerts}</span>
    )},
    { k: "delta",  label: "Δ24H",   w: "74px",  align: "right", render: (a) => <Delta v={a.delta24h} pct d={2} /> },
    { k: "spark",  label: "TREND",  w: "70px",  render: (a) => <Spark data={a.spark} color={a.delta24h >= 0 ? C.green : C.red} w={64} h={12} /> },
    { k: "ls",     label: "LAST",   w: "58px",  render: (a) => <span style={{ color: C.muted }}>{a.lastSeen}</span> },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: cols.map((c) => c.w).join(" "), gap: 8, padding: "3px 8px", background: C.panelHi, borderBottom: `1px solid ${C.border}`, fontSize: 9, color: C.muted, letterSpacing: "0.6px", flexShrink: 0 }}>
        {cols.map((c) => <div key={c.k} style={{ textAlign: c.align as CSSProperties["textAlign"] }}>{c.label}</div>)}
      </div>
      <div style={{ overflow: "auto", flex: 1, minHeight: 0 }}>
        {assets.map((a, i) => (
          <div key={a.id} style={{ display: "grid", gridTemplateColumns: cols.map((c) => c.w).join(" "), gap: 8, padding: "2px 8px", borderBottom: `1px solid ${C.borderDim}`, fontSize: 10.5, background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.012)", alignItems: "center" }}>
            {cols.map((c) => (
              <div key={c.k} style={{ textAlign: c.align as CSSProperties["textAlign"], overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
                {c.render(a)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function AlertsLog({ alerts }: { alerts: TermAlert[] }) {
  const cols = [
    { k: "id",    label: "ID",      w: "40px",  align: "right" },
    { k: "time",  label: "TIME",    w: "58px" },
    { k: "sev",   label: "SEV",     w: "28px" },
    { k: "asset", label: "ASSET",   w: "90px" },
    { k: "type",  label: "TYPE",    w: "130px" },
    { k: "msg",   label: "MESSAGE", w: "1fr" },
    { k: "age",   label: "AGE",     w: "60px",  align: "right" },
    { k: "st",    label: "ST",      w: "36px" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: cols.map((c) => c.w).join(" "), gap: 6, padding: "3px 8px", background: C.panelHi, borderBottom: `1px solid ${C.border}`, fontSize: 9, color: C.muted, letterSpacing: "0.6px", flexShrink: 0 }}>
        {cols.map((c) => <div key={c.k} style={{ textAlign: c.align as CSSProperties["textAlign"] }}>{c.label}</div>)}
      </div>
      <div style={{ overflow: "auto", flex: 1, minHeight: 0 }}>
        {alerts.map((a, i) => {
          const rowBg = a.sev === "P1" ? "rgba(255,23,68,0.08)" : i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.012)";
          const stColor = a.status === "OPEN" ? C.red : a.status === "ACK" ? C.amber : C.muted;
          return (
            <div key={a.id} style={{ display: "grid", gridTemplateColumns: cols.map((c) => c.w).join(" "), gap: 6, padding: "2px 8px", borderBottom: `1px solid ${C.borderDim}`, fontSize: 10.5, background: rowBg, alignItems: "center" }}>
              <div style={{ textAlign: "right", color: C.muted }}>#{a.id}</div>
              <div style={{ color: C.textDim }}>{a.time}</div>
              <div><SevPill sev={a.sev} /></div>
              <div style={{ color: C.cyan, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.asset}</div>
              <div style={{ color: C.amber, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.type}</div>
              <div style={{ color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.msg}</div>
              <div style={{ textAlign: "right", color: C.muted }}>{ageStr(a.ageSec)}</div>
              <div style={{ color: stColor, fontWeight: 600 }}>{a.status}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ModelTable({ models }: { models: TermModel[] }) {
  const cols = [
    { k: "id",    label: "ID",    w: "32px",  align: "right" },
    { k: "name",  label: "NAME",  w: "1fr" },
    { k: "type",  label: "TYPE",  w: "68px" },
    { k: "f1",    label: "F1",    w: "44px",  align: "right" },
    { k: "auc",   label: "AUC",   w: "44px",  align: "right" },
    { k: "acc",   label: "ACC",   w: "44px",  align: "right" },
    { k: "prec",  label: "PREC",  w: "44px",  align: "right" },
    { k: "rec",   label: "REC",   w: "44px",  align: "right" },
    { k: "state", label: "STATE", w: "64px" },
    { k: "dep",   label: "DEP",   w: "28px",  align: "center" },
  ];
  const mc = (v: number) => (v >= 0.85 ? C.green : v >= 0.75 ? C.cyan : v >= 0.65 ? C.amber : C.red);
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: cols.map((c) => c.w).join(" "), gap: 6, padding: "3px 8px", background: C.panelHi, borderBottom: `1px solid ${C.border}`, fontSize: 9, color: C.muted, letterSpacing: "0.6px", flexShrink: 0 }}>
        {cols.map((c) => <div key={c.k} style={{ textAlign: c.align as CSSProperties["textAlign"] }}>{c.label}</div>)}
      </div>
      <div style={{ overflow: "auto", flex: 1 }}>
        {models.map((m, i) => {
          const sc = m.state === "ACTIVE" ? C.green : m.state === "TRAINING" ? C.amber : m.state === "STAGING" ? C.cyan : C.muted;
          return (
            <div key={m.id} style={{ display: "grid", gridTemplateColumns: cols.map((c) => c.w).join(" "), gap: 6, padding: "2px 8px", borderBottom: `1px solid ${C.borderDim}`, fontSize: 10.5, background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.012)", alignItems: "center" }}>
              <div style={{ textAlign: "right", color: C.muted }}>#{m.id}</div>
              <div style={{ color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</div>
              <div style={{ color: C.purple }}>{m.type}</div>
              <div style={{ textAlign: "right", color: mc(m.f1),   fontWeight: 600 }}>{m.f1   > 0 ? fmt(m.f1,   3) : "—"}</div>
              <div style={{ textAlign: "right", color: mc(m.auc),  fontWeight: 600 }}>{m.auc  > 0 ? fmt(m.auc,  3) : "—"}</div>
              <div style={{ textAlign: "right", color: mc(m.acc)              }}>{m.acc  > 0 ? fmt(m.acc,  3) : "—"}</div>
              <div style={{ textAlign: "right", color: mc(m.prec)             }}>{m.prec > 0 ? fmt(m.prec, 3) : "—"}</div>
              <div style={{ textAlign: "right", color: mc(m.rec)              }}>{m.rec  > 0 ? fmt(m.rec,  3) : "—"}</div>
              <div style={{ color: sc, fontWeight: 600 }}>
                {m.state === "TRAINING" ? <span style={{ animation: "term-pulse 1.2s ease-in-out infinite" }}>● {m.state}</span> : <>● {m.state}</>}
              </div>
              <div style={{ textAlign: "center", color: m.deployed ? C.green : C.muted }}>{m.deployed ? "YES" : "—"}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SystemDiag() {
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 30 }, (_, i) => 4 + jitter(i) * 12));
  useEffect(() => {
    const t = setInterval(() => setBars((b) => [...b.slice(1), 4 + Math.random() * 18 + (Math.random() < 0.06 ? 40 : 0)]), 400);
    return () => clearInterval(t);
  }, []);
  const barColor = (v: number) => (v > 50 ? C.red : v > 25 ? C.amber : C.green);
  const maxBar = Math.max(...bars, 10);
  const metrics = [
    { label: "API p50",       value: "6.2ms",   color: C.green },
    { label: "API p95",       value: "28.4ms",  color: C.green },
    { label: "API p99",       value: "84.1ms",  color: C.amber },
    { label: "WS CLIENTS",    value: "3",       color: C.cyan  },
    { label: "WS THROUGHPUT", value: "520 p/s", color: C.cyan  },
    { label: "CELERY QUEUE",  value: "4",       color: C.muted },
    { label: "DB CONNS",      value: "12/40",   color: C.green },
    { label: "MEM",           value: "312 MB",  color: C.green },
    { label: "CPU",           value: "23%",     color: C.green },
    { label: "INGEST LAG",    value: "0.2s",    color: C.green },
  ];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", height: "100%", minHeight: 0 }}>
      <div style={{ padding: 6, borderRight: `1px solid ${C.border}`, display: "flex", flexDirection: "column", gap: 2, minHeight: 0 }}>
        <div style={{ fontSize: 9, color: C.muted, letterSpacing: "0.6px", marginBottom: 2 }}>API LATENCY (LAST 12s) ms</div>
        <div style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: 1, minHeight: 0 }}>
          {bars.map((b, i) => <div key={i} style={{ flex: 1, height: `${Math.max(3, (b / maxBar) * 100)}%`, background: barColor(b), opacity: 0.9 }} />)}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: C.muted }}><span>-12s</span><span>0</span></div>
      </div>
      <div style={{ padding: "4px 6px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 8px", alignContent: "start" }}>
        {metrics.map((m) => (
          <div key={m.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 10, padding: "1px 0", borderBottom: `1px dotted ${C.borderDim}` }}>
            <span style={{ color: C.muted }}>{m.label}</span>
            <span style={{ color: m.color, fontWeight: 600 }}>{m.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ActivityLog({ entries }: { entries: { t: string; lvl: string; src: string; msg: string }[] }) {
  const lvlColor: Record<string, string> = { INF: C.cyan, WRN: C.amber, ERR: C.red };
  return (
    <div style={{ overflow: "auto", height: "100%", padding: "3px 6px" }}>
      {entries.map((e, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: "54px 32px 110px 1fr", gap: 6, fontSize: 10.5, padding: "1px 0", borderBottom: `1px dotted ${C.borderDim}` }}>
          <span style={{ color: C.muted }}>{e.t}</span>
          <span style={{ color: lvlColor[e.lvl] ?? C.muted, fontWeight: 700 }}>{e.lvl}</span>
          <span style={{ color: C.purple }}>{e.src}</span>
          <span style={{ color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.msg}</span>
        </div>
      ))}
    </div>
  );
}

function InspectQueue({ rows }: { rows: { sid: number; sensor: string; score: number; thr: number; ts: string }[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: "32px 1fr 52px 52px 56px", gap: 6, padding: "3px 8px", background: C.panelHi, borderBottom: `1px solid ${C.border}`, fontSize: 9, color: C.muted, letterSpacing: "0.6px", flexShrink: 0 }}>
        <div style={{ textAlign: "right" }}>SID</div><div>SIGNAL</div>
        <div style={{ textAlign: "right" }}>SCORE</div><div style={{ textAlign: "right" }}>THR</div>
        <div style={{ textAlign: "right" }}>TIME</div>
      </div>
      <div style={{ overflow: "auto", flex: 1 }}>
        {rows.map((r, i) => {
          const breach = r.score > r.thr;
          return (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "32px 1fr 52px 52px 56px", gap: 6, padding: "2px 8px", borderBottom: `1px solid ${C.borderDim}`, fontSize: 10.5, background: breach ? "rgba(255,23,68,0.07)" : "transparent", alignItems: "center" }}>
              <div style={{ textAlign: "right", color: C.muted }}>{r.sid}</div>
              <div style={{ color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.sensor}</div>
              <div style={{ textAlign: "right", color: breach ? C.red : C.green, fontWeight: 700 }}>{fmt(r.score, 2)}</div>
              <div style={{ textAlign: "right", color: C.muted }}>{fmt(r.thr, 2)}</div>
              <div style={{ textAlign: "right", color: C.cyan }}>{r.ts}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Status/type mappers
// ─────────────────────────────────────────────────────────────────────────

const STATUS_MAP: Record<string, TermStatus> = {
  operational: "OPER", degraded: "DEGR", fault: "FAULT",
  offline: "OFFL", maintenance: "MAINT",
};

const EXP_STATE_MAP: Record<string, TermModel["state"]> = {
  running: "TRAINING", completed: "ACTIVE", failed: "ARCHIVED", pending: "STAGING",
};

// ─────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────

// Simulated activity log — no backend log endpoint available
const SIM_ACTIVITY = [
  { t: "", lvl: "INF", src: "api.ingest",   msg: "batch sz=1024 sensors accepted" },
  { t: "", lvl: "INF", src: "ws.stream",    msg: "clients subscribed /ws/telemetry" },
  { t: "", lvl: "WRN", src: "ml.predict",   msg: "anomaly score > threshold 0.85" },
  { t: "", lvl: "INF", src: "alert.engine", msg: "rule evaluation cycle complete" },
  { t: "", lvl: "INF", src: "scheduler",    msg: "data quality task enqueued" },
  { t: "", lvl: "INF", src: "api.assets",   msg: "health scores updated" },
  { t: "", lvl: "INF", src: "auth.jwt",     msg: "token refresh admin@nexus.io" },
  { t: "", lvl: "INF", src: "api.models",   msg: "predict model → NORMAL" },
  { t: "", lvl: "WRN", src: "db.timescale", msg: "chunk compression lag detected" },
  { t: "", lvl: "INF", src: "api.labels",   msg: "label session activity" },
  { t: "", lvl: "INF", src: "celery.beat",  msg: "quality score task completed" },
  { t: "", lvl: "ERR", src: "alert.engine", msg: "P1 alert triggered — asset threshold exceeded" },
];

export default function TerminalPage() {
  const [clock, setClock] = useState<Date>(DEMO_CLOCK);
  const [cmd, setCmd] = useState("");
  const [svc, setSvc] = useState({ db: false, ws: false, mq: false, mlf: false, s3: false });
  const [actLog, setActLog] = useState(() =>
    SIM_ACTIVITY.map((e, i) => ({
      ...e,
      t: new Date(Date.now() - i * 13_000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }),
    }))
  );

  // ── Clock ──────────────────────────────────────────────────────────────
  useEffect(() => {
    setClock(new Date());
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // ── Activity log: prepend new entry every 8s ───────────────────────────
  useEffect(() => {
    const t = setInterval(() => {
      const template = SIM_ACTIVITY[Math.floor(Math.random() * SIM_ACTIVITY.length)];
      const lvls = ["INF", "INF", "INF", "WRN", "ERR"];
      const lvl = lvls[Math.floor(Math.random() * lvls.length)];
      setActLog((prev) => [
        { ...template, lvl, t: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) },
        ...prev.slice(0, 29),
      ]);
    }, 8_000);
    return () => clearInterval(t);
  }, []);

  // ── Data queries ──────────────────────────────────────────────────────
  const { data: overview } = useQuery({
    queryKey: ["terminal-overview"],
    queryFn: async () => (await nexusApi.stats.overview()).data ?? null,
    refetchInterval: 10_000,
  });

  const { data: apiAssets } = useQuery({
    queryKey: ["terminal-assets"],
    queryFn: async () => (await nexusApi.assets.list()).data ?? [],
    refetchInterval: 15_000,
  });

  const { data: apiAlerts } = useQuery({
    queryKey: ["terminal-alerts"],
    queryFn: async () => (await nexusApi.alerts.list({ status: "open" })).data ?? [],
    refetchInterval: 10_000,
  });

  const { data: apiModels } = useQuery({
    queryKey: ["terminal-models"],
    queryFn: async () => (await nexusApi.models.list()).data ?? [],
    refetchInterval: 30_000,
  });

  const { data: apiPlants } = useQuery({
    queryKey: ["terminal-plants"],
    queryFn: async () => (await nexusApi.plants.list()).data ?? [],
    staleTime: 120_000,
  });

  // ── Service health probes ─────────────────────────────────────────────
  useEffect(() => {
    const probe = async () => {
      const dbOk = !!overview;
      let mlfOk = false;
      let s3Ok = false;
      try { await fetch("http://localhost:5001", { mode: "no-cors", signal: AbortSignal.timeout(2000) }); mlfOk = true; } catch {}
      try { await fetch("http://localhost:9001/minio/health/live", { mode: "no-cors", signal: AbortSignal.timeout(2000) }); s3Ok = true; } catch {}
      setSvc({ db: dbOk, ws: dbOk, mq: dbOk, mlf: mlfOk, s3: s3Ok });
    };
    probe();
    const t = setInterval(probe, 30_000);
    return () => clearInterval(t);
  }, [overview]);

  // ── Data transforms ───────────────────────────────────────────────────

  const plantLabel = useMemo(() => {
    const m: Record<number, string> = {};
    (apiPlants ?? []).forEach((p, i) => {
      m[p.id] = `PLT-${String.fromCharCode(65 + i)}`; // PLT-A, PLT-B, …
    });
    return m;
  }, [apiPlants]);

  const alertsByAsset = useMemo(() =>
    (apiAlerts ?? []).reduce((acc, a) => { acc[a.asset_id] = (acc[a.asset_id] ?? 0) + 1; return acc; }, {} as Record<number, number>),
    [apiAlerts]
  );

  const assets: TermAsset[] = useMemo(() =>
    (apiAssets ?? []).map((a) => {
      const s = STATUS_MAP[a.status] ?? "OPER";
      return {
        id:       a.id,
        name:     a.name.toUpperCase(),
        type:     a.asset_type.toUpperCase().slice(0, 6),
        plant:    plantLabel[a.plant_id] ?? `PLT-${a.plant_id}`,
        health:   a.health_score,
        status:   s,
        alerts:   alertsByAsset[a.id] ?? 0,
        delta24h: s === "FAULT" ? -(6 + jitter(a.id) * 8) : s === "DEGR" ? -(1 + jitter(a.id + 1) * 3) : jitter(a.id + 2) * 0.5,
        lastSeen: clock.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }),
        spark:    makeSpark(a.health_score, s === "FAULT" ? 6 : s === "DEGR" ? 3 : 1.5),
      };
    }),
    [apiAssets, alertsByAsset, plantLabel, clock]
  );

  const assetNameById = useMemo(() =>
    Object.fromEntries(assets.map((a) => [a.id, a.name])),
    [assets]
  );

  const alerts: TermAlert[] = useMemo(() =>
    (apiAlerts ?? []).slice(0, 20).map((a) => ({
      id:     a.id,
      time:   fmtTime(a.created_at),
      sev:    a.severity as "P1" | "P2" | "P3" | "P4",
      asset:  assetNameById[a.asset_id] ?? `ASSET-${a.asset_id}`,
      aid:    a.asset_id,
      type:   a.title.replace(/\s+/g, "_").toUpperCase().slice(0, 20),
      msg:    a.message,
      ageSec: ageSec(a.created_at),
      status: a.status === "open" ? "OPEN" : "RES",
    })),
    [apiAlerts, assetNameById]
  );

  const models: TermModel[] = useMemo(() =>
    (apiModels ?? []).map((m) => ({
      id:       m.id,
      name:     (m.experiment?.name ?? `MODEL-${m.id}`).toUpperCase(),
      type:     (m.experiment?.model_type ?? "RF").toUpperCase(),
      f1:       m.metrics_json.f1 ?? 0,
      auc:      m.metrics_json.roc_auc ?? 0,
      acc:      m.metrics_json.accuracy ?? 0,
      prec:     m.metrics_json.precision ?? 0,
      rec:      m.metrics_json.recall ?? 0,
      state:    m.is_deployed ? "ACTIVE" : (EXP_STATE_MAP[m.experiment?.status ?? ""] ?? "STAGING"),
      deployed: m.is_deployed,
    })),
    [apiModels]
  );

  // ── Inspect queue: alerts with sensor_id ─────────────────────────────
  const inspectRows = useMemo(() =>
    (apiAlerts ?? [])
      .filter((a) => a.sensor_id != null)
      .slice(0, 9)
      .map((a) => ({
        sid:    a.sensor_id!,
        sensor: `${assetNameById[a.asset_id] ?? `ASSET-${a.asset_id}`}/SID-${a.sensor_id}`,
        score:  a.severity === "P1" ? 0.92 + jitter(a.id) * 0.06 : a.severity === "P2" ? 0.78 + jitter(a.id) * 0.10 : 0.55 + jitter(a.id) * 0.15,
        thr:    0.75,
        ts:     fmtTime(a.created_at),
      })),
    [apiAlerts, assetNameById]
  );

  // ── Derived counts ────────────────────────────────────────────────────
  const p1 = useMemo(() => (apiAlerts ?? []).filter((a) => a.severity === "P1").length, [apiAlerts]);
  const p2 = useMemo(() => (apiAlerts ?? []).filter((a) => a.severity === "P2").length, [apiAlerts]);
  const p3 = useMemo(() => (apiAlerts ?? []).filter((a) => a.severity === "P3").length, [apiAlerts]);
  const deployedCount = useMemo(() => (apiModels ?? []).filter((m) => m.is_deployed).length, [apiModels]);

  const telRate = overview?.telemetry_24h
    ? overview.telemetry_24h >= 86_400
      ? `${Math.round(overview.telemetry_24h / 86_400)}`
      : `${Math.round(overview.telemetry_24h / 86_400 * 10) / 10}`
    : "—";

  // ── Top bar stats ─────────────────────────────────────────────────────
  const topStats = [
    { label: "ASSETS",  value: String(overview?.total_assets  ?? assets.length) },
    { label: "SENSORS", value: String(overview?.active_sensors ?? "—") },
    { label: "P1",      value: String(p1),  color: p1  > 0 ? C.red   : undefined },
    { label: "P2",      value: String(p2),  color: p2  > 0 ? C.amber : undefined },
    { label: "P3",      value: String(p3),  color: p3  > 0 ? C.yellow: undefined },
    { label: "HLTH",    value: `${(overview?.avg_health ?? 0).toFixed(1)}%` },
    { label: "PTS/S",   value: telRate },
    { label: "MDLS",    value: `${apiModels?.length ?? 0} · ${deployedCount} DEP` },
  ];

  // ── KPI strip ─────────────────────────────────────────────────────────
  const kpis: KpiDef[] = [
    { label: "ASSETS",      value: String(overview?.total_assets   ?? assets.length), delta: 0, spark: makeSpark(overview?.total_assets ?? 16, 1),   color: C.cyan   },
    { label: "SENSORS",     value: String(overview?.active_sensors ?? "—"),           delta: 0, spark: makeSpark(overview?.active_sensors ?? 52, 2), color: C.cyan   },
    { label: "ALERTS OPEN", value: String(overview?.open_alerts    ?? (apiAlerts ?? []).length), delta: 0, spark: makeSpark(overview?.open_alerts ?? 0, 3), color: C.amber  },
    { label: "P1 CRITICAL", value: String(p1),                                        delta: 0, spark: makeSpark(p1, 0.5),   color: C.red    },
    { label: "DATA PTS/S",  value: telRate,                                            delta: 0, spark: makeSpark(520, 20),   color: C.green  },
    { label: "DEPLOYED ML", value: String(deployedCount),                              delta: 0, spark: makeSpark(deployedCount, 0.3), color: C.purple },
    { label: "AVG HEALTH",  value: (overview?.avg_health ?? 0).toFixed(1), unit: "%", delta: 0, spark: makeSpark(overview?.avg_health ?? 78, 2), color: C.amber, pct: true },
    { label: "OEE",         value: (overview?.fleet_kpis?.avg_oee_pct ?? 0).toFixed(1), unit: "%", delta: 0, spark: makeSpark(overview?.fleet_kpis?.avg_oee_pct ?? 72, 3), color: C.green, pct: true },
  ];

  // ── Alert ticker items ────────────────────────────────────────────────
  const tickerItems = useMemo(() => {
    const items = (apiAlerts ?? []).slice(0, 12).map((a) => ({
      sev:  a.severity,
      text: `${assetNameById[a.asset_id] ?? `ASSET-${a.asset_id}`} ${a.title}`,
    }));
    return items.length > 0 ? items : [{ sev: "P4", text: "ALL SYSTEMS NOMINAL — NO OPEN ALERTS" }];
  }, [apiAlerts, assetNameById]);

  // ── Sorted assets (health ASC) ────────────────────────────────────────
  const sortedAssets = useMemo(() => [...assets].sort((a, b) => a.health - b.health), [assets]);

  return (
    <div
      className="term-root"
      style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}
    >
      <TopStrip clock={clock} stats={topStats} />
      <TickerBar items={tickerItems} />

      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gridTemplateRows: "70px 180px 1fr 150px", gap: 2, padding: 2, background: C.border }}>
        {/* Row 1: KPI strip */}
        <div style={{ gridColumn: "1 / span 12", background: C.panel }}>
          <KpiStrip kpis={kpis} />
        </div>

        {/* Row 2: Live signal + Plant heat + Inspect queue */}
        <Panel title="SIG.LIVE" sub="LIVE TELEMETRY · 3CH · 1Hz" accent={C.amber}
          action={<><span>WINDOW 60s</span><span style={{ color: C.green }}>● STREAM</span></>}
          style={{ gridColumn: "1 / span 6", gridRow: "2" }} bodyStyle={{ padding: 0 }}>
          <SignalChart />
        </Panel>

        <Panel title="PLT.HEAT" sub="ALL ASSETS · HEALTH" accent={C.cyan}
          action={<span style={{ color: C.muted }}>{assets.length} cells</span>}
          style={{ gridColumn: "7 / span 3", gridRow: "2" }} bodyStyle={{ padding: 0 }}>
          <PlantHeat assets={assets} />
        </Panel>

        <Panel title="INSPECT.Q" sub="ML SCORES · PENDING" accent={C.purple}
          action={<span style={{ color: C.amber }}>{inspectRows.length} flagged</span>}
          style={{ gridColumn: "10 / span 3", gridRow: "2" }} bodyStyle={{ padding: 0 }}>
          <InspectQueue rows={inspectRows} />
        </Panel>

        {/* Row 3: Asset blotter + Alert log */}
        <Panel title="ASSETS" sub="ALL · SORTED HEALTH ASC" accent={C.amber}
          action={<><span>▼ HLTH</span><span style={{ color: C.green }}>▲ PLT</span><span>FILTER: —</span></>}
          style={{ gridColumn: "1 / span 6", gridRow: "3" }} bodyStyle={{ padding: 0 }}>
          <AssetGrid assets={sortedAssets} />
        </Panel>

        <Panel title="ALERTS" sub={`OPEN · LATEST ${alerts.length}`} accent={C.red}
          action={<>
            <span style={{ color: C.red }}>P1 {p1}</span>
            <span style={{ color: C.amber }}>P2 {p2}</span>
            <span style={{ color: C.yellow }}>P3 {p3}</span>
          </>}
          style={{ gridColumn: "7 / span 6", gridRow: "3" }} bodyStyle={{ padding: 0 }}>
          <AlertsLog alerts={alerts} />
        </Panel>

        {/* Row 4: System diag + Models + Activity */}
        <Panel title="SYS.DIAG" sub="API · WS · DB" accent={C.green}
          style={{ gridColumn: "1 / span 4", gridRow: "4" }} bodyStyle={{ padding: 0 }}>
          <SystemDiag />
        </Panel>

        <Panel title="MODELS" sub={`${models.length} · ${deployedCount} DEPLOYED`} accent={C.purple}
          style={{ gridColumn: "5 / span 4", gridRow: "4" }} bodyStyle={{ padding: 0 }}>
          <ModelTable models={models} />
        </Panel>

        <Panel title="ACTIVITY" sub="EVENT STREAM" accent={C.cyan}
          action={<span style={{ color: C.green }}>● TAIL</span>}
          style={{ gridColumn: "9 / span 4", gridRow: "4" }} bodyStyle={{ padding: 0 }}>
          <ActivityLog entries={actLog} />
        </Panel>
      </div>

      <FunctionKeyBar cmd={cmd} setCmd={setCmd} />
      <StatusBar clock={clock} svc={svc} />
    </div>
  );
}
