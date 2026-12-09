import { auth as authStore } from "../localStore";
import { createReport, updateReport } from "../../api/reports";
import type {
  SyncErrorItem,
  SyncReportRecord,
  TriggerCloudSyncOptions,
  TriggerCloudSyncResult,
} from "./types";
import {
  isBlankPendingReport,
  isReportUnsynced,
  parseErrorReason,
  resolveSyncTenantId,
} from "./reportUtils";
import {
  activeGraceTimers,
  getLocalReports,
  mirrorReportsToIndexedDB,
  persistUnsyncedLocalReports,
  readPendingQueue,
  safeSetPendingQueue,
} from "./reportStorage";
import {
  commitReportToCloud,
  inFlightReportCommits,
  scheduleGracePeriodSync,
} from "./reportCommit";

let isSyncInProgress = false;
let inFlightSyncPromise: Promise<TriggerCloudSyncResult> | null = null;

export const getIsCloudSyncInProgress = (): boolean => isSyncInProgress;

const emitSyncState = (syncing: boolean, tenantId?: string) => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("spr_sync_state_changed", { detail: { isSyncing: syncing, tenantId } })
    );
  }
};

const deduplicateReportsList = (reports: SyncReportRecord[]): SyncReportRecord[] => {
  const deduped: SyncReportRecord[] = [];
  const seenIds = new Set<string>();
  reports.forEach((r) => {
    const k = String(r.report_unique_id || r.id || "").toLowerCase();
    if (k && !seenIds.has(k)) {
      seenIds.add(k);
      deduped.push(r);
    }
  });
  return deduped;
};

/**
 * Trigger Delta Cloud Sync with DRF Backend API.
 */
