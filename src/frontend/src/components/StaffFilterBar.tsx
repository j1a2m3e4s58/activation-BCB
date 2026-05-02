import { cn } from "@/lib/utils";

interface StaffFilterBarProps {
  searchSlot?: React.ReactNode;
  filterSlot?: React.ReactNode;
  infoSlot?: React.ReactNode;
  actionSlot?: React.ReactNode;
  className?: string;
}

export function StaffFilterBar({
  searchSlot,
  filterSlot,
  infoSlot,
  actionSlot,
  className,
}: StaffFilterBarProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card p-3.5 shadow-sm sm:p-4",
        className,
      )}
      data-ocid="staff_filter_bar"
    >
      <div className="flex flex-col gap-3">
        {(searchSlot || filterSlot) && (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {searchSlot ? <div className="min-w-0 flex-1">{searchSlot}</div> : <div />}
            {filterSlot ? (
              <div className="flex flex-wrap gap-2">{filterSlot}</div>
            ) : null}
          </div>
        )}

        {(infoSlot || actionSlot) && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {infoSlot ? (
              <div className="text-xs text-muted-foreground sm:text-sm">
                {infoSlot}
              </div>
            ) : (
              <div />
            )}
            {actionSlot ? (
              <div className="flex flex-wrap gap-2">{actionSlot}</div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
