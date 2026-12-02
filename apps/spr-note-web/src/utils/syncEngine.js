import { fetchWithAuth } from "./authService";
import { auth as authStore, students as studentStore, sessions as sessionStore, savedComments as commentStore } from "./localStore";
import { createReport, updateReport } from "../api/reports";

/**
 * Hybrid Sync Engine (LocalStorage <-> Django PostgreSQL)
 * Handles offline persistence, background queueing, and delta sync with API.
 */

const LOCAL_STORAGE_KEY = "spr_reports_local_v1";
const PENDING_SYNC_KEY = "spr_reports_pending_queue";

// Listen to decoupled taxonomy push events from localStore
if (typeof window !== 'undefined') {
  window.addEventListener('spr_taxonomy_changed', (e) => {
    const { tenantId, taxonomyKey, value } = e.detail || {};
    if (tenantId && taxonomyKey) {
      queueTaxonomyPush(tenantId, taxonomyKey, value);
    }
  });
}

// Active in-memory timers for delayed grace period sync
const activeGraceTimers = new Map();

export const scheduleGracePeriodSync = (reportId, delayMs = 10 * 60 * 1000, onComplete) => {
  if (activeGraceTimers.has(reportId)) {
    clearTimeout(activeGraceTimers.get(reportId));
    activeGraceTimers.delete(reportId);
  }

  const timer = setTimeout(async () => {
    activeGraceTimers.delete(reportId);
    try {
      await commitReportToCloud(reportId);
      if (onComplete) onComplete();
    } catch (err) {
      console.warn("[SyncEngine] Auto grace sync failed for", reportId, err);
    }
  }, delayMs);

  activeGraceTimers.set(reportId, timer);
  return timer;
};

export const clearGracePeriodTimer = (reportId) => {
  if (activeGraceTimers.has(reportId)) {
    clearTimeout(activeGraceTimers.get(reportId));
    activeGraceTimers.delete(reportId);
  }
};

// 1. Save Report Locally (Offline-First with configurable Grace Period)
export const saveReportLocally = (reportData, options = {}) => {
  const reports = getLocalReports();
  const pendingQueue = JSON.parse(localStorage.getItem(PENDING_SYNC_KEY) || "[]");

  const now = new Date().toISOString();
  const report_unique_id = reportData.report_unique_id || `REP-${crypto.randomUUID().split('-')[0].toUpperCase()}`;

  const graceMinutes = options.graceMinutes !== undefined ? options.graceMinutes : 10;
  const graceExpiresAt = options.skipGrace
    ? null
    : (reportData.grace_expires_at || (graceMinutes > 0 ? Date.now() + graceMinutes * 60 * 1000 : null));

  const initialStatus = options.syncStatus || (graceExpiresAt ? "GRACE_PERIOD" : "PENDING");
  const isPendingOrGrace = initialStatus === "PENDING" || initialStatus === "GRACE_PERIOD";
  const isSynced = initialStatus === "SYNCED";

  const updatedReport = {
    ...reportData,
    id: reportData.id || crypto.randomUUID(),
    report_unique_id,
    created_at: reportData.created_at || reportData.client_created_at || now,
    client_created_at: reportData.client_created_at || reportData.created_at || now,
    client_updated_at: now,
    grace_expires_at: graceExpiresAt,
    sync_status: initialStatus,
    sync_error: (isPendingOrGrace || isSynced) ? null : (reportData.sync_error || null),
    last_sync_error_at: (isPendingOrGrace || isSynced) ? null : (reportData.last_sync_error_at || null),
    is_local_edited: isSynced ? false : Boolean(reportData.is_local_edited || options.isLocalEdited),
    is_edited: Boolean(reportData.is_edited),
    edited_at: reportData.is_edited ? (reportData.edited_at || reportData.edit_time || null) : null,
  };

  const existingIndex = reports.findIndex((r) => {
    const rId = r.id ? String(r.id).toLowerCase() : "";
    const uId = updatedReport.id ? String(updatedReport.id).toLowerCase() : "";
    const rSrv = r.server_id ? String(r.server_id).toLowerCase() : "";
    const uSrv = updatedReport.server_id ? String(updatedReport.server_id).toLowerCase() : "";
    const rUniq = r.report_unique_id ? String(r.report_unique_id).toLowerCase() : "";
    const uUniq = updatedReport.report_unique_id ? String(updatedReport.report_unique_id).toLowerCase() : "";

    return (
      (uId && (rId === uId || (uSrv && rId === uSrv))) ||
      (uSrv && (rSrv === uSrv || rId === uSrv)) ||
      (uUniq && rUniq === uUniq)
    );
  });

  if (existingIndex > -1) {
    reports[existingIndex] = {
      ...reports[existingIndex],
      ...updatedReport,
      id: updatedReport.id || reports[existingIndex].id,
      server_id: updatedReport.server_id || reports[existingIndex].server_id,
      report_unique_id: updatedReport.report_unique_id || reports[existingIndex].report_unique_id,
      sync_status: initialStatus,
      sync_error: (isPendingOrGrace || isSynced) ? null : (updatedReport.sync_error || null),
      last_sync_error_at: (isPendingOrGrace || isSynced) ? null : (updatedReport.last_sync_error_at || null),
      is_local_edited: isSynced ? false : Boolean(updatedReport.is_local_edited),
      is_edited: Boolean(updatedReport.is_edited),
      edited_at: updatedReport.is_edited ? (updatedReport.edited_at || updatedReport.edit_time || null) : null,
    };
  } else {
    reports.unshift(updatedReport);
  }

  const pQueueId = updatedReport.id || updatedReport.report_unique_id;
  if (initialStatus === "SYNCED") {
    // If explicitly marked SYNCED, remove from pending queue
    const filteredQueue = pendingQueue.filter(
      (id) => String(id) !== String(updatedReport.id) && String(id) !== String(updatedReport.report_unique_id) && String(id) !== String(updatedReport.server_id)
    );
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(filteredQueue));
  } else {
    if (pQueueId && !pendingQueue.some((qId) => String(qId).toLowerCase() === String(pQueueId).toLowerCase())) {
      pendingQueue.push(pQueueId);
    }
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(pendingQueue));
  }

  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reports));

  // Mirror into active tenant storage key to prevent tenant cache mismatch
  try {
    const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
    localStorage.setItem(`spr_reports_local_${tenantId}_v1`, JSON.stringify(reports));
  } catch {}

  // Mirror into Central Offline IndexedDB entities for high-capacity local persistence
  import("../offline").then(({ dailyProgressRepository }) => {
    dailyProgressRepository.bulkHydrate([existingIndex > -1 ? reports[existingIndex] : updatedReport]).catch(() => {});
  }).catch(() => {});

  return existingIndex > -1 ? reports[existingIndex] : updatedReport;
};

