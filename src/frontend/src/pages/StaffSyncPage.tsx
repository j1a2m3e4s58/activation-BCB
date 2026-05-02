import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { SuccessBanner } from "@/components/SuccessBanner";
import { StaffLayout } from "@/components/StaffLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  type DormantAccount,
  unwrapResult,
  useReplaceDormantAccounts,
} from "@/lib/backend";
import { DatabaseZap, FileUp, UploadCloud } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

function parseCsvLine(line: string) {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current.trim());
  return values;
}

function normalizeDormantRows(input: unknown): DormantAccount[] {
  if (!Array.isArray(input)) {
    throw new Error("The uploaded JSON must be an array of account rows.");
  }

  const rows = input
    .map((item) => {
      const row = item as Record<string, unknown>;
      const accountNumber = String(
        row.accountNumber ?? row["ACCOUNT NUMBER"] ?? "",
      ).trim();
      const accountName = String(
        row.accountName ?? row["ACCOUNT NAME"] ?? row["NAME OF CUSTOMER"] ?? "",
      ).trim();
      const branch = String(
        row.branch ?? row["BRANCH NAME"] ?? "",
      ).trim();
      const dateOfDormancy = String(
        row.dateOfDormancy ?? row["DATE OF DORMANCY"] ?? "",
      ).trim();

      return {
        accountNumber,
        accountName,
        branch,
        dateOfDormancy,
      };
    })
    .filter((row) => row.accountNumber && row.accountName)
    .sort((left, right) =>
      left.accountName.localeCompare(right.accountName, undefined, {
        sensitivity: "base",
      }),
    );

  if (rows.length === 0) {
    throw new Error("No valid dormant account rows were found in the uploaded file.");
  }

  return rows;
}

function parseDormantCsv(content: string): DormantAccount[] {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("The CSV file must contain a header row and at least one data row.");
  }

  const headers = parseCsvLine(lines[0]).map((header) => header.toLowerCase());
  const accountNumberIndex = headers.findIndex((header) =>
    ["account number"].includes(header),
  );
  const accountNameIndex = headers.findIndex((header) =>
    ["account name", "name of customer"].includes(header),
  );
  const branchIndex = headers.findIndex((header) => header === "branch name");
  const dormancyIndex = headers.findIndex((header) => header === "date of dormancy");

  if (accountNumberIndex < 0 || accountNameIndex < 0) {
    throw new Error("CSV must include ACCOUNT NUMBER and ACCOUNT NAME or NAME OF CUSTOMER columns.");
  }

  return normalizeDormantRows(
    lines.slice(1).map((line) => {
      const values = parseCsvLine(line);
      return {
        accountNumber: values[accountNumberIndex] ?? "",
        accountName: values[accountNameIndex] ?? "",
        branch: branchIndex >= 0 ? values[branchIndex] ?? "" : "",
        dateOfDormancy: dormancyIndex >= 0 ? values[dormancyIndex] ?? "" : "",
      };
    }),
  );
}

export default function StaffSyncPage() {
  return (
    <ProtectedRoute requiredPermission="accessControl">
      <StaffLayout title="Data Sync">
        <StaffSyncContent />
      </StaffLayout>
    </ProtectedRoute>
  );
}

