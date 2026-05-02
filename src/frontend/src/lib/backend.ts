import { useActor } from "@caffeineai/core-infrastructure";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createActor } from "../backend";
import envConfig from "../../env.json";
import {
  clearAuditLogs as clearLocalAuditLogs,
  logAuditAction,
  readAuditLogs,
  type AuditLogEntry,
} from "./auditLog";
import type {
  PublicationAccount,
  DormantAccount,
  FollowupRecord,
  OnlineReactivation,
  AlreadyActivated,
  AuditEntry,
  VerifyResult,
  SubmissionAck,
} from "../backend";
import { ExternalBlob } from "../backend";

export type { PublicationAccount, DormantAccount, FollowupRecord, OnlineReactivation, AlreadyActivated, AuditEntry, VerifyResult, SubmissionAck };
export { ExternalBlob };

// ─── Query Keys ────────────────────────────────────────────────────────────────
export const QUERY_KEYS = {
  publicationAccounts: ["publicationAccounts"],
  dormantAccounts: ["dormantAccounts"],
  followups: ["followups"],
  archivedFollowups: ["archivedFollowups"],
  pendingReactivations: ["pendingReactivations"],
  archivedReactivations: ["archivedReactivations"],
  activatedAccounts: (search?: string | null) => ["activatedAccounts", search ?? null],
  archivedActivatedAccounts: ["archivedActivatedAccounts"],
  auditEntries: (search?: string | null) => ["auditEntries", search ?? null],
  isCallerAdmin: ["isCallerAdmin"],
} as const;

// ─── Shared actor factory ─────────────────────────────────────────────────────
function useBackendActor() {
  return useActor(createActor);
}

const HAS_BACKEND_CONFIG =
  envConfig.backend_host !== "undefined" &&
  envConfig.backend_canister_id !== "undefined";

const STORAGE_KEYS = {
  followups: "bcb-local-followups",
  reactivations: "bcb-local-reactivations",
  activated: "bcb-local-activated",
} as const;

const STAFF_SESSION_TOKEN_STORAGE_KEY = "bcb-staff-session-token-v2";

interface StoredFollowupRecord {
  id: string;
  accountNumber: string;
  accountName: string;
  phoneNumber: string;
  createdAt: string;
  updatedAt?: string;
}

interface StoredReactivationRecord {
  id: string;
  fullName: string;
  phoneNumber: string;
  accountNumber: string;
  extraInfo?: string;
  updatedAt?: string;
  ghanaCardFrontAssetId?: string;
  ghanaCardBackAssetId?: string;
  ghanaCardSelfieAssetId?: string;
  ghanaCardFrontThumbUrl?: string;
  ghanaCardBackThumbUrl?: string;
  ghanaCardSelfieThumbUrl?: string;
  ghanaCardFrontUrl: string;
  ghanaCardBackUrl: string;
  ghanaCardSelfieUrl: string;
  createdAt: string;
  status: string;
  activatedAt?: string;
}

interface StoredActivatedRecord {
  id: string;
  fullName: string;
  phoneNumber: string;
  accountNumber: string;
  extraInfo?: string;
  updatedAt?: string;
  ghanaCardFrontAssetId?: string;
  ghanaCardBackAssetId?: string;
  ghanaCardSelfieAssetId?: string;
  ghanaCardFrontThumbUrl?: string;
  ghanaCardBackThumbUrl?: string;
  ghanaCardSelfieThumbUrl?: string;
  ghanaCardFrontUrl: string;
  ghanaCardBackUrl: string;
  ghanaCardSelfieUrl: string;
  createdAt: string;
  exportedAt: string;
}

function isBrowser() {
  return typeof window !== "undefined";
}

function readStorage<T>(key: string): T[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as T[];
    if (!Array.isArray(parsed)) return [];

    let didChange = false;
    const normalized = parsed.map((item) => {
      if (
        item &&
        typeof item === "object" &&
        "id" in (item as Record<string, unknown>) &&
        typeof (item as Record<string, unknown>).id === "string"
      ) {
        const currentId = (item as Record<string, unknown>).id as string;
        const nextId = normalizeStoredId(currentId);
        if (nextId !== currentId) {
          didChange = true;
          return {
            ...(item as Record<string, unknown>),
            id: nextId,
          } as T;
        }
      }

      return item;
    });

    if (didChange) {
      writeStorage(key, normalized);
    }

    return normalized;
  } catch {
    return [];
  }
}

function writeStorage<T>(key: string, value: T[]) {
  if (!isBrowser()) return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

function byNewest<T extends { createdAt: string }>(left: T, right: T) {
  return right.createdAt.localeCompare(left.createdAt);
}

function readStaffSessionToken() {
  if (!isBrowser()) return null;
  return window.localStorage.getItem(STAFF_SESSION_TOKEN_STORAGE_KEY);
}

function localAudit(referenceId: string, updatedAt: string, editedCount = 0) {
  return {
    referenceId,
    createdBy: undefined,
    updatedAt,
    updatedBy: undefined,
    editedCount: BigInt(editedCount),
    source: "localFallback",
  };
}

function localArchive() {
  return {
    isArchived: false,
    archivedAt: undefined,
    archivedBy: undefined,
    archiveReason: undefined,
  };
}

function toBackendAuditActorType(actorType: AuditLogEntry["actorType"]): AuditEntry["actorType"] {
  switch (actorType) {
    case "customer":
      return "customer";
    case "staff":
      return "staff";
    case "masterAdmin":
      return "masterAdmin";
    default:
      return "system";
  }
}

function toAuditEntry(entry: AuditLogEntry): AuditEntry {
  return {
    id: BigInt(normalizeStoredId(entry.id)),
    createdAt: entry.createdAt,
    actorType: toBackendAuditActorType(entry.actorType),
    actorName: entry.actorName,
    area: entry.area,
    action: entry.action,
    summary: entry.summary,
    accountNumber: entry.accountNumber,
    accountName: entry.accountName,
    referenceId: entry.referenceId,
    details: Object.entries(entry.details ?? {}).map(([key, value]) => [
      key,
      String(value),
    ]),
  };
}

function composeExtraInfo(
  extraInfo?: string,
  updatedAt?: string,
): string | undefined {
  const normalizedExtra = extraInfo?.trim();
  const editNote =
    updatedAt && updatedAt !== ""
      ? `Edited on ${formatLocalDateTime(updatedAt)}`
      : "";

  if (normalizedExtra && editNote) {
    return `${normalizedExtra} | ${editNote}`;
  }

  return normalizedExtra || editNote || undefined;
}

function formatLocalDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GH", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeStoredId(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits) return digits;

  let hash = 0n;
  for (const char of value) {
    hash = hash * 31n + BigInt(char.charCodeAt(0));
  }
  return hash.toString();
}

