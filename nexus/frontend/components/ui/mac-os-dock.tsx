'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';

interface DockApp {
  id: string;
  name: string;
  icon: React.ReactNode;
  /** Background color for the icon tile */
  color?: string;
  /** Active dot shown when this app is "open" */
  active?: boolean;
}

interface MacOSDockProps {
  apps: DockApp[];
  onAppClick: (appId: string) => void;
  openApps?: string[];
  className?: string;
}

const MacOSDock: React.FC<MacOSDockProps> = ({
  apps,
  onAppClick,
  openApps = [],
  className = '',
}) => {
  const [mouseX, setMouseX] = useState<number | null>(null);
  const [currentScales, setCurrentScales] = useState<number[]>(apps.map(() => 1));
  const [currentPositions, setCurrentPositions] = useState<number[]>([]);
  const dockRef = useRef<HTMLDivElement>(null);
  const iconRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animationFrameRef = useRef<number | undefined>(undefined);
  const lastMouseMoveTime = useRef<number>(0);

  const getResponsiveConfig = useCallback(() => {
    if (typeof window === 'undefined') return { baseIconSize: 48, maxScale: 1.6, effectWidth: 240 };
    const w = window.innerWidth;
    if (w < 640)  return { baseIconSize: 38, maxScale: 1.4, effectWidth: 180 };
    if (w < 1024) return { baseIconSize: 44, maxScale: 1.5, effectWidth: 220 };
    return       { baseIconSize: 52, maxScale: 1.75, effectWidth: 280 };
  }, []);

  const [config, setConfig] = useState(getResponsiveConfig);
  const { baseIconSize, maxScale, effectWidth } = config;
  const minScale = 1.0;
  const baseSpacing = Math.max(4, baseIconSize * 0.1);

  useEffect(() => {
    const onResize = () => setConfig(getResponsiveConfig());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [getResponsiveConfig]);

  const calcTargetScales = useCallback((mx: number | null) => {
    if (mx === null) return apps.map(() => minScale);
    return apps.map((_, i) => {
      const center = i * (baseIconSize + baseSpacing) + baseIconSize / 2;
      const lo = mx - effectWidth / 2;
      const hi = mx + effectWidth / 2;
      if (center < lo || center > hi) return minScale;
      const theta = ((center - lo) / effectWidth) * 2 * Math.PI;
      return minScale + ((1 - Math.cos(Math.min(Math.max(theta, 0), 2 * Math.PI))) / 2) * (maxScale - minScale);
    });
  }, [apps, baseIconSize, baseSpacing, effectWidth, maxScale, minScale]);

  const calcPositions = useCallback((scales: number[]) => {
    let x = 0;
    return scales.map(s => {
      const w = baseIconSize * s;
      const c = x + w / 2;
      x += w + baseSpacing;
      return c;
    });
  }, [baseIconSize, baseSpacing]);

  useEffect(() => {
    const s = apps.map(() => minScale);
    setCurrentScales(s);
    setCurrentPositions(calcPositions(s));
  }, [apps, calcPositions, minScale, config]);

  const animateToTarget = useCallback(() => {
    const targetScales = calcTargetScales(mouseX);
    const targetPositions = calcPositions(targetScales);
    const lerpFactor = mouseX !== null ? 0.2 : 0.12;

    setCurrentScales(prev => prev.map((s, i) => s + (targetScales[i] - s) * lerpFactor));
    setCurrentPositions(prev => prev.map((p, i) => p + (targetPositions[i] - p) * lerpFactor));

    const needsMore =
      currentScales.some((s, i) => Math.abs(s - targetScales[i]) > 0.002) ||
      currentPositions.some((p, i) => Math.abs(p - targetPositions[i]) > 0.1) ||
      mouseX !== null;

    if (needsMore) animationFrameRef.current = requestAnimationFrame(animateToTarget);
  }, [mouseX, calcTargetScales, calcPositions, currentScales, currentPositions]);

  useEffect(() => {
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = requestAnimationFrame(animateToTarget);
    return () => { if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current); };
  }, [animateToTarget]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const now = performance.now();
    if (now - lastMouseMoveTime.current < 16) return;
    lastMouseMoveTime.current = now;
    if (dockRef.current) {
      const rect = dockRef.current.getBoundingClientRect();
      const pad = Math.max(8, baseIconSize * 0.12);
      setMouseX(e.clientX - rect.left - pad);
    }
  }, [baseIconSize]);

  const handleMouseLeave = useCallback(() => setMouseX(null), []);

  const handleAppClick = (appId: string, index: number) => {
    const el = iconRefs.current[index];
    if (el) {
      const bounce = Math.max(-6, -baseIconSize * 0.14);
      el.style.transition = 'transform 0.18s ease-out';
      el.style.transform = `translateY(${bounce}px)`;
      setTimeout(() => { el.style.transform = 'translateY(0px)'; }, 180);
    }
    onAppClick(appId);
  };

  const contentWidth = currentPositions.length > 0
    ? Math.max(...currentPositions.map((p, i) => p + (baseIconSize * currentScales[i]) / 2))
    : apps.length * (baseIconSize + baseSpacing) - baseSpacing;

  const padding = Math.max(8, baseIconSize * 0.16);

  return (
    <div
      ref={dockRef}
      className={`backdrop-blur-xl ${className}`}
      style={{
        width: `${contentWidth + padding * 2}px`,
        background: 'rgba(8, 8, 8, 0.82)',
        borderRadius: `${Math.max(14, baseIconSize * 0.38)}px`,
        border: '1px solid rgba(255,255,255,0.10)',
        boxShadow: `
          0 8px 32px rgba(0,0,0,0.6),
          0 2px 8px rgba(0,0,0,0.4),
          inset 0 1px 0 rgba(255,255,255,0.08),
          inset 0 -1px 0 rgba(0,0,0,0.3)
        `,
        padding: `${padding}px`,
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className="relative" style={{ height: `${baseIconSize}px`, width: '100%' }}>
        {apps.map((app, index) => {
          const scale = currentScales[index] ?? 1;
          const position = currentPositions[index] ?? 0;
          const scaledSize = baseIconSize * scale;
          const isOpen = openApps.includes(app.id) || app.active;
          const iconInnerSize = scaledSize * 0.5;
          const borderRadius = scaledSize * 0.22;

          return (
            <div
              key={app.id}
              ref={el => { iconRefs.current[index] = el; }}
              className="absolute cursor-pointer flex flex-col items-center justify-end"
              title={app.name}
              onClick={() => handleAppClick(app.id, index)}
              style={{
                left: `${position - scaledSize / 2}px`,
                bottom: '0px',
                width: `${scaledSize}px`,
                height: `${scaledSize}px`,
                zIndex: Math.round(scale * 10),
              }}
            >
              {/* Icon tile */}
              <div
                style={{
                  width: scaledSize,
                  height: scaledSize,
                  borderRadius,
                  background: app.color
                    ? `linear-gradient(135deg, ${app.color}28 0%, ${app.color}14 100%)`
                    : 'rgba(245,158,11,0.12)',
                  border: `1px solid ${app.color ? `${app.color}40` : 'rgba(245,158,11,0.25)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: scale > 1.2
                    ? `0 0 ${scaledSize * 0.3}px ${app.color ?? '#f59e0b'}30`
                    : 'none',
                  transition: 'box-shadow 0.15s ease',
                }}
              >
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: iconInnerSize,
                    height: iconInnerSize,
                    color: app.color ?? '#f59e0b',
                  }}
                >
                  {/* Clone the icon element to inject the scaled size */}
                  {React.isValidElement(app.icon)
                    ? React.cloneElement(app.icon as React.ReactElement<React.SVGProps<SVGSVGElement>>, {
                        style: { width: iconInnerSize, height: iconInnerSize },
                        strokeWidth: scale > 1.3 ? 1.5 : 2,
                      })
                    : app.icon}
                </span>
              </div>

              {/* Active dot */}
              {isOpen && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: `${Math.max(-3, -baseIconSize * 0.06)}px`,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: Math.max(3, baseIconSize * 0.065),
                    height: Math.max(3, baseIconSize * 0.065),
                    borderRadius: '50%',
                    backgroundColor: app.color ?? '#f59e0b',
                    boxShadow: `0 0 6px ${app.color ?? '#f59e0b'}`,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MacOSDock;
