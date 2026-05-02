import { BrandLogo } from "@/components/BrandLogo";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { logAuditAction } from "@/lib/auditLog";
import { BANK_NAME, BANK_SHORT_NAME, STAFF_PORTAL_NAME } from "@/lib/branding";
import { useActivatedAccounts, usePendingReactivations } from "@/lib/backend";
import { useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GH", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GH", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StaffPrintPage() {
  const navigate = useNavigate();
  const { id } = useParams({ from: "/staff/print/$id" });

  const { data: activatedList = [], isLoading: loadingActivated } =
    useActivatedAccounts(null);
  const { data: pendingList = [], isLoading: loadingPending } =
    usePendingReactivations();

  const isLoading = loadingActivated || loadingPending;

  const activated = activatedList.find((record) => String(record.id) === id);
  const pending = pendingList.find((record) => String(record.id) === id);
  const record = activated ?? pending;

  const frontUrl = record?.ghanaCardFrontKey.getDirectURL();
  const backUrl = record?.ghanaCardBackKey.getDirectURL();
  const selfieUrl = record?.ghanaCardSelfieKey.getDirectURL();

  const refNumber = record
    ? `BCB-REACT-${String(record.id).padStart(6, "0")}`
    : `BCB-REACT-${id}`;

  const submissionDate = record ? formatDateTime(record.createdAt) : "-";
  const generatedDate = formatDate(new Date().toISOString());

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
      return;
    }

    navigate({
      to: activated ? "/staff/activated" : "/staff/reactivations",
    });
  }

  function handlePrint() {
    if (record) {
      logAuditAction({
        actorType: "staff",
        actorName: "Staff",
        area: "print",
        action: "reactivation_form.printed",
        summary: "Staff printed or opened print dialog for a reactivation form.",
        accountName: record.fullName,
        accountNumber: record.accountNumber,
        referenceId: record.audit.referenceId,
        details: { recordId: String(record.id) },
      });
    }
    window.print();
  }

  return (
    <div className="min-h-screen bg-background" data-ocid="print.page">
      <style>{`
        @page {
          size: A4 portrait;
          margin: 7mm;
        }

        @media print {
          body {
            background: #ffffff !important;
          }

          .print-shell {
            background: #ffffff !important;
          }

          .print-hidden {
            display: none !important;
          }

          .print-card {
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            max-width: none !important;
            padding: 0 !important;
          }

          .print-section {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <div className="print-hidden sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-3 sm:px-4">
        <Button
          variant="outline"
          size="sm"
          onClick={handleBack}
          className="gap-2"
          data-ocid="print.back_button"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <span className="min-w-0 flex-1 text-sm font-medium text-muted-foreground">
          Reactivation Form - {record?.fullName ?? `Record #${id}`}
        </span>
        <Button
          size="sm"
          onClick={handlePrint}
          className="w-full gap-2 sm:ml-auto sm:w-auto"
          data-ocid="print.print_button"
        >
          <Printer className="h-4 w-4" />
          Print Form
        </Button>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-24">
          <LoadingSpinner size="lg" label="Loading reactivation record..." />
        </div>
      )}

      {!isLoading && !record && (
        <div className="mx-auto max-w-2xl p-8">
          <ErrorMessage
            title="Record not found"
            message={`No reactivation record was found for ID ${id}. It may have been deleted.`}
          />
        </div>
      )}

      {!isLoading && record && (
        <div className="print-shell px-3 py-5 sm:px-6 sm:py-6">
          <div className="print-card mx-auto max-w-[960px] rounded-3xl border border-border bg-card p-4 shadow-lg sm:p-8">
            <div className="print-section mb-6 overflow-hidden rounded-3xl border border-border/70 bg-muted/10">
              <div className="flex flex-col gap-4 border-b border-border/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <BrandLogo size="xl" className="h-20 w-20 p-2" />
                  <div>
                    <h1 className="font-display text-lg font-bold uppercase tracking-wide text-primary sm:text-xl">
                      {BANK_NAME}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                      {BANK_SHORT_NAME} Reactivation Desk
                    </p>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] text-foreground">
                    Dormant Account
                  </p>
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] text-foreground">
                    Reactivation Form
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Ref No:{" "}
                    <span className="font-mono font-semibold text-foreground">
                      {refNumber}
                    </span>
                  </p>
                </div>
              </div>

              <div className="px-5 py-4">
                <h2 className="border-b-2 border-primary pb-2 text-center font-display text-base font-bold uppercase tracking-[0.22em] text-primary">
                  Dormant Account Reactivation Form
                </h2>

                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <MetaLine label="Branch" value="" blank />
                  <MetaLine label="Date" value={formatDate(record.createdAt)} />
                </div>
              </div>
            </div>

            <FormSection title="Customer Information">
              <FieldLine label="Full Name" value={record.fullName} />
              <FieldLine
                label="Phone Number"
                value={record.phoneNumber}
              />
              <FieldLine
                label="Account Number"
                value={record.accountNumber}
                monospace
              />
              <FieldLine label="Date Submitted" value={submissionDate} />
            </FormSection>

            <FormSection title="Customer Request Details">
              <FieldLine
                label="Purpose"
                value="Dormant account reactivation request received through the online portal."
              />
              <MultiLineField
                label="Additional Information"
                value={record.extraInfo || ""}
                blank={!record.extraInfo}
              />
            </FormSection>

            <FormSection title="Identification & Supporting Images">
              <div className="grid gap-4 md:grid-cols-3">
                <ImagePanel
                  label="Ghana Card Front"
                  src={frontUrl}
                />
                <ImagePanel
                  label="Ghana Card Back"
                  src={backUrl}
                />
                <ImagePanel
                  label="Selfie with Ghana Card"
                  src={selfieUrl}
                />
              </div>
            </FormSection>

            <FormSection title="Review & Approval">
              <div className="grid gap-4 md:grid-cols-2">
                <BlankArea label="Verification Notes" rows={4} />
                <BlankArea label="Action Taken / Remarks" rows={4} />
              </div>

              <div className="mt-5 grid gap-5 md:grid-cols-2">
                <SignatureLine label="Customer Signature" />
                <SignatureLine label="Bank Officer Signature" />
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-3">
                <BlankLine label="Bank Officer Name" />
                <BlankLine label="Branch" />
                <BlankLine label="Approval Date" />
              </div>
            </FormSection>

            <div className="print-section mt-8 border-t border-border pt-4 text-center">
              <p className="text-xs font-medium text-muted-foreground">
                {BANK_NAME} - {STAFF_PORTAL_NAME}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Generated on <span className="font-medium">{generatedDate}</span>
                . This document is intended for authorized bank staff use only.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FormSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="print-section mb-5 rounded-2xl border-2 border-primary/80 px-5 py-4">
      <h3 className="mb-4 border-b border-border pb-2 text-sm font-bold uppercase tracking-[0.18em] text-primary">
        {title}
      </h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function MetaLine({
  label,
  value,
  blank = false,
}: {
  label: string;
  value: string;
  blank?: boolean;
}) {
  return (
    <div className="flex items-end gap-3">
      <span className="min-w-16 text-sm font-semibold text-foreground">
        {label}
      </span>
      <span className="min-h-6 flex-1 border-b-2 border-foreground/70 pb-1 text-sm text-foreground">
        {blank ? "" : value}
      </span>
    </div>
  );
}