function toFollowupRecord(record: StoredFollowupRecord): FollowupRecord {
  return {
    id: BigInt(normalizeStoredId(record.id)),
    accountNumber: record.accountNumber,
    accountName: record.accountName,
    phoneNumber: record.phoneNumber,
    createdAt: record.createdAt,
    audit: localAudit(`LOCAL-FU-${normalizeStoredId(record.id)}`, record.updatedAt ?? record.createdAt, record.updatedAt ? 1 : 0),
    archive: localArchive(),
  };
}

function toOnlineReactivationPreview(
  record: StoredReactivationRecord,
): OnlineReactivation {
  const frontUrl =
    record.ghanaCardFrontThumbUrl ||
    record.ghanaCardFrontUrl ||
    "/assets/images/placeholder.svg";
  const backUrl =
    record.ghanaCardBackThumbUrl ||
    record.ghanaCardBackUrl ||
    "/assets/images/placeholder.svg";
  const selfieUrl =
    record.ghanaCardSelfieThumbUrl ||
    record.ghanaCardSelfieUrl ||
    "/assets/images/placeholder.svg";

  return {
    id: BigInt(normalizeStoredId(record.id)),
    fullName: record.fullName,
    phoneNumber: record.phoneNumber,
    accountNumber: record.accountNumber,
    extraInfo: composeExtraInfo(record.extraInfo, record.updatedAt),
    ghanaCardFrontKey: ExternalBlob.fromURL(frontUrl),
    ghanaCardBackKey: ExternalBlob.fromURL(backUrl),
    ghanaCardSelfieKey: ExternalBlob.fromURL(selfieUrl),
    createdAt: record.createdAt,
    status: record.status,
    activatedAt: record.activatedAt,
    audit: localAudit(`LOCAL-REQ-${normalizeStoredId(record.id)}`, record.updatedAt ?? record.createdAt, record.updatedAt ? 1 : 0),
    archive: localArchive(),
  };
}

async function toOnlineReactivation(
  record: StoredReactivationRecord,
): Promise<OnlineReactivation> {
  const frontUrl = await resolveImageUrl(
    record.ghanaCardFrontAssetId,
    record.ghanaCardFrontThumbUrl,
    record.ghanaCardFrontUrl,
  );
  const backUrl = await resolveImageUrl(
    record.ghanaCardBackAssetId,
    record.ghanaCardBackThumbUrl,
    record.ghanaCardBackUrl,
  );
  const selfieUrl = await resolveImageUrl(
    record.ghanaCardSelfieAssetId,
    record.ghanaCardSelfieThumbUrl,
    record.ghanaCardSelfieUrl,
  );

  return {
    id: BigInt(normalizeStoredId(record.id)),
    fullName: record.fullName,
    phoneNumber: record.phoneNumber,
    accountNumber: record.accountNumber,
    extraInfo: composeExtraInfo(record.extraInfo, record.updatedAt),
    ghanaCardFrontKey: ExternalBlob.fromURL(frontUrl),
    ghanaCardBackKey: ExternalBlob.fromURL(backUrl),
    ghanaCardSelfieKey: ExternalBlob.fromURL(selfieUrl),
    createdAt: record.createdAt,
    status: record.status,
    activatedAt: record.activatedAt,
    audit: localAudit(`LOCAL-REQ-${normalizeStoredId(record.id)}`, record.updatedAt ?? record.createdAt, record.updatedAt ? 1 : 0),
    archive: localArchive(),
  };
}

function toActivatedRecordPreview(
  record: StoredActivatedRecord,
): AlreadyActivated {
  const frontUrl =
    record.ghanaCardFrontThumbUrl ||
    record.ghanaCardFrontUrl ||
    "/assets/images/placeholder.svg";
  const backUrl =
    record.ghanaCardBackThumbUrl ||
    record.ghanaCardBackUrl ||
    "/assets/images/placeholder.svg";
  const selfieUrl =
    record.ghanaCardSelfieThumbUrl ||
    record.ghanaCardSelfieUrl ||
    "/assets/images/placeholder.svg";

  return {
    id: BigInt(normalizeStoredId(record.id)),
    fullName: record.fullName,
    phoneNumber: record.phoneNumber,
    accountNumber: record.accountNumber,
    extraInfo: composeExtraInfo(record.extraInfo, record.updatedAt),
    ghanaCardFrontKey: ExternalBlob.fromURL(frontUrl),
    ghanaCardBackKey: ExternalBlob.fromURL(backUrl),
    ghanaCardSelfieKey: ExternalBlob.fromURL(selfieUrl),
    createdAt: record.createdAt,
    exportedAt: record.exportedAt,
    originReactivationId: BigInt(normalizeStoredId(record.id)),
    audit: localAudit(`LOCAL-ACT-${normalizeStoredId(record.id)}`, record.updatedAt ?? record.exportedAt, record.updatedAt ? 1 : 0),
    archive: localArchive(),
  };
}

async function toActivatedRecord(
  record: StoredActivatedRecord,
): Promise<AlreadyActivated> {
  const frontUrl = await resolveImageUrl(
    record.ghanaCardFrontAssetId,
    record.ghanaCardFrontThumbUrl,
    record.ghanaCardFrontUrl,
  );
  const backUrl = await resolveImageUrl(
    record.ghanaCardBackAssetId,
    record.ghanaCardBackThumbUrl,
    record.ghanaCardBackUrl,
  );
  const selfieUrl = await resolveImageUrl(
    record.ghanaCardSelfieAssetId,
    record.ghanaCardSelfieThumbUrl,
    record.ghanaCardSelfieUrl,
  );

  return {
    id: BigInt(normalizeStoredId(record.id)),
    fullName: record.fullName,
    phoneNumber: record.phoneNumber,
    accountNumber: record.accountNumber,
    extraInfo: composeExtraInfo(record.extraInfo, record.updatedAt),
    ghanaCardFrontKey: ExternalBlob.fromURL(frontUrl),
    ghanaCardBackKey: ExternalBlob.fromURL(backUrl),
    ghanaCardSelfieKey: ExternalBlob.fromURL(selfieUrl),
    createdAt: record.createdAt,
    exportedAt: record.exportedAt,
    originReactivationId: BigInt(normalizeStoredId(record.id)),
    audit: localAudit(`LOCAL-ACT-${normalizeStoredId(record.id)}`, record.updatedAt ?? record.exportedAt, record.updatedAt ? 1 : 0),
    archive: localArchive(),
  };
}

function createLocalId() {
  return `${Date.now()}${Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, "0")}`;
}

function ok<T>(value: T) {
  return { __kind__: "ok" as const, ok: value };
}

function err(message: string) {
  return { __kind__: "err" as const, err: message };
}

const LOCAL_DB_NAME = "bcb-reactivation-local-db";
const LOCAL_DB_VERSION = 1;
const ASSET_STORE = "reactivation-assets";

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isBrowser() || !("indexedDB" in window)) {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }

    const request = window.indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ASSET_STORE)) {
        db.createObjectStore(ASSET_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open local database."));
  });
}

