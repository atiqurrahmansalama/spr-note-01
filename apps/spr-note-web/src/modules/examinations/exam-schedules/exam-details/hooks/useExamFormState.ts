import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useToast } from '../../../../../context/ToastContext';
import { useExamSchedulesTranslation } from '../../../locales';
import { examStore } from '@/stores/examStore';
import { masterCalendarStore, weeklyHolidaysStore } from '@/stores/calendar';
import { readJSON, writeJSON } from '@/stores/coreStore';
import {
  getLocalizedValue,
  hasAnyLanguageContent,
  type LocalizedFieldInput,
  type LocalizedValue,
} from '@/i18n/localizedEntity';
import {
  DEFAULT_SHIFT_PRESETS,
  countDateSpanDays,
  formatLocalIsoDate,
  getShiftDurationMinutes,
  pruneScheduleDays,
  resolveWeekendDayIndexes,
} from '../../utils/examScheduleUtils';
import {
  Exam,
  ExamShift,
  ExamScheduleDay,
  DepartmentSchedule,
  ExamAssessmentComponent,
  ExamFormValidationErrors,
  ExamReviewSummary,
  PreviousExamItem,
  RankingScope,
  FailSubjectRule,
  SelectOption,
  ExamFormDrawerProps,
} from '../types';
import {
  normalizeDepartmentIdList,
  getDefaultComponents,
} from '../utils/examCardHelper';

export { DEFAULT_SHIFT_PRESETS };

/**
 * useExamFormState
 * Headless state and business logic hook for creating/editing examination sessions.
 * Manages:
 * - 3-step wizard workflow (Schedule, Classes, Evaluation)
 * - Dynamic academic year terms, shifts, and class multi-select
 * - Real-time auto-saving to localStorage and draft restoration
 * - 100% dynamic marks components and CA/previous exam weightage auto-balancing
 * - Master event calendar synchronization
 */
