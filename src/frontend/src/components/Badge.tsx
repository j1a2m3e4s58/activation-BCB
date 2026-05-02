import { cn } from "@/lib/utils";

type BadgeVariant =
  | "pending"
  | "activated"
  | "exported"
  | "edited"
  | "archived"
  | "cleared"
  | "dormant"
  | "success"
  | "warning"
  | "destructive";

interface BadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  pending: "badge-warning",
  activated: "badge-success",
  exported: "badge-success",
  edited: "rounded-full border border-amber-300/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700",
  archived: "rounded-full border border-slate-300/40 bg-slate-500/10 px-2.5 py-1 text-xs font-semibold text-slate-700",
  cleared: "rounded-full border border-rose-300/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-700",
  dormant: "badge-warning",
  success: "badge-success",
  warning: "badge-warning",
  destructive: "badge-destructive",
};

export function StatusBadge({ variant, children, className }: BadgeProps) {
  return (
    <span className={cn(variantClasses[variant], className)}>{children}</span>
  );
}