function putAsset(dataUrl: string): Promise<string> {
  return new Promise(async (resolve, reject) => {
    try {
      const db = await openLocalDb();
      const assetId = createLocalId();
      const tx = db.transaction(ASSET_STORE, "readwrite");
      tx.objectStore(ASSET_STORE).put(dataUrl, assetId);
      tx.oncomplete = () => {
        db.close();
        resolve(assetId);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed to save asset."));
      };
    } catch (error) {
      reject(error);
    }
  });
}

function getAsset(assetId?: string): Promise<string | null> {
  return new Promise(async (resolve, reject) => {
    if (!assetId) {
      resolve(null);
      return;
    }

    try {
      const db = await openLocalDb();
      const tx = db.transaction(ASSET_STORE, "readonly");
      const request = tx.objectStore(ASSET_STORE).get(assetId);
      request.onsuccess = () => {
        db.close();
        resolve(typeof request.result === "string" ? request.result : null);
      };
      request.onerror = () => {
        db.close();
        reject(request.error ?? new Error("Failed to load asset."));
      };
    } catch (error) {
      reject(error);
    }
  });
}

function deleteAssets(assetIds: Array<string | undefined>): Promise<void> {
  return new Promise(async (resolve, reject) => {
    const ids = assetIds.filter((value): value is string => Boolean(value));
    if (ids.length === 0) {
      resolve();
      return;
    }

    try {
      const db = await openLocalDb();
      const tx = db.transaction(ASSET_STORE, "readwrite");
      const store = tx.objectStore(ASSET_STORE);
      ids.forEach((id) => store.delete(id));
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed to delete stored assets."));
      };
    } catch (error) {
      reject(error);
    }
  });
}

async function resolveImageUrl(
  assetId?: string,
  thumbnailUrl?: string,
  fallbackUrl?: string,
) {
  try {
    const stored = await getAsset(assetId);
    if (stored) return stored;
  } catch {
    // Fall back to the persisted preview/thumbnail instead of breaking the page.
  }

  return thumbnailUrl || fallbackUrl || "/assets/images/placeholder.svg";
}

function createThumbnailDataUrl(
  sourceUrl: string,
  maxSize = 240,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!isBrowser()) {
      reject(new Error("Browser APIs are not available."));
      return;
    }

    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const scale = Math.min(maxSize / image.width, maxSize / image.height, 1);
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));

      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Failed to create thumbnail canvas."));
        return;
      }

      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.78));
    };
    image.onerror = () => reject(new Error("Failed to create thumbnail."));
    image.src = sourceUrl;
  });
}

async function ensureReactivationThumbs(
  records: StoredReactivationRecord[],
): Promise<void> {
  const nextRecords = [...records];
  let didChange = false;

  for (let index = 0; index < nextRecords.length; index += 1) {
    const record = nextRecords[index];
    const updates: Partial<StoredReactivationRecord> = {};

    if (!record.ghanaCardFrontThumbUrl) {
      try {
        const full =
          (await getAsset(record.ghanaCardFrontAssetId)) ??
          record.ghanaCardFrontUrl;
        if (full) {
          updates.ghanaCardFrontThumbUrl = await createThumbnailDataUrl(full);
        }
      } catch {
        updates.ghanaCardFrontThumbUrl =
          record.ghanaCardFrontUrl || "/assets/images/placeholder.svg";
      }
    }
    if (!record.ghanaCardBackThumbUrl) {
      try {
        const full =
          (await getAsset(record.ghanaCardBackAssetId)) ??
          record.ghanaCardBackUrl;
        if (full) {
          updates.ghanaCardBackThumbUrl = await createThumbnailDataUrl(full);
        }
      } catch {
        updates.ghanaCardBackThumbUrl =
          record.ghanaCardBackUrl || "/assets/images/placeholder.svg";
      }
    }
    if (!record.ghanaCardSelfieThumbUrl) {
      try {
        const full =
          (await getAsset(record.ghanaCardSelfieAssetId)) ??
          record.ghanaCardSelfieUrl;
        if (full) {
          updates.ghanaCardSelfieThumbUrl = await createThumbnailDataUrl(full);
        }
      } catch {
        updates.ghanaCardSelfieThumbUrl =
          record.ghanaCardSelfieUrl || "/assets/images/placeholder.svg";
      }
    }

    if (Object.keys(updates).length > 0) {
      nextRecords[index] = { ...record, ...updates };
      didChange = true;
    }
  }

  if (didChange) {
    writeStorage(STORAGE_KEYS.reactivations, nextRecords);
  }
}

async function ensureActivatedThumbs(
  records: StoredActivatedRecord[],
): Promise<void> {
  const nextRecords = [...records];
  let didChange = false;

  for (let index = 0; index < nextRecords.length; index += 1) {
    const record = nextRecords[index];
    const updates: Partial<StoredActivatedRecord> = {};

    if (!record.ghanaCardFrontThumbUrl) {
      try {
        const full =
          (await getAsset(record.ghanaCardFrontAssetId)) ??
          record.ghanaCardFrontUrl;
        if (full) {
          updates.ghanaCardFrontThumbUrl = await createThumbnailDataUrl(full);
        }
      } catch {
        updates.ghanaCardFrontThumbUrl =
          record.ghanaCardFrontUrl || "/assets/images/placeholder.svg";
      }
    }
    if (!record.ghanaCardBackThumbUrl) {
      try {
        const full =
          (await getAsset(record.ghanaCardBackAssetId)) ??
          record.ghanaCardBackUrl;
        if (full) {
          updates.ghanaCardBackThumbUrl = await createThumbnailDataUrl(full);
        }
      } catch {
        updates.ghanaCardBackThumbUrl =
          record.ghanaCardBackUrl || "/assets/images/placeholder.svg";
      }
    }
    if (!record.ghanaCardSelfieThumbUrl) {
      try {
        const full =
          (await getAsset(record.ghanaCardSelfieAssetId)) ??
          record.ghanaCardSelfieUrl;
        if (full) {
          updates.ghanaCardSelfieThumbUrl = await createThumbnailDataUrl(full);
        }
      } catch {
        updates.ghanaCardSelfieThumbUrl =
          record.ghanaCardSelfieUrl || "/assets/images/placeholder.svg";
      }
    }

    if (Object.keys(updates).length > 0) {
      nextRecords[index] = { ...record, ...updates };
      didChange = true;
    }
  }

  if (didChange) {
    writeStorage(STORAGE_KEYS.activated, nextRecords);
  }
}

