import { BANK_LOGO_SRC, BANK_NAME } from "@/lib/branding";
import { cn } from "@/lib/utils";

const sizeClasses = {
  sm: "h-14 w-14 p-0.5",
  md: "h-14 w-14 p-0.5",
  lg: "h-20 w-20 p-1",
  xl: "h-24 w-24 p-1",
} as const;

interface BrandLogoProps {
  size?: keyof typeof sizeClasses;
  className?: string;
}

export function BrandLogo({ size = "md", className }: BrandLogoProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-full border border-primary/20 bg-white shadow-sm ring-4 ring-primary/10",
        sizeClasses[size],
        className,
      )}
    >
      <img
        src={BANK_LOGO_SRC}
        alt={BANK_NAME}
        className="h-full w-full scale-[1.12] object-contain"
      />
    </div>
  );
}
