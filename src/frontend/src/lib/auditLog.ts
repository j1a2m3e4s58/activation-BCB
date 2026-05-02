export type AuditActorType = "customer" | "staff" | "masterAdmin" | "system";
export type AuditArea =
  | "customerPortal"
  | "staffAuth"
  | "followups"
  | "reactivations"
  | "activated"
  | "accessControl"
  | "account"
  | "print";

export interface AuditLogEntry {
  id: string;
  createdAt: string;
  actorType: AuditActorType;
  actorName: string;
  area: AuditArea;
  action: string;
  summary: string;
  accountNumber?: string;
  accountName?: string;
  referenceId?: string;
  details?: Record<string, string | number | boolean | null | undefined>;
}

const AUDIT_LOG_STORAGE_KEY = "bcb-audit-log-v1";
const AUDIT_LOG_EVENT = "bcb-audit-log-updated";
const MAX_AUDIT_LOG_ENTRIES = 1000;

function isBrowser() {
  return typeof window !== "undefined";
}

function createAuditId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `audit_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function readAuditLogs(): AuditLogEntry[] {
  if (!isBrowser()) return [];

  try {
    const raw = window.localStorage.getItem(AUDIT_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AuditLogEntry[];
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (entry) =>
          entry &&
          typeof entry.id === "string" &&
          typeof entry.createdAt === "string" &&
          typeof entry.action === "string",
      )
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  } catch {
    return [];
  }
}

export function writeAuditLogs(entries: AuditLogEntry[]) {
  if (!isBrowser()) return;

  window.localStorage.setItem(
    AUDIT_LOG_STORAGE_KEY,
    JSON.stringify(entries.slice(0, MAX_AUDIT_LOG_ENTRIES)),
  );
  window.dispatchEvent(new CustomEvent(AUDIT_LOG_EVENT));
}

export function logAuditAction(
  input: Omit<AuditLogEntry, "id" | "createdAt">,
) {
  if (!isBrowser()) return;

  const entry: AuditLogEntry = {
    id: createAuditId(),
    createdAt: new Date().toISOString(),
    ...input,
  };

  writeAuditLogs([entry, ...readAuditLogs()]);
}

export function clearAuditLogs() {
  writeAuditLogs([]);
}

export function subscribeAuditLogs(callback: () => void) {
  if (!isBrowser()) return () => {};

  function handleStorage(event: StorageEvent) {
    if (event.key === AUDIT_LOG_STORAGE_KEY) {
      callback();
    }
  }

  window.addEventListener(AUDIT_LOG_EVENT, callback);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(AUDIT_LOG_EVENT, callback);
    window.removeEventListener("storage", handleStorage);
  };
}
