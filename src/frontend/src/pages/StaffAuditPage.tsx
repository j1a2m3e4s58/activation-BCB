import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StaffLayout } from "@/components/StaffLayout";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SuccessBanner } from "@/components/SuccessBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type AuditEntry,
  unwrapResult,
  useAuditEntries,
  useClearAuditEntries,
} from "@/lib/backend";
import { ClipboardList, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GH", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function exportAuditCsv(entries: AuditEntry[]) {
  const headers = [
    "Date",
    "Actor Type",
    "Actor",
    "Area",
    "Action",
    "Account Name",
    "Account Number",
    "Reference",
    "Summary",
    "Details",
  ];
  const rows = entries.map((entry) => [
    formatDateTime(entry.createdAt),
    entry.actorType,
    entry.actorName,
    entry.area,
    entry.action,
    entry.accountName ?? "",
    entry.accountNumber ?? "",
    entry.referenceId ?? "",
    entry.summary,
    entry.details?.length ? JSON.stringify(Object.fromEntries(entry.details)) : "",
  ]);
  const csv = [headers, ...rows]
    .map((row) =>
      row
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(","),
    )
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `bcb-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function StaffAuditPage() {
  return (
    <ProtectedRoute requiredPermission="accessControl">
      <StaffLayout title="Audit Log">
        <StaffAuditContent />
      </StaffLayout>
    </ProtectedRoute>
  );
}

function StaffAuditContent() {
  const [search, setSearch] = useState("");
  const [showClearDialog, setShowClearDialog] = useState(false);
  const [clearSuccess, setClearSuccess] = useState(false);
  const { data: filtered = [] } = useAuditEntries(search);
  const clearAuditEntries = useClearAuditEntries();

  async function handleClear() {
    try {
      const result = await clearAuditEntries.mutateAsync();
      unwrapResult(result);
      setShowClearDialog(false);
      setClearSuccess(true);
      toast.success("Audit log cleared.");
    } catch (error) {
      toast.error("Could not clear audit log.", {
        description: String(error),
      });
    }
  }

  function renderDetails(details: AuditEntry["details"]) {
    if (!details) return null;

    const entries = details.filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    );
    if (entries.length === 0) return null;

    return (
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {entries.map(([key, value]) => (
          <div
            key={key}
            className="rounded-lg border border-border bg-muted/30 px-3 py-2"
          >
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {key.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim()}
            </p>
            <p className="mt-1 text-xs font-medium text-foreground sm:text-sm">
              {String(value)}
            </p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5" data-ocid="staff.audit.page">
      <PageHeader
        eyebrow="Master Admin"
        title="Audit Log"
        description="Track important customer and staff actions across the reactivation portal."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => exportAuditCsv(filtered)}
              disabled={filtered.length === 0}
              data-ocid="staff.audit.export_button"
            >
              Export CSV
            </Button>
            <Button
              variant="outline"
              className="gap-2 text-destructive hover:text-destructive"
              onClick={() => setShowClearDialog(true)}
              disabled={filtered.length === 0}
              data-ocid="staff.audit.clear_button"
            >
              <Trash2 className="h-4 w-4" />
              Clear Log
            </Button>
          </div>
        }
      />

      {clearSuccess ? (
        <SuccessBanner
          title="Audit log cleared"
          description="The available audit entries were removed successfully."
        />
      ) : null}

      <div className="flex max-w-xl items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
        <Search className="h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setClearSuccess(false);
          }}
          placeholder="Search actor, action, account, reference..."
          className="border-0 bg-transparent p-0 shadow-none focus-visible:ring-0"
          data-ocid="staff.audit.search_input"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={search.trim() ? "No matching entries" : "No audit entries yet"}
          description={
            !search.trim()
              ? "Actions will appear here as customers and staff use the portal."
              : "Try a different search term or clear the search field."
          }
          action={
            search ? (
              <Button variant="outline" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="grid grid-cols-[150px_150px_1fr] gap-4 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground max-lg:hidden">
            <span>Date</span>
            <span>Actor / Area</span>
            <span>Action Details</span>
          </div>

          <div className="divide-y divide-border">
            {filtered.map((entry) => (
              <article
                key={entry.id}
                className="grid gap-3 px-3.5 py-4 text-sm sm:px-4 lg:grid-cols-[150px_150px_1fr] lg:gap-4"
              >
                <div className="text-muted-foreground">
                  {formatDateTime(entry.createdAt)}
                </div>
                <div>
                  <p className="font-semibold text-foreground">
                    {entry.actorName}
                  </p>
                  <p className="text-xs uppercase tracking-widest text-muted-foreground">
                    {entry.actorType} · {entry.area}
                  </p>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                      {entry.action}
                    </span>
                    {entry.referenceId && (
                      <span className="font-mono text-xs text-muted-foreground">
                        {entry.referenceId}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 font-medium text-foreground">
                    {entry.summary}
                  </p>
                  {(entry.accountName || entry.accountNumber) && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {entry.accountName}
                      {entry.accountNumber ? ` · ${entry.accountNumber}` : ""}
                    </p>
                  )}
                  {renderDetails(entry.details)}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showClearDialog}
        onOpenChange={setShowClearDialog}
        title="Clear all audit log entries?"
        description="This will remove every audit entry currently stored in the active audit log. This action cannot be undone."
        confirmLabel="Clear Log"
        variant="destructive"
        onConfirm={handleClear}
        loading={clearAuditEntries.isPending}
      />
    </div>
  );
}
