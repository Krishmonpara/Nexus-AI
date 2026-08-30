"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { CommandPalette, useCommandPalette } from "@/components/ui/CommandPalette";
import { useAuthStore } from "@/lib/stores/auth";
import { DEMO_MODE, DEMO_USER } from "@/lib/api/demo";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname    = usePathname();
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const setAuth     = useAuthStore((s) => s.setAuth);
  const { open: cmdOpen, setOpen: setCmdOpen } = useCommandPalette();

  const isTerminalRoute = pathname?.startsWith("/terminal");

  // Demo mode: auto-sign-in so there is no login wall.
  useEffect(() => {
    if (DEMO_MODE && !token) setAuth(DEMO_USER, "demo-token");
  }, [token, setAuth]);

  if (isTerminalRoute) {
    return <>{children}</>;
  }

  // Hold rendering until the persisted token has rehydrated, then either
  // show the app (token present) or render nothing. There is no login page,
  // so an unauthenticated non-demo session simply renders blank.
  // In demo mode the guard is skipped entirely.
  if (!DEMO_MODE && !hasHydrated) return null;
  if (!DEMO_MODE && !token) return null;

  return (
    <>
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          <TopBar onCmdK={() => setCmdOpen(true)} />
          <main className="flex-1 overflow-y-auto p-6">{children}</main>
        </div>
      </div>
    </>
  );
}
