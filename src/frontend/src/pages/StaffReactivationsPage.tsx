import { StatusBadge } from "@/components/Badge";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { ImagePreviewModal } from "@/components/ImagePreviewModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageHeader } from "@/components/PageHeader";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StaffFilterBar } from "@/components/StaffFilterBar";
import { StaffLayout } from "@/components/StaffLayout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  type OnlineReactivation,
  unwrapResult,
  useClearReactivations,
  useDeleteReactivations,
  useExportReactivation,
  usePendingReactivations,
} from "@/lib/backend";
import { useNavigate } from "@tanstack/react-router";
import {
  CalendarRange,
  Download,
  Eye,
  FileOutput,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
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

function exportCSV(records: OnlineReactivation[]) {
  const headers = [
    "Full Name",
    "Phone Number",
    "Account Number",
    "Status",
    "Date Submitted",
  ];
  const rows = records.map((r) => [
    r.fullName,
    r.phoneNumber,
    r.accountNumber,
    r.status,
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
  a.download = "online_reactivations.csv";
  a.click();
  URL.revokeObjectURL(url);
}

interface ImagePreviewState {
  src: string;
  title: string;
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

function isEdited(record: OnlineReactivation) {
  return Number(record.audit?.editedCount ?? 0n) > 0;
}

export default function StaffReactivationsPage() {
  return (
    <ProtectedRoute requiredPermission="reactivations">
      <StaffLayout title="Online Reactivation Requests">
        <ReactivationsContent />
      </StaffLayout>
    </ProtectedRoute>
  );
}

function ReactivationsContent() {
  const navigate = useNavigate();
  const { data: records = [], isLoading, error } = usePendingReactivations();
  const deleteReactivations = useDeleteReactivations();
  const clearReactivations = useClearReactivations();
  const exportReactivation = useExportReactivation();

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogType>(null);
  const [imagePreview, setImagePreview] = useState<ImagePreviewState | null>(
    null,
  );
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      const matchesQuery =
        !query ||
        record.fullName.toLowerCase().includes(query) ||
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
      const result = await deleteReactivations.mutateAsync(ids);
      unwrapResult(result);
      setSelected(new Set());
      setDialog(null);
      toast.success(
        `Deleted ${ids.length} reactivation${ids.length !== 1 ? "s" : ""}.`,
      );
    } catch (err) {
      toast.error("Delete failed", { description: String(err) });
    }
  }

  async function handleClear() {
    try {
      const result = await clearReactivations.mutateAsync();
      unwrapResult(result);
      setSelected(new Set());
      setDialog(null);
      toast.success("All reactivation requests cleared.");
    } catch (err) {
      toast.error("Clear failed", { description: String(err) });
    }
  }

  async function handleExport(record: OnlineReactivation) {
    const sid = String(record.id);
    setExportingId(sid);
    try {
      const result = await exportReactivation.mutateAsync(record.id);
      const activated = unwrapResult(result);
      toast.success(`${record.fullName} exported and marked as activated.`);
      navigate({
        to: "/staff/print/$id",
        params: { id: String(activated.id) },
      });
    } catch (err) {
      toast.error("Export failed", { description: String(err) });
    } finally {
      setExportingId(null);
    }
  }

  if (isLoading) {
    return <LoadingSpinner size="lg" label="Loading reactivation requests..." />;
  }
  if (error) return <ErrorMessage message={String(error)} />;

  return (
    <div className="space-y-5" data-ocid="reactivations.page">
      <PageHeader
        title="Online Reactivation Requests"
        description={`${filteredRecords.length} visible pending record${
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
                data-ocid="reactivations.delete_button"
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
              data-ocid="reactivations.export_button"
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
              data-ocid="reactivations.clear_button"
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
              placeholder="Search by name, account number, or phone..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
              data-ocid="reactivations.search_input"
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
                data-ocid={`reactivations.filter.${filter.key}`}
              >
                <CalendarRange className="mr-1.5 h-3.5 w-3.5" />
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
            visible request{filteredRecords.length !== 1 ? "s" : ""}
            {filteredRecords.length !== records.length
              ? ` of ${records.length} total`
              : ""}
            {someSelected ? ` · ${selected.size} selected` : ""}
          </>
        }
      />

      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={RefreshCw}
          title={
            records.length === 0
              ? "No pending reactivation requests"
              : "No matching reactivation requests"
          }
          description={
            records.length === 0
              ? "Online reactivation submissions from customers will appear here."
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
          <div className="hidden md:flex items-center gap-2 px-1">
            <Checkbox
              checked={allSelected}
              onCheckedChange={toggleAll}
              aria-label="Select all"
              data-ocid="reactivations.select_all_checkbox"
            />
            <span className="text-sm text-muted-foreground">Select all</span>
          </div>

          <div className="space-y-4" data-ocid="reactivations.list">
            {filteredRecords.map((record, idx) => {
              const sid = String(record.id);
              const isChecked = selected.has(sid);
              const isExporting = exportingId === sid;
              const evidenceImages = [
                { url: record.ghanaCardFrontKey.getDirectURL(), label: "Evidence A · Card Front" },
                { url: record.ghanaCardBackKey.getDirectURL(), label: "Evidence B · Card Back" },
                { url: record.ghanaCardSelfieKey.getDirectURL(), label: "Evidence C · Selfie + Card" },
              ];

              return (
                <div
                  key={sid}
                  className={`overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-colors ${
                    isChecked ? "ring-2 ring-primary/40" : ""
                  }`}
                  data-ocid={`reactivations.item.${idx + 1}`}
                >
                  <div className="border-b border-border bg-muted/20 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      <div className="flex items-start gap-3">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleOne(sid)}
                          aria-label={`Select ${record.fullName}`}
                          className="mt-0.5"
                          data-ocid={`reactivations.checkbox.${idx + 1}`}
                        />
                        <div className="min-w-0 flex-1 sm:hidden">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-[15px] font-semibold leading-tight text-foreground">
                              {record.fullName}
                            </span>
                            <StatusBadge variant="pending">Pending</StatusBadge>
                            {isEdited(record) ? (
                              <span className="rounded-full border border-amber-300/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                                Edited
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="hidden font-display text-base font-semibold text-foreground sm:inline">
                            {record.fullName}
                          </span>
                          <StatusBadge variant="pending">Pending</StatusBadge>
                          {isEdited(record) ? (
                            <span className="rounded-full border border-amber-300/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                              Edited
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-2 grid gap-x-5 gap-y-1 text-xs text-muted-foreground sm:grid-cols-3 sm:text-sm">
                          <p>
                            <span className="mr-1 text-xs uppercase tracking-wide">Acct:</span>
                            <span className="font-mono text-foreground">{record.accountNumber}</span>
                          </p>
                          <p>
                            <span className="mr-1 text-xs uppercase tracking-wide">Phone:</span>
                            <span className="text-foreground">{record.phoneNumber}</span>
                          </p>
                          <p>
                            <span className="mr-1 text-xs uppercase tracking-wide">Submitted:</span>
                            <span>{formatDate(record.createdAt)}</span>
                          </p>
                        </div>
                        {record.extraInfo ? (
                          <p className="mt-2 line-clamp-2 text-xs italic text-muted-foreground">
                            Note: {record.extraInfo}
                          </p>
                        ) : null}
                      </div>
                      <Button
                        size="sm"
                        onClick={() => handleExport(record)}
                        disabled={isExporting}
                        className="w-full gap-2 sm:w-auto sm:flex-shrink-0"
                        data-ocid={`reactivations.export_form_button.${idx + 1}`}
                      >
                        <FileOutput className="h-4 w-4" />
                        {isExporting ? "Exporting..." : "Export Form"}
                      </Button>
                    </div>
                  </div>

                  <div className="p-4">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Verification Evidence Set
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-border/70 bg-muted/10 px-3 py-4 sm:gap-5 sm:px-4 sm:py-5">
                      {evidenceImages.map(({ url, label }) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setImagePreview({ src: url, title: label })}
                          className="group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted/60 transition-smooth hover:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary sm:h-36 sm:w-36"
                          aria-label={`View ${label}`}
                          data-ocid={`reactivations.image_preview.${idx + 1}`}
                        >
                          <img
                            src={url}
                            alt={label}
                            className="h-full w-full object-contain object-center p-2"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src =
                                "/assets/images/placeholder.svg";
                            }}
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-foreground/0 transition-smooth group-hover:bg-foreground/30">
                            <Eye className="h-5 w-5 text-transparent transition-smooth group-hover:text-primary-foreground" />
                          </div>
                          <span className="absolute bottom-0 left-0 right-0 bg-foreground/75 px-1.5 py-1 text-center text-[10px] text-primary-foreground">
                            {label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {imagePreview && (
        <ImagePreviewModal
          open={!!imagePreview}
          onOpenChange={(o) => !o && setImagePreview(null)}
          src={imagePreview.src}
          title={imagePreview.title}
          alt={imagePreview.title}
        />
      )}

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Delete ${selected.size} reactivation${selected.size !== 1 ? "s" : ""}?`}
        description="These reactivation records will be permanently deleted. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDelete}
        loading={deleteReactivations.isPending}
      />

      <ConfirmDialog
        open={dialog === "clear"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Clear all reactivation requests?"
        description="This will permanently delete ALL pending reactivation requests. This action is irreversible and cannot be undone."
        confirmLabel="Clear All"
        variant="destructive"
        onConfirm={handleClear}
        loading={clearReactivations.isPending}
      />
    </div>
  );
}
