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
        // shadcn-compatible tokens — now CSS-variable-backed for light/dark support
        background:  "var(--background)",
        foreground:  "var(--foreground)",
        muted: {
          DEFAULT:    "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        border:      "var(--border)",
        card: {
          DEFAULT:    "var(--card)",
          foreground: "var(--card-foreground)",
        },
        input:       "var(--input)",
        ring:        "var(--ring)",
        primary: {
          DEFAULT:    "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT:    "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        accent: {
          DEFAULT:    "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        destructive: {
          DEFAULT:    "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        popover: {
          DEFAULT:    "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        sidebar: {
          DEFAULT:    "var(--sidebar)",
          foreground: "var(--sidebar-foreground)",
          primary:    "var(--sidebar-primary)",
          accent:     "var(--sidebar-accent)",
          border:     "var(--sidebar-border)",
          ring:       "var(--sidebar-ring)",
        },
        nexus: {
          // ── Backgrounds (neutral dark — was navy) ────────────────────
          bg:           "#171717",   // main background
          panel:        "#262626",   // card / panel surface
          panel2:       "#1c1c1c",   // slightly deeper panel
          // ── Borders ─────────────────────────────────────────────────
          border:       "#404040",
          "border-hi":  "#525252",   // highlighted border
          // ── Text ────────────────────────────────────────────────────
          text:         "#e5e5e5",
          muted:        "#a3a3a3",
          dim:          "#737373",   // very muted
          // ── Primary accent: AMBER ────────────────────────────────────
          accent:       "#f59e0b",   // amber — primary interactive
          "accent-dim": "#d97706",   // darker amber
          // ── Secondary warm tones ─────────────────────────────────────
          amber:        "#f59e0b",   // amber (same as accent)
          cyan:         "#fde68a",   // warm gold — was cyan, now fits warm theme
          gold:         "#fbbf24",   // mid amber/gold
          // ── Semantic colours ────────────────────────────────────────
          warn:         "#f97316",   // orange — differentiated from amber primary
          danger:       "#ef4444",
          success:      "#22c55e",
          info:         "#3b82f6",
          up:           "#22c55e",   // positive delta
          down:         "#ef4444",   // negative delta
        },
      },
      boxShadow: {
        glow:  "0 0 0 1px rgba(245, 158, 11, 0.3), 0 0 24px rgba(245, 158, 11, 0.15)",
        panel: "0 1px 3px 0 rgba(0,0,0,0.5), 0 1px 2px -1px rgba(0,0,0,0.4)",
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
        spotlight: {
          "0%": { opacity: "0", transform: "translate(-72%, -62%) scale(0.5)" },
          "100%": { opacity: "1", transform: "translate(-50%, -40%) scale(1)" },
        },
        "shine-pulse": {
          "0%":  { "background-position": "0% 0%" },
          "50%": { "background-position": "100% 100%" },
          "to":  { "background-position": "0% 0%" },
        },
      },
      animation: {
        pulse_dot:     "pulse_dot 1.5s ease-in-out infinite",
        ticker:        "slide_x 60s linear infinite",
        sweep:         "sweep 2s ease-out forwards",
        spotlight:     "spotlight 2s ease 0.75s 1 forwards",
        "shine-pulse": "shine-pulse var(--shine-pulse-duration, 14s) infinite linear",
      },
    },
  },
  plugins: [],
};

export default config;
