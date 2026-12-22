import React, { useState, useEffect, useMemo } from 'react';
import {
  QrCodeIcon,
  RefreshIcon,
  SaveIcon,
  BarcodeScannerIcon,
} from '@/components/ui/Icons';
import { qrHardwareScannerSettings } from '@/stores/coreStore';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomInput from '@/components/ui/custom-input';
import { useToast } from '@/context/ToastContext';
import {
  attendanceTimingPolicyStore,
  DEFAULT_ATTENDANCE_TIMING_POLICY,
  type AttendanceTimingPolicy,
} from '@/stores/calendar';
import { useAttendanceSettingsTranslation } from '../locales';
import type { QrScannerSettingsPanelProps } from '../types';

/**
 * QR & Hardware Scanner Policies Panel
 * Manages tenant-isolated QR verification rules, cooldowns, and scanner listeners
 * directly under Institution Settings -> Attendance Policies.
 */
export const QrScannerSettingsPanel: React.FC<QrScannerSettingsPanelProps> = ({
  activeTenantId,
}) => {
  const { showToast } = useToast() as any;
  const { t } = useAttendanceSettingsTranslation();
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

    const handleUpdated = () => {
      const latest = attendanceTimingPolicyStore.getPolicy(resolvedTenantKey);
      setSavedPolicy(latest);
      setDraft(latest);
    };
    const handleTenantChanged = () => {
      handleUpdated();
      setUsbHidEnabled(qrHardwareScannerSettings.isUsbScannerEnabled(resolvedTenantKey));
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
  }, [resolvedTenantKey]);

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
              label={t('qrCooldownTitle', 'Duplicate Scan Cooldown')}
              suffix={t('secondsUnit', 'seconds')}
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
              label={t('qrDynamicTtlTitle', 'Dynamic Rotating QR Validity')}
              suffix={t('secondsUnit', 'seconds')}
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
    </div>
  );
};

export default QrScannerSettingsPanel;
