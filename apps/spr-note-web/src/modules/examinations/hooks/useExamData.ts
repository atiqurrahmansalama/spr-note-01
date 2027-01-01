import { useState, useEffect, useMemo, useCallback } from 'react';
import { useTenant } from '../../../context/TenantContext';
import { useAcademicData } from '@/hooks/useAcademicData';
import { examStore } from '@/stores/examStore';
import {
  academicYearsStore,
  DEFAULT_ACADEMIC_YEARS,
  curriculumStore,
} from '@/stores/academic';

export interface UseExamDataResult {
  tenantId: string;
  students: any[];
  classes: any[];
  sections: any[];
  departments: any[];
  teachers: any[];
  staff: any[];
  curriculumBooks: any[];
  periodSlots: any[];
  academicYears: any[];
  activeYear: any | null;
  academicYearOptions: any[];
  branchOptions: any[];
  departmentOptions: any[];
  classOptions: any[];
  sectionOptions: any[];
  gradingSystemOptions: any[];
  exams: any[];
  gradingSystems: any[];
  examSubjects: any[];
  academicLoading: boolean;
  refreshExamData: () => void;
}

/**
 * useExamData
 * Central custom hook supplying academic scope (Year, Semester, Departments, Classes,
 * Subjects, Grading Systems, Exams) to examination views and forms.
 */