// ─── Public hooks ─────────────────────────────────────────────────────────────
export function usePublicationAccounts() {
  const { actor, isFetching } = useBackendActor();
  return useQuery<PublicationAccount[]>({
    queryKey: QUERY_KEYS.publicationAccounts,
    queryFn: async () => {
      if (HAS_BACKEND_CONFIG && actor) {
        return actor.getPublicationAccounts();
      }

      const response = await fetch("/data/publication-accounts.json", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to load publication accounts.");
      }

      const payload = (await response.json()) as
        | PublicationAccount[]
        | { records?: PublicationAccount[] };

      if (Array.isArray(payload)) {
        return payload;
      }

      return Array.isArray(payload.records) ? payload.records : [];
    },
    staleTime: 5 * 60_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function useDormantAccounts() {
  const { actor, isFetching } = useBackendActor();
  return useQuery<DormantAccount[]>({
    queryKey: QUERY_KEYS.dormantAccounts,
    queryFn: async () => {
      if (HAS_BACKEND_CONFIG && actor) {
        return actor.getDormantAccounts();
      }

      const response = await fetch("/data/dormant-accounts.json", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to load dormant accounts.");
      }

      const payload = (await response.json()) as
        | DormantAccount[]
        | { records?: DormantAccount[] };

      if (Array.isArray(payload)) {
        return payload;
      }

      return Array.isArray(payload.records) ? payload.records : [];
    },
    staleTime: 5 * 60_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function useVerifyAccount() {
  const { actor } = useBackendActor();
  return useMutation<VerifyResult, Error, string>({
    mutationFn: async (accountNumber: string) => {
      if (HAS_BACKEND_CONFIG && actor) {
        return actor.verifyAccount(accountNumber.trim());
      }

      const response = await fetch("/data/dormant-accounts.json", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to verify account.");
      }

      const payload = (await response.json()) as
        | DormantAccount[]
        | { records?: DormantAccount[] };

      const records = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.records)
          ? payload.records
          : [];

      const normalizedInput = accountNumber.trim();
      const match = records.find(
        (record) => record.accountNumber.trim() === normalizedInput,
      );

      if (!match) {
        return {
          found: false,
          message: "Account number not found. Please check and try again.",
        };
      }

      return {
        found: true,
        accountNumber: match.accountNumber,
        accountName: match.accountName,
        message: "Account found successfully.",
      };
    },
  });
}

export function useSubmitFollowup() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: SubmissionAck } | { __kind__: "err"; err: string },
    Error,
    { accountNumber: string; phoneNumber: string; accountName?: string }
  >({
    mutationFn: async ({ accountNumber, phoneNumber, accountName }) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const followups = readStorage<StoredFollowupRecord>(STORAGE_KEYS.followups);
        const dormantRecords = await fetch("/data/dormant-accounts.json", {
          cache: "no-store",
        }).then(async (response) => {
          if (!response.ok) return [] as DormantAccount[];
          const payload = (await response.json()) as
            | DormantAccount[]
            | { records?: DormantAccount[] };
          return Array.isArray(payload)
            ? payload
            : Array.isArray(payload.records)
              ? payload.records
              : [];
        });

        const match = dormantRecords.find(
          (record) => record.accountNumber.trim() === accountNumber.trim(),
        );

        const now = new Date().toISOString();
        const existingIndex = followups.findIndex(
          (record) => record.accountNumber.trim() === accountNumber.trim(),
        );

        if (existingIndex >= 0) {
          const existing = followups[existingIndex];
          followups[existingIndex] = {
            ...existing,
            accountName: accountName?.trim() || match?.accountName || existing.accountName,
            phoneNumber: phoneNumber.trim(),
            updatedAt: now,
          };
        } else {
          followups.unshift({
            id: createLocalId(),
            accountNumber: accountNumber.trim(),
            accountName: accountName?.trim() || match?.accountName || "",
            phoneNumber: phoneNumber.trim(),
            createdAt: now,
          });
        }
        writeStorage(STORAGE_KEYS.followups, followups);
        return ok({
          message: "Customer details saved successfully.",
          referenceId: `LOCAL-FU-${normalizeStoredId(existingIndex >= 0 ? followups[existingIndex].id : followups[0]?.id ?? createLocalId())}`,
          edited: existingIndex >= 0,
        });
      }

      return actor.submitFollowup({
        accountNumber,
        phoneNumber,
        accountName: accountName ?? undefined,
        source: "customerPortal",
        createdBy: undefined,
      });
    },
    onSuccess: (result, variables) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "customer",
          actorName: "Customer",
          area: "followups",
          action: result.ok.edited ? "followup.updated" : "followup.created",
          summary: result.ok.edited
            ? "Customer updated an existing follow-up contact."
            : "Customer submitted a follow-up contact.",
          accountNumber: variables.accountNumber,
          accountName: variables.accountName,
          referenceId: result.ok.referenceId,
          details: {
            phoneNumber: variables.phoneNumber,
            message: result.ok.message,
          },
        });
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.followups });
    },
  });
}

