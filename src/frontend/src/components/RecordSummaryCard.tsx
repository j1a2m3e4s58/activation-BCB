import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

interface RecordSummaryCardProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  badges?: React.ReactNode;
  action?: React.ReactNode;
  details?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export function RecordSummaryCard({
  title,
  subtitle,
  meta,
  badges,
  action,
  details,
  footer,
  className,
  ...props
}: RecordSummaryCardProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-sm",
        className,
      )}
      data-ocid="record_summary_card"
      {...props}
    >
      <div className="border-b border-border bg-muted/20 p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 text-base font-semibold leading-tight text-foreground">
                {title}
              </h3>
              {badges}
            </div>
            {subtitle ? (
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                {subtitle}
              </p>
            ) : null}
            {meta ? <div className="mt-2">{meta}</div> : null}
          </div>
          {action ? <div className="w-full sm:w-auto">{action}</div> : null}
        </div>
      </div>

      {details ? <div className="p-3.5 sm:p-4">{details}</div> : null}
      {footer ? <div className="border-t border-border p-3.5 sm:p-4">{footer}</div> : null}
    </div>
  );
}
