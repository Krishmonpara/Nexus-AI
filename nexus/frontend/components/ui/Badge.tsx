import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface BadgeProps {
  variant?: "p1" | "p2" | "p3" | "p4" | "open" | "resolved" | "operational" | "degraded" | "fault" | "default";
  children: ReactNode;
  className?: string;
}

export function Badge({ variant = "default", children, className }: BadgeProps) {
  return <span className={cn("badge", `badge-${variant}`, className)}>{children}</span>;
}
