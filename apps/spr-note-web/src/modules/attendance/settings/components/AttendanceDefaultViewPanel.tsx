import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarIcon,
  CheckIcon,
  RefreshIcon,
  SaveIcon,
  ChecklistIcon,
  ShieldCheckIcon,
  QrCodeIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useTranslation } from '@/i18n';
import {
  attendanceTimingPolicyStore,
  DEFAULT_ATTENDANCE_TIMING_POLICY,
  type AttendanceTimingPolicy,
} from '@/stores/calendar';
import { ATTENDANCE_DATE_RANGE_PRESETS } from '@/utils/attendanceDateRanges';
import { useAttendanceSettingsTranslation } from '../locales';
import type { AttendanceDefaultViewPanelProps } from '../types';

const ROLL_CALL_MODES = [
  {
    code: 'DAILY_SINGLE',
    titleKey: 'modeDailySingle',
    defaultTitle: 'Single Daily Roll Call',
    descKey: 'modeDailySingleDesc',
    defaultDesc: 'One consolidated daily attendance status per date.',
  },
  {
    code: 'MULTI_SESSION',
    titleKey: 'modeMultiSession',
    defaultTitle: 'Multi-Session Attendance',
    descKey: 'modeMultiSessionDesc',
    defaultDesc: 'Supports distinct morning, afternoon, or shift roll calls.',
  },
  {
    code: 'PERIOD_WISE',
    titleKey: 'modePeriodWise',
    defaultTitle: 'Period-by-Period Roll Call',
    descKey: 'modePeriodWiseDesc',
    defaultDesc: 'Granular subject and class period level attendance tracking.',
  },
] as const;

/**
 * Default Register View & Automation Panel
 * Controls the institutional default date window across all Attendance registers,
 * roll-call capture mode, and holiday/notification automation rules.
 */