// 2. Fetch All Local Reports with Canonical Deduplication & Multi-Tenant Aggregation
export const getLocalReports = () => {
  try {
    const reportMap = new Map();

    const ingestItem = (r) => {
      if (!r || typeof r !== "object") return;
      const uniqKey = r.report_unique_id ? String(r.report_unique_id).trim().toUpperCase() : "";
      const k = uniqKey || String(r.id || "").trim();
      if (!k) return;

      const existing = reportMap.get(k);
      if (!existing) {
        reportMap.set(k, r);
      } else {
        const hasNumericId = typeof r.id === "number" || (!isNaN(Number(r.id)) && !String(r.id).includes("-"));
        const existingHasNumeric = typeof existing.id === "number" || (!isNaN(Number(existing.id)) && !String(existing.id).includes("-"));
        const chosenId = hasNumericId ? r.id : (existingHasNumeric ? existing.id : (r.id || existing.id));
        const chosenServerId = r.server_id || existing.server_id;

        const rTime = new Date(r.client_updated_at || r.updated_at || 0).getTime();
        const existingTime = new Date(existing.client_updated_at || existing.updated_at || 0).getTime();
        const newer = rTime >= existingTime ? r : existing;
        const older = rTime >= existingTime ? existing : r;

        const isPendingOrGrace = newer.sync_status === "PENDING" || newer.sync_status === "GRACE_PERIOD";
        const isSynced = newer.sync_status === "SYNCED";

        reportMap.set(k, {
          ...older,
          ...newer,
          id: chosenId,
          server_id: chosenServerId,
          report_unique_id: newer.report_unique_id || older.report_unique_id,
          sync_status: newer.sync_status || older.sync_status || "PENDING",
          sync_error: (isPendingOrGrace || isSynced) ? null : (newer.sync_error || null),
          last_sync_error_at: (isPendingOrGrace || isSynced) ? null : (newer.last_sync_error_at || null),
          is_edited: newer.is_edited !== undefined ? Boolean(newer.is_edited) : Boolean(older.is_edited),
          edited_at: (newer.is_edited ? (newer.edited_at || newer.edit_time) : (older.is_edited ? (older.edited_at || older.edit_time) : null)) || null,
          is_local_edited: isSynced ? false : Boolean(newer.is_local_edited || older.is_local_edited),
          client_updated_at: newer.client_updated_at || older.client_updated_at,
        });
      }
    };

    // 1. Ingest global storage key
    const rawGlobal = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (rawGlobal) {
      try {
        const parsedGlobal = JSON.parse(rawGlobal);
        if (Array.isArray(parsedGlobal)) {
          parsedGlobal.forEach(ingestItem);
        }
      } catch {}
    }

    // 2. Ingest active tenant storage key
    const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
    const rawTenant = localStorage.getItem(`spr_reports_local_${tenantId}_v1`);
    if (rawTenant) {
      try {
        const parsedTenant = JSON.parse(rawTenant);
        if (Array.isArray(parsedTenant)) {
          parsedTenant.forEach(ingestItem);
        }
      } catch {}
    }

    return Array.from(reportMap.values());
  } catch (error) {
    console.error("[SyncEngine] Failed to parse local storage:", error);
    return [];
  }
};

/**
 * Authoritative check if a report has pending sync changes to the cloud database
 */
