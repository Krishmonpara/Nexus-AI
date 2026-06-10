"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { CommandPalette, useCommandPalette } from "@/components/ui/CommandPalette";
import { useAuthStore } from "@/lib/stores/auth";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname    = usePathname();
  const router      = useRouter();
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const { open: cmdOpen, setOpen: setCmdOpen } = useCommandPalette();

  const isAuthRoute     = pathname?.startsWith("/login");
  const isTerminalRoute = pathname?.startsWith("/terminal");

  // Client-side auth guard — redirect unauthenticated users to login.
  // Wait for the persisted store to rehydrate first, otherwise a full page
  // reload redirects to /login before the token is restored from storage.
  useEffect(() => {
    if (!isAuthRoute && !isTerminalRoute && hasHydrated && !token) {
      router.replace("/login");
    }
  }, [token, hasHydrated, isAuthRoute, isTerminalRoute, router]);

  if (isAuthRoute || isTerminalRoute) {
    return <>{children}</>;
  }

  // Hold rendering until the persisted token has rehydrated, then either
  // show the app (token present) or render nothing while redirecting.
  if (!hasHydrated) return null;
  if (!token) return null;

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