export const AttendanceDefaultViewPanel: React.FC<AttendanceDefaultViewPanelProps> = ({
  activeTenantId: propTenantId,
}) => {
  const { activeTenantId: contextTenantId } = useTenant() as any;
  const activeTenantId = propTenantId !== undefined ? propTenantId : contextTenantId;
  const { showToast } = useToast() as any;
  const { t } = useAttendanceSettingsTranslation();
  const { t: tCommon } = useTranslation('common');

  const [savedPolicy, setSavedPolicy] = useState<AttendanceTimingPolicy>(() =>
    attendanceTimingPolicyStore.getPolicy(activeTenantId)
  );
  const [draft, setDraft] = useState<AttendanceTimingPolicy>(() =>
    attendanceTimingPolicyStore.getPolicy(activeTenantId)
  );
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    const syncFromStore = (custom?: AttendanceTimingPolicy) => {
      const next = custom || attendanceTimingPolicyStore.getPolicy(activeTenantId);
      setSavedPolicy(next);
      setDraft(next);
    };
    syncFromStore();

    let mounted = true;
    attendanceTimingPolicyStore.fetchRemotePolicy(activeTenantId).then((res) => {
      if (mounted && res) syncFromStore(res);
    });

    const handleUpdated = (e: any) => syncFromStore(e?.detail);
    const handleTenantChanged = () => syncFromStore();

    window.addEventListener('spr_attendance_timing_policy_updated', handleUpdated);
    window.addEventListener('spr_tenant_changed', handleTenantChanged);
    return () => {
      mounted = false;
      window.removeEventListener('spr_attendance_timing_policy_updated', handleUpdated);
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
    };
  }, [activeTenantId]);

  const hasChanges = useMemo(() => {
    return (
      draft.default_date_range_view !== savedPolicy.default_date_range_view ||
      draft.default_mode !== savedPolicy.default_mode ||
      Boolean(draft.auto_excuse_holidays) !== Boolean(savedPolicy.auto_excuse_holidays) ||
      Boolean(draft.auto_notify_absent) !== Boolean(savedPolicy.auto_notify_absent) ||
      Number(draft.qr_cooldown_seconds ?? 60) !== Number(savedPolicy.qr_cooldown_seconds ?? 60) ||
      Number(draft.qr_dynamic_ttl_seconds ?? 60) !== Number(savedPolicy.qr_dynamic_ttl_seconds ?? 60) ||
      Boolean(draft.qr_allow_plain_id_fallback ?? true) !== Boolean(savedPolicy.qr_allow_plain_id_fallback ?? true) ||
      Boolean(draft.qr_gate_auto_toggle_direction ?? true) !== Boolean(savedPolicy.qr_gate_auto_toggle_direction ?? true)
    );
  }, [draft, savedPolicy]);

  const isDefaultConfig = useMemo(() => {
    return (
      (draft.default_date_range_view || 'full_month') ===
        DEFAULT_ATTENDANCE_TIMING_POLICY.default_date_range_view &&
      (draft.default_mode || 'DAILY_SINGLE') === DEFAULT_ATTENDANCE_TIMING_POLICY.default_mode &&
      Boolean(draft.auto_excuse_holidays) ===
        Boolean(DEFAULT_ATTENDANCE_TIMING_POLICY.auto_excuse_holidays) &&
      Boolean(draft.auto_notify_absent) ===
        Boolean(DEFAULT_ATTENDANCE_TIMING_POLICY.auto_notify_absent) &&
      Number(draft.qr_cooldown_seconds ?? 60) === DEFAULT_ATTENDANCE_TIMING_POLICY.qr_cooldown_seconds &&
      Number(draft.qr_dynamic_ttl_seconds ?? 60) === DEFAULT_ATTENDANCE_TIMING_POLICY.qr_dynamic_ttl_seconds &&
      Boolean(draft.qr_allow_plain_id_fallback ?? true) === DEFAULT_ATTENDANCE_TIMING_POLICY.qr_allow_plain_id_fallback &&
      Boolean(draft.qr_gate_auto_toggle_direction ?? true) === DEFAULT_ATTENDANCE_TIMING_POLICY.qr_gate_auto_toggle_direction
    );
  }, [draft]);

  const activePresetMeta = useMemo(() => {
    return (
      ATTENDANCE_DATE_RANGE_PRESETS.find(
        (p) => p.key === (draft.default_date_range_view || 'full_month')
      ) || ATTENDANCE_DATE_RANGE_PRESETS[0]
    );
  }, [draft.default_date_range_view]);

  const handleReset = () => {
    setDraft((prev) => ({
      ...prev,
      default_date_range_view: DEFAULT_ATTENDANCE_TIMING_POLICY.default_date_range_view,
      default_mode: DEFAULT_ATTENDANCE_TIMING_POLICY.default_mode,
      auto_excuse_holidays: DEFAULT_ATTENDANCE_TIMING_POLICY.auto_excuse_holidays,
      auto_notify_absent: DEFAULT_ATTENDANCE_TIMING_POLICY.auto_notify_absent,
      qr_cooldown_seconds: DEFAULT_ATTENDANCE_TIMING_POLICY.qr_cooldown_seconds,
      qr_dynamic_ttl_seconds: DEFAULT_ATTENDANCE_TIMING_POLICY.qr_dynamic_ttl_seconds,
      qr_allow_plain_id_fallback: DEFAULT_ATTENDANCE_TIMING_POLICY.qr_allow_plain_id_fallback,
      qr_gate_auto_toggle_direction: DEFAULT_ATTENDANCE_TIMING_POLICY.qr_gate_auto_toggle_direction,
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updated = await attendanceTimingPolicyStore.saveRemotePolicy(activeTenantId, {
        default_date_range_view: draft.default_date_range_view,
        default_mode: draft.default_mode,
        auto_excuse_holidays: Boolean(draft.auto_excuse_holidays),
        auto_notify_absent: Boolean(draft.auto_notify_absent),
        qr_cooldown_seconds: Math.max(0, Number(draft.qr_cooldown_seconds ?? 60)),
        qr_dynamic_ttl_seconds: Math.max(15, Number(draft.qr_dynamic_ttl_seconds ?? 60)),
        qr_allow_plain_id_fallback: Boolean(draft.qr_allow_plain_id_fallback ?? true),
        qr_gate_auto_toggle_direction: Boolean(draft.qr_gate_auto_toggle_direction ?? true),
      });
      setSavedPolicy(updated);
      setDraft(updated);
      showToast(
        t('defaultViewSavedToast', 'Default register view and general policies saved!'),
        'success'
      );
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
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary tracking-tight">
              {t('sectionDefaultViewTitle', 'Register View & Defaults')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                'sectionDefaultViewDesc',
                'Configure the default date range loaded in attendance sheets, roll-call mode, and automation.'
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

      {/* Default Register Date Range Picker Matrix */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex flex-col @[560px]:flex-row @[560px]:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
              <span>{t('defaultDateRangeCardTitle', 'Default Attendance Register View')}</span>
            </h4>
            <p className="text-xs theme-text-secondary leading-relaxed">
              {t(
                'defaultDateRangeCardSubtitle',
                'Choose which date window opens automatically across Class, Residential, Staff, and Teacher attendance registers.'
              )}
            </p>
          </div>

          {/* Live Stepper Label Preview */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl theme-bg-app border-0 shrink-0 self-start @[560px]:self-auto">
            <span className="text-[11px] font-medium theme-text-secondary">
              {t('stepperPreviewLabel', 'FilterBox Button Preview')}:
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl theme-bg-accent-soft theme-accent text-xs font-semibold">
              <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{tCommon(activePresetMeta.stepperLabelKey, activePresetMeta.defaultStepperLabel)}</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[780px]:grid-cols-3 gap-3">
          {ATTENDANCE_DATE_RANGE_PRESETS.map((preset) => {
            const isSelected = (draft.default_date_range_view || 'full_month') === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    default_date_range_view: preset.key,
                  }))
                }
                className={`p-4 rounded-2xl border-0 ring-0 transition cursor-pointer text-start flex items-start justify-between gap-3 shadow-xs ${
                  isSelected
                    ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                    : 'theme-bg-app hover:theme-bg-elevated/40'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-xs @[520px]:text-sm font-bold theme-text-primary">
                    {t(preset.labelKey, preset.defaultLabel)}
                  </div>
                  <p className="text-[11px] theme-text-secondary leading-relaxed">
                    {t(preset.descKey, preset.defaultDesc)}
                  </p>
                </div>

                {isSelected && (
                  <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0 mt-0.5">
                    <CheckIcon className="w-3 h-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Default Institutional Roll-Call Mode */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="space-y-0.5">
          <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
            <ChecklistIcon className="w-4 h-4 theme-accent shrink-0" />
            <span>{t('defaultRollCallModeTitle', 'Default Institutional Roll-Call Mode')}</span>
          </h4>
          <p className="text-xs theme-text-secondary">
            {t(
              'defaultRollCallModeSubtitle',
              'Defines the primary attendance capture granularity for institutional defaults.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-3">
          {ROLL_CALL_MODES.map((modeItem) => {
            const isSelected = (draft.default_mode || 'DAILY_SINGLE') === modeItem.code;
            return (
              <button
                key={modeItem.code}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    default_mode: modeItem.code,
                  }))
                }
                className={`p-4 rounded-2xl border-0 ring-0 transition cursor-pointer text-start flex items-start justify-between gap-3 shadow-xs ${
                  isSelected
                    ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                    : 'theme-bg-app hover:theme-bg-elevated/40'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-xs @[520px]:text-sm font-bold theme-text-primary">
                    {t(modeItem.titleKey, modeItem.defaultTitle)}
                  </div>
                  <p className="text-[11px] theme-text-secondary leading-relaxed">
                    {t(modeItem.descKey, modeItem.defaultDesc)}
                  </p>
                </div>

                {isSelected && (
                  <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0 mt-0.5">
                    <CheckIcon className="w-3 h-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Calendar & Absence Automation Toggles */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3.5">
        <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
          <ShieldCheckIcon className="w-4 h-4 theme-accent shrink-0" />
          <span>{t('automationCardTitle', 'Calendar & Absence Automation')}</span>
        </h4>

        <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl theme-bg-app/75 border-0 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-bold theme-text-primary">
                {t('autoExcuseHolidaysTitle', 'Auto-Excuse Weekends & Holidays')}
              </div>
              <p className="text-[11px] theme-text-secondary leading-relaxed">
                {t(
                  'autoExcuseHolidaysDesc',
                  'Automatically mark scheduled institutional holidays and weekends as non-working dates on registers.'
                )}
              </p>
            </div>
            <CustomCheckbox
              checked={Boolean(draft.auto_excuse_holidays)}
              onChange={(checked) =>
                setDraft((prev) => ({ ...prev, auto_excuse_holidays: checked }))
              }
            />
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-app/75 border-0 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-bold theme-text-primary">
                {t('autoNotifyAbsentTitle', 'Auto-Notify Guardians on Absence')}
              </div>
              <p className="text-[11px] theme-text-secondary leading-relaxed">
                {t(
                  'autoNotifyAbsentDesc',
                  'Trigger automated SMS or app alerts when unexcused student absences are finalized.'
                )}
              </p>
            </div>
            <CustomCheckbox
              checked={Boolean(draft.auto_notify_absent)}
              onChange={(checked) =>
                setDraft((prev) => ({ ...prev, auto_notify_absent: checked }))
              }
            />
          </div>
        </div>
      </div>

      {/* Enterprise QR & Hardware Scanner Policies */}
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
          <div className="p-3.5 rounded-2xl theme-bg-sub border-0 space-y-2">
            <label className="block text-xs font-bold theme-text-primary">
              {t('qrCooldownLabel', 'Duplicate Scan Cooldown (Seconds)')}
            </label>
            <input
              type="number"
              min={0}
              max={3600}
              value={draft.qr_cooldown_seconds ?? 60}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  qr_cooldown_seconds: Math.max(0, Number(e.target.value || 0)),
                }))
              }
              className="w-full h-10 px-3 rounded-xl theme-bg-surface border-0 text-xs sm:text-sm font-mono theme-text-primary focus:outline-none"
            />
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-sub border-0 space-y-2">
            <label className="block text-xs font-bold theme-text-primary">
              {t('qrDynamicTtlLabel', 'Dynamic Rotating QR Validity (Seconds)')}
            </label>
            <input
              type="number"
              min={15}
              max={600}
              value={draft.qr_dynamic_ttl_seconds ?? 60}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  qr_dynamic_ttl_seconds: Math.max(15, Number(e.target.value || 60)),
                }))
              }
              className="w-full h-10 px-3 rounded-xl theme-bg-surface border-0 text-xs sm:text-sm font-mono theme-text-primary focus:outline-none"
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
        </div>
      </div>
    </div>
  );
};

export default AttendanceDefaultViewPanel;