export const isReportUnsynced = (r) => {
  if (!r) return false;

  const status = String(r.sync_status || "").toUpperCase();

  // 1. Explicit pending/failed/grace states are unsynced
  if (status === "PENDING" || status === "GRACE_PERIOD" || status === "FAILED" || status === "ERROR") {
    return true;
  }

  // 2. Active sync errors mean sync did not succeed (unless explicitly SYNCED without local edits)
  if (r.sync_error && String(r.sync_error).trim() !== "" && status !== "SYNCED") {
    return true;
  }

  // 3. Confirmed synced reports from cloud database without pending local edits
  if (status === "SYNCED" && !r.is_local_edited) {
    return false;
  }

  // 4. Offline-created reports without a confirmed server DB id
  const hasNumericId =
    (typeof r.id === "number" && !isNaN(r.id)) ||
    (typeof r.id === "string" && /^\d+$/.test(r.id.trim()) && !r.id.includes("-"));
  const hasNumericServerId =
    (typeof r.server_id === "number" && !isNaN(r.server_id)) ||
    (typeof r.server_id === "string" && /^\d+$/.test(r.server_id.trim()));

  if (!hasNumericId && !hasNumericServerId) {
    return true;
  }

  // 5. Local uncommitted client edits that have not synced to cloud
  if (r.is_local_edited === true || r.is_local_draft === true) {
    return true;
  }

  // 6. Local client update timestamp newer than remote database timestamp
  if (r.client_updated_at && (r.updated_at || r.created_at)) {
    try {
      const clientTime = new Date(r.client_updated_at).getTime();
      const serverTime = new Date(r.updated_at || r.created_at).getTime();
      if (!isNaN(clientTime) && !isNaN(serverTime) && clientTime > serverTime + 2000) {
        return true;
      }
    } catch {}
  }

  // 7. Check presence in pending queue (only for non-synced items)
  try {
    const rawQueue = localStorage.getItem(PENDING_SYNC_KEY);
    if (rawQueue) {
      const q = JSON.parse(rawQueue);
      if (Array.isArray(q) && q.length > 0) {
        const idStr = String(r.id || "");
        const uniqStr = String(r.report_unique_id || "");
        const srvStr = String(r.server_id || "");
        if (
          (idStr && q.includes(idStr)) ||
          (uniqStr && q.includes(uniqStr)) ||
          (srvStr && q.includes(srvStr))
        ) {
          return true;
        }
      }
    }
  } catch {}

  return false;
};

/**
 * Human-readable parser for Django REST Framework error payloads
 */
export const parseErrorReason = (errorData) => {
  if (!errorData) return "Unknown server error";
  if (typeof errorData === "string") return errorData;

  // Unwrap backend custom exception payloads (e.g. { error_type, details: { ... } })
  const target = errorData.details || errorData.errors || errorData;

  if (typeof target === "string") return target;
  if (target.detail && typeof target.detail === "string") return target.detail;
  if (target.message && typeof target.message === "string") return target.message;
  if (target.error && typeof target.error === "string") return target.error;

  const formatValue = (v) => {
    if (v === null || v === undefined) return "";
    if (typeof v === "string") return v;
    if (Array.isArray(v)) {
      return v.map(formatValue).filter(Boolean).join(", ");
    }
    if (typeof v === "object") {
      return Object.entries(v)
        .map(([k, subVal]) => {
          const prettyKey = k.replace(/_/g, " ");
          const formattedSub = formatValue(subVal);
          return `${prettyKey}: ${formattedSub}`;
        })
        .join("; ");
    }
    return String(v);
  };

  if (typeof target === "object" && target !== null) {
    const entries = Object.entries(target)
      .filter(([key]) => !["success", "status_code", "error_type", "request_id", "timestamp"].includes(key))
      .map(([key, val]) => {
        const formattedKey = key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
        const formattedVal = formatValue(val);
        return `${formattedKey}: ${formattedVal}`;
      });

    if (entries.length > 0) return entries.join(" • ");
  }

  return errorData.error_type || errorData.message || JSON.stringify(errorData);
};

// Per-report in-flight commit lock preventing duplicate concurrent POST/PATCH bursts
const inFlightReportCommits = new Map();

