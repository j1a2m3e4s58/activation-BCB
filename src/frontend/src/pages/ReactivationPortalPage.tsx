import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { PageHeader } from "@/components/PageHeader";
import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useActivatedAccounts,
  useDormantAccounts,
  useFollowups,
  usePendingReactivations,
  useSubmitFollowup,
  useVerifyAccount,
} from "@/lib/backend";
import { logAuditAction } from "@/lib/auditLog";
import type { DormantAccount } from "@/lib/backend";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  PhoneCall,
  Search,
} from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";

const MAX_VISIBLE_REACTIVATION_ROWS = 500;

type Step = "idle" | "verify" | "followup" | "decision" | "success";

interface FlowState {
  step: Step;
  account: DormantAccount | null;
  verifiedAccountNumber: string;
  verifiedAccountName: string;
  hasFollowup: boolean;
  hasOnlineSubmission: boolean;
}

const INITIAL_FLOW: FlowState = {
  step: "idle",
  account: null,
  verifiedAccountNumber: "",
  verifiedAccountName: "",
  hasFollowup: false,
  hasOnlineSubmission: false,
};

function AccountCardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-lg p-4 shadow-sm">
      <Skeleton className="h-5 w-48 mb-3" />
      <Skeleton className="h-4 w-32" />
    </div>
  );
}

