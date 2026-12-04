import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAcademicData } from '@/hooks/useAcademicData';
import {
  doesStudentMatchClass,
  doesStudentMatchDepartment,
} from '@/modules/learning/daily-classroom/utils/dailyClassroomUtils';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { students as studentStore } from '@/utils/localStore';
import { validateBDPhone } from '@/utils/inputValidators';
import { useTenant } from '@/context/TenantContext';
import { readJSON, writeJSON } from '@/stores/coreStore';
import {
  getLocalizedValue,
  hasAnyLanguageContent,
  type LocalizedValue,
} from '@/i18n/localizedEntity';
import { useFormAutoSave } from '@/hooks';
import { useStudentAdmissionTranslation } from '../locales';
import type { QuickAdmissionFormProps } from '../QuickAdmissionForm';

const resolveInitialName = (stu: any, shared: any, param: any): string | LocalizedValue => {
  if (stu) {
    if (stu.name_i18n && typeof stu.name_i18n === 'object' && Object.keys(stu.name_i18n).length > 0) {
      return stu.name_i18n;
    }
    if (stu.bangla_name || stu.details?.name_bn) {
      return {
        en: stu.name_en || stu.name || '',
        bn: stu.bangla_name || stu.details?.name_bn || '',
      };
    }
    return stu.name_en || stu.name || '';
  }
  if (shared?.name_i18n && typeof shared.name_i18n === 'object' && Object.keys(shared.name_i18n).length > 0) {
    return shared.name_i18n;
  }
  if (shared?.name) return shared.name;
  return param || '';
};

