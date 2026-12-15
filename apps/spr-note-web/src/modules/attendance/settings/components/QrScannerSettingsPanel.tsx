import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  QrCodeIcon,
  RefreshIcon,
  SaveIcon,
  PlusIcon,
  ServerStackIcon,
  CheckCircleIcon,
  CloseIcon,
  BarcodeScannerIcon,
} from '@/components/ui/Icons';
import { qrHardwareScannerSettings } from '@/stores/coreStore';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import {
  attendanceTimingPolicyStore,
  DEFAULT_ATTENDANCE_TIMING_POLICY,
  type AttendanceTimingPolicy,
} from '@/stores/calendar';
import {
  fetchAttendanceDevices,
  createAttendanceDevice,
  pingAttendanceDevice,
  type BiometricDevicePayload,
} from '@/api/qrAttendance';
import { useAttendanceSettingsTranslation } from '../locales';
import type { QrScannerSettingsPanelProps } from '../types';

const DEVICE_TYPE_OPTIONS: Array<{ value: BiometricDevicePayload['device_type']; label: string }> = [
  { value: 'QR_KIOSK', label: 'QR Kiosk Terminal' },
  { value: 'USB_HID_SCANNER', label: 'USB HID / Bluetooth Reader' },
  { value: 'RFID_GATE', label: 'RFID / Turnstile Gate' },
  { value: 'ZKTECO', label: 'ZKTeco Biometric' },
  { value: 'HIKVISION', label: 'Hikvision Access Terminal' },
  { value: 'ANVIZ', label: 'Anviz Terminal' },
  { value: 'GENERIC_REST', label: 'Generic REST Gateway' },
];

/**
 * QR & Hardware Scanner Policies Panel
 * Manages tenant-isolated QR verification rules and registered kiosk/scanner devices
 * directly under Institution Settings -> Attendance Policies.
 */
