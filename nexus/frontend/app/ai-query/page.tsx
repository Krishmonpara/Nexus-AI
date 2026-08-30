"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Clock,
  Database,
  DollarSign,
  MessageSquare,
  Send,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GlowButton } from "@/components/ui/glowing-button";
import { Panel } from "@/components/ui/Panel";
import { nexusApi, type AgentBrief, type AIQueryResponse, type AIToolCall } from "@/lib/api/client";
import { cn, formatTime } from "@/lib/utils";

interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  mock?: boolean;
  tool_calls?: AIToolCall[];
}

const SUGGESTED_QUERIES = [
  "Which assets have the lowest health scores right now?",
  "Show me fleet OEE, MTBF, and MTTR",
  "List all P1 alerts from the past 7 days",
  "What is the current availability across all assets?",
  "Which assets are in fault or degraded state?",
  "Get sensor statistics for sensor 1",
];

const TOOL_LABELS: Record<string, string> = {
  get_asset_list:    "Asset Registry",
  get_fleet_kpis:    "Fleet KPIs",
  get_asset_kpis:    "Asset KPIs",
  get_recent_alerts: "Alert History",
  get_sensor_stats:  "Sensor Statistics",
};

export default function AIQueryPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: history } = useQuery({
    queryKey: ["ai-history"],
    queryFn: async () => (await nexusApi.ai.history()).data ?? [],
  });

  const queryMutation = useMutation({
    mutationFn: async (q: string) => {
      const res = await nexusApi.ai.query(q);
      return res.data as AIQueryResponse | null;
    },
    onSuccess: (data) => {
      if (data) {
        setMessages((m) => [
          ...m,
          {
            role: "assistant",
            content: data.answer,
            timestamp: data.timestamp,
            mock: data.mock,
            tool_calls: data.tool_calls ?? [],
          },
        ]);
      }
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, queryMutation.isPending]);

  const send = (text?: string) => {
    const q = text ?? input;
    if (!q.trim()) return;
    setMessages((m) => [
      ...m,
      { role: "user", content: q, timestamp: new Date().toISOString() },
    ]);
    queryMutation.mutate(q);
    setInput("");
  };

  return (
    <div className="h-[calc(100vh-5rem-3rem)] flex flex-col">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-nexus-text">AI Query Interface</h1>
        <p className="text-sm text-nexus-muted mt-0.5">
          NEXUS Intelligence — Claude with tool-use access to real plant data
        </p>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 overflow-hidden">
        <Panel title="Chat" bodyClassName="p-0 flex flex-col" className="flex flex-col overflow-hidden">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center gap-4">
                <div className="w-16 h-16 rounded-full bg-nexus-accent/10 border border-nexus-accent/30 flex items-center justify-center">
                  <Sparkles className="w-8 h-8 text-nexus-accent" />
                </div>
                <div>
                  <div className="text-nexus-text font-semibold">NEXUS Intelligence</div>
                  <div className="text-sm text-nexus-muted mt-1">
                    Powered by Claude with live tool-use access to your plant database
                  </div>
                </div>
                <div className="flex flex-wrap justify-center gap-2 max-w-xl mt-4">
                  {SUGGESTED_QUERIES.map((q) => (
                    <button
                      key={q}
                      onClick={() => send(q)}
                      className="text-xs px-3 py-1.5 rounded-full border border-nexus-border hover:bg-nexus-border/50 hover:border-nexus-accent/50 text-nexus-muted hover:text-nexus-text transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={cn("flex gap-3", m.role === "user" ? "justify-end" : "justify-start")}>
                {m.role === "assistant" && (
                  <div className="w-7 h-7 rounded-full bg-nexus-accent/20 border border-nexus-accent/40 flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="w-4 h-4 text-nexus-accent" />
                  </div>
                )}
                <div className={cn("max-w-[78%] space-y-1.5", m.role === "user" ? "items-end" : "items-start")}>
                  {/* Tool call trace — only for assistant messages */}
                  {m.role === "assistant" && m.tool_calls && m.tool_calls.length > 0 && (
                    <ToolCallTrace calls={m.tool_calls} />
                  )}
                  <div
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm",
                      m.role === "user"
                        ? "bg-nexus-accent text-nexus-bg"
                        : "bg-nexus-panel2 border border-nexus-border text-nexus-text"
                    )}
                  >
                    <div className="whitespace-pre-wrap">{m.content}</div>
                    <div
                      className={cn(
                        "text-[10px] mt-1.5 font-mono flex items-center gap-2",
                        m.role === "user" ? "text-nexus-bg/70" : "text-nexus-muted"
                      )}
                    >
                      {formatTime(m.timestamp)}
                      {m.mock && (
                        <span className="px-1.5 py-0.5 rounded bg-nexus-warn/20 text-nexus-warn">
                          mock mode
                        </span>
                      )}
                      {m.role === "assistant" && !m.mock && (
                        <span className="px-1.5 py-0.5 rounded bg-nexus-accent/10 text-nexus-accent">
                          tool-use
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {m.role === "user" && (
                  <div className="w-7 h-7 rounded-full bg-nexus-border flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4 text-nexus-muted" />
                  </div>
                )}
              </div>
            ))}

            {queryMutation.isPending && (
              <div className="flex gap-3 justify-start">
                <div className="w-7 h-7 rounded-full bg-nexus-accent/20 border border-nexus-accent/40 flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4 text-nexus-accent animate-pulse" />
                </div>
                <div className="bg-nexus-panel2 border border-nexus-border rounded-lg px-4 py-3">
                  <div className="flex items-center gap-2 text-xs text-nexus-muted font-mono mb-2">
                    <Wrench className="w-3 h-3 animate-spin" />
                    Querying plant database…
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-nexus-accent animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-nexus-accent animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-nexus-accent animate-bounce" />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-nexus-border p-3">
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask NEXUS Intelligence…"
                className="input flex-1"
                disabled={queryMutation.isPending}
              />
              <GlowButton
                type="submit"
                glowColor="#f59e0b"
                disabled={queryMutation.isPending || !input.trim()}
                className="!h-8 font-mono text-xs disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                Send
              </GlowButton>
            </form>
          </div>
        </Panel>

        {/* Right: autonomous brief + capabilities + history */}
        <div className="space-y-4 overflow-y-auto">
          <AutonomousBriefPanel />

          <Panel title="Available Tools">
            <div className="space-y-1.5">
              {Object.entries(TOOL_LABELS).map(([key, label]) => (
                <div key={key} className="flex items-center gap-2 text-xs py-1">
                  <Database className="w-3 h-3 text-nexus-accent shrink-0" />
                  <div>
                    <div className="text-nexus-text font-mono">{label}</div>
                    <div className="text-[10px] text-nexus-muted font-mono">{key}</div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="History" bodyClassName="p-2">
            <div className="space-y-1 max-h-[320px] overflow-y-auto">
              {!history || history.length === 0 ? (
                <div className="text-xs text-nexus-muted py-2 text-center">No history yet</div>
              ) : (
                history.map((h, i) => (
                  <button
                    key={i}
                    onClick={() => send(h.query)}
                    className="w-full text-left p-2 text-xs rounded hover:bg-nexus-border/30 border border-transparent hover:border-nexus-border"
                  >
                    <div className="flex items-center gap-1 text-nexus-muted mb-1">
                      <MessageSquare className="w-3 h-3" />
                      <span className="font-mono">{formatTime(h.timestamp)}</span>
                    </div>
                    <div className="text-nexus-text line-clamp-2">{h.query}</div>
                  </button>
                ))
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

// ── Autonomous Fleet Brief panel ──────────────────────────────────────────────
// Renders the output of the scheduled background agent (nexus.generate_fleet_brief).
// Unlike the chat, no human prompts this — it runs on a Celery beat schedule and
// this panel simply surfaces its latest brief plus the run's observability.

const BRIEF_STATUS: Record<string, { label: string; cls: string }> = {
  ok:             { label: "healthy",        cls: "bg-nexus-accent/15 text-nexus-accent" },
  ungrounded:     { label: "ungrounded",     cls: "bg-nexus-danger/20 text-nexus-danger" },
  incomplete:     { label: "incomplete",     cls: "bg-nexus-warn/20 text-nexus-warn" },
  degraded:       { label: "degraded",       cls: "bg-nexus-warn/20 text-nexus-warn" },
  skipped_budget: { label: "budget reached", cls: "bg-nexus-warn/20 text-nexus-warn" },
  disabled:       { label: "disabled",       cls: "bg-nexus-border text-nexus-muted" },
};

function AutonomousBriefPanel() {
  const { data: brief, isLoading } = useQuery({
    queryKey: ["ai-fleet-brief"],
    queryFn: async () => (await nexusApi.ai.brief()).data as AgentBrief | null,
    refetchInterval: 60_000,
  });

  const status = brief ? (BRIEF_STATUS[brief.status] ?? BRIEF_STATUS.ok) : null;

  return (
    <Panel
      title={
        <span className="flex items-center gap-1.5">
          <Bot className="w-3.5 h-3.5 text-nexus-accent" />
          Autonomous Fleet Brief
        </span>
      }
    >
      {isLoading ? (
        <div className="text-xs text-nexus-muted py-2 text-center">Loading latest brief…</div>
      ) : !brief ? (
        <div className="text-xs text-nexus-muted py-2 text-center">
          No brief yet — the scheduled agent runs hourly.
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Observability badges */}
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
            {status && (
              <span className={cn("px-1.5 py-0.5 rounded", status.cls)}>{status.label}</span>
            )}
            <span
              className={cn(
                "px-1.5 py-0.5 rounded flex items-center gap-1",
                brief.grounded
                  ? "bg-nexus-accent/10 text-nexus-accent"
                  : "bg-nexus-danger/20 text-nexus-danger"
              )}
            >
              {brief.grounded ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
              {brief.grounded ? "grounded" : "ungrounded"}
            </span>
          </div>

          {/* Brief body */}
          <div className="text-xs text-nexus-text whitespace-pre-wrap leading-relaxed max-h-[260px] overflow-y-auto border-l-2 border-nexus-accent/40 pl-2.5">
            {brief.brief}
          </div>

          {/* Run metrics */}
          <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono text-nexus-muted pt-1 border-t border-nexus-border">
            <span className="flex items-center gap-1" title="Estimated cost of this run">
              <DollarSign className="w-3 h-3 text-nexus-accent" />
              {brief.cost_usd.toFixed(4)}
            </span>
            <span className="flex items-center gap-1" title="End-to-end latency">
              <Clock className="w-3 h-3 text-nexus-accent" />
              {(brief.latency_ms / 1000).toFixed(1)}s
            </span>
            <span className="flex items-center gap-1" title="Tokens (in + out)">
              <Wrench className="w-3 h-3 text-nexus-accent" />
              {(brief.input_tokens + brief.output_tokens).toLocaleString()}
            </span>
          </div>
          <div className="text-[10px] font-mono text-nexus-muted">
            {brief.model || "offline"} · {brief.created_at ? formatTime(brief.created_at) : "—"}
          </div>
        </div>
      )}
    </Panel>
  );
}

// ── Tool call trace component ─────────────────────────────────────────────────

function ToolCallTrace({ calls }: { calls: AIToolCall[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border border-nexus-border/50 rounded-lg overflow-hidden text-[11px] font-mono bg-nexus-bg/60">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-nexus-border/30 text-left"
      >
        {open ? <ChevronDown className="w-3 h-3 text-nexus-muted" /> : <ChevronRight className="w-3 h-3 text-nexus-muted" />}
        <Wrench className="w-3 h-3 text-nexus-accent" />
        <span className="text-nexus-muted">
          {calls.length} tool call{calls.length !== 1 ? "s" : ""}:{" "}
          <span className="text-nexus-text">{calls.map((c) => TOOL_LABELS[c.tool] ?? c.tool).join(", ")}</span>
        </span>
      </button>
      {open && (
        <div className="border-t border-nexus-border/50 divide-y divide-nexus-border/30">
          {calls.map((call, i) => (
            <div key={i} className="px-3 py-2 space-y-1">
              <div className="flex items-center gap-2">
                <Database className="w-3 h-3 text-nexus-accent" />
                <span className="text-nexus-accent">{TOOL_LABELS[call.tool] ?? call.tool}</span>
                {Object.keys(call.input).length > 0 && (
                  <span className="text-nexus-muted">
                    ({Object.entries(call.input).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(", ")})
                  </span>
                )}
              </div>
              <div className="text-nexus-muted pl-5 line-clamp-2">
                {typeof call.result === "object"
                  ? Array.isArray(call.result)
                    ? `→ ${call.result.length} row${call.result.length !== 1 ? "s" : ""}`
                    : `→ ${JSON.stringify(call.result).slice(0, 120)}…`
                  : String(call.result)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
