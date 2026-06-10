"use client";

import {
  Brush,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface Point {
  t: string | number;
  v: number;
}

interface SeriesSpec {
  name: string;
  color: string;
  data: Point[];
}

interface AnomalyMarker {
  t: number | string;
  label?: string;
}

interface TimeSeriesChartProps {
  series: SeriesSpec[];
  height?: number;
  anomalies?: AnomalyMarker[];
  brush?: boolean;
  unit?: string;
}

const COLORS = ["#f59e0b", "#f59e0b", "#3b82f6", "#a855f7", "#ef4444"];

export function TimeSeriesChart({
  series,
  height = 320,
  anomalies = [],
  brush = true,
  unit,
}: TimeSeriesChartProps) {
  // Merge series on t
  const tMap = new Map<number, Record<string, number | string>>();
  series.forEach((s, i) => {
    s.data.forEach((p) => {
      const t = typeof p.t === "string" ? new Date(p.t).getTime() : p.t;
      const existing = tMap.get(t) ?? { t };
      existing[`s${i}`] = p.v;
      tMap.set(t, existing);
    });
  });
  const merged = Array.from(tMap.values()).sort(
    (a, b) => (a.t as number) - (b.t as number)
  );

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={merged} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
          <XAxis
            dataKey="t"
            stroke="#6b7280"
            fontSize={10}
            tick={{ fill: "#6b7280", fontFamily: "JetBrains Mono" }}
            tickFormatter={(v) =>
              new Date(v).toLocaleTimeString("en-US", {
                hour12: false,
                hour: "2-digit",
                minute: "2-digit",
              })
            }
          />
          <YAxis
            stroke="#6b7280"
            fontSize={10}
            tick={{ fill: "#6b7280", fontFamily: "JetBrains Mono" }}
            label={
              unit
                ? {
                    value: unit,
                    angle: -90,
                    position: "insideLeft",
                    fill: "#6b7280",
                    fontFamily: "JetBrains Mono",
                    fontSize: 10,
                  }
                : undefined
            }
          />
          <Tooltip
            contentStyle={{
              background: "#0a0f1e",
              border: "1px solid #1f2937",
              borderRadius: "6px",
              fontFamily: "JetBrains Mono",
              fontSize: "11px",
            }}
            labelFormatter={(v) => new Date(v as number).toLocaleString()}
          />
          {series.map((s, i) => (
            <Line
              key={s.name}
              type="monotone"
              dataKey={`s${i}`}
              name={s.name}
              stroke={s.color || COLORS[i % COLORS.length]}
              strokeWidth={1.8}
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
          ))}
          {anomalies.map((a, i) => (
            <ReferenceLine
              key={i}
              x={typeof a.t === "string" ? new Date(a.t).getTime() : a.t}
              stroke="#ef4444"
              strokeDasharray="3 3"
              label={{ value: a.label ?? "⚠", fill: "#ef4444", fontSize: 10 }}
            />
          ))}
          {brush && (
            <Brush
              dataKey="t"
              height={24}
              stroke="#f59e0b"
              fill="#0d1424"
              tickFormatter={(v) => new Date(v).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