// 3. Commit a Specific Report to Cloud Immediately
export const commitReportToCloud = async (reportId) => {
  const lockKey = String(reportId || "").trim().toLowerCase();
  if (lockKey && inFlightReportCommits.has(lockKey)) {
    return await inFlightReportCommits.get(lockKey);
  }

  const commitPromise = (async () => {
    if (!navigator.onLine) {
      return { success: false, isOffline: true, error: "Network offline" };
    }
    if (!authStore.getAccessToken() && !authStore.getRefreshToken()) {
      return { success: false, isOffline: false, error: "Unauthenticated" };
    }

    const reports = getLocalReports();
    const targetIdStr = String(reportId).trim().toLowerCase();
    const reportIndex = reports.findIndex((r) => {
      return (
        (r.id && String(r.id).toLowerCase() === targetIdStr) ||
        (r.server_id && String(r.server_id).toLowerCase() === targetIdStr) ||
        (r.report_unique_id && String(r.report_unique_id).toLowerCase() === targetIdStr)
      );
    });
    if (reportIndex === -1) {
      return { success: false, error: "Report not found" };
    }

    const item = reports[reportIndex];
    if (item.sync_status === "SYNCED" && item.server_id && !item.is_local_edited) {
      return { success: true, data: item };
    }

    const uniqLockKey = item.report_unique_id
      ? String(item.report_unique_id).trim().toLowerCase()
      : "";
    if (uniqLockKey && uniqLockKey !== lockKey && inFlightReportCommits.has(uniqLockKey)) {
      return await inFlightReportCommits.get(uniqLockKey);
    }

    try {
      const targetServerId = item.server_id || (typeof item.id === "number" ? item.id : null);
      let apiResult;
      if (targetServerId) {
        apiResult = await updateReport(targetServerId, item);
      } else {
        apiResult = await createReport(item);
      }

      if (apiResult.success && apiResult.data) {
        const serverReport = apiResult.data;
        reports[reportIndex] = {
          ...reports[reportIndex],
          ...serverReport,
          id: serverReport.id || reports[reportIndex].id,
          server_id: serverReport.id,
          report_unique_id: serverReport.report_unique_id || reports[reportIndex].report_unique_id,
          sync_status: "SYNCED",
          sync_error: null,
          last_sync_error_at: null,
          is_local_edited: false,
          grace_expires_at: null,
        };

        const pendingQueue = JSON.parse(localStorage.getItem(PENDING_SYNC_KEY) || "[]");
        const updatedQueue = pendingQueue.filter(
          (id) => String(id).toLowerCase() !== targetIdStr && String(id).toLowerCase() !== String(serverReport.id).toLowerCase()
        );
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reports));
        localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(updatedQueue));

        try {
          const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
          localStorage.setItem(`spr_reports_local_${tenantId}_v1`, JSON.stringify(reports));
        } catch {}

        import("../offline").then(({ dailyProgressRepository }) => {
          dailyProgressRepository.bulkHydrate([reports[reportIndex]]).catch(() => {});
        }).catch(() => {});

        window.dispatchEvent(new CustomEvent("spr_report_saved", { detail: { source: "database", data: serverReport } }));
        return { success: true, data: serverReport };
      }

      const reason = parseErrorReason(apiResult.errors || apiResult.error || apiResult.data);
      reports[reportIndex] = {
        ...reports[reportIndex],
        sync_status: "FAILED",
        sync_error: reason,
        last_sync_error_at: Date.now(),
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reports));
      try {
        const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
        localStorage.setItem(`spr_reports_local_${tenantId}_v1`, JSON.stringify(reports));
      } catch {}
      return { success: false, status: apiResult.status, error: reason, errors: apiResult.errors };
    } catch (err) {
      console.warn("[SyncEngine] commitReportToCloud failed:", err);
      if (reports[reportIndex]) {
        reports[reportIndex] = {
          ...reports[reportIndex],
          sync_status: "FAILED",
          sync_error: err.message,
          last_sync_error_at: Date.now(),
        };
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reports));
        try {
          const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
          localStorage.setItem(`spr_reports_local_${tenantId}_v1`, JSON.stringify(reports));
        } catch {}
      }
      return { success: false, error: err.message };
    }
  })();

  const registeredKeys = [];
  if (lockKey) {
    inFlightReportCommits.set(lockKey, commitPromise);
    registeredKeys.push(lockKey);
  }
  try {
    return await commitPromise;
  } finally {
    registeredKeys.forEach((k) => inFlightReportCommits.delete(k));
  }
};

let isSyncInProgress = false;
let inFlightSyncPromise = null;

