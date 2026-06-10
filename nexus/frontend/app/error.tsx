"use client";

import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[NEXUS ERROR]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-nexus-bg relative overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: "radial-gradient(ellipse 60% 40% at 50% 50%, rgba(239,68,68,0.05) 0%, transparent 70%)",
        }}
      />

      <div className="relative text-center space-y-6 px-6 max-w-md">
        {/* Icon */}
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto"
          style={{
            background: "rgba(239,68,68,0.1)",
            border: "1px solid rgba(239,68,68,0.3)",
          }}
        >
          <AlertTriangle className="w-8 h-8 text-red-400" strokeWidth={1.5} />
        </div>

        <div>
          <div className="font-mono font-bold text-xl text-white/80 mb-1 tracking-wide">
            SYSTEM ERROR
          </div>
          <div className="font-mono text-xs text-white/35 leading-relaxed">
            An unexpected error occurred. The platform has logged this incident.
          </div>
          {error.digest && (
            <div className="mt-2 font-mono text-[10px] text-white/20">
              Error ID: {error.digest}
            </div>
          )}
        </div>

        {/* Error message box */}
        <div
          className="px-4 py-3 rounded-lg text-left"
          style={{
            background: "rgba(239,68,68,0.06)",
            border: "1px solid rgba(239,68,68,0.15)",
          }}
        >
          <div className="font-mono text-[11px] text-red-400/80 truncate">
            {error.message || "Unknown error"}
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            onClick={reset}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg font-mono text-xs font-semibold transition-all duration-150 cursor-pointer"
            style={{
              background: "rgba(239,68,68,0.12)",
              border: "1px solid rgba(239,68,68,0.3)",
              color: "#f87171",
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Try Again
          </button>
          <Link
            href="/hub"
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg font-mono text-xs transition-all duration-150"
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              color: "rgba(255,255,255,0.4)",
            }}
          >
            <Home className="w-3.5 h-3.5" />
            Back to Hub
          </Link>
        </div>
      </div>
    </div>
  );
}
