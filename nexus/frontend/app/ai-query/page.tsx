"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { MessageSquare, Send, Sparkles, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { nexusApi } from "@/lib/api/client";
import { cn, formatTime } from "@/lib/utils";

interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  mock?: boolean;
}

const SUGGESTED_QUERIES = [
  "Which assets had P1 alerts last week?",
  "Show me the lowest-health assets right now",
  "What's the average plant health across all facilities?",
  "List all operational wind turbines",
  "Are there any critical alerts I should address?",
];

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
      return res.data;
    },
    onSuccess: (data, query) => {
      if (data) {
        setMessages((m) => [
          ...m,
          {
            role: "assistant",
            content: data.answer,
            timestamp: data.timestamp,
            mock: data.mock,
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
          Natural language analysis — NEXUS Intelligence powered by Claude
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
                    Ask me anything about your plants, sensors, or alerts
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
              <div
                key={i}
                className={cn(
                  "flex gap-3",
                  m.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                {m.role === "assistant" && (
                  <div className="w-7 h-7 rounded-full bg-nexus-accent/20 border border-nexus-accent/40 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-nexus-accent" />
                  </div>
                )}
                <div
                  className={cn(
                    "max-w-[75%] rounded-lg px-3 py-2 text-sm",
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
                  </div>
                </div>
                {m.role === "user" && (
                  <div className="w-7 h-7 rounded-full bg-nexus-border flex items-center justify-center shrink-0">
                    <User className="w-4 h-4 text-nexus-muted" />
                  </div>
                )}
              </div>
            ))}

            {queryMutation.isPending && (
              <div className="flex gap-3 justify-start">
                <div className="w-7 h-7 rounded-full bg-nexus-accent/20 border border-nexus-accent/40 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-nexus-accent animate-pulse" />
                </div>
                <div className="bg-nexus-panel2 border border-nexus-border rounded-lg px-3 py-2 text-sm">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-nexus-muted animate-bounce" style={{ animationDelay: "0ms" }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-nexus-muted animate-bounce" style={{ animationDelay: "150ms" }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-nexus-muted animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-nexus-border p-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
              className="flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask NEXUS Intelligence..."
                className="input flex-1"
                disabled={queryMutation.isPending}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={queryMutation.isPending || !input.trim()}
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </div>
        </Panel>

        <Panel title="History" bodyClassName="p-2">
          <div className="space-y-1 max-h-full overflow-y-auto">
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
  );
}
