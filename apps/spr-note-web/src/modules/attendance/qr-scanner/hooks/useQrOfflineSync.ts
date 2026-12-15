import { useState, useEffect, useCallback, useRef } from 'react';
import {
  fetchQrAttendanceRoster,
  submitQrAttendanceScan,
  type QrDirection,
  type QrRosterStaffItem,
  type QrRosterStudentItem,
  type QrScanChannel,
  type QrScanMode,
  type QrScanOutcome,
} from '@/api/qrAttendance';
import {
  enqueueMutation,
  getOutboxPendingCount,
  processUniversalOutbox,
} from '@/offline';
import { readJSON, writeJSON } from '@/stores/coreStore';
import type { QrRosterSnapshot } from '../types';

const getRosterStorageKey = (tenantId?: string | null) =>
  `spr_qr_roster_${tenantId || 'default'}_v1`;

/**
 * Resolves a scanned token or ID offline against the tenant-isolated cached roster.
 */
function resolveLocallyInRoster(
  rawPayload: string,
  snapshot: QrRosterSnapshot | null
): {
  person: QrRosterStudentItem | QrRosterStaffItem | null;
  verificationMethod: string;
  crossTenantRejected: boolean;
  isExpired: boolean;
  reason?: string;
} {
  const token = String(rawPayload || '').trim();
  if (!snapshot) {
    return {
      person: null,
      verificationMethod: 'OFFLINE_UNVERIFIED',
      crossTenantRejected: false,
      isExpired: false,
    };
  }

  let parsedId = token;
  let method = 'PLAIN_ID';
  let entityHint: 'STUDENT' | 'STAFF' | 'ALL' = 'ALL';

  if (token.startsWith('SPRQR1:') || token.startsWith('SPRQRD1:')) {
    const parts = token.split(':');
    const isDynamic = token.startsWith('SPRQRD1:');
    method = isDynamic ? 'DYNAMIC_TOTP' : 'SIGNED_STATIC';
    if (parts.length >= 5) {
      entityHint = parts[1] === 'E' ? 'STAFF' : 'STUDENT';
      const instId = parts[2];
      parsedId = parts[3];
      if (snapshot.institutionId && instId !== String(snapshot.institutionId)) {
        return {
          person: null,
          verificationMethod: method,
          crossTenantRejected: true,
          isExpired: false,
          reason: 'Cross-institution QR badge rejected.',
        };
      }
      if (isDynamic && parts[5]) {
        const expEpoch = Number(parts[5]) || 0;
        if (Math.floor(Date.now() / 1000) > expEpoch + 15) {
          return {
            person: null,
            verificationMethod: method,
            crossTenantRejected: false,
            isExpired: true,
            reason: 'Dynamic QR code expired.',
          };
        }
      }
    }
  }

  const lower = parsedId.toLowerCase();
  if (entityHint === 'STUDENT' || entityHint === 'ALL') {
    const foundStu = snapshot.students.find(
      (s) =>
        s.signed_qr === token ||
        s.identifier.toLowerCase() === lower ||
        (s.student_id_card_number && s.student_id_card_number.toLowerCase() === lower)
    );
    if (foundStu) {
      return {
        person: foundStu,
        verificationMethod: method,
        crossTenantRejected: false,
        isExpired: false,
      };
    }
  }

  if (entityHint === 'STAFF' || entityHint === 'ALL') {
    const foundStaff = snapshot.staff.find(
      (st) =>
        st.signed_qr === token ||
        st.identifier.toLowerCase() === lower ||
        (st.phone_number && st.phone_number.toLowerCase() === lower)
    );
    if (foundStaff) {
      return {
        person: foundStaff,
        verificationMethod: method,
        crossTenantRejected: false,
        isExpired: false,
      };
    }
  }

  return {
    person: null,
    verificationMethod: method,
    crossTenantRejected: false,
    isExpired: false,
  };
}

/**
 * Enterprise Offline-First QR Roster Cache & Outbox Sync Hook.
 */
