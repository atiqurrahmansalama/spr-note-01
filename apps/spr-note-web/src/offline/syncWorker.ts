/**
 * TaleemOS / SPR Note ERP — Universal Background Sync Worker 2.0
 * ==============================================================
 * Idempotent, resilient background sync engine handling universal outbox mutations,
 * exponential backoff retry policies, and network re-connection triggers.
 */

import { offlineDB } from "./db";
import { OutboxMutation, SyncExecutionResult } from "./types";
import {
  getPendingMutations,
  recoverStaleSyncingMutations,
  markMutationSyncing,
  markMutationSynced,
  markMutationFailed,
} from "./outboxManager";
import { getActiveTenantId } from "./tenantManager";
import { parseBackendError } from "./errorParser";
import { fetchWithAuth } from "@/utils/authService";
import { auth as authStore } from "@/utils/localStore";

let isUniversalSyncInProgress = false;
let autoSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function normalizeTimeForApi(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // Already HH:MM or HH:MM:SS(.uuuuuu)
  const h24 = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
  if (h24) {
    const hh = String(Math.min(23, Number(h24[1]))).padStart(2, "0");
    const mm = String(Math.min(59, Number(h24[2]))).padStart(2, "0");
    const ss = String(Math.min(59, Number(h24[3] || "0"))).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }
  // 12-hour AM/PM format (e.g., "09:30 AM" / "2:15 pm")
  const h12 = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])$/);
  if (h12) {
    let hour = Number(h12[1]) % 12;
    if (h12[4].toUpperCase() === "PM") hour += 12;
    const hh = String(hour).padStart(2, "0");
    const mm = String(Math.min(59, Number(h12[2]))).padStart(2, "0");
    const ss = String(Math.min(59, Number(h12[3] || "0"))).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }
  // ISO datetime string fallback
  if (s.includes("T")) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      const hh = String(dt.getHours()).padStart(2, "0");
      const mm = String(dt.getMinutes()).padStart(2, "0");
      const ss = String(dt.getSeconds()).padStart(2, "0");
      return `${hh}:${mm}:${ss}`;
    }
  }
  return null;
}

export interface UniversalSyncOptions {
  force?: boolean;
  tenantId?: string;
  module?: string | string[];
}

/**
 * Executes a full or selective sync pass over all pending mutations in the Universal Outbox
 */
