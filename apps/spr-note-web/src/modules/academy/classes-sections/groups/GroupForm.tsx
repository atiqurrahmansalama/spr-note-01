import React, { useState, useEffect, useMemo } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { GroupIcon, ClassIcon, SectionIcon, TeacherIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import { ClassSelect, SectionSelect, TeacherSelect } from '@/components/selectors';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { useFormAutoSave } from '@/hooks';
import type { GroupFormProps, AcademicClass, GroupFormData } from '../types';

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
  const { activeTenantId } = useTenant();
  const isEdit = Boolean(editingGroup?.id);

  const initialValues = useMemo<GroupFormData>(() => {
    if (editingGroup) {
      return {
        name: editingGroup.name || '',
        student_class: editingGroup.student_class ? String(editingGroup.student_class) : '',
        section: editingGroup.section ? String(editingGroup.section) : '',
        mentor_teacher: editingGroup.mentor_teacher ? String(editingGroup.mentor_teacher) : '',
        order_rank: editingGroup.order_rank ?? 1,
        is_active: editingGroup.is_active ?? true,
      };
    }
    return {
      name: '',
      student_class: defaultClassId ? String(defaultClassId) : (classes[0]?.id ? String(classes[0].id) : ''),
      section: defaultSectionId ? String(defaultSectionId) : '',
      mentor_teacher: '',
      order_rank: 1,
      is_active: true,
    };
  }, [editingGroup, defaultClassId, defaultSectionId, classes]);

  const [formData, setFormData] = useState<GroupFormData>(initialValues);

  // Strictly tenant-scoped Auto-Save / Draft Persistence
  const scopedTenantKey = activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';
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

  const isDirty = useMemo(() => {
    return (Object.keys(initialValues) as (keyof GroupFormData)[]).some(
      (key) => formData[key] !== initialValues[key]
    );
  }, [formData, initialValues]);

  const isValid = Boolean(formData.name.trim() && formData.student_class);
  const canSave = isDirty && isValid && !submitting;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!formData.student_class) {
      showToast('Please select a target Academic Class.', 'warning');
      return;
    }
    if (!formData.name.trim()) {
      showToast('Group Name is required.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        student_class: formData.student_class,
        section: formData.section && formData.section !== 'ALL' ? formData.section : null,
        mentor_teacher:
          formData.mentor_teacher && formData.mentor_teacher !== 'ALL' ? formData.mentor_teacher : null,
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
          isEdit ? 'Group updated successfully!' : 'New group created successfully!',
          'success'
        );
        window.dispatchEvent(new CustomEvent('spr_group_updated'));
        clearDraft();
        onSaved?.();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || err.detail || 'Failed to save group.', 'error');
      }
    } catch {
      showToast('Network error while saving group.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 text-left">
        {/* â”€â”€â”€ 1. Group Information â”€â”€â”€ */}
        <DrawerSection title="Group Information" icon={GroupIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <ClassSelect
              label="Target Class"
              value={formData.student_class}
              onChange={handleClassChange}
              classes={classList}
              allowAll={false}
              placeholder="Select Class (Required)..."
              icon={ClassIcon}
              required={true}
            />

            <SectionSelect
              label="Target Section"
              value={formData.section}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, section: val === 'ALL' ? '' : val }))
              }
              classId={formData.student_class}
              allowAll={false}
              optional={true}
              optionalLabel="No Section (Direct Class Level)"
              placeholder="Select Section (Optional)..."
              icon={SectionIcon}
            />
          </div>

          <CustomInput
            label="Group Name"
            required
            placeholder="e.g. Group A, Circle Alpha, Nazera Group"
            value={formData.name}
            onChange={(val: string) => setFormData((prev) => ({ ...prev, name: val }))}
          />
        </DrawerSection>

        {/* â”€â”€â”€ 2. Mentorship & Supervision â”€â”€â”€ */}
        <DrawerSection title="Mentorship & Supervision" icon={TeacherIcon}>
          <TeacherSelect
            label="Assigned Mentor"
            value={formData.mentor_teacher}
            onChange={(val: string) =>
              setFormData((prev) => ({ ...prev, mentor_teacher: val === 'ALL' ? '' : val }))
            }
            teachers={teachers.length > 0 ? teachers : undefined}
            valueKey="user"
            onlyTeachers={true}
            allowAll={true}
            allValue=""
            allLabel="No Mentor Assigned"
            placeholder="Select Mentor Teacher..."
            searchable={true}
          />
        </DrawerSection>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          isSaveDisabled={!canSave}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={isEdit ? 'Save Changes' : 'Create Group'}
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
