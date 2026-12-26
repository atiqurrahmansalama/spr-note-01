import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useTranslation } from '@/i18n';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';
import { ClockIcon, TimerIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { TeacherSelect } from '@/components/selectors';
import { CustomTimePicker, formatTime12 } from '@repo/ui';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import AcademicScopePicker from '@/components/common/AcademicScopePicker';
import { createPeriodSlot, updatePeriodSlot } from '@/api/academy';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { useFormAutoSave } from '@/hooks';
import { useRoutineCurriculumTranslation } from '../locales';
import {
  periodCategoriesStore,
  periodSequencesStore,
  academicYearsStore,
  getOrdinalPeriodLabel,
} from '@/utils/localStore';
import type { PeriodCategory, PeriodSequence, PeriodSlot } from '../types';

export { getOrdinalPeriodLabel };

export interface PeriodSlotFormProps {
  editingSlot?: PeriodSlot | null;
  defaultClassId?: string | number | null;
  existingSlots?: PeriodSlot[] | null;
  departments?: any[];
  classes?: any[];
  sections?: any[];
  nextOrder?: number;
  onSaved?: () => void;
  onCancel?: () => void;
}

interface PeriodFormState {
  period_name: string;
  period_name_i18n: Record<string, string>;
  slot_type: string;
  period_order: string;
  start_time: string;
  end_time: string;
  department: string;
  student_class: string;
  section: string;
  teacher: string;
  effective_from: string;
}

function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = String(timeStr).split(':');
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return h * 60 + m;
}

function doPeriodsOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  const sA = timeToMinutes(startA);
  const eA = timeToMinutes(endA);
  const sB = timeToMinutes(startB);
  const eB = timeToMinutes(endB);

  if (eA <= sA || eB <= sB) return false;
  return sA < eB && eA > sB;
}

