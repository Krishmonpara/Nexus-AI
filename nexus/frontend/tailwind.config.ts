import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      colors: {
        nexus: {
          bg: "#0a0f1e",
          panel: "#111827",
          panel2: "#0d1424",
          border: "#1f2937",
          text: "#f9fafb",
          muted: "#6b7280",
          accent: "#00d4aa",
          "accent-dim": "#00b894",
          warn: "#f59e0b",
          danger: "#ef4444",
          success: "#22c55e",
          info: "#3b82f6",
        },
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(0, 212, 170, 0.3), 0 0 24px rgba(0, 212, 170, 0.15)",
        panel: "0 1px 3px 0 rgba(0,0,0,0.4), 0 1px 2px -1px rgba(0,0,0,0.4)",
      },
      keyframes: {
        pulse_dot: {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.5", transform: "scale(1.4)" },
        },
        slide_x: {
          "0%": { transform: "translateX(100%)" },
          "100%": { transform: "translateX(-100%)" },
        },
        sweep: {
          "0%": { strokeDashoffset: "1000" },
          "100%": { strokeDashoffset: "0" },
        },
      },
      animation: {
        pulse_dot: "pulse_dot 1.5s ease-in-out infinite",
        ticker: "slide_x 60s linear infinite",
        sweep: "sweep 2s ease-out forwards",
      },
    },
  },
  plugins: [],
};

export default config;