export function useSubmitOnlineReactivation() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: SubmissionAck } | { __kind__: "err"; err: string },
    Error,
    {
      fullName: string;
      phoneNumber: string;
      accountNumber: string;
      extraInfo: string | null;
      ghanaCardFrontKey: ExternalBlob;
      ghanaCardBackKey: ExternalBlob;
      ghanaCardSelfieKey: ExternalBlob;
      ghanaCardFrontPreviewUrl?: string;
      ghanaCardBackPreviewUrl?: string;
      ghanaCardSelfiePreviewUrl?: string;
      ghanaCardFrontMimeType?: string;
      ghanaCardBackMimeType?: string;
      ghanaCardSelfieMimeType?: string;
      ghanaCardFrontSizeBytes?: bigint;
      ghanaCardBackSizeBytes?: bigint;
      ghanaCardSelfieSizeBytes?: bigint;
      ghanaCardFrontWidth?: bigint;
      ghanaCardFrontHeight?: bigint;
      ghanaCardBackWidth?: bigint;
      ghanaCardBackHeight?: bigint;
      ghanaCardSelfieWidth?: bigint;
      ghanaCardSelfieHeight?: bigint;
    }
  >({
    mutationFn: async (params) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const [
          frontThumbUrl,
          backThumbUrl,
          selfieThumbUrl,
          frontAssetId,
          backAssetId,
          selfieAssetId,
        ] = await Promise.all([
          createThumbnailDataUrl(
            params.ghanaCardFrontPreviewUrl ??
              params.ghanaCardFrontKey.getDirectURL(),
          ),
          createThumbnailDataUrl(
            params.ghanaCardBackPreviewUrl ??
              params.ghanaCardBackKey.getDirectURL(),
          ),
          createThumbnailDataUrl(
            params.ghanaCardSelfiePreviewUrl ??
              params.ghanaCardSelfieKey.getDirectURL(),
          ),
          putAsset(
            params.ghanaCardFrontPreviewUrl ??
              params.ghanaCardFrontKey.getDirectURL(),
          ),
          putAsset(
            params.ghanaCardBackPreviewUrl ??
              params.ghanaCardBackKey.getDirectURL(),
          ),
          putAsset(
            params.ghanaCardSelfiePreviewUrl ??
              params.ghanaCardSelfieKey.getDirectURL(),
          ),
        ]);

        const phone = params.phoneNumber.trim();
        if (!/^\d{10}$/.test(phone)) {
          return err("Phone number must be exactly 10 digits.");
        }
        if (!params.fullName.trim()) {
          return err("Full name is required.");
        }
        if (!params.accountNumber.trim()) {
          return err("Account number is required.");
        }

        const reactivations = readStorage<StoredReactivationRecord>(
          STORAGE_KEYS.reactivations,
        );
        const activated = readStorage<StoredActivatedRecord>(
          STORAGE_KEYS.activated,
        );
        const now = new Date().toISOString();
        const normalizedAccount = params.accountNumber.trim();
        const dormantRecords = await fetch("/data/dormant-accounts.json", {
          cache: "no-store",
        }).then(async (response) => {
          if (!response.ok) return [] as DormantAccount[];
          const payload = (await response.json()) as
            | DormantAccount[]
            | { records?: DormantAccount[] };
          return Array.isArray(payload)
            ? payload
            : Array.isArray(payload.records)
              ? payload.records
              : [];
        });
        const dormantMatch = dormantRecords.find(
          (record) => record.accountNumber.trim() === normalizedAccount,
        );

        if (!dormantMatch) {
          return err("Account number not found in dormant accounts list.");
        }

        if (
          dormantMatch.accountName.trim().toLowerCase() !==
          params.fullName.trim().toLowerCase()
        ) {
          return err("The selected account name does not match this account number.");
        }

        const pendingIndex = reactivations.findIndex(
          (record) => record.accountNumber.trim() === normalizedAccount,
        );
        if (pendingIndex >= 0) {
          const existing = reactivations[pendingIndex];
          await deleteAssets([
            existing.ghanaCardFrontAssetId,
            existing.ghanaCardBackAssetId,
            existing.ghanaCardSelfieAssetId,
          ]);
          reactivations[pendingIndex] = {
            ...existing,
            fullName: params.fullName.trim(),
            phoneNumber: phone,
            extraInfo: params.extraInfo ?? undefined,
            ghanaCardFrontAssetId: frontAssetId,
            ghanaCardBackAssetId: backAssetId,
            ghanaCardSelfieAssetId: selfieAssetId,
            ghanaCardFrontThumbUrl: frontThumbUrl,
            ghanaCardBackThumbUrl: backThumbUrl,
            ghanaCardSelfieThumbUrl: selfieThumbUrl,
            ghanaCardFrontUrl: frontThumbUrl,
            ghanaCardBackUrl: backThumbUrl,
            ghanaCardSelfieUrl: selfieThumbUrl,
            updatedAt: now,
          };
          writeStorage(STORAGE_KEYS.reactivations, reactivations);
          return ok({
            message: "Reactivation updated successfully.",
            referenceId: `LOCAL-REQ-${normalizeStoredId(existing.id)}`,
            edited: true,
          });
        }

        const activatedIndex = activated.findIndex(
          (record) => record.accountNumber.trim() === normalizedAccount,
        );
        if (activatedIndex >= 0) {
          const existing = activated[activatedIndex];
          await deleteAssets([
            existing.ghanaCardFrontAssetId,
            existing.ghanaCardBackAssetId,
            existing.ghanaCardSelfieAssetId,
          ]);
          activated[activatedIndex] = {
            ...existing,
            fullName: params.fullName.trim(),
            phoneNumber: phone,
            extraInfo: params.extraInfo ?? undefined,
            ghanaCardFrontAssetId: frontAssetId,
            ghanaCardBackAssetId: backAssetId,
            ghanaCardSelfieAssetId: selfieAssetId,
            ghanaCardFrontThumbUrl: frontThumbUrl,
            ghanaCardBackThumbUrl: backThumbUrl,
            ghanaCardSelfieThumbUrl: selfieThumbUrl,
            ghanaCardFrontUrl: frontThumbUrl,
            ghanaCardBackUrl: backThumbUrl,
            ghanaCardSelfieUrl: selfieThumbUrl,
            updatedAt: now,
          };
          writeStorage(STORAGE_KEYS.activated, activated);
          return ok({
            message: "Reactivation updated successfully.",
            referenceId: `LOCAL-ACT-${normalizeStoredId(existing.id)}`,
            edited: true,
          });
        }

        const localId = createLocalId();
        reactivations.unshift({
          id: localId,
          fullName: params.fullName.trim(),
          phoneNumber: phone,
          accountNumber: normalizedAccount,
          extraInfo: params.extraInfo ?? undefined,
          ghanaCardFrontAssetId: frontAssetId,
          ghanaCardBackAssetId: backAssetId,
          ghanaCardSelfieAssetId: selfieAssetId,
          ghanaCardFrontThumbUrl: frontThumbUrl,
          ghanaCardBackThumbUrl: backThumbUrl,
          ghanaCardSelfieThumbUrl: selfieThumbUrl,
          ghanaCardFrontUrl: frontThumbUrl,
          ghanaCardBackUrl: backThumbUrl,
          ghanaCardSelfieUrl: selfieThumbUrl,
          createdAt: now,
          status: "pending",
        });
        writeStorage(STORAGE_KEYS.reactivations, reactivations);
        return ok({
          message: "Reactivation submitted successfully.",
          referenceId: `LOCAL-REQ-${normalizeStoredId(localId)}`,
          edited: false,
        });
      }

      return actor.submitOnlineReactivation({
        fullName: params.fullName,
        phoneNumber: params.phoneNumber,
        accountNumber: params.accountNumber,
        extraInfo: params.extraInfo ?? undefined,
        ghanaCardFrontKey: params.ghanaCardFrontKey,
        ghanaCardBackKey: params.ghanaCardBackKey,
        ghanaCardSelfieKey: params.ghanaCardSelfieKey,
        ghanaCardFrontMimeType: params.ghanaCardFrontMimeType ?? "image/jpeg",
        ghanaCardBackMimeType: params.ghanaCardBackMimeType ?? "image/jpeg",
        ghanaCardSelfieMimeType: params.ghanaCardSelfieMimeType ?? "image/jpeg",
        ghanaCardFrontSizeBytes: params.ghanaCardFrontSizeBytes ?? BigInt(0),
        ghanaCardBackSizeBytes: params.ghanaCardBackSizeBytes ?? BigInt(0),
        ghanaCardSelfieSizeBytes: params.ghanaCardSelfieSizeBytes ?? BigInt(0),
        ghanaCardFrontWidth: params.ghanaCardFrontWidth ?? BigInt(0),
        ghanaCardFrontHeight: params.ghanaCardFrontHeight ?? BigInt(0),
        ghanaCardBackWidth: params.ghanaCardBackWidth ?? BigInt(0),
        ghanaCardBackHeight: params.ghanaCardBackHeight ?? BigInt(0),
        ghanaCardSelfieWidth: params.ghanaCardSelfieWidth ?? BigInt(0),
        ghanaCardSelfieHeight: params.ghanaCardSelfieHeight ?? BigInt(0),
        source: "customerPortal",
        createdBy: undefined,
      });
    },
    onSuccess: (result, variables) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "customer",
          actorName: "Customer",
          area: "reactivations",
          action: result.ok.edited
            ? "online_reactivation.updated"
            : "online_reactivation.submitted",
          summary: result.ok.edited
            ? "Customer edited an existing online reactivation submission."
            : "Customer submitted a new online reactivation request.",
          accountNumber: variables.accountNumber,
          accountName: variables.fullName,
          referenceId: result.ok.referenceId,
          details: {
            phoneNumber: variables.phoneNumber,
            message: result.ok.message,
          },
        });
      }
      if (!HAS_BACKEND_CONFIG || !actor) {
        qc.setQueryData<OnlineReactivation[]>(
          QUERY_KEYS.pendingReactivations,
          readStorage<StoredReactivationRecord>(STORAGE_KEYS.reactivations)
            .sort(byNewest)
            .map(toOnlineReactivationPreview),
        );
        qc.setQueriesData<AlreadyActivated[]>(
          { queryKey: ["activatedAccounts"] },
          readStorage<StoredActivatedRecord>(STORAGE_KEYS.activated)
            .sort((left, right) => right.exportedAt.localeCompare(left.exportedAt))
            .map(toActivatedRecordPreview),
        );
        return;
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.pendingReactivations });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.activatedAccounts() });
    },
  });
}