// 4. Trigger Delta Cloud Sync with DRF Backend API
export const triggerCloudSync = async (options = {}) => {
  const force = Boolean(options?.force);

  // Coalesce concurrent sync passes (even when forced) so duplicate POSTs are never launched in parallel
  if (isSyncInProgress && inFlightSyncPromise) {
    console.log("[SyncEngine] Sync already in progress. Joining active sync pass.");
    return await inFlightSyncPromise;
  }
  isSyncInProgress = true;

  inFlightSyncPromise = (async () => {
    try {
      if (!navigator.onLine) {
        console.warn("[SyncEngine] Network offline. Sync postponed.");
        return {
          success: false,
          isOffline: true,
          errors: [{ id: "err-offline", student_name: "Network Connection", reason: "You are currently offline. Check your internet connection." }],
        };
      }
    if (!authStore.getAccessToken() && !authStore.getRefreshToken()) {
      return {
        success: false,
        isOffline: false,
        errors: [{ id: "err-auth", student_name: "Authentication", reason: "Unauthenticated. Please log in again to sync records." }],
      };
    }

    let reports = getLocalReports();

    // If caller explicitly passed reports (e.g. from ProgressReportsView reportsList), merge them authoritatively
    if (Array.isArray(options?.reports) && options.reports.length > 0) {
      const mergedMap = new Map();
      reports.forEach((r) => {
        const k = String(r.id || r.report_unique_id || "");
        if (k) mergedMap.set(k, r);
      });
      options.reports.forEach((r) => {
        const k = String(r.id || r.report_unique_id || "");
        if (k) {
          const existing = mergedMap.get(k);
          mergedMap.set(k, { ...(existing || {}), ...r });
        }
      });
      reports = Array.from(mergedMap.values());
    }

    let pendingIds = [];
    try {
      pendingIds = JSON.parse(localStorage.getItem(PENDING_SYNC_KEY) || "[]");
      if (!Array.isArray(pendingIds)) pendingIds = [];
    } catch {
      pendingIds = [];
    }

    const isExplicitSync = Array.isArray(options?.reports) && options.reports.length > 0;

    let pendingItems;
    let updatedIds = [...pendingIds];

    if (isExplicitSync) {
      const explicitUnsynced = options.reports.filter(isReportUnsynced);
      if (explicitUnsynced.length > 0) {
        pendingItems = explicitUnsynced;
      } else if (options.reports.length === 1 && force) {
        pendingItems = options.reports;
      } else {
        return { success: true, syncedCount: 0, failedCount: 0, remainingCount: 0, errors: [] };
      }
    } else {
      // Filter out any IDs in pendingQueue that are already SYNCED in local storage
      pendingIds = pendingIds.filter((pId) => {
        const found = reports.find((r) => r.id === pId || r.report_unique_id === pId);
        return !found || isReportUnsynced(found);
      });

      // Gather all genuinely unsynced reports authoritatively
      const unsyncedReports = reports.filter(isReportUnsynced);
      unsyncedReports.forEach((r) => {
        const rId = r.id || r.report_unique_id;
        if (rId && !pendingIds.includes(rId)) {
          pendingIds.push(rId);
        }
      });

      if (unsyncedReports.length === 0) {
        console.log("[SyncEngine] Local storage is in sync.");
        localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify([]));
        return { success: true, syncedCount: 0, failedCount: 0, remainingCount: 0, errors: [] };
      }

      pendingItems = unsyncedReports;
      updatedIds = [...pendingIds];
    }

    let syncedCount = 0;
    const syncErrors = [];

    for (const item of pendingItems) {
      // Unless forced (manual click on "Retry Sync" or "Sync to DB"), do NOT repeatedly retry items that already failed
      if (!force && (item.sync_status === "FAILED" || item.sync_error)) {
        continue;
      }

      // Grace Period check: unless forced, postpone cloud sync if within grace buffer
      if (!force && item.grace_expires_at && Date.now() < item.grace_expires_at) {
        continue;
      }

      // Safety check: skip and prune completely blank or default empty reports (student is N/A/empty and no pages/errors)
      const isBlank = (
        (!item.student || item.student === "N/A") &&
        (!item.student_name || item.student_name === "N/A") &&
        (!item.juz_and_pages || item.juz_and_pages.length === 0) &&
        (!item.bookPageData || item.bookPageData.length === 0) &&
        (!item.portions || item.portions.length === 0) &&
        (!item.mistakes || item.mistakes.length === 0) &&
        (!item.bookMistakeData || item.bookMistakeData.length === 0) &&
        (!item.stucks || item.stucks.length === 0) &&
        (!item.bookStuckData || item.bookStuckData.length === 0) &&
        (!item.book_title && !item.curriculum_book_name && !item.lesson_title)
      );

      if (isBlank) {
        console.warn("[SyncEngine] Skipping and pruning blank pending report:", item.id);
        const pruneIdx = reports.findIndex((r) => r.id === item.id || r.report_unique_id === item.report_unique_id);
        if (pruneIdx > -1) {
          reports.splice(pruneIdx, 1);
        }
        updatedIds = updatedIds.filter((id) => id !== item.id && id !== item.report_unique_id);
        continue;
      }

      const itemLockId = item.id ? String(item.id).trim().toLowerCase() : "";
      const itemLockUniq = item.report_unique_id ? String(item.report_unique_id).trim().toLowerCase() : "";
      if (
        (itemLockId && inFlightReportCommits.has(itemLockId)) ||
        (itemLockUniq && inFlightReportCommits.has(itemLockUniq))
      ) {
        continue;
      }

      try {
        let targetServerId = item.server_id || (typeof item.id === "number" ? item.id : null);
        if (!targetServerId && item.report_unique_id) {
          const match = reports.find(
            (r) => r.report_unique_id === item.report_unique_id && (r.server_id || typeof r.id === "number")
          );
          if (match) {
            targetServerId = match.server_id || (typeof match.id === "number" ? match.id : null);
          }
        }
        let apiResult;
        if (targetServerId) {
          apiResult = await updateReport(targetServerId, item);
        } else {
          apiResult = await createReport(item);
        }

        if (apiResult.success && apiResult.data) {
          const serverReport = apiResult.data;
          const oldLocalId = item.id;
          const canonicalUniqId = serverReport.report_unique_id || item.report_unique_id;

          // Replace or consolidate in local reports list
          let replaced = false;
          reports = reports.map((r) => {
            if (
              (oldLocalId && r.id === oldLocalId) ||
              (canonicalUniqId && r.report_unique_id === canonicalUniqId) ||
              (serverReport.id && (r.server_id === serverReport.id || r.id === serverReport.id))
            ) {
              replaced = true;
              return {
                ...r,
                ...serverReport,
                id: serverReport.id,
                server_id: serverReport.id,
                report_unique_id: canonicalUniqId,
                sync_status: "SYNCED",
                sync_error: null,
                last_sync_error_at: null,
                is_local_edited: false,
                grace_expires_at: null,
              };
            }
            return r;
          });

          if (!replaced) {
            reports.unshift({
              ...item,
              ...serverReport,
              id: serverReport.id,
              server_id: serverReport.id,
              report_unique_id: canonicalUniqId,
              sync_status: "SYNCED",
              sync_error: null,
              last_sync_error_at: null,
              is_local_edited: false,
              grace_expires_at: null,
            });
          }

          // Deduplicate reports by report_unique_id so ghost records never linger
          const deduped = [];
          const seenIds = new Set();
          reports.forEach((r) => {
            const k = (r.report_unique_id || r.id || "").toLowerCase();
            if (k && !seenIds.has(k)) {
              seenIds.add(k);
              deduped.push(r);
            }
          });
          reports = deduped;

          // Prune old local UUID key from IndexedDB if it differed from server ID
          if (oldLocalId && String(oldLocalId) !== String(serverReport.id)) {
            import("../offline").then(({ offlineDB, getActiveTenantId }) => {
              const tenantId = getActiveTenantId();
              offlineDB.entities.delete([tenantId, "daily_progress", oldLocalId]).catch(() => {});
            }).catch(() => {});
          }

          updatedIds = updatedIds.filter((id) => id !== item.id && id !== item.report_unique_id && id !== serverReport.id);
          syncedCount += 1;
        } else {
          const reason = parseErrorReason(apiResult.errors || apiResult.error || apiResult.data);
          const itemIdx = reports.findIndex((r) => {
            const rId = r.id ? String(r.id).toLowerCase() : "";
            const iId = item.id ? String(item.id).toLowerCase() : "";
            const rUniq = r.report_unique_id ? String(r.report_unique_id).toLowerCase() : "";
            const iUniq = item.report_unique_id ? String(item.report_unique_id).toLowerCase() : "";
            return (rId && rId === iId) || (rUniq && rUniq === iUniq);
          });
          if (itemIdx > -1) {
            reports[itemIdx] = {
              ...reports[itemIdx],
              sync_status: "FAILED",
              sync_error: reason,
              last_sync_error_at: Date.now(),
            };
          }
          syncErrors.push({
            id: item.id || item.report_unique_id,
            report_unique_id: item.report_unique_id,
            student_name: item.student_name || (item.student ? `Student #${item.student}` : "Unknown Student"),
            status: apiResult.status || 400,
            reason,
          });

          if (apiResult.status === 401 || apiResult.status === 403) {
            console.warn("[SyncEngine] Authentication credentials invalid or expired. Aborting pending queue sync.");
            break;
          }
        }
      } catch (error) {
        console.error("[SyncEngine] Failed to sync item:", item.id, error);
        syncErrors.push({
          id: item.id || item.report_unique_id,
          report_unique_id: item.report_unique_id,
          student_name: item.student_name || (item.student ? `Student #${item.student}` : "Unknown Student"),
          reason: error.message || "Network error",
        });
      }
    }

    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reports));
    try {
      const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
      localStorage.setItem(`spr_reports_local_${tenantId}_v1`, JSON.stringify(reports));
    } catch {}
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(updatedIds));

    import("../offline").then(({ dailyProgressRepository }) => {
      dailyProgressRepository.bulkHydrate(reports).catch(() => {});
    }).catch(() => {});

    if (syncedCount > 0) {
      window.dispatchEvent(new CustomEvent("spr_report_saved", { detail: { source: "sync", count: syncedCount } }));
    }

    // Trigger Central Universal Outbox sync across all modules simultaneously
    import("../offline").then(({ processUniversalOutbox }) => {
      processUniversalOutbox({ force }).catch(() => {});
    }).catch(() => {});

    return {
      success: syncErrors.length === 0,
      syncedCount,
      failedCount: syncErrors.length,
      remainingCount: updatedIds.length,
      errors: syncErrors,
    };
    } finally {
      isSyncInProgress = false;
      inFlightSyncPromise = null;
    }
  })();

  return await inFlightSyncPromise;
};

