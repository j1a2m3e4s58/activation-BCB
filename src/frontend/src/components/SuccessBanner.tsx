import { cn } from "@/lib/utils";
import { CheckCircle2 } from "lucide-react";

interface SuccessBannerProps {
  title: string;
  description?: string;
  className?: string;
}

export function SuccessBanner({
  title,
  description,
  className,
}: SuccessBannerProps) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-3 text-emerald-700",
        className,
      )}
      data-ocid="success_banner"
    >
      <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        {description ? (
          <p className="mt-1 text-xs leading-relaxed text-emerald-700/90 sm:text-sm">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}