// ─── Staff hooks ──────────────────────────────────────────────────────────────
export function useFollowups() {
  const { actor, isFetching } = useBackendActor();
  return useQuery<FollowupRecord[]>({
    queryKey: QUERY_KEYS.followups,
    initialData:
      !HAS_BACKEND_CONFIG || !actor
        ? readStorage<StoredFollowupRecord>(STORAGE_KEYS.followups)
            .sort(byNewest)
            .map(toFollowupRecord)
        : undefined,
    queryFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        return readStorage<StoredFollowupRecord>(STORAGE_KEYS.followups)
          .sort(byNewest)
          .map(toFollowupRecord);
      }
      const token = readStaffSessionToken();
      if (!token) return [];
      return actor.getFollowups(token);
    },
    staleTime: 15_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function useArchivedFollowups() {
  const { actor, isFetching } = useBackendActor();
  return useQuery<FollowupRecord[]>({
    queryKey: QUERY_KEYS.archivedFollowups,
    initialData: !HAS_BACKEND_CONFIG || !actor ? [] : undefined,
    queryFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        return [];
      }
      const token = readStaffSessionToken();
      if (!token) return [];
      return actor.getArchivedFollowups(token);
    },
    staleTime: 15_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function usePendingReactivations() {
  const { actor, isFetching } = useBackendActor();
  const qc = useQueryClient();
  return useQuery<OnlineReactivation[]>({
    queryKey: QUERY_KEYS.pendingReactivations,
    initialData:
      !HAS_BACKEND_CONFIG || !actor
        ? readStorage<StoredReactivationRecord>(STORAGE_KEYS.reactivations)
            .sort(byNewest)
            .map(toOnlineReactivationPreview)
        : undefined,
    queryFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const records = readStorage<StoredReactivationRecord>(
          STORAGE_KEYS.reactivations,
        ).sort(byNewest);
        const previews = records.map(toOnlineReactivationPreview);

        void ensureReactivationThumbs(records)
          .then(async () => {
            const latest = readStorage<StoredReactivationRecord>(
              STORAGE_KEYS.reactivations,
            ).sort(byNewest);
            const hydrated = await Promise.all(latest.map(toOnlineReactivation));
            qc.setQueryData(QUERY_KEYS.pendingReactivations, hydrated);
          })
          .catch(() => {
            // Preview data is already usable, so thumbnail refresh errors stay quiet.
          });

        return previews;
      }
      const token = readStaffSessionToken();
      if (!token) return [];
      return actor.getPendingReactivations(token);
    },
    staleTime: 15_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function useArchivedReactivations() {
  const { actor, isFetching } = useBackendActor();
  return useQuery<OnlineReactivation[]>({
    queryKey: QUERY_KEYS.archivedReactivations,
    initialData: !HAS_BACKEND_CONFIG || !actor ? [] : undefined,
    queryFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        return [];
      }
      const token = readStaffSessionToken();
      if (!token) return [];
      return actor.getArchivedReactivations(token);
    },
    staleTime: 15_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function useActivatedAccounts(search?: string | null) {
  const { actor, isFetching } = useBackendActor();
  const qc = useQueryClient();
  return useQuery<AlreadyActivated[]>({
    queryKey: QUERY_KEYS.activatedAccounts(search),
    initialData:
      (!HAS_BACKEND_CONFIG || !actor) && !search?.trim()
        ? readStorage<StoredActivatedRecord>(STORAGE_KEYS.activated)
            .sort((left, right) => right.exportedAt.localeCompare(left.exportedAt))
            .map(toActivatedRecordPreview)
        : undefined,
    queryFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const storedRecords = readStorage<StoredActivatedRecord>(
          STORAGE_KEYS.activated,
        ).sort((left, right) => right.exportedAt.localeCompare(left.exportedAt));
        const records = storedRecords.map(toActivatedRecordPreview);

        const filterRecords = (items: AlreadyActivated[]) => {
          if (!search?.trim()) return items;

          const query = search.trim().toLowerCase();
          return items.filter(
            (record) =>
              record.fullName.toLowerCase().includes(query) ||
              record.accountNumber.toLowerCase().includes(query) ||
              record.phoneNumber.toLowerCase().includes(query),
          );
        };

        void ensureActivatedThumbs(storedRecords)
          .then(async () => {
            const latest = readStorage<StoredActivatedRecord>(
              STORAGE_KEYS.activated,
            ).sort((left, right) =>
              right.exportedAt.localeCompare(left.exportedAt),
            );
            const hydrated = await Promise.all(latest.map(toActivatedRecord));
            qc.setQueryData(
              QUERY_KEYS.activatedAccounts(search),
              filterRecords(hydrated),
            );
          })
          .catch(() => {
            // Keep the already rendered previews if local image refresh fails.
          });

        return filterRecords(records);
      }
      const token = readStaffSessionToken();
      if (!token) return [];
      return actor.getActivatedAccounts(token, search ?? null);
    },
    staleTime: 15_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function useArchivedActivatedAccounts() {
  const { actor, isFetching } = useBackendActor();
  return useQuery<AlreadyActivated[]>({
    queryKey: QUERY_KEYS.archivedActivatedAccounts,
    initialData: !HAS_BACKEND_CONFIG || !actor ? [] : undefined,
    queryFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        return [];
      }
      const token = readStaffSessionToken();
      if (!token) return [];
      return actor.getArchivedActivatedAccounts(token);
    },
    staleTime: 15_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function useDeleteFollowups() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    bigint[]
  >({
    mutationFn: async (ids) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const idSet = new Set(ids.map((id) => id.toString()));
        const followups = readStorage<StoredFollowupRecord>(STORAGE_KEYS.followups);
        writeStorage(
          STORAGE_KEYS.followups,
          followups.filter((record) => !idSet.has(record.id)),
        );
        return ok("Follow-ups deleted successfully.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.deleteFollowups(token, ids);
    },
    onSuccess: (result, ids) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "staff",
          actorName: "Staff",
          area: "followups",
          action: "followups.deleted",
          summary: `Staff deleted ${ids.length} follow-up record(s).`,
          details: { count: ids.length, message: result.ok },
        });
      }
      if (!HAS_BACKEND_CONFIG || !actor) {
        const idSet = new Set(ids.map((id) => id.toString()));
        qc.setQueryData<FollowupRecord[]>(QUERY_KEYS.followups, (current = []) =>
          current.filter((record) => !idSet.has(String(record.id))),
        );
        return;
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.followups });
    },
  });
}

