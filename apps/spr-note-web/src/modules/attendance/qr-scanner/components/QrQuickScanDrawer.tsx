import React, { useState, useCallback, useEffect } from 'react';
import { DrawerContainer } from '@repo/ui';
import { SegmentedSwitch, QrCodeIcon } from '@/components/ui';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { soundSettings, qrHardwareScannerSettings } from '@/stores/coreStore';
import type { QrScanChannel } from '@/api/qrAttendance';
import { useQrAttendanceTranslation } from '../locales';
import {
  useCameraQrScanner,
  useHardwareQrWedge,
  useQrOfflineSync,
  playQrFeedbackTone,
} from '../hooks';
import { CameraScannerViewport } from './CameraScannerViewport';
import { ScanLiveFeedList } from './ScanLiveFeedList';
import { IdCardQrSheetDrawer } from './IdCardQrSheetDrawer';
import type { QrFeedEntry, QrQuickScanDrawerProps } from '../types';

/**
 * Reusable Embeddable QR Check-In Drawer Body
 * Drops directly into Class Attendance, Residential Roll Call, Teacher Attendance,
 * Staff Daily Attendance, and Ad-Hoc Headcount registers via RightSidebarContext.
 */
export const QrQuickScanDrawer: React.FC<QrQuickScanDrawerProps> = ({
  mode,
  periodSlotId = null,
  sessionSlotId = null,
  headcountSessionId = null,
  classId = null,
  entityScope,
  allowedEntityIds = null,
  attendedEntityIds = null,
  totalEligibleCount = null,
  markedAttendanceCount = null,
  entityRollMap = null,
  scopeLabel = '',
  onScanProcessed,
}) => {
  const { activeTenantId } = useTenant() as any;
  const { showToast } = useToast() as any;
  const { t } = useQrAttendanceTranslation();

  const resolvedScope: 'STUDENT' | 'STAFF' | 'ALL' =
    entityScope ||
    (mode === 'STAFF'
      ? 'STAFF'
      : mode === 'CLASS' || mode === 'RESIDENTIAL' || mode === 'HEADCOUNT'
      ? 'STUDENT'
      : 'ALL');

  const [activeTab, setActiveTab] = useState<'scanner' | 'badges'>('scanner');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    soundSettings.isSoundEnabled()
  );
  const [usbHidEnabled, setUsbHidEnabled] = useState<boolean>(() =>
    qrHardwareScannerSettings.isUsbScannerEnabled(activeTenantId)
  );
  const [feed, setFeed] = useState<QrFeedEntry[]>([]);
  const [sessionScannedIds, setSessionScannedIds] = useState<string[]>([]);

  useEffect(() => {
    const onSoundChange = () => setSoundEnabled(soundSettings.isSoundEnabled());
    const onUsbChange = () =>
      setUsbHidEnabled(qrHardwareScannerSettings.isUsbScannerEnabled(activeTenantId));
    onUsbChange();
    window.addEventListener('spr_sound_settings_updated', onSoundChange);
    window.addEventListener('spr_qr_usb_scanner_updated', onUsbChange);
    window.addEventListener('spr_tenant_changed', onUsbChange);
    return () => {
      window.removeEventListener('spr_sound_settings_updated', onSoundChange);
      window.removeEventListener('spr_qr_usb_scanner_updated', onUsbChange);
      window.removeEventListener('spr_tenant_changed', onUsbChange);
    };
  }, [activeTenantId]);

  const { roster, refreshRoster, submitOrQueueScan } = useQrOfflineSync(activeTenantId);

  const handleScanCode = useCallback(
    async (rawCode: string, channel: QrScanChannel) => {
      const outcome = await submitOrQueueScan({
        rawPayload: rawCode,
        mode,
        channel,
        direction: 'AUTO',
        periodSlotId,
        sessionSlotId,
        headcountSessionId,
        classId,
        entityScope: resolvedScope,
        allowedEntityIds,
        scopeMismatchMessage: t(
          'scopeMismatchError',
          'Outside active FilterBox scope. Switch FilterBox filters to mark this person.'
        ),
      });

      if (soundEnabled) {
        if (outcome.status === 'COOLDOWN_SKIPPED') playQrFeedbackTone('cooldown');
        else if (outcome.success) playQrFeedbackTone('success');
        else playQrFeedbackTone('error');
      }

      if (!outcome.success) {
        showToast(outcome.message, 'error');
      }

      if (
        outcome.success &&
        (outcome.status === 'MARKED' || outcome.status === 'OFFLINE_QUEUED') &&
        outcome.person?.id
      ) {
        const pid = String(outcome.person.id);
        setSessionScannedIds((prev) => (prev.includes(pid) ? prev : [...prev, pid]));
      }

      setFeed((prev) =>
        [
          {
            ...outcome,
            local_key: `${outcome.client_scan_id}-${Date.now()}`,
            scan_channel: channel,
            raw_preview: rawCode,
          },
          ...prev,
        ].slice(0, 25)
      );

      onScanProcessed?.(outcome);
    },
    [
      submitOrQueueScan,
      mode,
      periodSlotId,
      sessionSlotId,
      headcountSessionId,
      classId,
      resolvedScope,
      allowedEntityIds,
      soundEnabled,
      showToast,
      onScanProcessed,
      t,
    ]
  );

  const camera = useCameraQrScanner({
    onDetect: (code) => handleScanCode(code, 'CAMERA'),
    debounceMs: 3500,
    autoStart: activeTab === 'scanner',
  });

  useHardwareQrWedge({
    enabled: activeTab === 'scanner' && usbHidEnabled,
    onScan: (code) => handleScanCode(code, 'USB_HID'),
  });

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="@container space-y-4">
        <SegmentedSwitch<'scanner' | 'badges'>
          size="sm"
          fullWidth
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: 'scanner',
              label: t('scannerTab', 'Scanner'),
              icon: QrCodeIcon,
            },
            {
              value: 'badges',
              label: t('idBadges', 'ID Card Badges'),
            },
          ]}
        />

        {activeTab === 'scanner' ? (
          <>
            <CameraScannerViewport
              videoRef={camera.videoRef}
              isScanning={camera.isScanning}
              cameraError={camera.cameraError}
              engineLabel={camera.engineLabel}
              torchSupported={camera.torchSupported}
              torchActive={camera.torchActive}
              onStartCamera={() => camera.startCamera()}
              onStopCamera={() => camera.stopCamera()}
              onSwitchCamera={() => camera.toggleFacingMode()}
              onToggleTorch={() => camera.toggleTorch()}
              onManualOrHardwareSubmit={(code, channel) => handleScanCode(code, channel)}
              t={t}
              compact={true}
            />

            <ScanLiveFeedList
              entries={feed}
              onClear={() => setFeed([])}
              t={t}
              compact={true}
              markedCount={(() => {
                if (attendedEntityIds) {
                  const uniqueAttended = new Set<string>([
                    ...attendedEntityIds.map(String),
                    ...sessionScannedIds,
                  ]);
                  if (allowedEntityIds && allowedEntityIds.length > 0) {
                    const allowedSet = new Set(allowedEntityIds.map(String));
                    let count = 0;
                    uniqueAttended.forEach((id) => {
                      if (allowedSet.has(id)) count += 1;
                    });
                    return count;
                  }
                  return uniqueAttended.size;
                }
                if (markedAttendanceCount != null) {
                  return markedAttendanceCount;
                }
                return sessionScannedIds.length;
              })()}
              totalCount={
                totalEligibleCount != null
                  ? totalEligibleCount
                  : allowedEntityIds
                  ? allowedEntityIds.length
                  : null
              }
            />
          </>
        ) : (
          <IdCardQrSheetDrawer
            roster={roster}
            onRosterRefresh={refreshRoster}
            t={t}
            defaultTab={resolvedScope === 'STAFF' ? 'STAFF' : 'STUDENT'}
            entityScope={resolvedScope}
            allowedEntityIds={allowedEntityIds}
            entityRollMap={entityRollMap}
            scopeLabel={scopeLabel}
            embedded={true}
          />
        )}
      </div>
    </DrawerContainer>
  );
};