export function useQuickAdmission({
  onCancel,
  onSuccess,
  initialValues,
  sharedData,
  setSharedData,
  editingStudent,
}: QuickAdmissionFormProps) {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tenantContext = useTenant();
  const activeTenantId = tenantContext?.activeTenantId || 'default';
  const { t } = useStudentAdmissionTranslation();

  const queryEditId =
    searchParams.get('edit') || searchParams.get('student_id') || searchParams.get('id') || '';
  const isEditing = Boolean(
    sharedData?.is_editing || editingStudent || sharedData?.edit_student_id || queryEditId
  );
  const editStudentId = sharedData?.edit_student_id || editingStudent?.id || queryEditId;

  const returnTo = searchParams.get('returnTo') || '';
  const paramName = searchParams.get('name') || initialValues?.name || '';
  const rawDept = searchParams.get('dept') || initialValues?.department || '';
  const rawClass = searchParams.get('class') || initialValues?.student_class || '';
  const rawSection = searchParams.get('section') || initialValues?.student_section || '';
  const paramDept = rawDept === 'ALL' ? '' : rawDept;
  const paramClass = rawClass === 'ALL' ? '' : rawClass;
  const paramSection = rawSection === 'ALL' ? '' : rawSection;

  const {
    departments = [],
    classes = [],
    sections = [],
    refetch: refetchAcademicData,
  } = useAcademicData() || {};

  const [formData, setFormData] = useState(() => ({
    name: resolveInitialName(editingStudent, sharedData, paramName),
    department:
      sharedData?.department || editingStudent?.department || editingStudent?.department_id || paramDept,
    student_class:
      sharedData?.student_class ||
      (editingStudent?.student_class != null ? String(editingStudent.student_class) : '') ||
      (editingStudent?.class_id ? String(editingStudent.class_id) : '') ||
      paramClass,
    student_section:
      sharedData?.student_section ||
      (editingStudent?.student_section != null ? String(editingStudent.student_section) : '') ||
      (editingStudent?.section != null ? String(editingStudent.section) : '') ||
      (editingStudent?.section_id ? String(editingStudent.section_id) : '') ||
      paramSection,
    admission_date:
      sharedData?.admission_date ||
      editingStudent?.admission_date ||
      new Date().toISOString().split('T')[0],
    guardian_phone:
      sharedData?.guardian_phone ||
      sharedData?.father_phone ||
      editingStudent?.guardian_phone ||
      editingStudent?.details?.guardian_phone ||
      initialValues?.guardian_phone ||
      '',
  }));

  const storageKey = `spr_quick_adm_${activeTenantId || 'default'}`;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: !isEditing && !editingStudent && !sharedData?.is_editing && !sharedData?.edit_student_id,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const lastLoadedStudentIdRef = useRef<string | number | null>(editingStudent?.id || null);

  useEffect(() => {
    if (editingStudent && editingStudent.id && lastLoadedStudentIdRef.current !== editingStudent.id) {
      lastLoadedStudentIdRef.current = editingStudent.id;
      setFormData({
        name: resolveInitialName(editingStudent, null, ''),
        department: editingStudent.department || editingStudent.department_id || '',
        student_class:
          editingStudent.student_class != null
            ? String(editingStudent.student_class)
            : editingStudent.class_id
            ? String(editingStudent.class_id)
            : '',
        student_section:
          editingStudent.student_section != null
            ? String(editingStudent.student_section)
            : editingStudent.section != null
            ? String(editingStudent.section)
            : editingStudent.section_id
            ? String(editingStudent.section_id)
            : '',
        admission_date: editingStudent.admission_date || new Date().toISOString().split('T')[0],
        guardian_phone:
          editingStudent.guardian_phone ||
          editingStudent.details?.guardian_phone ||
          editingStudent.father_phone ||
          '',
      });
    }
  }, [editingStudent?.id]);

  const applyFieldCascade = (prev: any, field: string, value: any) => {
    const next = { ...prev, [field]: value ?? '' };
    if (field === 'department') {
      next.student_class = '';
      next.student_section = '';
    } else if (field === 'student_class') {
      next.student_section = '';
    } else if (field === 'student_section' && value) {
      const matchedSec = (sections || []).find((s: any) => String(s.id) === String(value));
      if (matchedSec) {
        const secClassId =
          matchedSec.student_class ||
          matchedSec.class_id ||
          (typeof matchedSec.student_class === 'object' ? matchedSec.student_class?.id : null);
        if (secClassId && !next.student_class) {
          next.student_class = String(secClassId);
          const matchedCls = (classes || []).find((c: any) => String(c.id) === String(secClassId));
          if (matchedCls) {
            const clsDeptId =
              matchedCls.department ||
              matchedCls.department_id ||
              (typeof matchedCls.department === 'object' ? matchedCls.department?.id : null);
            if (clsDeptId && !next.department) {
              next.department = String(clsDeptId);
            }
          }
        }
      }
    }
    return next;
  };

  const handleFieldChange = (field: string, rawVal: any) => {
    const value =
      rawVal !== null && typeof rawVal === 'object' && 'target' in rawVal
        ? rawVal.target.value
        : rawVal;
    setFormData((prev) => applyFieldCascade(prev, field, value));
    if (setSharedData) {
      setSharedData((prev: any) => {
        if (!prev) return prev;
        const cascaded = applyFieldCascade(prev, field, value);
        if (field === 'name' && value && typeof value === 'object') {
          cascaded.name_i18n = value;
        }
        return cascaded;
      });
    }
  };

  const departmentOptions = useMemo(
    () =>
      (departments || []).map((d: any) => ({
        value: String(d.id),
        label: d.name || d.department_name || `Department ${d.id}`,
      })),
    [departments]
  );

  const classOptions = useMemo(
    () =>
      (classes || [])
        .filter(
          (c: any) =>
            !formData.department ||
            doesStudentMatchDepartment(c, formData.department, departments, classes)
        )
        .map((c: any) => ({
          value: String(c.id),
          label: c.name || c.class_name || `Class ${c.id}`,
        })),
    [classes, departments, formData.department]
  );

  const sectionOptions = useMemo(
    () =>
      (sections || [])
        .filter(
          (s: any) =>
            !formData.student_class || doesStudentMatchClass(s, formData.student_class, classes)
        )
        .map((s: any) => ({
          value: String(s.id),
          label: s.section_name || s.name || `Section ${s.id}`,
        })),
    [sections, classes, formData.student_class]
  );

  const injectIntoAcademicCache = (student: any, tempIdToRemove?: string) => {
    try {
      const cacheKey = `spr_students_cache_${activeTenantId}`;
      const cached = readJSON(cacheKey, []);
      const filtered = cached.filter(
        (s: any) =>
          String(s.id) !== String(student.id) &&
          (!tempIdToRemove || String(s.id) !== String(tempIdToRemove))
      );
      writeJSON(cacheKey, [student, ...filtered]);
    } catch {}
  };

  const buildRedirectUrl = (baseUrl: string, student: any) => {
    const delimiter = baseUrl.includes('?') ? '&' : '?';
    const redirectParams = new URLSearchParams();
    const nameVal = student?.name_en || student?.name || '';
    const idVal = student?.id || '';
    const deptVal = student?.department || student?.department_id || '';
    const classVal = student?.student_class || student?.class_id || '';
    const secVal =
      student?.student_section ||
      (typeof student?.section === 'object' ? student?.section?.id : student?.section) ||
      student?.section_id ||
      '';
    const groupVal = student?.group_name || student?.section_name || student?.sub || '';

    if (nameVal) redirectParams.set('selectedStudentName', nameVal);
    if (idVal) redirectParams.set('selectedStudentId', String(idVal));
    if (deptVal) redirectParams.set('dept', String(deptVal));
    if (classVal) redirectParams.set('class', String(classVal));
    if (secVal) redirectParams.set('section', String(secVal));
    if (groupVal) redirectParams.set('group', String(groupVal));

    return `${baseUrl}${delimiter}${redirectParams.toString()}`;
  };

  const handleBack = () => {
    if (onCancel) onCancel();
    else if (returnTo) navigate(returnTo, { replace: true });
    else navigate(-1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const hasName =
      typeof formData.name === 'object'
        ? hasAnyLanguageContent(formData.name)
        : Boolean(formData.name && String(formData.name).trim().length > 0);

    if (!hasName) {
      showToast(t('messages.nameRequired', 'Student Name is required'), 'warning');
      return;
    }

    if (formData.guardian_phone && formData.guardian_phone.trim().length > 0) {
      const phoneStr = formData.guardian_phone.trim();
      const cleanDigits = phoneStr.replace(/\D/g, '');
      const isValid =
        validateBDPhone(phoneStr) || (cleanDigits.length >= 10 && cleanDigits.length <= 15);
      if (!isValid) {
        showToast(
          t('messages.guardianPhoneInvalid', 'Please enter a valid 11-digit mobile number'),
          'warning'
        );
        return;
      }
    }

    setIsSubmitting(true);

    const selectedDeptObj = (departments || []).find(
      (d: any) => String(d.id) === String(formData.department)
    );
    const selectedClassObj = (classes || []).find(
      (c: any) => String(c.id) === String(formData.student_class)
    );
    const selectedSectionObj = (sections || []).find(
      (s: any) => String(s.id) === String(formData.student_section)
    );

    const departmentName = selectedDeptObj?.name || selectedDeptObj?.department_name || '';
    const sectionName = selectedSectionObj?.section_name || selectedSectionObj?.name || '';
    const className = selectedClassObj?.name || selectedClassObj?.class_name || '';

    const primaryName = String(
      typeof formData.name === 'object'
        ? getLocalizedValue(formData.name, 'en') ||
            getLocalizedValue(formData.name, 'bn') ||
            Object.values(formData.name || {}).find(Boolean) ||
            ''
        : formData.name || ''
    ).trim();
    const bnName = typeof formData.name === 'object' ? getLocalizedValue(formData.name, 'bn') : '';
    const nameI18n =
      typeof formData.name === 'object' ? formData.name : { en: primaryName, bn: bnName };

    if (isEditing) {
      if (!editStudentId) {
        showToast(t('messages.missingEditId', 'Cannot update student: Student ID is missing.'), 'error');
        setIsSubmitting(false);
        return;
      }

      const targetClass =
        formData.student_class || editingStudent?.student_class || editingStudent?.class_id || null;
      const targetSection =
        formData.student_section ||
        editingStudent?.student_section ||
        editingStudent?.section ||
        editingStudent?.section_id ||
        null;
      const targetDept =
        formData.department || editingStudent?.department || editingStudent?.department_id || null;

      try {
        const res = await fetchWithAuth(`/api/v1/students/${editStudentId}/full-profile/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: primaryName,
            name_en: primaryName,
            bangla_name: bnName,
            name_i18n: nameI18n,
            student_class: targetClass || null,
            section: targetSection || null,
            student_section: targetSection || null,
            education_status:
              className || editingStudent?.education_status || editingStudent?.student_class_name || '',
            admission_date: formData.admission_date || editingStudent?.admission_date || undefined,
            academic_data: {
              admission_date: formData.admission_date || editingStudent?.admission_date || undefined,
            },
            guardian_data: {
              primary_guardian_phone: formData.guardian_phone.trim(),
              guardian_phone: formData.guardian_phone.trim(),
              emergency_contact_phone: formData.guardian_phone.trim(),
            },
          }),
        });

        if (res.ok) {
          const resData = await res.json().catch(() => ({}));
          const updatedStu = {
            ...editingStudent,
            ...resData,
            name: primaryName,
            name_en: primaryName,
            name_i18n: nameI18n,
            department: targetDept || resData.department,
            department_name:
              resData.department_name || departmentName || editingStudent?.department_name,
            student_class: targetClass || resData.student_class,
            student_class_name:
              resData.student_class_name || className || editingStudent?.student_class_name,
            class_name: resData.student_class_name || className || editingStudent?.class_name,
            education_status:
              resData.education_status || className || editingStudent?.education_status,
            student_section: targetSection || resData.student_section,
            section_name: resData.section_name || sectionName || editingStudent?.section_name,
            id: String(resData.id || editStudentId),
          };
          studentStore.update(String(editStudentId), updatedStu);
          injectIntoAcademicCache(updatedStu);
          clearDraft();
          window.dispatchEvent(new CustomEvent('spr_students_updated'));
          window.dispatchEvent(new CustomEvent('spr_student_updated', { detail: updatedStu }));
          refetchAcademicData?.();
          showToast(t('messages.updateSuccess', 'Student profile updated successfully'), 'success');
          if (onSuccess) onSuccess(updatedStu);
          else if (returnTo) navigate(buildRedirectUrl(returnTo, updatedStu), { replace: true });
          else navigate('/groups-students');
        } else {
          showToast('Failed to update student record.', 'error');
        }
      } catch {
        showToast(t('messages.networkError', 'Network connection failed. Please retry.'), 'error');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const localStudentId = `stu_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const generatedUniqId = `STD-${new Date().getFullYear()}-${localStudentId.slice(-4).toUpperCase()}`;

    const newStudentProfile = {
      id: localStudentId,
      uniq_id: generatedUniqId,
      student_id_card_number: generatedUniqId,
      name: primaryName,
      name_en: primaryName,
      bangla_name: bnName,
      name_i18n: nameI18n,
      label: primaryName,
      sub: sectionName || className || '',
      department: formData.department || null,
      department_name: departmentName,
      student_class: formData.student_class || null,
      student_class_name: className,
      class_name: className,
      education_status: className,
      student_section: formData.student_section || null,
      section: formData.student_section || null,
      section_id: formData.student_section || null,
      section_name: sectionName,
      group_name: '',
      session_year: '2026-2027',
      admission_date: formData.admission_date,
      admission_mode: 'QUICK',
      status: 'ACTIVE',
      guardian_phone: formData.guardian_phone.trim(),
      _local: true,
    };

    let savedStudent = newStudentProfile;

    try {
      studentStore.add(newStudentProfile);

      const res = await fetchWithAuth('/api/v1/students/admission/', {
        method: 'POST',
        body: JSON.stringify({
          name: primaryName,
          name_en: primaryName,
          bangla_name: bnName,
          name_i18n: nameI18n,
          admission_mode: 'QUICK',
          status: 'ACTIVE',
          student_class: formData.student_class || null,
          department: formData.department || null,
          student_section: formData.student_section || null,
          section: formData.student_section || null,
          education_status: className,
          academic_data: {
            department: formData.department || null,
            student_class: formData.student_class || null,
            student_section: formData.student_section || null,
            section: formData.student_section || null,
            admission_date: formData.admission_date,
          },
          guardian_data: {
            primary_guardian_phone: formData.guardian_phone.trim(),
            guardian_phone: formData.guardian_phone.trim(),
          },
        }),
      });

      if (res.ok) {
        const resData = await res.json().catch(() => ({}));
        if (resData && resData.id) {
          studentStore.remove(localStudentId);
          const finalSectionId =
            formData.student_section ||
            (typeof resData.section === 'object' ? resData.section?.id : resData.section) ||
            resData.section_id ||
            null;
          const finalSectionName = resData.section_name || sectionName || '';
          savedStudent = {
            ...newStudentProfile,
            ...resData,
            department: formData.department || resData.department || null,
            department_name: resData.department_name || departmentName,
            student_class: formData.student_class || resData.student_class || null,
            student_class_name: resData.student_class_name || className,
            class_name: resData.student_class_name || className,
            education_status: resData.education_status || className,
            student_section: finalSectionId,
            section: finalSectionId,
            section_id: finalSectionId,
            section_name: finalSectionName,
            sub: finalSectionName || className || '',
            uniq_id: resData.uniq_id || resData.student_id_card_number || newStudentProfile.uniq_id,
            student_id_card_number:
              resData.student_id_card_number ||
              resData.uniq_id ||
              newStudentProfile.student_id_card_number,
            id: String(resData.id),
            _local: false,
          };
          studentStore.add(savedStudent);
        }
        showToast(t('messages.enrollSuccess', 'Student admitted successfully'), 'success');
      } else {
        showToast(`"${primaryName}" saved locally. Will sync when online.`, 'info');
      }

      injectIntoAcademicCache(savedStudent, localStudentId);
      clearDraft();
      window.dispatchEvent(new CustomEvent('spr_students_updated'));
      window.dispatchEvent(new CustomEvent('spr_student_admitted', { detail: savedStudent }));
      refetchAcademicData?.();

      if (onSuccess) onSuccess(savedStudent);
      else if (returnTo) navigate(buildRedirectUrl(returnTo, savedStudent), { replace: true });
      else navigate('/groups-students');
    } catch {
      injectIntoAcademicCache(savedStudent);
      clearDraft();
      window.dispatchEvent(new CustomEvent('spr_students_updated'));
      window.dispatchEvent(new CustomEvent('spr_student_admitted', { detail: savedStudent }));
      if (onSuccess) onSuccess(savedStudent);
      else if (returnTo) navigate(buildRedirectUrl(returnTo, savedStudent), { replace: true });
      else navigate('/groups-students');
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    formData,
    isEditing,
    isSubmitting,
    autoSaveStatus,
    lastSavedAt,
    departmentOptions,
    classOptions,
    sectionOptions,
    handleFieldChange,
    handleBack,
    handleSubmit,
    navigate,
  };
}
