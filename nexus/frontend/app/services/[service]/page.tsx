"use client";

import { AlertTriangle, ArrowLeft, Box, ExternalLink, FlaskConical, Maximize2, RefreshCw, Server } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ElementType, useEffect, useRef, useState } from "react";

// ── Service registry ──────────────────────────────────────────────────
interface ServiceConfig {
  label: string;
  url: string;
  icon: ElementType;
  color: string;
  description: string;
  note?: string;
}

const SERVICE_MAP: Record<string, ServiceConfig> = {
  api: {
    label: "Backend API — Swagger UI",
    url: "http://localhost:8000/docs",
    icon: Server,
    color: "#00E676",
    description: "FastAPI OpenAPI documentation · REST endpoint explorer",
  },
  mlflow: {
    label: "MLflow — Experiment Tracking",
    url: "http://localhost:5001",
    icon: FlaskConical,
    color: "#A78BFA",
    description: "ML experiment runs · model registry · artifact browser",
    note: "MLflow may block iframe embedding. Use the 'Open in Tab' button if the view is blank.",
  },
  minio: {
    label: "MinIO — Object Storage Console",
    url: "http://localhost:9001",
    icon: Box,
    color: "#F472B6",
    description: "S3-compatible storage · artifact buckets · file browser",
    note: "MinIO console may block iframe embedding. Use the 'Open in Tab' button to access it directly.",
  },
};

type HealthStatus = "up" | "down" | "checking";

function useHealth(url: string): HealthStatus {
  const [status, setStatus] = useState<HealthStatus>("checking");
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        await fetch(url, { mode: "no-cors", signal: AbortSignal.timeout(2000) });
        if (!cancelled) setStatus("up");
      } catch {
        if (!cancelled) setStatus("down");
      }
    };
    check();
    const id = setInterval(check, 10_000);
    return () => { cancelled = true; clearInterval(id); };
  }, [url]);
  return status;
}

// ── Page ──────────────────────────────────────────────────────────────
export default function ServiceViewerPage({
  params,
}: {
  params: { service: string };
}) {
  const cfg = SERVICE_MAP[params.service];
  if (!cfg) notFound();

  const health = useHealth(cfg.url);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeError, setIframeError] = useState(false);
  const [key, setKey] = useState(0); // used to force reload
  const Icon = cfg.icon;

  const reload = () => {
    setIframeError(false);
    setKey((k) => k + 1);
  };

  return (
    <div className="flex flex-col h-full -m-6 overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 py-2.5 bg-nexus-panel2 border-b border-nexus-border shrink-0">
        <Link
          href="/hub"
          className="flex items-center gap-1.5 text-[10px] font-mono text-nexus-muted hover:text-nexus-text transition-colors px-2 py-1 rounded hover:bg-nexus-border/40"
        >
          <ArrowLeft className="w-3 h-3" />
          HUB
        </Link>

        <div className="w-px h-4 bg-nexus-border" />

        {/* Icon + title */}
        <div
          className="w-6 h-6 rounded flex items-center justify-center"
          style={{ backgroundColor: `${cfg.color}18`, border: `1px solid ${cfg.color}40` }}
        >
          <Icon className="w-3.5 h-3.5" style={{ color: cfg.color }} strokeWidth={1.8} />
        </div>
        <div className="flex flex-col leading-none">
          <span className="text-[11px] font-mono font-semibold text-nexus-text">{cfg.label}</span>
          <span className="text-[9px] font-mono text-nexus-muted">{cfg.description}</span>
        </div>

        <div className="flex-1" />

        {/* Health indicator */}
        <div className="flex items-center gap-1.5 text-[9px] font-mono">
          <span
            className={`w-2 h-2 rounded-full ${
              health === "up" ? "bg-nexus-accent animate-pulse_dot" :
              health === "checking" ? "bg-nexus-warn animate-pulse_dot" : "bg-nexus-danger"
            }`}
          />
          <span
            style={{
              color: health === "up" ? "#00d4aa" : health === "checking" ? "#f59e0b" : "#ef4444",
            }}
          >
            {health === "up" ? "ONLINE" : health === "checking" ? "PROBING" : "OFFLINE"}
          </span>
        </div>

        <div className="w-px h-4 bg-nexus-border" />

        {/* URL pill */}
        <span className="text-[9px] font-mono text-nexus-muted bg-nexus-bg border border-nexus-border rounded px-2 py-0.5">
          {cfg.url}
        </span>

        {/* Actions */}
        <button
          onClick={reload}
          className="p-1.5 rounded text-nexus-muted hover:text-nexus-text hover:bg-nexus-border/40 transition-colors"
          title="Reload frame"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>

        <a
          href={cfg.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1 rounded border transition-colors"
          style={{ color: cfg.color, borderColor: `${cfg.color}50`, backgroundColor: `${cfg.color}10` }}
        >
          <ExternalLink className="w-3 h-3" />
          Open in Tab
        </a>

        <a
          href={cfg.url}
          target="_blank"
          rel="noopener noreferrer"
          className="p-1.5 rounded text-nexus-muted hover:text-nexus-text hover:bg-nexus-border/40 transition-colors"
          title="Full screen (open in tab)"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Note banner */}
      {cfg.note && !iframeError && health === "up" && (
        <div className="flex items-start gap-2 px-4 py-2 bg-nexus-warn/5 border-b border-nexus-warn/20 text-[10px] font-mono text-nexus-warn shrink-0">
          <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
          <span>{cfg.note}</span>
        </div>
      )}

      {/* Iframe or status */}
      <div className="flex-1 relative overflow-hidden">
        {health === "down" ? (
          <OfflineState cfg={cfg} />
        ) : iframeError ? (
          <BlockedState cfg={cfg} onRetry={reload} />
        ) : (
          <iframe
            key={key}
            ref={iframeRef}
            src={cfg.url}
            className="w-full h-full border-0"
            title={cfg.label}
            onError={() => setIframeError(true)}
            sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
          />
        )}
      </div>
    </div>
  );
}