// 5. Periodic check for grace period expiry and background sync
export const checkGracePeriodReports = async () => {
  if (isSyncInProgress) return;
  if (!navigator.onLine) return;
  if (!authStore.getAccessToken() && !authStore.getRefreshToken()) return;
  const reports = getLocalReports();
  const now = Date.now();

  for (const rep of reports) {
    if (rep.sync_status === "FAILED" || rep.sync_error) {
      continue; // Do not repeatedly hit database if report has already encountered a validation/server error
    }
    if (rep.sync_status === "PENDING" && !rep.server_id) {
      // Immediately attempt cloud commit for pending items
      const res = await commitReportToCloud(rep.id);
      if (res && (res.status === 401 || res.status === 403)) {
        break;
      }
    } else if (rep.sync_status === "GRACE_PERIOD" && rep.grace_expires_at) {
      if (now >= rep.grace_expires_at) {
        const res = await commitReportToCloud(rep.id);
        if (res && (res.status === 401 || res.status === 403)) {
          console.warn("[SyncEngine] Session expired during grace period sync. Aborting.");
          break;
        }
      } else {
        const remainingMs = rep.grace_expires_at - now;
        if (!activeGraceTimers.has(rep.id)) {
          scheduleGracePeriodSync(rep.id, remainingMs);
        }
      }
    }
  }
};

