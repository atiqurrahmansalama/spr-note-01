import React, { useState, useEffect, useMemo } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useClassesSectionsTranslation } from '../locales';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';
import { ClassIcon, SectionIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { DepartmentSelect, TeacherSelect } from '@/components/selectors';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { useFormAutoSave } from '@/hooks';
import type {
  ClassFormProps,
  ClassFormData,
  AcademicSection,
  AcademicGroup,
} from '../types';

function resolvePrimaryText(map: Record<string, string>, fallback: string, lang: any): string {
  const localized = getLocalizedValue(map, lang)?.trim();
  if (localized) return localized;
  if (fallback.trim()) return fallback.trim();
  const anyVal = Object.values(map || {}).find((v) => typeof v === 'string' && v.trim().length > 0);
  return anyVal ? anyVal.trim() : '';
}

function areClassValuesEqual(a: ClassFormData, b: ClassFormData): boolean {
  return (
    a.department === b.department &&
    a.department_type === b.department_type &&
    a.name === b.name &&
    a.code === b.code &&
    a.class_teacher === b.class_teacher &&
    a.order_rank === b.order_rank &&
    a.has_sections === b.has_sections &&
    a.has_groups === b.has_groups &&
    a.is_active === b.is_active &&
    JSON.stringify(a.name_i18n || {}) === JSON.stringify(b.name_i18n || {}) &&
    JSON.stringify(a.code_i18n || {}) === JSON.stringify(b.code_i18n || {})
  );
}

export default function ClassForm({
  editingClass,
  departments: propDepartments,
  defaultDepartmentId = '',
  onSaved,
  onCancel,
}: ClassFormProps) {
  const { showToast } = useToast();
  const { t, language } = useClassesSectionsTranslation();
  const { activeTenantId } = useTenant();
  const isEdit = Boolean(editingClass?.id);

  const initialValues = useMemo<ClassFormData>(() => {
    if (editingClass) {
      const knownSecCount = Number(editingClass.sections_count) || 0;
      const knownGrpCount = Number(editingClass.groups_count) || 0;
      return {
        name: editingClass.name || '',
        name_i18n: normalizeLocalizedValue(
          editingClass.name_i18n || editingClass.name || '',
          language
        ) as Record<string, string>,
        code: editingClass.code || '',
        code_i18n: normalizeLocalizedValue(
          editingClass.code_i18n || editingClass.code || '',
          language
        ) as Record<string, string>,
        department: editingClass.department ? String(editingClass.department) : '',
        department_type: (editingClass as any).department_type || 'HIFZ',
        class_teacher: editingClass.class_teacher ? String(editingClass.class_teacher) : '',
        order_rank: editingClass.order_rank ?? 1,
        has_sections: knownSecCount > 0 ? true : editingClass.has_sections ?? true,
        has_groups: knownGrpCount > 0 ? true : editingClass.has_groups ?? true,
        is_active: editingClass.is_active ?? true,
      };
    }

    return {
      name: '',
      name_i18n: {},
      code: '',
      code_i18n: {},
      department: defaultDepartmentId ? String(defaultDepartmentId) : '',
      department_type: 'HIFZ',
      class_teacher: '',
      order_rank: 1,
      has_sections: true,
      has_groups: true,
      is_active: true,
    };
  }, [editingClass, defaultDepartmentId, language]);

  const [formData, setFormData] = useState<ClassFormData>(initialValues);

  // Strictly tenant-scoped Auto-Save / Draft Persistence
  const scopedTenantKey =
    activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';
  const storageKey = isEdit
    ? `class_${scopedTenantKey}_edit_${editingClass?.id}`
    : `class_${scopedTenantKey}_create_${formData.department || 'default'}`;

  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  const [activeSectionCount, setActiveSectionCount] = useState<number>(
    editingClass?.sections_count || 0
  );
  const [activeGroupCount, setActiveGroupCount] = useState<number>(
    editingClass?.groups_count || 0
  );
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    setFormData(initialValues);
    if (editingClass?.id) {
      setActiveSectionCount(Number(editingClass.sections_count) || 0);
      setActiveGroupCount(Number(editingClass.groups_count) || 0);

      fetchWithAuth(`/api/v1/academy/sections/?class=${editingClass.id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            const list: AcademicSection[] = Array.isArray(data) ? data : data.results || [];
            setActiveSectionCount(list.length);
            if (list.length > 0) {
              setFormData((prev) => ({ ...prev, has_sections: true }));
            }
          }
        })
        .catch(() => {});

      fetchWithAuth(`/api/v1/groups/?student_class=${editingClass.id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            const list: AcademicGroup[] = Array.isArray(data) ? data : data.results || [];
            setActiveGroupCount(list.length);
            if (list.length > 0) {
              setFormData((prev) => ({ ...prev, has_groups: true }));
            }
          }
        })
        .catch(() => {});
    } else {
      setActiveSectionCount(0);
      setActiveGroupCount(0);
    }
  }, [initialValues, editingClass?.id, editingClass?.sections_count, editingClass?.groups_count]);

  const handleSectionToggle = (checked: boolean) => {
    if (!checked && activeSectionCount > 0) {
      showToast(
        t(
          'forms.class.cannotDisableSections',
          `Cannot disable sections because this class has ${activeSectionCount} active section(s).`,
          { count: activeSectionCount }
        ),
        'warning'
      );
      return;
    }
    setFormData((prev) => ({ ...prev, has_sections: checked }));
  };

  const handleGroupToggle = (checked: boolean) => {
    if (!checked && activeGroupCount > 0) {
      showToast(
        t(
          'forms.class.cannotDisableGroups',
          `Cannot disable groups because this class has ${activeGroupCount} active group(s).`,
          { count: activeGroupCount }
        ),
        'warning'
      );
      return;
    }
    setFormData((prev) => ({ ...prev, has_groups: checked }));
  };

  const resolvedPrimaryName = resolvePrimaryText(formData.name_i18n, formData.name, language);
  const resolvedPrimaryCode = resolvePrimaryText(formData.code_i18n, formData.code, language);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!resolvedPrimaryName) {
      showToast(t('forms.class.nameRequired', 'Class name is required.'), 'warning');
      return;
    }
    if (!formData.department) {
      showToast(
        t('forms.class.departmentRequired', 'Parent academic department is required for every class.'),
        'warning'
      );
      return;
    }

    setSubmitting(true);
    const payload = {
      name: resolvedPrimaryName,
      name_i18n: formData.name_i18n || {},
      code: resolvedPrimaryCode,
      code_i18n: formData.code_i18n || {},
      department: formData.department,
      department_type: formData.department_type || 'HIFZ',
      class_teacher:
        formData.class_teacher && formData.class_teacher !== 'ALL' ? formData.class_teacher : null,
      order_rank: parseInt(String(formData.order_rank), 10) || 1,
      has_sections: Boolean(activeSectionCount > 0 ? true : formData.has_sections),
      has_groups: Boolean(activeGroupCount > 0 ? true : formData.has_groups),
      is_active: formData.is_active,
    };

    try {
      const url = isEdit && editingClass ? `/api/v1/classes/${editingClass.id}/` : '/api/v1/classes/';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetchWithAuth(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        showToast(
          isEdit
            ? t('forms.class.updated', `Class "${resolvedPrimaryName}" updated successfully!`, {
                name: resolvedPrimaryName,
              })
            : t('forms.class.created', `Class "${resolvedPrimaryName}" created successfully!`, {
                name: resolvedPrimaryName,
              }),
          'success'
        );
        window.dispatchEvent(new CustomEvent('spr_class_updated'));
        clearDraft();
        onSaved?.();
      } else {
        const err = await res.json().catch(() => ({}));
        const msg =
          err.has_sections?.[0] ||
          err.has_groups?.[0] ||
          err.department?.[0] ||
          err.name?.[0] ||
          err.detail ||
          err.error ||
          t('forms.class.saveError', 'Failed to save class.');
        showToast(msg, 'error');
      }
    } catch {
      showToast(t('forms.networkError', 'Network error while saving. Please try again.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const isDirty = useMemo(() => !areClassValuesEqual(formData, initialValues), [formData, initialValues]);
  const isFormValid = Boolean(resolvedPrimaryName && formData.department);
  const canSave = isDirty && isFormValid && !submitting;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 text-start">
        {/* Section 1: Class Information */}
        <DrawerSection title={t('forms.class.sectionInfo', 'Class Information')} icon={ClassIcon}>
          <DepartmentSelect
            label={t('forms.class.departmentLabel', 'Academic Department')}
            departments={propDepartments}
            value={formData.department}
            onChange={(val: string, selectedDept?: any) => {
              let autoType = formData.department_type || 'HIFZ';
              if (selectedDept) {
                if (selectedDept.has_quran_tracker) autoType = 'HIFZ';
                else if (selectedDept.code?.includes('GEN')) autoType = 'GENERAL';
              }
              setFormData((prev) => ({
                ...prev,
                department: val,
                department_type: autoType,
              }));
            }}
            allowAll={false}
            autoSelectFirst={!isEdit && !defaultDepartmentId}
            placeholder={t('forms.class.departmentPlaceholder', 'Select Academic Department (Required)...')}
            required={true}
          />

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <CustomInput
              multiLanguage={true}
              label={t('forms.class.nameLabel', 'Class / Grade Name')}
              required
              placeholder={t('forms.class.namePlaceholder', 'e.g. Class 5, Hifz Division, Nazera')}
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
              label={t('forms.class.codeLabel', 'Class Code')}
              placeholder={t('forms.class.codePlaceholder', 'e.g. HIFZ-01, CLS-5')}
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

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <TeacherSelect
              label={t('forms.class.teacherLabel', 'Assigned Class Teacher')}
              value={formData.class_teacher}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, class_teacher: val === 'ALL' ? '' : val }))
              }
              onlyTeachers={true}
              valueKey="user"
              allowAll={true}
              allValue=""
              allLabel={t('forms.class.noTeacher', 'No Class Teacher')}
              placeholder={t('forms.class.teacherPlaceholder', 'Select Class Teacher...')}
              searchable={false}
            />
            <CustomInput
              type="number"
              label={t('forms.class.orderRankLabel', 'Display Order Rank')}
              min={1}
              max={999}
              value={formData.order_rank}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, order_rank: parseInt(val, 10) || 1 }))
              }
            />
          </div>
        </DrawerSection>

        {/* Section 2: Structure & Divisions */}
        <DrawerSection title={t('forms.class.sectionStructure', 'Structure & Divisions')} icon={SectionIcon}>
          <div className="p-4 rounded-2xl theme-bg-app border-0 shadow-2xs space-y-3">
            <CustomCheckbox
              id="class_has_sections_toggle"
              checked={formData.has_sections}
              disabled={activeSectionCount > 0}
              onChange={handleSectionToggle}
              label={
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-xs @[480px]:text-sm theme-text-primary">
                    {t('forms.class.enableSectionsLabel', 'Enable Section Divisions')}
                  </span>
                  {activeSectionCount > 0 && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border-0 bg-[var(--accent-main)]/15 theme-accent">
                      {t('forms.class.activeSectionsBadge', `${activeSectionCount} Active`, {
                        count: activeSectionCount,
                      })}
                    </span>
                  )}
                </span>
              }
              description={
                activeSectionCount > 0
                  ? t(
                      'forms.class.activeSectionsLockedDesc',
                      `This class has ${activeSectionCount} active section(s). Delete or reassign sections first to disable divisions.`,
                      { count: activeSectionCount }
                    )
                  : t(
                      'forms.class.enableSectionsDesc',
                      'Enable if this class will have multiple sections (e.g. Section A, Section B). Otherwise students belong directly to this class.'
                    )
              }
            />

            {!formData.has_sections && (
              <div className="pt-3 border-0 animate-fade-in">
                <CustomCheckbox
                  id="class_has_groups_toggle"
                  checked={Boolean(formData.has_groups)}
                  disabled={activeGroupCount > 0}
                  onChange={handleGroupToggle}
                  label={
                    <span className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs @[480px]:text-sm theme-text-primary">
                        {t('forms.class.enableGroupsLabel', 'Enable Group Divisions')}
                      </span>
                      {activeGroupCount > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border-0 bg-[var(--accent-main)]/15 theme-accent">
                          {t('forms.class.activeSectionsBadge', `${activeGroupCount} Active`, {
                            count: activeGroupCount,
                          })}
                        </span>
                      )}
                    </span>
                  }
                  description={
                    activeGroupCount > 0
                      ? t(
                          'forms.class.activeGroupsLockedDesc',
                          `This class has ${activeGroupCount} active group(s). Delete or migrate groups first to disable divisions.`,
                          { count: activeGroupCount }
                        )
                      : t(
                          'forms.class.enableGroupsDesc',
                          'Enable if this direct class will be divided into study groups, batches, or circles.'
                        )
                  }
                />
              </div>
            )}
          </div>
        </DrawerSection>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          isSaveDisabled={!canSave}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={
            isEdit ? t('forms.saveChanges', 'Save Changes') : t('forms.class.createBtn', 'Create Class')
          }
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