function OfflineState({ cfg }: { cfg: ServiceConfig }) {
  const Icon = cfg.icon;
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 bg-nexus-bg">
      <div
        className="w-16 h-16 rounded-xl flex items-center justify-center"
        style={{ backgroundColor: `${cfg.color}10`, border: `1px solid ${cfg.color}30` }}
      >
        <Icon className="w-8 h-8" style={{ color: cfg.color, opacity: 0.5 }} strokeWidth={1.5} />
      </div>
      <div className="text-center">
        <div className="font-mono font-bold text-nexus-text mb-1">{cfg.label}</div>
        <div className="text-sm font-mono text-nexus-danger">SERVICE OFFLINE</div>
        <div className="text-xs font-mono text-nexus-muted mt-2 max-w-xs">
          Could not reach <span className="text-nexus-text">{cfg.url}</span>. Ensure the service is running in Docker Compose.
        </div>
      </div>
      <div className="text-[10px] font-mono text-nexus-muted bg-nexus-panel2 border border-nexus-border rounded px-3 py-2">
        <span className="text-nexus-accent">$</span> docker compose up -d
      </div>
    </div>
  );
}

function BlockedState({ cfg, onRetry }: { cfg: ServiceConfig; onRetry: () => void }) {
  const Icon = cfg.icon;
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 bg-nexus-bg">
      <div
        className="w-16 h-16 rounded-xl flex items-center justify-center"
        style={{ backgroundColor: `${cfg.color}10`, border: `1px solid ${cfg.color}30` }}
      >
        <Icon className="w-8 h-8" style={{ color: cfg.color }} strokeWidth={1.5} />
      </div>
      <div className="text-center">
        <div className="font-mono font-bold text-nexus-text mb-1">{cfg.label}</div>
        <div className="text-sm font-mono text-nexus-warn">IFRAME BLOCKED</div>
        <div className="text-xs font-mono text-nexus-muted mt-2 max-w-sm leading-relaxed">
          This service uses X-Frame-Options or CSP headers that prevent embedding. Open it directly in a new tab.
        </div>
      </div>
      <div className="flex gap-2">
        <a
          href={cfg.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-4 py-2 rounded text-sm font-mono transition-colors"
          style={{ color: cfg.color, backgroundColor: `${cfg.color}15`, border: `1px solid ${cfg.color}40` }}
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Open in New Tab
        </a>
        <button
          onClick={onRetry}
          className="flex items-center gap-2 px-4 py-2 rounded text-sm font-mono text-nexus-muted hover:text-nexus-text hover:bg-nexus-border/40 transition-colors border border-nexus-border"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    </div>
  );
}
