"use client";

import { BarChart3, Lock, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { nexusApi } from "@/lib/api/client";
import { useAuthStore } from "@/lib/stores/auth";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@nexus.io", password: "nexus123" },
  { label: "Engineer", email: "engineer@nexus.io", password: "nexus123" },
];

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await nexusApi.auth.login(email, password);
      if (res.data) {
        setAuth(res.data.user, res.data.access_token);
        toast.success("Welcome back");
        router.push("/hub");
      } else {
        toast.error(res.error?.message ?? "Login failed");
      }
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (acct: typeof DEMO_ACCOUNTS[0]) => {
    setEmail(acct.email);
    setPassword(acct.password);
    toast.info(`Demo: ${acct.label} account loaded`);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-nexus-bg relative overflow-hidden">
      {/* Grid background */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(rgba(245,158,11,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(245,158,11,0.15) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      {/* Radial glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: "radial-gradient(ellipse 70% 50% at 50% 60%, rgba(245,158,11,0.08) 0%, transparent 70%)",
        }}
      />

      <div className="relative w-full max-w-sm px-4">
        {/* Brand */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center"
              style={{
                background: "rgba(245,158,11,0.15)",
                border: "1px solid rgba(245,158,11,0.4)",
                boxShadow: "0 0 32px rgba(245,158,11,0.2)",
              }}
            >
              <BarChart3 className="w-6 h-6 text-nexus-accent" strokeWidth={2} />
            </div>
            <div className="text-left">
              <div className="font-mono font-bold text-2xl text-white tracking-widest">NEXUS</div>
              <div className="text-[10px] uppercase tracking-[0.3em] text-white/35 font-mono">
                Industrial Intelligence
              </div>
            </div>
          </div>
        </div>

        {/* Form card */}
        <div
          className="rounded-2xl p-6 space-y-5"
          style={{
            background: "rgba(255,255,255,0.03)",
            border: "1px solid rgba(255,255,255,0.08)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06), 0 24px 48px rgba(0,0,0,0.4)",
          }}
        >
          <div>
            <h1 className="text-base font-mono font-bold text-white/90 mb-0.5">Sign in</h1>
            <p className="text-[11px] font-mono text-white/35">Access your platform</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-white/40 mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="user@nexus.io"
                className="input w-full"
                required
                autoComplete="email"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-white/40 mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input w-full"
                required
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={loading}
            >
              <Lock className="w-4 h-4" />
              {loading ? "Authenticating..." : "Sign In"}
            </button>
          </form>

          {/* Demo account quick-fill */}
          <div
            className="pt-4 border-t"
            style={{ borderColor: "rgba(255,255,255,0.07)" }}
          >
            <div className="flex items-center gap-1.5 mb-2.5">
              <Zap className="w-3 h-3 text-nexus-accent" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-white/30">
                Demo Access
              </span>
            </div>
            <div className="flex gap-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => fillDemo(acct)}
                  className="flex-1 px-3 py-2 rounded-lg text-[10px] font-mono transition-all duration-150 cursor-pointer"
                  style={{
                    background: "rgba(245,158,11,0.07)",
                    border: "1px solid rgba(245,158,11,0.2)",
                    color: "rgba(245,158,11,0.8)",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background = "rgba(245,158,11,0.13)";
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background = "rgba(245,158,11,0.07)";
                  }}
                >
                  {acct.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