if (typeof window !== "undefined") {
  setTimeout(() => checkGracePeriodReports(), 2000);
  setInterval(() => {
    checkGracePeriodReports();
  }, 60 * 1000);
}

// 4. Sync local students, sessions & comment templates to the database
export const syncLocalStudentsToBackend = async () => {
  if (!navigator.onLine) return;
  try {
    const res = await fetchWithAuth("/api/v1/students/?page_size=500&all=true");
    if (res.ok) {
      const raw = await res.json();
      const rawList = Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : [];
      const apiStudents = rawList.map((s) => {
        const subVal =
          typeof s === "object" && typeof s?.section_name === "string" && s.section_name
            ? s.section_name
            : typeof s === "object" && typeof s?.student_section_name === "string" && s.student_section_name
            ? s.student_section_name
            : typeof s === "object" && typeof s?.sub === "string" && s.sub
            ? s.sub
            : typeof s === "object" && (s?.group_name || s?.group)
            ? String(s.group_name || s.group)
            : "";
        return {
          id: typeof s === "object" ? s?.id : null,
          label: typeof s === "object" ? s?.name_en || s?.name || s?.student_name || s?.label || "" : String(s || ""),
          sub: subVal,
        };
      });
      const apiKeys = new Set(
        apiStudents.map((s) => `${(s.label || "").toLowerCase().trim()}___${(s.sub || "").toLowerCase().trim()}`)
      );

      const localStudents = studentStore.getAll();
      const unsyncedLocal = (Array.isArray(localStudents) ? localStudents : []).filter(
        (s) => {
          if (!s || (!s.label && !s.name)) return false;
          if (!s._local) return false;
          const sSub =
            typeof s === "object" && typeof s?.section_name === "string" && s.section_name
              ? s.section_name
              : typeof s === "object" && typeof s?.student_section_name === "string" && s.student_section_name
              ? s.student_section_name
              : typeof s === "object" && typeof s?.sub === "string" && s.sub
              ? s.sub
              : typeof s === "object" && (s?.group || s?.group_name)
              ? String(s.group || s.group_name)
              : "";
          const key = `${(s.label || s.name || "").toLowerCase().trim()}___${sSub.toLowerCase().trim()}`;
          return !apiKeys.has(key);
        }
      );

      for (const stu of unsyncedLocal) {
        const name = typeof stu === "object" ? stu.label || stu.name : String(stu || "");
        const group =
          typeof stu === "object" && typeof stu?.section_name === "string" && stu.section_name
            ? stu.section_name
            : typeof stu === "object" && typeof stu?.student_section_name === "string" && stu.student_section_name
            ? stu.student_section_name
            : typeof stu === "object" && typeof stu?.sub === "string" && stu.sub
            ? stu.sub
            : typeof stu === "object" && (stu?.group || stu?.group_name)
            ? String(stu.group || stu.group_name)
            : "";
        if (!name || !name.trim()) continue;

        try {
          const postRes = await fetchWithAuth("/api/v1/students/", {
            method: "POST",
            body: JSON.stringify({ name: name.trim(), group: group }),
          });
          if (postRes.ok) {
            console.log("[SyncEngine] Synced local student to database:", name);
          }
        } catch (err) {
          console.error("[SyncEngine] Failed to sync student:", name, err);
        }
      }
    }
  } catch (err) {
    console.error("[SyncEngine] Student sync failed:", err);
  }
};

export const syncSessionsAndComments = async () => {
  if (!navigator.onLine) return;

  // 4a. Sync Students
  await syncLocalStudentsToBackend();

  // 4b. Sync Sessions
  try {
    const tenantId = (typeof localStorage !== "undefined" ? localStorage.getItem("spr_active_tenant_id") : "") || "default";
    const localSessions = sessionStore.getAll(tenantId);
    const localOnlySessions = localSessions.filter((s) => s._local);

    for (const session of localOnlySessions) {
      try {
        const res = await fetchWithAuth("/api/v1/sessions/", {
          method: "POST",
          body: JSON.stringify({ name: session.name }),
        });
        if (res.ok) {
          const apiSession = await res.json();
          const currentSessions = sessionStore.getAll(tenantId);
          const updated = currentSessions.map((s) =>
            s.name.toLowerCase() === session.name.toLowerCase()
              ? { id: apiSession.id, name: apiSession.name }
              : s
          );
          sessionStore.saveAll(updated, tenantId);
          console.log("[SyncEngine] Synced session preset:", session.name);
        }
      } catch (err) {
        console.error("[SyncEngine] Failed to sync session:", session.name, err);
      }
    }
  } catch (err) {
    console.error("[SyncEngine] Session sync failed:", err);
  }

  // 4c. Sync Comment Templates
  try {
    const res = await fetchWithAuth("/api/v1/messages/?category=report_builder_comments");
    if (res.ok) {
      const localComments = commentStore.getAll();
      const localOnlyComments = (Array.isArray(localComments) ? localComments : []).filter((c) => {
        if (typeof c === "object" && c !== null) {
          return c._local === true;
        }
        return false;
      });

      for (const commentItem of localOnlyComments) {
        const commentText = typeof commentItem === "object" ? commentItem.text : String(commentItem);
        if (!commentText) continue;
        try {
          const postRes = await fetchWithAuth("/api/v1/messages/", {
            method: "POST",
            body: JSON.stringify({ text: commentText, category: "report_builder_comments" }),
          });
          if (postRes.ok) {
            console.log("[SyncEngine] Synced comment template:", commentText);
          }
        } catch (err) {
          console.error("[SyncEngine] Failed to sync comment template:", commentText, err);
        }
      }
    }
  } catch (err) {
    console.error("[SyncEngine] Comment template sync failed:", err);
  }
};

