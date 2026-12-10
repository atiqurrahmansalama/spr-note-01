import React, { useState, useEffect, useMemo } from 'react';
import {
  ClockIcon,
  TimerIcon,
  EditIcon,
  RefreshIcon,
  UndoIcon,
  SaveIcon,
  HistoryIcon,
  ShieldCheckIcon,
  ChevronIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { CustomTimePicker } from '@repo/ui';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import {
  attendanceTimingPolicyStore,
  DEFAULT_ATTENDANCE_TIMING_POLICY,
  type AttendanceTimingPolicy,
} from '@/stores/calendarStore';
import { timeStringToMinutes } from '@/utils/attendanceTimingEngine';
import { useAttendanceSettingsTranslation } from '../locales';
import TimingWindowTimelineBar from './TimingWindowTimelineBar';
import type { AttendanceTimingPoliciesPanelProps, TimingWindowSegment } from '../types';

/**
 * Attendance Timing Policies Panel
 * Container-responsive, zero-border design with live window visualizers,
 * chronological validation, 4-language RTL support, and historical version viewer.
 */
export const AttendanceTimingPoliciesPanel: React.FC<AttendanceTimingPoliciesPanelProps> = ({
  activeTenantId: propTenantId,
}) => {
  const { activeTenantId: contextTenantId } = useTenant() as any;
  const activeTenantId = propTenantId !== undefined ? propTenantId : contextTenantId;
  const { showToast } = useToast() as any;
  const { t, formatNumber, formatDate } = useAttendanceSettingsTranslation();

  const [isEditingTiming, setIsEditingTiming] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [savedTimingPolicy, setSavedTimingPolicy] = useState<AttendanceTimingPolicy>(() =>
    attendanceTimingPolicyStore.getPolicy(activeTenantId)
  );
  const [timingPolicy, setTimingPolicy] = useState<AttendanceTimingPolicy>(() =>
    attendanceTimingPolicyStore.getPolicy(activeTenantId)
  );
  const [isSavingPolicy, setIsSavingPolicy] = useState<boolean>(false);

  useEffect(() => {
    const syncPolicy = (next?: AttendanceTimingPolicy) => {
      const resolved = next || attendanceTimingPolicyStore.getPolicy(activeTenantId);
      setTimingPolicy(resolved);
      setSavedTimingPolicy(resolved);
    };
    syncPolicy();

    let mounted = true;
    attendanceTimingPolicyStore.fetchRemotePolicy(activeTenantId).then((res) => {
      if (mounted && res) {
        syncPolicy(res);
      }
    });

    const handlePolicyUpdated = (e: any) => {
      syncPolicy(e?.detail);
    };
    const handleTenantChanged = () => {
      syncPolicy();
    };

    window.addEventListener('spr_attendance_timing_policy_updated', handlePolicyUpdated);
    window.addEventListener('spr_tenant_changed', handleTenantChanged);
    return () => {
      mounted = false;
      window.removeEventListener('spr_attendance_timing_policy_updated', handlePolicyUpdated);
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
    };
  }, [activeTenantId]);

  const hasTimingChanges = useMemo(() => {
    return JSON.stringify(timingPolicy) !== JSON.stringify(savedTimingPolicy);
  }, [timingPolicy, savedTimingPolicy]);

  const historyList = useMemo(() => {
    const raw = Array.isArray(timingPolicy.history_log) ? timingPolicy.history_log : [];
    return [...raw].reverse();
  }, [timingPolicy.history_log]);

  const classSegments: TimingWindowSegment[] = useMemo(() => {
    const lateStart = Math.max(1, Number(timingPolicy.class_late_start_minutes) || 10);
    const lateEnd = Math.max(lateStart + 1, Number(timingPolicy.class_late_end_minutes) || 25);
    const buffer = Math.max(0, Number(timingPolicy.class_end_buffer_minutes) || 15);
    const editHours = Math.max(1, Number(timingPolicy.class_teacher_edit_window_hours) || 4);

    return [
      {
        key: 'on_time',
        label: t('timelineOnTime', 'On-Time (Present)'),
        timeSpanLabel: `0â€“${formatNumber(lateStart)} ${t('unitMins', 'Mins')}`,
        tone: 'accent',
        flexWeight: Math.max(1, lateStart),
      },
      {
        key: 'late',
        label: t('timelineLateGrace', 'Late Grace Window'),
        timeSpanLabel: `${formatNumber(lateStart)}â€“${formatNumber(lateEnd)} ${t('unitMins', 'Mins')}`,
        tone: 'warning',
        flexWeight: Math.max(1, lateEnd - lateStart),
      },
      {
        key: 'buffer',
        label: t('timelineEndBuffer', 'Period End Buffer'),
        timeSpanLabel: `+${formatNumber(buffer)} ${t('unitMins', 'Mins')}`,
        tone: 'muted',
        flexWeight: Math.max(1, buffer),
      },
      {
        key: 'edit',
        label: t('timelineTeacherEdit', 'Teacher Edit Window'),
        timeSpanLabel: `+${formatNumber(editHours)} ${t('unitHours', 'Hours')}`,
        tone: 'neutral',
        flexWeight: Math.max(2, editHours * 4),
      },
    ];
  }, [timingPolicy, t, formatNumber]);

  const residentialSegments: TimingWindowSegment[] = useMemo(() => {
    const lateStart = Math.max(1, Number(timingPolicy.residential_late_start_minutes) || 15);
    const lateEnd = Math.max(lateStart + 1, Number(timingPolicy.residential_late_end_minutes) || 35);
    const buffer = Math.max(0, Number(timingPolicy.residential_end_buffer_minutes) || 45);
    const editHours = Math.max(1, Number(timingPolicy.residential_teacher_edit_window_hours) || 4);

    return [
      {
        key: 'on_time',
        label: t('timelineOnTime', 'On-Time (Present)'),
        timeSpanLabel: `0â€“${formatNumber(lateStart)} ${t('unitMins', 'Mins')}`,
        tone: 'accent',
        flexWeight: Math.max(1, lateStart),
      },
      {
        key: 'late',
        label: t('timelineLateGrace', 'Late Grace Window'),
        timeSpanLabel: `${formatNumber(lateStart)}â€“${formatNumber(lateEnd)} ${t('unitMins', 'Mins')}`,
        tone: 'warning',
        flexWeight: Math.max(1, lateEnd - lateStart),
      },
      {
        key: 'buffer',
        label: t('timelineEndBuffer', 'Period End Buffer'),
        timeSpanLabel: `${formatNumber(buffer)} ${t('unitMins', 'Mins')}`,
        tone: 'muted',
        flexWeight: Math.max(1, buffer),
      },
      {
        key: 'edit',
        label: t('timelineTeacherEdit', 'Teacher Edit Window'),
        timeSpanLabel: `+${formatNumber(editHours)} ${t('unitHours', 'Hours')}`,
        tone: 'neutral',
        flexWeight: Math.max(2, editHours * 4),
      },
    ];
  }, [timingPolicy, t, formatNumber]);

  const staffSegments: TimingWindowSegment[] = useMemo(() => {
    const startStr = timingPolicy.staff_start_time || '07:30';
    const lateStartStr = timingPolicy.staff_late_start_time || '08:15';
    const lateEndStr = timingPolicy.staff_late_end_time || '09:00';
    const endStr = timingPolicy.staff_end_time || '10:00';
    const editHours = Math.max(1, Number(timingPolicy.staff_teacher_edit_window_hours) || 2);

    const sMin = timeStringToMinutes(startStr);
    const lsMin = timeStringToMinutes(lateStartStr);
    const leMin = timeStringToMinutes(lateEndStr);
    const eMin = timeStringToMinutes(endStr);

    return [
      {
        key: 'on_time',
        label: t('timelineOnTime', 'On-Time (Present)'),
        timeSpanLabel: `${startStr}â€“${lateStartStr}`,
        tone: 'accent',
        flexWeight: Math.max(10, lsMin - sMin),
      },
      {
        key: 'late',
        label: t('timelineLateGrace', 'Late Grace Window'),
        timeSpanLabel: `${lateStartStr}â€“${lateEndStr}`,
        tone: 'warning',
        flexWeight: Math.max(10, leMin - lsMin),
      },
      {
        key: 'buffer',
        label: t('timelineEndBuffer', 'Period End Buffer'),
        timeSpanLabel: `${lateEndStr}â€“${endStr}`,
        tone: 'muted',
        flexWeight: Math.max(10, eMin - leMin),
      },
      {
        key: 'edit',
        label: t('timelineTeacherEdit', 'Teacher Edit Window'),
        timeSpanLabel: `+${formatNumber(editHours)} ${t('unitHours', 'Hours')}`,
        tone: 'neutral',
        flexWeight: Math.max(15, editHours * 20),
      },
    ];
  }, [timingPolicy, t, formatNumber]);

  const validatePolicy = (): string | null => {
    const cLateStart = Number(timingPolicy.class_late_start_minutes) || 0;
    const cLateEnd = Number(timingPolicy.class_late_end_minutes) || 0;
    if (cLateEnd <= cLateStart) {
      return t('validationClassLateRange', 'Class Late End time must be greater than Late Start time.');
    }

    const rLateStart = Number(timingPolicy.residential_late_start_minutes) || 0;
    const rLateEnd = Number(timingPolicy.residential_late_end_minutes) || 0;
    if (rLateEnd <= rLateStart) {
      return t(
        'validationResidentialLateRange',
        'Residential Late End time must be greater than Late Start time.'
      );
    }

    const sStart = timeStringToMinutes(timingPolicy.staff_start_time || '07:30');
    const sLateStart = timeStringToMinutes(timingPolicy.staff_late_start_time || '08:15');
    const sLateEnd = timeStringToMinutes(timingPolicy.staff_late_end_time || '09:00');
    const sEnd = timeStringToMinutes(timingPolicy.staff_end_time || '10:00');
    if (!(sStart < sLateStart && sLateStart < sLateEnd && sLateEnd <= sEnd)) {
      return t(
        'validationStaffTimelineOrder',
        'Staff check-in times must follow chronological order (Start < Late Start < Late End <= Check-In End).'
      );
    }

    return null;
  };

  const handleSaveTimingPolicy = async () => {
    const validationError = validatePolicy();
    if (validationError) {
      showToast(validationError, 'warning');
      return;
    }

    setIsSavingPolicy(true);
    try {
      const updated = await attendanceTimingPolicyStore.saveRemotePolicy(activeTenantId, timingPolicy);
      setSavedTimingPolicy(updated);
      setTimingPolicy(updated);
      setIsEditingTiming(false);
      showToast(
        t('timingSavedToast', 'Attendance timing policies saved and synced!'),
        'success'
      );
    } catch {
      showToast(t('saveErrorToast', 'Failed to save attendance policy settings.'), 'error');
    } finally {
      setIsSavingPolicy(false);
    }
  };

  const handleCancelTimingEdit = () => {
    setTimingPolicy(savedTimingPolicy);
    setIsEditingTiming(false);
  };

  const handleResetTimingDefaults = () => {
    setTimingPolicy((prev) => ({
      ...prev,
      class_late_start_minutes: DEFAULT_ATTENDANCE_TIMING_POLICY.class_late_start_minutes,
      class_late_end_minutes: DEFAULT_ATTENDANCE_TIMING_POLICY.class_late_end_minutes,
      class_end_buffer_minutes: DEFAULT_ATTENDANCE_TIMING_POLICY.class_end_buffer_minutes,
      class_teacher_edit_window_hours: DEFAULT_ATTENDANCE_TIMING_POLICY.class_teacher_edit_window_hours,
      class_auto_absent_on_expiry: DEFAULT_ATTENDANCE_TIMING_POLICY.class_auto_absent_on_expiry,
      residential_late_start_minutes: DEFAULT_ATTENDANCE_TIMING_POLICY.residential_late_start_minutes,
      residential_late_end_minutes: DEFAULT_ATTENDANCE_TIMING_POLICY.residential_late_end_minutes,
      residential_end_buffer_minutes: DEFAULT_ATTENDANCE_TIMING_POLICY.residential_end_buffer_minutes,
      residential_teacher_edit_window_hours:
        DEFAULT_ATTENDANCE_TIMING_POLICY.residential_teacher_edit_window_hours,
      residential_auto_absent_on_expiry:
        DEFAULT_ATTENDANCE_TIMING_POLICY.residential_auto_absent_on_expiry,
      staff_start_time: DEFAULT_ATTENDANCE_TIMING_POLICY.staff_start_time,
      staff_late_start_time: DEFAULT_ATTENDANCE_TIMING_POLICY.staff_late_start_time,
      staff_late_end_time: DEFAULT_ATTENDANCE_TIMING_POLICY.staff_late_end_time,
      staff_end_time: DEFAULT_ATTENDANCE_TIMING_POLICY.staff_end_time,
      staff_teacher_edit_window_hours: DEFAULT_ATTENDANCE_TIMING_POLICY.staff_teacher_edit_window_hours,
      staff_auto_absent_on_expiry: DEFAULT_ATTENDANCE_TIMING_POLICY.staff_auto_absent_on_expiry,
      admin_edit_window_days: DEFAULT_ATTENDANCE_TIMING_POLICY.admin_edit_window_days,
    }));
    showToast(
      t('resetConfirmInfo', 'Reset to institutional defaults. Click "Save Changes" to apply.'),
      'info'
    );
  };

  const adminWindowDays = Number(timingPolicy.admin_edit_window_days ?? 30);

  return (
    <div className="@container w-full space-y-5 pb-4 animate-fade-in text-start">
      {/* Top Overview & Action Bar */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex flex-col @[680px]:flex-row @[680px]:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <ClockIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary tracking-tight">
                  {t('sectionTimingTitle', 'Attendance Timing Policies')}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 ${
                    isEditingTiming
                      ? 'theme-bg-accent-soft theme-accent'
                      : 'theme-bg-app theme-text-secondary'
                  }`}
                >
                  {isEditingTiming
                    ? t('editingActiveBadge', 'Editing Active')
                    : t('viewModeBadge', 'View Mode')}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono theme-bg-app theme-text-secondary border-0">
                  {t('effectiveSince', 'Effective since')}:{' '}
                  {timingPolicy.effective_from
                    ? formatDate(timingPolicy.effective_from)
                    : '2026-01-01'}
                </span>
              </div>
              <p className="text-xs theme-text-secondary leading-relaxed">
                {t(
                  'sectionTimingDesc',
                  'Configure active windows, late grace thresholds, teacher edit lockouts, auto-absent triggers, and version history.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end shrink-0">
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl theme-bg-app hover:theme-bg-elevated/40 theme-text-secondary hover:theme-text-primary text-xs font-semibold border-0 transition cursor-pointer"
            >
              <HistoryIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {showHistory
                  ? t('hideHistory', 'Hide History')
                  : historyList.length > 0
                  ? t(
                      historyList.length === 1 ? 'archivedVersions' : 'archivedVersionsPlural',
                      `${historyList.length} Archived Versions`,
                      { count: formatNumber(historyList.length) }
                    )
                  : t('versionHistory', 'Version History')}
              </span>
              <ChevronIcon isOpen={showHistory} className="w-3 h-3 shrink-0" />
            </button>

            {!isEditingTiming ? (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={EditIcon}
                onClick={() => setIsEditingTiming(true)}
              >
                {t('editPolicy', 'Edit Policy')}
              </CustomButton>
            ) : (
              <>
                <CustomButton
                  type="button"
                  variant="sub"
                  size="sm"
                  icon={RefreshIcon}
                  onClick={handleResetTimingDefaults}
                >
                  {t('resetDefaults', 'Reset Defaults')}
                </CustomButton>
                <CustomButton
                  type="button"
                  variant="sub"
                  size="sm"
                  icon={UndoIcon}
                  onClick={handleCancelTimingEdit}
                >
                  {t('cancel', 'Cancel')}
                </CustomButton>
                <CustomButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={SaveIcon}
                  loading={isSavingPolicy}
                  disabled={isSavingPolicy || !hasTimingChanges}
                  onClick={handleSaveTimingPolicy}
                >
                  {isSavingPolicy
                    ? t('saving', 'Saving...')
                    : hasTimingChanges
                    ? t('saveChanges', 'Save Changes')
                    : t('saved', 'Saved')}
                </CustomButton>
              </>
            )}
          </div>
        </div>

        {/* Expandable Historical Snapshots */}
        {showHistory && (
          <div className="pt-2 border-0 animate-fade-in">
            {historyList.length === 0 ? (
              <div className="p-4 rounded-2xl theme-bg-app/75 text-xs theme-text-secondary">
                {t(
                  'noHistoryYet',
                  'No archived policy changes yet. Modifying and saving rules on a new day creates a historical snapshot automatically.'
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 @[600px]:grid-cols-2 gap-2.5">
                {historyList.map((entry, idx) => (
                  <div
                    key={entry.id || idx}
                    className="p-3.5 rounded-2xl theme-bg-app/80 border-0 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold theme-text-primary font-mono">
                        {t('snapshotActivePeriod', '{{from}} to {{to}}', {
                          from: entry.effective_from,
                          to: entry.effective_to,
                        })}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold theme-bg-surface theme-text-secondary">
                        #{formatNumber(historyList.length - idx)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[11px] theme-text-secondary font-mono">
                      <span>
                        Class: {entry.policy?.class_late_start_minutes ?? 10}/
                        {entry.policy?.class_late_end_minutes ?? 25}m
                      </span>
                      <span>â€¢</span>
                      <span>
                        Res: {entry.policy?.residential_late_start_minutes ?? 15}/
                        {entry.policy?.residential_late_end_minutes ?? 35}m
                      </span>
                      <span>â€¢</span>
                      <span>
                        Staff: {entry.policy?.staff_start_time || '07:30'}â€“
                        {entry.policy?.staff_end_time || '10:00'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Group 1: Class Period Timing Rules */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
            <ClockIcon className="w-4 h-4 theme-accent shrink-0" />
            <span>{t('classTimingTitle', 'Class Period Timing Rules')}</span>
          </h4>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold theme-bg-app theme-text-secondary border-0">
            {t('classTimingBadge', 'Period Slot Schedule')}
          </span>
        </div>

        <TimingWindowTimelineBar
          segments={classSegments}
          summaryText={t(
            'classTimingSummary',
            'On-time Present is allowed for the first {{lateStart}} mins from period start, followed by Late-only up to {{lateEnd}} mins, then {{buffer}} mins closing buffer and {{editHours}} hrs teacher edit grace.',
            {
              lateStart: formatNumber(Number(timingPolicy.class_late_start_minutes) || 10),
              lateEnd: formatNumber(Number(timingPolicy.class_late_end_minutes) || 25),
              buffer: formatNumber(Number(timingPolicy.class_end_buffer_minutes) || 15),
              editHours: formatNumber(Number(timingPolicy.class_teacher_edit_window_hours) || 4),
            }
          )}
        />

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-4 gap-3.5">
          <CustomInput
            type="number"
            min={1}
            max={120}
            label={t('lateStartAfterLabel', 'Late Time Start After')}
            unit={t('unitMins', 'Mins')}
            readOnly={!isEditingTiming}
            value={timingPolicy.class_late_start_minutes}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, class_late_start_minutes: Number(val) }))
            }
            placeholder="10"
          />

          <CustomInput
            type="number"
            min={2}
            max={180}
            label={t('lateEndAfterLabel', 'Late Time End After')}
            unit={t('unitMins', 'Mins')}
            readOnly={!isEditingTiming}
            value={timingPolicy.class_late_end_minutes}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, class_late_end_minutes: Number(val) }))
            }
            placeholder="25"
          />

          <CustomInput
            type="number"
            min={0}
            max={180}
            label={t('bufferTimeLabel', 'Buffer Time')}
            unit={t('unitMins', 'Mins')}
            readOnly={!isEditingTiming}
            value={timingPolicy.class_end_buffer_minutes}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, class_end_buffer_minutes: Number(val) }))
            }
            placeholder="15"
          />

          <CustomInput
            type="number"
            min={1}
            max={48}
            label={t('editWindowLabel', 'Edit Window')}
            unit={t('unitHours', 'Hours')}
            readOnly={!isEditingTiming}
            value={timingPolicy.class_teacher_edit_window_hours}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, class_teacher_edit_window_hours: Number(val) }))
            }
            placeholder="4"
          />
        </div>

        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl theme-bg-app/75 border-0">
          <div className="space-y-0.5 min-w-0 flex-1">
            <span className="text-xs font-bold theme-text-primary block">
              {t('classAutoAbsentTitle', 'Auto-Resolve Unrecorded Cells to Absent')}
            </span>
            <p className="text-[11px] theme-text-secondary leading-relaxed">
              {t(
                'classAutoAbsentDesc',
                'Automatically marks students as Absent when the teacher edit window expires without attendance.'
              )}
            </p>
          </div>
          <CustomCheckbox
            checked={Boolean(timingPolicy.class_auto_absent_on_expiry)}
            onChange={(checked) =>
              setTimingPolicy((prev) => ({ ...prev, class_auto_absent_on_expiry: checked }))
            }
            readOnly={!isEditingTiming}
          />
        </div>
      </div>

      {/* Group 2: Residential Checkpoint Timing Rules */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
            <TimerIcon className="w-4 h-4 theme-accent shrink-0" />
            <span>{t('residentialTimingTitle', 'Residential Checkpoint Timing Rules')}</span>
          </h4>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold theme-bg-app theme-text-secondary border-0">
            {t('residentialTimingBadge', 'Dormitory Roll Call')}
          </span>
        </div>

        <TimingWindowTimelineBar
          segments={residentialSegments}
          summaryText={t(
            'residentialTimingSummary',
            'Checkpoints allow on-time marking until {{lateStart}} mins after start, accept Late until {{lateEnd}} mins, keep active for {{buffer}} mins, and allow warden edits for {{editHours}} hrs.',
            {
              lateStart: formatNumber(Number(timingPolicy.residential_late_start_minutes) || 15),
              lateEnd: formatNumber(Number(timingPolicy.residential_late_end_minutes) || 35),
              buffer: formatNumber(Number(timingPolicy.residential_end_buffer_minutes) || 45),
              editHours: formatNumber(Number(timingPolicy.residential_teacher_edit_window_hours) || 4),
            }
          )}
        />

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-4 gap-3.5">
          <CustomInput
            type="number"
            min={1}
            max={120}
            label={t('lateStartAfterLabel', 'Late Time Start After')}
            unit={t('unitMins', 'Mins')}
            readOnly={!isEditingTiming}
            value={timingPolicy.residential_late_start_minutes}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, residential_late_start_minutes: Number(val) }))
            }
            placeholder="15"
          />

          <CustomInput
            type="number"
            min={2}
            max={180}
            label={t('lateEndAfterLabel', 'Late Time End After')}
            unit={t('unitMins', 'Mins')}
            readOnly={!isEditingTiming}
            value={timingPolicy.residential_late_end_minutes}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, residential_late_end_minutes: Number(val) }))
            }
            placeholder="35"
          />

          <CustomInput
            type="number"
            min={5}
            max={240}
            label={t('bufferTimeLabel', 'Buffer Time')}
            unit={t('unitMins', 'Mins')}
            readOnly={!isEditingTiming}
            value={timingPolicy.residential_end_buffer_minutes}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, residential_end_buffer_minutes: Number(val) }))
            }
            placeholder="45"
          />

          <CustomInput
            type="number"
            min={1}
            max={48}
            label={t('editWindowLabel', 'Edit Window')}
            unit={t('unitHours', 'Hours')}
            readOnly={!isEditingTiming}
            value={timingPolicy.residential_teacher_edit_window_hours}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({
                ...prev,
                residential_teacher_edit_window_hours: Number(val),
              }))
            }
            placeholder="4"
          />
        </div>

        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl theme-bg-app/75 border-0">
          <div className="space-y-0.5 min-w-0 flex-1">
            <span className="text-xs font-bold theme-text-primary block">
              {t('residentialAutoAbsentTitle', 'Auto-Resolve Unrecorded Checkpoint to Absent')}
            </span>
            <p className="text-[11px] theme-text-secondary leading-relaxed">
              {t(
                'residentialAutoAbsentDesc',
                'Unchecked residential students are automatically resolved as Absent once the checkpoint window closes.'
              )}
            </p>
          </div>
          <CustomCheckbox
            checked={Boolean(timingPolicy.residential_auto_absent_on_expiry)}
            onChange={(checked) =>
              setTimingPolicy((prev) => ({ ...prev, residential_auto_absent_on_expiry: checked }))
            }
            readOnly={!isEditingTiming}
          />
        </div>
      </div>

      {/* Group 3: Staff Daily Shift Timing Rules */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
            <ClockIcon className="w-4 h-4 theme-accent shrink-0" />
            <span>{t('staffTimingTitle', 'Staff Daily Shift Timing Rules')}</span>
          </h4>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold theme-bg-app theme-text-secondary border-0">
            {t('staffTimingBadge', 'Daily Employee Check-In')}
          </span>
        </div>

        <TimingWindowTimelineBar segments={staffSegments} />

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-4 gap-3.5">
          <CustomTimePicker
            label={t('staffStartTimeLabel', 'Check-In Start Time')}
            readOnly={!isEditingTiming}
            value={timingPolicy.staff_start_time || '07:30'}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, staff_start_time: val }))
            }
          />

          <CustomTimePicker
            label={t('staffLateStartLabel', 'Late Time Start')}
            readOnly={!isEditingTiming}
            value={timingPolicy.staff_late_start_time || '08:15'}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, staff_late_start_time: val }))
            }
          />

          <CustomTimePicker
            label={t('staffLateEndLabel', 'Late Time End')}
            readOnly={!isEditingTiming}
            value={timingPolicy.staff_late_end_time || '09:00'}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, staff_late_end_time: val }))
            }
          />

          <CustomTimePicker
            label={t('staffEndTimeLabel', 'Check-In End Time')}
            readOnly={!isEditingTiming}
            value={timingPolicy.staff_end_time || '10:00'}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, staff_end_time: val }))
            }
          />
        </div>

        <div className="grid grid-cols-1 @[580px]:grid-cols-2 gap-3.5 items-end">
          <CustomInput
            type="number"
            min={1}
            max={24}
            label={t('editWindowLabel', 'Edit Window')}
            unit={t('unitHours', 'Hours')}
            readOnly={!isEditingTiming}
            value={timingPolicy.staff_teacher_edit_window_hours}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, staff_teacher_edit_window_hours: Number(val) }))
            }
            placeholder="2"
            helperText={t('staffBufferHelper', 'Hours allowed after shift check-in closes for edits.')}
          />

          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl theme-bg-app/75 border-0">
            <div className="space-y-0.5 min-w-0 flex-1">
              <span className="text-xs font-bold theme-text-primary block">
                {t('staffAutoAbsentTitle', 'Auto-Mark Unrecorded Staff as Absent')}
              </span>
              <p className="text-[11px] theme-text-secondary leading-relaxed">
                {t(
                  'staffAutoAbsentDesc',
                  'After the shift check-in & edit window closes, unrecorded staff default to Absent.'
                )}
              </p>
            </div>
            <CustomCheckbox
              checked={Boolean(timingPolicy.staff_auto_absent_on_expiry)}
              onChange={(checked) =>
                setTimingPolicy((prev) => ({ ...prev, staff_auto_absent_on_expiry: checked }))
              }
              readOnly={!isEditingTiming}
            />
          </div>
        </div>
      </div>

      {/* Group 4: Universal Administrative Override Privilege */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h4 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
            <ShieldCheckIcon className="w-4 h-4 theme-accent shrink-0" />
            <span>{t('adminOverrideTitle', 'Universal Administrative Override Privilege')}</span>
          </h4>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-accent-soft theme-accent border-0">
            {t('adminOverrideBadge', 'Admins & SuperAdmins')}
          </span>
        </div>

        <p className="text-xs theme-text-secondary leading-relaxed">
          {t(
            'adminOverrideSummary',
            'Administrators retain override capability across Class, Residential, Staff Daily, and Teacher Attendance registers to record Present, Late, Absent, or Leave (On Leave) and adjust arrival times.'
          )}
        </p>

        <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3.5 items-end">
          <CustomInput
            type="number"
            min={0}
            max={3650}
            label={t('adminWindowLabel', 'Admin Historical Edit Window')}
            unit={t('unitDays', 'Days')}
            readOnly={!isEditingTiming}
            value={timingPolicy.admin_edit_window_days}
            onChange={(val: string) =>
              setTimingPolicy((prev) => ({ ...prev, admin_edit_window_days: Number(val) }))
            }
            placeholder="30"
            helperText={t(
              'adminWindowHelper',
              'Enter 30 for a 30-day historical grace period, or 0 for unlimited historical editing.'
            )}
          />

          <div className="p-3.5 rounded-2xl theme-bg-app/75 border-0 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold theme-text-secondary">
              {t('adminWindowLabel', 'Admin Historical Edit Window')}
            </span>
            <span className="px-2.5 py-1 rounded-xl theme-bg-accent-soft theme-accent text-xs font-bold font-mono">
              {adminWindowDays <= 0
                ? t('unlimitedWindowBadge', 'Unlimited History')
                : t('limitedWindowBadge', `${adminWindowDays} Days Grace`, {
                    days: formatNumber(adminWindowDays),
                  })}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AttendanceTimingPoliciesPanel;