export const QrScannerSettingsPanel: React.FC<QrScannerSettingsPanelProps> = ({
  activeTenantId,
}) => {
  const { showToast } = useToast() as any;
  const { t } = useAttendanceSettingsTranslation();
  const { formatDate } = useTranslation('attendanceSettings');
  const resolvedTenantKey = activeTenantId || undefined;

  const [savedPolicy, setSavedPolicy] = useState<AttendanceTimingPolicy>(() =>
    attendanceTimingPolicyStore.getPolicy(resolvedTenantKey)
  );
  const [draft, setDraft] = useState<AttendanceTimingPolicy>(() =>
    attendanceTimingPolicyStore.getPolicy(resolvedTenantKey)
  );
  const [usbHidEnabled, setUsbHidEnabled] = useState<boolean>(() =>
    qrHardwareScannerSettings.isUsbScannerEnabled(resolvedTenantKey)
  );
  const [isSaving, setIsSaving] = useState(false);

  // Registered Devices State
  const [devices, setDevices] = useState<BiometricDevicePayload[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [submittingDevice, setSubmittingDevice] = useState(false);
  const [pingingDeviceId, setPingingDeviceId] = useState<string | null>(null);

  const [newDevice, setNewDevice] = useState<{
    device_name: string;
    device_serial: string;
    device_type: BiometricDevicePayload['device_type'];
    location: string;
    device_ip: string;
  }>({
    device_name: '',
    device_serial: '',
    device_type: 'QR_KIOSK',
    location: '',
    device_ip: '',
  });

  const loadDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const list = await fetchAttendanceDevices();
      setDevices(Array.isArray(list) ? list : []);
    } catch {
      setDevices([]);
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const localCached = attendanceTimingPolicyStore.getPolicy(resolvedTenantKey);
    setSavedPolicy(localCached);
    setDraft(localCached);

    attendanceTimingPolicyStore.fetchRemotePolicy(resolvedTenantKey).then((policy) => {
      if (!mounted) return;
      setSavedPolicy(policy);
      setDraft(policy);
    });

    loadDevices();

    const handleUpdated = () => {
      const latest = attendanceTimingPolicyStore.getPolicy(resolvedTenantKey);
      setSavedPolicy(latest);
      setDraft(latest);
    };
    const handleTenantChanged = () => {
      handleUpdated();
      loadDevices();
    };

    window.addEventListener('spr_attendance_timing_policy_updated', handleUpdated);
    window.addEventListener('spr_tenant_changed', handleTenantChanged);
    const handleUsbUpdated = () => {
      setUsbHidEnabled(qrHardwareScannerSettings.isUsbScannerEnabled(resolvedTenantKey));
    };
    window.addEventListener('spr_qr_usb_scanner_updated', handleUsbUpdated);
    return () => {
      mounted = false;
      window.removeEventListener('spr_attendance_timing_policy_updated', handleUpdated);
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
      window.removeEventListener('spr_qr_usb_scanner_updated', handleUsbUpdated);
    };
  }, [resolvedTenantKey, loadDevices]);

  const hasChanges = useMemo(() => {
    return (
      Number(draft.qr_cooldown_seconds ?? 60) !== Number(savedPolicy.qr_cooldown_seconds ?? 60) ||
      Number(draft.qr_dynamic_ttl_seconds ?? 60) !==
        Number(savedPolicy.qr_dynamic_ttl_seconds ?? 60) ||
      Boolean(draft.qr_allow_plain_id_fallback ?? true) !==
        Boolean(savedPolicy.qr_allow_plain_id_fallback ?? true) ||
      Boolean(draft.qr_gate_auto_toggle_direction ?? true) !==
        Boolean(savedPolicy.qr_gate_auto_toggle_direction ?? true)
    );
  }, [draft, savedPolicy]);

  const isDefaultConfig = useMemo(() => {
    return (
      Number(draft.qr_cooldown_seconds ?? 60) ===
        DEFAULT_ATTENDANCE_TIMING_POLICY.qr_cooldown_seconds &&
      Number(draft.qr_dynamic_ttl_seconds ?? 60) ===
        DEFAULT_ATTENDANCE_TIMING_POLICY.qr_dynamic_ttl_seconds &&
      Boolean(draft.qr_allow_plain_id_fallback ?? true) ===
        DEFAULT_ATTENDANCE_TIMING_POLICY.qr_allow_plain_id_fallback &&
      Boolean(draft.qr_gate_auto_toggle_direction ?? true) ===
        DEFAULT_ATTENDANCE_TIMING_POLICY.qr_gate_auto_toggle_direction
    );
  }, [draft]);

  const handleReset = () => {
    setDraft((prev) => ({
      ...prev,
      qr_cooldown_seconds: DEFAULT_ATTENDANCE_TIMING_POLICY.qr_cooldown_seconds,
      qr_dynamic_ttl_seconds: DEFAULT_ATTENDANCE_TIMING_POLICY.qr_dynamic_ttl_seconds,
      qr_allow_plain_id_fallback: DEFAULT_ATTENDANCE_TIMING_POLICY.qr_allow_plain_id_fallback,
      qr_gate_auto_toggle_direction:
        DEFAULT_ATTENDANCE_TIMING_POLICY.qr_gate_auto_toggle_direction,
    }));
  };

  const handleSave = async () => {
    if (!activeTenantId) return;
    setIsSaving(true);
    try {
      const updated = await attendanceTimingPolicyStore.saveRemotePolicy(activeTenantId, {
        qr_cooldown_seconds: Math.max(0, Number(draft.qr_cooldown_seconds ?? 60)),
        qr_dynamic_ttl_seconds: Math.max(15, Number(draft.qr_dynamic_ttl_seconds ?? 60)),
        qr_allow_plain_id_fallback: Boolean(draft.qr_allow_plain_id_fallback ?? true),
        qr_gate_auto_toggle_direction: Boolean(draft.qr_gate_auto_toggle_direction ?? true),
      });
      setSavedPolicy(updated);
      setDraft(updated);
      showToast(t('qrSettingsSavedToast', 'QR & scanner policies saved and synced!'), 'success');
    } catch {
      showToast(t('saveErrorToast', 'Failed to save attendance policy settings.'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDevice.device_name.trim() || !newDevice.device_serial.trim()) {
      showToast(
        t('deviceValidationError', 'Device name and serial number are required.'),
        'error'
      );
      return;
    }

    setSubmittingDevice(true);
    try {
      await createAttendanceDevice({
        device_name: newDevice.device_name.trim(),
        device_serial: newDevice.device_serial.trim(),
        device_type: newDevice.device_type,
        location: newDevice.location.trim() || undefined,
        device_ip: newDevice.device_ip.trim() || null,
        is_active: true,
      });
      setNewDevice({
        device_name: '',
        device_serial: '',
        device_type: 'QR_KIOSK',
        location: '',
        device_ip: '',
      });
      setShowAddForm(false);
      showToast(t('deviceRegisteredToast', 'Scanner device registered successfully!'), 'success');
      await loadDevices();
    } catch {
      showToast(t('saveErrorToast', 'Failed to save attendance policy settings.'), 'error');
    } finally {
      setSubmittingDevice(false);
    }
  };

  const handlePingDevice = async (deviceId?: string) => {
    if (!deviceId) return;
    setPingingDeviceId(deviceId);
    try {
      await pingAttendanceDevice(deviceId);
      showToast(t('devicePingSuccessToast', 'Device heartbeat recorded!'), 'success');
      await loadDevices();
    } catch {
      showToast(t('saveErrorToast', 'Failed to save attendance policy settings.'), 'error');
    } finally {
      setPingingDeviceId(null);
    }
  };

  return (
    <div className="@container w-full space-y-5 pb-4 animate-fade-in text-start">
      {/* Overview Header Card */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-col @[580px]:flex-row @[580px]:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <QrCodeIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary tracking-tight">
              {t('sectionQrSettingsTitle', 'QR & Scanner Policies')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                'sectionQrSettingsDesc',
                'Configure QR anti-bounce cooldowns, dynamic badge TTL, plain ID fallback, and registered hardware scanners.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end shrink-0">
          {!isDefaultConfig && (
            <CustomButton type="button" variant="sub" size="sm" onClick={handleReset}>
              {t('resetDefaults', 'Reset Defaults')}
            </CustomButton>
          )}
          {hasChanges && (
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={RefreshIcon}
              onClick={() => setDraft(savedPolicy)}
            >
              {t('cancel', 'Cancel')}
            </CustomButton>
          )}
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={SaveIcon}
            loading={isSaving}
            disabled={!hasChanges || isSaving}
            onClick={handleSave}
          >
            {isSaving ? t('saving', 'Saving...') : t('saveChanges', 'Save Changes')}
          </CustomButton>
        </div>
      </div>

      {/* QR Verification & Scanner Rules */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="space-y-1">
          <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
            <QrCodeIcon className="w-4 h-4 theme-accent shrink-0" />
            <span>{t('qrPolicySectionTitle', 'QR & Hardware Scanner Policies')}</span>
          </h4>
          <p className="text-[11px] theme-text-secondary">
            {t(
              'qrPolicySectionDesc',
              'Configure anti-bounce cooldowns, plain ID fallback, dynamic badge expiry, and gate direction behavior'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl theme-bg-sub border-0">
            <CustomInput
              type="number"
              label={t('qrCooldownLabel', 'Duplicate Scan Cooldown (Seconds)')}
              value={String(draft.qr_cooldown_seconds ?? 60)}
              onChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  qr_cooldown_seconds: Math.max(0, Math.min(3600, Number(val || 0))),
                }))
              }
              variant="default"
              size="sm"
              fullWidth
            />
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-sub border-0">
            <CustomInput
              type="number"
              label={t('qrDynamicTtlLabel', 'Dynamic Rotating QR Validity (Seconds)')}
              value={String(draft.qr_dynamic_ttl_seconds ?? 60)}
              onChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  qr_dynamic_ttl_seconds: Math.max(15, Math.min(600, Number(val || 60))),
                }))
              }
              variant="default"
              size="sm"
              fullWidth
            />
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-sub border-0 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-bold theme-text-primary">
                {t('qrAllowPlainIdLabel', 'Allow Plain ID / Barcode Card Fallback')}
              </div>
              <p className="text-[11px] theme-text-secondary">
                {t(
                  'qrAllowPlainIdDesc',
                  'Accept standard printed roll/ID barcodes alongside HMAC-signed QR badges.'
                )}
              </p>
            </div>
            <CustomCheckbox
              checked={Boolean(draft.qr_allow_plain_id_fallback ?? true)}
              onChange={(checked) =>
                setDraft((prev) => ({ ...prev, qr_allow_plain_id_fallback: checked }))
              }
            />
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-sub border-0 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-bold theme-text-primary">
                {t('qrAutoToggleDirectionLabel', 'Auto-Toggle Campus Gate Entry / Exit')}
              </div>
              <p className="text-[11px] theme-text-secondary">
                {t(
                  'qrAutoToggleDirectionDesc',
                  'Automatically alternate campus ENTRY and EXIT based on last recorded punch.'
                )}
              </p>
            </div>
            <CustomCheckbox
              checked={Boolean(draft.qr_gate_auto_toggle_direction ?? true)}
              onChange={(checked) =>
                setDraft((prev) => ({ ...prev, qr_gate_auto_toggle_direction: checked }))
              }
            />
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-sub border-0 flex items-center justify-between gap-3 @[560px]:col-span-2">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-bold theme-text-primary flex items-center gap-1.5">
                <BarcodeScannerIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span>
                  {t('qrUsbHidEnabledLabel', 'USB HID / Bluetooth Scanner Auto-Listen')}
                </span>
              </div>
              <p className="text-[11px] theme-text-secondary">
                {t(
                  'qrUsbHidEnabledDesc',
                  'Automatically capture rapid barcode/QR bursts from connected USB or Bluetooth scanners inside attendance screens.'
                )}
              </p>
            </div>
            <CustomCheckbox
              checked={usbHidEnabled}
              onChange={(checked) => {
                setUsbHidEnabled(checked);
                qrHardwareScannerSettings.setUsbScannerEnabled(resolvedTenantKey, checked);
              }}
            />
          </div>
        </div>
      </div>

      {/* Registered Hardware Scanners & Gateways */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
              <ServerStackIcon className="w-4 h-4 theme-accent shrink-0" />
              <span>{t('registeredDevicesTitle', 'Registered Scanners & Biometric Gateways')}</span>
            </h4>
            <p className="text-[11px] theme-text-secondary">
              {t(
                'registeredDevicesDesc',
                'Manage USB HID readers, QR kiosks, and campus gate terminals authorized to push attendance scans.'
              )}
            </p>
          </div>

          <CustomButton
            type="button"
            variant={showAddForm ? 'sub' : 'secondary'}
            size="sm"
            icon={showAddForm ? CloseIcon : PlusIcon}
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            {showAddForm
              ? t('cancelAddDevice', 'Close')
              : t('addDeviceButton', 'Add Device')}
          </CustomButton>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleRegisterDevice}
            className="p-4 rounded-2xl theme-bg-app border-0 space-y-4 animate-fade-in"
          >
            <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3">
              <CustomInput
                label={t('deviceNameLabel', 'Device Name')}
                required
                placeholder="Main Gate Kiosk #1"
                value={newDevice.device_name}
                onChange={(val) =>
                  setNewDevice((prev) => ({ ...prev, device_name: String(val ?? '') }))
                }
                size="sm"
                fullWidth
              />
              <CustomInput
                label={t('deviceSerialLabel', 'Serial / Hardware ID')}
                required
                placeholder="KIOSK-DS-001"
                value={newDevice.device_serial}
                onChange={(val) =>
                  setNewDevice((prev) => ({ ...prev, device_serial: String(val ?? '') }))
                }
                size="sm"
                fullWidth
              />
              <CustomSelect
                label={t('deviceTypeLabel', 'Hardware Type')}
                value={newDevice.device_type}
                onChange={(val) =>
                  setNewDevice((prev) => ({
                    ...prev,
                    device_type: (val || 'QR_KIOSK') as BiometricDevicePayload['device_type'],
                  }))
                }
                options={DEVICE_TYPE_OPTIONS}
              />
              <CustomInput
                label={t('deviceLocationLabel', 'Gate / Room Location')}
                placeholder="Main Entrance Gate"
                value={newDevice.location}
                onChange={(val) =>
                  setNewDevice((prev) => ({ ...prev, location: String(val ?? '') }))
                }
                size="sm"
                fullWidth
              />
              <CustomInput
                label={t('deviceIpLabel', 'Local IP (Optional)')}
                placeholder="192.168.1.50"
                value={newDevice.device_ip}
                onChange={(val) =>
                  setNewDevice((prev) => ({ ...prev, device_ip: String(val ?? '') }))
                }
                size="sm"
                fullWidth
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <CustomButton
                type="submit"
                variant="primary"
                size="sm"
                loading={submittingDevice}
              >
                {t('registerDeviceSubmit', 'Register Device')}
              </CustomButton>
            </div>
          </form>
        )}

        {loadingDevices ? (
          <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="h-20 rounded-2xl theme-bg-sub border-0 animate-pulse"
              />
            ))}
          </div>
        ) : devices.length === 0 ? (
          <EmptyState
            icon={ServerStackIcon}
            title={t('emptyDevicesTitle', 'No Hardware Scanners Registered')}
            description={t(
              'emptyDevicesDesc',
              'Device camera and browser USB HID readers work automatically. Register dedicated kiosk terminals or biometric gateways here for audit tracking.'
            )}
            variant="sub"
            size="sm"
          />
        ) : (
          <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
            {devices.map((device) => {
              const typeMeta = DEVICE_TYPE_OPTIONS.find((opt) => opt.value === device.device_type);
              return (
                <div
                  key={device.id || device.device_serial}
                  className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold theme-text-primary truncate">
                        {device.device_name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border-0 ${
                          device.is_active !== false
                            ? 'theme-bg-accent-soft theme-accent'
                            : 'theme-bg-sub theme-text-secondary'
                        }`}
                      >
                        <CheckCircleIcon className="w-3 h-3" />
                        {device.is_active !== false
                          ? t('deviceOnlineStatus', 'Online')
                          : t('deviceInactiveStatus', 'Inactive')}
                      </span>
                    </div>
                    <div className="text-[11px] theme-text-secondary flex items-center gap-2 flex-wrap">
                      <span className="font-mono">{device.device_serial}</span>
                      <span>•</span>
                      <span>{typeMeta?.label || device.device_type}</span>
                      {device.location && (
                        <>
                          <span>•</span>
                          <span>{device.location}</span>
                        </>
                      )}
                    </div>
                    {device.last_heartbeat && (
                      <div className="text-[10px] theme-text-muted">
                        {formatDate(device.last_heartbeat, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </div>
                    )}
                  </div>

                  {device.id && (
                    <CustomButton
                      type="button"
                      variant="sub"
                      size="xs"
                      loading={pingingDeviceId === device.id}
                      onClick={() => handlePingDevice(device.id)}
                    >
                      {t('pingDeviceButton', 'Test Ping')}
                    </CustomButton>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default QrScannerSettingsPanel;
