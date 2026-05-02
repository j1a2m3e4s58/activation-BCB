import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageHeader } from "@/components/PageHeader";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StaffFilterBar } from "@/components/StaffFilterBar";
import { StaffLayout } from "@/components/StaffLayout";
import { RecordSummaryCard } from "@/components/RecordSummaryCard";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  type AlreadyActivated,
  unwrapResult,
  useActivatedAccounts,
  useClearActivatedAccounts,
  useDeleteActivatedAccounts,
} from "@/lib/backend";
import { useNavigate } from "@tanstack/react-router";
import {
  CheckCircle2,
  Download,
  Eye,
  Printer,
  RotateCw,
  RotateCcw,
  Search,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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

function exportCSV(records: AlreadyActivated[]) {
  const headers = [
    "Full Name",
    "Phone Number",
    "Account Number",
    "Date Submitted",
    "Exported Date",
  ];
  const rows = records.map((r) => [
    r.fullName,
    r.phoneNumber,
    r.accountNumber,
    formatDate(r.createdAt),
    formatDate(r.exportedAt),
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
  a.download = "activated_accounts.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function isEdited(record: AlreadyActivated) {
  return Number(record.audit?.editedCount ?? 0n) > 0;
}

interface ImagePreviewState {
  src: string;
  title: string;
}

type DialogType = "delete" | "clear" | null;

export default function StaffActivatedPage() {
  return (
    <ProtectedRoute requiredPermission="activated">
      <StaffLayout title="Activated Accounts">
        <ActivatedContent />
      </StaffLayout>
    </ProtectedRoute>
  );
}

function ActivatedImagePreviewModal({
  open,
  onOpenChange,
  src,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string;
  title: string;
}) {
  const [zoom, setZoom] = useState(1.1);
  const [rotation, setRotation] = useState(0);

  function handleClose() {
    setZoom(1.1);
    setRotation(0);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="w-[min(92vw,1200px)] max-w-none overflow-hidden border border-border bg-card p-0 [&>button]:hidden"
        data-ocid="activated.image_preview.dialog"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-3 sm:px-4">
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
            {title}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setZoom((z) => Math.min(z + 0.25, 3))}
              aria-label="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setZoom((z) => Math.max(z - 0.25, 0.5))}
              aria-label="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              aria-label="Rotate image"
            >
              <RotateCw className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleClose}
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex min-h-[18rem] items-center justify-center overflow-auto bg-muted/20 px-3 py-4 sm:min-h-[32rem] sm:px-8 sm:py-6">
          <img
            src={src}
            alt={title}
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: "center center",
              transition: "transform 0.2s ease",
              maxWidth: "100%",
              maxHeight: "54vh",
              objectFit: "contain",
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ActivatedContent() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState<string | null>(null);

  const {
    data: records = [],
    isLoading,
    error,
  } = useActivatedAccounts(searchQuery);
  const deleteAccounts = useDeleteActivatedAccounts();
  const clearAccounts = useClearActivatedAccounts();

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogType>(null);
  const [imagePreview, setImagePreview] = useState<ImagePreviewState | null>(
    null,
  );

  const allIds = useMemo(() => records.map((r) => String(r.id)), [records]);
  const allSelected = allIds.length > 0 && selected.size === allIds.length;
  const someSelected = selected.size > 0;

  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = setTimeout(() => {
      setSearchQuery(trimmed.length > 0 ? trimmed : null);
      setSelected(new Set());
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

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
      const result = await deleteAccounts.mutateAsync(ids);
      unwrapResult(result);
      setSelected(new Set());
      setDialog(null);
      toast.success(
        `Deleted ${ids.length} account${ids.length !== 1 ? "s" : ""}.`,
      );
    } catch (err) {
      toast.error("Delete failed", { description: String(err) });
    }
  }

  async function handleClear() {
    try {
      const result = await clearAccounts.mutateAsync();
      unwrapResult(result);
      setSelected(new Set());
      setDialog(null);
      toast.success("All activated account records cleared.");
    } catch (err) {
      toast.error("Clear failed", { description: String(err) });
    }
  }

  if (error) return <ErrorMessage message={String(error)} />;

  return (
    <div className="space-y-5" data-ocid="activated.page">
      <PageHeader
        title="Activated Accounts"
        description={`${records.length} visible record${
          records.length !== 1 ? "s" : ""
        }${searchQuery ? ` matching "${searchQuery}"` : ""}${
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
                data-ocid="activated.delete_button"
              >
                <Trash2 className="h-4 w-4" />
                Delete ({selected.size})
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportCSV(records)}
              disabled={records.length === 0}
              className="gap-2"
              data-ocid="activated.export_button"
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
              data-ocid="activated.clear_button"
            >
              <RotateCcw className="h-4 w-4" />
              Clear All
            </Button>
          </>
        }
      />

      <StaffFilterBar
        searchSlot={
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search by name, account number, or phone..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
              data-ocid="activated.search_input"
            />
          </div>
        }
        infoSlot={
          <>
            <span className="font-semibold text-foreground">{records.length}</span>{" "}
            activated account{records.length !== 1 ? "s" : ""}
            {searchQuery ? ` matching "${searchQuery}"` : ""}
            {someSelected ? ` · ${selected.size} selected` : ""}
          </>
        }
      />

      {isLoading ? (
        <LoadingSpinner size="lg" label="Loading activated accounts..." />
      ) : records.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title={searchQuery ? "No matching records found" : "No activated accounts yet"}
          description={
            searchQuery
              ? "Try a different search term."
              : "Exported reactivations will appear here."
          }
          action={
            searchQuery ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput("");
                  setSearchQuery(null);
                }}
              >
                Clear search
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="hidden lg:block overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
            <table
              className="w-full min-w-[1200px] text-sm"
              data-ocid="activated.table"
            >
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="w-10 px-4 py-3">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={toggleAll}
                      aria-label="Select all"
                      data-ocid="activated.select_all_checkbox"
                    />
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Full Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Phone
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Account No.
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Submitted
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Exported
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Images
                  </th>
                  <th className="min-w-[200px] px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {records.map((record, idx) => {
                  const sid = String(record.id);
                  const isChecked = selected.has(sid);
                  return (
                    <tr
                      key={sid}
                      className={`border-b border-border last:border-0 transition-colors ${
                        isChecked ? "bg-primary/5" : "hover:bg-muted/30"
                      }`}
                      data-ocid={`activated.item.${idx + 1}`}
                    >
                      <td className="px-4 py-2.5">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleOne(sid)}
                          aria-label={`Select ${record.fullName}`}
                          data-ocid={`activated.checkbox.${idx + 1}`}
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col gap-1">
                          <span className="font-medium text-foreground">
                            {record.fullName}
                          </span>
                          {isEdited(record) ? (
                            <span className="w-fit rounded-full border border-amber-300/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                              Edited After Activation
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-foreground">
                        {record.phoneNumber}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-foreground">
                        {record.accountNumber}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">
                        {formatDate(record.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-muted-foreground/80">
                        {formatDate(record.exportedAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          {[
                            { key: record.ghanaCardFrontKey, label: "Front" },
                            { key: record.ghanaCardBackKey, label: "Back" },
                            { key: record.ghanaCardSelfieKey, label: "Selfie" },
                          ].map(({ key, label }) => (
                            <button
                              key={label}
                              type="button"
                              onClick={() =>
                                setImagePreview({
                                  src: key.getDirectURL(),
                                  title: label,
                                })
                              }
                              className="flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/60 transition-smooth hover:border-primary/50"
                              title={`View ${label}`}
                              aria-label={`View ${label}`}
                              data-ocid={`activated.image_preview.${idx + 1}`}
                            >
                              <img
                                src={key.getDirectURL()}
                                alt={label}
                                className="h-full w-full object-contain object-center p-1"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src =
                                    "/assets/images/placeholder.svg";
                                }}
                              />
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              navigate({
                                to: "/staff/print/$id",
                                params: { id: sid },
                              })
                            }
                            className="gap-1.5 text-xs"
                            data-ocid={`activated.view_form_button.${idx + 1}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View Form
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              navigate({
                                to: "/staff/print/$id",
                                params: { id: sid },
                              })
                            }
                            className="min-w-[104px] gap-1.5 text-xs"
                            data-ocid={`activated.reprint_button.${idx + 1}`}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Reprint
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-4 lg:hidden">
            <div className="flex items-center gap-2 px-1">
              <Checkbox
                checked={allSelected}
                onCheckedChange={toggleAll}
                aria-label="Select all"
                data-ocid="activated.mobile.select_all_checkbox"
              />
              <span className="text-sm text-muted-foreground">Select all</span>
            </div>
            {records.map((record, idx) => {
              const sid = String(record.id);
              const isChecked = selected.has(sid);
              return (
                <RecordSummaryCard
                  key={sid}
                  className={isChecked ? "ring-2 ring-primary/40" : ""}
                  title={record.fullName}
                  subtitle={`Submitted: ${formatDate(record.createdAt)}`}
                  badges={
                    isEdited(record) ? (
                      <span className="rounded-full border border-amber-300/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                        Edited After Activation
                      </span>
                    ) : null
                  }
                  meta={
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">{record.phoneNumber}</p>
                      <p className="font-mono text-xs text-muted-foreground break-all">
                        {record.accountNumber}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Exported: {formatDate(record.exportedAt)}
                      </p>
                    </div>
                  }
                  action={
                    <div className="flex items-start gap-2">
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleOne(sid)}
                        aria-label={`Select ${record.fullName}`}
                        className="mt-2"
                        data-ocid={`activated.checkbox.${idx + 1}`}
                      />
                      <div className="flex flex-col gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            navigate({
                              to: "/staff/print/$id",
                              params: { id: sid },
                            })
                          }
                          className="w-full gap-1.5 text-xs sm:w-auto"
                          data-ocid={`activated.view_form_button.${idx + 1}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Form
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            navigate({
                              to: "/staff/print/$id",
                              params: { id: sid },
                            })
                          }
                          className="w-full gap-1.5 text-xs sm:w-auto"
                          data-ocid={`activated.reprint_button.${idx + 1}`}
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Reprint
                        </Button>
                      </div>
                    </div>
                  }
                  details={
                    <>
                      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Evidence Set
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                        {[
                          { key: record.ghanaCardFrontKey, label: "Front" },
                          { key: record.ghanaCardBackKey, label: "Back" },
                          { key: record.ghanaCardSelfieKey, label: "Selfie" },
                        ].map(({ key, label }) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() =>
                              setImagePreview({
                                src: key.getDirectURL(),
                                title: label,
                              })
                            }
                            className="group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/60 transition-smooth hover:border-primary/50 sm:h-28 sm:w-28"
                            aria-label={`View ${label}`}
                            data-ocid={`activated.image_preview.${idx + 1}`}
                          >
                            <img
                              src={key.getDirectURL()}
                              alt={label}
                              className="h-full w-full object-contain object-center p-1.5"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src =
                                  "/assets/images/placeholder.svg";
                              }}
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-foreground/0 transition-smooth group-hover:bg-foreground/30">
                              <Eye className="h-4 w-4 text-transparent transition-smooth group-hover:text-primary-foreground" />
                            </div>
                            <span className="absolute bottom-0 left-0 right-0 bg-foreground/70 px-1.5 py-1 text-center text-[10px] text-primary-foreground">
                              {label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  }
                  data-ocid={`activated.item.${idx + 1}`}
                />
              );
            })}
          </div>
        </>
      )}

      {imagePreview && (
        <ActivatedImagePreviewModal
          open={!!imagePreview}
          onOpenChange={(o) => !o && setImagePreview(null)}
          src={imagePreview.src}
          title={imagePreview.title}
        />
      )}

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Delete ${selected.size} account${selected.size !== 1 ? "s" : ""}?`}
        description="These activated account records will be permanently deleted. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDelete}
        loading={deleteAccounts.isPending}
      />

      <ConfirmDialog
        open={dialog === "clear"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Clear all activated accounts?"
        description="This will permanently delete ALL activated account records. This action is irreversible and cannot be undone."
        confirmLabel="Clear All"
        variant="destructive"
        onConfirm={handleClear}
        loading={clearAccounts.isPending}
      />
    </div>
  );
}