export async function processUniversalOutbox(
  options: UniversalSyncOptions = {}
): Promise<SyncExecutionResult> {
  const force = Boolean(options.force);
  const tenantId =
    options.tenantId && options.tenantId !== "ALL"
      ? String(options.tenantId)
      : getActiveTenantId();

  if (isUniversalSyncInProgress) {
    console.log("[SyncWorker 2.0] Sync already active. Skipping duplicate concurrency pass.");
    return {
      totalProcessed: 0,
      syncedCount: 0,
      failedCount: 0,
      remainingCount: 0,
      errors: [],
    };
  }

  isUniversalSyncInProgress = true;

  try {
    // 1. Guard: Network status check
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      console.warn("[SyncWorker 2.0] Offline: Postponing outbox synchronization.");
      return {
        totalProcessed: 0,
        syncedCount: 0,
        failedCount: 0,
        remainingCount: 0,
        errors: [{ id: "err-offline", module: "network", reason: "Network is currently offline" }],
      };
    }

    // 2. Guard: Authentication check
    if (!authStore.getAccessToken() && !authStore.getRefreshToken()) {
      return {
        totalProcessed: 0,
        syncedCount: 0,
        failedCount: 0,
        remainingCount: 0,
        errors: [{ id: "err-auth", module: "auth", reason: "Unauthenticated session" }],
      };
    }

    // 3. Recover any orphaned SYNCING mutations, then retrieve eligible mutations for the active tenant
    await recoverStaleSyncingMutations(tenantId, force ? 0 : 15000);
    let pendingMutations = await getPendingMutations(tenantId);
    const moduleSet = options.module
      ? new Set(Array.isArray(options.module) ? options.module : [options.module])
      : null;
    if (moduleSet) {
      pendingMutations = pendingMutations.filter((m) => moduleSet.has(m.module));
    }

    if (pendingMutations.length === 0) {
      const result: SyncExecutionResult = {
        totalProcessed: 0,
        syncedCount: 0,
        failedCount: 0,
        remainingCount: 0,
        errors: [],
      };
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("spr_universal_sync_completed", { detail: result })
        );
      }
      return result;
    }

    let syncedCount = 0;
    const errors: SyncExecutionResult["errors"] = [];
    const now = Date.now();

    for (const mutation of pendingMutations) {
      // Auto-prune legacy daily_progress outbox mutations already owned by syncEngine.js
      if (
        mutation.module === "daily_progress" &&
        mutation.endpoint &&
        (mutation.endpoint === "/reports/" || mutation.endpoint.startsWith("/reports/"))
      ) {
        await markMutationSynced(mutation.id);
        continue;
      }

      // Exponential Backoff Check:
      // If mutation has failed repeatedly and this run is not forced, delay retry
      if (!force && mutation.status === "FAILED" && mutation.lastAttemptAt) {
        const backoffMs = Math.min(300000, 1000 * Math.pow(2, Math.min(mutation.retryCount, 6))); // Max 5 mins
        if (now - mutation.lastAttemptAt < backoffMs) {
          continue;
        }
      }

      await markMutationSyncing(mutation.id);

      try {
        const httpMethod =
          mutation.action === "CREATE"
            ? "POST"
            : mutation.action === "DELETE"
            ? "DELETE"
            : mutation.action === "PATCH"
            ? "PATCH"
            : "PUT";

        const headers: Record<string, string> = {
          "X-Idempotency-Key": mutation.idempotencyKey,
        };

        // Normalize attendance payloads from legacy outbox items so blank strings / nulls never cause 400 loops
        let requestPayload = mutation.payload;
        if (
          requestPayload &&
          typeof requestPayload === "object" &&
          (mutation.module === "attendance" || mutation.module === "staff_attendance") &&
          Array.isArray(requestPayload.records)
        ) {
          requestPayload = {
            ...requestPayload,
            records: requestPayload.records.map((rec: any) => {
              if (!rec || typeof rec !== "object") return rec;
              const cleaned: Record<string, any> = { ...rec };
              if ("in_time" in cleaned) {
                const normIn = normalizeTimeForApi(cleaned.in_time);
                if (normIn) cleaned.in_time = normIn;
                else delete cleaned.in_time;
              }
              if ("out_time" in cleaned) {
                const normOut = normalizeTimeForApi(cleaned.out_time);
                if (normOut) cleaned.out_time = normOut;
                else delete cleaned.out_time;
              }
              if (cleaned.remarks === null || cleaned.remarks === undefined) {
                cleaned.remarks = "";
              }
              return cleaned;
            }),
          };
        }

        const res = await fetchWithAuth(mutation.endpoint, {
          method: httpMethod,
          headers,
          body: mutation.action !== "DELETE" ? JSON.stringify(requestPayload) : undefined,
        });

        if (res.ok) {
          let responseData = null;
          try {
            responseData = await res.json();
          } catch {
            responseData = null;
          }

          // Mark mutation synced and remove from queue
          await markMutationSynced(mutation.id);

          // Update corresponding entity in IndexedDB if it exists
          const entityId = (mutation.payload && mutation.payload.id) || (responseData && responseData.id);
          if (entityId !== undefined && entityId !== null) {
            const existingEntity = await offlineDB.entities.get([mutation.tenantId, mutation.module, entityId]);
            if (existingEntity) {
              await offlineDB.entities.put({
                ...existingEntity,
                data: responseData || existingEntity.data,
                isDirty: false,
                syncStatus: "SYNCED",
                serverUpdatedAt: Date.now(),
              });
            }
          }

          syncedCount++;
        } else {
          let errData = null;
          try {
            errData = await res.json();
          } catch {
            errData = res.statusText;
          }

          const reason = parseBackendError(errData);
          const errCode =
            errData && typeof errData === "object"
              ? errData.code || errData.details?.code
              : null;

          // Unrecoverable business validation rejection (e.g., pre-start attendance date)
          // must be pruned so the outbox does not stay permanently stuck on "Sync incomplete".
          if (res.status === 400 && errCode === "ATTENDANCE_BEFORE_START_DATE") {
            await markMutationSynced(mutation.id);
            errors.push({
              id: mutation.id,
              module: mutation.module,
              status: res.status,
              reason: `${reason} (Removed invalid queued entry)`,
            });
            continue;
          }

          await markMutationFailed(mutation.id, reason);

          errors.push({
            id: mutation.id,
            module: mutation.module,
            status: res.status,
            reason,
          });

          // Abort if credentials expired
          if (res.status === 401 || res.status === 403) {
            console.warn("[SyncWorker 2.0] Authentication invalid or session expired. Aborting queue pass.");
            break;
          }
        }
      } catch (err: any) {
        const errorMsg = err?.message || "Network error occurred";
        await markMutationFailed(mutation.id, errorMsg);
        errors.push({
          id: mutation.id,
          module: mutation.module,
          reason: errorMsg,
        });
      }
    }

    const remainingAll = await getPendingMutations(tenantId);
    const remainingCount = moduleSet
      ? remainingAll.filter((m) => moduleSet.has(m.module)).length
      : remainingAll.length;

    const result: SyncExecutionResult = {
      totalProcessed: pendingMutations.length,
      syncedCount,
      failedCount: errors.length,
      remainingCount,
      errors,
    };

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_universal_sync_completed", { detail: result })
      );
      if (
        syncedCount > 0 &&
        pendingMutations.some(
          (m) =>
            m.module === "attendance" ||
            m.module === "attendance_qr" ||
            m.module === "staff_attendance"
        )
      ) {
        window.dispatchEvent(new CustomEvent("spr_attendance_updated", { detail: result }));
      }
    }

    return result;
  } finally {
    isUniversalSyncInProgress = false;
  }
}

/**
 * Debounced trigger called whenever a mutation is enqueued
 */
export function scheduleUniversalSync(delayMs = 1200): void {
  if (autoSyncDebounceTimer) {
    clearTimeout(autoSyncDebounceTimer);
  }

  autoSyncDebounceTimer = setTimeout(() => {
    processUniversalOutbox().catch((err) => {
      console.warn("[SyncWorker 2.0] Auto sync error:", err);
    });
  }, delayMs);
}

// ─── Automated Event Watchers & Heartbeats ─────────────────────────────────

if (typeof window !== "undefined") {
  // Watch online restoration
  window.addEventListener("online", () => {
    console.info("[SyncWorker 2.0] Connection online. Triggering universal outbox sync.");
    processUniversalOutbox({ force: false });
  });

  // Watch mutation enqueued events
  window.addEventListener("spr_outbox_mutation_enqueued", () => {
    scheduleUniversalSync(1000);
  });

  // Periodic heartbeat every 60 seconds
  setInterval(() => {
    if (typeof navigator !== "undefined" && navigator.onLine) {
      processUniversalOutbox({ force: false });
    }
  }, 60 * 1000);
}