export function useClearFollowups() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    void
  >({
    mutationFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        writeStorage<StoredFollowupRecord>(STORAGE_KEYS.followups, []);
        return ok("All follow-ups cleared.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.clearFollowups(token);
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "staff",
          actorName: "Staff",
          area: "followups",
          action: "followups.cleared",
          summary: "Staff cleared all follow-up records.",
          details: { message: result.ok },
        });
      }
      if (!HAS_BACKEND_CONFIG || !actor) {
        qc.setQueryData<FollowupRecord[]>(QUERY_KEYS.followups, []);
        return;
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.followups });
    },
  });
}

export function useRestoreFollowups() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    bigint[]
  >({
    mutationFn: async (ids) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        return err("Archive restore requires the shared backend.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.restoreFollowups(token, ids);
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        qc.invalidateQueries({ queryKey: QUERY_KEYS.followups });
        qc.invalidateQueries({ queryKey: QUERY_KEYS.archivedFollowups });
      }
    },
  });
}

export function useDeleteReactivations() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    bigint[]
  >({
    mutationFn: async (ids) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const idSet = new Set(ids.map((id) => id.toString()));
        const records = readStorage<StoredReactivationRecord>(STORAGE_KEYS.reactivations);
        const removed = records.filter((record) => idSet.has(record.id));
        await deleteAssets(
          removed.flatMap((record) => [
            record.ghanaCardFrontAssetId,
            record.ghanaCardBackAssetId,
            record.ghanaCardSelfieAssetId,
          ]),
        );
        writeStorage(
          STORAGE_KEYS.reactivations,
          records.filter((record) => !idSet.has(record.id)),
        );
        return ok("Reactivations deleted successfully.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.deleteReactivations(token, ids);
    },
    onSuccess: (result, ids) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "staff",
          actorName: "Staff",
          area: "reactivations",
          action: "reactivations.deleted",
          summary: `Staff deleted ${ids.length} online reactivation record(s).`,
          details: { count: ids.length, message: result.ok },
        });
      }
      if (!HAS_BACKEND_CONFIG || !actor) {
        const idSet = new Set(ids.map((id) => id.toString()));
        qc.setQueryData<OnlineReactivation[]>(
          QUERY_KEYS.pendingReactivations,
          (current = []) =>
            current.filter((record) => !idSet.has(String(record.id))),
        );
        return;
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.pendingReactivations });
    },
  });
}

export function useClearReactivations() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    void
  >({
    mutationFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const existing = readStorage<StoredReactivationRecord>(
          STORAGE_KEYS.reactivations,
        );
        await deleteAssets(
          existing.flatMap((record) => [
            record.ghanaCardFrontAssetId,
            record.ghanaCardBackAssetId,
            record.ghanaCardSelfieAssetId,
          ]),
        );
        writeStorage<StoredReactivationRecord>(STORAGE_KEYS.reactivations, []);
        return ok("All reactivations cleared.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.clearReactivations(token);
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "staff",
          actorName: "Staff",
          area: "reactivations",
          action: "reactivations.cleared",
          summary: "Staff cleared all online reactivation records.",
          details: { message: result.ok },
        });
      }
      if (!HAS_BACKEND_CONFIG || !actor) {
        qc.setQueryData<OnlineReactivation[]>(
          QUERY_KEYS.pendingReactivations,
          [],
        );
        return;
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.pendingReactivations });
    },
  });
}

export function useRestoreReactivations() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    bigint[]
  >({
    mutationFn: async (ids) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        return err("Archive restore requires the shared backend.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.restoreReactivations(token, ids);
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        qc.invalidateQueries({ queryKey: QUERY_KEYS.pendingReactivations });
        qc.invalidateQueries({ queryKey: QUERY_KEYS.archivedReactivations });
      }
    },
  });
}

export function useExportReactivation() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: AlreadyActivated } | { __kind__: "err"; err: string },
    Error,
    bigint
  >({
    mutationFn: async (id) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const records = readStorage<StoredReactivationRecord>(STORAGE_KEYS.reactivations);
        const index = records.findIndex((record) => record.id === id.toString());
        if (index < 0) {
          return err("Record not found.");
        }

        const [record] = records.splice(index, 1);
        writeStorage(STORAGE_KEYS.reactivations, records);

        const activated = readStorage<StoredActivatedRecord>(STORAGE_KEYS.activated);
        const exportedAt = new Date().toISOString();
        const activatedRecord: StoredActivatedRecord = {
          id: record.id,
          fullName: record.fullName,
          phoneNumber: record.phoneNumber,
          accountNumber: record.accountNumber,
          extraInfo: record.extraInfo,
          updatedAt: record.updatedAt,
          ghanaCardFrontAssetId: record.ghanaCardFrontAssetId,
          ghanaCardBackAssetId: record.ghanaCardBackAssetId,
          ghanaCardSelfieAssetId: record.ghanaCardSelfieAssetId,
          ghanaCardFrontThumbUrl: record.ghanaCardFrontThumbUrl,
          ghanaCardBackThumbUrl: record.ghanaCardBackThumbUrl,
          ghanaCardSelfieThumbUrl: record.ghanaCardSelfieThumbUrl,
          ghanaCardFrontUrl: record.ghanaCardFrontUrl,
          ghanaCardBackUrl: record.ghanaCardBackUrl,
          ghanaCardSelfieUrl: record.ghanaCardSelfieUrl,
          createdAt: record.createdAt,
          exportedAt,
        };
        activated.unshift(activatedRecord);
        writeStorage(STORAGE_KEYS.activated, activated);
        return ok(await toActivatedRecord(activatedRecord));
      }

      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.exportReactivation(token, id);
    },
    onSuccess: (result, id) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "staff",
          actorName: "Staff",
          area: "activated",
          action: "reactivation.exported",
          summary: "Staff exported an online reactivation request to activated accounts.",
          accountNumber: result.ok.accountNumber,
          accountName: result.ok.fullName,
          referenceId: result.ok.audit.referenceId,
          details: {
            reactivationId: String(id),
            activatedId: String(result.ok.id),
          },
        });

        qc.setQueryData<OnlineReactivation[]>(
          QUERY_KEYS.pendingReactivations,
          (current = []) =>
            current.filter((record) => String(record.id) !== String(id)),
        );

        qc.setQueryData<AlreadyActivated[]>(
          QUERY_KEYS.activatedAccounts(null),
          (current = []) => [result.ok, ...current],
        );
      }

      if (!HAS_BACKEND_CONFIG || !actor) {
        return;
      }

      qc.invalidateQueries({ queryKey: QUERY_KEYS.pendingReactivations });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.activatedAccounts() });
    },
  });
}

