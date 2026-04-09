"use client";

import { useEffect, useRef, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface SeriesPoint {
  t: number;
  s1: number;
  s2: number;
  s3: number;
}

/** Animated live waveform with 3 simulated sensors — runs client-side. */
export function LiveWaveform() {
  const [data, setData] = useState<SeriesPoint[]>([]);
  const phaseRef = useRef(0);

  useEffect(() => {
    // Seed with 60 points
    const now = Date.now();
    const seed: SeriesPoint[] = [];
    for (let i = 59; i >= 0; i--) {
      const p = (60 - i) * 0.15;
      seed.push({
        t: now - i * 1000,
        s1: 50 + 15 * Math.sin(p) + (Math.random() - 0.5) * 3,
        s2: 75 + 10 * Math.cos(p * 1.3) + (Math.random() - 0.5) * 2,
        s3: 30 + 20 * Math.sin(p * 0.7 + 1) + (Math.random() - 0.5) * 3,
      });
    }
    setData(seed);

    const id = setInterval(() => {
      phaseRef.current += 0.15;
      const p = phaseRef.current;
      setData((prev) => {
        const next = prev.slice(1);
        next.push({
          t: Date.now(),
          s1: 50 + 15 * Math.sin(p) + (Math.random() - 0.5) * 3,
          s2: 75 + 10 * Math.cos(p * 1.3) + (Math.random() - 0.5) * 2,
          s3: 30 + 20 * Math.sin(p * 0.7 + 1) + (Math.random() - 0.5) * 3,
        });
        return next;
      });
    }, 1000);

    return () => clearInterval(id);
  }, []);

  return (
    <div className="w-full h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="grid-glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00d4aa" stopOpacity={0.08} />
              <stop offset="100%" stopColor="#00d4aa" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
          <XAxis
            dataKey="t"
            stroke="#6b7280"
            fontSize={10}
            tickFormatter={(v) => new Date(v).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            tick={{ fill: "#6b7280", fontFamily: "JetBrains Mono" }}
          />
          <YAxis
            stroke="#6b7280"
            fontSize={10}
            tick={{ fill: "#6b7280", fontFamily: "JetBrains Mono" }}
            domain={[0, 110]}
          />
          <Tooltip
            contentStyle={{
              background: "#0a0f1e",
              border: "1px solid #1f2937",
              borderRadius: "6px",
              fontFamily: "JetBrains Mono",
              fontSize: "12px",
            }}
            labelFormatter={(v) => new Date(v as number).toLocaleTimeString()}
          />
          <Legend wrapperStyle={{ fontSize: "11px", fontFamily: "JetBrains Mono" }} />
          <Line
            type="monotone"
            dataKey="s1"
            name="Turbine A1 / Vib"
            stroke="#00d4aa"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="s2"
            name="Compressor B1 / Pressure"
            stroke="#f59e0b"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="s3"
            name="Motor M1 / Temp"
            stroke="#3b82f6"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
