"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Label } from "@/lib/api/client";

interface Point {
  t: number;
  v: number;
}

interface SelectionRange {
  start: number;
  end: number;
}

interface AnnotationCanvasProps {
  points: Point[];
  labels: Label[];
  onSelect: (range: { t_start: Date; t_end: Date }) => void;
  height?: number;
}

export function AnnotationCanvas({
  points,
  labels,
  onSelect,
  height = 380,
}: AnnotationCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(900);
  const [selection, setSelection] = useState<SelectionRange | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  useEffect(() => {
    const resize = () => {
      if (svgRef.current?.parentElement) {
        setWidth(svgRef.current.parentElement.clientWidth);
      }
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const { tMin, tMax, vMin, vMax, path } = useMemo(() => {
    if (points.length === 0) {
      return { tMin: 0, tMax: 1, vMin: 0, vMax: 1, path: "" };
    }
    const ts = points.map((p) => p.t);
    const vs = points.map((p) => p.v);
    const tMin = Math.min(...ts);
    const tMax = Math.max(...ts);
    const vMin = Math.min(...vs);
    const vMax = Math.max(...vs);
    const pad = 40;
    const innerW = width - pad - 20;
    const innerH = height - pad - 20;

    const path = points
      .map((p, i) => {
        const x = pad + ((p.t - tMin) / (tMax - tMin || 1)) * innerW;
        const y = 20 + innerH - ((p.v - vMin) / (vMax - vMin || 1)) * innerH;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

    return { tMin, tMax, vMin, vMax, path };
  }, [points, width, height]);

  const tToX = (t: number) => {
    const pad = 40;
    const innerW = width - pad - 20;
    return pad + ((t - tMin) / (tMax - tMin || 1)) * innerW;
  };

  const xToT = (x: number) => {
    const pad = 40;
    const innerW = width - pad - 20;
    return tMin + ((x - pad) / innerW) * (tMax - tMin);
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    setSelection({ start: x, end: x });
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    setHoverX(x);
    if (selection) setSelection({ ...selection, end: x });
  };

  const handleMouseUp = () => {
    if (selection && Math.abs(selection.end - selection.start) > 3) {
      const t1 = xToT(Math.min(selection.start, selection.end));
      const t2 = xToT(Math.max(selection.start, selection.end));
      onSelect({ t_start: new Date(t1), t_end: new Date(t2) });
    }
    setSelection(null);
  };

  // Keyboard shortcuts: [ and ]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "[" && hoverX != null) {
        setSelection({ start: hoverX, end: hoverX });
      }
      if (e.key === "]" && selection && hoverX != null) {
        const t1 = xToT(Math.min(selection.start, hoverX));
        const t2 = xToT(Math.max(selection.start, hoverX));
        onSelect({ t_start: new Date(t1), t_end: new Date(t2) });
        setSelection(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hoverX, selection, onSelect]);

  const severityColor = (sev: string): string =>
    ({ P1: "#ef4444", P2: "#f97316", P3: "#f59e0b", P4: "#3b82f6" }[sev] ?? "#6b7280");

  return (
    <svg
      ref={svgRef}
      width={width}
      height={height}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        setSelection(null);
        setHoverX(null);
      }}
      style={{ cursor: "crosshair", background: "#0a0f1e" }}
      className="rounded-md border border-nexus-border"
    >
      {/* Grid */}
      <defs>
        <pattern id="label-grid" width="60" height="40" patternUnits="userSpaceOnUse">
          <path d="M 60 0 L 0 0 0 40" fill="none" stroke="#1f2937" strokeWidth="0.5" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#label-grid)" />

      {/* Existing labels as semi-transparent bands */}
      {labels.map((l) => {
        const x1 = tToX(new Date(l.t_start).getTime());
        const x2 = tToX(new Date(l.t_end).getTime());
        const color = severityColor(l.severity);
        return (
          <g key={l.id}>
            <rect
              x={Math.min(x1, x2)}
              y={20}
              width={Math.abs(x2 - x1)}
              height={height - 40}
              fill={color}
              opacity={0.15}
              stroke={color}
              strokeWidth={1}
            />
            <text
              x={Math.min(x1, x2) + 4}
              y={34}
              fill={color}
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              [{l.severity}] {l.event_type}
            </text>
          </g>
        );
      })}

      {/* Selection rectangle */}
      {selection && (
        <rect
          x={Math.min(selection.start, selection.end)}
          y={20}
          width={Math.abs(selection.end - selection.start)}
          height={height - 40}
          fill="#00d4aa"
          opacity={0.2}
          stroke="#00d4aa"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
      )}

      {/* Signal path */}
      <path d={path} fill="none" stroke="#00d4aa" strokeWidth="1.8" />

      {/* Hover cursor */}
      {hoverX != null && !selection && (
        <line
          x1={hoverX}
          y1={20}
          x2={hoverX}
          y2={height - 20}
          stroke="#6b7280"
          strokeWidth={1}
          strokeDasharray="2 3"
        />
      )}

      {/* Axis labels */}
      <text x={4} y={30} fill="#6b7280" fontSize="10" fontFamily="JetBrains Mono">
        {vMax.toFixed(1)}
      </text>
      <text x={4} y={height - 22} fill="#6b7280" fontSize="10" fontFamily="JetBrains Mono">
        {vMin.toFixed(1)}
      </text>
    </svg>
  );
}
