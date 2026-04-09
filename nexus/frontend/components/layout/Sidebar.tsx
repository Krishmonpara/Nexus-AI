"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  Cpu,
  Database,
  LayoutDashboard,
  MessageSquare,
  Tag,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/assets", label: "Assets", icon: Cpu },
  { href: "/telemetry", label: "Telemetry", icon: Activity },
  { href: "/labeling", label: "Labeling", icon: Tag },
  { href: "/features", label: "Features", icon: Database },
  { href: "/models", label: "Models", icon: BrainCircuit },
  { href: "/alerts", label: "Alerts", icon: AlertTriangle },
  { href: "/ai-query", label: "AI Query", icon: MessageSquare },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-60 border-r border-nexus-border bg-nexus-panel2 flex flex-col">
      <div className="p-5 border-b border-nexus-border">
        <Link href="/dashboard" className="flex items-center gap-2 group">
          <div className="w-8 h-8 rounded-md bg-nexus-accent flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-nexus-bg" strokeWidth={2.5} />
          </div>
          <div className="flex flex-col">
            <span className="font-mono font-bold text-lg tracking-tight text-nexus-text group-hover:text-nexus-accent transition-colors">
              NEXUS
            </span>
            <span className="text-[10px] uppercase tracking-widest text-nexus-muted -mt-1">
              Telemetry Intel
            </span>
          </div>
        </Link>
      </div>

      <nav className="flex-1 p-3 space-y-0.5">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname?.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all",
                active
                  ? "bg-nexus-accent/10 text-nexus-accent border-l-2 border-nexus-accent"
                  : "text-nexus-muted hover:text-nexus-text hover:bg-nexus-border/50"
              )}
            >
              <Icon className="w-4 h-4" strokeWidth={active ? 2.5 : 2} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-nexus-border">
        <div className="flex items-center gap-2 text-xs font-mono text-nexus-muted">
          <div className="w-2 h-2 rounded-full bg-nexus-accent animate-pulse_dot" />
          <span>ONLINE · v0.1.0</span>
        </div>
      </div>
    </aside>
  );
}