export default function useExamData(): UseExamDataResult {
  const { activeTenantId } = useTenant();
  const tenantId = activeTenantId || 'default';

  const academicData: any = useAcademicData() || {};
  const {
    students = [],
    classes = [],
    sections = [],
    departments = [],
    teachers = [],
    staff = [],
    branches = [],
    loading: academicLoading = false,
  } = academicData;

  const [localAcademicYears, setLocalAcademicYears] = useState<any[]>(() =>
    academicYearsStore.getAcademicYears(tenantId)
  );
  const [localCurriculumBooks, setLocalCurriculumBooks] = useState<any[]>(() =>
    curriculumStore.getItems(tenantId)
  );

  const [exams, setExams] = useState<any[]>(() => examStore.getExams(tenantId));
  const [gradingSystems, setGradingSystems] = useState<any[]>(() =>
    examStore.getGradingSystems(tenantId)
  );
  const [examSubjects, setExamSubjects] = useState<any[]>(() =>
    examStore.getExamSubjects(tenantId)
  );

  const refreshExamData = useCallback(() => {
    setLocalAcademicYears(academicYearsStore.getAcademicYears(tenantId));
    setLocalCurriculumBooks(curriculumStore.getItems(tenantId));
    setExams(examStore.getExams(tenantId));
    setGradingSystems(examStore.getGradingSystems(tenantId));
    setExamSubjects(examStore.getExamSubjects(tenantId));
  }, [tenantId]);

  useEffect(() => {
    refreshExamData();
  }, [refreshExamData]);

  useEffect(() => {
    const handleUpdate = () => refreshExamData();
    const events = [
      'spr_academic_years_updated',
      'spr_departments_updated',
      'spr_department_updated',
      'spr_classes_updated',
      'spr_class_updated',
      'spr_sections_updated',
      'spr_section_updated',
      'spr_branches_updated',
      'spr_teachers_updated',
      'spr_staff_updated',
      'spr_curriculum_updated',
      'spr_curriculum_kitabs_updated',
      'spr_exams_updated',
      'spr_grading_systems_updated',
      'spr_exam_subjects_updated',
    ];

    events.forEach((ev) => window.addEventListener(ev, handleUpdate));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleUpdate));
    };
  }, [refreshExamData]);

  const academicYears = useMemo<any[]>(() => {
    if (localAcademicYears && localAcademicYears.length > 0) return localAcademicYears;
    if (academicData.academicYears && academicData.academicYears.length > 0) {
      return academicData.academicYears;
    }
    return DEFAULT_ACADEMIC_YEARS;
  }, [localAcademicYears, academicData.academicYears]);

  const activeYear = useMemo(() => {
    return academicYears.find((y: any) => y.isCurrent || y.is_active) || academicYears[0] || null;
  }, [academicYears]);

  const academicYearOptions = useMemo(() => {
    return academicYears.map((y: any) => ({
      value: String(y.id || y.academic_year || y.year_code),
      label: `${y.name || y.academic_year || y.year_code}${
        y.isCurrent || y.is_active ? ' (Current Active)' : ''
      }`,
      year: y,
      terms: y.terms || [],
    }));
  }, [academicYears]);

  const branchOptions = useMemo(() => {
    const list = (branches || []).map((b: any) => ({
      value: String(b.id),
      label: b.name || b.branch_name || 'Main Campus',
      branch: b,
    }));
    return [{ value: '', label: 'All Branches (Main Campus)' }, ...list];
  }, [branches]);

  const departmentOptions = useMemo(() => {
    const map = new Map<string, any>();
    (departments || []).forEach((d: any) => {
      const id = String(d.id !== undefined && d.id !== null ? d.id : d.value || '');
      const name = d.name || d.department_name || d.label || 'Department';
      const code = d.code || d.department_code || '';
      map.set(id, { id, name, value: id, label: name, code, department: d });
    });

    (examSubjects || []).forEach((s: any) => {
      if (s.departmentId && s.departmentId !== 'ALL') {
        const id = String(s.departmentId);
        if (!map.has(id)) {
          const name = s.departmentName || `Department ${s.departmentId}`;
          map.set(id, {
            id,
            name,
            value: id,
            label: name,
            code: '',
            department: { id: s.departmentId, name: s.departmentName },
          });
        }
      }
    });

    return Array.from(map.values());
  }, [departments, examSubjects]);

  const classOptions = useMemo(() => {
    const map = new Map<string, any>();
    (classes || []).forEach((c: any) => {
      let deptId: any = null;
      if (c.department !== undefined && c.department !== null) {
        deptId = typeof c.department === 'object' ? c.department.id : c.department;
      } else if (c.department_id !== undefined && c.department_id !== null) {
        deptId = c.department_id;
      } else if (c.department_details && typeof c.department_details === 'object') {
        deptId = c.department_details.id;
      } else if (c.dept_id !== undefined && c.dept_id !== null) {
        deptId = c.dept_id;
      } else if (c.dept !== undefined && c.dept !== null) {
        deptId = typeof c.dept === 'object' ? c.dept.id : c.dept;
      }

      const id = String(c.id !== undefined && c.id !== null ? c.id : c.value || '');
      const name = c.name || c.class_name || c.className || c.label || 'Class';
      const code = c.code || c.class_code || '';
      map.set(id, {
        id,
        name,
        value: id,
        label: name,
        departmentId: deptId !== null && deptId !== undefined ? String(deptId) : null,
        departmentName:
          c.department_name || (typeof c.department === 'object' ? c.department?.name : '') || '',
        code,
        classObj: c,
      });
    });

    (examSubjects || []).forEach((s: any) => {
      if (s.classId) {
        const id = String(s.classId);
        const existing = map.get(id);
        if (!existing) {
          const name = s.className || `Class ${id}`;
          map.set(id, {
            id,
            name,
            value: id,
            label: name,
            departmentId:
              s.departmentId && s.departmentId !== 'ALL' ? String(s.departmentId) : null,
            departmentName: s.departmentName || '',
            code: '',
            classObj: { id: s.classId, name: s.className, department_id: s.departmentId },
          });
        } else if (!existing.departmentId && s.departmentId && s.departmentId !== 'ALL') {
          existing.departmentId = String(s.departmentId);
          if (!existing.departmentName && s.departmentName) {
            existing.departmentName = s.departmentName;
          }
        }
      }
    });

    return Array.from(map.values());
  }, [classes, examSubjects]);

  const sectionOptions = useMemo(() => {
    const map = new Map<string, any>();
    (sections || []).forEach((s: any) => {
      const rawClassId =
        s.class !== undefined
          ? typeof s.class === 'object'
            ? s.class.id
            : s.class
          : s.class_id || s.student_class_id || s.student_class || s.classId;
      const classId = rawClassId
        ? String(typeof rawClassId === 'object' ? rawClassId.id : rawClassId)
        : null;
      const id = String(s.id !== undefined && s.id !== null ? s.id : s.value || '');
      const name = s.section_name || s.name || s.label || 'Section';
      map.set(id, {
        id,
        name,
        section_name: name,
        value: id,
        label: name,
        classId,
        student_class_id: classId,
        sectionObj: s,
      });
    });

    (examSubjects || []).forEach((s: any) => {
      if (s.sectionId && s.sectionId !== 'ALL') {
        const id = String(s.sectionId);
        if (!map.has(id)) {
          const name = s.sectionName || `Section ${id}`;
          map.set(id, {
            id,
            name,
            section_name: name,
            value: id,
            label: name,
            classId: s.classId ? String(s.classId) : null,
            student_class_id: s.classId ? String(s.classId) : null,
            sectionObj: { id: s.sectionId, name: s.sectionName, class_id: s.classId },
          });
        }
      }
    });

    return Array.from(map.values());
  }, [sections, examSubjects]);

  const resolvedCurriculumBooks = useMemo<any[]>(() => {
    if (Array.isArray(localCurriculumBooks) && localCurriculumBooks.length > 0) {
      return localCurriculumBooks;
    }
    const fromTenant = curriculumStore.getItems(tenantId) || [];
    if (fromTenant.length > 0) return fromTenant;
    return curriculumStore.getItems('default') || [];
  }, [localCurriculumBooks, tenantId]);

  const gradingSystemOptions = useMemo(() => {
    return (gradingSystems || []).map((g: any) => ({
      value: g.id,
      label: `${g.name} (${g.code})`,
      system: g,
    }));
  }, [gradingSystems]);

  return useMemo(
    () => ({
      tenantId,
      students,
      classes,
      sections,
      departments,
      teachers: teachers.length > 0 ? teachers : staff,
      staff,
      curriculumBooks: resolvedCurriculumBooks,
      periodSlots: academicData?.periodSlots || [],
      academicYears,
      activeYear,
      academicYearOptions,
      branchOptions,
      departmentOptions,
      classOptions,
      sectionOptions,
      gradingSystemOptions,
      exams,
      gradingSystems,
      examSubjects,
      academicLoading,
      refreshExamData,
    }),
    [
      tenantId,
      students,
      classes,
      sections,
      departments,
      teachers,
      staff,
      resolvedCurriculumBooks,
      academicData?.periodSlots,
      academicYears,
      activeYear,
      academicYearOptions,
      branchOptions,
      departmentOptions,
      classOptions,
      sectionOptions,
      gradingSystemOptions,
      exams,
      gradingSystems,
      examSubjects,
      academicLoading,
      refreshExamData,
    ]
  );
}
