"use client";

import { BarChart3, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { nexusApi } from "@/lib/api/client";
import { useAuthStore } from "@/lib/stores/auth";

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [email, setEmail] = useState("admin@nexus.io");
  const [password, setPassword] = useState("nexus123");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await nexusApi.auth.login(email, password);
      if (res.data) {
        setAuth(res.data.user, res.data.access_token);
        toast.success("Welcome back");
        router.push("/dashboard");
      } else {
        toast.error(res.error?.message ?? "Login failed");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-nexus-bg relative overflow-hidden">
      {/* Animated grid background */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            "linear-gradient(#1f2937 1px, transparent 1px), linear-gradient(90deg, #1f2937 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />
      <div className="absolute inset-0 bg-gradient-radial from-nexus-accent/10 via-transparent to-transparent" />

      <div className="relative w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-nexus-accent flex items-center justify-center shadow-glow">
              <BarChart3 className="w-7 h-7 text-nexus-bg" strokeWidth={2.5} />
            </div>
            <div className="text-left">
              <div className="font-mono font-bold text-3xl text-nexus-text tracking-tight">NEXUS</div>
              <div className="text-xs uppercase tracking-widest text-nexus-muted">
                Telemetry Intelligence
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleLogin} className="panel p-6 space-y-4 shadow-glow">
          <div>
            <label className="metric-label mb-1 block">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input w-full"
              required
            />
          </div>
          <div>
            <label className="metric-label mb-1 block">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input w-full"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            <Lock className="w-4 h-4" />
            {loading ? "Authenticating..." : "Sign In"}
          </button>

          <div className="border-t border-nexus-border pt-4 text-xs text-nexus-muted font-mono space-y-1">
            <div className="text-center text-nexus-text mb-2">Demo accounts:</div>
            <div>admin@nexus.io / nexus123</div>
            <div>engineer@nexus.io / nexus123</div>
          </div>
        </form>
      </div>
    </div>
  );
}
