import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpenIcon,
  TrashIcon,
  PlusIcon,
  CheckIcon,
  CalendarIcon,
  TimerIcon,
} from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import ProgressBar from '@/components/ui/ProgressBar';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import AcademicScopePicker from '@/components/common/AcademicScopePicker';
import RoutineScheduleModePicker from '@/components/common/RoutineScheduleModePicker';
import { TeacherSelect, SubjectSelect } from '@/components/selectors';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useAcademicData } from '@/hooks/useAcademicData';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';
import { curriculumStore, academicYearsStore } from '@/utils/localStore';
import { weeklyHolidaysStore } from '@/stores/calendar';
import { fetchWithAuth } from '@/utils/authService';
import { useRoutineCurriculumTranslation } from '../locales';
import type { PeriodSlot, SyllabusItem, SyllabusVolume } from '../types';

export interface SyllabusDrawerFormProps {
  item?: SyllabusItem | null;
  activeTenantId?: string;
  departments?: any[];
  classes?: any[];
  sections?: any[];
  teachers?: any[];
  periodSlots?: PeriodSlot[];
  onSaveSuccess?: () => void;
  onSaved?: () => void;
  onCancel?: () => void;
}

interface SyllabusFormState {
  name: string;
  name_i18n?: Record<string, string>;
  subject: string;
  departmentId: string;
  departmentName: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  periodSlotId: string;
  periodName: string;
  scheduleType: string;
  scheduleDays: string[];
  teacherId: string;
  teacherName: string;
  semesters: string[];
  semester: string;
  hasVolumes: boolean;
  volumes: SyllabusVolume[];
  startPage: number | string;
  endPage: number | string;
  startChapter: string;
  endChapter: string;
  currentPage: number | string;
  targetDate: string;
  notes: string;
  notes_i18n?: Record<string, string>;
}