export function useQrOfflineSync(tenantId?: string | null) {
  const [roster, setRoster] = useState<QrRosterSnapshot | null>(() =>
    readJSON<QrRosterSnapshot | null>(getRosterStorageKey(tenantId), null)
  );
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const isMountedRef = useRef(true);

  const refreshPendingCount = useCallback(() => {
    getOutboxPendingCount(tenantId || undefined)
      .then((count) => {
        if (isMountedRef.current) setPendingSyncCount(count);
      })
      .catch(() => {});
  }, [tenantId]);

  const refreshRoster = useCallback(async () => {
    if (!tenantId || (typeof navigator !== 'undefined' && !navigator.onLine)) return null;
    setLoadingRoster(true);
    try {
      const data = await fetchQrAttendanceRoster();
      const snapshot: QrRosterSnapshot = {
        institutionId: String(data.institution_id || tenantId),
        students: Array.isArray(data.students) ? data.students : [],
        staff: Array.isArray(data.staff) ? data.staff : [],
        policy: data.policy || {
          qr_cooldown_seconds: 60,
          qr_allow_plain_id_fallback: true,
          qr_dynamic_ttl_seconds: 60,
          qr_gate_auto_toggle_direction: true,
        },
        updatedAt: Date.now(),
      };
      writeJSON(getRosterStorageKey(tenantId), snapshot);
      if (isMountedRef.current) setRoster(snapshot);
      return snapshot;
    } catch (err) {
      console.warn('[QrOfflineSync] Failed to refresh QR roster:', err);
      return null;
    } finally {
      if (isMountedRef.current) setLoadingRoster(false);
    }
  }, [tenantId]);

  useEffect(() => {
    isMountedRef.current = true;
    const cached = readJSON<QrRosterSnapshot | null>(getRosterStorageKey(tenantId), null);
    setRoster(cached);
    refreshPendingCount();
    refreshRoster();

    const onSyncChange = () => refreshPendingCount();
    window.addEventListener('spr_outbox_mutation_enqueued', onSyncChange);
    window.addEventListener('spr_outbox_mutation_synced', onSyncChange);
    window.addEventListener('spr_universal_sync_completed', onSyncChange);
    return () => {
      isMountedRef.current = false;
      window.removeEventListener('spr_outbox_mutation_enqueued', onSyncChange);
      window.removeEventListener('spr_outbox_mutation_synced', onSyncChange);
      window.removeEventListener('spr_universal_sync_completed', onSyncChange);
    };
  }, [tenantId, refreshPendingCount, refreshRoster]);

  const syncPendingScans = useCallback(async () => {
    await processUniversalOutbox({ tenantId: tenantId || undefined, force: true });
    refreshPendingCount();
  }, [tenantId, refreshPendingCount]);

  const submitOrQueueScan = useCallback(
    async (params: {
      rawPayload: string;
      mode: QrScanMode;
      channel: QrScanChannel;
      direction: QrDirection;
      periodSlotId?: string | null;
      sessionSlotId?: string | null;
      headcountSessionId?: string | null;
      classId?: string | null;
      deviceName?: string;
    }): Promise<QrScanOutcome> => {
      const clientScanId = crypto.randomUUID();
      const scannedAtIso = new Date().toISOString();

      const requestPayload = {
        payload: params.rawPayload,
        mode: params.mode,
        scan_channel: params.channel,
        direction: params.direction,
        device_name: params.deviceName || (params.channel === 'USB_HID' ? 'USB QR Scanner' : 'Web Camera Terminal'),
        period_slot_id: params.periodSlotId || null,
        session_slot_id: params.sessionSlotId || null,
        headcount_session_id: params.headcountSessionId || null,
        class_id: params.classId || null,
        client_scan_id: clientScanId,
        scanned_at: scannedAtIso,
      };

      const isOnline = typeof navigator === 'undefined' || navigator.onLine;
      if (isOnline) {
        try {
          return await submitQrAttendanceScan(requestPayload);
        } catch (err: any) {
          // Only queue in offline outbox on network/gateway loss, not on HTTP 4xx validation
          const status = err?.response?.status;
          if (status && status >= 400 && status < 500) {
            return {
              success: false,
              status: 'INVALID_QR',
              client_scan_id: clientScanId,
              verification_method: 'SERVER_REJECTED',
              mode: params.mode,
              message: err?.response?.data?.error || err?.message || 'Scan rejected by server.',
              person: null,
              punch_time: scannedAtIso,
            };
          }
        }
      }

      // Offline / network fallback resolution against cached tenant roster
      const localCheck = resolveLocallyInRoster(params.rawPayload, roster);
      if (localCheck.crossTenantRejected || localCheck.isExpired) {
        return {
          success: false,
          status: localCheck.crossTenantRejected ? 'CROSS_TENANT_REJECTED' : 'EXPIRED',
          client_scan_id: clientScanId,
          verification_method: localCheck.verificationMethod,
          mode: params.mode,
          message: localCheck.reason || 'QR verification failed offline.',
          person: null,
          punch_time: scannedAtIso,
        };
      }

      await enqueueMutation({
        module: 'attendance_qr',
        action: 'CREATE',
        endpoint: '/api/v1/attendance/qr/scan/',
        idempotencyKey: clientScanId,
        payload: requestPayload,
        tenantId: tenantId || undefined,
      });

      const localPerson = localCheck.person;
      return {
        success: Boolean(localPerson) || localCheck.verificationMethod !== 'INVALID',
        status: 'OFFLINE_QUEUED',
        client_scan_id: clientScanId,
        verification_method: localCheck.verificationMethod,
        mode: params.mode,
        direction: params.mode === 'GATE' ? params.direction : null,
        attendance_status: 'PRESENT',
        message: localPerson
          ? `Queued offline for ${localPerson.name}`
          : 'Scan queued in offline outbox',
        person: localPerson
          ? {
              entity_type: localPerson.entity_type,
              id: localPerson.id,
              identifier: localPerson.identifier,
              name: localPerson.name,
              name_i18n: localPerson.name_i18n,
              subtitle:
                localPerson.entity_type === 'STUDENT'
                  ? localPerson.class_name
                  : localPerson.designation,
              roll_number:
                localPerson.entity_type === 'STUDENT' ? localPerson.roll_number : null,
              photo_url: localPerson.photo_url,
            }
          : null,
        punch_time: scannedAtIso,
        offline_queued: true,
      };
    },
    [roster, tenantId]
  );

  return {
    roster,
    loadingRoster,
    pendingSyncCount,
    refreshRoster,
    syncPendingScans,
    submitOrQueueScan,
  };
}
