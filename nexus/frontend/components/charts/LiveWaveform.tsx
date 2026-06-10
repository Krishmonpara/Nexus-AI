"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { nexusApi } from "@/lib/api/client";

const LINE_COLORS = ["#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ef4444"];

interface LivePoint {
  t: number;
  [key: string]: number;
}

interface LiveSeries {
  sensorId: number;
  name: string;
  unit: string;
}

export interface SensorMeta {
  id: number;
  name: string;
  unit?: string;
}

interface Props {
  /** If provided, fetch real telemetry for these sensor IDs. Falls back to simulation. */
  sensorIds?: number[];
  /** Optional sensor metadata for display names. Derived from sensorIds when absent. */
  sensors?: SensorMeta[];
}

/** Live waveform that shows real telemetry when sensorIds are provided,
 *  or falls back to animated simulation data. */
export function LiveWaveform({ sensorIds, sensors }: Props) {
  const hasReal = !!sensorIds && sensorIds.length > 0;
  return hasReal ? (
    <RealWaveform sensorIds={sensorIds!} sensorMeta={sensors} />
  ) : (
    <SimulatedWaveform />
  );
}

// ── Real telemetry waveform ───────────────────────────────────────────────────

function RealWaveform({
  sensorIds,
  sensorMeta: sensorMetaProp,
}: {
  sensorIds: number[];
  sensorMeta?: SensorMeta[];
}) {
  const ids = sensorIds.slice(0, 4); // cap at 4 series for legibility

  // Build display names: prefer passed-in metadata, fall back to "Sensor #X"
  const sensorMeta: LiveSeries[] = ids.map((id) => {
    const meta = sensorMetaProp?.find((s) => s.id === id);
    return { sensorId: id, name: meta?.name ?? `Sensor #${id}`, unit: meta?.unit ?? "" };
  });

  // Poll telemetry every 15 s — last 30 minutes at 1-minute resolution
  const { data: telemetryMap } = useQuery({
    queryKey: ["waveform-telemetry", ids],
    queryFn: async () => {
      const now = new Date();
      const from = new Date(now.getTime() - 30 * 60 * 1000);
      const results = await Promise.all(
        ids.map((id) =>
          nexusApi.telemetry.query(id, from, now, "1m").then((r) => ({
            sensorId: id,
            points: r.data?.points ?? [],
          }))
        )
      );
      return results;
    },
    refetchInterval: 15_000,
  });

  // Merge series into a unified time-keyed array
  const merged: LivePoint[] = [];
  if (telemetryMap && telemetryMap.length > 0) {
    // Use first sensor as time backbone
    const backbone = telemetryMap[0].points;
    backbone.forEach((p) => {
      const row: LivePoint = { t: new Date(p.t).getTime() };
      telemetryMap.forEach(({ sensorId, points }) => {
        const match = points.find((q) => q.t === p.t);
        row[`s${sensorId}`] = match?.v ?? 0;
      });
      merged.push(row);
    });
  }

  const series = sensorMeta ?? ids.map((id) => ({ sensorId: id, name: `S#${id}`, unit: "" }));

  return (
    <WaveformChart
      data={merged}
      series={series.map((s, i) => ({
        key: `s${s.sensorId}`,
        name: s.name,
        color: LINE_COLORS[i % LINE_COLORS.length],
      }))}
    />
  );
}

// ── Simulated waveform ────────────────────────────────────────────────────────

function SimulatedWaveform() {
  const [data, setData] = useState<LivePoint[]>([]);
  const phaseRef = useRef(0);

  useEffect(() => {
    const now = Date.now();
    const seed: LivePoint[] = [];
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
    <WaveformChart
      data={data}
      series={[
        { key: "s1", name: "Turbine A1 / Vib",          color: "#f59e0b" },
        { key: "s2", name: "Compressor B1 / Pressure",   color: "#22c55e" },
        { key: "s3", name: "Motor M1 / Temp",             color: "#3b82f6" },
      ]}
    />
  );
}

// ── Shared chart renderer ─────────────────────────────────────────────────────

function WaveformChart({
  data,
  series,
}: {
  data: LivePoint[];
  series: { key: string; name: string; color: string }[];
}) {
  return (
    <div className="w-full h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" />
          <XAxis
            dataKey="t"
            stroke="#6b7280"
            fontSize={10}
            tickFormatter={(v) =>
              new Date(v).toLocaleTimeString("en-US", {
                hour12: false,
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })
            }
            tick={{ fill: "#6b7280", fontFamily: "JetBrains Mono" }}
          />
          <YAxis
            stroke="#6b7280"
            fontSize={10}
            tick={{ fill: "#6b7280", fontFamily: "JetBrains Mono" }}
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
          {series.map(({ key, name, color }) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              name={name}
              stroke={color}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
