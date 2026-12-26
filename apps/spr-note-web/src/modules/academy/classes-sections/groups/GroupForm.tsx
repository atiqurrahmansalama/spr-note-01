import React, { useState, useEffect, useMemo } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useClassesSectionsTranslation } from '../locales';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';
import { GroupIcon, ClassIcon, SectionIcon, TeacherIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import { ClassSelect, SectionSelect, TeacherSelect } from '@/components/selectors';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { useFormAutoSave } from '@/hooks';
import type { GroupFormProps, AcademicClass, GroupFormData } from '../types';

function resolvePrimaryText(map: Record<string, string>, fallback: string, lang: any): string {
  const localized = getLocalizedValue(map, lang)?.trim();
  if (localized) return localized;
  if (fallback.trim()) return fallback.trim();
  const anyVal = Object.values(map || {}).find((v) => typeof v === 'string' && v.trim().length > 0);
  return anyVal ? anyVal.trim() : '';
}

function areGroupValuesEqual(a: GroupFormData, b: GroupFormData): boolean {
  return (
    a.name === b.name &&
    a.code === b.code &&
    a.student_class === b.student_class &&
    a.section === b.section &&
    a.mentor_teacher === b.mentor_teacher &&
    a.order_rank === b.order_rank &&
    a.is_active === b.is_active &&
    JSON.stringify(a.name_i18n || {}) === JSON.stringify(b.name_i18n || {}) &&
    JSON.stringify(a.code_i18n || {}) === JSON.stringify(b.code_i18n || {})
  );
}

export default function GroupForm({
  editingGroup = null,
  classes = [],
  teachers = [],
  defaultClassId = '',
  defaultSectionId = '',
  onSaved,
  onCancel,
}: GroupFormProps) {
  const { showToast } = useToast();
  const { t, language } = useClassesSectionsTranslation();
  const { activeTenantId } = useTenant();
  const isEdit = Boolean(editingGroup?.id);

  const initialValues = useMemo<GroupFormData>(() => {
    if (editingGroup) {
      return {
        name: editingGroup.name || '',
        name_i18n: normalizeLocalizedValue(
          editingGroup.name_i18n || editingGroup.name || '',
          language
        ) as Record<string, string>,
        code: editingGroup.code || '',
        code_i18n: normalizeLocalizedValue(
          editingGroup.code_i18n || editingGroup.code || '',
          language
        ) as Record<string, string>,
        student_class: editingGroup.student_class ? String(editingGroup.student_class) : '',
        section: editingGroup.section ? String(editingGroup.section) : '',
        mentor_teacher: editingGroup.mentor_teacher ? String(editingGroup.mentor_teacher) : '',
        order_rank: editingGroup.order_rank ?? 1,
        is_active: editingGroup.is_active ?? true,
      };
    }
    return {
      name: '',
      name_i18n: {},
      code: '',
      code_i18n: {},
      student_class: defaultClassId
        ? String(defaultClassId)
        : classes[0]?.id
        ? String(classes[0].id)
        : '',
      section: defaultSectionId ? String(defaultSectionId) : '',
      mentor_teacher: '',
      order_rank: 1,
      is_active: true,
    };
  }, [editingGroup, defaultClassId, defaultSectionId, classes, language]);

  const [formData, setFormData] = useState<GroupFormData>(initialValues);

  // Strictly tenant-scoped Auto-Save / Draft Persistence
  const scopedTenantKey =
    activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';
  const storageKey = isEdit
    ? `group_${scopedTenantKey}_edit_${editingGroup?.id}`
    : `group_${scopedTenantKey}_create_${formData.student_class || 'default'}`;

  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  const [classList, setClassList] = useState<AcademicClass[]>(classes);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (classes.length > 0) {
      setClassList(classes);
    }
  }, [classes]);

  useEffect(() => {
    setFormData(initialValues);
  }, [initialValues]);

  // Standalone fallback if classes were not passed via props (tenant-scoped)
  useEffect(() => {
    if (classes.length > 0) return;
    let isMounted = true;
    const tenantParam =
      activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';

    fetchWithAuth(`/api/v1/classes/?page_size=500&all=true${tenantParam}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!d || !isMounted) return;
        const list: AcademicClass[] = Array.isArray(d) ? d : d.results || [];
        setClassList(list.filter((c) => !c.is_deleted));
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [classes.length, activeTenantId]);

  const handleClassChange = (newClassId: string) => {
    setFormData((prev) => ({
      ...prev,
      student_class: newClassId,
      section: prev.student_class !== newClassId ? '' : prev.section,
    }));
  };

  const resolvedPrimaryName = resolvePrimaryText(formData.name_i18n, formData.name, language);
  const resolvedPrimaryCode = resolvePrimaryText(formData.code_i18n, formData.code, language);

  const isDirty = useMemo(
    () => !areGroupValuesEqual(formData, initialValues),
    [formData, initialValues]
  );
  const isValid = Boolean(resolvedPrimaryName && formData.student_class);
  const canSave = isDirty && isValid && !submitting;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!formData.student_class) {
      showToast(t('forms.group.classRequired', 'Please select a target academic class.'), 'warning');
      return;
    }
    if (!resolvedPrimaryName) {
      showToast(t('forms.group.nameRequired', 'Group name is required.'), 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: resolvedPrimaryName,
        name_i18n: formData.name_i18n || {},
        code: resolvedPrimaryCode,
        code_i18n: formData.code_i18n || {},
        student_class: formData.student_class,
        section: formData.section && formData.section !== 'ALL' ? formData.section : null,
        mentor_teacher:
          formData.mentor_teacher && formData.mentor_teacher !== 'ALL'
            ? formData.mentor_teacher
            : null,
        is_active: formData.is_active,
      };

      const url = isEdit && editingGroup ? `/api/v1/groups/${editingGroup.id}/` : '/api/v1/groups/';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetchWithAuth(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        showToast(
          isEdit
            ? t('forms.group.updated', 'Group updated successfully!')
            : t('forms.group.created', 'New group created successfully!'),
          'success'
        );
        window.dispatchEvent(new CustomEvent('spr_group_updated'));
        clearDraft();
        onSaved?.();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(
          err.error || err.detail || t('forms.group.saveError', 'Failed to save group.'),
          'error'
        );
      }
    } catch {
      showToast(t('forms.networkError', 'Network error while saving. Please try again.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 text-start">
        {/* Section 1: Group Information */}
        <DrawerSection title={t('forms.group.sectionInfo', 'Group Information')} icon={GroupIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <ClassSelect
              label={t('forms.group.targetClassLabel', 'Target Class')}
              value={formData.student_class}
              onChange={handleClassChange}
              classes={classList}
              allowAll={false}
              placeholder={t('forms.group.targetClassPlaceholder', 'Select Class (Required)...')}
              icon={ClassIcon}
              required={true}
            />

            <SectionSelect
              label={t('forms.group.targetSectionLabel', 'Target Section')}
              value={formData.section}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, section: val === 'ALL' ? '' : val }))
              }
              classId={formData.student_class}
              allowAll={false}
              optional={true}
              optionalLabel={t('forms.group.noSectionLabel', 'No Section (Direct Class Level)')}
              placeholder={t('forms.group.targetSectionPlaceholder', 'Select Section (Optional)...')}
              icon={SectionIcon}
            />
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <CustomInput
              multiLanguage={true}
              label={t('forms.group.nameLabel', 'Group Name')}
              required
              placeholder={t('forms.group.namePlaceholder', 'e.g. Group A, Circle Alpha')}
              value={formData.name_i18n}
              onChange={(val: any) => {
                const map = normalizeLocalizedValue(val, language) as Record<string, string>;
                const primary = resolvePrimaryText(map, '', language);
                setFormData((prev) => ({
                  ...prev,
                  name: primary,
                  name_i18n: map,
                }));
              }}
            />

            <CustomInput
              multiLanguage={true}
              label={t('forms.group.codeLabel', 'Group Code')}
              placeholder={t('forms.group.codePlaceholder', 'e.g. GRP-A')}
              value={formData.code_i18n}
              onChange={(val: any) => {
                const map = normalizeLocalizedValue(val, language) as Record<string, string>;
                const primary = resolvePrimaryText(map, '', language);
                setFormData((prev) => ({
                  ...prev,
                  code: primary,
                  code_i18n: map,
                }));
              }}
            />
          </div>
        </DrawerSection>

        {/* Section 2: Mentorship & Supervision */}
        <DrawerSection
          title={t('forms.group.sectionMentorship', 'Mentorship & Supervision')}
          icon={TeacherIcon}
        >
          <TeacherSelect
            label={t('forms.group.mentorLabel', 'Assigned Mentor')}
            value={formData.mentor_teacher}
            onChange={(val: string) =>
              setFormData((prev) => ({ ...prev, mentor_teacher: val === 'ALL' ? '' : val }))
            }
            teachers={teachers.length > 0 ? teachers : undefined}
            valueKey="user"
            onlyTeachers={true}
            allowAll={true}
            allValue=""
            allLabel={t('forms.group.noMentor', 'No Mentor Assigned')}
            placeholder={t('forms.group.mentorPlaceholder', 'Select Mentor Teacher...')}
            searchable={false}
          />
        </DrawerSection>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          isSaveDisabled={!canSave}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={
            isEdit ? t('forms.saveChanges', 'Save Changes') : t('forms.group.createBtn', 'Create Group')
          }
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
