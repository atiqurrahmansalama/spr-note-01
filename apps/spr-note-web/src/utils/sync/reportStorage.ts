import type { SyncReportRecord } from "./types";
import {
  compactReportForLocalStorage,
  isQuotaExceededError,
  isReportUnsynced,
  LEGACY_GLOBAL_STORAGE_KEY,
  PENDING_SYNC_KEY,
  resolveSyncTenantId,
} from "./reportUtils";

/**
 * Sync Storage & Quota Management Layer
 * =====================================
 * - IndexedDB (`dailyProgressRepository`) holds the full multi-GB report cache
 *   (both synced and unsynced reports, strictly isolated per tenant).
 * - `localStorage` (`spr_reports_local_<tenantId>_v1`) stores ONLY unsynced,
 *   pending, grace-period, failed, or locally-edited reports.
 * - Legacy global key `spr_reports_local_v1` is automatically drained and removed
 *   to free browser quota and prevent cross-tenant data leakage.
 */

const memoryUnsyncedByTenant = new Map<string, SyncReportRecord[]>();

export const activeGraceTimers = new Map<
  string | number,
  ReturnType<typeof setTimeout>
>();

export const clearGracePeriodTimer = (reportId: string | number): void => {
  if (activeGraceTimers.has(reportId)) {
    clearTimeout(activeGraceTimers.get(reportId));
    activeGraceTimers.delete(reportId);
  }
};

export const pruneSyncedReportsFromAllLocalStorageKeys = (): void => {
  if (typeof localStorage === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("spr_reports_local")) keys.push(k);
    }

    for (const k of keys) {
      if (k === LEGACY_GLOBAL_STORAGE_KEY) {
        localStorage.removeItem(k);
        continue;
      }
      try {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const unsyncedOnly = parsed
            .filter(isReportUnsynced)
            .map(compactReportForLocalStorage);
          if (unsyncedOnly.length === 0) {
            localStorage.removeItem(k);
          } else {
            localStorage.setItem(k, JSON.stringify(unsyncedOnly));
          }
        }
      } catch {}
    }
  } catch {}
};

export const readPendingQueue = (): Array<string | number> => {
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(PENDING_SYNC_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const safeSetPendingQueue = (queueIds: Array<string | number>): void => {
  if (typeof localStorage === "undefined") return;
  const normalized = Array.from(
    new Set(
      (Array.isArray(queueIds) ? queueIds : [])
        .map((id) => (id !== null && id !== undefined ? String(id) : ""))
        .filter(Boolean)
    )
  );
  try {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(normalized));
  } catch (err) {
    if (isQuotaExceededError(err)) {
      pruneSyncedReportsFromAllLocalStorageKeys();
      try {
        localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(normalized));
        return;
      } catch (retryErr) {
        console.warn(
          "[SyncEngine] Failed to persist pending sync queue after quota cleanup:",
          retryErr
        );
        return;
      }
    }
    console.warn("[SyncEngine] Failed to persist pending sync queue:", err);
  }
};

/**
 * Authoritative quota-safe writer for localStorage report caches.
 * Strictly persists ONLY unsynced reports under the active tenant key,
 * purges the legacy global `spr_reports_local_v1` duplicate, and falls back
 * gracefully to compaction + in-memory + IndexedDB without throwing QuotaExceededError.
 */
export const persistUnsyncedLocalReports = (
  reports: SyncReportRecord[],
  explicitTenantId?: string | null
): void => {
  const tenantId = resolveSyncTenantId(explicitTenantId);
  const tenantKey = `spr_reports_local_${tenantId}_v1`;
  const unsyncedOnly = (Array.isArray(reports) ? reports : []).filter(isReportUnsynced);

  memoryUnsyncedByTenant.set(tenantId, unsyncedOnly);

  if (typeof localStorage === "undefined") return;

  try {
    if (localStorage.getItem(LEGACY_GLOBAL_STORAGE_KEY) !== null) {
      localStorage.removeItem(LEGACY_GLOBAL_STORAGE_KEY);
    }
  } catch {}

  if (unsyncedOnly.length === 0) {
    try {
      localStorage.removeItem(tenantKey);
    } catch {}
    return;
  }

  try {
    localStorage.setItem(tenantKey, JSON.stringify(unsyncedOnly));
    return;
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      console.warn("[SyncEngine] Unexpected localStorage write warning:", err);
      return;
    }
  }

  pruneSyncedReportsFromAllLocalStorageKeys();
  try {
    localStorage.setItem(tenantKey, JSON.stringify(unsyncedOnly));
    return;
  } catch {}

  const compacted = unsyncedOnly.map(compactReportForLocalStorage);
  try {
    localStorage.setItem(tenantKey, JSON.stringify(compacted));
  } catch (err2) {
    console.warn(
      "[SyncEngine] localStorage quota exhausted even after compaction; relying on IndexedDB & in-memory buffer.",
      err2
    );
  }
};

export const mirrorReportsToIndexedDB = (
  items: SyncReportRecord[],
  explicitTenantId?: string | null
): void => {
  if (!Array.isArray(items) || items.length === 0) return;
  const tenantId = resolveSyncTenantId(explicitTenantId);
  import("../../offline")
    .then(({ dailyProgressRepository }) => {
      dailyProgressRepository.bulkHydrate(items as any[], { tenantId }).catch(() => {});
    })
    .catch(() => {});
};

