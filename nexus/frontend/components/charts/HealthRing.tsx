"use client";

import { healthColor } from "@/lib/utils";

interface HealthRingProps {
  value: number; // 0-100
  label: string;
  sublabel?: string;
  size?: number;
}

export function HealthRing({ value, label, sublabel, size = 120 }: HealthRingProps) {
  const strokeWidth = size * 0.1;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  const offset = circumference - (clamped / 100) * circumference;
  const color = healthColor(clamped);

  return (
    <div
      className="flex flex-col items-center gap-1.5 p-2 rounded-lg hover:bg-nexus-border/30 transition-colors cursor-pointer"
      style={{ width: size + 20 }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <filter id={`glow-${label}`}>
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#1f2937"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{
            transition: "stroke-dashoffset 1s ease-out",
            filter: `url(#glow-${label})`,
          }}
        />
        <text
          x="50%"
          y="48%"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#f9fafb"
          fontSize={size * 0.22}
          fontFamily="JetBrains Mono"
          fontWeight="600"
        >
          {Math.round(clamped)}
        </text>
        <text
          x="50%"
          y="62%"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#6b7280"
          fontSize={size * 0.1}
          fontFamily="JetBrains Mono"
        >
          %
        </text>
      </svg>
      <div className="text-center">
        <div className="text-xs font-medium text-nexus-text truncate max-w-[110px]">{label}</div>
        {sublabel && <div className="text-[10px] text-nexus-muted truncate">{sublabel}</div>}
      </div>
    </div>
  );
}