// 5. Tenant Taxonomies & Developer Tools Two-Way Cloud Sync Engine
let taxonomySyncTimeout = null;
const pendingTaxonomyQueue = {};

export const queueTaxonomyPush = (tenantId, taxonomyKey, data) => {
  if (!taxonomyKey || !data) return;
  const tid = tenantId || "default";
  if (!pendingTaxonomyQueue[tid]) pendingTaxonomyQueue[tid] = {};
  pendingTaxonomyQueue[tid][taxonomyKey] = data;

  if (taxonomySyncTimeout) clearTimeout(taxonomySyncTimeout);
  taxonomySyncTimeout = setTimeout(async () => {
    try {
      const { taxonomiesApi } = await import("../api/taxonomies");
      for (const [tenant, payload] of Object.entries(pendingTaxonomyQueue)) {
        if (Object.keys(payload).length > 0) {
          await taxonomiesApi.bulkSyncTaxonomies(tenant, payload);
          delete pendingTaxonomyQueue[tenant];
        }
      }
    } catch (err) {
      console.warn("[SyncEngine] Background taxonomy sync error:", err);
    }
  }, 600);
};

export const syncTenantTaxonomies = async (tenantId) => {
  if (!navigator.onLine) return;
  try {
    const { taxonomiesApi } = await import("../api/taxonomies");
    const res = await taxonomiesApi.fetchTaxonomies(tenantId);
    if (!res.success || !res.taxonomies) return;

    const cloudData = res.taxonomies;
    const tid = tenantId || "default";

    // Map cloud keys to local storage keys
    const taxonomyKeyMap = {
      staff_ranks: `spr_staff_ranks_${tid}`,
      staff_categories: `spr_staff_categories_${tid}`,
      calendar_event_kinds: `spr_calendar_event_kinds_${tid}`,
      calendar_event_types: `spr_calendar_event_types_${tid}`,
      document_types: `spr_document_types_${tid}`,
      working_schedules: `spr_working_schedules_${tid}`,
      impact_scopes: `spr_impact_scopes_${tid}`,
      admission_doc_requirements: `spr_admission_doc_requirements_${tid}`,
      staff_recruitment_requirements: `spr_staff_recruitment_requirements_${tid}`,
    };

    let needsLocalSave = false;
    for (const [apiKey, storageKey] of Object.entries(taxonomyKeyMap)) {
      if (cloudData[apiKey] && Array.isArray(cloudData[apiKey]) && cloudData[apiKey].length > 0) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(cloudData[apiKey]));
          needsLocalSave = true;
        } catch {}
      }
    }

    if (needsLocalSave) {
      window.dispatchEvent(new CustomEvent("spr_taxonomies_synced", { detail: cloudData }));
      window.dispatchEvent(new CustomEvent("spr_calendar_event_kinds_updated"));
      window.dispatchEvent(new CustomEvent("spr_document_types_updated"));
    }
  } catch (err) {
    console.warn("[SyncEngine] Failed to sync tenant taxonomies:", err);
  }
};

/**
 * Permanently purge report(s) from local sync stores, queues, and grace timers.
 */
export const deleteReportFromSync = (identifiers, tenantId = null) => {
  const targetIds = (Array.isArray(identifiers) ? identifiers : [identifiers])
    .map((id) => String(id || '').trim().toLowerCase())
    .filter(Boolean);

  if (targetIds.length === 0) return;
  const targetIdSet = new Set(targetIds);

  // 1. Clear any active grace period timers
  targetIds.forEach((id) => clearGracePeriodTimer(id));

  // 2. Iterate through all localStorage keys that contain report caches
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("spr_reports_local") || k === "spr_reports_cache" || k === "spr_local_reports")) {
        try {
          const raw = JSON.parse(localStorage.getItem(k) || "[]");
          if (Array.isArray(raw)) {
            const filtered = raw.filter((r) => {
              const rId = String(r.id || '').trim().toLowerCase();
              const rUniq = String(r.report_unique_id || '').trim().toLowerCase();
              const rServer = String(r.server_id || '').trim().toLowerCase();
              return !targetIdSet.has(rId) && !targetIdSet.has(rUniq) && !targetIdSet.has(rServer);
            });
            localStorage.setItem(k, JSON.stringify(filtered));
          }
        } catch {}
      }
    }
  } catch {}

  // 3. Remove from PENDING_SYNC_KEY ("spr_reports_pending_queue")
  try {
    const rawQueue = JSON.parse(localStorage.getItem(PENDING_SYNC_KEY) || "[]");
    const filteredQueue = rawQueue.filter((qId) => !targetIdSet.has(String(qId).trim().toLowerCase()));
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(filteredQueue));
  } catch {}
};