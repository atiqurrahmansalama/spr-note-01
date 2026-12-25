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
  attendanceRepository,
  enqueueMutation,
  getOutboxPendingCount,
  processUniversalOutbox,
} from '@/offline';
import type { QrRosterSnapshot } from '../types';

const ROSTER_CACHE_ID = 'qr_roster_snapshot';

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
  const [roster, setRoster] = useState<QrRosterSnapshot | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const isMountedRef = useRef(true);

  const refreshPendingCount = useCallback(() => {
    const normalizedTenant = tenantId && tenantId !== 'ALL' ? String(tenantId) : undefined;
    getOutboxPendingCount(normalizedTenant, ['attendance', 'attendance_qr', 'staff_attendance'])
      .then((count) => {
        if (isMountedRef.current) setPendingSyncCount(count);
      })
      .catch(() => {});
  }, [tenantId]);

  const refreshRoster = useCallback(async () => {
    if (!tenantId || (typeof navigator !== 'undefined' && !navigator.onLine)) return null;
    setLoadingRoster(true);
    try {
      const data = await fetchQrAttendanceRoster(tenantId);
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
      attendanceRepository
        .saveOptimistic(
          { id: ROSTER_CACHE_ID, ...snapshot },
          'UPDATE',
          '',
          { skipOutbox: true, tenantId: String(tenantId) }
        )
        .catch(() => {});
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
    if (tenantId) {
      attendanceRepository
        .get(ROSTER_CACHE_ID, { tenantId: String(tenantId) })
        .then((cached: any) => {
          if (isMountedRef.current && cached && (Array.isArray(cached.students) || Array.isArray(cached.staff))) {
            setRoster(cached as QrRosterSnapshot);
          }
        })
        .catch(() => {});
    } else {
      setRoster(null);
    }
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
      entityScope?: 'STUDENT' | 'STAFF' | 'ALL';
      allowedEntityIds?: string[] | null;
      scopeMismatchMessage?: string;
      deviceName?: string;
    }): Promise<QrScanOutcome> => {
      const clientScanId = crypto.randomUUID();
      const scannedAtIso = new Date().toISOString();

      // Pre-validate locally against cached roster & active FilterBox scope before API or outbox write
      const localCheck = resolveLocallyInRoster(params.rawPayload, roster);
      if (localCheck.crossTenantRejected || localCheck.isExpired) {
        return {
          success: false,
          status: localCheck.crossTenantRejected ? 'CROSS_TENANT_REJECTED' : 'EXPIRED',
          client_scan_id: clientScanId,
          verification_method: localCheck.verificationMethod,
          mode: params.mode,
          message: localCheck.reason || 'QR verification failed.',
          person: null,
          punch_time: scannedAtIso,
        };
      }

      if (localCheck.person) {
        const expectedScope = params.entityScope || 'ALL';
        if (expectedScope !== 'ALL' && localCheck.person.entity_type !== expectedScope) {
          return {
            success: false,
            status: 'SCOPE_MISMATCH',
            client_scan_id: clientScanId,
            verification_method: localCheck.verificationMethod,
            mode: params.mode,
            message:
              params.scopeMismatchMessage ||
              'This QR badge does not match the active attendance register.',
            person: {
              entity_type: localCheck.person.entity_type,
              id: localCheck.person.id,
              identifier: localCheck.person.identifier,
              name: localCheck.person.name,
              name_i18n: localCheck.person.name_i18n,
            },
            punch_time: scannedAtIso,
          };
        }

        if (params.allowedEntityIds) {
          const allowedSet = new Set(params.allowedEntityIds.map((x) => String(x)));
          if (!allowedSet.has(String(localCheck.person.id))) {
            return {
              success: false,
              status: 'SCOPE_MISMATCH',
              client_scan_id: clientScanId,
              verification_method: localCheck.verificationMethod,
              mode: params.mode,
              message:
                params.scopeMismatchMessage ||
                'Outside active FilterBox scope. Switch FilterBox filters to mark this person.',
              person: {
                entity_type: localCheck.person.entity_type,
                id: localCheck.person.id,
                identifier: localCheck.person.identifier,
                name: localCheck.person.name,
                name_i18n: localCheck.person.name_i18n,
              },
              punch_time: scannedAtIso,
            };
          }
        }
      }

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
        entity_scope: params.entityScope || 'ALL',
        allowed_entity_ids: params.allowedEntityIds ?? null,
        client_scan_id: clientScanId,
        scanned_at: scannedAtIso,
      };

      const isOnline = typeof navigator === 'undefined' || navigator.onLine;
      if (isOnline) {
        try {
          const resOutcome = await submitQrAttendanceScan(requestPayload);
          if (resOutcome.success && resOutcome.status === 'MARKED' && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('spr_attendance_updated', { detail: resOutcome }));
          }
          return resOutcome;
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
      if (params.allowedEntityIds && !localCheck.person) {
        return {
          success: false,
          status: 'SCOPE_MISMATCH',
          client_scan_id: clientScanId,
          verification_method: localCheck.verificationMethod,
          mode: params.mode,
          message:
            params.scopeMismatchMessage ||
            'Person not found in active offline FilterBox roster.',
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
      const queuedOutcome: QrScanOutcome = {
        success: Boolean(localPerson) || localCheck.verificationMethod !== 'INVALID',
        status: 'OFFLINE_QUEUED',
        client_scan_id: clientScanId,
        verification_method: localCheck.verificationMethod,
        mode: params.mode,
        direction: params.mode === 'GATE' ? params.direction : null,
        attendance_status: 'PRESENT',
        period_slot_id: params.periodSlotId || null,
        session_slot_id: params.sessionSlotId || null,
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
      if (queuedOutcome.success && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('spr_attendance_updated', { detail: queuedOutcome }));
      }
      return queuedOutcome;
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
