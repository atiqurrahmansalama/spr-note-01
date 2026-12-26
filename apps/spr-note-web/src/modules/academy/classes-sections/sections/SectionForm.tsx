import React, { useState, useEffect, useMemo } from 'react';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useClassesSectionsTranslation } from '../locales';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';
import { createSection, updateSection } from '@/api/academy';
import { fetchWithAuth } from '@/utils/authService';
import { ClassIcon, SectionIcon, GroupIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { TeacherSelect, ClassSelect } from '@/components/selectors';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { useFormAutoSave } from '@/hooks';
import type { SectionFormProps, AcademicClass } from '../types';

interface SectionFormValues {
  student_class: string;
  section_name: string;
  section_name_i18n: Record<string, string>;
  code: string;
  code_i18n: Record<string, string>;
  class_teacher: string;
  has_groups: boolean;
}

function resolvePrimaryText(map: Record<string, string>, fallback: string, lang: any): string {
  const localized = getLocalizedValue(map, lang)?.trim();
  if (localized) return localized;
  if (fallback.trim()) return fallback.trim();
  const anyVal = Object.values(map || {}).find((v) => typeof v === 'string' && v.trim().length > 0);
  return anyVal ? anyVal.trim() : '';
}

function areSectionValuesEqual(a: SectionFormValues, b: SectionFormValues): boolean {
  return (
    a.student_class === b.student_class &&
    a.section_name === b.section_name &&
    a.code === b.code &&
    a.class_teacher === b.class_teacher &&
    a.has_groups === b.has_groups &&
    JSON.stringify(a.section_name_i18n || {}) === JSON.stringify(b.section_name_i18n || {}) &&
    JSON.stringify(a.code_i18n || {}) === JSON.stringify(b.code_i18n || {})
  );
}

export default function SectionForm({
  section = null,
  classes = [],
  teachers = [],
  defaultClassId = null,
  onSaved,
  onCancel,
}: SectionFormProps) {
  const { showToast } = useToast();
  const { t, language } = useClassesSectionsTranslation();
  const { activeTenantId } = useTenant();
  const isEdit = Boolean(section?.id);

  const initialValues = useMemo<SectionFormValues>(() => {
    if (section) {
      const knownGrpCount = Number(section.group_count) || 0;
      const baseName = section.section_name || section.name || '';
      return {
        student_class: section.student_class ? String(section.student_class) : '',
        section_name: baseName,
        section_name_i18n: normalizeLocalizedValue(
          section.section_name_i18n || baseName,
          language
        ) as Record<string, string>,
        code: section.code || '',
        code_i18n: normalizeLocalizedValue(
          section.code_i18n || section.code || '',
          language
        ) as Record<string, string>,
        class_teacher: section.class_teacher ? String(section.class_teacher) : '',
        has_groups: knownGrpCount > 0 ? true : section.has_groups ?? true,
      };
    }
    return {
      student_class: defaultClassId
        ? String(defaultClassId)
        : classes[0]?.id
        ? String(classes[0].id)
        : '',
      section_name: '',
      section_name_i18n: {},
      code: '',
      code_i18n: {},
      class_teacher: '',
      has_groups: true,
    };
  }, [section, defaultClassId, classes, language]);

  const [formData, setFormData] = useState<SectionFormValues>(initialValues);

  // Strictly tenant-scoped Auto-Save / Draft Persistence
  const scopedTenantKey =
    activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';
  const storageKey = isEdit
    ? `section_${scopedTenantKey}_edit_${section?.id}`
    : `section_${scopedTenantKey}_create_${formData.student_class || 'default'}`;

  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  const [classList, setClassList] = useState<AcademicClass[]>(classes);
  const [activeGroupCount, setActiveGroupCount] = useState<number>(section?.group_count || 0);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (classes.length > 0) {
      setClassList(classes);
    }
  }, [classes]);

  useEffect(() => {
    setFormData(initialValues);
    if (section?.id) {
      setActiveGroupCount(Number(section.group_count) || 0);
      fetchWithAuth(`/api/v1/groups/?section=${section.id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            const list = Array.isArray(data) ? data : data.results || [];
            setActiveGroupCount(list.length);
            if (list.length > 0) {
              setFormData((prev) => ({ ...prev, has_groups: true }));
            }
          }
        })
        .catch(() => {});
    } else {
      setActiveGroupCount(0);
    }
  }, [initialValues, section?.id, section?.group_count]);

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

  const handleGroupToggle = (checked: boolean) => {
    if (!checked && activeGroupCount > 0) {
      showToast(
        t(
          'forms.section.cannotDisableGroups',
          `Cannot disable groups because this section has ${activeGroupCount} active group(s).`,
          { count: activeGroupCount }
        ),
        'warning'
      );
      return;
    }
    setFormData((prev) => ({ ...prev, has_groups: checked }));
  };

  const resolvedPrimaryName = resolvePrimaryText(
    formData.section_name_i18n,
    formData.section_name,
    language
  );
  const resolvedPrimaryCode = resolvePrimaryText(formData.code_i18n, formData.code, language);

  const isDirty = useMemo(
    () => !areSectionValuesEqual(formData, initialValues),
    [formData, initialValues]
  );
  const isValid = Boolean(formData.student_class && resolvedPrimaryName);
  const canSave = isDirty && isValid && !submitting;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!formData.student_class) {
      showToast(t('forms.section.classRequired', 'Please select a target academic class.'), 'warning');
      return;
    }
    if (!resolvedPrimaryName) {
      showToast(t('forms.section.nameRequired', 'Section name is required.'), 'warning');
      return;
    }

    setSubmitting(true);
    const payload = {
      student_class: formData.student_class,
      section_name: resolvedPrimaryName,
      section_name_i18n: formData.section_name_i18n || {},
      code: resolvedPrimaryCode,
      code_i18n: formData.code_i18n || {},
      section_type: section?.section_type || 'GENERAL_SECTION',
      class_teacher:
        formData.class_teacher && formData.class_teacher !== 'ALL' ? formData.class_teacher : null,
      has_groups: Boolean(activeGroupCount > 0 ? true : formData.has_groups),
      is_active: section?.is_active ?? true,
    };

    try {
      if (isEdit && section) {
        await updateSection(section.id, payload);
        showToast(t('forms.section.updated', 'Section updated successfully.'), 'success');
      } else {
        await createSection(payload);
        showToast(t('forms.section.created', 'New section created successfully.'), 'success');
      }
      window.dispatchEvent(new CustomEvent('spr_section_updated'));
      clearDraft();
      onSaved?.();
    } catch (err: any) {
      const msg =
        err.response?.data?.has_groups?.[0] ||
        err.message ||
        t('forms.section.saveError', 'Failed to save section.');
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const eligibleClassList = useMemo(() => {
    return classList.filter((c) => c.has_sections !== false);
  }, [classList]);

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 text-start">
        {eligibleClassList.length === 0 && (
          <div className="p-3.5 rounded-2xl theme-bg-app border-0 text-xs theme-text-secondary">
            <p className="font-bold theme-text-primary">
              {t('forms.section.noEligibleClassesTitle', 'No Classes with Section Support')}
            </p>
            <p className="mt-0.5">
              {t(
                'forms.section.noEligibleClassesDesc',
                'Sections must belong to a class that has "Enable Section Divisions" turned on.'
              )}
            </p>
          </div>
        )}

        {/* Section 1: Section Information */}
        <DrawerSection title={t('forms.section.sectionInfo', 'Section Information')} icon={SectionIcon}>
          <ClassSelect
            label={t('forms.section.targetClassLabel', 'Target Class')}
            value={formData.student_class}
            onChange={(val: string) => setFormData((prev) => ({ ...prev, student_class: val }))}
            classes={eligibleClassList}
            allowAll={false}
            placeholder={t('forms.section.targetClassPlaceholder', 'Select Class (Required)...')}
            icon={ClassIcon}
            required={true}
          />

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <CustomInput
              multiLanguage={true}
              label={t('forms.section.nameLabel', 'Section Name')}
              required
              placeholder={t('forms.section.namePlaceholder', 'e.g. Section A')}
              value={formData.section_name_i18n}
              onChange={(val: any) => {
                const map = normalizeLocalizedValue(val, language) as Record<string, string>;
                const primary = resolvePrimaryText(map, '', language);
                setFormData((prev) => ({
                  ...prev,
                  section_name: primary,
                  section_name_i18n: map,
                }));
              }}
            />

            <CustomInput
              multiLanguage={true}
              label={t('forms.section.codeLabel', 'Section Code')}
              placeholder={t('forms.section.codePlaceholder', 'e.g. SEC-A')}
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

          {/* ClassSection.class_teacher is a StaffProfile ForeignKey -> requires valueKey="id" */}
          <TeacherSelect
            label={t('forms.section.inChargeLabel', 'Section In-Charge')}
            value={formData.class_teacher}
            onChange={(val: string) =>
              setFormData((prev) => ({ ...prev, class_teacher: val === 'ALL' ? '' : val }))
            }
            teachers={teachers.length > 0 ? teachers : undefined}
            valueKey="id"
            onlyTeachers={true}
            allowAll={true}
            allValue=""
            allLabel={t('forms.section.noInCharge', 'No In-Charge Teacher')}
            placeholder={t('forms.section.inChargePlaceholder', 'Select Section In-Charge...')}
            searchable={false}
          />
        </DrawerSection>

        {/* Section 2: Group Divisions Configuration */}
        <DrawerSection title={t('forms.section.sectionGroups', 'Group Divisions')} icon={GroupIcon}>
          <div className="p-4 rounded-2xl theme-bg-app border-0 shadow-2xs">
            <CustomCheckbox
              id="section_has_groups_toggle"
              checked={formData.has_groups}
              disabled={activeGroupCount > 0}
              onChange={handleGroupToggle}
              label={
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-xs @[480px]:text-sm theme-text-primary">
                    {t('forms.section.enableGroupsLabel', 'Enable Group Divisions')}
                  </span>
                  {activeGroupCount > 0 && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border-0 bg-[var(--accent-main)]/15 theme-accent">
                      {t('forms.section.activeGroupsBadge', `${activeGroupCount} Active`, {
                        count: activeGroupCount,
                      })}
                    </span>
                  )}
                </span>
              }
              description={
                activeGroupCount > 0
                  ? t(
                      'forms.section.activeGroupsLockedDesc',
                      `This section has ${activeGroupCount} active group(s). Delete or migrate groups first to disable divisions.`,
                      { count: activeGroupCount }
                    )
                  : t(
                      'forms.section.enableGroupsDesc',
                      'Enable if students in this section will be divided into study groups, batches, or circles.'
                    )
              }
            />
          </div>
        </DrawerSection>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          isSaveDisabled={!canSave}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={
            isEdit
              ? t('forms.saveChanges', 'Save Changes')
              : t('forms.section.createBtn', 'Create Section')
          }
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
