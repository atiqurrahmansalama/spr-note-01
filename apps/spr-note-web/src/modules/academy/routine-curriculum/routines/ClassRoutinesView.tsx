import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  BookOpenIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  EditIcon,
  SparklesIcon,
  TeacherIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid from '@/components/ui/MetricsGrid';
import { ConfirmModal } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import {
  curriculumStore,
  getOrdinalPeriodLabel,
  periodCategoriesStore,
  periodSequencesStore,
} from '@/utils/localStore';
import { weeklyHolidaysStore } from '@/stores/calendar';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import classTimetableGenerator from '../auto-populate/classTimetableGenerator';
import {
  buildRoutineCurriculumKpiCards,
  computeCurriculumMetrics,
  computePeriodMetrics,
  computeRoutineMetrics,
  getPeriodActivityTitle,
  resolveTeacherDisplayName,
} from '../hooks';
import { useRoutineCurriculumTranslation } from '../locales';
import type { ClassRoutineEntry, PeriodSlot, SyllabusItem } from '../types';

export interface ClassRoutinesViewProps {
  activeTenantId: string;
  classes: any[];
  sections: any[];
  teachers: any[];
  periodSlots: PeriodSlot[];
  isEditMode?: boolean;
  onEditModeChange?: (nextEdit: boolean) => void;
  hideToolbarEditToggle?: boolean;
  hideMetrics?: boolean;
  isEmbedded?: boolean;
}

type DayAxisMode = 'left' | 'top';

const DEFAULT_WORKING_DAYS = [
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
];

const DAY_CODE_TO_FULL: Record<string, string> = {
  SAT: 'Saturday',
  SUN: 'Sunday',
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
};

function resolveRoutineStorageKey(tenantId: string): string {
  return `spr_class_routines_${tenantId || 'default'}_v1`;
}

function resolveAxisStorageKey(tenantId: string): string {
  return `spr_routine_day_axis_${tenantId || 'default'}_v1`;
}

