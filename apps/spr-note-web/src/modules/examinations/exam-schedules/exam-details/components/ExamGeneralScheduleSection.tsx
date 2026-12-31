import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomInput from '../../../../../components/ui/custom-input';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import { DrawerSection } from '../../../../../components/layout';
import {
  CalendarIcon,
  DocumentTextIcon,
  SparklesIcon,
} from '../../../../../components/ui/Icons';
import { useRightSidebar } from '../../../../../context/RightSidebarContext';
import { useExamSchedulesTranslation } from '../../../locales';
import {
  countDateSpanDays,
  generateDateRange,
} from '../../utils/examScheduleUtils';
import { ExamGeneralScheduleSectionProps } from '../types';
import ExamShiftsAndDatesFields from './ExamShiftsAndDatesFields';

/**
 * ExamGeneralScheduleSection
 * Step 1 organized into three distinct borderless sections:
 * 1. Examination Details (Name, Code, Academic Year, Term, Grading Policy)
 * 2. Examination Shifts & Dates (Date Ranges, Shifts, Day-by-Day Schedule & Study Gaps)
 * 3. Description & Instructions
 */
export default function ExamGeneralScheduleSection({
  name = '',
  onNameChange,
  code = '',
  onCodeChange,
  onAutoGenerateCode,
  academicYearOptions = [],
  academicYearId = '',
  onAcademicYearChange,
  semesterOptions = [],
  semesterId = '',
  onSemesterChange,
  gradingSystemOptions = [],
  gradingSystemId = '',
  onGradingSystemChange,
  startDate = '',
  endDate = '',
  onExamDateRangeSelect,
  prepStartDate = '',
  prepEndDate = '',
  onPrepDateRangeSelect,
  weekendDayIndexes = [],
  shifts = [],
  onAddShift,
  onRemoveShift,
  onShiftChange,
  scheduleDays = [],
  onScheduleDaysChange,
  description = '',
  onDescriptionChange,
  errors,
}: ExamGeneralScheduleSectionProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const navigate = useNavigate();
  const { closeDrawer } = useRightSidebar();

  const totalDays = useMemo(() => countDateSpanDays(startDate, endDate), [startDate, endDate]);
  const allDates = useMemo(() => generateDateRange(startDate, endDate), [startDate, endDate]);

  const scheduleStats = useMemo(() => {
    const gapSet = new Set(
      (scheduleDays || [])
        .filter((d) => d.type === 'PREPARATION_GAP' || d.type === 'EXAM_BREAK')
        .map((d) => d.date)
    );
    let examSlots = 0;
    let gaps = 0;
    allDates.forEach((dt) => {
      if (gapSet.has(dt)) {
        gaps += 1;
      } else {
        const entry = (scheduleDays || []).find((d) => d.date === dt);
        const count =
          typeof entry?.shiftCount === 'number'
            ? Math.max(1, Math.min(entry.shiftCount, Math.max(1, shifts.length)))
            : entry?.type === 'DUAL_EXAM'
            ? Math.min(2, Math.max(1, shifts.length))
            : 1;
        examSlots += count;
      }
    });
    return { examSlots, gaps };
  }, [allDates, scheduleDays, shifts.length]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Live Schedule Overview Strip */}
      <div className="grid grid-cols-2 @[440px]:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs text-start">
          <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
            {t('examFormScheduleStripDays', 'Duration')}
          </div>
          <div className="text-sm font-bold theme-text-primary mt-0.5 font-mono">
            {t('examFormDurationDays', '{days} days', {
              days: formatNumber(totalDays, { useGrouping: false }),
            })}
          </div>
        </div>
        <div className="p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs text-start">
          <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
            {t('examFormScheduleStripShifts', 'Shifts')}
          </div>
          <div className="text-sm font-bold theme-text-primary mt-0.5 font-mono">
            {formatNumber(shifts.length, { useGrouping: false })}
          </div>
        </div>
        <div className="p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs text-start">
          <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
            {t('examFormScheduleStripExams', 'Exam Slots')}
          </div>
          <div className="text-sm font-bold theme-accent mt-0.5 font-mono">
            {formatNumber(scheduleStats.examSlots, { useGrouping: false })}
          </div>
        </div>
        <div className="p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs text-start">
          <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
            {t('examFormScheduleStripGaps', 'Study Gaps')}
          </div>
          <div className="text-sm font-bold theme-text-primary mt-0.5 font-mono">
            {formatNumber(scheduleStats.gaps, { useGrouping: false })}
          </div>
        </div>
      </div>

      {/* Section 1: Examination Details */}
      <DrawerSection
        icon={DocumentTextIcon}
        title={t('examFormSectionInfo', 'Examination Details')}
        className="!pt-0"
      >
        <div className="space-y-3.5">
          {/* Full-width multi-language exam name */}
          <CustomInput
            label={t('examFormNameLabel', 'Exam Name')}
            placeholder={t('examFormNamePlaceholder', 'e.g. Annual Final Examination 2026')}
            value={name}
            onChange={onNameChange}
            error={errors?.name}
            required
            multiLanguage={true}
          />

          {/* Exam Code & Grading Policy */}
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5 items-end">
            <CustomInput
              label={t('examFormCodeLabel', 'Exam Code')}
              placeholder={t('examFormCodePlaceholder', 'Auto-generated if left blank')}
              value={code}
              error={errors?.code}
              onChange={(val: string) =>
                onCodeChange(String(val || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '_'))
              }
              headerAction={
                onAutoGenerateCode ? (
                  <button
                    type="button"
                    onClick={onAutoGenerateCode}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold theme-accent hover:underline cursor-pointer border-0 bg-transparent"
                  >
                    <SparklesIcon className="w-3 h-3" />
                    <span>{t('examFormCodeAutoBtn', 'Generate')}</span>
                  </button>
                ) : undefined
              }
            />
            <CustomSelect
              label={t('examFormGradingPolicyLabel', 'Grading Policy')}
              options={gradingSystemOptions}
              value={gradingSystemId}
              onChange={onGradingSystemChange}
              onActionClick={() => {
                closeDrawer();
                navigate('/institution-settings/grading-policies');
              }}
              actionLabel={t('examFormManageGradingPolicies', 'Manage Policies')}
              actionTitle={t(
                'examFormManageGradingPoliciesTitle',
                'Open Grading Policies & GPA Scales in Institution Settings'
              )}
              required
            />
          </div>

          {/* Academic Year & Examination Term */}
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <CustomSelect
              label={t('academicYear', 'Academic Year')}
              options={academicYearOptions}
              value={academicYearId}
              onChange={onAcademicYearChange}
              error={errors?.academicYearId}
              required
            />
            <CustomSelect
              label={t('examFormTermLabel', 'Examination Term')}
              options={semesterOptions}
              value={semesterId}
              onChange={onSemesterChange}
              required
            />
          </div>
        </div>
      </DrawerSection>

      {/* Section 2: Examination Shifts & Dates */}
      <DrawerSection
        icon={CalendarIcon}
        title={t('examFormSectionShiftsDates', 'Examination Shifts & Dates')}
      >
        <ExamShiftsAndDatesFields
          startDate={startDate}
          endDate={endDate}
          onExamDateRangeSelect={onExamDateRangeSelect}
          prepStartDate={prepStartDate}
          prepEndDate={prepEndDate}
          onPrepDateRangeSelect={onPrepDateRangeSelect}
          weekendDayIndexes={weekendDayIndexes}
          shifts={shifts}
          onAddShift={onAddShift}
          onRemoveShift={onRemoveShift}
          onShiftChange={onShiftChange}
          scheduleDays={scheduleDays}
          onScheduleDaysChange={onScheduleDaysChange}
          dateError={errors?.startDate}
          prepDateError={errors?.prepDate}
          defaultShiftsExpanded={false}
          defaultScheduleExpanded={false}
        />
      </DrawerSection>

      {/* Section 3: Description & Instructions */}
      <DrawerSection
        icon={DocumentTextIcon}
        title={t('examFormDescriptionTitle', 'Description & Instructions')}
      >
        <CustomInput
          type="textarea"
          rows={3}
          placeholder={t(
            'examFormDescriptionPlaceholder',
            'Optional instructions or remarks for this examination...'
          )}
          value={description}
          onChange={onDescriptionChange}
        />
      </DrawerSection>
    </div>
  );
}