function FieldLine({
  label,
  value,
  blank = false,
  monospace = false,
}: {
  label: string;
  value: string;
  blank?: boolean;
  monospace?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 md:flex-row md:items-end md:gap-4">
      <div className="w-full text-sm font-semibold text-foreground md:max-w-[210px]">
        {label}
      </div>
      <div
        className={`min-h-7 flex-1 border-b border-foreground/50 px-1 pb-1 text-sm text-foreground ${
          monospace ? "font-mono" : ""
        }`}
      >
        {blank ? "" : value || "-"}
      </div>
    </div>
  );
}

function MultiLineField({
  label,
  value,
  blank = false,
}: {
  label: string;
  value: string;
  blank?: boolean;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-foreground">{label}</p>
      <div className="min-h-20 rounded-xl border border-foreground/30 px-3 py-3 text-sm leading-relaxed text-foreground">
        {blank ? "" : value}
      </div>
    </div>
  );
}

function ImagePanel({
  label,
  src,
}: {
  label: string;
  src?: string;
}) {
  return (
    <div className="rounded-xl border border-foreground/25 bg-muted/20 p-3 text-center">
      <div className="flex h-40 items-center justify-center overflow-hidden rounded-lg border border-border bg-white">
        {src ? (
          <img
            src={src}
            alt={label}
            className="h-full w-full object-contain"
            onError={(event) => {
              (event.currentTarget as HTMLImageElement).src =
                "/assets/images/placeholder.svg";
            }}
          />
        ) : (
          <span className="text-xs text-muted-foreground">No image provided</span>
        )}
      </div>
      <p className="mt-3 text-sm font-semibold text-foreground">{label}</p>
    </div>
  );
}

function BlankArea({
  label,
  rows,
}: {
  label: string;
  rows: number;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-foreground">{label}</p>
      <div
        className="rounded-xl border border-foreground/30"
        style={{ minHeight: `${rows * 24}px` }}
      />
    </div>
  );
}

function SignatureLine({ label }: { label: string }) {
  return (
    <div className="pt-8">
      <div className="border-b border-foreground/60" />
      <p className="mt-2 text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

function BlankLine({ label }: { label: string }) {
  return (
    <div>
      <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="h-7 border-b border-foreground/60" />
    </div>
  );
}
