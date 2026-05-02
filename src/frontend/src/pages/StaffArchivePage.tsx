import { StatusBadge } from "@/components/Badge";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageHeader } from "@/components/PageHeader";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StaffLayout } from "@/components/StaffLayout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  type AlreadyActivated,
  type FollowupRecord,
  type OnlineReactivation,
  unwrapResult,
  useArchivedActivatedAccounts,
  useArchivedFollowups,
  useArchivedReactivations,
  useRestoreActivatedAccounts,
  useRestoreFollowups,
  useRestoreReactivations,
} from "@/lib/backend";
import { ArchiveRestore, CheckCircle2, RefreshCw, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

type ArchiveTab = "followups" | "reactivations" | "activated";

function formatDate(iso?: string) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("en-GH", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StaffArchivePage() {
  return (
    <ProtectedRoute requiredPermission="accessControl">
      <StaffLayout title="Archived Records">
        <ArchiveContent />
      </StaffLayout>
    </ProtectedRoute>
  );
}

function ArchiveContent() {
  const [tab, setTab] = useState<ArchiveTab>("followups");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const followupsQuery = useArchivedFollowups();
  const reactivationsQuery = useArchivedReactivations();
  const activatedQuery = useArchivedActivatedAccounts();

  const restoreFollowups = useRestoreFollowups();
  const restoreReactivations = useRestoreReactivations();
  const restoreActivatedAccounts = useRestoreActivatedAccounts();

  const isLoading =
    followupsQuery.isLoading || reactivationsQuery.isLoading || activatedQuery.isLoading;
  const error =
    followupsQuery.error || reactivationsQuery.error || activatedQuery.error;

  const currentRecords = useMemo(() => {
    if (tab === "followups") {
      return followupsQuery.data ?? [];
    }
    if (tab === "reactivations") {
      return reactivationsQuery.data ?? [];
    }
    return activatedQuery.data ?? [];
  }, [activatedQuery.data, followupsQuery.data, reactivationsQuery.data, tab]);

  const currentIds = currentRecords.map((record) => String(record.id));
  const allSelected = currentIds.length > 0 && currentIds.every((id) => selected.has(id));

  function switchTab(next: ArchiveTab) {
    setTab(next);
    setSelected(new Set());
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(currentIds));
  }

  function toggleOne(id: string) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  async function handleRestoreSelected() {
    const ids = Array.from(selected).map((id) => BigInt(id));
    await handleRestore(ids);
  }

  async function handleRestore(ids: bigint[]) {
    try {
      const result =
        tab === "followups"
          ? await restoreFollowups.mutateAsync(ids)
          : tab === "reactivations"
            ? await restoreReactivations.mutateAsync(ids)
            : await restoreActivatedAccounts.mutateAsync(ids);

      unwrapResult(result);
      setSelected(new Set());
      toast.success(`Restored ${ids.length} archived record${ids.length !== 1 ? "s" : ""}.`);
    } catch (error) {
      toast.error("Restore failed", { description: String(error) });
    }
  }

  if (isLoading) {
    return <LoadingSpinner size="lg" label="Loading archived records..." />;
  }
  if (error) {
    return <ErrorMessage message={String(error)} />;
  }

  return (
    <div className="space-y-5" data-ocid="staff.archives.page">
      <PageHeader
        eyebrow="Master Admin"
        title="Archived Records"
        description="Review soft-archived follow-ups, reactivations, and activated records, then restore them when needed."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant={tab === "followups" ? "default" : "outline"}
              size="sm"
              onClick={() => switchTab("followups")}
            >
              Follow-Ups ({followupsQuery.data?.length ?? 0})
            </Button>
            <Button
              variant={tab === "reactivations" ? "default" : "outline"}
              size="sm"
              onClick={() => switchTab("reactivations")}
            >
              Reactivations ({reactivationsQuery.data?.length ?? 0})
            </Button>
            <Button
              variant={tab === "activated" ? "default" : "outline"}
              size="sm"
              onClick={() => switchTab("activated")}
            >
              Activated ({activatedQuery.data?.length ?? 0})
            </Button>
          </div>
        }
      />

      {selected.size > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{selected.size}</span> archived record{selected.size !== 1 ? "s" : ""} selected.
          </p>
          <Button className="gap-2" onClick={handleRestoreSelected}>
            <ArchiveRestore className="h-4 w-4" />
            Restore Selected
          </Button>
        </div>
      ) : null}

      {currentRecords.length === 0 ? (
        <EmptyState
          icon={ArchiveRestore}
          title="No archived records"
          description="Archived records for the selected section will appear here."
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 px-1">
            <Checkbox checked={allSelected} onCheckedChange={toggleAll} />
            <span className="text-sm text-muted-foreground">Select all in this section</span>
          </div>

          {tab === "followups"
            ? (currentRecords as FollowupRecord[]).map((record) => (
                <article
                  key={String(record.id)}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <Checkbox
                        checked={selected.has(String(record.id))}
                        onCheckedChange={() => toggleOne(String(record.id))}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-foreground">{record.accountName}</p>
                          <StatusBadge variant="archived">Archived</StatusBadge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">{record.accountNumber}</p>
                        <p className="text-sm text-muted-foreground">{record.phoneNumber}</p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Archived: {formatDate(record.archive.archivedAt)} by {record.archive.archivedBy ?? "Staff"}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={() => void handleRestore([record.id])}
                    >
                      <ArchiveRestore className="h-4 w-4" />
                      Restore
                    </Button>
                  </div>
                </article>
              ))
            : null}

          {tab === "reactivations"
            ? (currentRecords as OnlineReactivation[]).map((record) => (
                <article
                  key={String(record.id)}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <Checkbox
                        checked={selected.has(String(record.id))}
                        onCheckedChange={() => toggleOne(String(record.id))}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-foreground">{record.fullName}</p>
                          <StatusBadge variant="archived">Archived</StatusBadge>
                          {Number(record.audit.editedCount) > 0 ? (
                            <StatusBadge variant="edited">Edited</StatusBadge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">{record.accountNumber}</p>
                        <p className="text-sm text-muted-foreground">{record.phoneNumber}</p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Archived: {formatDate(record.archive.archivedAt)} by {record.archive.archivedBy ?? "Staff"}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={() => void handleRestore([record.id])}
                    >
                      <ArchiveRestore className="h-4 w-4" />
                      Restore
                    </Button>
                  </div>
                </article>
              ))
            : null}

          {tab === "activated"
            ? (currentRecords as AlreadyActivated[]).map((record) => (
                <article
                  key={String(record.id)}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <Checkbox
                        checked={selected.has(String(record.id))}
                        onCheckedChange={() => toggleOne(String(record.id))}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-foreground">{record.fullName}</p>
                          <StatusBadge variant="archived">Archived</StatusBadge>
                          <StatusBadge variant="activated">Activated</StatusBadge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">{record.accountNumber}</p>
                        <p className="text-sm text-muted-foreground">{record.phoneNumber}</p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Archived: {formatDate(record.archive.archivedAt)} by {record.archive.archivedBy ?? "Staff"}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={() => void handleRestore([record.id])}
                    >
                      <ArchiveRestore className="h-4 w-4" />
                      Restore
                    </Button>
                  </div>
                </article>
              ))
            : null}
        </div>
      )}
    </div>
  );
}