function readRoutineEntries(tenantId: string): ClassRoutineEntry[] {
  try {
    const raw = localStorage.getItem(resolveRoutineStorageKey(tenantId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readDayAxisPreference(tenantId: string): DayAxisMode {
  try {
    const saved = localStorage.getItem(resolveAxisStorageKey(tenantId));
    return saved === 'top' ? 'top' : 'left';
  } catch {
    return 'left';
  }
}

export default function ClassRoutinesView({
  activeTenantId,
  classes = [],
  sections = [],
  teachers = [],
  periodSlots = [],
  isEditMode: controlledEditMode,
  onEditModeChange,
  hideToolbarEditToggle = false,
  hideMetrics = true,
  isEmbedded = true,
}: ClassRoutinesViewProps) {
  const { showToast } = useToast();
  const { t, formatNumber, language, localizeEntity } = useRoutineCurriculumTranslation();

  const [internalEditMode, setInternalEditMode] = useState<boolean>(false);
  const isEditMode = controlledEditMode !== undefined ? controlledEditMode : internalEditMode;
  const setEditMode = useCallback(
    (next: boolean) => {
      if (onEditModeChange) onEditModeChange(next);
      else setInternalEditMode(next);
    },
    [onEditModeChange]
  );

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('ALL');
  const [confirmClearOpen, setConfirmClearOpen] = useState<boolean>(false);
  const [dayAxis, setDayAxis] = useState<DayAxisMode>(() =>
    readDayAxisPreference(activeTenantId)
  );

  const [entries, setEntries] = useState<ClassRoutineEntry[]>(() =>
    readRoutineEntries(activeTenantId)
  );
  const [books, setBooks] = useState<SyllabusItem[]>(
    () => curriculumStore.getItems(activeTenantId) || []
  );

  // Immediately reset class/section selection and load tenant-scoped data when tenant switches
  useEffect(() => {
    setSelectedClassId('');
    setSelectedSectionId('ALL');
    setDayAxis(readDayAxisPreference(activeTenantId));
    setEntries(readRoutineEntries(activeTenantId));
    setBooks(curriculumStore.getItems(activeTenantId) || []);

    const handleCurriculumUpdate = () => {
      setBooks(curriculumStore.getItems(activeTenantId) || []);
    };
    const handleRoutineUpdate = () => {
      setEntries(readRoutineEntries(activeTenantId));
    };

    window.addEventListener('spr_curriculum_updated', handleCurriculumUpdate);
    window.addEventListener('spr_class_routines_updated', handleRoutineUpdate);
    return () => {
      window.removeEventListener('spr_curriculum_updated', handleCurriculumUpdate);
      window.removeEventListener('spr_class_routines_updated', handleRoutineUpdate);
    };
  }, [activeTenantId]);

  useEffect(() => {
    if (classes.length === 0) {
      if (selectedClassId) setSelectedClassId('');
      return;
    }
    const stillExists = classes.some((c) => String(c.id) === selectedClassId);
    if (!selectedClassId || !stillExists) {
      setSelectedClassId(String(classes[0].id));
      setSelectedSectionId('ALL');
    }
  }, [classes, selectedClassId]);

  const handleDayAxisChange = useCallback(
    (mode: DayAxisMode) => {
      setDayAxis(mode);
      try {
        localStorage.setItem(resolveAxisStorageKey(activeTenantId), mode);
      } catch {}
    },
    [activeTenantId]
  );

  const persistEntries = useCallback(
    (next: ClassRoutineEntry[]) => {
      setEntries(next);
      try {
        localStorage.setItem(resolveRoutineStorageKey(activeTenantId), JSON.stringify(next));
        window.dispatchEvent(
          new CustomEvent('spr_class_routines_updated', {
            detail: { tenantId: activeTenantId },
          })
        );
      } catch {
        // ignore storage errors
      }
    },
    [activeTenantId]
  );

  const workingDays = useMemo(() => {
    try {
      const codes = weeklyHolidaysStore.getWorkingDayCodes(activeTenantId, true);
      if (Array.isArray(codes) && codes.length > 0) {
        return codes.map((c: string) => DAY_CODE_TO_FULL[c] || c);
      }
    } catch {}
    return DEFAULT_WORKING_DAYS;
  }, [activeTenantId]);

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: localizeEntity(c, ['name', 'class_name'], `Class ${c.id}`),
      })),
    [classes, localizeEntity]
  );

  // Correctly match section.student_class (with legacy fallbacks)
  const filteredSections = useMemo(
    () =>
      sections.filter((s) => {
        if (!selectedClassId) return false;
        const rawCls =
          s.student_class !== undefined
            ? s.student_class
            : s.student_class_id || s.class_id || s.class;
        const clsId = rawCls
          ? typeof rawCls === 'object'
            ? String(rawCls.id || '')
            : String(rawCls)
          : '';
        return clsId === selectedClassId;
      }),
    [sections, selectedClassId]
  );

  const sectionOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allSectionsMaster', 'All Sections (Master)') },
      ...filteredSections.map((s) => ({
        value: String(s.id),
        label: localizeEntity(s, ['section_name', 'name'], `Section ${s.id}`),
      })),
    ],
    [filteredSections, localizeEntity, t]
  );

  const classBooks = useMemo(
    () =>
      books.filter(
        (b) =>
          !selectedClassId ||
          !b.classId ||
          String(b.classId) === selectedClassId ||
          String(b.academic_class || '') === selectedClassId
      ),
    [books, selectedClassId]
  );

  // Correctly filter & sort period slots using slot_type, period_order & active scope
  const teachingSlots = useMemo(() => {
    const scoped = periodSlots.filter((s) => {
      if (s.is_active === false || s.is_deleted) return false;

      const rawCls = s.student_class !== undefined ? s.student_class : s.student_class_id;
      const slotClsId = rawCls
        ? typeof rawCls === 'object'
          ? String((rawCls as any).id || '')
          : String(rawCls)
        : '';
      if (slotClsId && selectedClassId && slotClsId !== selectedClassId) return false;

      if (selectedSectionId !== 'ALL') {
        const rawSec = s.section !== undefined ? s.section : s.section_id;
        const slotSecId = rawSec
          ? typeof rawSec === 'object'
            ? String((rawSec as any).id || '')
            : String(rawSec)
          : '';
        if (slotSecId && slotSecId !== selectedSectionId) return false;
      }

      return true;
    });

    const tracked = scoped.filter((s) =>
      periodCategoriesStore.isAttendanceTrackedForSlot(activeTenantId, s)
    );
    const source = tracked.length > 0 ? tracked : scoped;

    return [...source].sort(
      (a, b) => (Number(a.period_order) || 99) - (Number(b.period_order) || 99)
    );
  }, [periodSlots, selectedClassId, selectedSectionId, activeTenantId]);

  const bookOptions = useMemo(
    () => [
      { value: '', label: t('noSubjectSelected', 'No Subject Selected') },
      ...(classBooks.length > 0 ? classBooks : books).map((b) => ({
        value: String(b.id),
        label: localizeEntity(b, ['name', 'subject'], 'Subject'),
      })),
    ],
    [classBooks, books, localizeEntity, t]
  );

  const teacherOptions = useMemo(
    () => [
      { value: '', label: t('noTeacherSelected', 'No Teacher Selected') },
      ...teachers.map((tr) => ({
        value: String(tr.user || tr.id),
        label:
          resolveTeacherDisplayName([tr], tr.user || tr.id, undefined, language) ||
          `Staff #${tr.id}`,
      })),
    ],
    [teachers, language, t]
  );

  const scopedEntries = useMemo(() => {
    return entries.filter(
      (e) => e.classId === selectedClassId && (e.sectionId || 'ALL') === selectedSectionId
    );
  }, [entries, selectedClassId, selectedSectionId]);

  const getCellEntry = useCallback(
    (day: string, slot: PeriodSlot, slotIndex: number): ClassRoutineEntry | undefined => {
      return scopedEntries.find(
        (e) =>
          e.day === day &&
          (String(e.periodId) === String(slot.id) || e.periodNumber === slotIndex + 1)
      );
    },
    [scopedEntries]
  );

  const handleAssignCell = (
    day: string,
    slot: PeriodSlot,
    slotIndex: number,
    patch: { bookId?: string; teacherId?: string }
  ) => {
    if (!selectedClassId) return;
    const existing = getCellEntry(day, slot, slotIndex);
    const nextBookId = patch.bookId !== undefined ? patch.bookId : existing?.bookId || '';
    const nextTeacherId =
      patch.teacherId !== undefined ? patch.teacherId : existing?.teacherId || '';
    const matchedBook = books.find((b) => String(b.id) === String(nextBookId));
    const matchedTeacher = teacherOptions.find((opt) => opt.value === String(nextTeacherId));

    const filtered = entries.filter(
      (e) =>
        !(
          e.classId === selectedClassId &&
          (e.sectionId || 'ALL') === selectedSectionId &&
          e.day === day &&
          (String(e.periodId) === String(slot.id) || e.periodNumber === slotIndex + 1)
        )
    );

    if (!nextBookId && !nextTeacherId) {
      persistEntries(filtered);
      return;
    }

    const updatedEntry: ClassRoutineEntry = {
      id:
        existing?.id ||
        `rt_${selectedClassId}_${selectedSectionId}_${day}_${slot.id || slotIndex}`,
      classId: selectedClassId,
      sectionId: selectedSectionId,
      day,
      periodId: String(slot.id || slotIndex + 1),
      periodNumber: slotIndex + 1,
      bookId: nextBookId,
      subjectName: nextBookId ? matchedBook?.name || matchedBook?.subject || '' : '',
      teacherId: nextTeacherId,
      teacherName: nextTeacherId ? matchedTeacher?.label || '' : '',
    };
    persistEntries([...filtered, updatedEntry]);
  };

  const handleAutoPopulate = () => {
    if (!selectedClassId) {
      showToast('Select a class first to generate a weekly routine.', 'warning');
      return;
    }
    const targetClass = classes.find((c) => String(c.id) === selectedClassId);
    const poolBooks = classBooks.length > 0 ? classBooks : books;
    if (poolBooks.length === 0) {
      showToast('Add Curriculum & Books first before auto-generating class routines.', 'warning');
      return;
    }
    if (teachingSlots.length === 0) {
      showToast('Configure Period Slots first before auto-generating class routines.', 'warning');
      return;
    }

    const sim = classTimetableGenerator.simulate(
      {
        targetClass,
        curriculumBooks: poolBooks,
        teachers,
        existingRoutines: [],
      },
      {
        periodsPerDay: teachingSlots.length,
        workingDays,
        randomize: true,
      }
    );

    const generatedRows: ClassRoutineEntry[] = (sim.items || []).map((item: any) => {
      const slot = teachingSlots[(item.periodNumber || 1) - 1];
      return {
        id: `rt_${selectedClassId}_${selectedSectionId}_${item.day}_${slot?.id || item.periodNumber}`,
        classId: selectedClassId,
        sectionId: selectedSectionId,
        day: item.day,
        periodId: String(slot?.id || item.periodNumber),
        periodNumber: item.periodNumber,
        bookId: String(item.bookId || ''),
        subjectName: item.subjectName || 'Subject',
        teacherId: String(item.teacherId || ''),
        teacherName: item.teacherName || '',
      };
    });

    const otherEntries = entries.filter(
      (e) => !(e.classId === selectedClassId && (e.sectionId || 'ALL') === selectedSectionId)
    );
    persistEntries([...otherEntries, ...generatedRows]);
    showToast(
      'Generated a fresh randomized weekly routine with subject and teacher assignments.',
      'success'
    );
  };

  const handleConfirmClearRoutine = () => {
    const remaining = entries.filter(
      (e) => !(e.classId === selectedClassId && (e.sectionId || 'ALL') === selectedSectionId)
    );
    persistEntries(remaining);
    setConfirmClearOpen(false);
    showToast('Cleared routine for selected class.', 'info');
  };

  const kpiCards = useMemo(() => {
    const routineMetrics = computeRoutineMetrics(
      scopedEntries,
      teachingSlots.length,
      workingDays.length
    );
    return buildRoutineCurriculumKpiCards(
      'routines',
      {
        curriculumMetrics: computeCurriculumMetrics([]),
        periodMetrics: computePeriodMetrics([], activeTenantId),
        routineMetrics,
      },
      t,
      formatNumber
    );
  }, [scopedEntries, teachingSlots.length, workingDays.length, activeTenantId, t, formatNumber]);

  const hasSetupPrereqs = teachingSlots.length > 0 && classes.length > 0;
  const selectedClassName =
    classes.find((c) => String(c.id) === selectedClassId)?.name || 'Class';

  const getPeriodHeaderLines = useCallback(
    (slot: PeriodSlot, idx: number) => {
      const orderNum = Number(slot.period_order) || idx + 1;
      const seqList = periodSequencesStore.getSequences(activeTenantId);
      const seqMatch = seqList.find((s) => String(s.order) === String(orderNum));
      const line1 =
        (seqMatch ? getLocalizedValue(seqMatch.name_i18n, language) || seqMatch.name : '') ||
        periodSequencesStore.getLabelForOrder(activeTenantId, orderNum) ||
        getOrdinalPeriodLabel(orderNum);
      const cats = periodCategoriesStore.getCategories(activeTenantId);
      const catMatch = cats.find((c) => c.code === slot.slot_type || c.id === slot.slot_type);
      const categoryLabel = catMatch
        ? getLocalizedValue(catMatch.name_i18n, language) || catMatch.badge || catMatch.name
        : '';
      const rawPeriodTitle = getLocalizedValue((slot as any).period_name_i18n, language) || slot.period_name;
      const line2 = getPeriodActivityTitle(rawPeriodTitle, line1, categoryLabel);
      const line3 =
        slot.start_time || slot.end_time
          ? `${slot.start_time?.slice(0, 5) || '00:00'} to ${slot.end_time?.slice(0, 5) || '00:00'}`
          : '';
      return { line1, line2, line3 };
    },
    [activeTenantId, language]
  );

  const routineMenuItems = useMemo(
    () => [
      {
        label: t('daysOnLeft', 'Days on Left (Rows)'),
        icon: CalendarIcon,
        active: dayAxis === 'left',
        rightElement: dayAxis === 'left' ? <CheckIcon className="w-3.5 h-3.5 theme-accent" /> : null,
        onClick: () => handleDayAxisChange('left'),
      },
      {
        label: t('daysOnTop', 'Days on Top (Columns)'),
        icon: CalendarIcon,
        active: dayAxis === 'top',
        rightElement: dayAxis === 'top' ? <CheckIcon className="w-3.5 h-3.5 theme-accent" /> : null,
        onClick: () => handleDayAxisChange('top'),
      },
      { divider: true },
      {
        label: t('clearRoutine', 'Clear Routine'),
        icon: TrashIcon,
        danger: true,
        disabled: !selectedClassId || scopedEntries.length === 0,
        onClick: () => setConfirmClearOpen(true),
      },
    ],
    [dayAxis, handleDayAxisChange, selectedClassId, scopedEntries.length, t]
  );

  const renderSlotCell = (day: string, slot: PeriodSlot, idx: number) => {
    const cell = getCellEntry(day, slot, idx);
    const isAssigned = Boolean(cell?.bookId || cell?.teacherId);

    return (
      <td
        key={`${day}_${slot.id || idx}`}
        className={`p-2.5 rounded-2xl align-top transition-colors border-0 ${
          isAssigned
            ? 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/15'
            : 'theme-bg-app'
        }`}
      >
        {isEditMode ? (
          <div className="space-y-1.5">
            <CustomSelect
              value={cell?.bookId || ''}
              onChange={(val: string) =>
                handleAssignCell(day, slot, idx, { bookId: String(val || '') })
              }
              options={bookOptions}
              placeholder="Select Subject..."
              size="sm"
            />
            <CustomSelect
              value={cell?.teacherId || ''}
              onChange={(val: string) =>
                handleAssignCell(day, slot, idx, { teacherId: String(val || '') })
              }
              options={teacherOptions}
              placeholder="Select Teacher..."
              size="sm"
            />
          </div>
        ) : (
          <div className="min-h-[46px] flex flex-col justify-center space-y-1">
            {isAssigned ? (
              <>
                <div className="flex items-start gap-1.5 min-w-0">
                  <BookOpenIcon className="w-3.5 h-3.5 theme-accent shrink-0 mt-0.5" />
                  <span
                    className={`text-xs font-bold leading-snug line-clamp-2 ${
                      cell?.subjectName ? 'theme-text-primary' : 'theme-text-secondary italic'
                    }`}
                  >
                    {cell?.subjectName || t('noSubjectSelected', 'No Subject Selected')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0 text-[11px] theme-text-secondary">
                  <TeacherIcon className="w-3 h-3 shrink-0 opacity-75" />
                  <span className={`truncate ${cell?.teacherName ? '' : 'italic opacity-75'}`}>
                    {cell?.teacherName || t('noTeacherAssigned', 'No Teacher Assigned')}
                  </span>
                </div>
              </>
            ) : (
              <span className="text-[11px] theme-text-muted italic">
                {t('noClassScheduled', 'No Class Scheduled')}
              </span>
            )}
          </div>
        )}
      </td>
    );
  };

  return (
    <PageContainer
      isEmbedded={isEmbedded}
      maxWidth="7xl"
      animate={!isEmbedded}
      className="@container space-y-5"
    >
      {!hideMetrics && <MetricsGrid items={kpiCards} variant="kpi" cols={4} />}

      {/* Reusable Container-Responsive FilterBox Toolbar */}
      <FilterBox
        variant="card"
        showCardWrapper={true}
        collapsible={false}
        className="!rounded-3xl p-3 @[520px]:p-4"
        primaryRow={
          <div className="flex flex-col @[760px]:flex-row @[760px]:items-end justify-between gap-3 w-full">
            <div className="grid grid-cols-2 gap-3 flex-1 max-w-xl items-end">
              <CustomSelect
                label={t('targetClass', 'Target Class')}
                value={selectedClassId}
                onChange={(val: string) => {
                  setSelectedClassId(String(val || ''));
                  setSelectedSectionId('ALL');
                }}
                options={classOptions}
                placeholder={t('selectClassPlaceholder', 'Select Class...')}
                size="md"
              />
              <CustomSelect
                label={t('sectionScope', 'Section Scope')}
                value={selectedSectionId}
                onChange={(val: string) => setSelectedSectionId(String(val || 'ALL'))}
                options={sectionOptions}
                size="md"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
              {isEditMode ? (
                <>
                  <CustomButton
                    type="button"
                    variant="sub"
                    size="sm"
                    icon={SparklesIcon}
                    onClick={handleAutoPopulate}
                    disabled={!hasSetupPrereqs}
                  >
                    {t('autoPopulate', 'Auto-Populate')}
                  </CustomButton>
                  {!hideToolbarEditToggle && (
                    <CustomButton
                      type="button"
                      variant="primary"
                      size="sm"
                      icon={CheckIcon}
                      onClick={() => setEditMode(false)}
                    >
                      {t('doneEditing', 'Done')}
                    </CustomButton>
                  )}
                </>
              ) : (
                !hideToolbarEditToggle && (
                  <CustomButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={EditIcon}
                    onClick={() => setEditMode(true)}
                    disabled={!hasSetupPrereqs}
                  >
                    {t('editRoutine', 'Edit Routine')}
                  </CustomButton>
                )
              )}

              <ActionMenu
                items={routineMenuItems}
                header={t('routineLayoutOptions', 'Routine Layout & Actions')}
                align="right"
                variant="app"
                size="sm"
                borderless={true}
                ariaLabel="Routine Layout and Actions Menu"
              />
            </div>
          </div>
        }
      />

      {/* Routine Content: Prerequisites EmptyState OR Clear/Edit Views */}
      {!hasSetupPrereqs ? (
        <EmptyState
          icon={CalendarIcon}
          iconVariant="sub"
          title={t('prerequisitesTitle', 'Prerequisites Required for Class Routine')}
          description={t(
            'prerequisitesDesc',
            'Configure at least one Academic Class and Daily Period Slot to display the weekly timetable.'
          )}
        />
      ) : (
        <>
          {/* Mode Indicator Banner in Edit View */}
          {isEditMode && (
            <div className="px-4 py-2.5 rounded-2xl bg-[var(--accent-main)]/15 border-0 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold theme-accent">
                Editing Weekly Routine for {selectedClassName}
              </span>
              <span className="theme-text-secondary">
                Changes save automatically. Click Done to switch back to Clear View.
              </span>
            </div>
          )}

          {/* Desktop / Wide Container Weekly Matrix (>= 680px) */}
          <div
            className={`hidden @[680px]:block p-3.5 @[860px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs ${
              dayAxis === 'top' ? 'overflow-x-hidden' : 'overflow-x-auto'
            }`}
          >
            {dayAxis === 'left' ? (
              <table className="w-full border-separate border-spacing-1.5 text-left">
                <thead>
                  <tr>
                    <th className="p-2 text-xs font-bold uppercase tracking-wider theme-text-secondary w-24 align-top">
                      {t('day', 'Day')}
                    </th>
                    {teachingSlots.map((slot, idx) => {
                      const { line1, line2, line3 } = getPeriodHeaderLines(slot, idx);
                      return (
                        <th
                          key={slot.id || idx}
                          className="p-2.5 rounded-2xl theme-bg-app border-0 text-left align-top min-w-[140px]"
                        >
                          <div className="space-y-1">
                            {/* Line 1: Ordinal Period Label */}
                            <div className="text-[11px] font-bold uppercase tracking-wider theme-accent truncate">
                              {line1}
                            </div>
                            {/* Line 2: Clean Period Title */}
                            {line2 && (
                              <div className="text-xs font-bold theme-text-primary leading-snug line-clamp-2">
                                {line2}
                              </div>
                            )}
                            {/* Line 3: Time Span */}
                            {line3 && (
                              <div className="text-[10px] font-mono theme-text-secondary flex items-center gap-1">
                                <ClockIcon className="w-3 h-3 shrink-0" />
                                <span>{line3}</span>
                              </div>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {workingDays.map((day) => (
                    <tr key={day}>
                      <td className="p-2.5 rounded-2xl theme-bg-app border-0 align-middle">
                        <span className="text-xs font-bold theme-text-primary">{day}</span>
                      </td>
                      {teachingSlots.map((slot, idx) => renderSlotCell(day, slot, idx))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              /* Days on Top (Columns), Period Slots on Left (Rows) — zero horizontal overflow on wide screens */
              <table className="w-full table-fixed border-separate border-spacing-1.5 text-left">
                <thead>
                  <tr>
                    <th className="p-2 text-xs font-bold uppercase tracking-wider theme-text-secondary w-36 @[920px]:w-44 align-middle">
                      {t('period', 'Period')}
                    </th>
                    {workingDays.map((day) => (
                      <th
                        key={day}
                        className="p-2 rounded-2xl theme-bg-app border-0 text-xs font-bold theme-text-primary text-left truncate"
                      >
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {teachingSlots.map((slot, idx) => {
                    const { line1, line2, line3 } = getPeriodHeaderLines(slot, idx);
                    return (
                      <tr key={slot.id || idx}>
                        <th className="p-2 rounded-2xl theme-bg-app border-0 text-left align-middle w-36 @[920px]:w-44 font-normal">
                          <div className="space-y-0.5 min-w-0">
                            {/* Line 1: Ordinal Period Label */}
                            <div className="text-[10px] font-bold uppercase tracking-wider theme-accent truncate">
                              {line1}
                            </div>
                            {/* Line 2: Clean Period Title */}
                            {line2 && (
                              <div className="text-[11px] font-bold theme-text-primary leading-snug line-clamp-2 break-words">
                                {line2}
                              </div>
                            )}
                            {/* Line 3: Time Span */}
                            {line3 && (
                              <div className="text-[10px] font-mono theme-text-secondary flex items-center gap-1 truncate">
                                <ClockIcon className="w-3 h-3 shrink-0" />
                                <span className="truncate">{line3}</span>
                              </div>
                            )}
                          </div>
                        </th>
                        {workingDays.map((day) => renderSlotCell(day, slot, idx))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Mobile / Narrow Container Day-by-Day Cards (< 680px) */}
          <div className="block @[680px]:hidden space-y-3.5">
            {workingDays.map((day) => (
              <div
                key={day}
                className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-1">
                  <span className="text-sm font-bold theme-text-primary">{day}</span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary">
                    {formatNumber(
                      teachingSlots.filter((sl, idx) => Boolean(getCellEntry(day, sl, idx)?.bookId))
                        .length
                    )}{' '}
                    / {formatNumber(teachingSlots.length)}
                  </span>
                </div>

                <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-2.5">
                  {teachingSlots.map((slot, idx) => {
                    const cell = getCellEntry(day, slot, idx);
                    const isAssigned = Boolean(cell?.bookId || cell?.teacherId);
                    const { line1, line2, line3 } = getPeriodHeaderLines(slot, idx);

                    return (
                      <div
                        key={`${day}_mob_${slot.id || idx}`}
                        className={`p-3 rounded-2xl border-0 space-y-2 ${
                          isAssigned
                            ? 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/15'
                            : 'theme-bg-app'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider theme-accent truncate">
                            {line1}
                          </div>
                          {line2 && (
                            <div className="text-xs font-bold theme-text-primary truncate">
                              {line2}
                            </div>
                          )}
                          {line3 && (
                            <div className="text-[10px] font-mono theme-text-secondary flex items-center gap-1">
                              <ClockIcon className="w-3 h-3 shrink-0" />
                              <span>{line3}</span>
                            </div>
                          )}
                        </div>

                        {isEditMode ? (
                          <div className="space-y-1.5 pt-1">
                            <CustomSelect
                              value={cell?.bookId || ''}
                              onChange={(val: string) =>
                                handleAssignCell(day, slot, idx, { bookId: String(val || '') })
                              }
                              options={bookOptions}
                              placeholder="Select Subject..."
                              size="sm"
                            />
                            <CustomSelect
                              value={cell?.teacherId || ''}
                              onChange={(val: string) =>
                                handleAssignCell(day, slot, idx, { teacherId: String(val || '') })
                              }
                              options={teacherOptions}
                              placeholder="Select Teacher..."
                              size="sm"
                            />
                          </div>
                        ) : isAssigned ? (
                          <div className="space-y-0.5 pt-0.5">
                            <div className="text-xs font-bold theme-text-primary truncate">
                              {cell?.subjectName || t('noSubjectSelected', 'No Subject Selected')}
                            </div>
                            <div className="flex items-center gap-1 text-[11px] theme-text-secondary truncate">
                              <TeacherIcon className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {cell?.teacherName || t('noTeacherAssigned', 'No Teacher Assigned')}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] theme-text-muted italic pt-0.5">
                            {t('noClassScheduled', 'No Class Scheduled')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Clear Routine Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleConfirmClearRoutine}
        title="Clear Weekly Routine"
        subtitle={`Clear scheduled slots for ${selectedClassName}`}
        icon={TrashIcon}
        confirmText="Clear Routine"
        confirmVariant="danger-solid"
        confirmIcon={TrashIcon}
        size="sm"
      >
        <p className="text-xs theme-text-secondary leading-relaxed">
          All subject and teacher assignments for the currently selected class scope will be cleared. You can re-assign manually or use Auto-Populate anytime.
        </p>
      </ConfirmModal>
    </PageContainer>
  );
}
