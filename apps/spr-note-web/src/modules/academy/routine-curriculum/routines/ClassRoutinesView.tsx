import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  CalendarIcon,
  SparklesIcon,
  ClockIcon,
  TeacherIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import { useToast } from '@/context/ToastContext';
import { curriculumStore } from '@/utils/localStore';
import classTimetableGenerator from '../auto-populate/classTimetableGenerator';

export interface ClassRoutineEntry {
  id: string;
  classId: string;
  sectionId?: string;
  day: string;
  periodId: string;
  periodNumber: number;
  bookId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
}

export interface ClassRoutinesViewProps {
  activeTenantId: string;
  classes: any[];
  sections: any[];
  teachers: any[];
  periodSlots: any[];
}

const WORKING_DAYS = [
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
];

function resolveRoutineStorageKey(tenantId: string): string {
  return `spr_class_routines_${tenantId || 'default'}_v1`;
}

export default function ClassRoutinesView({
  activeTenantId,
  classes = [],
  sections = [],
  teachers = [],
  periodSlots = [],
}: ClassRoutinesViewProps) {
  const { showToast } = useToast();

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('ALL');
  const [entries, setEntries] = useState<ClassRoutineEntry[]>(() => {
    try {
      const raw = localStorage.getItem(resolveRoutineStorageKey(activeTenantId));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [books, setBooks] = useState<any[]>(() => curriculumStore.getItems(activeTenantId) || []);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(String(classes[0].id));
    }
  }, [classes, selectedClassId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(resolveRoutineStorageKey(activeTenantId));
      setEntries(raw ? JSON.parse(raw) : []);
    } catch {
      setEntries([]);
    }
    setBooks(curriculumStore.getItems(activeTenantId) || []);

    const handleCurriculumUpdate = () => {
      setBooks(curriculumStore.getItems(activeTenantId) || []);
    };
    window.addEventListener('spr_curriculum_updated', handleCurriculumUpdate);
    return () => window.removeEventListener('spr_curriculum_updated', handleCurriculumUpdate);
  }, [activeTenantId]);

  const persistEntries = useCallback(
    (next: ClassRoutineEntry[]) => {
      setEntries(next);
      try {
        localStorage.setItem(resolveRoutineStorageKey(activeTenantId), JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    },
    [activeTenantId]
  );

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: c.name || c.class_name || `Class ${c.id}`,
      })),
    [classes]
  );

  const filteredSections = useMemo(
    () =>
      sections.filter(
        (s) => !selectedClassId || String(s.class_id || s.academic_class || s.class) === selectedClassId
      ),
    [sections, selectedClassId]
  );

  const sectionOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Sections (Master)' },
      ...filteredSections.map((s) => ({
        value: String(s.id),
        label: s.name || s.section_name || `Section ${s.id}`,
      })),
    ],
    [filteredSections]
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

  const teachingSlots = useMemo(() => {
    const active = periodSlots.filter((s) => !s.is_break && s.period_type !== 'BREAK');
    const source = active.length > 0 ? active : periodSlots;
    return [...source].sort((a, b) => Number(a.sort_order || a.order || 0) - Number(b.sort_order || b.order || 0));
  }, [periodSlots]);

  const bookOptions = useMemo(
    () => [
      { value: '', label: '— Unassigned —' },
      ...(classBooks.length > 0 ? classBooks : books).map((b) => ({
        value: String(b.id),
        label: b.name || b.title || b.book_name || 'Subject',
      })),
    ],
    [classBooks, books]
  );

  const teacherOptions = useMemo(
    () => [
      { value: '', label: '— Teacher —' },
      ...teachers.map((t) => ({
        value: String(t.id),
        label:
          t.full_name ||
          t.name ||
          `${t.first_name || ''} ${t.last_name || ''}`.trim() ||
          t.username ||
          `Staff #${t.id}`,
      })),
    ],
    [teachers]
  );

  const getCellEntry = (day: string, slot: any, slotIndex: number): ClassRoutineEntry | undefined => {
    return entries.find(
      (e) =>
        e.classId === selectedClassId &&
        (e.sectionId || 'ALL') === selectedSectionId &&
        e.day === day &&
        (String(e.periodId) === String(slot.id) || e.periodNumber === slotIndex + 1)
    );
  };

  const handleAssignCell = (
    day: string,
    slot: any,
    slotIndex: number,
    patch: { bookId?: string; teacherId?: string }
  ) => {
    if (!selectedClassId) return;
    const existing = getCellEntry(day, slot, slotIndex);
    const nextBookId = patch.bookId !== undefined ? patch.bookId : existing?.bookId || '';
    const nextTeacherId = patch.teacherId !== undefined ? patch.teacherId : existing?.teacherId || '';
    const matchedBook = books.find((b) => String(b.id) === String(nextBookId));
    const matchedTeacher = teacherOptions.find((t) => t.value === String(nextTeacherId));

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
      id: existing?.id || `rt_${selectedClassId}_${selectedSectionId}_${day}_${slot.id || slotIndex}`,
      classId: selectedClassId,
      sectionId: selectedSectionId,
      day,
      periodId: String(slot.id || slotIndex + 1),
      periodNumber: slotIndex + 1,
      bookId: nextBookId,
      subjectName: matchedBook?.name || matchedBook?.title || '',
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
        workingDays: WORKING_DAYS,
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
    showToast('Weekly class routine generated from Curriculum & Period Slots!', 'success');
  };

  const handleClearRoutine = () => {
    const remaining = entries.filter(
      (e) => !(e.classId === selectedClassId && (e.sectionId || 'ALL') === selectedSectionId)
    );
    persistEntries(remaining);
    showToast('Cleared routine for selected class.', 'info');
  };

  const hasSetupPrereqs = teachingSlots.length > 0 && classes.length > 0;

  return (
    <div className="space-y-4 @container">
      {/* Toolbar */}
      <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-col @[720px]:flex-row @[720px]:items-center justify-between gap-3">
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3 flex-1 max-w-xl">
          <CustomSelect
            label="Target Class"
            value={selectedClassId}
            onChange={(val: any) => {
              setSelectedClassId(String(val || ''));
              setSelectedSectionId('ALL');
            }}
            options={classOptions}
            placeholder="Select Class..."
          />
          <CustomSelect
            label="Section Scope"
            value={selectedSectionId}
            onChange={(val: any) => setSelectedSectionId(String(val || 'ALL'))}
            options={sectionOptions}
          />
        </div>

        <div className="flex items-center gap-2 self-end @[720px]:self-center shrink-0">
          <CustomButton
            type="button"
            variant="sub"
            size="sm"
            icon={TrashIcon}
            onClick={handleClearRoutine}
            disabled={!selectedClassId}
          >
            Clear
          </CustomButton>
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={SparklesIcon}
            onClick={handleAutoPopulate}
            disabled={!hasSetupPrereqs}
          >
            Auto-Populate Routine
          </CustomButton>
        </div>
      </div>

      {/* Timetable Grid */}
      {!hasSetupPrereqs ? (
        <div className="p-8 rounded-3xl theme-bg-surface border-0 shadow-xs">
          <EmptyState
            icon={CalendarIcon}
            title="Prerequisites Required for Class Routine"
            description="Configure at least one Academic Class, Curriculum Subject/Book, and Daily Period Slot to build your weekly class timetable."
          />
        </div>
      ) : (
        <div className="p-4 sm:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs overflow-x-auto">
          <table className="w-full min-w-[780px] border-separate border-spacing-2 text-left">
            <thead>
              <tr>
                <th className="p-2.5 text-xs font-bold uppercase tracking-wider theme-text-secondary w-28">
                  Day
                </th>
                {teachingSlots.map((slot, idx) => (
                  <th
                    key={slot.id || idx}
                    className="p-2.5 rounded-xl theme-bg-app text-xs font-bold theme-text-primary min-w-[165px]"
                  >
                    <div className="truncate">{slot.period_name || `Period ${idx + 1}`}</div>
                    {(slot.start_time || slot.end_time) && (
                      <div className="text-[10px] font-mono theme-text-secondary flex items-center gap-1 mt-0.5">
                        <ClockIcon className="w-3 h-3 shrink-0" />
                        <span>
                          {slot.start_time?.slice(0, 5) || '--'} - {slot.end_time?.slice(0, 5) || '--'}
                        </span>
                      </div>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {WORKING_DAYS.map((day) => (
                <tr key={day}>
                  <td className="p-2.5 rounded-xl theme-bg-app align-top">
                    <span className="text-xs font-bold theme-text-primary">{day}</span>
                  </td>
                  {teachingSlots.map((slot, idx) => {
                    const cell = getCellEntry(day, slot, idx);
                    return (
                      <td
                        key={`${day}_${slot.id || idx}`}
                        className={`p-2 rounded-2xl align-top transition-colors ${
                          cell?.bookId
                            ? 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/15'
                            : 'theme-bg-app'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <CustomSelect
                            value={cell?.bookId || ''}
                            onChange={(val: any) =>
                              handleAssignCell(day, slot, idx, { bookId: String(val || '') })
                            }
                            options={bookOptions}
                            placeholder="Subject..."
                          />
                          <div className="flex items-center gap-1">
                            <TeacherIcon className="w-3 h-3 theme-text-secondary shrink-0" />
                            <CustomSelect
                              value={cell?.teacherId || ''}
                              onChange={(val: any) =>
                                handleAssignCell(day, slot, idx, { teacherId: String(val || '') })
                              }
                              options={teacherOptions}
                              placeholder="Teacher..."
                            />
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
