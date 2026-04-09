import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { AppQueryProvider } from "@/lib/hooks/useQueryClient";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "NEXUS — Industrial Telemetry Intelligence",
  description: "Real-time sensor telemetry, labeling, and ML for manufacturing & energy",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-nexus-bg text-nexus-text min-h-screen">
        <AppQueryProvider>
          <AppShell>{children}</AppShell>
          <Toaster
            theme="dark"
            position="top-right"
            toastOptions={{
              style: {
                background: "#111827",
                border: "1px solid #1f2937",
                color: "#f9fafb",
              },
            }}
          />
        </AppQueryProvider>
      </body>
    </html>
  );
}
