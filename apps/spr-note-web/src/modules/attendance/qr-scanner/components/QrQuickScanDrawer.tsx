import React, { useState, useCallback } from 'react';
import { DrawerContainer } from '@repo/ui';
import { SegmentedSwitch, QrCodeIcon } from '@/components/ui';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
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
  onScanProcessed,
}) => {
  const { activeTenantId } = useTenant() as any;
  const { showToast } = useToast() as any;
  const { t } = useQrAttendanceTranslation();

  const [activeTab, setActiveTab] = useState<'scanner' | 'badges'>('scanner');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [feed, setFeed] = useState<QrFeedEntry[]>([]);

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
      });

      if (soundEnabled) {
        if (outcome.status === 'COOLDOWN_SKIPPED') playQrFeedbackTone('cooldown');
        else if (outcome.success) playQrFeedbackTone('success');
        else playQrFeedbackTone('error');
      }

      if (!outcome.success) {
        showToast(outcome.message, 'error');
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
      soundEnabled,
      showToast,
      onScanProcessed,
    ]
  );

  const camera = useCameraQrScanner({
    onDetect: (code) => handleScanCode(code, 'CAMERA'),
    debounceMs: 3500,
    autoStart: activeTab === 'scanner',
  });

  useHardwareQrWedge({
    enabled: activeTab === 'scanner',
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
              soundEnabled={soundEnabled}
              usbListening={true}
              onStartCamera={() => camera.startCamera()}
              onStopCamera={() => camera.stopCamera()}
              onSwitchCamera={() => camera.toggleFacingMode()}
              onToggleTorch={() => camera.toggleTorch()}
              onToggleSound={() => setSoundEnabled((prev) => !prev)}
              onManualOrHardwareSubmit={(code, channel) => handleScanCode(code, channel)}
              t={t}
              compact={true}
            />

            <ScanLiveFeedList
              entries={feed}
              onClear={() => setFeed([])}
              t={t}
              compact={true}
            />
          </>
        ) : (
          <IdCardQrSheetDrawer
            roster={roster}
            onRosterRefresh={refreshRoster}
            t={t}
            defaultTab={mode === 'STAFF' ? 'STAFF' : 'STUDENT'}
            embedded={true}
          />
        )}
      </div>
    </DrawerContainer>
  );
};