export default function useExamFormState({
  exam = null,
  tenantId = 'default',
  academicYears = [],
  academicYearOptions = [],
  departmentOptions = [],
  gradingSystemOptions = [],
  classOptions = [],
  onSaveSuccess,
}: ExamFormDrawerProps) {
  const { showToast } = useToast();
  const { t, formatNumber } = useExamSchedulesTranslation();

  const draftKey = `spr_exam_form_draft_${tenantId}_${exam?.id || 'new'}`;
  const isSavedRef = useRef(false);
  const hasHydratedAutoSaveRef = useRef(false);
  const hasAutoSelectedClassesRef = useRef(false);
  const savedDraft = useMemo(() => {
    return readJSON(draftKey, null);
  }, [draftKey]);

  const [step, setStep] = useState<number>(1);
  const [isDraftRestored, setIsDraftRestored] = useState<boolean>(() => Boolean(savedDraft));
  const [saving, setSaving] = useState<boolean>(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<string>(savedDraft ? 'saved' : 'idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(() =>
    savedDraft?.updatedAt
      ? new Date(savedDraft.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null
  );

  // ── Step 1: General Info & Schedule ───────────────────────────────────────
  const [name, setName] = useState<LocalizedFieldInput>(savedDraft?.name ?? exam?.name ?? '');
  const [code, setCode] = useState<string>(savedDraft?.code ?? exam?.code ?? '');

  const [academicYearId, setAcademicYearId] = useState<string>(() => {
    if (savedDraft?.academicYearId) return String(savedDraft.academicYearId);
    if (exam?.academicYearId) return String(exam.academicYearId);
    const activeY = academicYears.find((y: any) => y.isCurrent || y.is_active);
    return activeY ? String(activeY.id || activeY.academic_year) : (academicYearOptions[0]?.value || '');
  });

  const selectedYear = useMemo(() => {
    if (!academicYearId) {
      return academicYears.find((y: any) => y.isCurrent || y.is_active) || academicYears[0] || null;
    }
    const found = academicYears.find(
      (y: any) => String(y.id || y.academic_year || y.year_code) === String(academicYearId)
    );
    return found || academicYears.find((y: any) => y.isCurrent || y.is_active) || academicYears[0] || null;
  }, [academicYears, academicYearId]);

  const semesterOptions = useMemo<SelectOption[]>(() => {
    if (!selectedYear || !Array.isArray(selectedYear.terms) || selectedYear.terms.length === 0) {
      return [
        {
          value: 'annual_term',
          label: t('examFormAnnualSession', 'Full Academic Year / Annual Session'),
          term: null,
        },
      ];
    }

    return selectedYear.terms.map((term: any, idx: number) => {
      const dateRange = term.startDate && term.endDate ? ` (${term.startDate} — ${term.endDate})` : '';
      const activeSuffix = term.isCurrent ? ` ${t('examFormActiveTermSuffix', '(Active Term)')}` : '';
      return {
        value: String(term.id || `term_${idx + 1}`),
        label: `${term.name}${dateRange}${activeSuffix}`,
        term,
      };
    });
  }, [selectedYear, t]);

  const [semesterId, setSemesterId] = useState<string>(() => {
    if (savedDraft?.semesterId) return String(savedDraft.semesterId);
    if (exam?.semesterId) return String(exam.semesterId);
    const currentTerm = selectedYear?.terms?.find((t: any) => t.isCurrent);
    return currentTerm ? String(currentTerm.id) : (semesterOptions[0]?.value || 'annual_term');
  });

  const [gradingSystemId, setGradingSystemId] = useState<string>(
    savedDraft?.gradingSystemId ?? exam?.gradingSystemId ?? gradingSystemOptions[0]?.value ?? 'dars_e_nizami_standard'
  );

  const [startDate, setStartDate] = useState<string>(
    savedDraft?.startDate ?? exam?.startDate ?? formatLocalIsoDate(new Date())
  );
  const [endDate, setEndDate] = useState<string>(
    savedDraft?.endDate ?? exam?.endDate ?? formatLocalIsoDate(new Date())
  );
  const [prepStartDate, setPrepStartDate] = useState<string>(
    savedDraft?.prepStartDate ?? exam?.prepStartDate ?? ''
  );
  const [prepEndDate, setPrepEndDate] = useState<string>(
    savedDraft?.prepEndDate ?? exam?.prepEndDate ?? ''
  );
  const [scheduleDays, setScheduleDays] = useState<ExamScheduleDay[]>(
    savedDraft?.scheduleDays ?? exam?.scheduleDays ?? []
  );
  const [description, setDescription] = useState<string>(
    savedDraft?.description ?? exam?.description ?? ''
  );
  const [validationErrors, setValidationErrors] = useState<ExamFormValidationErrors>({});

  // Resolve active institution weekly holidays for schedule grid highlighting & presets
  const weekendDayIndexes = useMemo<number[]>(() => {
    try {
      const config = weeklyHolidaysStore.getHolidays(tenantId);
      return resolveWeekendDayIndexes(config?.weekendDays);
    } catch {
      return [];
    }
  }, [tenantId]);

  const handleAutoGenerateCode = () => {
    const rawTitle =
      typeof name === 'string'
        ? name
        : getLocalizedValue(name, 'en') || Object.values(name || {}).find((v) => String(v || '').trim()) || 'EXAM';
    const slug = String(rawTitle)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 18);
    const yearMatch = String(startDate || '').slice(0, 4);
    const generated = [slug || 'EXAM', yearMatch].filter(Boolean).join('_');
    setCode(generated || `EXAM_${Date.now().toString(36).toUpperCase()}`);
  };

  const [shifts, setShifts] = useState<ExamShift[]>(() => {
    if (Array.isArray(savedDraft?.shifts) && savedDraft.shifts.length > 0) {
      return savedDraft.shifts;
    }
    if (Array.isArray(exam?.shifts) && exam.shifts.length > 0) {
      return exam.shifts.map((s: any, idx: number) => ({
        id: s.id || `shift_${idx + 1}`,
        name: s.name || `Shift ${idx + 1}`,
        startTime: s.startTime || '09:00 AM',
        endTime: s.endTime || '11:00 AM',
      }));
    }
    const initial: ExamShift[] = [
      {
        id: 'shift_1',
        name: DEFAULT_SHIFT_PRESETS[0].name,
        startTime: exam?.defaultStartTime || DEFAULT_SHIFT_PRESETS[0].startTime,
        endTime: exam?.defaultEndTime || DEFAULT_SHIFT_PRESETS[0].endTime,
      },
    ];
    if (exam?.hasSecondShift || exam?.secondStartTime) {
      initial.push({
        id: 'shift_2',
        name: DEFAULT_SHIFT_PRESETS[1].name,
        startTime: exam?.secondStartTime || DEFAULT_SHIFT_PRESETS[1].startTime,
        endTime: exam?.secondEndTime || DEFAULT_SHIFT_PRESETS[1].endTime,
      });
    }
    return initial;
  });

  // Auto-sync semesterId when Academic Year changes
  useEffect(() => {
    if (semesterOptions.length > 0) {
      const exists = semesterOptions.some((opt) => String(opt.value) === String(semesterId));
      if (!exists) {
        const defaultTerm = semesterOptions.find((opt) => opt.term?.isCurrent) || semesterOptions[0];
        setSemesterId(defaultTerm.value);

        if (!exam?.id && !savedDraft && defaultTerm.term) {
          if (defaultTerm.term.startDate) setStartDate(defaultTerm.term.startDate);
          if (defaultTerm.term.endDate) setEndDate(defaultTerm.term.endDate);
        }
      }
    }
  }, [semesterOptions, semesterId, exam, savedDraft]);

  useEffect(() => {
    if (!academicYearId && academicYearOptions.length > 0) {
      setAcademicYearId(academicYearOptions[0].value);
    }
  }, [academicYearId, academicYearOptions]);

  const handleSemesterChange = (newSemId: string) => {
    setSemesterId(newSemId);
    const selectedOpt = semesterOptions.find((opt) => String(opt.value) === String(newSemId));
    if (!exam?.id && selectedOpt?.term) {
      if (selectedOpt.term.startDate) setStartDate(selectedOpt.term.startDate);
      if (selectedOpt.term.endDate) setEndDate(selectedOpt.term.endDate);
    }
  };

  const handleAddShift = () => {
    setShifts((prev) => {
      const nextIndex = prev.length;
      const preset = DEFAULT_SHIFT_PRESETS[nextIndex] || {
        name: `Shift ${nextIndex + 1}`,
        startTime: '09:00 AM',
        endTime: '11:00 AM',
      };
      return [
        ...prev,
        {
          id: `shift_${Date.now()}_${nextIndex + 1}`,
          name: preset.name || `Shift ${nextIndex + 1}`,
          startTime: preset.startTime || '09:00 AM',
          endTime: preset.endTime || '11:00 AM',
        },
      ];
    });
  };

  const handleRemoveShift = (indexToRemove: number) => {
    setShifts((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      setScheduleDays((days) => pruneScheduleDays(days, startDate, endDate, next.length));
      return next;
    });
  };

  const handleShiftChange = (index: number, field: keyof ExamShift, value: string) => {
    setShifts((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, [field]: value } : s))
    );
  };

  // ── Step 2: Departments & Classes ─────────────────────────────────────────
  const [departmentId, setDepartmentId] = useState<string | string[]>(() => {
    if (savedDraft?.departmentId !== undefined || savedDraft?.departmentIds !== undefined) {
      return normalizeDepartmentIdList(savedDraft.departmentIds ?? savedDraft.departmentId);
    }
    if (exam?.departmentId !== undefined || exam?.departmentIds !== undefined) {
      return normalizeDepartmentIdList(exam.departmentIds ?? exam.departmentId);
    }
    return ['ALL'];
  });

  const [isMultiDepartmentSchedule, setIsMultiDepartmentSchedule] = useState<boolean>(
    savedDraft?.isMultiDepartmentSchedule ?? exam?.isMultiDepartmentSchedule ?? false
  );

  const [departmentSchedules, setDepartmentSchedules] = useState<DepartmentSchedule[]>(() => {
    if (Array.isArray(savedDraft?.departmentSchedules) && savedDraft.departmentSchedules.length > 0) {
      return savedDraft.departmentSchedules;
    }
    if (Array.isArray(exam?.departmentSchedules) && exam.departmentSchedules.length > 0) {
      return exam.departmentSchedules;
    }
    return [];
  });

  // Keep global scheduleDays pruned whenever exam dates shrink or shift count changes
  useEffect(() => {
    if (!startDate || !endDate || endDate < startDate) return;
    setScheduleDays((prev) => {
      if (!prev.length) return prev;
      const pruned = pruneScheduleDays(prev, startDate, endDate, shifts.length);
      const changed =
        pruned.length !== prev.length ||
        pruned.some((d, i) => d.date !== prev[i]?.date || d.shiftCount !== prev[i]?.shiftCount);
      return changed ? pruned : prev;
    });
  }, [startDate, endDate, shifts.length]);
  // Synchronize departmentSchedules when active departments change.
  // Existing custom/enabled entries keep their settings; newly listed departments start unchecked.
  const activeDepartments = useMemo(() => {
    const deptsMap = new Map<string, { label: string; code: string }>();
    const cleanDepts = (departmentOptions || []).filter((d) => d.value && d.value !== 'ALL');
    const currentDeptList = normalizeDepartmentIdList(departmentId);
    const hasAll = currentDeptList.includes('ALL') || currentDeptList.length === 0;

    if (!hasAll) {
      cleanDepts.forEach((d) => {
        if (currentDeptList.includes(String(d.value))) {
          deptsMap.set(String(d.value), { label: d.label, code: d.code || '' });
        }
      });
    } else {
      cleanDepts.forEach((d) => {
        deptsMap.set(String(d.value), { label: d.label, code: d.code || '' });
      });
    }

    return Array.from(deptsMap.entries()).map(([value, info]) => ({
      value,
      label: info.label,
      code: info.code,
    }));
  }, [departmentOptions, departmentId]);

  // Synchronize departmentSchedules when active departments change.
  // Existing custom/enabled entries keep their settings; newly listed departments start unchecked.
  useEffect(() => {
    if (!isMultiDepartmentSchedule) return;

    setDepartmentSchedules((prev) => {
      return activeDepartments.map((dept) => {
        const existing = prev.find((p) => String(p.departmentId) === String(dept.value));
        if (existing) {
          const inferredEnabled =
            existing.enabled !== undefined
              ? Boolean(existing.enabled)
              : Boolean(
                  (existing.startDate && existing.startDate !== startDate) ||
                    (existing.endDate && existing.endDate !== endDate) ||
                    (existing.prepStartDate && existing.prepStartDate !== (prepStartDate || '')) ||
                    (existing.prepEndDate && existing.prepEndDate !== (prepEndDate || '')) ||
                    (Array.isArray(existing.shifts) && existing.shifts.length > 0) ||
                    (Array.isArray(existing.scheduleDays) && existing.scheduleDays.length > 0)
                );
          return {
            ...existing,
            departmentId: String(dept.value),
            departmentName: dept.label || existing.departmentName || 'Department',
            departmentCode: dept.code || existing.departmentCode || '',
            enabled: inferredEnabled,
            startDate: existing.startDate || startDate,
            endDate: existing.endDate || endDate,
            prepStartDate: existing.prepStartDate ?? prepStartDate ?? '',
            prepEndDate: existing.prepEndDate ?? prepEndDate ?? '',
          };
        }
        return {
          departmentId: String(dept.value),
          departmentName: dept.label || 'Department',
          departmentCode: dept.code || '',
          enabled: false,
          startDate,
          endDate,
          prepStartDate: prepStartDate || '',
          prepEndDate: prepEndDate || '',
          shifts: [],
          scheduleDays: [],
        };
      });
    });
  }, [isMultiDepartmentSchedule, activeDepartments, startDate, endDate, prepStartDate, prepEndDate]);

  const cloneShifts = (source: ExamShift[]): ExamShift[] =>
    source.map((s, idx) => ({
      id: s.id ? `${s.id}` : `shift_${idx + 1}`,
      name: s.name || `Shift ${idx + 1}`,
      startTime: s.startTime || '09:00 AM',
      endTime: s.endTime || '11:00 AM',
    }));

  const handleToggleDepartmentScheduleEnabled = (deptId: string, enabled: boolean) => {
    setDepartmentSchedules((prev) =>
      prev.map((ds) => {
        if (String(ds.departmentId) !== String(deptId)) return ds;
        if (enabled) {
          return {
            ...ds,
            enabled: true,
            startDate: ds.startDate || startDate,
            endDate: ds.endDate || endDate,
            prepStartDate: ds.prepStartDate ?? prepStartDate ?? '',
            prepEndDate: ds.prepEndDate ?? prepEndDate ?? '',
            shifts:
              Array.isArray(ds.shifts) && ds.shifts.length > 0
                ? ds.shifts
                : cloneShifts(shifts),
            scheduleDays:
              Array.isArray(ds.scheduleDays) && ds.scheduleDays.length > 0
                ? ds.scheduleDays
                : scheduleDays.map((d) => ({ ...d })),
          };
        }
        return { ...ds, enabled: false };
      })
    );
  };

  const handleUpdateDepartmentSchedule = (
    deptId: string,
    fieldOrObject: Partial<DepartmentSchedule> | string,
    value?: any
  ) => {
    setDepartmentSchedules((prev) =>
      prev.map((ds) => {
        if (String(ds.departmentId) === String(deptId)) {
          const updated: DepartmentSchedule =
            typeof fieldOrObject === 'object' && fieldOrObject !== null
              ? { ...ds, ...fieldOrObject }
              : { ...ds, [fieldOrObject as keyof DepartmentSchedule]: value };
          const maxShiftLen = Math.max(
            1,
            Array.isArray(updated.shifts) && updated.shifts.length > 0
              ? updated.shifts.length
              : shifts.length
          );
          if (Array.isArray(updated.scheduleDays) && updated.scheduleDays.length > 0) {
            updated.scheduleDays = pruneScheduleDays(
              updated.scheduleDays,
              updated.startDate || startDate,
              updated.endDate || endDate,
              maxShiftLen
            );
          }
          return updated;
        }
        return ds;
      })
    );
  };

  const handleDepartmentAddShift = (deptId: string) => {
    setDepartmentSchedules((prev) =>
      prev.map((ds) => {
        if (String(ds.departmentId) !== String(deptId)) return ds;
        const currentShifts =
          Array.isArray(ds.shifts) && ds.shifts.length > 0 ? ds.shifts : cloneShifts(shifts);
        const nextIndex = currentShifts.length;
        const preset = DEFAULT_SHIFT_PRESETS[nextIndex] || {
          name: `Shift ${nextIndex + 1}`,
          startTime: '09:00 AM',
          endTime: '11:00 AM',
        };
        return {
          ...ds,
          shifts: [
            ...currentShifts,
            {
              id: `dept_${deptId}_shift_${Date.now()}_${nextIndex + 1}`,
              name: preset.name || `Shift ${nextIndex + 1}`,
              startTime: preset.startTime || '09:00 AM',
              endTime: preset.endTime || '11:00 AM',
            },
          ],
        };
      })
    );
  };

  const handleDepartmentRemoveShift = (deptId: string, shiftIndex: number) => {
    setDepartmentSchedules((prev) =>
      prev.map((ds) => {
        if (String(ds.departmentId) !== String(deptId)) return ds;
        const currentShifts =
          Array.isArray(ds.shifts) && ds.shifts.length > 0 ? ds.shifts : cloneShifts(shifts);
        if (currentShifts.length <= 1) return ds;
        const nextShifts = currentShifts.filter((_, idx) => idx !== shiftIndex);
        return {
          ...ds,
          shifts: nextShifts,
          scheduleDays: pruneScheduleDays(
            ds.scheduleDays,
            ds.startDate || startDate,
            ds.endDate || endDate,
            nextShifts.length
          ),
        };
      })
    );
  };

  const handleDepartmentShiftChange = (
    deptId: string,
    shiftIndex: number,
    field: keyof ExamShift,
    val: string
  ) => {
    setDepartmentSchedules((prev) =>
      prev.map((ds) => {
        if (String(ds.departmentId) !== String(deptId)) return ds;
        const currentShifts =
          Array.isArray(ds.shifts) && ds.shifts.length > 0 ? ds.shifts : cloneShifts(shifts);
        return {
          ...ds,
          shifts: currentShifts.map((s, idx) =>
            idx === shiftIndex ? { ...s, [field]: val } : s
          ),
        };
      })
    );
  };

  const handleResetDepartmentSchedule = (deptId: string) => {
    setDepartmentSchedules((prev) =>
      prev.map((ds) => {
        if (String(ds.departmentId) !== String(deptId)) return ds;
        return {
          ...ds,
          startDate,
          endDate,
          prepStartDate: prepStartDate || '',
          prepEndDate: prepEndDate || '',
          shifts: cloneShifts(shifts),
          scheduleDays: scheduleDays.map((d) => ({ ...d })),
        };
      })
    );
  };

  useEffect(() => {
    if (exam?.departmentId !== undefined && exam?.departmentId !== null && !savedDraft) {
      setDepartmentId(normalizeDepartmentIdList(exam.departmentId));
    }
  }, [exam?.departmentId, savedDraft]);

  const [targetClassIds, setTargetClassIds] = useState<string[]>(() => {
    if (Array.isArray(savedDraft?.targetClassIds)) {
      return savedDraft.targetClassIds.map(String);
    }
    if (Array.isArray(exam?.targetClassIds) && exam.targetClassIds.length > 0) {
      return exam.targetClassIds.map(String);
    }
    return [];
  });

  useEffect(() => {
    if (Array.isArray(exam?.targetClassIds) && !savedDraft) {
      setTargetClassIds(exam.targetClassIds.map(String));
    }
  }, [exam?.targetClassIds, savedDraft]);

  const visibleClasses = useMemo(() => {
    const currentDeptList = normalizeDepartmentIdList(departmentId);
    const hasAll = currentDeptList.includes('ALL') || currentDeptList.length === 0;

    if (hasAll) {
      return classOptions;
    }
    return classOptions.filter(
      (c) => c.departmentId && currentDeptList.includes(String(c.departmentId))
    );
  }, [classOptions, departmentId]);

  useEffect(() => {
    if (hasAutoSelectedClassesRef.current) return;
    if (!exam?.id && !savedDraft && classOptions.length > 0) {
      hasAutoSelectedClassesRef.current = true;
      if (targetClassIds.length === 0) {
        const currentDeptList = normalizeDepartmentIdList(departmentId);
        const hasAll = currentDeptList.includes('ALL') || currentDeptList.length === 0;

        if (hasAll) {
          setTargetClassIds(classOptions.map((c) => String(c.value)));
        } else {
          const matching = classOptions.filter(
            (c) => c.departmentId && currentDeptList.includes(String(c.departmentId))
          );
          setTargetClassIds(
            matching.length > 0
              ? matching.map((c) => String(c.value))
              : classOptions.map((c) => String(c.value))
          );
        }
      }
    }
  }, [classOptions, departmentId, exam?.id, savedDraft, targetClassIds.length]);

  const handleDepartmentChange = (newDeptVal: string | string[]) => {
    const nextList = normalizeDepartmentIdList(newDeptVal);
    setDepartmentId(nextList);

    const hasAll = nextList.includes('ALL');
    const matchedClasses = hasAll
      ? classOptions
      : classOptions.filter(
          (c) => c.departmentId && nextList.includes(String(c.departmentId))
        );

    if (matchedClasses.length > 0) {
      setTargetClassIds(matchedClasses.map((c) => String(c.value)));
    } else {
      setTargetClassIds([]);
    }
  };

  const handleClassToggle = (cId: string | number) => {
    const strId = String(cId);
    setTargetClassIds((prev) => {
      const exists = prev.some((id) => String(id) === strId);
      if (exists) {
        return prev.filter((id) => String(id) !== strId);
      } else {
        return [...prev, strId];
      }
    });
  };

  const handleSelectAllClasses = () => {
    const visibleIds = visibleClasses.map((c) => String(c.value));
    const allVisibleSelected =
      visibleIds.length > 0 &&
      visibleIds.every((vId) => targetClassIds.some((tId) => String(tId) === vId));

    if (allVisibleSelected) {
      setTargetClassIds((prev) => prev.filter((id) => !visibleIds.includes(String(id))));
    } else {
      setTargetClassIds((prev) => Array.from(new Set([...prev.map(String), ...visibleIds])));
    }
  };

  // ── Step 3: Evaluation Policy & Marks Breakdown ───────────────────────────
  const [breakdownEnabled, setBreakdownEnabled] = useState<boolean>(
    savedDraft?.breakdownEnabled ?? exam?.breakdownEnabled ?? true
  );
  const [targetFullMarks, setTargetFullMarks] = useState<number | string>(
    savedDraft?.targetFullMarks ?? exam?.defaultFullMarks ?? 100
  );

  const [defaultComponents, setDefaultComponents] = useState<ExamAssessmentComponent[]>(() =>
    getDefaultComponents(exam, savedDraft)
  );

  const handleAddComponent = () => {
    setDefaultComponents((prev) => {
      const nextIdx = prev.length + 1;
      const currentSum = prev.reduce((s, c) => s + (Number(c.maxMarks) || 0), 0);
      const remaining = Math.max(0, Number(targetFullMarks) - currentSum);
      return [
        ...prev,
        {
          id: `comp_${Date.now()}_${nextIdx}`,
          name: t('examFormDefaultCompFallback', 'Component {index}', { index: nextIdx }),
          maxMarks: remaining > 0 ? remaining : 10,
        },
      ];
    });
  };

  const handleRemoveComponent = (indexToRemove: number) => {
    setDefaultComponents((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  };

  const handleUpdateComponent = (
    index: number,
    field: keyof ExamAssessmentComponent,
    value: any
  ) => {
    setDefaultComponents((prev) =>
      prev.map((c, idx) => {
        if (idx === index) {
          if (field === 'maxMarks') {
            return { ...c, maxMarks: Math.max(0, parseInt(value, 10) || 0) };
          }
          return { ...c, [field]: value };
        }
        return c;
      })
    );
  };

  const handleTargetFullMarksChange = (val: string | number) => {
    const num = Math.max(1, parseInt(String(val), 10) || 0);
    setTargetFullMarks(num);
  };

  // Proportionally scales all assessment components so their sum equals targetFullMarks.
  const handleAutoScaleComponents = () => {
    const target = Math.max(1, Number(targetFullMarks) || 100);
    setDefaultComponents((prev) => {
      if (!prev.length) {
        return [
          {
            id: 'comp_1',
            name: t('examFormDefaultCompWritten', 'Written Exam'),
            maxMarks: target,
          },
        ];
      }
      const sum = prev.reduce((acc, c) => acc + (Number(c.maxMarks) || 0), 0);
      if (sum <= 0) {
        const base = Math.floor(target / prev.length);
        const rem = target - base * prev.length;
        return prev.map((c, idx) => ({ ...c, maxMarks: base + (idx === 0 ? rem : 0) }));
      }
      let allocated = 0;
      return prev.map((c, idx) => {
        if (idx === prev.length - 1) {
          return { ...c, maxMarks: Math.max(0, target - allocated) };
        }
        const scaled = Math.round(((Number(c.maxMarks) || 0) / sum) * target);
        allocated += scaled;
        return { ...c, maxMarks: scaled };
      });
    });
  };

  // Applies standard academic assessment breakdown templates scaled to current targetFullMarks.
  const handleApplyBreakdownPreset = (
    presetKey: 'written_oral' | 'written_mcq' | 'written_mcq_practical' | 'single'
  ) => {
    const target = Math.max(1, Number(targetFullMarks) || 100);
    const ratioMap: Record<typeof presetKey, Array<{ name: string; pct: number }>> = {
      written_oral: [
        { name: t('examFormDefaultCompWritten', 'Written Exam'), pct: 0.7 },
        { name: t('examFormDefaultCompOral', 'Oral'), pct: 0.3 },
      ],
      written_mcq: [
        { name: t('examFormDefaultCompWritten', 'Written Exam'), pct: 0.8 },
        { name: t('examFormDefaultCompMcq', 'MCQ'), pct: 0.2 },
      ],
      written_mcq_practical: [
        { name: t('examFormDefaultCompWritten', 'Written Exam'), pct: 0.6 },
        { name: t('examFormDefaultCompMcq', 'MCQ'), pct: 0.2 },
        { name: t('examFormDefaultCompPractical', 'Practical'), pct: 0.2 },
      ],
      single: [{ name: t('examFormDefaultCompTotal', 'Total Marks'), pct: 1 }],
    };

    const spec = ratioMap[presetKey];
    setBreakdownEnabled(presetKey !== 'single');
    let allocated = 0;
    const next = spec.map((item, idx) => {
      if (idx === spec.length - 1) {
        return {
          id: `comp_${Date.now()}_${idx + 1}`,
          name: item.name,
          maxMarks: Math.max(0, target - allocated),
        };
      }
      const marks = Math.round(target * item.pct);
      allocated += marks;
      return {
        id: `comp_${Date.now()}_${idx + 1}`,
        name: item.name,
        maxMarks: marks,
      };
    });
    setDefaultComponents(next);
  };

  // CA & Mark Distribution Weightage
  const [caEnabled, setCaEnabled] = useState<boolean>(
    savedDraft?.caEnabled ?? exam?.caWeightage?.enabled ?? false
  );
  const [dailyEnabled, setDailyEnabled] = useState<boolean>(
    savedDraft?.dailyEnabled ?? exam?.caWeightage?.dailyEnabled ?? true
  );
  const [attendanceEnabled, setAttendanceEnabled] = useState<boolean>(
    savedDraft?.attendanceEnabled ?? exam?.caWeightage?.attendanceEnabled ?? true
  );
  const [examWeightageEnabled, setExamWeightageEnabled] = useState<boolean>(
    savedDraft?.examWeightageEnabled ?? exam?.caWeightage?.examWeightageEnabled ?? true
  );

  const [dailyClassroomPct, setDailyClassroomPct] = useState<number>(
    savedDraft?.dailyClassroomPct ?? exam?.caWeightage?.dailyClassroomPct ?? 10
  );
  const [attendancePct, setAttendancePct] = useState<number>(
    savedDraft?.attendancePct ?? exam?.caWeightage?.attendancePct ?? 10
  );
  const [examPct, setExamPct] = useState<number>(
    savedDraft?.examPct ?? exam?.caWeightage?.examPct ?? 80
  );

  // Previous Exams Marks Merger
  const allExams = useMemo<Exam[]>(() => {
    return examStore.getExams(tenantId);
  }, [tenantId]);

  const otherExamsOptions = useMemo<SelectOption[]>(() => {
    return allExams
      .filter(
        (e) =>
          String(e.id) !== String(exam?.id) &&
          (!academicYearId || String(e.academicYearId) === String(academicYearId))
      )
      .map((e) => {
        const examTitle =
          typeof e.name === 'string'
            ? e.name
            : getLocalizedValue(e.name, 'en') || 'Exam';
        return {
          value: String(e.id),
          label: t(
            'examFormPriorExamOptionLabel',
            '{title} ({term} — Full Marks: {marks} {unit})',
            {
              title: examTitle,
              term: e.semesterName || t('examFormTermLabel', 'Examination Term'),
              marks: formatNumber(e.defaultFullMarks || e.targetFullMarks || 100, {
                useGrouping: false,
              }),
              unit: t('examFormPtsSuffix', 'pts'),
            }
          ),
          exam: e,
        };
      });
  }, [allExams, exam?.id, academicYearId, t, formatNumber]);

  const [previousExamsEnabled, setPreviousExamsEnabled] = useState<boolean>(
    savedDraft?.previousExamsEnabled ?? exam?.previousExamsConfig?.enabled ?? false
  );
  const [previousExams, setPreviousExams] = useState<PreviousExamItem[]>(() => {
    if (Array.isArray(savedDraft?.previousExams) && savedDraft.previousExams.length > 0) {
      return savedDraft.previousExams;
    }
    if (Array.isArray(exam?.previousExamsConfig?.exams) && exam.previousExamsConfig.exams.length > 0) {
      return exam.previousExamsConfig.exams;
    }
    return [];
  });

  const handleAddPreviousExam = () => {
    setPreviousExams((prev) => {
      const nextIdx = prev.length + 1;
      const defaultExamId =
        otherExamsOptions.find((opt) => !prev.some((p) => p.examId === opt.value))?.value ||
        otherExamsOptions[0]?.value ||
        '';
      return [
        ...prev,
        {
          id: `prev_exam_${Date.now()}_${nextIdx}`,
          examId: defaultExamId,
          weightagePct: 20,
        },
      ];
    });
  };

  const handleRemovePreviousExam = (indexToRemove: number) => {
    setPreviousExams((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleUpdatePreviousExam = (
    index: number,
    field: keyof PreviousExamItem,
    value: any
  ) => {
    setPreviousExams((prev) =>
      prev.map((item, idx) => {
        if (idx === index) {
          if (field === 'weightagePct') {
            return { ...item, weightagePct: Math.max(0, Math.min(100, parseInt(value, 10) || 0)) };
          }
          return { ...item, [field]: value };
        }
        return item;
      })
    );
  };

  const previousExamsTotalPct = useMemo(() => {
    if (!previousExamsEnabled || !Array.isArray(previousExams)) return 0;
    return previousExams.reduce((sum, e) => sum + (Number(e.weightagePct) || 0), 0);
  }, [previousExamsEnabled, previousExams]);

  const handleCaChange = (field: 'daily' | 'attendance' | 'exam', val: string | number) => {
    const num = Math.max(0, Math.min(100, parseInt(String(val), 10) || 0));
    if (field === 'daily') setDailyClassroomPct(num);
    if (field === 'attendance') setAttendancePct(num);
    if (field === 'exam') setExamPct(num);
  };

  const hasWeightedMode = caEnabled || previousExamsEnabled;

  const handleAutoBalanceCa = () => {
    const activeDaily = caEnabled && dailyEnabled ? Number(dailyClassroomPct) || 0 : 0;
    const activeAtt = caEnabled && attendanceEnabled ? Number(attendancePct) || 0 : 0;
    const activePrev = previousExamsEnabled ? previousExamsTotalPct : 0;
    const remaining = Math.max(0, 100 - activeDaily - activeAtt - activePrev);
    setExamWeightageEnabled(true);
    setExamPct(remaining);
  };

  const activeExamPctValue = hasWeightedMode
    ? examWeightageEnabled
      ? Number(examPct) || 0
      : 0
    : 100;

  const totalWeightage =
    (caEnabled && dailyEnabled ? Number(dailyClassroomPct) || 0 : 0) +
    (caEnabled && attendanceEnabled ? Number(attendancePct) || 0 : 0) +
    (previousExamsEnabled ? previousExamsTotalPct : 0) +
    activeExamPctValue;

  const reviewSummary = useMemo<ExamReviewSummary>(() => {
    const displayName =
      (typeof name === 'string'
        ? name
        : getLocalizedValue(name, 'en') || Object.values(name || {}).find((v) => String(v || '').trim())) ||
      '-';
    const selectedGrading = gradingSystemOptions.find((g) => String(g.value) === String(gradingSystemId));
    return {
      displayName: String(displayName),
      dateRangeLabel: startDate && endDate ? `${startDate} - ${endDate}` : startDate || endDate || '-',
      totalDays: countDateSpanDays(startDate, endDate),
      selectedClassesCount: targetClassIds.length,
      totalClassesCount: visibleClasses.length,
      fullMarks: Number(targetFullMarks) || 100,
      gradingLabel: selectedGrading?.label || '-',
    };
  }, [name, startDate, endDate, targetClassIds.length, visibleClasses.length, targetFullMarks, gradingSystemOptions, gradingSystemId]);

  // Ranking & Merit Rules
  const [rankingScope, setRankingScope] = useState<RankingScope>(
    savedDraft?.rankingScope ?? exam?.rankingConfig?.scope ?? 'CLASS_AND_SECTION'
  );
  const [failSubjectRule, setFailSubjectRule] = useState<FailSubjectRule>(
    savedDraft?.failSubjectRule ?? exam?.rankingConfig?.failSubjectRule ?? 'EXCLUDE_FROM_MERIT'
  );

  // Real-time Auto-Save Draft to Local Storage with live 'saving' -> 'saved' status transitions
  useEffect(() => {
    if (isSavedRef.current) return;

    // Skip the very first hydration run so opening a pristine form does not create a fake draft
    if (!hasHydratedAutoSaveRef.current) {
      hasHydratedAutoSaveRef.current = true;
      return;
    }

    const deptList = normalizeDepartmentIdList(departmentId);
    const hasCustomDept = deptList.length > 0 && !deptList.includes('ALL');
    const hasName = typeof name === 'string' ? Boolean(name.trim()) : hasAnyLanguageContent(name);
    const hasContent = Boolean(
      hasName ||
      code.trim() ||
      description.trim() ||
      (scheduleDays && scheduleDays.length > 0) ||
      prepStartDate ||
      prepEndDate ||
      caEnabled ||
      previousExamsEnabled ||
      isMultiDepartmentSchedule ||
      (shifts && shifts.length > 1) ||
      (targetFullMarks && Number(targetFullMarks) !== 100) ||
      (defaultComponents && defaultComponents.length > 2) ||
      hasCustomDept ||
      Boolean(savedDraft)
    );

    if (!hasContent) {
      return;
    }

    setAutoSaveStatus('saving');

    const timer = setTimeout(() => {
      if (isSavedRef.current) return;
      try {
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const draftPayload = {
          name,
          code,
          academicYearId,
          semesterId,
          gradingSystemId,
          departmentId,
          isMultiDepartmentSchedule,
          departmentSchedules,
          targetClassIds,
          startDate,
          endDate,
          prepStartDate,
          prepEndDate,
          scheduleDays,
          shifts,
          description,
          breakdownEnabled,
          targetFullMarks,
          defaultComponents,
          caEnabled,
          dailyEnabled,
          attendanceEnabled,
          examWeightageEnabled,
          dailyClassroomPct,
          attendancePct,
          examPct,
          previousExamsEnabled,
          previousExams,
          rankingScope,
          failSubjectRule,
          updatedAt: now.toISOString(),
        };
        writeJSON(draftKey, draftPayload);
        setAutoSaveStatus('saved');
        setLastSavedAt(timeStr);
      } catch {
        setAutoSaveStatus('error');
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [
    draftKey,
    savedDraft,
    name,
    code,
    academicYearId,
    semesterId,
    gradingSystemId,
    departmentId,
    isMultiDepartmentSchedule,
    departmentSchedules,
    targetClassIds,
    startDate,
    endDate,
    prepStartDate,
    prepEndDate,
    scheduleDays,
    shifts,
    description,
    breakdownEnabled,
    targetFullMarks,
    defaultComponents,
    caEnabled,
    dailyEnabled,
    attendanceEnabled,
    examWeightageEnabled,
    dailyClassroomPct,
    attendancePct,
    examPct,
    previousExamsEnabled,
    previousExams,
    rankingScope,
    failSubjectRule,
  ]);

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    setIsDraftRestored(false);

    setName(exam?.name || '');
    setCode(exam?.code || '');
    const activeY = academicYears.find((y: any) => y.isCurrent || y.is_active);
    const defYear = exam?.academicYearId
      ? String(exam.academicYearId)
      : activeY
      ? String(activeY.id || activeY.academic_year)
      : (academicYearOptions[0]?.value || '');
    setAcademicYearId(defYear);
    setSemesterId(exam?.semesterId ? String(exam.semesterId) : (semesterOptions[0]?.value || 'annual_term'));
    setGradingSystemId(exam?.gradingSystemId || gradingSystemOptions[0]?.value || 'dars_e_nizami_standard');
    setDepartmentId(normalizeDepartmentIdList(exam?.departmentIds ?? exam?.departmentId));
    setIsMultiDepartmentSchedule(Boolean(exam?.isMultiDepartmentSchedule));
    setDepartmentSchedules(
      Array.isArray(exam?.departmentSchedules) ? exam.departmentSchedules : []
    );
    setTargetClassIds(Array.isArray(exam?.targetClassIds) ? exam.targetClassIds.map(String) : []);
    setStartDate(exam?.startDate || formatLocalIsoDate(new Date()));
    setEndDate(exam?.endDate || formatLocalIsoDate(new Date()));
    setPrepStartDate(exam?.prepStartDate || '');
    setPrepEndDate(exam?.prepEndDate || '');
    setValidationErrors({});
    setScheduleDays(exam?.scheduleDays || []);
    setDescription(exam?.description || '');
    setShifts(
      Array.isArray(exam?.shifts) && exam.shifts.length > 0
        ? exam.shifts.map((s: any, idx: number) => ({
            id: s.id || `shift_${idx + 1}`,
            name: s.name || `Shift ${idx + 1}`,
            startTime: s.startTime || '09:00 AM',
            endTime: s.endTime || '11:00 AM',
          }))
        : [
            {
              id: 'shift_1',
              name: DEFAULT_SHIFT_PRESETS[0].name,
              startTime: exam?.defaultStartTime || DEFAULT_SHIFT_PRESETS[0].startTime,
              endTime: exam?.defaultEndTime || DEFAULT_SHIFT_PRESETS[0].endTime,
            },
          ]
    );
    setBreakdownEnabled(exam?.breakdownEnabled ?? true);
    setTargetFullMarks(exam?.defaultFullMarks || 100);
    setDefaultComponents(getDefaultComponents(exam));
    setCaEnabled(exam?.caWeightage?.enabled || false);
    setDailyEnabled(exam?.caWeightage?.dailyEnabled ?? true);
    setAttendanceEnabled(exam?.caWeightage?.attendanceEnabled ?? true);
    setExamWeightageEnabled(exam?.caWeightage?.examWeightageEnabled ?? true);
    setDailyClassroomPct(exam?.caWeightage?.dailyClassroomPct ?? 10);
    setAttendancePct(exam?.caWeightage?.attendancePct ?? 10);
    setExamPct(exam?.caWeightage?.examPct ?? 80);
    setPreviousExamsEnabled(exam?.previousExamsConfig?.enabled ?? false);
    setPreviousExams(Array.isArray(exam?.previousExamsConfig?.exams) ? exam.previousExamsConfig.exams : []);
    setRankingScope((exam?.rankingConfig?.scope as RankingScope) || 'CLASS_AND_SECTION');
    setFailSubjectRule((exam?.rankingConfig?.failSubjectRule as FailSubjectRule) || 'EXCLUDE_FROM_MERIT');

    showToast(t('examFormDraftDiscarded', 'Draft discarded and form reset.'), 'info');
  };

  // Comprehensive step-aware validation with auto-jump to failing step
  const handleSubmit = (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    const errors: ExamFormValidationErrors = {};
    const hasName = typeof name === 'string' ? Boolean(name.trim()) : hasAnyLanguageContent(name);

    if (!hasName) {
      errors.name = t('examFormNameRequired', 'Examination name is required.');
    }
    if (!academicYearId) {
      errors.academicYearId = t('examFormYearRequired', 'Academic year is required.');
    }
    const trimmedCode = code.trim();
    if (trimmedCode) {
      const duplicateExam = allExams.find(
        (existing) =>
          String(existing.id) !== String(exam?.id) &&
          String(existing.academicYearId) === String(academicYearId) &&
          String(existing.code || '').trim().toUpperCase() === trimmedCode.toUpperCase()
      );
      if (duplicateExam) {
        errors.code = t(
          'examFormDuplicateCodeError',
          'Exam code "{code}" is already used in this academic year.',
          { code: trimmedCode }
        );
      }
    }
    if (prepStartDate && prepEndDate && prepEndDate < prepStartDate) {
      errors.prepDate = t(
        'examFormPrepEndDateBeforeStart',
        'Preparation end date cannot be earlier than start date.'
      );
    }
    if (startDate && endDate && endDate < startDate) {
      errors.startDate = t('examFormEndDateBeforeStart', 'Exam end date cannot be earlier than start date.');
    }
    const hasInvalidShift = shifts.some((s) => {
      const dur = getShiftDurationMinutes(s.startTime, s.endTime);
      return dur !== null && dur <= 0;
    });
    if (hasInvalidShift) {
      errors.shifts = t('examFormShiftInvalidTime', 'End time must be after start time');
    }

    if (visibleClasses.length > 0 && targetClassIds.length === 0) {
      errors.targetClassIds = t('examFormNoClassesError', 'Please select at least one participating class.');
    }

    if (isMultiDepartmentSchedule) {
      const deptErrors: Record<string, string> = {};
      departmentSchedules
        .filter((ds) => ds.enabled)
        .forEach((ds) => {
          if (ds.prepStartDate && ds.prepEndDate && ds.prepEndDate < ds.prepStartDate) {
            deptErrors[ds.departmentId] = t(
              'examFormPrepEndDateBeforeStart',
              'Preparation end date cannot be earlier than start date.'
            );
          } else if (ds.startDate && ds.endDate && ds.endDate < ds.startDate) {
            deptErrors[ds.departmentId] = t(
              'examFormEndDateBeforeStart',
              'Exam end date cannot be earlier than start date.'
            );
          } else if (
            (ds.shifts || []).some((s) => {
              const dur = getShiftDurationMinutes(s.startTime, s.endTime);
              return dur !== null && dur <= 0;
            })
          ) {
            deptErrors[ds.departmentId] = t(
              'examFormShiftInvalidTime',
              'End time must be after start time'
            );
          }
        });
      if (Object.keys(deptErrors).length > 0) {
        errors.departmentScheduleErrors = deptErrors;
      }
    }

    if (breakdownEnabled) {
      const compSum = defaultComponents.reduce((acc, c) => acc + (Number(c.maxMarks) || 0), 0);
      const targetNum = Number(targetFullMarks) || 0;
      if (compSum !== targetNum) {
        errors.components = t(
          'examFormBreakdownMismatchError',
          'Assessment components sum ({sum}) must equal Full Marks ({target}).',
          {
            sum: formatNumber(compSum, { useGrouping: false }),
            target: formatNumber(targetNum, { useGrouping: false }),
          }
        );
      }
    }

    if (previousExamsEnabled) {
      if (previousExams.length === 0) {
        errors.previousExams = t(
          'examFormPrevExamsEmptyError',
          'Add at least one previous examination or disable this option.'
        );
      } else {
        const hasBlankExam = previousExams.some((p) => !p.examId);
        const uniqueIds = new Set(previousExams.map((p) => String(p.examId || '')).filter(Boolean));
        if (hasBlankExam) {
          errors.previousExams = t(
            'examFormPrevExamUnselectedError',
            'Please select an examination for every linked previous exam row.'
          );
        } else if (uniqueIds.size < previousExams.length) {
          errors.previousExams = t(
            'examFormPrevExamDuplicateError',
            'The same previous examination cannot be linked more than once.'
          );
        }
      }
    }

    if (hasWeightedMode && totalWeightage !== 100) {
      errors.weightage = t(
        'examFormWeightError',
        'Evaluation weightage must equal 100% (currently {total}%).',
        { total: formatNumber(totalWeightage, { useGrouping: false }) }
      );
    }

    setValidationErrors(errors);

    if (
      errors.name ||
      errors.code ||
      errors.academicYearId ||
      errors.prepDate ||
      errors.startDate ||
      errors.shifts
    ) {
      setStep(1);
      showToast(
        errors.name ||
          errors.code ||
          errors.academicYearId ||
          errors.prepDate ||
          errors.startDate ||
          errors.shifts ||
          '',
        'warning'
      );
      return;
    }
    if (errors.targetClassIds || errors.departmentScheduleErrors) {
      setStep(2);
      const firstDeptErr = errors.departmentScheduleErrors
        ? Object.values(errors.departmentScheduleErrors)[0]
        : undefined;
      showToast(errors.targetClassIds || firstDeptErr || '', 'warning');
      return;
    }
    if (errors.components || errors.previousExams || errors.weightage) {
      setStep(3);
      showToast(errors.components || errors.previousExams || errors.weightage || '', 'warning');
      return;
    }

    setSaving(true);
    try {
      const selectedYearObj =
        academicYears.find((y: any) => String(y.id || y.academic_year || y.year_code) === String(academicYearId)) ||
        selectedYear;
      const selectedSemObj = semesterOptions.find((s) => String(s.value) === String(semesterId));
      const currentDeptList = normalizeDepartmentIdList(departmentId);
      const hasAllDepts = currentDeptList.includes('ALL') || currentDeptList.length === 0;

      let resolvedDeptName = t('allDeptsScope', 'All Departments');
      if (!hasAllDepts) {
        const selectedDeptNames = departmentOptions
          .filter((d) => currentDeptList.includes(String(d.value)))
          .map((d) => d.label);
        resolvedDeptName =
          selectedDeptNames.join(', ') ||
          t('examFormSelectedDepartments', 'Selected Departments');
      }

      const finalDeptId = hasAllDepts
        ? 'ALL'
        : currentDeptList.length === 1
        ? currentDeptList[0]
        : currentDeptList;

      const finalTargetClassIds =
        targetClassIds.length > 0
          ? targetClassIds.map(String)
          : visibleClasses.map((c) => String(c.value));

      const cleanedScheduleDays = pruneScheduleDays(
        scheduleDays,
        startDate,
        endDate,
        shifts.length
      );

      const enabledDepartmentSchedules = isMultiDepartmentSchedule
        ? departmentSchedules
            .filter((ds) => ds.enabled)
            .map((ds) => {
              const cleanedShifts =
                Array.isArray(ds.shifts) && ds.shifts.length > 0
                  ? ds.shifts.map((s, idx) => ({
                      id: s.id || `shift_${idx + 1}`,
                      name: s.name?.trim() || `Shift ${idx + 1}`,
                      startTime: s.startTime || '09:00 AM',
                      endTime: s.endTime || '11:00 AM',
                    }))
                  : undefined;
              return {
                ...ds,
                enabled: true,
                shifts: cleanedShifts,
                scheduleDays: pruneScheduleDays(
                  ds.scheduleDays,
                  ds.startDate || startDate,
                  ds.endDate || endDate,
                  cleanedShifts?.length || shifts.length
                ),
              };
            })
        : [];

      const numericFullMarks = Number(targetFullMarks) || 100;
      const normalizedComponents = breakdownEnabled
        ? defaultComponents.map((c) => ({
            id: c.id,
            name: c.name?.trim() || t('examFormDefaultCompTotal', 'Total Marks'),
            maxMarks: Number(c.maxMarks) || 0,
          }))
        : [
            {
              id: 'comp_1',
              name: t('examFormDefaultCompTotal', 'Total Marks'),
              maxMarks: numericFullMarks,
            },
          ];

      const primaryComponentMarks = Number(normalizedComponents[0]?.maxMarks) || 0;
      const secondaryComponentMarks =
        normalizedComponents.length > 1
          ? normalizedComponents
              .slice(1)
              .reduce((sum, c) => sum + (Number(c.maxMarks) || 0), 0)
          : 0;

      const payload: Partial<Exam> = {
        name: typeof name === 'string' ? name.trim() : (name as LocalizedValue),
        code: trimmedCode || `EXAM_${Date.now().toString(36).toUpperCase()}`,
        academicYearId: String(academicYearId),
        academicYearName: selectedYearObj?.name || selectedYearObj?.academic_year || 'Academic Year',
        semesterId: String(semesterId || (semesterOptions[0]?.value || 'annual_term')),
        semesterName: selectedSemObj?.term?.name || selectedSemObj?.label || 'Semester',
        departmentId: finalDeptId,
        departmentIds: hasAllDepts ? ['ALL'] : currentDeptList,
        departmentName: resolvedDeptName,
        gradingSystemId,
        targetClassIds: finalTargetClassIds,
        startDate,
        endDate,
        prepStartDate: prepStartDate || null,
        prepEndDate: prepEndDate || null,
        isMultiDepartmentSchedule: Boolean(isMultiDepartmentSchedule && enabledDepartmentSchedules.length > 0),
        departmentSchedules: enabledDepartmentSchedules,
        scheduleDays: cleanedScheduleDays,
        description: description.trim(),
        shifts: shifts.map((s, idx) => ({
          id: s.id || `shift_${idx + 1}`,
          name: s.name?.trim() || `Shift ${idx + 1}`,
          startTime: s.startTime || '09:00 AM',
          endTime: s.endTime || '11:00 AM',
        })),
        defaultStartTime: shifts[0]?.startTime || '09:00 AM',
        defaultEndTime: shifts[0]?.endTime || '11:00 AM',
        breakdownEnabled,
        defaultFullMarks: numericFullMarks,
        defaultBreakdown: {
          written: primaryComponentMarks,
          oral: secondaryComponentMarks,
        },
        defaultComponents: normalizedComponents,
        caWeightage: {
          enabled: caEnabled,
          dailyEnabled,
          attendanceEnabled,
          examWeightageEnabled: hasWeightedMode ? examWeightageEnabled : true,
          dailyClassroomPct: caEnabled && dailyEnabled ? Number(dailyClassroomPct) || 0 : 0,
          attendancePct: caEnabled && attendanceEnabled ? Number(attendancePct) || 0 : 0,
          examPct: hasWeightedMode ? (examWeightageEnabled ? Number(examPct) || 0 : 0) : 100,
        },
        previousExamsConfig: {
          enabled: Boolean(previousExamsEnabled),
          exams: previousExamsEnabled
            ? previousExams.map((e) => ({
                id: e.id,
                examId: e.examId,
                weightagePct: Number(e.weightagePct) || 0,
              }))
            : [],
        },
        rankingConfig: {
          scope: rankingScope,
          failSubjectRule,
        },
      };

      let savedExam;
      if (exam?.id) {
        savedExam = examStore.updateExam(tenantId, exam.id, payload);
        showToast(t('examFormUpdatedToast', 'Examination session updated successfully.'), 'success');
      } else {
        savedExam = examStore.addExam(tenantId, payload);
        showToast(t('examFormCreatedToast', 'New examination session created.'), 'success');
      }

      // Sync with Master Institutional Event Calendar
      try {
        const savedId = savedExam?.id || exam?.id || payload.code;
        const calendarEvents = masterCalendarStore.getEvents(tenantId);
        const examEventId = `exam_evt_${savedId}`;
        const existingIdx = calendarEvents.findIndex(
          (e: any) => e.id === examEventId || (e.examId && String(e.examId) === String(savedId))
        );

        const examDaysList = cleanedScheduleDays
          .filter(
            (d) => d.type === 'EXAM_DAY' || d.type === 'DUAL_EXAM' || d.type === 'MULTI_EXAM'
          )
          .map((d) => d.date);
        const prepDaysList = cleanedScheduleDays
          .filter((d) => d.type === 'PREPARATION_GAP' || d.type === 'EXAM_BREAK')
          .map((d) => d.date);

        // Expand synced calendar window across all enabled department schedules when multi-dept is enabled
        let syncStart = payload.startDate || startDate;
        let syncEnd = payload.endDate || endDate;
        const activeDeptOverrides = isMultiDepartmentSchedule
          ? departmentSchedules.filter((d) => d.enabled)
          : [];
        if (activeDeptOverrides.length > 0) {
          const allStarts = activeDeptOverrides.map((d) => d.startDate).filter(Boolean).sort();
          const allEnds = activeDeptOverrides.map((d) => d.endDate).filter(Boolean).sort();
          if (allStarts.length > 0 && allStarts[0] < syncStart) syncStart = allStarts[0];
          if (allEnds.length > 0 && allEnds[allEnds.length - 1] > syncEnd) {
            syncEnd = allEnds[allEnds.length - 1];
          }
        }

        const calendarTitle =
          typeof payload.name === 'string'
            ? payload.name
            : getLocalizedValue(payload.name, 'en') || 'Examination';

        const calendarPayload: any = {
          id: examEventId,
          examId: savedId,
          title: `${calendarTitle} (Examination)`,
          category: 'ACADEMIC_EVENT',
          type: 'EXAM',
          color: 'flamingo',
          audience: ['ALL'],
          startDate: syncStart,
          endDate: syncEnd,
          isFullDay: true,
          repeats: false,
          priorityRank: 1,
          impacts: ['ALL'],
          description:
            payload.description ||
            `Official Examination Session for ${selectedYearObj?.name || 'Academic Year'} - ${selectedSemObj?.label || 'Semester'}`,
          examDays: examDaysList,
          preparationDays: prepDaysList,
          scheduleDays: cleanedScheduleDays,
        };

        if (existingIdx >= 0) {
          calendarEvents[existingIdx] = { ...calendarEvents[existingIdx], ...calendarPayload };
          masterCalendarStore.saveEvents(tenantId, calendarEvents as any);
        } else {
          masterCalendarStore.addEvent(tenantId, calendarPayload as any);
        }
      } catch (syncErr) {
        console.warn('Event Calendar Sync Notice:', syncErr);
      }

      // Clean up draft and lock from re-saving
      isSavedRef.current = true;
      try {
        localStorage.removeItem(draftKey);
      } catch {}

      onSaveSuccess?.();
    } catch {
      showToast(t('examFormSaveError', 'Failed to save examination session.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return {
    // Stepper & Meta
    step,
    setStep,
    isDraftRestored,
    handleDiscardDraft,
    saving,
    handleSubmit,

    // Step 1: General Info
    name,
    setName,
    code,
    setCode,
    handleAutoGenerateCode,
    academicYearId,
    setAcademicYearId,
    academicYearOptions,
    semesterId,
    semesterOptions,
    handleSemesterChange,
    gradingSystemId,
    setGradingSystemId,
    startDate,
    endDate,
    setStartDate,
    setEndDate,
    prepStartDate,
    prepEndDate,
    setPrepStartDate,
    setPrepEndDate,
    weekendDayIndexes,
    shifts,
    handleAddShift,
    handleRemoveShift,
    handleShiftChange,
    scheduleDays,
    setScheduleDays,
    description,
    setDescription,

    // Step 2: Classes & Faculty
    departmentId,
    handleDepartmentChange,
    isMultiDepartmentSchedule,
    setIsMultiDepartmentSchedule,
    departmentSchedules,
    setDepartmentSchedules,
    activeDepartments,
    handleToggleDepartmentScheduleEnabled,
    handleUpdateDepartmentSchedule,
    handleDepartmentAddShift,
    handleDepartmentRemoveShift,
    handleDepartmentShiftChange,
    handleResetDepartmentSchedule,
    visibleClasses,
    targetClassIds,
    handleClassToggle,
    handleSelectAllClasses,

    // Step 3: Evaluation Policy
    breakdownEnabled,
    setBreakdownEnabled,
    targetFullMarks,
    handleTargetFullMarksChange,
    handleAutoScaleComponents,
    handleApplyBreakdownPreset,
    defaultComponents,
    handleAddComponent,
    handleRemoveComponent,
    handleUpdateComponent,
    caEnabled,
    setCaEnabled,
    dailyEnabled,
    setDailyEnabled,
    attendanceEnabled,
    setAttendanceEnabled,
    examWeightageEnabled,
    setExamWeightageEnabled,
    dailyClassroomPct,
    attendancePct,
    examPct,
    handleCaChange,
    handleAutoBalanceCa,
    previousExamsEnabled,
    setPreviousExamsEnabled,
    previousExams,
    handleAddPreviousExam,
    handleRemovePreviousExam,
    handleUpdatePreviousExam,
    otherExamsOptions,
    rankingScope,
    setRankingScope,
    failSubjectRule,
    setFailSubjectRule,
    reviewSummary,
    validationErrors,
    autoSaveStatus,
    lastSavedAt,
    hasUnsavedDraft: Boolean(isDraftRestored || lastSavedAt || autoSaveStatus === 'saving'),
  };
}