/**
 * Fetch all local unsynced reports with canonical deduplication across tenant key,
 * legacy global key (if not yet drained), and in-memory fallback buffer.
 */
export const getLocalReports = (
  explicitTenantId?: string | null
): SyncReportRecord[] => {
  try {
    const tenantId = resolveSyncTenantId(explicitTenantId);
    const reportMap = new Map<string, SyncReportRecord>();

    const ingestItem = (r: SyncReportRecord) => {
      if (!r || typeof r !== "object") return;
      const uniqKey = r.report_unique_id
        ? String(r.report_unique_id).trim().toUpperCase()
        : "";
      const k = uniqKey || String(r.id || "").trim();
      if (!k) return;

      const existing = reportMap.get(k);
      if (!existing) {
        reportMap.set(k, r);
        return;
      }

      const hasNumericId =
        typeof r.id === "number" ||
        (!isNaN(Number(r.id)) && !String(r.id).includes("-"));
      const existingHasNumeric =
        typeof existing.id === "number" ||
        (!isNaN(Number(existing.id)) && !String(existing.id).includes("-"));
      const chosenId = hasNumericId
        ? r.id
        : existingHasNumeric
        ? existing.id
        : r.id || existing.id;

      const rTime = new Date(r.client_updated_at || r.updated_at || 0).getTime();
      const existingTime = new Date(
        existing.client_updated_at || existing.updated_at || 0
      ).getTime();
      const newer = rTime >= existingTime ? r : existing;
      const older = rTime >= existingTime ? existing : r;
      const isPendingOrGrace =
        newer.sync_status === "PENDING" || newer.sync_status === "GRACE_PERIOD";
      const isSynced = newer.sync_status === "SYNCED";

      reportMap.set(k, {
        ...older,
        ...newer,
        id: chosenId,
        server_id: r.server_id || existing.server_id,
        report_unique_id: newer.report_unique_id || older.report_unique_id,
        sync_status: newer.sync_status || older.sync_status || "PENDING",
        sync_error: isPendingOrGrace || isSynced ? null : newer.sync_error || null,
        last_sync_error_at:
          isPendingOrGrace || isSynced ? null : newer.last_sync_error_at || null,
        is_edited:
          newer.is_edited !== undefined
            ? Boolean(newer.is_edited)
            : Boolean(older.is_edited),
        edited_at:
          (newer.is_edited
            ? newer.edited_at || newer.edit_time
            : older.is_edited
            ? older.edited_at || older.edit_time
            : null) || null,
        is_local_edited: isSynced
          ? false
          : Boolean(newer.is_local_edited || older.is_local_edited),
        client_updated_at: newer.client_updated_at || older.client_updated_at,
      });
    };

    const readArrayFromStorage = (key: string) => {
      if (typeof localStorage === "undefined") return;
      const raw = localStorage.getItem(key);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) parsed.forEach(ingestItem);
      } catch {}
    };

    readArrayFromStorage(`spr_reports_local_${tenantId}_v1`);
    readArrayFromStorage(LEGACY_GLOBAL_STORAGE_KEY);

    const memList = memoryUnsyncedByTenant.get(tenantId);
    if (Array.isArray(memList)) memList.forEach(ingestItem);

    return Array.from(reportMap.values());
  } catch (error) {
    console.error("[SyncEngine] Failed to parse local storage:", error);
    return [];
  }
};

/**
 * Permanently purge report(s) from local sync stores, queues, and grace timers.
 */
export const deleteReportFromSync = (
  identifiers: string | number | Array<string | number>,
  tenantId: string | null = null
): void => {
  const targetIds = (Array.isArray(identifiers) ? identifiers : [identifiers])
    .map((id) => String(id || "").trim().toLowerCase())
    .filter(Boolean);

  if (targetIds.length === 0) return;
  const targetIdSet = new Set(targetIds);

  targetIds.forEach((id) => clearGracePeriodTimer(id));

  const matchesTarget = (r: SyncReportRecord) => {
    const rId = String(r.id || "").trim().toLowerCase();
    const rUniq = String(r.report_unique_id || "").trim().toLowerCase();
    const rServer = String(r.server_id || "").trim().toLowerCase();
    return (
      targetIdSet.has(rId) ||
      targetIdSet.has(rUniq) ||
      targetIdSet.has(rServer)
    );
  };

  const resolvedTid = resolveSyncTenantId(tenantId);
  const memList = memoryUnsyncedByTenant.get(resolvedTid);
  if (Array.isArray(memList)) {
    memoryUnsyncedByTenant.set(
      resolvedTid,
      memList.filter((r) => !matchesTarget(r))
    );
  }

  try {
    const matchingKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.startsWith("spr_reports_local") ||
          k === "spr_reports_cache" ||
          k === "spr_local_reports")
      ) {
        matchingKeys.push(k);
      }
    }

    for (const k of matchingKeys) {
      try {
        const raw = JSON.parse(localStorage.getItem(k) || "[]");
        if (Array.isArray(raw)) {
          const filtered = raw.filter((r) => !matchesTarget(r));
          if (filtered.length === 0) {
            localStorage.removeItem(k);
          } else {
            localStorage.setItem(k, JSON.stringify(filtered));
          }
        }
      } catch {}
    }
  } catch {}

  safeSetPendingQueue(
    readPendingQueue().filter(
      (qId) => !targetIdSet.has(String(qId).trim().toLowerCase())
    )
  );
};