export default function SyllabusDrawerForm({
  item = null,
  activeTenantId,
  departments = [],
  classes = [],
  sections: propSections = [],
  teachers = [],
  periodSlots: propPeriodSlots = [],
  onSaveSuccess,
  onSaved,
  onCancel,
}: SyllabusDrawerFormProps) {
  const { showToast } = useToast();
  const { t, formatNumber, language } = useRoutineCurriculumTranslation();
  const { activeTenant, activeTenantId: contextTenantId } = useTenant();
  const effectiveTenantId =
    activeTenantId ||
    (contextTenantId && contextTenantId !== 'ALL' ? String(contextTenantId) : '') ||
    (activeTenant?.id ? String(activeTenant.id) : 'default');
  const isEdit = Boolean(item?.id);
  const draftStorageKey = `spr_syllabus_draft_${effectiveTenantId}`;

  const {
    classes: academicClasses,
    sections: academicSections,
    periodSlots: academicPeriodSlots,
  } = useAcademicData();

  const [internalDepartments, setInternalDepartments] = useState<any[]>([]);
  const [internalSections, setInternalSections] = useState<any[]>([]);
  const [internalPeriods, setInternalPeriods] = useState<PeriodSlot[]>([]);

  useEffect(() => {
    let isMounted = true;
    const tenantParam =
      effectiveTenantId && effectiveTenantId !== 'default' && effectiveTenantId !== 'ALL'
        ? `&institution=${effectiveTenantId}`
        : '';

    const fetchLookups = async () => {
      try {
        const [deptRes, secRes, slotRes] = await Promise.allSettled([
          departments.length === 0
            ? fetchWithAuth(`/api/v1/departments/?page_size=500&all=true${tenantParam}`)
            : Promise.resolve(null),
          propSections.length === 0
            ? fetchWithAuth(`/api/v1/academy/sections/?page_size=500&all=true${tenantParam}`)
            : Promise.resolve(null),
          propPeriodSlots.length === 0
            ? fetchWithAuth(`/api/v1/academy/periods/?page_size=500&all=true${tenantParam}`)
            : Promise.resolve(null),
        ]);
        if (deptRes.status === 'fulfilled' && deptRes.value && deptRes.value.ok && isMounted) {
          const d = await deptRes.value.json();
          setInternalDepartments(Array.isArray(d) ? d : d.results || []);
        }
        if (secRes.status === 'fulfilled' && secRes.value && secRes.value.ok && isMounted) {
          const d = await secRes.value.json();
          setInternalSections(Array.isArray(d) ? d : d.results || []);
        }
        if (slotRes.status === 'fulfilled' && slotRes.value && slotRes.value.ok && isMounted) {
          const d = await slotRes.value.json();
          setInternalPeriods(Array.isArray(d) ? d : d.results || []);
        }
      } catch {}
    };
    fetchLookups();
    return () => {
      isMounted = false;
    };
  }, [effectiveTenantId, departments.length, propSections.length, propPeriodSlots.length]);

  const effectiveDepartments = departments.length > 0 ? departments : internalDepartments;
  const effectiveClasses = classes.length > 0 ? classes : academicClasses || [];
  const effectiveSections =
    propSections.length > 0
      ? propSections
      : academicSections && academicSections.length > 0
        ? academicSections
        : internalSections;
  const effectivePeriodSlots =
    propPeriodSlots.length > 0
      ? propPeriodSlots
      : academicPeriodSlots && academicPeriodSlots.length > 0
        ? academicPeriodSlots
        : internalPeriods;

  const availableSemesters = useMemo<string[]>(() => {
    try {
      const terms = academicYearsStore.getConfiguredTerms(effectiveTenantId);
      if (Array.isArray(terms) && terms.length > 0) {
        return terms.map((t: any) => t.name || t.label || String(t));
      }
    } catch {}
    return ['1st Semester', '2nd Semester', 'Final Term', 'Annual Syllabus'];
  }, [effectiveTenantId]);

  const defaultWorkingDays = useMemo<string[]>(() => {
    return weeklyHolidaysStore.getWorkingDayCodes(effectiveTenantId, true);
  }, [effectiveTenantId]);

  const [sectionScope, setSectionScope] = useState<'ALL' | 'SPECIFIC'>(() =>
    item?.sectionId ? 'SPECIFIC' : 'ALL'
  );

  const [formData, setFormData] = useState<SyllabusFormState>({
    name: '',
    name_i18n: { en: '', bn: '', ar: '', ur: '' },
    subject: '',
    departmentId: '',
    departmentName: '',
    classId: '',
    className: '',
    sectionId: '',
    sectionName: '',
    periodSlotId: '',
    periodName: '',
    scheduleType: 'FULL_WEEK',
    scheduleDays: defaultWorkingDays,
    teacherId: '',
    teacherName: '',
    semesters: ['1st Semester'],
    semester: '1st Semester',
    hasVolumes: false,
    volumes: [
      {
        id: 'vol_1',
        name: 'Volume 1',
        startPage: 1,
        endPage: 150,
        startChapter: '',
        endChapter: '',
        semester: '1st Semester',
      },
    ],
    startPage: 1,
    endPage: 150,
    startChapter: '',
    endChapter: '',
    currentPage: 0,
    targetDate: '',
    notes: '',
    notes_i18n: { en: '', bn: '', ar: '', ur: '' },
  });

  const [customSemesterInput, setCustomSemesterInput] = useState<string>('');
  const [showCustomSemester, setShowCustomSemester] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [hasDraftHydrated, setHasDraftHydrated] = useState<boolean>(false);

  useEffect(() => {
    if (item) {
      const initialSemesters =
        Array.isArray(item.semesters) && item.semesters.length > 0
          ? item.semesters
          : item.semester
            ? item.semester
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : ['1st Semester'];

      const initialVolumes: SyllabusVolume[] =
        Array.isArray(item.volumes) && item.volumes.length > 0
          ? item.volumes.map((v) => ({
              ...v,
              startChapter: v.startChapter || '',
              endChapter: v.endChapter || '',
            }))
          : [
              {
                id: 'vol_1',
                name: item.hasVolumes ? 'Volume 1' : 'Single Volume',
                startPage: Number(item.startPage) || 1,
                endPage: Number(item.endPage) || 150,
                startChapter: item.startChapter || '',
                endChapter: item.endChapter || '',
                semester: initialSemesters[0] || '1st Semester',
              },
            ];

      const initialScheduleDays =
        Array.isArray(item.scheduleDays) && item.scheduleDays.length > 0
          ? item.scheduleDays
          : defaultWorkingDays;

      const initialScheduleType = item.scheduleType
        ? item.scheduleType
        : item.scheduleDays && item.scheduleDays.length < defaultWorkingDays.length
          ? 'SPLIT_DAYS'
          : 'FULL_WEEK';

      const matchedClass = effectiveClasses.find((c: any) => String(c.id) === String(item.classId));
      const clsDept =
        matchedClass?.department !== undefined ? matchedClass.department : matchedClass?.department_id;
      const deptId =
        item.departmentId ||
        item.department ||
        (clsDept ? (typeof clsDept === 'object' ? String(clsDept.id || '') : String(clsDept)) : '');
      const matchedDept = effectiveDepartments.find((d: any) => String(d.id) === String(deptId));

      setSectionScope(item.sectionId ? 'SPECIFIC' : 'ALL');

      setFormData({
        name: item.name || '',
        name_i18n: normalizeLocalizedValue((item as any).name_i18n || item.name || '', language),
        subject: item.subject || '',
        departmentId: deptId ? String(deptId) : '',
        departmentName: item.departmentName || matchedDept?.name || matchedClass?.department_name || '',
        classId: item.classId ? String(item.classId) : '',
        className:
          item.className || (matchedClass ? matchedClass.name || matchedClass.class_name : ''),
        sectionId: item.sectionId ? String(item.sectionId) : '',
        sectionName: item.sectionName || '',
        periodSlotId: item.periodSlotId ? String(item.periodSlotId) : '',
        periodName: item.periodName || '',
        scheduleType: initialScheduleType,
        scheduleDays: initialScheduleDays,
        teacherId: item.teacherId ? String(item.teacherId) : '',
        teacherName: item.teacherName || '',
        semesters: initialSemesters,
        semester: initialSemesters.join(', ') || item.semester || '',
        hasVolumes: Boolean(item.hasVolumes || (item.volumes && item.volumes.length > 1)),
        volumes: initialVolumes,
        startPage: Number(item.startPage) || 1,
        endPage: Number(item.endPage) || 150,
        startChapter: item.startChapter || '',
        endChapter: item.endChapter || '',
        currentPage: Number(item.currentPage) || 0,
        targetDate: item.targetDate || '',
        notes: item.notes || '',
        notes_i18n: normalizeLocalizedValue((item as any).notes_i18n || item.notes || '', language),
      });
    } else {
      const firstClass = effectiveClasses.length > 0 ? effectiveClasses[0] : null;
      const firstClassDept =
        firstClass?.department !== undefined ? firstClass.department : firstClass?.department_id;
      const firstDeptId = firstClassDept
        ? typeof firstClassDept === 'object'
          ? String(firstClassDept.id || '')
          : String(firstClassDept)
        : '';
      const matchedDept = effectiveDepartments.find((d: any) => String(d.id) === String(firstDeptId));

      setSectionScope('ALL');
      try {
        const savedDraftRaw = localStorage.getItem(draftStorageKey);
        if (savedDraftRaw) {
          const parsedDraft = JSON.parse(savedDraftRaw);
          if (parsedDraft && typeof parsedDraft === 'object') {
            setFormData((prev) => ({
              ...prev,
              ...parsedDraft,
              departmentId: parsedDraft.departmentId ?? (firstDeptId || ''),
              departmentName: parsedDraft.departmentName ?? (matchedDept ? matchedDept.name : firstClass?.department_name || ''),
              classId: parsedDraft.classId ?? (firstClass ? String(firstClass.id) : ''),
              className: parsedDraft.className ?? (firstClass ? firstClass.name || firstClass.class_name : ''),
              scheduleDays: Array.isArray(parsedDraft.scheduleDays) && parsedDraft.scheduleDays.length > 0 ? parsedDraft.scheduleDays : defaultWorkingDays,
            }));
            if (parsedDraft.sectionId) setSectionScope('SPECIFIC');
            setAutoSaveStatus('saved');
            setHasDraftHydrated(true);
            return;
          }
        }
      } catch {}

      setFormData({
        name: '',
        name_i18n: { en: '', bn: '', ar: '', ur: '' },
        subject: '',
        departmentId: firstDeptId || '',
        departmentName: matchedDept ? matchedDept.name : firstClass?.department_name || '',
        classId: firstClass ? String(firstClass.id) : '',
        className: firstClass ? firstClass.name || firstClass.class_name : '',
        sectionId: '',
        sectionName: '',
        periodSlotId: '',
        periodName: '',
        scheduleType: 'FULL_WEEK',
        scheduleDays: defaultWorkingDays,
        teacherId: '',
        teacherName: '',
        semesters: ['1st Semester'],
        semester: '1st Semester',
        hasVolumes: false,
        volumes: [
          {
            id: 'vol_1',
            name: 'Volume 1',
            startPage: 1,
            endPage: 150,
            startChapter: '',
            endChapter: '',
            semester: '1st Semester',
          },
        ],
        startPage: 1,
        endPage: 150,
        startChapter: '',
        endChapter: '',
        currentPage: 0,
        targetDate: '',
        notes: '',
        notes_i18n: { en: '', bn: '', ar: '', ur: '' },
      });
      setHasDraftHydrated(true);
    }
  }, [item, defaultWorkingDays, effectiveClasses, effectiveDepartments, draftStorageKey, language]);

  // Tenant-scoped autosave draft for Add mode
  useEffect(() => {
    if (isEdit || !hasDraftHydrated) return;
    const hasMeaningfulInput = Boolean(
      formData.name?.trim() || formData.subject?.trim() || formData.notes?.trim()
    );
    if (!hasMeaningfulInput) return;

    setAutoSaveStatus('saving');
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(formData));
        setAutoSaveStatus('saved');
        setLastSavedAt(new Date());
      } catch {
        setAutoSaveStatus('idle');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [formData, isEdit, hasDraftHydrated, draftStorageKey]);

  const availableSections = useMemo(() => {
    if (!formData.classId) return [];
    return effectiveSections.filter((sec: any) => {
      const rawSecClass =
        sec.student_class !== undefined
          ? sec.student_class
          : sec.student_class_id || sec.class_id || sec.class;
      const secClassId = rawSecClass
        ? typeof rawSecClass === 'object'
          ? String(rawSecClass.id || '')
          : String(rawSecClass)
        : '';
      return secClassId === String(formData.classId);
    });
  }, [effectiveSections, formData.classId]);

  const hasSectionsForClass = availableSections.length > 0;

  const filteredPeriods = useMemo(() => {
    return effectivePeriodSlots.filter((p) => {
      if (!formData.classId) return true;

      const rawSlotClass =
        p.student_class !== undefined ? p.student_class : p.student_class_id || (p as any).class_id;
      const slotClassId = rawSlotClass
        ? typeof rawSlotClass === 'object'
          ? String((rawSlotClass as any).id || '')
          : String(rawSlotClass)
        : '';

      if (!slotClassId) return true;
      if (slotClassId !== String(formData.classId)) return false;
      if (!hasSectionsForClass) return true;

      const rawSlotSec = p.section !== undefined ? p.section : p.section_id;
      const slotSecId = rawSlotSec
        ? typeof rawSlotSec === 'object'
          ? String((rawSlotSec as any).id || '')
          : String(rawSlotSec)
        : '';

      if (!slotSecId) return true;
      if (sectionScope === 'SPECIFIC' && formData.sectionId) {
        return slotSecId === String(formData.sectionId);
      }
      return false;
    });
  }, [effectivePeriodSlots, formData.classId, formData.sectionId, sectionScope, hasSectionsForClass]);

  const periodOptions = useMemo(() => {
    return [
      { value: '', label: t('unassignedGeneralSlot', 'Unassigned / General Slot') },
      ...filteredPeriods.map((p) => {
        const timeStr =
          p.start_time && p.end_time ? ` (${p.start_time.slice(0, 5)} - ${p.end_time.slice(0, 5)})` : '';

        const rawSec = p.section !== undefined ? p.section : p.section_id;
        const secId = rawSec
          ? typeof rawSec === 'object'
            ? String((rawSec as any).id || '')
            : String(rawSec)
          : '';
        const secName =
          p.section_name ||
          (typeof rawSec === 'object' ? (rawSec as any)?.section_name : null) ||
          (secId ? effectiveSections.find((s: any) => String(s.id) === secId)?.section_name : null);
        const secBadge = secName ? ` · ${secName}` : '';
        const localizedPeriodName =
          getLocalizedValue((p as any).period_name_i18n, language) || p.period_name || t('periodSlotEntityType', 'Period');

        return {
          value: String(p.id),
          label: `${localizedPeriodName}${timeStr}${secBadge}`,
        };
      }),
    ];
  }, [filteredPeriods, effectiveSections, language, t]);

  const handlePeriodChange = (newPeriodId: string) => {
    const matched = effectivePeriodSlots.find((p) => String(p.id) === String(newPeriodId));
    setFormData((prev) => ({
      ...prev,
      periodSlotId: newPeriodId,
      periodName: matched ? matched.period_name : '',
    }));
  };

  const handleDepartmentChange = (val: string) => {
    const newDeptId = val || '';
    const matchedDept = effectiveDepartments.find((d: any) => String(d.id) === String(newDeptId));
    let nextClassId = formData.classId;
    let nextClassName = formData.className;

    if (newDeptId && nextClassId) {
      const clsObj = effectiveClasses.find((c: any) => String(c.id) === String(nextClassId));
      const clsDept = clsObj?.department !== undefined ? clsObj.department : clsObj?.department_id;
      const deptId = clsDept
        ? typeof clsDept === 'object'
          ? String(clsDept.id || '')
          : String(clsDept)
        : '';
      if (deptId && deptId !== String(newDeptId)) {
        nextClassId = '';
        nextClassName = '';
      }
    }

    setFormData((prev) => ({
      ...prev,
      departmentId: newDeptId,
      departmentName: matchedDept ? matchedDept.name : '',
      classId: nextClassId,
      className: nextClassName,
      sectionId: nextClassId ? prev.sectionId : '',
      sectionName: nextClassId ? prev.sectionName : '',
    }));
    if (!nextClassId) setSectionScope('ALL');
  };

  const handleClassChange = (newClassId: string) => {
    const matched = effectiveClasses.find((c: any) => String(c.id) === String(newClassId));
    let nextDeptId = formData.departmentId;
    let nextDeptName = formData.departmentName;

    if (matched) {
      const clsDept = matched.department !== undefined ? matched.department : matched.department_id;
      const deptId = clsDept
        ? typeof clsDept === 'object'
          ? String(clsDept.id || '')
          : String(clsDept)
        : '';
      if (deptId && !nextDeptId) {
        nextDeptId = deptId;
        const matchedDept = effectiveDepartments.find((d: any) => String(d.id) === String(deptId));
        nextDeptName = matchedDept?.name || matched.department_name || '';
      }
    }

    setFormData((prev) => ({
      ...prev,
      classId: newClassId,
      className: matched ? matched.name || matched.class_name : prev.className,
      departmentId: nextDeptId,
      departmentName: nextDeptName,
      sectionId: '',
      sectionName: '',
      periodSlotId: '',
      periodName: '',
    }));
    setSectionScope('ALL');
  };

  const handleTeacherChange = (newTeacherId: string, teacherObj?: any) => {
    const normalizedId = newTeacherId === 'ALL' ? '' : String(newTeacherId || '');
    const tName = teacherObj
      ? teacherObj.name_en ||
        teacherObj.name ||
        teacherObj.user_name ||
        teacherObj.full_name ||
        ''
      : '';
    setFormData((prev) => ({
      ...prev,
      teacherId: normalizedId,
      teacherName: normalizedId ? tName.replace(/\(.*?\)/g, '').trim() : '',
    }));
  };

  const toggleSemester = (semName: string) => {
    const isSelected = formData.semesters.includes(semName);
    if (isSelected && formData.semesters.length === 1) {
      showToast(t('atLeastOneSemesterToast', 'At least one semester must be selected.'), 'warning');
      return;
    }

    setFormData((prev) => {
      const exists = prev.semesters.includes(semName);
      if (exists && prev.semesters.length <= 1) return prev;
      const updated = exists
        ? prev.semesters.filter((s) => s !== semName)
        : [...prev.semesters, semName];
      return {
        ...prev,
        semesters: updated,
        semester: updated.join(', '),
      };
    });
  };

  const handleAddCustomSemester = (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!customSemesterInput.trim()) return;
    const clean = customSemesterInput.trim();
    if (!formData.semesters.includes(clean)) {
      setFormData((prev) => {
        const updated = [...prev.semesters, clean];
        return {
          ...prev,
          semesters: updated,
          semester: updated.join(', '),
        };
      });
    }
    setCustomSemesterInput('');
    setShowCustomSemester(false);
  };

  const handleAddVolume = () => {
    const nextIdx = (formData.volumes || []).length + 1;
    const newVol: SyllabusVolume = {
      id: `vol_${Date.now()}_${nextIdx}`,
      name: `Volume ${nextIdx}`,
      startPage: 1,
      endPage: 100,
      startChapter: '',
      endChapter: '',
      semester: formData.semesters[0] || '1st Semester',
    };
    setFormData((prev) => ({
      ...prev,
      hasVolumes: true,
      volumes: [...(prev.volumes || []), newVol],
    }));
  };

  const handleRemoveVolume = (volId: string) => {
    setFormData((prev) => {
      const filtered = (prev.volumes || []).filter((v) => v.id !== volId);
      return {
        ...prev,
        volumes: filtered,
        hasVolumes: filtered.length > 1,
      };
    });
  };

  const handleUpdateVolume = (volId: string, field: keyof SyllabusVolume, val: any) => {
    setFormData((prev) => ({
      ...prev,
      volumes: (prev.volumes || []).map((v) => (v.id === volId ? { ...v, [field]: val } : v)),
    }));
  };

  const aggregateVolumeStats = useMemo(() => {
    if (!formData.hasVolumes) {
      const s = Number(formData.startPage) || 1;
      const e = Number(formData.endPage) || s;
      const cur = Number(formData.currentPage) || 0;
      const vol = Math.max(1, e - s + 1);
      const covered = Math.max(0, Math.min(vol, cur >= s ? cur - s + 1 : 0));
      return { totalTargetPages: vol, covered };
    }

    let total = 0;
    (formData.volumes || []).forEach((v) => {
      const s = Number(v.startPage) || 1;
      const e = Number(v.endPage) || s;
      total += Math.max(1, e - s + 1);
    });
    const cur = Number(formData.currentPage) || 0;
    const covered = Math.max(0, Math.min(total, cur));
    return { totalTargetPages: total, covered };
  }, [formData.hasVolumes, formData.startPage, formData.endPage, formData.currentPage, formData.volumes]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!formData.name.trim()) {
      showToast(t('textbookTitleRequiredToast', 'Textbook Title is required.'), 'warning');
      return;
    }
    if (!formData.semesters || formData.semesters.length === 0) {
      showToast(t('atLeastOneSemesterToast', 'At least one semester must be selected.'), 'warning');
      return;
    }
    if (!formData.hasVolumes && Number(formData.endPage || 0) < Number(formData.startPage || 1)) {
      showToast(t('endPageBeforeStartToast', 'Target end page must be greater than or equal to start page.'), 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        name_i18n: formData.name_i18n,
        subject: formData.subject.trim() || 'General Studies',
        departmentId: formData.departmentId || null,
        departmentName: formData.departmentName || null,
        classId: formData.classId || null,
        className: formData.className || 'General Division',
        sectionId:
          formData.classId && sectionScope === 'SPECIFIC' && formData.sectionId
            ? formData.sectionId
            : null,
        sectionName:
          formData.classId && sectionScope === 'SPECIFIC' && formData.sectionName
            ? formData.sectionName
            : null,
        periodSlotId: formData.periodSlotId || null,
        periodName: formData.periodName || null,
        scheduleType: formData.scheduleType || 'FULL_WEEK',
        scheduleDays: formData.scheduleDays || defaultWorkingDays,
        teacherId: formData.teacherId || null,
        teacherName: formData.teacherName || null,
        semesters: formData.semesters,
        semester: formData.semesters.join(', '),
        hasVolumes: formData.hasVolumes,
        volumes: formData.hasVolumes ? formData.volumes : [],
        startPage: formData.hasVolumes
          ? Number(formData.volumes?.[0]?.startPage || 1)
          : Number(formData.startPage || 1),
        endPage: formData.hasVolumes
          ? Number(formData.volumes?.[formData.volumes.length - 1]?.endPage || 150)
          : Number(formData.endPage || 150),
        startChapter: formData.hasVolumes
          ? formData.volumes?.[0]?.startChapter || ''
          : formData.startChapter || '',
        endChapter: formData.hasVolumes
          ? formData.volumes?.[formData.volumes.length - 1]?.endChapter || ''
          : formData.endChapter || '',
        totalPages: aggregateVolumeStats.totalTargetPages,
        currentPage: Number(formData.currentPage || 0),
        targetDate: formData.targetDate || '',
        notes: formData.notes.trim() || '',
        notes_i18n: formData.notes_i18n,
      };

      if (isEdit && item?.id) {
        curriculumStore.updateItem(effectiveTenantId, item.id, payload);
        showToast(
          t('syllabusUpdatedToast', 'Syllabus for "{{name}}" updated successfully.', { name: payload.name }),
          'success'
        );
      } else {
        curriculumStore.addItem(effectiveTenantId, payload);
        try {
          localStorage.removeItem(draftStorageKey);
        } catch {}
        showToast(
          t('syllabusAddedToast', 'Textbook "{{name}}" added to curriculum.', { name: payload.name }),
          'success'
        );
      }

      window.dispatchEvent(new CustomEvent('spr_curriculum_updated'));
      onSaveSuccess?.();
      onSaved?.();
      onCancel?.();
    } catch (err: any) {
      showToast(err?.message || t('syllabusSaveErrorToast', 'Failed to save curriculum item.'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSave = Boolean(formData.name.trim() && formData.semesters.length > 0 && !isSubmitting);
  const completionPct =
    aggregateVolumeStats.totalTargetPages > 0
      ? Math.round((aggregateVolumeStats.covered / aggregateVolumeStats.totalTargetPages) * 100)
      : 0;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 text-left">
        {/* 1. Book & Teacher */}
        <DrawerSection title={t('bookAndSubjectSection', 'Book & Subject')} icon={BookOpenIcon}>
          <CustomInput
            multiLanguage={true}
            label={t('textbookTitleLabel', 'Textbook Title')}
            placeholder={t('textbookTitlePlaceholder', 'e.g. Hidayah, Quduri, Math for Class 5')}
            value={formData.name_i18n}
            onChange={(val: any) => {
              const map = normalizeLocalizedValue(val, language);
              const primary = map.en || getLocalizedValue(map, language) || '';
              setFormData((prev) => ({ ...prev, name: primary, name_i18n: map }));
            }}
            required
          />

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <SubjectSelect
              label={t('subjectDomainLabel', 'Subject / Domain')}
              value={formData.subject}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, subject: val }))}
              placeholder={t('subjectDomainPlaceholder', 'e.g. Fiqh, Nahw, Hifz, Math')}
            />

            <TeacherSelect
              label={t('assignedInstructorLabel', 'Assigned Teacher')}
              value={formData.teacherId}
              onChange={handleTeacherChange}
              teachers={teachers.length > 0 ? teachers : undefined}
              valueKey="user"
              onlyTeachers={true}
              allowAll={true}
              allValue=""
              allLabel={t('unassignedLabel', 'Unassigned')}
              placeholder={t('selectInstructorPlaceholder', 'Select Instructor')}
              searchable={false}
            />
          </div>
        </DrawerSection>

        {/* 2. Academic Scope */}
        <DrawerSection title={t('classRoutineScopeSection', 'Class & Routine Scope')} icon={TimerIcon}>
          <AcademicScopePicker
            departmentId={formData.departmentId}
            onDepartmentChange={handleDepartmentChange}
            classId={formData.classId}
            onClassChange={handleClassChange}
            sectionScope={sectionScope}
            onSectionScopeChange={setSectionScope}
            sectionId={formData.sectionId}
            onSectionChange={(val: string, secObj: any) => {
              setFormData((prev) => ({
                ...prev,
                sectionId: val || '',
                sectionName: secObj ? secObj.section_name || secObj.name : '',
              }));
            }}
            departments={effectiveDepartments}
            classes={effectiveClasses}
            sections={effectiveSections}
            requiredClass={false}
            showPeriod={false}
          />

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <CustomSelect
              label={t('assignedRoutinePeriodLabel', 'Assigned Routine Period')}
              options={periodOptions}
              value={formData.periodSlotId}
              onChange={handlePeriodChange}
              placeholder={t('selectRoutinePeriodPlaceholder', 'Select Routine Period Slot')}
            />

            <RoutineScheduleModePicker
              scheduleType={formData.scheduleType}
              scheduleDays={formData.scheduleDays}
              onChange={({ scheduleType, scheduleDays }: { scheduleType: string; scheduleDays: string[] }) => {
                setFormData((prev) => ({
                  ...prev,
                  scheduleType,
                  scheduleDays,
                }));
              }}
              tenantId={effectiveTenantId}
            />
          </div>
        </DrawerSection>

        {/* 3. Semesters & Page Span */}
        <DrawerSection
          title={t('semestersPageSpanSection', 'Semesters & Page Span')}
          icon={CalendarIcon}
          headerRight={
            <SegmentedSwitch<'single' | 'split'>
              size="xs"
              value={formData.hasVolumes ? 'split' : 'single'}
              onChange={(modeVal) => {
                const nextHasVolumes = modeVal === 'split';
                setFormData((prev) => ({
                  ...prev,
                  hasVolumes: nextHasVolumes,
                  volumes: nextHasVolumes
                    ? prev.volumes && prev.volumes.length > 0
                      ? prev.volumes
                      : [
                          {
                            id: 'vol_1',
                            name: `${t('volumeLabel', 'Volume')} 1`,
                            startPage: prev.startPage,
                            endPage: prev.endPage,
                            startChapter: prev.startChapter,
                            endChapter: prev.endChapter,
                            semester: prev.semesters[0],
                          },
                        ]
                    : prev.volumes,
                }));
              }}
              options={[
                { value: 'single', label: t('singleVolumeLabel', 'Single Volume') },
                { value: 'split', label: t('splitVolumesLabel', 'Split Volumes') },
              ]}
            />
          }
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold theme-text-primary">
                {t('targetTermsLabel', 'Target Semester / Terms')}{' '}
                <span className="theme-danger">*</span>
              </label>
              <button
                type="button"
                onClick={() => setShowCustomSemester(!showCustomSemester)}
                className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer transition-colors"
              >
                {showCustomSemester
                  ? t('cancelCustomTermBtn', 'Cancel Custom')
                  : t('addCustomTermBtn', '+ Add Custom Term')}
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-0.5">
              {availableSemesters.map((semName) => {
                const isSelected = formData.semesters.includes(semName);
                return (
                  <button
                    key={semName}
                    type="button"
                    onClick={() => toggleSemester(semName)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border-0 ring-0 flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent'
                        : 'theme-bg-app hover:theme-bg-elevated/40 theme-text-secondary hover:theme-text-primary'
                    }`}
                  >
                    <span>{semName}</span>
                    {isSelected && (
                      <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shrink-0">
                        <CheckIcon className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {showCustomSemester && (
              <div className="flex items-center gap-2 pt-1.5 animate-fade-in">
                <CustomInput
                  placeholder={t('customTermPlaceholder', 'Type custom term e.g. Midterm 2026...')}
                  value={customSemesterInput}
                  onChange={setCustomSemesterInput}
                  className="text-xs"
                />
                <CustomButton
                  type="button"
                  variant="sub"
                  size="sm"
                  onClick={handleAddCustomSemester}
                >
                  {t('addBtn', 'Add')}
                </CustomButton>
              </div>
            )}
          </div>

          {!formData.hasVolumes ? (
            <div className="space-y-3.5 animate-fade-in">
              <div className="grid grid-cols-2 gap-3.5">
                <CustomInput
                  label={t('startPageLabel', 'Start Page')}
                  type="number"
                  min={1}
                  value={formData.startPage}
                  onChange={(val: string) =>
                    setFormData((prev) => ({
                      ...prev,
                      startPage: val === '' ? '' : Math.max(1, Number(val)),
                    }))
                  }
                  placeholder="1"
                  required
                />
                <CustomInput
                  label={t('targetEndPageLabel', 'Target End Page')}
                  type="number"
                  min={1}
                  value={formData.endPage}
                  onChange={(val: string) =>
                    setFormData((prev) => ({
                      ...prev,
                      endPage: val === '' ? '' : Math.max(1, Number(val)),
                    }))
                  }
                  placeholder="150"
                  required
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
                <CustomInput
                  label={t('startChapterLabel', 'Start Chapter')}
                  value={formData.startChapter}
                  onChange={(val: string) => setFormData((prev) => ({ ...prev, startChapter: val }))}
                  placeholder="e.g. Kitab al-Salah"
                />
                <CustomInput
                  label={t('endChapterLabel', 'End Chapter')}
                  value={formData.endChapter}
                  onChange={(val: string) => setFormData((prev) => ({ ...prev, endChapter: val }))}
                  placeholder="e.g. Kitab al-Sawm"
                />
              </div>

              <div className="rounded-2xl theme-bg-app border-0 px-3.5 py-2.5 flex items-center justify-between text-xs theme-text-secondary">
                <span>{t('totalTargetPagesLabel', 'Total Target Pages')}</span>
                <strong className="theme-text-primary font-bold font-mono text-sm">
                  {formatNumber(aggregateVolumeStats.totalTargetPages)} {t('pagesUnit', 'pages')}
                </strong>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {(formData.volumes || []).map((vol, idx) => (
                <div
                  key={vol.id || idx}
                  className="p-4 rounded-2xl border-0 theme-bg-app space-y-3.5 animate-fade-in shadow-2xs"
                >
                  <div className="flex items-center justify-between pb-1">
                    <span className="text-xs font-extrabold theme-accent uppercase tracking-wider">
                      {t('volumeLabel', 'Volume')} {formatNumber(idx + 1)}
                    </span>

                    {(formData.volumes || []).length > 1 && (
                      <CustomButton
                        type="button"
                        variant="danger"
                        size="xs"
                        icon={TrashIcon}
                        onClick={() => handleRemoveVolume(vol.id)}
                      >
                        {t('remove', 'Remove')}
                      </CustomButton>
                    )}
                  </div>

                  <CustomInput
                    label={t('volumeTitleLabel', 'Volume Title')}
                    placeholder={`e.g. ${t('volumeLabel', 'Volume')} ${idx + 1}`}
                    value={vol.name}
                    onChange={(val: string) => handleUpdateVolume(vol.id, 'name', val)}
                    required
                  />

                  <div className="grid grid-cols-2 gap-3.5">
                    <CustomInput
                      label={t('startPageLabel', 'Start Page')}
                      type="number"
                      min={1}
                      value={vol.startPage}
                      onChange={(val: string) => handleUpdateVolume(vol.id, 'startPage', val)}
                      required
                    />
                    <CustomInput
                      label={t('targetEndPageLabel', 'Target End Page')}
                      type="number"
                      min={1}
                      value={vol.endPage}
                      onChange={(val: string) => handleUpdateVolume(vol.id, 'endPage', val)}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
                    <CustomInput
                      label={t('startChapterLabel', 'Start Chapter')}
                      value={vol.startChapter || ''}
                      onChange={(val: string) => handleUpdateVolume(vol.id, 'startChapter', val)}
                      placeholder="e.g. Kitab al-Salah"
                    />
                    <CustomInput
                      label={t('endChapterLabel', 'End Chapter')}
                      value={vol.endChapter || ''}
                      onChange={(val: string) => handleUpdateVolume(vol.id, 'endChapter', val)}
                      placeholder="e.g. Kitab al-Sawm"
                    />
                  </div>
                </div>
              ))}

              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                <CustomButton
                  type="button"
                  variant="sub"
                  size="sm"
                  icon={PlusIcon}
                  onClick={handleAddVolume}
                >
                  {t('addVolumeBtn', 'Add Volume')}
                </CustomButton>
                <span className="text-xs theme-text-secondary font-medium">
                  {t('totalTargetPagesLabel', 'Total')}:{' '}
                  <strong className="theme-text-primary font-bold font-mono text-sm">
                    {formatNumber(formData.volumes?.length || 0)} {t('volumesCountLabel', 'Volumes')} ·{' '}
                    {formatNumber(aggregateVolumeStats.totalTargetPages)} {t('pagesUnit', 'pages')}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {isEdit && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5 items-end">
                <CustomInput
                  label={t('currentCompletedPage', 'Current Completed Page')}
                  type="number"
                  min={0}
                  max={aggregateVolumeStats.totalTargetPages || 9999}
                  value={formData.currentPage}
                  onChange={(val: string) => {
                    if (val === '') {
                      setFormData((prev) => ({ ...prev, currentPage: '' }));
                      return;
                    }
                    const num = Number(val);
                    const maxAllowed = aggregateVolumeStats.totalTargetPages || 9999;
                    if (num > maxAllowed) {
                      setFormData((prev) => ({ ...prev, currentPage: maxAllowed }));
                      showToast(
                        t('currentPageExceedsToast', 'Current page cannot exceed total target pages ({{max}}).', {
                          max: maxAllowed,
                        }),
                        'warning'
                      );
                    } else if (num < 0) {
                      setFormData((prev) => ({ ...prev, currentPage: 0 }));
                    } else {
                      setFormData((prev) => ({ ...prev, currentPage: num }));
                    }
                  }}
                  placeholder="0"
                />

                <div className="p-3 rounded-2xl theme-bg-app border-0 flex items-center justify-between text-xs">
                  <span className="theme-text-secondary font-medium">
                    {t('calculatedCompletion', 'Progress')}:
                  </span>
                  <span className="font-bold theme-text-primary font-mono">
                    {formatNumber(aggregateVolumeStats.covered)} / {formatNumber(aggregateVolumeStats.totalTargetPages)}{' '}
                    ({formatNumber(completionPct)}%)
                  </span>
                </div>
              </div>
              <ProgressBar value={completionPct} max={100} size="sm" />
            </div>
          )}

          <ReusableCalendar
            label={t('targetCompletionDateLabel', 'Target Completion Date')}
            selectedDate={formData.targetDate || ''}
            onSelectDate={(val: string) => setFormData((prev) => ({ ...prev, targetDate: val }))}
            placeholder={t('selectCompletionDatePlaceholder', 'Select Completion Date')}
          />

          <CustomInput
            multiLanguage={true}
            label={t('syllabusScopeNotesLabel', 'Syllabus Scope Notes')}
            type="textarea"
            rows={3}
            value={formData.notes_i18n}
            onChange={(val: any) => {
              const map = normalizeLocalizedValue(val, language);
              const primary = map.en || getLocalizedValue(map, language) || '';
              setFormData((prev) => ({ ...prev, notes: primary, notes_i18n: map }));
            }}
            placeholder={t('syllabusScopeNotesPlaceholder', 'e.g. Volume 1 covers Kitab al-Taharah...')}
            maxLength={300}
          />
        </DrawerSection>

        <DrawerFooter
          onCancel={onCancel}
          cancelLabel={t('cancelLabel', 'Cancel')}
          isSubmitting={isSubmitting}
          isSaveDisabled={!canSave}
          saveLabel={
            isEdit
              ? t('saveChanges', 'Save Changes')
              : t('addToCurriculumBtn', 'Add to Curriculum')
          }
          showAutoSave={!isEdit}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