function StaffSyncContent() {
  const replaceDormantAccounts = useReplaceDormantAccounts();
  const [payload, setPayload] = useState("");
  const [rows, setRows] = useState<DormantAccount[]>([]);
  const [successMessage, setSuccessMessage] = useState("");

  const summary = useMemo(() => {
    if (rows.length === 0) return null;
    return `${rows.length} dormant account${rows.length !== 1 ? "s" : ""} ready to sync`;
  }, [rows]);

  async function loadFile(file: File) {
    const text = await file.text();
    if (file.name.toLowerCase().endsWith(".json")) {
      const parsed = JSON.parse(text) as { records?: unknown } | unknown[];
      const nextRows = normalizeDormantRows(Array.isArray(parsed) ? parsed : parsed.records ?? []);
      setRows(nextRows);
      setPayload(JSON.stringify(nextRows, null, 2));
      return;
    }

    if (file.name.toLowerCase().endsWith(".csv")) {
      const nextRows = parseDormantCsv(text);
      setRows(nextRows);
      setPayload(JSON.stringify(nextRows, null, 2));
      return;
    }

    throw new Error("Use a JSON or CSV file for portal sync.");
  }

  function parseTextarea() {
    const parsed = JSON.parse(payload) as { records?: unknown } | unknown[];
    const nextRows = normalizeDormantRows(Array.isArray(parsed) ? parsed : parsed.records ?? []);
    setRows(nextRows);
    return nextRows;
  }

  async function handleSync() {
    try {
      const nextRows = rows.length > 0 ? rows : parseTextarea();
      const result = await replaceDormantAccounts.mutateAsync(nextRows);
      unwrapResult(result);
      setSuccessMessage(`Dormant account dataset replaced with ${nextRows.length} records.`);
      toast.success("Dormant account data synced successfully.");
    } catch (error) {
      toast.error("Data sync failed", { description: String(error) });
    }
  }

  return (
    <div className="space-y-5" data-ocid="staff.sync.page">
      <PageHeader
        eyebrow="Master Admin"
        title="Dormant Data Sync"
        description="Replace the shared dormant account dataset used by both the Publication List and the Reactivation Portal."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              asChild
            >
              <label className="cursor-pointer gap-2">
                <FileUp className="h-4 w-4" />
                Upload JSON / CSV
                <input
                  type="file"
                  accept=".json,.csv"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    void loadFile(file).catch((error) =>
                      toast.error("Could not read file", {
                        description: String(error),
                      }),
                    );
                    event.currentTarget.value = "";
                  }}
                />
              </label>
            </Button>
            <Button onClick={() => void handleSync()} disabled={replaceDormantAccounts.isPending}>
              <UploadCloud className="mr-2 h-4 w-4" />
              {replaceDormantAccounts.isPending ? "Syncing..." : "Replace Dataset"}
            </Button>
          </div>
        }
      />

      {successMessage ? (
        <SuccessBanner
          title="Dormant dataset synced"
          description={successMessage}
        />
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1.25fr,0.75fr]">
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <p className="text-sm font-semibold text-foreground">Paste dormant account JSON</p>
          <p className="text-sm text-muted-foreground">
            Accepted row fields: <code>accountNumber</code>, <code>accountName</code>, <code>branch</code>, <code>dateOfDormancy</code>.
          </p>
          <Textarea
            value={payload}
            onChange={(event) => {
              setPayload(event.target.value);
              setSuccessMessage("");
            }}
            placeholder='[{"accountNumber":"2181310000223961","accountName":"12 APOSTLES CHURCH ADAWUKWAO","branch":"Bawjiase","dateOfDormancy":"2024-01-12"}]'
            className="min-h-[22rem] font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                try {
                  parseTextarea();
                  toast.success("Dataset preview updated.");
                } catch (error) {
                  toast.error("Could not parse dataset", { description: String(error) });
                }
              }}
            >
              Preview Dataset
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setPayload("");
                setRows([]);
                setSuccessMessage("");
              }}
            >
              Clear
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          {rows.length === 0 ? (
            <EmptyState
              icon={DatabaseZap}
              title="No dataset loaded yet"
              description="Upload a CSV/JSON file or paste JSON to preview the dormant account rows before syncing."
            />
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-foreground">Preview</p>
              <p className="text-sm text-muted-foreground">{summary}</p>
              <div className="space-y-2">
                {rows.slice(0, 6).map((row, index) => (
                  <div key={`${row.accountNumber}-${index}`} className="rounded-xl border border-border bg-muted/20 px-3 py-2">
                    <p className="font-medium text-foreground">{row.accountName}</p>
                    <p className="text-xs text-muted-foreground">{row.accountNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.branch || "No branch"} {row.dateOfDormancy ? `· ${row.dateOfDormancy}` : ""}
                    </p>
                  </div>
                ))}
              </div>
              {rows.length > 6 ? (
                <p className="text-xs text-muted-foreground">
                  Showing 6 of {rows.length} rows before sync.
                </p>
              ) : null}
              <div className="rounded-xl border border-dashed border-border px-3 py-3 text-xs leading-relaxed text-muted-foreground">
                Direct Excel parsing is still best handled by the existing sync scripts. This page supports JSON/CSV import immediately against the shared backend dataset.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
