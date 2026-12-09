import { auth as authStore } from "../localStore";
import { createReport, updateReport } from "../../api/reports";
import type {
  CommitReportResult,
  SaveReportLocallyOptions,
  SyncReportRecord,
} from "./types";
import { parseErrorReason, resolveSyncTenantId } from "./reportUtils";
import {
  activeGraceTimers,
  clearGracePeriodTimer,
  getLocalReports,
  mirrorReportsToIndexedDB,
  persistUnsyncedLocalReports,
  readPendingQueue,
  safeSetPendingQueue,
} from "./reportStorage";

export const inFlightReportCommits = new Map<string, Promise<CommitReportResult>>();

export const scheduleGracePeriodSync = (
  reportId: string | number,
  delayMs = 10 * 60 * 1000,
  onComplete?: () => void
) => {
  clearGracePeriodTimer(reportId);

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

/**
 * Save report locally (Offline-First with configurable Grace Period).
 */
export const saveReportLocally = (
  reportData: SyncReportRecord,
  options: SaveReportLocallyOptions = {}
): SyncReportRecord => {
  const tenantId = resolveSyncTenantId(options.tenantId);
  const reports = getLocalReports(tenantId);
  const pendingQueue = readPendingQueue();

  const now = new Date().toISOString();
  const report_unique_id =
    reportData.report_unique_id ||
    `REP-${crypto.randomUUID().split("-")[0].toUpperCase()}`;

  const graceMinutes = options.graceMinutes !== undefined ? options.graceMinutes : 10;
  const graceExpiresAt = options.skipGrace
    ? null
    : reportData.grace_expires_at ||
      (graceMinutes > 0 ? Date.now() + graceMinutes * 60 * 1000 : null);

  const initialStatus = options.syncStatus || (graceExpiresAt ? "GRACE_PERIOD" : "PENDING");
  const isPendingOrGrace = initialStatus === "PENDING" || initialStatus === "GRACE_PERIOD";
  const isSynced = initialStatus === "SYNCED";

  const updatedReport: SyncReportRecord = {
    ...reportData,
    id: reportData.id || crypto.randomUUID(),
    report_unique_id,
    created_at: reportData.created_at || reportData.client_created_at || now,
    client_created_at: reportData.client_created_at || reportData.created_at || now,
    client_updated_at: now,
    grace_expires_at: graceExpiresAt,
    sync_status: initialStatus,
    sync_error: isPendingOrGrace || isSynced ? null : reportData.sync_error || null,
    last_sync_error_at:
      isPendingOrGrace || isSynced ? null : reportData.last_sync_error_at || null,
    is_local_edited: isSynced
      ? false
      : Boolean(reportData.is_local_edited || options.isLocalEdited),
    is_edited: Boolean(reportData.is_edited),
    edited_at: reportData.is_edited
      ? reportData.edited_at || reportData.edit_time || null
      : null,
  };

  const existingIndex = reports.findIndex((r) => {
    const rId = r.id ? String(r.id).toLowerCase() : "";
    const uId = updatedReport.id ? String(updatedReport.id).toLowerCase() : "";
    const rSrv = r.server_id ? String(r.server_id).toLowerCase() : "";
    const uSrv = updatedReport.server_id ? String(updatedReport.server_id).toLowerCase() : "";
    const rUniq = r.report_unique_id ? String(r.report_unique_id).toLowerCase() : "";
    const uUniq = updatedReport.report_unique_id
      ? String(updatedReport.report_unique_id).toLowerCase()
      : "";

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
      report_unique_id:
        updatedReport.report_unique_id || reports[existingIndex].report_unique_id,
      sync_status: initialStatus,
      sync_error: isPendingOrGrace || isSynced ? null : updatedReport.sync_error || null,
      last_sync_error_at:
        isPendingOrGrace || isSynced ? null : updatedReport.last_sync_error_at || null,
      is_local_edited: isSynced ? false : Boolean(updatedReport.is_local_edited),
      is_edited: Boolean(updatedReport.is_edited),
      edited_at: updatedReport.is_edited
        ? updatedReport.edited_at || updatedReport.edit_time || null
        : null,
    };
  } else {
    reports.unshift(updatedReport);
  }

  const savedItem = existingIndex > -1 ? reports[existingIndex] : updatedReport;

  // Persist unsynced reports FIRST so any stale synced/global cache is evicted and frees quota
  persistUnsyncedLocalReports(reports, tenantId);

  const pQueueId = savedItem.id || savedItem.report_unique_id;
  if (isSynced) {
    safeSetPendingQueue(
      pendingQueue.filter(
        (id) =>
          String(id) !== String(savedItem.id) &&
          String(id) !== String(savedItem.report_unique_id) &&
          String(id) !== String(savedItem.server_id)
      )
    );
  } else {
    if (
      pQueueId &&
      !pendingQueue.some((qId) => String(qId).toLowerCase() === String(pQueueId).toLowerCase())
    ) {
      pendingQueue.push(pQueueId);
    }
    safeSetPendingQueue(pendingQueue);
  }

  mirrorReportsToIndexedDB([savedItem], tenantId);
  return savedItem;
};

/**
 * Commit a specific report to cloud immediately with per-report concurrency locking.
 */
export const commitReportToCloud = async (
  reportId: string | number
): Promise<CommitReportResult> => {
  const lockKey = String(reportId || "").trim().toLowerCase();
  if (lockKey && inFlightReportCommits.has(lockKey)) {
    return await inFlightReportCommits.get(lockKey)!;
  }

  const commitPromise = (async (): Promise<CommitReportResult> => {
    if (!navigator.onLine) {
      return { success: false, isOffline: true, error: "Network offline" };
    }
    if (!authStore.getAccessToken() && !authStore.getRefreshToken()) {
      return { success: false, isOffline: false, error: "Unauthenticated" };
    }

    const tenantId = resolveSyncTenantId();
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_sync_state_changed", { detail: { isSyncing: true, tenantId } })
      );
    }
    const reports = getLocalReports(tenantId);
    const targetIdStr = String(reportId).trim().toLowerCase();
    const reportIndex = reports.findIndex((r) => {
      return (
        (r.id && String(r.id).toLowerCase() === targetIdStr) ||
        (r.server_id && String(r.server_id).toLowerCase() === targetIdStr) ||
        (r.report_unique_id && String(r.report_unique_id).toLowerCase() === targetIdStr)
      );
    });
    if (reportIndex === -1) return { success: false, error: "Report not found" };

    const item = reports[reportIndex];
    if (item.sync_status === "SYNCED" && item.server_id && !item.is_local_edited) {
      return { success: true, data: item };
    }

    const uniqLockKey = item.report_unique_id
      ? String(item.report_unique_id).trim().toLowerCase()
      : "";
    if (uniqLockKey && uniqLockKey !== lockKey && inFlightReportCommits.has(uniqLockKey)) {
      return await inFlightReportCommits.get(uniqLockKey)!;
    }

    try {
      const targetServerId = item.server_id || (typeof item.id === "number" ? item.id : null);
      const apiResult: any = targetServerId
        ? await updateReport(targetServerId, item)
        : await createReport(item);

      if (apiResult.success && apiResult.data) {
        const serverReport = apiResult.data;
        const oldLocalId = item.id;
        reports[reportIndex] = {
          ...reports[reportIndex],
          ...serverReport,
          id: serverReport.id || reports[reportIndex].id,
          server_id: serverReport.id,
          report_unique_id:
            serverReport.report_unique_id || reports[reportIndex].report_unique_id,
          sync_status: "SYNCED",
          sync_error: null,
          last_sync_error_at: null,
          is_local_edited: false,
          grace_expires_at: null,
        };

        const updatedQueue = readPendingQueue().filter(
          (id) =>
            String(id).toLowerCase() !== targetIdStr &&
            String(id).toLowerCase() !== String(serverReport.id).toLowerCase() &&
            (!reports[reportIndex].report_unique_id ||
              String(id).toLowerCase() !==
                String(reports[reportIndex].report_unique_id).toLowerCase())
        );

        persistUnsyncedLocalReports(reports, tenantId);
        safeSetPendingQueue(updatedQueue);

        const syncedRecord = reports[reportIndex];
        try {
          const { dailyProgressRepository, offlineDB } = await import("../../offline");
          if (oldLocalId && String(oldLocalId) !== String(serverReport.id)) {
            await offlineDB.entities
              .delete([tenantId, "daily-progress", oldLocalId])
              .catch(() => {});
          }
          await dailyProgressRepository
            .bulkHydrate([syncedRecord as any], { tenantId })
            .catch(() => {});
        } catch {}

        window.dispatchEvent(
          new CustomEvent("spr_report_saved", {
            detail: { source: "database", data: serverReport },
          })
        );
        return { success: true, data: serverReport };
      }

      const reason = parseErrorReason(apiResult.errors || apiResult.error || apiResult.data);
      reports[reportIndex] = {
        ...reports[reportIndex],
        sync_status: "FAILED",
        sync_error: reason,
        last_sync_error_at: Date.now(),
      };
      persistUnsyncedLocalReports(reports, tenantId);
      await mirrorReportsToIndexedDB([reports[reportIndex]], tenantId);

      return {
        success: false,
        status: apiResult.status,
        error: reason,
        errors: apiResult.errors,
      };
    } catch (err: any) {
      console.warn("[SyncEngine] commitReportToCloud failed:", err);
      if (reports[reportIndex]) {
        reports[reportIndex] = {
          ...reports[reportIndex],
          sync_status: "FAILED",
          sync_error: err?.message || "Sync failed",
          last_sync_error_at: Date.now(),
        };
        persistUnsyncedLocalReports(reports, tenantId);
        await mirrorReportsToIndexedDB([reports[reportIndex]], tenantId);
      }
      return { success: false, error: err?.message || "Sync failed" };
    }
  })();

  if (lockKey) inFlightReportCommits.set(lockKey, commitPromise);
  try {
    return await commitPromise;
  } finally {
    if (lockKey) inFlightReportCommits.delete(lockKey);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_sync_state_changed", { detail: { isSyncing: false } })
      );
    }
  }
};
