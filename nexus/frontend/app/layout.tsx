import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { WelcomeScreen } from "@/components/welcome-screen";
import { AppQueryProvider } from "@/lib/hooks/useQueryClient";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "NEXUS — Industrial Telemetry Intelligence",
  description: "Real-time sensor telemetry, anomaly detection, and ML ops for manufacturing & energy fleets.",
  keywords: ["industrial IoT", "telemetry", "anomaly detection", "SCADA", "predictive maintenance", "MLops"],
  openGraph: {
    title: "NEXUS — Industrial Telemetry Intelligence",
    description: "Real-time sensor telemetry, anomaly detection, and ML ops for manufacturing & energy fleets.",
    type: "website",
  },
  themeColor: "#f59e0b",
  viewport: "width=device-width, initial-scale=1",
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
          <WelcomeScreen />
          <AppShell>{children}</AppShell>
          <Toaster
            theme="dark"
            position="top-right"
            toastOptions={{
              style: {
                background: "#262626",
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