function AccountCard({
  account,
  onRequest,
}: { account: DormantAccount; onRequest: () => void }) {
  return (
    <div className="group rounded-lg border border-border bg-card p-4 shadow-sm transition-smooth hover:shadow-md">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground sm:truncate">
            {account.accountName}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="w-full gap-1.5 transition-smooth group-hover:border-primary/50 sm:w-auto sm:flex-shrink-0"
          onClick={onRequest}
          data-ocid="reactivation.request_button"
          aria-label={`Request reactivation for ${account.accountName}`}
        >
          Request
          <ArrowRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

function StepTag({
  number,
  title,
}: { number: string; title: string }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground">
        {number}
      </span>
      {title}
    </div>
  );
}

export default function ReactivationPortalPage() {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [flow, setFlow] = useState<FlowState>(INITIAL_FLOW);
  const [accountNumberInput, setAccountNumberInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [phoneError, setPhoneError] = useState("");

  const navigate = useNavigate();
  const {
    data: accounts = [],
    isLoading,
    isError,
    error,
  } = useDormantAccounts();
  const verifyMutation = useVerifyAccount();
  const followupMutation = useSubmitFollowup();
  const { data: followups = [] } = useFollowups();
  const { data: pendingReactivations = [] } = usePendingReactivations();
  const { data: activatedAccounts = [] } = useActivatedAccounts(null);

  const searchableAccounts = useMemo(
    () =>
      accounts.map((account) => ({
        account,
        searchKey: `${account.accountName} ${account.accountNumber}`.toLowerCase(),
      })),
    [accounts],
  );

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return accounts;

    return searchableAccounts
      .filter((entry) => entry.searchKey.includes(q))
      .map((entry) => entry.account);
  }, [accounts, deferredSearch, searchableAccounts]);

  const visibleAccounts = useMemo(
    () => filtered.slice(0, MAX_VISIBLE_REACTIVATION_ROWS),
    [filtered],
  );
  const isTrimmed = filtered.length > MAX_VISIBLE_REACTIVATION_ROWS;

  function openVerify(account: DormantAccount) {
    logAuditAction({
      actorType: "customer",
      actorName: "Customer",
      area: "customerPortal",
      action: "reactivation.request_started",
      summary: "Customer pressed Request on a dormant account.",
      accountName: account.accountName,
      accountNumber: account.accountNumber,
      details: {
        branch: account.branch,
        dateOfDormancy: account.dateOfDormancy,
      },
    });
    setFlow({
      step: "verify",
      account,
      verifiedAccountNumber: "",
      verifiedAccountName: "",
      hasFollowup: false,
      hasOnlineSubmission: false,
    });
    setAccountNumberInput("");
    setPhoneInput("");
    setVerifyError("");
    setPhoneError("");
  }

  function closeFlow() {
    setFlow(INITIAL_FLOW);
    setAccountNumberInput("");
    setPhoneInput("");
    setVerifyError("");
    setPhoneError("");
    verifyMutation.reset();
    followupMutation.reset();
  }

  async function handleVerify() {
    const num = accountNumberInput.trim();
    if (!num) {
      setVerifyError("Please enter your account number.");
      return;
    }

    if (!flow.account) {
      setVerifyError("Please select an account and try again.");
      return;
    }

    if (num !== flow.account.accountNumber.trim()) {
      setVerifyError(
        "The account number entered does not match the selected account name.",
      );
      return;
    }

    setVerifyError("");
    try {
      const result = await verifyMutation.mutateAsync(num);
      if (!result.found) {
        setVerifyError(
          result.message ||
            "Account number not found. Please check and try again.",
        );
        return;
      }
      const verifiedAccountNumber =
        flow.account?.accountNumber ?? result.accountNumber ?? num;
      const verifiedAccountName =
        flow.account?.accountName ?? result.accountName ?? "";
      const hasFollowup = followups.some(
        (record) =>
          record.accountNumber.trim() === verifiedAccountNumber.trim(),
      );
      const hasOnlineSubmission =
        pendingReactivations.some(
          (record) =>
            record.accountNumber.trim() === verifiedAccountNumber.trim(),
        ) ||
        activatedAccounts.some(
          (record) =>
            record.accountNumber.trim() === verifiedAccountNumber.trim(),
        );

      logAuditAction({
        actorType: "customer",
        actorName: "Customer",
        area: "customerPortal",
        action: "account.verified",
        summary: "Customer verified account ownership for reactivation.",
        accountName: verifiedAccountName,
        accountNumber: verifiedAccountNumber,
        details: {
          hasFollowup,
          hasOnlineSubmission,
        },
      });

      if (hasOnlineSubmission) {
        setFlow({
          step: "idle",
          account: null,
          verifiedAccountNumber,
          verifiedAccountName,
          hasFollowup,
          hasOnlineSubmission: true,
        });
      } else {
        setFlow((prev) => ({
          ...prev,
          step: hasFollowup ? "decision" : "followup",
          verifiedAccountNumber,
          verifiedAccountName,
          hasFollowup,
          hasOnlineSubmission: false,
        }));
      }

      if (hasOnlineSubmission) {
        toast.success(
          "An existing reactivation was found for this account. Review and update the same submission now.",
        );
        navigate({
          to: "/reactivate",
          search: {
            account: verifiedAccountNumber,
            name: verifiedAccountName,
            mode: "edit",
          } as Record<string, string>,
        });
        closeFlow();
        return;
      }

      setPhoneInput("");
      setPhoneError("");
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : "Verification failed. Please try again.";
      toast.error(msg);
    }
  }

  async function submitFollowup(nextStep: Extract<Step, "decision" | "success">) {
    const phone = phoneInput.trim();
    if (!phone) {
      setPhoneError("Phone number is required.");
      return false;
    }
    if (!/^\d{10}$/.test(phone)) {
      setPhoneError(
        "Enter a valid 10-digit Ghana phone number (digits only, no spaces or dashes).",
      );
      return false;
    }
    setPhoneError("");
    try {
      const result = await followupMutation.mutateAsync({
        accountNumber: flow.verifiedAccountNumber,
        phoneNumber: phone,
        accountName: flow.verifiedAccountName,
      });
      if (result.__kind__ === "err") {
        toast.error(result.err);
        return false;
      }
      toast.success(
        nextStep === "decision"
          ? `${result.ok.message} You can continue to online reactivation now.`
          : result.ok.message,
      );
      setFlow((prev) => ({ ...prev, step: nextStep }));
      return true;
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "Submission failed. Please try again.";
      toast.error(msg);
      return false;
    }
  }

  async function handleSubmitFollowup() {
    await submitFollowup("success");
  }

  async function handleProceedAfterContact() {
    await submitFollowup("decision");
  }

  function goToOnlineReactivation() {
    logAuditAction({
      actorType: "customer",
      actorName: "Customer",
      area: "customerPortal",
      action: "online_reactivation.continued",
      summary: "Customer chose to continue to the online reactivation form.",
      accountName: flow.verifiedAccountName,
      accountNumber: flow.verifiedAccountNumber,
      details: {
        mode: flow.hasOnlineSubmission ? "edit" : "new",
      },
    });
    navigate({
      to: "/reactivate",
      search: {
        account: flow.verifiedAccountNumber,
        name: flow.verifiedAccountName,
        mode: flow.hasOnlineSubmission ? "edit" : "new",
      } as Record<string, string>,
    });
    closeFlow();
  }

  return (
    <PublicLayout>
      <section className="bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <PageHeader
            eyebrow="Customer Portal"
            title="Account Reactivation Portal"
            description="Find your dormant account below, verify ownership, and submit a reactivation request. Bank staff will review your details and follow up where needed."
          />

          <div className="relative mt-4 max-w-md">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              placeholder="Search by account name or number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              data-ocid="reactivation.search_input"
              aria-label="Search accounts by name or number"
            />
          </div>

          {isTrimmed && (
            <div className="mt-4 rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
              Showing the first{" "}
              <span className="font-semibold text-foreground">
                {MAX_VISIBLE_REACTIVATION_ROWS}
              </span>{" "}
              matches to keep the browser fast. Search still checks the full
              uploaded Excel file.
            </div>
          )}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        {isError && (
          <ErrorMessage
            title="Failed to load accounts"
            message={
              error instanceof Error ? error.message : "Please try again later."
            }
            className="mb-6"
          />
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {["sk1", "sk2", "sk3", "sk4", "sk5", "sk6"].map((k) => (
              <AccountCardSkeleton key={k} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={PhoneCall}
            title={
              search
                ? "No accounts match your search"
                : "No dormant accounts found"
            }
            description={
              search
                ? `No results for "${deferredSearch}". Try a different name or number.`
                : "There are currently no accounts in the reactivation portal."
            }
            action={
              search ? (
                <Button variant="outline" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              ) : null
            }
            data-ocid="reactivation.empty_state"
          />
        ) : (
          <>
            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
              data-ocid="reactivation.list"
            >
              {visibleAccounts.map((account) => (
                <AccountCard
                  key={account.accountNumber}
                  account={account}
                  onRequest={() => openVerify(account)}
                />
              ))}
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Showing {visibleAccounts.length} of {filtered.length} matching
              accounts from {accounts.length} total
            </p>
          </>
        )}
      </section>

      <Dialog
        open={flow.step === "verify"}
        onOpenChange={(o) => !o && closeFlow()}
      >
        <DialogContent
          className="max-w-md border border-border bg-card p-4 sm:p-5"
          data-ocid="verify.dialog"
        >
          <DialogHeader>
            <StepTag number="1" title="Verify Account" />
            <DialogTitle className="font-display font-semibold text-foreground">
              Verify Your Account
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1 sm:space-y-4 sm:py-2">
            <div className="rounded-2xl border border-border bg-muted/20 px-3.5 py-3.5 sm:px-4 sm:py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Selected Account
              </p>
              <p className="mt-2 text-sm font-semibold leading-tight text-foreground sm:text-base">
                {flow.account?.accountName}
              </p>
              <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2 sm:text-sm">
                <div>
                  <span className="font-semibold text-foreground/80">Branch:</span>{" "}
                  {flow.account?.branch}
                </div>
                <div>
                  <span className="font-semibold text-foreground/80">
                    Dormancy Date:
                  </span>{" "}
                  {flow.account?.dateOfDormancy}
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="verify-account-number"
                className="text-sm font-medium"
              >
                Account Number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="verify-account-number"
                placeholder="Enter your account number"
                value={accountNumberInput}
                onChange={(e) => {
                  setAccountNumberInput(e.target.value);
                  setVerifyError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && handleVerify()}
                data-ocid="verify.account_number_input"
                disabled={verifyMutation.isPending}
                aria-describedby={verifyError ? "verify-error" : undefined}
              />
              <div className="flex items-start gap-2 rounded-xl border border-border/70 bg-muted/20 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-primary" />
                We ask for your account number to confirm that the selected name
                matches the correct account before any request can continue.
              </div>
              {verifyError && (
                <div
                  id="verify-error"
                  className="flex items-start gap-2 text-sm text-destructive mt-1"
                  data-ocid="verify.error_state"
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{verifyError}</span>
                </div>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2 border-t border-border pt-3">
            <Button
              variant="outline"
              onClick={closeFlow}
              disabled={verifyMutation.isPending}
              className="w-full sm:w-auto"
              data-ocid="verify.cancel_button"
            >
              Cancel
            </Button>
            <Button
              onClick={handleVerify}
              disabled={verifyMutation.isPending || !accountNumberInput.trim()}
              className="w-full sm:w-auto"
              data-ocid="verify.submit_button"
            >
              {verifyMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Verifying...
                </>
              ) : (
                "Verify Account"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={flow.step === "followup"}
        onOpenChange={(o) => !o && closeFlow()}
      >
        <DialogContent
          className="max-w-lg border border-border bg-card p-4 sm:p-5"
          data-ocid="followup.dialog"
        >
          <DialogHeader>
            <StepTag number="2" title="Leave Contact" />
            <DialogTitle className="font-display font-semibold text-foreground">
              Leave Your Contact Number
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1 sm:space-y-4 sm:py-2">
            <div className="rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/8 to-primary/4 px-4 py-4 sm:px-5 sm:py-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary/80">
                    Verified Account
                  </p>
                  <p className="mt-2 text-base font-semibold leading-tight text-foreground sm:text-lg">
                    {flow.verifiedAccountName}
                  </p>
                </div>
                <div className="w-fit rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                  Confirmed
                </div>
              </div>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Confirmed details for the selected account. Save a contact number
                so staff can reach you if needed before you continue online.
              </p>
              <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2 sm:text-sm">
                <div>
                  <span className="font-semibold text-foreground/80">Branch:</span>{" "}
                  {flow.account?.branch}
                </div>
                <div>
                  <span className="font-semibold text-foreground/80">
                    Dormancy Date:
                  </span>{" "}
                  {flow.account?.dateOfDormancy}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/70 px-4 py-4 sm:px-5 sm:py-5">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <Label htmlFor="phone-number" className="text-sm font-semibold">
                  Staff Call-Back
                </Label>
                <span className="text-xs text-muted-foreground">Optional</span>
              </div>

              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Input
                    id="phone-number"
                    type="tel"
                    inputMode="numeric"
                    placeholder="Enter phone number for call-back"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10));
                      setPhoneError("");
                    }}
                    onKeyDown={(e) => e.key === "Enter" && handleSubmitFollowup()}
                    data-ocid="followup.phone_input"
                    disabled={followupMutation.isPending}
                    aria-describedby={phoneError ? "phone-error" : undefined}
                    maxLength={10}
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Enter a 10-digit Ghana phone number only if you want staff
                    to contact you directly.
                  </p>
                  {phoneError && (
                    <div
                      id="phone-error"
                      className="flex items-start gap-2 text-sm text-destructive mt-1"
                      data-ocid="followup.error_state"
                      role="alert"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <span>{phoneError}</span>
                    </div>
                  )}
                </div>

                <Button
                  variant="outline"
                  onClick={handleSubmitFollowup}
                  disabled={followupMutation.isPending || phoneInput.length !== 10}
                  className="w-full sm:w-auto sm:min-w-[190px]"
                  data-ocid="followup.submit_button"
                >
                  {followupMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Submitting...
                    </>
                  ) : (
                    "Request Phone Follow-Up"
                  )}
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col-reverse gap-2 border-t border-border pt-3 sm:pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button
              variant="outline"
              onClick={closeFlow}
              className="sm:w-auto"
              data-ocid="followup.cancel_button"
            >
              Cancel
            </Button>
            <Button
              onClick={handleProceedAfterContact}
              className="w-full gap-2 sm:w-auto sm:min-w-[240px]"
              data-ocid="followup.continue_online_button"
            >
              Save Contact and Continue
              <ArrowRight className="w-4 h-4" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={flow.step === "decision"}
        onOpenChange={(o) => !o && closeFlow()}
      >
        <DialogContent
          className="max-w-md border border-border bg-card p-4 sm:p-5"
          data-ocid="decision.dialog"
        >
          <DialogHeader>
            <StepTag number="3" title="Continue Online" />
            <DialogTitle className="font-display font-semibold text-foreground">
              Complete Online Reactivation
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1 sm:space-y-4 sm:py-2">
            <div className="rounded-xl border border-primary/15 bg-primary/5 px-3.5 py-3.5 sm:px-4 sm:py-4">
              <p className="text-sm leading-relaxed text-muted-foreground">
                {flow.hasFollowup
                  ? "We already have your follow-up details for this account. Continue now if you want to upload your Ghana Card images and complete the online form."
                  : "Your contact details have been saved successfully. Continue now if you want to upload your Ghana Card images and complete the online form."}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-3 sm:px-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
                Verified Account
              </p>
              <p className="font-semibold text-foreground text-sm">
                {flow.verifiedAccountName}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {flow.account?.branch} | Dormancy Date: {flow.account?.dateOfDormancy}
              </p>
            </div>
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button
              variant="outline"
              onClick={closeFlow}
              className="sm:w-auto"
              data-ocid="decision.not_now_button"
            >
              Not Now
            </Button>
            <Button
              onClick={goToOnlineReactivation}
              className="w-full gap-2 sm:w-auto"
              data-ocid="decision.continue_button"
            >
              Yes, Continue Online
              <ArrowRight className="w-4 h-4" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={flow.step === "success"}
        onOpenChange={(o) => !o && closeFlow()}
      >
        <DialogContent
          className="max-w-md border border-border bg-card p-4 sm:p-5"
          data-ocid="success.dialog"
        >
          <div className="flex flex-col items-center gap-3 py-2 text-center sm:gap-4 sm:py-4">
            <div className="w-14 h-14 rounded-full bg-success/15 flex items-center justify-center">
              <CheckCircle2
                className="w-8 h-8 text-success"
                aria-hidden="true"
              />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-foreground">
                Follow-Up Saved Successfully
              </h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Your contact details have been saved. A bank staff member can
                now call you on the number you provided.
              </p>
            </div>
            <div className="w-full rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-left sm:px-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
                Account
              </p>
              <p className="font-semibold text-foreground text-sm">
                {flow.verifiedAccountName}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {flow.account?.branch} | Dormancy Date: {flow.account?.dateOfDormancy}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              You can still continue now and complete the full online
              reactivation form with your Ghana Card documents.
            </p>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={closeFlow}
              className="w-full sm:w-auto"
              data-ocid="success.done_button"
            >
              Done
            </Button>
            <Button
              onClick={goToOnlineReactivation}
              className="w-full sm:w-auto gap-2"
              data-ocid="success.online_reactivation_button"
            >
              Continue to Online Reactivation
              <ArrowRight className="w-4 h-4" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PublicLayout>
  );
}