export const triggerCloudSync = async (
  options: TriggerCloudSyncOptions = {}
): Promise<TriggerCloudSyncResult> => {
  const force = Boolean(options?.force);

  if (isSyncInProgress && inFlightSyncPromise) {
    console.log("[SyncEngine] Sync already in progress. Joining active sync pass.");
    return await inFlightSyncPromise;
  }
  isSyncInProgress = true;
  emitSyncState(true, options?.tenantId || undefined);

  inFlightSyncPromise = (async (): Promise<TriggerCloudSyncResult> => {
    try {
      if (!navigator.onLine) {
        console.warn("[SyncEngine] Network offline. Sync postponed.");
        return {
          success: false,
          isOffline: true,
          errors: [
            {
              id: "err-offline",
              student_name: "Network Connection",
              reason: "You are currently offline. Check your internet connection.",
            },
          ],
        };
      }
      if (!authStore.getAccessToken() && !authStore.getRefreshToken()) {
        return {
          success: false,
          isOffline: false,
          errors: [
            {
              id: "err-auth",
              student_name: "Authentication",
              reason: "Unauthenticated. Please log in again to sync records.",
            },
          ],
        };
      }

      const tenantId = resolveSyncTenantId(options?.tenantId);
      let reports = getLocalReports(tenantId);

      if (Array.isArray(options?.reports) && options.reports.length > 0) {
        const mergedMap = new Map<string, SyncReportRecord>();
        reports.forEach((r) => {
          const k = String(r.id || r.report_unique_id || "");
          if (k) mergedMap.set(k, r);
        });
        options.reports.forEach((r) => {
          const k = String(r.id || r.report_unique_id || "");
          if (k) mergedMap.set(k, { ...(mergedMap.get(k) || {}), ...r });
        });
        reports = Array.from(mergedMap.values());
      }

      let pendingIds = readPendingQueue();
      const isExplicitSync = Array.isArray(options?.reports) && options.reports.length > 0;

      let pendingItems: SyncReportRecord[];
      let updatedIds: Array<string | number> = [...pendingIds];

      if (isExplicitSync) {
        const explicitUnsynced = options.reports!.filter(isReportUnsynced);
        if (explicitUnsynced.length > 0) {
          pendingItems = explicitUnsynced;
        } else if (options.reports!.length === 1 && force) {
          pendingItems = options.reports!;
        } else {
          return { success: true, syncedCount: 0, failedCount: 0, remainingCount: 0, errors: [] };
        }
      } else {
        pendingIds = pendingIds.filter((pId) => {
          const found = reports.find((r) => r.id === pId || r.report_unique_id === pId);
          return !found || isReportUnsynced(found);
        });

        const unsyncedReports = reports.filter(isReportUnsynced);
        unsyncedReports.forEach((r) => {
          const rId = r.id || r.report_unique_id;
          if (rId && !pendingIds.includes(rId)) pendingIds.push(rId);
        });

        if (unsyncedReports.length === 0) {
          console.log("[SyncEngine] Local storage is in sync.");
          safeSetPendingQueue([]);
          persistUnsyncedLocalReports(reports, tenantId);
          return { success: true, syncedCount: 0, failedCount: 0, remainingCount: 0, errors: [] };
        }

        pendingItems = unsyncedReports;
        updatedIds = [...pendingIds];
      }

      let syncedCount = 0;
      const syncErrors: SyncErrorItem[] = [];
      const syncedRecordsForIdb: SyncReportRecord[] = [];
      const staleIdbIdsToDelete: Array<string | number> = [];

      for (const item of pendingItems) {
        if (!force && (item.sync_status === "FAILED" || item.sync_error)) continue;
        if (!force && item.grace_expires_at && Date.now() < item.grace_expires_at) continue;

        if (isBlankPendingReport(item)) {
          console.warn("[SyncEngine] Skipping and pruning blank pending report:", item.id);
          const pruneIdx = reports.findIndex(
            (r) => r.id === item.id || r.report_unique_id === item.report_unique_id
          );
          if (pruneIdx > -1) reports.splice(pruneIdx, 1);
          const blankId = item.id ? String(item.id).toLowerCase() : "";
          const blankUniq = item.report_unique_id ? String(item.report_unique_id).toLowerCase() : "";
          updatedIds = updatedIds.filter((id) => {
            const s = String(id).toLowerCase();
            return s !== blankId && s !== blankUniq;
          });
          if (item.id) staleIdbIdsToDelete.push(item.id);
          continue;
        }

        const itemLockId = item.id ? String(item.id).trim().toLowerCase() : "";
        const itemLockUniq = item.report_unique_id
          ? String(item.report_unique_id).trim().toLowerCase()
          : "";
        if (
          (itemLockId && inFlightReportCommits.has(itemLockId)) ||
          (itemLockUniq && inFlightReportCommits.has(itemLockUniq))
        ) {
          continue;
        }

        try {
          let targetServerId =
            item.server_id || (typeof item.id === "number" ? item.id : null);
          if (!targetServerId && item.report_unique_id) {
            const match = reports.find(
              (r) =>
                r.report_unique_id === item.report_unique_id &&
                (r.server_id || typeof r.id === "number")
            );
            if (match) {
              targetServerId =
                match.server_id || (typeof match.id === "number" ? match.id : null);
            }
          }

          const apiResult: any = targetServerId
            ? await updateReport(targetServerId, item)
            : await createReport(item);

          if (apiResult.success && apiResult.data) {
            const serverReport = apiResult.data;
            const oldLocalId = item.id;
            const canonicalUniqId = serverReport.report_unique_id || item.report_unique_id;

            let syncedEntry: SyncReportRecord | null = null;
            let replaced = false;
            reports = reports.map((r) => {
              if (
                (oldLocalId && String(r.id) === String(oldLocalId)) ||
                (canonicalUniqId && r.report_unique_id === canonicalUniqId) ||
                (serverReport.id &&
                  (String(r.server_id) === String(serverReport.id) || String(r.id) === String(serverReport.id)))
              ) {
                replaced = true;
                syncedEntry = {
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
                return syncedEntry;
              }
              return r;
            });

            if (!replaced) {
              syncedEntry = {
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
              };
              reports.unshift(syncedEntry);
            }
            if (syncedEntry) syncedRecordsForIdb.push(syncedEntry);

            reports = deduplicateReportsList(reports);

            if (oldLocalId && String(oldLocalId) !== String(serverReport.id)) {
              staleIdbIdsToDelete.push(oldLocalId);
            }

            const oldLower = oldLocalId ? String(oldLocalId).toLowerCase() : "";
            const uniqLower = canonicalUniqId ? String(canonicalUniqId).toLowerCase() : "";
            const srvLower = serverReport.id ? String(serverReport.id).toLowerCase() : "";
            updatedIds = updatedIds.filter((id) => {
              const s = String(id).toLowerCase();
              return s !== oldLower && s !== uniqLower && s !== srvLower;
            });
            syncedCount += 1;
          } else {
            const reason = parseErrorReason(
              apiResult.errors || apiResult.error || apiResult.data
            );
            const itemIdx = reports.findIndex((r) => {
              const rId = r.id ? String(r.id).toLowerCase() : "";
              const iId = item.id ? String(item.id).toLowerCase() : "";
              const rUniq = r.report_unique_id
                ? String(r.report_unique_id).toLowerCase()
                : "";
              const iUniq = item.report_unique_id
                ? String(item.report_unique_id).toLowerCase()
                : "";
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
              id: item.id || item.report_unique_id || "unknown",
              report_unique_id: item.report_unique_id,
              student_name:
                item.student_name ||
                (item.student ? `Student #${item.student}` : "Unknown Student"),
              status: apiResult.status || 400,
              reason,
            });

            if (apiResult.status === 401 || apiResult.status === 403) {
              console.warn(
                "[SyncEngine] Authentication credentials invalid or expired. Aborting pending queue sync."
              );
              break;
            }
          }
        } catch (error: any) {
          console.error("[SyncEngine] Failed to sync item:", item.id, error);
          syncErrors.push({
            id: item.id || item.report_unique_id || "unknown",
            report_unique_id: item.report_unique_id,
            student_name:
              item.student_name ||
              (item.student ? `Student #${item.student}` : "Unknown Student"),
            reason: error?.message || "Network error",
          });
        }
      }

      persistUnsyncedLocalReports(reports, tenantId);
      safeSetPendingQueue(updatedIds);

      // Await IndexedDB cleanup & mirroring BEFORE returning so loadReports reads clean SYNCED state
      try {
        if (staleIdbIdsToDelete.length > 0) {
          const { offlineDB } = await import("../../offline");
          await Promise.all(
            staleIdbIdsToDelete.map((staleId) =>
              offlineDB.entities.delete([tenantId, "daily-progress", staleId]).catch(() => {})
            )
          );
        }
        await mirrorReportsToIndexedDB(
          [...syncedRecordsForIdb, ...reports.filter(isReportUnsynced)],
          tenantId
        );
      } catch {}

      if (syncedCount > 0) {
        window.dispatchEvent(
          new CustomEvent("spr_report_saved", {
            detail: { source: "sync", count: syncedCount },
          })
        );
      }

      import("../../offline")
        .then(({ processUniversalOutbox }) => {
          processUniversalOutbox({ force }).catch(() => {});
        })
        .catch(() => {});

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
      emitSyncState(false, options?.tenantId || undefined);
    }
  })();

  return await inFlightSyncPromise;
};

/**
 * Periodic check for grace period expiry and background sync.
 */
export const checkGracePeriodReports = async (): Promise<void> => {
  if (isSyncInProgress) return;
  if (!navigator.onLine) return;
  if (!authStore.getAccessToken() && !authStore.getRefreshToken()) return;
  const reports = getLocalReports();
  const now = Date.now();

  for (const rep of reports) {
    if (rep.sync_status === "FAILED" || rep.sync_error) continue;
    if (rep.sync_status === "PENDING" && !rep.server_id && rep.id) {
      const res = await commitReportToCloud(rep.id);
      if (res && (res.status === 401 || res.status === 403)) break;
    } else if (rep.sync_status === "GRACE_PERIOD" && rep.grace_expires_at && rep.id) {
      if (now >= rep.grace_expires_at) {
        const res = await commitReportToCloud(rep.id);
        if (res && (res.status === 401 || res.status === 403)) {
          console.warn("[SyncEngine] Session expired during grace period sync. Aborting.");
          break;
        }
      } else if (!activeGraceTimers.has(rep.id)) {
        scheduleGracePeriodSync(rep.id, rep.grace_expires_at - now);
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
