import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface PanelProps {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function Panel({ title, action, className, bodyClassName, children }: PanelProps) {
  return (
    <div className={cn("panel", className)}>
      {(title || action) && (
        <div className="panel-header">
          <div className="text-sm font-semibold text-nexus-text uppercase tracking-wider">
            {title}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className={cn("panel-body", bodyClassName)}>{children}</div>
    </div>
  );
}