export default function PeriodSlotForm({
  editingSlot = null,
  defaultClassId = null,
  existingSlots: propExistingSlots = null,
  departments: propDepartments = [],
  classes: propClasses = [],
  sections: propSections = [],
  nextOrder = 1,
  onSaved,
  onCancel,
}: PeriodSlotFormProps) {
  const { showToast } = useToast();
  const { activeTenantId } = useTenant();
  const { t, language, formatNumber, numeralSystem } = useRoutineCurriculumTranslation();
  const isEdit = Boolean(editingSlot?.id);

  const sessionMinDate = useMemo(() => {
    const bounds = academicYearsStore.getDateBounds(activeTenantId);
    return bounds.minDate || '';
  }, [activeTenantId]);

  const [periodCategories, setPeriodCategories] = useState<PeriodCategory[]>(() =>
    periodCategoriesStore.getCategories(activeTenantId)
  );
  const [periodSequences, setPeriodSequences] = useState<PeriodSequence[]>(() =>
    periodSequencesStore.getSequences(activeTenantId)
  );

  const [internalSlots, setInternalSlots] = useState<PeriodSlot[]>([]);
  const [internalDepts, setInternalDepts] = useState<any[]>(propDepartments);
  const [internalClasses, setInternalClasses] = useState<any[]>(propClasses);
  const [internalSections, setInternalSections] = useState<any[]>(propSections);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [sectionScope, setSectionScope] = useState<'ALL' | 'SPECIFIC'>(() =>
    editingSlot?.section ? 'SPECIFIC' : 'ALL'
  );

  const [formData, setFormData] = useState<PeriodFormState>(() => {
    const initialCategories = periodCategoriesStore.getCategories(activeTenantId);
    const defaultCat = initialCategories[0]
      ? String(initialCategories[0].code || initialCategories[0].id || '')
      : '';
    return {
      period_name: editingSlot?.period_name || '',
      period_name_i18n: normalizeLocalizedValue(
        (editingSlot as any)?.period_name_i18n || editingSlot?.period_name || '',
        language
      ),
      slot_type: editingSlot?.slot_type ?? defaultCat,
      period_order: String(editingSlot?.period_order ?? nextOrder ?? 1),
      start_time: editingSlot?.start_time ? editingSlot.start_time.slice(0, 5) : '',
      end_time: editingSlot?.end_time ? editingSlot.end_time.slice(0, 5) : '',
      department: editingSlot?.department ? String(editingSlot.department) : '',
      student_class: editingSlot?.student_class
        ? String(editingSlot.student_class)
        : defaultClassId
          ? String(defaultClassId)
          : '',
      section: editingSlot?.section ? String(editingSlot.section) : '',
      teacher: editingSlot?.teacher ? String(editingSlot.teacher) : '',
      effective_from: editingSlot?.effective_from || sessionMinDate,
    };
  });

  // Strictly tenant-scoped draft storage
  const scopedTenantKey = activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';
  const storageKey = isEdit
    ? `period_${scopedTenantKey}_edit_${editingSlot?.id}`
    : `period_${scopedTenantKey}_create_${formData.student_class || 'default'}`;

  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  const [durationMinutes, setDurationMinutes] = useState<number>(45);

  useEffect(() => {
    const handleCategoriesUpdated = () => {
      setPeriodCategories(periodCategoriesStore.getCategories(activeTenantId));
    };
    const handleSequencesUpdated = () => {
      setPeriodSequences(periodSequencesStore.getSequences(activeTenantId));
    };

    window.addEventListener('spr_period_categories_updated', handleCategoriesUpdated);
    window.addEventListener('spr_period_sequences_updated', handleSequencesUpdated);
    return () => {
      window.removeEventListener('spr_period_categories_updated', handleCategoriesUpdated);
      window.removeEventListener('spr_period_sequences_updated', handleSequencesUpdated);
    };
  }, [activeTenantId]);

  const loadLookups = useCallback(async () => {
    if (
      propDepartments.length > 0 &&
      propClasses.length > 0 &&
      propSections.length > 0 &&
      propExistingSlots
    ) {
      return;
    }
    try {
      const tenantParam =
        activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';

      const [deptRes, classRes, sectionRes, slotsRes] = await Promise.allSettled([
        propDepartments.length === 0
          ? fetchWithAuth(`/api/v1/departments/?page_size=500&all=true${tenantParam}`)
          : Promise.resolve(null),
        propClasses.length === 0
          ? fetchWithAuth(`/api/v1/classes/?page_size=500&all=true${tenantParam}`)
          : Promise.resolve(null),
        propSections.length === 0
          ? fetchWithAuth(`/api/v1/academy/sections/?page_size=500&all=true${tenantParam}`)
          : Promise.resolve(null),
        propExistingSlots
          ? Promise.resolve(null)
          : fetchWithAuth(`/api/v1/academy/periods/?page_size=500&all=true${tenantParam}`),
      ]);

      if (deptRes.status === 'fulfilled' && deptRes.value && deptRes.value.ok) {
        const d = await deptRes.value.json();
        setInternalDepts(Array.isArray(d) ? d : d.results || []);
      }
      if (classRes.status === 'fulfilled' && classRes.value && classRes.value.ok) {
        const d = await classRes.value.json();
        setInternalClasses(Array.isArray(d) ? d : d.results || []);
      }
      if (sectionRes.status === 'fulfilled' && sectionRes.value && sectionRes.value.ok) {
        const s = await sectionRes.value.json();
        setInternalSections(Array.isArray(s) ? s : s.results || []);
      }
      if (slotsRes.status === 'fulfilled' && slotsRes.value && slotsRes.value.ok) {
        const sl = await slotsRes.value.json();
        setInternalSlots(Array.isArray(sl) ? sl : sl.results || []);
      }
    } catch {}
  }, [
    activeTenantId,
    propDepartments.length,
    propClasses.length,
    propSections.length,
    propExistingSlots,
  ]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  const departments = propDepartments.length > 0 ? propDepartments : internalDepts;
  const classes = propClasses.length > 0 ? propClasses : internalClasses;
  const sections = propSections.length > 0 ? propSections : internalSections;

  useEffect(() => {
    if (editingSlot) {
      setFormData({
        period_name: editingSlot.period_name || '',
        period_name_i18n: normalizeLocalizedValue(
          (editingSlot as any)?.period_name_i18n || editingSlot?.period_name || '',
          language
        ),
        slot_type: editingSlot.slot_type || '',
        period_order: String(editingSlot.period_order ?? 1),
        start_time: editingSlot.start_time ? editingSlot.start_time.slice(0, 5) : '',
        end_time: editingSlot.end_time ? editingSlot.end_time.slice(0, 5) : '',
        department: editingSlot.department ? String(editingSlot.department) : '',
        student_class: editingSlot.student_class ? String(editingSlot.student_class) : '',
        section: editingSlot.section ? String(editingSlot.section) : '',
        teacher: editingSlot.teacher ? String(editingSlot.teacher) : '',
        effective_from: editingSlot.effective_from || sessionMinDate,
      });
      setSectionScope(editingSlot.section ? 'SPECIFIC' : 'ALL');
    } else {
      const defaultCat = periodCategories[0]
        ? String(periodCategories[0].code || periodCategories[0].id || '')
        : '';
      setFormData((prev) => ({
        ...prev,
        slot_type: prev.slot_type || defaultCat,
        period_order: String(nextOrder ?? 1),
        student_class: defaultClassId ? String(defaultClassId) : prev.student_class,
        effective_from: prev.effective_from || sessionMinDate,
      }));
    }
  }, [editingSlot, defaultClassId, nextOrder, sessionMinDate, language, periodCategories]);

  useEffect(() => {
    if (formData.start_time && formData.end_time) {
      const s = timeToMinutes(formData.start_time);
      const e = timeToMinutes(formData.end_time);
      setDurationMinutes(e > s ? e - s : 0);
    }
  }, [formData.start_time, formData.end_time]);

  const slotTypeOptions = useMemo(() => {
    return periodCategories.map((c) => ({
      value: String(c.code || c.id || ''),
      label: getLocalizedValue(c.name_i18n, language) || c.name,
    }));
  }, [periodCategories, language]);

  const periodOrderOptions = useMemo(() => {
    return periodSequences.map((seq) => {
      const explicitLabel = getLocalizedValue(seq.name_i18n, language);
      if (explicitLabel && explicitLabel !== seq.name) {
        return {
          value: String(seq.order),
          label: explicitLabel,
        };
      }
      const orderNum = formatNumber(seq.order);
      return {
        value: String(seq.order),
        label:
          language === 'en'
            ? explicitLabel || (seq as any).label || seq.name
            : `${t('period', 'Period')} ${orderNum}`,
      };
    });
  }, [periodSequences, language, formatNumber, t]);

  const hasSectionsForClass = useMemo(() => {
    if (!formData.student_class) return false;
    return sections.some((s) => {
      const rawCls = s.student_class !== undefined ? s.student_class : s.class_id;
      const cId = typeof rawCls === 'object' ? String(rawCls.id || '') : String(rawCls);
      return cId === String(formData.student_class);
    });
  }, [sections, formData.student_class]);

  const isInvalidTimeRange =
    durationMinutes <= 0 && Boolean(formData.start_time && formData.end_time);

  const overlappingSlots = useMemo(() => {
    const allSlots = propExistingSlots || internalSlots;
    if (!formData.start_time || !formData.end_time || isInvalidTimeRange) return [];

    const currentSlotId = editingSlot?.id;
    const formClassId = String(formData.student_class || '');
    const formDeptId = String(formData.department || '');
    const formSecId = sectionScope === 'SPECIFIC' ? String(formData.section || '') : '';

    return allSlots.filter((slot) => {
      if (currentSlotId && String(slot.id) === String(currentSlotId)) return false;
      if (!slot.start_time || !slot.end_time) return false;
      if (slot.is_active === false) return false;

      if (!doPeriodsOverlap(formData.start_time, formData.end_time, slot.start_time, slot.end_time)) {
        return false;
      }

      const rawSlotDept = slot.department !== undefined ? slot.department : slot.department_id;
      const slotDeptId = rawSlotDept
        ? typeof rawSlotDept === 'object'
          ? String((rawSlotDept as any).id || '')
          : String(rawSlotDept)
        : '';

      const rawSlotClass =
        slot.student_class !== undefined ? slot.student_class : slot.student_class_id;
      const slotClassId = rawSlotClass
        ? typeof rawSlotClass === 'object'
          ? String((rawSlotClass as any).id || '')
          : String(rawSlotClass)
        : '';

      const rawSlotSec = slot.section !== undefined ? slot.section : slot.section_id;
      const slotSecId = rawSlotSec
        ? typeof rawSlotSec === 'object'
          ? String((rawSlotSec as any).id || '')
          : String(rawSlotSec)
        : '';

      if (!slotDeptId && !slotClassId) return true;
      if (!formDeptId && !formClassId) return true;
      if (slotDeptId && formDeptId && slotDeptId !== formDeptId) return false;
      if (slotClassId && formClassId && slotClassId !== formClassId) return false;

      if (slotClassId && formClassId && slotClassId === formClassId) {
        if (!formSecId || !slotSecId) return true;
        return slotSecId === formSecId;
      }

      return true;
    });
  }, [
    formData.start_time,
    formData.end_time,
    formData.department,
    formData.student_class,
    formData.section,
    sectionScope,
    isInvalidTimeRange,
    propExistingSlots,
    internalSlots,
    editingSlot,
  ]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    const resolvedPrimaryName =
      formData.period_name.trim() ||
      getLocalizedValue(formData.period_name_i18n, language)?.trim() ||
      '';
    if (!resolvedPrimaryName) {
      showToast(t('periodNameRequired', 'Period name is required.'), 'warning');
      return;
    }
    if (!formData.start_time || !formData.end_time) {
      showToast(t('periodTimesRequired', 'Start and end times are required.'), 'warning');
      return;
    }
    if (isInvalidTimeRange) {
      showToast(t('invalidTimeRangeMsg', 'End time must be later than start time.'), 'warning');
      return;
    }
    if (formData.student_class && sectionScope === 'SPECIFIC' && hasSectionsForClass && !formData.section) {
      showToast(
        t('selectSectionOrAllToast', 'Please select a specific section or choose "All Sections".'),
        'warning'
      );
      return;
    }
    if (overlappingSlots.length > 0) {
      const firstConflict = overlappingSlots[0];
      const conflictClass =
        firstConflict.student_class_name ||
        firstConflict.department_name ||
        t('generalRoutineLabel', 'General Routine');
      const conflictSec = firstConflict.section_name
        ? ` (${t('section', 'Section')}: ${firstConflict.section_name})`
        : '';
      showToast(
        t(
          'timeConflictToast',
          'Time conflict: Overlaps with "{{name}}" in {{scope}} ({{start}} to {{end}}).',
          {
            name: firstConflict.period_name,
            scope: `${conflictClass}${conflictSec}`,
            start: firstConflict.start_time?.slice(0, 5) || '',
            end: firstConflict.end_time?.slice(0, 5) || '',
          }
        ),
        'error'
      );
      return;
    }

    setSubmitting(true);
    const selectedClassObj = classes.find((c) => String(c.id) === String(formData.student_class));
    const finalDepartment =
      formData.department || (selectedClassObj?.department ? String(selectedClassObj.department) : null);
    const finalSection =
      formData.student_class && sectionScope === 'SPECIFIC' && formData.section
        ? formData.section
        : null;

    const payload = {
      period_name: resolvedPrimaryName,
      period_name_i18n: formData.period_name_i18n,
      slot_type: formData.slot_type || '',
      period_order: parseInt(formData.period_order, 10) || 1,
      start_time: formData.start_time,
      end_time: formData.end_time,
      effective_from: formData.effective_from || sessionMinDate,
      department: finalDepartment || null,
      student_class: formData.student_class || null,
      section: finalSection,
      branch: null,
      teacher: formData.teacher || null,
      is_active: true,
    };

    try {
      if (isEdit && editingSlot) {
        await updatePeriodSlot(editingSlot.id, payload);
      } else {
        await createPeriodSlot(payload);
      }
      showToast(
        isEdit
          ? t('periodUpdatedToast', 'Period slot updated successfully.')
          : t('periodCreatedToast', 'Period slot created successfully.'),
        'success'
      );
      window.dispatchEvent(new CustomEvent('spr_period_slots_updated'));
      clearDraft();
      onSaved?.();
    } catch (err: any) {
      showToast(err?.message || t('periodSaveErrorToast', 'Failed to save period slot.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const isSectionValid =
    !formData.student_class ||
    !hasSectionsForClass ||
    sectionScope !== 'SPECIFIC' ||
    Boolean(formData.section);

  const isFormValid = Boolean(
    (formData.period_name.trim() ||
      getLocalizedValue(formData.period_name_i18n, language)?.trim()) &&
      formData.start_time &&
      formData.end_time &&
      !isInvalidTimeRange &&
      isSectionValid &&
      overlappingSlots.length === 0
  );
  const canSave = isFormValid && !submitting;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 text-left">
        {/* 1. Slot Timing & Category */}
        <DrawerSection title={t('slotTimingSectionTitle', 'Slot Timing & Sequence')} icon={TimerIcon}>
          <CustomInput
            multiLanguage={true}
            label={t('periodNameLabel', 'Period Name')}
            required
            placeholder={t('periodNamePlaceholder', 'Enter period name')}
            value={formData.period_name_i18n}
            onChange={(val: any) => {
              const map = normalizeLocalizedValue(val, language);
              const primary = map.en || getLocalizedValue(map, language) || '';
              setFormData((prev) => ({
                ...prev,
                period_name: primary,
                period_name_i18n: map,
              }));
            }}
          />

          <div className="grid grid-cols-2 gap-2.5 @[480px]:gap-3.5">
            <div className="min-w-0">
              <CustomSelect
                label={t('periodCategoryLabel', 'Period Category')}
                options={slotTypeOptions}
                value={formData.slot_type}
                onChange={(val: string) => setFormData((prev) => ({ ...prev, slot_type: val || '' }))}
                placeholder={
                  slotTypeOptions.length === 0
                    ? t('noCategoriesConfigured', 'No categories configured')
                    : t('selectSlotType', 'Select Slot Type')
                }
                showBadge={false}
              />
            </div>

            <div className="min-w-0">
              {periodOrderOptions.length > 0 ? (
                <CustomSelect
                  label={t('periodSequenceLabel', 'Period Sequence')}
                  options={periodOrderOptions}
                  value={String(formData.period_order || '1')}
                  onChange={(val: string) => {
                    const num = parseInt(val, 10) || 1;
                    setFormData((prev) => ({
                      ...prev,
                      period_order: String(num),
                    }));
                  }}
                  placeholder={t('selectPeriodNumber', 'Select Period Number')}
                  required
                />
              ) : (
                <CustomInput
                  type="number"
                  min={1}
                  max={50}
                  label={t('periodSequenceLabel', 'Period Sequence')}
                  placeholder="1"
                  value={formData.period_order}
                  onChange={(e: any) =>
                    setFormData((prev) => ({
                      ...prev,
                      period_order: String(e?.target?.value ?? e ?? '1'),
                    }))
                  }
                  required
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 @[480px]:gap-3.5">
            <CustomTimePicker
              label={t('startTimeLabel', 'Start Time')}
              required
              value={formData.start_time}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, start_time: val }))}
            />

            <CustomTimePicker
              label={t('endTimeLabel', 'End Time')}
              required
              rightElement={
                durationMinutes > 0 ? (
                  <span className="px-2 py-0.5 bg-[var(--accent-main)]/15 theme-accent font-mono font-bold text-[10px] rounded-lg border-0 shrink-0">
                    {formatNumber(durationMinutes)} {t('minutesUnit', 'min')}
                  </span>
                ) : null
              }
              value={formData.end_time}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, end_time: val }))}
            />
          </div>

          {overlappingSlots.length > 0 && (
            <div className="space-y-1.5 pt-0.5 animate-fade-in">
              {overlappingSlots.map((cSlot) => {
                const rawClass =
                  cSlot.student_class !== undefined ? cSlot.student_class : cSlot.student_class_id;
                const classId = rawClass
                  ? typeof rawClass === 'object'
                    ? String((rawClass as any).id || '')
                    : String(rawClass)
                  : '';
                const targetClassName =
                  cSlot.student_class_name ||
                  classes.find((c) => String(c.id) === classId)?.name ||
                  cSlot.department_name ||
                  t('institutionWideAllClasses', 'General Routine (All Classes)');

                const rawSec = cSlot.section !== undefined ? cSlot.section : cSlot.section_id;
                const secId = rawSec
                  ? typeof rawSec === 'object'
                    ? String((rawSec as any).id || '')
                    : String(rawSec)
                  : '';
                const targetSecName =
                  cSlot.section_name ||
                  sections.find((s) => String(s.id) === secId)?.section_name;

                const scopeLabel = targetSecName
                  ? `${targetClassName} (${t('section', 'Section')}: ${targetSecName})`
                  : classId
                    ? `${targetClassName} (${t('allSections', 'All Sections')})`
                    : targetClassName;

                const slotStart = formatTime12(
                  cSlot.start_time ? cSlot.start_time.slice(0, 5) : '',
                  { lang: language as any, numeralSystem: numeralSystem as any }
                );
                const slotEnd = formatTime12(
                  cSlot.end_time ? cSlot.end_time.slice(0, 5) : '',
                  { lang: language as any, numeralSystem: numeralSystem as any }
                );

                return (
                  <div
                    key={cSlot.id || `${cSlot.period_name}-${cSlot.start_time}`}
                    className="flex items-start gap-2 text-xs theme-text-secondary bg-rose-500/10 border-0 px-3.5 py-2.5 rounded-2xl leading-relaxed"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 mt-1.5" />
                    <span className="font-medium text-rose-600 dark:text-rose-400">
                      {t(
                        'timeConflictToast',
                        `Time conflict: Overlaps with "${cSlot.period_name}" in ${scopeLabel} (${slotStart} to ${slotEnd}).`,
                        {
                          name: cSlot.period_name,
                          scope: scopeLabel,
                          start: slotStart,
                          end: slotEnd,
                        }
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {isInvalidTimeRange && (
            <div className="flex items-center gap-2 text-xs theme-text-secondary bg-amber-500/10 border-0 px-3.5 py-2.5 rounded-2xl animate-fade-in">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
              <span>{t('invalidTimeRangeMsg', 'End time must be later than start time.')}</span>
            </div>
          )}
        </DrawerSection>

        {/* 2. Academic Scope & Effective Date */}
        <DrawerSection title={t('academicScopeSectionTitle', 'Academic Scope & Effective Date')} icon={ClockIcon}>
          <AcademicScopePicker
            departmentId={formData.department}
            onDepartmentChange={(val: string) => {
              const newDept = val || '';
              let nextClass = formData.student_class;
              if (newDept && nextClass) {
                const clsObj = classes.find((c) => String(c.id) === String(nextClass));
                const clsDept = clsObj?.department !== undefined ? clsObj.department : clsObj?.department_id;
                const deptId = clsDept
                  ? typeof clsDept === 'object'
                    ? String(clsDept.id || '')
                    : String(clsDept)
                  : '';
                if (deptId !== String(newDept)) nextClass = '';
              }
              setFormData((prev) => ({
                ...prev,
                department: newDept,
                student_class: nextClass,
                section: nextClass ? prev.section : '',
              }));
              if (!nextClass) setSectionScope('ALL');
            }}
            classId={formData.student_class}
            onClassChange={(val: string) => {
              const newClassId = val === 'ALL' || !val ? '' : val;
              let nextDept = formData.department;
              if (newClassId) {
                const clsObj = classes.find((c) => String(c.id) === String(newClassId));
                const clsDept = clsObj?.department !== undefined ? clsObj.department : clsObj?.department_id;
                const deptId = clsDept
                  ? typeof clsDept === 'object'
                    ? String(clsDept.id || '')
                    : String(clsDept)
                  : '';
                if (deptId && !nextDept) nextDept = deptId;
              }
              setFormData((prev) => ({
                ...prev,
                department: nextDept,
                student_class: newClassId,
                section: '',
              }));
              setSectionScope('ALL');
            }}
            sectionScope={sectionScope}
            onSectionScopeChange={setSectionScope}
            sectionId={formData.section}
            onSectionChange={(val: string) => setFormData((prev) => ({ ...prev, section: val || '' }))}
            departments={departments}
            classes={classes}
            sections={sections}
            requiredClass={false}
            showPeriod={false}
          />

          <TeacherSelect
            label={t('assignedTeacherLabel', 'Assigned Teacher (Optional)')}
            value={formData.teacher}
            onChange={(val: string) =>
              setFormData((prev) => ({ ...prev, teacher: String(val || '') }))
            }
            valueKey="id"
            onlyTeachers={true}
            allowAll={true}
            allLabel={t('noSpecificTeacher', 'No Specific Teacher')}
            allValue=""
            searchable={false}
          />

          <ReusableCalendar
            label={t('effectiveFromLabel', 'Effective From Date')}
            selectedDate={formData.effective_from || ''}
            onSelectDate={(val: string) =>
              setFormData((prev) => ({ ...prev, effective_from: val }))
            }
            placeholder={t('selectEffectiveDate', 'Select Effective Date')}
          />
        </DrawerSection>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          isSaveDisabled={!canSave}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={isEdit ? t('saveChanges', 'Save Changes') : t('addPeriodSlot', 'Add Period Slot')}
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
