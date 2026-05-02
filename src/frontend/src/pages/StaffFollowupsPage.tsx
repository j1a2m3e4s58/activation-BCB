import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageHeader } from "@/components/PageHeader";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { RecordSummaryCard } from "@/components/RecordSummaryCard";
import { StaffLayout } from "@/components/StaffLayout";
import { StaffFilterBar } from "@/components/StaffFilterBar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  type FollowupRecord,
  unwrapResult,
  useClearFollowups,
  useDeleteFollowups,
  useFollowups,
} from "@/lib/backend";
import {
  Copy,
  Download,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("en-GH", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function exportCSV(records: FollowupRecord[]) {
  const headers = [
    "Account Number",
    "Account Name",
    "Phone Number",
    "Date Submitted",
  ];
  const rows = records.map((r) => [
    r.accountNumber,
    r.accountName,
    r.phoneNumber,
    formatDate(r.createdAt),
  ]);
  const csv = [headers, ...rows]
    .map((row) =>
      row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","),
    )
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "dormant_followups.csv";
  a.click();
  URL.revokeObjectURL(url);
}

type DialogType = "delete" | "clear" | null;
type DateFilter = "all" | "today" | "7days";

function isWithinDateFilter(iso: string, filter: DateFilter) {
  if (filter === "all") return true;
  const created = new Date(iso);
  const now = new Date();

  if (filter === "today") {
    return created.toDateString() === now.toDateString();
  }

  const diff = now.getTime() - created.getTime();
  return diff <= 7 * 24 * 60 * 60 * 1000;
}

export default function StaffFollowupsPage() {
  return (
    <ProtectedRoute requiredPermission="followups">
      <StaffLayout title="Follow-Up Requests">
        <FollowupsContent />
      </StaffLayout>
    </ProtectedRoute>
  );
}

function FollowupsContent() {
  const { data: records = [], isLoading, error } = useFollowups();
  const deleteFollowups = useDeleteFollowups();
  const clearFollowups = useClearFollowups();

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogType>(null);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return records.filter((record) => {
      const matchesQuery =
        !query ||
        record.accountName.toLowerCase().includes(query) ||
        record.accountNumber.toLowerCase().includes(query) ||
        record.phoneNumber.toLowerCase().includes(query);

      return matchesQuery && isWithinDateFilter(record.createdAt, dateFilter);
    });
  }, [dateFilter, records, search]);

  const allIds = useMemo(
    () => filteredRecords.map((r) => String(r.id)),
    [filteredRecords],
  );
  const allSelected = allIds.length > 0 && selected.size === allIds.length;
  const someSelected = selected.size > 0;

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(allIds));
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  async function handleDelete() {
    const ids = Array.from(selected).map((s) => BigInt(s));
    try {
      const result = await deleteFollowups.mutateAsync(ids);
      unwrapResult(result);
      setSelected(new Set());
      setDialog(null);
      toast.success(
        `Deleted ${ids.length} follow-up${ids.length !== 1 ? "s" : ""}.`,
      );
    } catch (err) {
      toast.error("Delete failed", { description: String(err) });
    }
  }

  async function handleClear() {
    try {
      const result = await clearFollowups.mutateAsync();
      unwrapResult(result);
      setSelected(new Set());
      setDialog(null);
      toast.success("All follow-up records cleared.");
    } catch (err) {
      toast.error("Clear failed", { description: String(err) });
    }
  }

  async function copyPhoneNumber(phoneNumber: string) {
    try {
      await navigator.clipboard.writeText(phoneNumber);
      toast.success("Phone number copied.");
    } catch {
      toast.error("Could not copy phone number.");
    }
  }

  if (isLoading) {
    return <LoadingSpinner size="lg" label="Loading follow-up requests..." />;
  }
  if (error) return <ErrorMessage message={String(error)} />;

  return (
    <div className="space-y-5" data-ocid="followups.page">
      <PageHeader
        title="Follow-Up Requests"
        description={`${filteredRecords.length} visible record${
          filteredRecords.length !== 1 ? "s" : ""
        }${filteredRecords.length !== records.length ? ` of ${records.length} total` : ""}${
          someSelected ? ` | ${selected.size} selected` : ""
        }`}
        actions={
          <>
            {someSelected && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setDialog("delete")}
                className="gap-2"
                data-ocid="followups.delete_button"
              >
                <Trash2 className="h-4 w-4" />
                Delete ({selected.size})
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportCSV(filteredRecords)}
              disabled={filteredRecords.length === 0}
              className="gap-2"
              data-ocid="followups.export_button"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDialog("clear")}
              disabled={records.length === 0}
              className="gap-2 text-destructive hover:text-destructive"
              data-ocid="followups.clear_button"
            >
              <RotateCcw className="h-4 w-4" />
              Clear All
            </Button>
          </>
        }
      />

      <StaffFilterBar
        searchSlot={
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search by account name, account number, or phone..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
              data-ocid="followups.search_input"
            />
          </div>
        }
        filterSlot={
          <>
            {[
              { key: "all", label: "All" },
              { key: "today", label: "Today" },
              { key: "7days", label: "Last 7 Days" },
            ].map((filter) => (
              <Button
                key={filter.key}
                variant={dateFilter === filter.key ? "default" : "outline"}
                size="sm"
                className="flex-1 sm:flex-none"
                onClick={() => setDateFilter(filter.key as DateFilter)}
                data-ocid={`followups.filter.${filter.key}`}
              >
                {filter.label}
              </Button>
            ))}
          </>
        }
        infoSlot={
          <>
            <span className="font-semibold text-foreground">
              {filteredRecords.length}
            </span>{" "}
            visible follow-up request{filteredRecords.length !== 1 ? "s" : ""}
            {filteredRecords.length !== records.length
              ? ` of ${records.length} total`
              : ""}
            {someSelected ? ` · ${selected.size} selected` : ""}
          </>
        }
      />

      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={Users}
          title={records.length === 0 ? "No follow-up requests" : "No matching follow-up requests"}
          description={
            records.length === 0
              ? "Follow-up requests from customers will appear here."
              : "Try a different search term or date filter."
          }
          action={
            records.length === 0 ? null : (
              <Button variant="outline" onClick={() => {
                setSearch("");
                setDateFilter("all");
              }}>
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="hidden md:block overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full text-sm" data-ocid="followups.table">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="w-10 px-4 py-3">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={toggleAll}
                      aria-label="Select all"
                      data-ocid="followups.select_all_checkbox"
                    />
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Account Number
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Account Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Phone Number
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Date Submitted
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((record, idx) => {
                  const sid = String(record.id);
                  const isChecked = selected.has(sid);
                  return (
                    <tr
                      key={sid}
                      className={`border-b border-border last:border-0 transition-colors ${
                        isChecked ? "bg-primary/5" : "hover:bg-muted/30"
                      }`}
                      data-ocid={`followups.item.${idx + 1}`}
                    >
                      <td className="px-4 py-3">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleOne(sid)}
                          aria-label={`Select ${record.accountName}`}
                          data-ocid={`followups.checkbox.${idx + 1}`}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-foreground">
                        {record.accountNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        {record.accountName}
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {record.phoneNumber}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                        {formatDate(record.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5"
                          onClick={() => void copyPhoneNumber(record.phoneNumber)}
                          data-ocid={`followups.copy_phone_button.${idx + 1}`}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy Number
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            <div className="flex items-center gap-2 px-1">
              <Checkbox
                checked={allSelected}
                onCheckedChange={toggleAll}
                aria-label="Select all"
                data-ocid="followups.mobile.select_all_checkbox"
              />
              <span className="text-sm text-muted-foreground">Select all</span>
            </div>
            {filteredRecords.map((record, idx) => {
              const sid = String(record.id);
              const isChecked = selected.has(sid);
              return (
                <RecordSummaryCard
                  key={sid}
                  className={isChecked ? "ring-2 ring-primary/40" : ""}
                  title={record.accountName}
                  subtitle={formatDate(record.createdAt)}
                  meta={
                    <div className="space-y-1">
                      <p className="break-all font-mono text-xs text-muted-foreground">
                        {record.accountNumber}
                      </p>
                      <p className="text-sm text-foreground">{record.phoneNumber}</p>
                    </div>
                  }
                  action={
                    <div className="flex items-start gap-2">
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleOne(sid)}
                        aria-label={`Select ${record.accountName}`}
                        className="mt-2"
                        data-ocid={`followups.checkbox.${idx + 1}`}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-9 w-full justify-center px-2 text-xs sm:w-auto"
                        onClick={() => void copyPhoneNumber(record.phoneNumber)}
                        data-ocid={`followups.copy_phone_button.${idx + 1}`}
                      >
                        <Copy className="mr-1 h-3.5 w-3.5" />
                        Copy Number
                      </Button>
                    </div>
                  }
                  data-ocid={`followups.item.${idx + 1}`}
                />
              );
            })}
          </div>
        </>
      )}

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Delete ${selected.size} record${selected.size !== 1 ? "s" : ""}?`}
        description="These follow-up records will be permanently deleted. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDelete}
        loading={deleteFollowups.isPending}
      />

      <ConfirmDialog
        open={dialog === "clear"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Clear all follow-up records?"
        description="This will permanently delete ALL follow-up requests. This action is irreversible and cannot be undone."
        confirmLabel="Clear All"
        variant="destructive"
        onConfirm={handleClear}
        loading={clearFollowups.isPending}
      />
    </div>
  );
}
