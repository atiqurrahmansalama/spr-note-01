import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { PageContainer } from '@/components/layout';
import PageHeader from '@/components/ui/PageHeader';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomButton from '@/components/ui/CustomButton';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { soundSettings, qrHardwareScannerSettings } from '@/stores/coreStore';
import { fetchWithAuth } from '@/utils/authService';
import {
  fetchQrAuditLogs,
  type QrDirection,
  type QrScanChannel,
  type QrScanMode,
} from '@/api/qrAttendance';
import { getAttendanceSlots } from '@/api/attendance';
import {
  QrCodeIcon,
  CheckCircleIcon,
  CloudIcon,
  RefreshIcon,
  BarcodeScannerIcon,
  CameraIcon,
  LockIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { useQrAttendanceTranslation } from './locales';
import {
  useCameraQrScanner,
  useHardwareQrWedge,
  useQrOfflineSync,
  playQrFeedbackTone,
} from './hooks';
import {
  CameraScannerViewport,
  QrModeSelectorBar,
  ScanLiveFeedList,
  IdCardQrSheetDrawer,
} from './components';
import type { QrFeedEntry } from './types';

function QrAttendanceHubContent(): React.JSX.Element {
  const { activeTenantId } = useTenant() as any;
  const { showToast } = useToast() as any;
  const { openRightSidebar } = useRightSidebar() as any;
  const { t, formatNumber } = useQrAttendanceTranslation();

  const [mode, setMode] = useState<QrScanMode>('GATE');
  const [direction, setDirection] = useState<QrDirection>('AUTO');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('ALL');
  const [selectedHeadcountId, setSelectedHeadcountId] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    soundSettings.isSoundEnabled()
  );
  const [usbHidEnabled, setUsbHidEnabled] = useState<boolean>(() =>
    qrHardwareScannerSettings.isUsbScannerEnabled(activeTenantId)
  );
  const [kioskMode, setKioskMode] = useState<boolean>(false);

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
  const [markedCount, setMarkedCount] = useState<number>(0);
  const [feed, setFeed] = useState<QrFeedEntry[]>([]);

  const [periodSlots, setPeriodSlots] = useState<Array<{ id: string; label: string }>>([]);
  const [sessionSlots, setSessionSlots] = useState<Array<{ id: string; label: string }>>([]);
  const [headcountSessions, setHeadcountSessions] = useState<
    Array<{ id: string; label: string }>
  >([]);

  const {
    roster,
    pendingSyncCount,
    refreshRoster,
    syncPendingScans,
    submitOrQueueScan,
  } = useQrOfflineSync(activeTenantId);

  // Load slot & headcount context lists + recent audit entries for the active tenant
  useEffect(() => {
    let active = true;
    setFeed([]);
    setMarkedCount(0);

    const loadContext = async () => {
      try {
        const [periodsRes, sessionsRes, headcountsRes, logsRes] = await Promise.allSettled([
          fetchWithAuth('/api/v1/attendance/period-slots/'),
          getAttendanceSlots({}),
          fetchWithAuth('/api/v1/attendance/adhoc-headcounts/'),
          fetchQrAuditLogs(25),
        ]);

        if (!active) return;

        if (periodsRes.status === 'fulfilled' && periodsRes.value?.ok) {
          const pData = await periodsRes.value.json();
          const pList = pData?.results || (Array.isArray(pData) ? pData : []);
          setPeriodSlots(
            pList.map((p: any) => ({
              id: String(p.id),
              label: p.period_name || p.name || `Period ${p.period_order || ''}`.trim(),
            }))
          );
        }

        if (sessionsRes.status === 'fulfilled') {
          const sData = sessionsRes.value;
          const sList = sData?.results || (Array.isArray(sData) ? sData : []);
          setSessionSlots(
            sList.map((s: any) => ({
              id: String(s.id),
              label: s.name || s.title || 'Session',
            }))
          );
        }

        if (headcountsRes.status === 'fulfilled' && headcountsRes.value?.ok) {
          const hData = await headcountsRes.value.json();
          const hList = hData?.results || (Array.isArray(hData) ? hData : []);
          setHeadcountSessions(
            hList.map((h: any) => ({
              id: String(h.id),
              label: `${h.title} (${h.total_verified || 0}/${h.total_expected || 0})`,
            }))
          );
          if (hList.length > 0 && !selectedHeadcountId) {
            setSelectedHeadcountId(String(hList[0].id));
          }
        }

        if (logsRes.status === 'fulfilled' && Array.isArray(logsRes.value)) {
          const initialFeed: QrFeedEntry[] = logsRes.value.map((log: any) => ({
            local_key: `audit-${log.id}`,
            success: Boolean(log.is_processed),
            status: log.cooldown_suppressed
              ? 'COOLDOWN_SKIPPED'
              : log.is_processed
              ? 'MARKED'
              : 'INVALID_QR',
            client_scan_id: log.client_scan_id || String(log.id),
            verification_method: log.verification_method || 'PLAIN_ID',
            mode: (log.raw_payload?.mode || 'GATE') as QrScanMode,
            direction: log.punch_type === 'CHECK_OUT' ? 'EXIT' : 'ENTRY',
            attendance_status: null,
            message: log.processing_notes || log.device_name || 'Logged punch',
            person: log.matched_student
              ? {
                  entity_type: 'STUDENT',
                  id: log.matched_student,
                  identifier: log.user_pin_or_card,
                  name: log.matched_student_name || log.user_pin_or_card,
                }
              : log.matched_staff || log.matched_teacher
              ? {
                  entity_type: 'STAFF',
                  id: log.matched_staff || log.matched_teacher,
                  identifier: log.user_pin_or_card,
                  name: log.matched_staff_name || log.matched_teacher_name || log.user_pin_or_card,
                }
              : null,
            punch_time: log.punch_timestamp,
            scan_channel: (log.scan_channel || 'HARDWARE_GATEWAY') as QrScanChannel,
            raw_preview: log.user_pin_or_card,
          }));
          setFeed(initialFeed);
          setMarkedCount(initialFeed.filter((f) => f.success && f.status === 'MARKED').length);
        }
      } catch {
        // Non-fatal initial load fallback
      }
    };

    loadContext();
    return () => {
      active = false;
    };
  }, [activeTenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleScanCode = useCallback(
    async (rawCode: string, channel: QrScanChannel) => {
      const outcome = await submitOrQueueScan({
        rawPayload: rawCode,
        mode,
        channel,
        direction,
        periodSlotId: mode === 'CLASS' && selectedSlotId !== 'ALL' ? selectedSlotId : null,
        sessionSlotId:
          mode === 'RESIDENTIAL' && selectedSlotId !== 'ALL' ? selectedSlotId : null,
        headcountSessionId: mode === 'HEADCOUNT' ? selectedHeadcountId : null,
      });

      if (soundEnabled) {
        if (outcome.status === 'COOLDOWN_SKIPPED') playQrFeedbackTone('cooldown');
        else if (outcome.success) playQrFeedbackTone('success');
        else playQrFeedbackTone('error');
      }

      if (outcome.success && (outcome.status === 'MARKED' || outcome.status === 'OFFLINE_QUEUED')) {
        setMarkedCount((c) => c + 1);
      } else if (!outcome.success) {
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
        ].slice(0, 60)
      );
    },
    [
      submitOrQueueScan,
      mode,
      direction,
      selectedSlotId,
      selectedHeadcountId,
      soundEnabled,
      showToast,
    ]
  );

  const camera = useCameraQrScanner({
    onDetect: (code) => handleScanCode(code, 'CAMERA'),
    debounceMs: 3500,
    autoStart: false,
  });

  useHardwareQrWedge({
    enabled: usbHidEnabled,
    onScan: (code) => handleScanCode(code, 'USB_HID'),
  });

  const openBadgeSheetDrawer = () => {
    openRightSidebar({
      title: t('badgeSheetTitle', 'Institutional QR ID Badges'),
      subtitle: t(
        'badgeSheetSubtitle',
        'Cryptographically signed QR badges isolated per tenant for offline & online verification'
      ),
      size: 'lg',
      content: (
        <IdCardQrSheetDrawer
          roster={roster}
          onRosterRefresh={refreshRoster}
          t={t}
        />
      ),
    });
  };

  const kpiItems: MetricItem[] = useMemo(() => {
    const totalRoster = (roster?.students.length || 0) + (roster?.staff.length || 0);
    return [
      {
        id: 'marked',
        label: t('statMarked', 'Marked Today'),
        value: formatNumber(markedCount),
        icon: CheckCircleIcon,
        color: 'emerald',
      },
      {
        id: 'roster',
        label: t('statPresentRate', 'Roster Cached'),
        value: formatNumber(totalRoster),
        icon: UsersIcon,
        color: 'accent',
      },
      {
        id: 'pending',
        label: t('statPendingSync', 'Pending Sync'),
        value: formatNumber(pendingSyncCount),
        icon: CloudIcon,
        color: pendingSyncCount > 0 ? 'amber' : 'indigo',
      },
      {
        id: 'channel',
        label: t('statChannel', 'Active Input'),
        value: camera.isScanning
          ? t('channelCamera', 'Device Camera')
          : t('channelUsbHid', 'USB / Hardware Scanner'),
        icon: camera.isScanning ? CameraIcon : BarcodeScannerIcon,
        color: 'sky',
      },
    ];
  }, [markedCount, roster, pendingSyncCount, camera.isScanning, t, formatNumber]);

  const menuItems = [
    {
      label: t('refreshRoster', 'Refresh Roster'),
      icon: RefreshIcon,
      onClick: () => {
        refreshRoster().then(() =>
          showToast(t('offlineReady', 'Offline Roster Ready'), 'success')
        );
      },
    },
    {
      label: kioskMode ? t('exitKiosk', 'Exit Kiosk') : t('kioskLock', 'Kiosk Lock'),
      icon: LockIcon,
      onClick: () => setKioskMode((prev) => !prev),
    },
  ];

  return (
    <PageContainer className={kioskMode ? 'max-w-6xl mx-auto' : undefined}>
      <div className="@container space-y-5">
        {!kioskMode ? (
          <PageHeader
            icon={QrCodeIcon}
            title={t('title', 'QR Attendance Terminal')}
            subtitle={t(
              'subtitle',
              'Unified camera and hardware scanner terminal for gate, class, residential, staff, and headcount check-ins'
            )}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {pendingSyncCount > 0 && (
                  <CustomButton
                    variant="secondary"
                    size="sm"
                    icon={CloudIcon}
                    onClick={syncPendingScans}
                  >
                    {t('syncPending', 'Sync Pending Scans')} ({formatNumber(pendingSyncCount)})
                  </CustomButton>
                )}
                <CustomButton
                  variant="primary"
                  size="sm"
                  icon={QrCodeIcon}
                  onClick={openBadgeSheetDrawer}
                >
                  {t('idBadges', 'ID Card Badges')}
                </CustomButton>
                <ActionMenu items={menuItems} />
              </div>
            }
          />
        ) : (
          <div className="rounded-2xl theme-bg-surface border-0 px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <QrCodeIcon className="w-5 h-5 theme-accent" />
              <span className="text-sm font-bold theme-text-primary">
                {t('title', 'QR Attendance Terminal')}
              </span>
            </div>
            <CustomButton
              variant="secondary"
              size="sm"
              icon={LockIcon}
              onClick={() => setKioskMode(false)}
            >
              {t('exitKiosk', 'Exit Kiosk')}
            </CustomButton>
          </div>
        )}

        {!kioskMode && (
          <MetricsGrid items={kpiItems} cols={4} variant="kpi" />
        )}

        <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
          <div className="@[920px]:col-span-5">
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
            />
          </div>

          <div className="@[920px]:col-span-7 space-y-5">
            <QrModeSelectorBar
              mode={mode}
              onModeChange={(nextMode) => {
                setMode(nextMode);
                setSelectedSlotId('ALL');
              }}
              direction={direction}
              onDirectionChange={setDirection}
              selectedSlotId={selectedSlotId}
              onSlotChange={setSelectedSlotId}
              selectedHeadcountId={selectedHeadcountId}
              onHeadcountChange={setSelectedHeadcountId}
              periodSlots={periodSlots}
              sessionSlots={sessionSlots}
              headcountSessions={headcountSessions}
              t={t}
            />

            <ScanLiveFeedList
              entries={feed}
              onClear={() => setFeed([])}
              t={t}
              markedCount={markedCount}
              totalCount={(roster?.students.length || 0) + (roster?.staff.length || 0)}
            />
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

export default function QrAttendanceHubView(): React.JSX.Element {
  return (
    <ErrorBoundary>
      <QrAttendanceHubContent />
    </ErrorBoundary>
  );
}
