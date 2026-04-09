"use client";

import type { Asset } from "@/lib/api/client";
import { healthColor, statusDot } from "@/lib/utils";
import { useState } from "react";

interface PlantMapProps {
  assets: Asset[];
}

export function PlantMap({ assets }: PlantMapProps) {
  const [hovered, setHovered] = useState<Asset | null>(null);

  return (
    <div className="relative w-full">
      <svg
        viewBox="0 0 420 320"
        className="w-full h-[320px] rounded-lg"
        style={{ background: "radial-gradient(circle at center, #0d1424 0%, #0a0f1e 100%)" }}
      >
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1f2937" strokeWidth="0.5" />
          </pattern>
          <filter id="asset-glow">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>

        <rect width="420" height="320" fill="url(#grid)" />

        {/* Decorative building outlines */}
        <rect x="40" y="60" width="340" height="220" fill="none" stroke="#1f2937" strokeWidth="1" strokeDasharray="4 2" rx="4" />
        <line x1="40" y1="180" x2="380" y2="180" stroke="#1f2937" strokeWidth="0.5" strokeDasharray="2 4" />
        <text x="50" y="80" fill="#6b7280" fontSize="9" fontFamily="JetBrains Mono">BAY A</text>
        <text x="50" y="200" fill="#6b7280" fontSize="9" fontFamily="JetBrains Mono">BAY B</text>

        {/* Asset nodes */}
        {assets.map((a) => {
          const color = healthColor(a.health_score);
          return (
            <g
              key={a.id}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHovered(a)}
              onMouseLeave={() => setHovered(null)}
            >
              <circle
                cx={a.location_x}
                cy={a.location_y}
                r={14}
                fill={color}
                opacity={0.2}
                filter="url(#asset-glow)"
              >
                <animate
                  attributeName="r"
                  values="14;20;14"
                  dur="2.5s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  values="0.2;0.05;0.2"
                  dur="2.5s"
                  repeatCount="indefinite"
                />
              </circle>
              <circle
                cx={a.location_x}
                cy={a.location_y}
                r={8}
                fill={color}
                stroke="#0a0f1e"
                strokeWidth={2}
              />
              <circle
                cx={a.location_x}
                cy={a.location_y}
                r={3}
                fill="#f9fafb"
              />
              <text
                x={a.location_x}
                y={a.location_y + 26}
                textAnchor="middle"
                fill="#6b7280"
                fontSize="8"
                fontFamily="JetBrains Mono"
              >
                {a.name}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="absolute top-2 right-2 panel p-3 text-xs pointer-events-none min-w-[180px]">
          <div className="font-medium text-nexus-text mb-1">{hovered.name}</div>
          <div className="text-nexus-muted flex items-center gap-1 mb-2">
            <span className={`w-1.5 h-1.5 rounded-full ${statusDot(hovered.status)}`} />
            {hovered.status}
          </div>
          <div className="font-mono text-nexus-accent">
            Health: {hovered.health_score.toFixed(1)}%
          </div>
          <div className="text-nexus-muted">{hovered.asset_type} · {hovered.model_number}</div>
        </div>
      )}
    </div>
  );
}
