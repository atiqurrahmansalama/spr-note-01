import React, { useState, useEffect, useMemo } from 'react';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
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
  class_teacher: string;
  has_groups: boolean;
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
  const { activeTenantId } = useTenant();
  const isEdit = Boolean(section?.id);

  const initialValues = useMemo<SectionFormValues>(() => {
    if (section) {
      const knownGrpCount = Number(section.group_count) || 0;
      return {
        student_class: section.student_class ? String(section.student_class) : '',
        section_name: section.section_name || section.name || '',
        class_teacher: section.class_teacher ? String(section.class_teacher) : '',
        has_groups: knownGrpCount > 0 ? true : (section.has_groups ?? true),
      };
    }
    return {
      student_class: defaultClassId ? String(defaultClassId) : (classes[0]?.id ? String(classes[0].id) : ''),
      section_name: '',
      class_teacher: '',
      has_groups: true,
    };
  }, [section, defaultClassId, classes]);

  const [formData, setFormData] = useState<SectionFormValues>(initialValues);

  // Strictly tenant-scoped Auto-Save / Draft Persistence
  const scopedTenantKey = activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';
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
        `Cannot disable groups because this section currently has ${activeGroupCount} active group(s). Delete or reassign groups first.`,
        'warning'
      );
      return;
    }
    setFormData((prev) => ({ ...prev, has_groups: checked }));
  };

  const isDirty = useMemo(() => {
    return (Object.keys(initialValues) as (keyof SectionFormValues)[]).some(
      (key) => formData[key] !== initialValues[key]
    );
  }, [formData, initialValues]);

  const isValid = Boolean(formData.student_class && formData.section_name.trim());
  const canSave = isDirty && isValid && !submitting;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!formData.student_class) {
      showToast('Please select a target Academic Class.', 'warning');
      return;
    }
    if (!formData.section_name.trim()) {
      showToast('Section name is required.', 'warning');
      return;
    }

    setSubmitting(true);
    const payload = {
      student_class: formData.student_class,
      section_name: formData.section_name.trim(),
      section_type: section?.section_type || 'GENERAL_SECTION',
      class_teacher:
        formData.class_teacher && formData.class_teacher !== 'ALL' ? formData.class_teacher : null,
      has_groups: Boolean(activeGroupCount > 0 ? true : formData.has_groups),
      is_active: section?.is_active ?? true,
    };

    try {
      if (isEdit && section) {
        await updateSection(section.id, payload);
        showToast('Section updated successfully.', 'success');
      } else {
        await createSection(payload);
        showToast('New section created successfully.', 'success');
      }
      window.dispatchEvent(new CustomEvent('spr_section_updated'));
      clearDraft();
      onSaved?.();
    } catch (err: any) {
      const msg = err.response?.data?.has_groups?.[0] || err.message || 'Failed to save section.';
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
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 text-left">
        {eligibleClassList.length === 0 && (
          <div className="p-3.5 rounded-2xl theme-bg-app border-0 text-xs theme-text-secondary">
            <p className="font-bold theme-text-primary">No Classes with Section Support</p>
            <p className="mt-0.5">
              Sections must belong to a class that has "Enable Section Divisions" turned on.
            </p>
          </div>
        )}

        {/* â”€â”€â”€ 1. Section Information â”€â”€â”€ */}
        <DrawerSection title="Section Information" icon={SectionIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <ClassSelect
              label="Target Class"
              value={formData.student_class}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, student_class: val }))}
              classes={eligibleClassList}
              allowAll={false}
              placeholder="Select Class (Required)..."
              icon={ClassIcon}
              required={true}
            />

            <CustomInput
              label="Section Name"
              required
              placeholder="e.g. Section A"
              value={formData.section_name}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, section_name: val }))}
            />
          </div>

          {/* ClassSection.class_teacher is a StaffProfile ForeignKey -> requires valueKey="id" */}
          <TeacherSelect
            label="Section In-Charge"
            value={formData.class_teacher}
            onChange={(val: string) =>
              setFormData((prev) => ({ ...prev, class_teacher: val === 'ALL' ? '' : val }))
            }
            teachers={teachers.length > 0 ? teachers : undefined}
            valueKey="id"
            onlyTeachers={true}
            allowAll={true}
            allValue=""
            allLabel="No In-Charge Teacher"
            placeholder="Select Section In-Charge..."
            searchable={true}
          />
        </DrawerSection>

        {/* â”€â”€â”€ 2. Group Divisions Configuration â”€â”€â”€ */}
        <DrawerSection title="Group Divisions" icon={GroupIcon}>
          <div className="p-4 rounded-2xl theme-bg-app border-0 shadow-2xs">
            <CustomCheckbox
              id="section_has_groups_toggle"
              checked={formData.has_groups}
              disabled={activeGroupCount > 0}
              onChange={handleGroupToggle}
              label={
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-xs @[480px]:text-sm theme-text-primary">
                    Enable Group Divisions
                  </span>
                  {activeGroupCount > 0 && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border-0 bg-[var(--accent-main)]/15 theme-accent">
                      {activeGroupCount} Group{activeGroupCount > 1 ? 's' : ''} Active
                    </span>
                  )}
                </span>
              }
              description={
                activeGroupCount > 0 ? (
                  <span>
                    This section has <strong className="theme-accent font-semibold">{activeGroupCount} active group(s)</strong>. To disable group divisions, delete or migrate all existing groups under this section first.
                  </span>
                ) : (
                  'Enable if students in this section will be divided into study groups, batches, or circles (e.g. Group A, Group B).'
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
          saveLabel={isEdit ? 'Save Changes' : 'Create Section'}
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
