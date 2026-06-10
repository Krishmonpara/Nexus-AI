"use client";

import { BarChart3, ArrowLeft, Home } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-nexus-bg relative overflow-hidden">
      {/* Grid */}
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(245,158,11,1) 1px, transparent 1px), linear-gradient(90deg, rgba(245,158,11,1) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      {/* Glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: "radial-gradient(ellipse 60% 40% at 50% 50%, rgba(245,158,11,0.06) 0%, transparent 70%)",
        }}
      />

      <div className="relative text-center space-y-8 px-6">
        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-4">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{
              background: "rgba(245,158,11,0.12)",
              border: "1px solid rgba(245,158,11,0.3)",
            }}
          >
            <BarChart3 className="w-5 h-5 text-nexus-accent" strokeWidth={2} />
          </div>
          <span className="font-mono font-bold text-xl tracking-widest text-white/80">NEXUS</span>
        </div>

        {/* 404 */}
        <div>
          <div
            className="font-mono font-black text-[8rem] leading-none select-none"
            style={{
              background: "linear-gradient(180deg, rgba(245,158,11,0.7) 0%, rgba(245,158,11,0.1) 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            404
          </div>
          <div className="font-mono text-base text-white/50 mt-2 tracking-widest">
            ROUTE NOT FOUND
          </div>
          <div className="font-mono text-xs text-white/25 mt-2">
            The requested resource does not exist on this platform.
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-center gap-3">
          <Link
            href="/hub"
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg font-mono text-xs font-semibold transition-all duration-150"
            style={{
              background: "rgba(245,158,11,0.15)",
              border: "1px solid rgba(245,158,11,0.35)",
              color: "#f59e0b",
            }}
          >
            <Home className="w-3.5 h-3.5" />
            Back to Hub
          </Link>
          <button
            onClick={() => window.history.back()}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg font-mono text-xs transition-all duration-150 cursor-pointer"
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              color: "rgba(255,255,255,0.45)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Go Back
          </button>
        </div>
      </div>
    </div>
  );
}