export function useDeleteActivatedAccounts() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    bigint[]
  >({
    mutationFn: async (ids) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const idSet = new Set(ids.map((id) => id.toString()));
        const records = readStorage<StoredActivatedRecord>(STORAGE_KEYS.activated);
        const removed = records.filter((record) => idSet.has(record.id));
        await deleteAssets(
          removed.flatMap((record) => [
            record.ghanaCardFrontAssetId,
            record.ghanaCardBackAssetId,
            record.ghanaCardSelfieAssetId,
          ]),
        );
        writeStorage(
          STORAGE_KEYS.activated,
          records.filter((record) => !idSet.has(record.id)),
        );
        return ok("Activated accounts deleted successfully.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.deleteActivatedAccounts(token, ids);
    },
    onSuccess: (result, ids) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "staff",
          actorName: "Staff",
          area: "activated",
          action: "activated.deleted",
          summary: `Staff deleted ${ids.length} activated account record(s).`,
          details: { count: ids.length, message: result.ok },
        });
      }
      if (!HAS_BACKEND_CONFIG || !actor) {
        const idSet = new Set(ids.map((id) => id.toString()));
        qc.setQueriesData<AlreadyActivated[]>(
          { queryKey: ["activatedAccounts"] },
          (current = []) =>
            current.filter((record) => !idSet.has(String(record.id))),
        );
        return;
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.activatedAccounts() });
    },
  });
}

export function useClearActivatedAccounts() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    void
  >({
    mutationFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const existing = readStorage<StoredActivatedRecord>(STORAGE_KEYS.activated);
        await deleteAssets(
          existing.flatMap((record) => [
            record.ghanaCardFrontAssetId,
            record.ghanaCardBackAssetId,
            record.ghanaCardSelfieAssetId,
          ]),
        );
        writeStorage<StoredActivatedRecord>(STORAGE_KEYS.activated, []);
        return ok("All activated accounts cleared.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.clearActivatedAccounts(token);
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        logAuditAction({
          actorType: "staff",
          actorName: "Staff",
          area: "activated",
          action: "activated.cleared",
          summary: "Staff cleared all activated account records.",
          details: { message: result.ok },
        });
      }
      if (!HAS_BACKEND_CONFIG || !actor) {
        qc.setQueriesData<AlreadyActivated[]>(
          { queryKey: ["activatedAccounts"] },
          [],
        );
        return;
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.activatedAccounts() });
    },
  });
}

export function useRestoreActivatedAccounts() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    bigint[]
  >({
    mutationFn: async (ids) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        return err("Archive restore requires the shared backend.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.restoreActivatedAccounts(token, ids);
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        qc.invalidateQueries({ queryKey: QUERY_KEYS.activatedAccounts() });
        qc.invalidateQueries({ queryKey: QUERY_KEYS.archivedActivatedAccounts });
      }
    },
  });
}

export function useReplaceDormantAccounts() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    DormantAccount[]
  >({
    mutationFn: async (accounts) => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        return err("Data sync requires the shared backend.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.replaceDormantAccounts(token, accounts);
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        qc.invalidateQueries({ queryKey: QUERY_KEYS.publicationAccounts });
        qc.invalidateQueries({ queryKey: QUERY_KEYS.dormantAccounts });
      }
    },
  });
}

export function useAuditEntries(search?: string | null) {
  const { actor, isFetching } = useBackendActor();
  return useQuery<AuditEntry[]>({
    queryKey: QUERY_KEYS.auditEntries(search),
    initialData:
      !HAS_BACKEND_CONFIG || !actor
        ? readAuditLogs().map(toAuditEntry)
        : undefined,
    queryFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        const localEntries = readAuditLogs().map(toAuditEntry);
        if (!search?.trim()) {
          return localEntries;
        }

        const query = search.trim().toLowerCase();
        return localEntries.filter((entry) => {
          const haystack = [
            entry.actorType,
            entry.actorName,
            entry.area,
            entry.action,
            entry.summary,
            entry.accountName,
            entry.accountNumber,
            entry.referenceId,
            ...entry.details.flatMap(([key, value]) => [key, value]),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return haystack.includes(query);
        });
      }

      const token = readStaffSessionToken();
      if (!token) return [];
      return actor.getAuditEntries(token, search ?? null);
    },
    staleTime: 5_000,
    enabled: (!HAS_BACKEND_CONFIG || !!actor) && !isFetching,
  });
}

export function useClearAuditEntries() {
  const { actor } = useBackendActor();
  const qc = useQueryClient();
  return useMutation<
    { __kind__: "ok"; ok: string } | { __kind__: "err"; err: string },
    Error,
    void
  >({
    mutationFn: async () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        clearLocalAuditLogs();
        return ok("Audit log cleared.");
      }
      const token = readStaffSessionToken();
      if (!token) return err("Your staff session has expired.");
      return actor.clearAuditEntries(token);
    },
    onSuccess: () => {
      if (!HAS_BACKEND_CONFIG || !actor) {
        qc.setQueriesData<AuditEntry[]>(
          { queryKey: ["auditEntries"] },
          [],
        );
        return;
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditEntries() });
    },
  });
}

export function useIsCallerAdmin() {
  const { actor, isFetching } = useBackendActor();
  return useQuery<boolean>({
    queryKey: QUERY_KEYS.isCallerAdmin,
    queryFn: async () => {
      if (!actor) return false;
      return actor.isCallerAdmin();
    },
    enabled: !!actor && !isFetching,
  });
}

// ─── Helper to unwrap result variant ─────────────────────────────────────────
export function unwrapResult<T>(
  result: { __kind__: "ok"; ok: T } | { __kind__: "err"; err: string }
): T {
  if (result.__kind__ === "err") throw new Error(result.err);
  return result.ok;
}
