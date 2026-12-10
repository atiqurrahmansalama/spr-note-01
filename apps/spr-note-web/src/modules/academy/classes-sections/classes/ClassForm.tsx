import React, { useState, useEffect, useMemo } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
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

export default function ClassForm({
  editingClass,
  departments: propDepartments,
  defaultDepartmentId = '',
  onSaved,
  onCancel,
}: ClassFormProps) {
  const { showToast } = useToast();
  const { activeTenantId } = useTenant();
  const isEdit = Boolean(editingClass?.id);

  const initialValues = useMemo<ClassFormData>(() => {
    if (editingClass) {
      const knownSecCount = Number(editingClass.sections_count) || 0;
      const knownGrpCount = Number(editingClass.groups_count) || 0;
      return {
        name: editingClass.name || '',
        code: editingClass.code || '',
        department: editingClass.department ? String(editingClass.department) : '',
        department_type: (editingClass as any).department_type || 'HIFZ',
        class_teacher: editingClass.class_teacher ? String(editingClass.class_teacher) : '',
        order_rank: editingClass.order_rank ?? 1,
        has_sections: knownSecCount > 0 ? true : (editingClass.has_sections ?? true),
        has_groups: knownGrpCount > 0 ? true : (editingClass.has_groups ?? true),
        is_active: editingClass.is_active ?? true,
      };
    }

    return {
      name: '',
      code: '',
      department: defaultDepartmentId ? String(defaultDepartmentId) : '',
      department_type: 'HIFZ',
      class_teacher: '',
      order_rank: 1,
      has_sections: true,
      has_groups: true,
      is_active: true,
    };
  }, [editingClass, defaultDepartmentId]);

  const [formData, setFormData] = useState<ClassFormData>(initialValues);

  // Strictly tenant-scoped Auto-Save / Draft Persistence
  const scopedTenantKey = activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';
  const storageKey = isEdit
    ? `class_${scopedTenantKey}_edit_${editingClass?.id}`
    : `class_${scopedTenantKey}_create_${formData.department || 'default'}`;

  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  const [activeSectionCount, setActiveSectionCount] = useState<number>(editingClass?.sections_count || 0);
  const [activeGroupCount, setActiveGroupCount] = useState<number>(editingClass?.groups_count || 0);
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
        `Cannot disable sections because this class currently has ${activeSectionCount} active section(s). Delete or reassign sections first.`,
        'warning'
      );
      return;
    }
    setFormData((prev) => ({ ...prev, has_sections: checked }));
  };

  const handleGroupToggle = (checked: boolean) => {
    if (!checked && activeGroupCount > 0) {
      showToast(
        `Cannot disable groups because this class currently has ${activeGroupCount} active group(s). Delete or reassign groups first.`,
        'warning'
      );
      return;
    }
    setFormData((prev) => ({ ...prev, has_groups: checked }));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!formData.name.trim()) {
      showToast('Class Name is required.', 'warning');
      return;
    }
    if (!formData.department) {
      showToast('Parent Academic Department is strictly required for every class.', 'warning');
      return;
    }

    setSubmitting(true);
    const payload = {
      name: formData.name.trim(),
      code: formData.code.trim(),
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
            ? `Class "${formData.name}" updated successfully!`
            : `Class "${formData.name}" created successfully!`,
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
          'Failed to save class.';
        showToast(msg, 'error');
      }
    } catch {
      showToast('Network error while saving class.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const isDirty = useMemo(() => {
    return (Object.keys(initialValues) as Array<keyof ClassFormData>).some(
      (key) => formData[key] !== initialValues[key]
    );
  }, [formData, initialValues]);

  const isFormValid = Boolean(formData.name.trim() && formData.department);
  const canSave = isDirty && isFormValid && !submitting;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 text-left">
        {/* â”€â”€â”€ 1. Class Information â”€â”€â”€ */}
        <DrawerSection title="Class Information" icon={ClassIcon}>
          <DepartmentSelect
            label="Academic Department"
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
            placeholder="Select Academic Department (Required)..."
            required={true}
          />

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <CustomInput
              label="Class / Grade Name"
              required
              placeholder="e.g. Class 5, Hifz Division, Nazera"
              value={formData.name}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, name: val }))}
            />
            <CustomInput
              label="Class Code"
              placeholder="e.g. HIFZ-01, CLS-5"
              value={formData.code}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, code: val.toUpperCase() }))
              }
            />
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <TeacherSelect
              label="Assigned Class Teacher"
              value={formData.class_teacher}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, class_teacher: val === 'ALL' ? '' : val }))
              }
              onlyTeachers={true}
              valueKey="user"
              allowAll={true}
              allValue=""
              allLabel="No Class Teacher"
              placeholder="Select Class Teacher..."
              searchable={true}
            />
            <CustomInput
              type="number"
              label="Display Order Rank"
              min={1}
              max={999}
              value={formData.order_rank}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, order_rank: parseInt(val, 10) || 1 }))
              }
            />
          </div>
        </DrawerSection>

        {/* â”€â”€â”€ 2. Structure & Divisions â”€â”€â”€ */}
        <DrawerSection title="Structure & Divisions" icon={SectionIcon}>
          <div className="p-4 rounded-2xl theme-bg-app border-0 shadow-2xs space-y-3">
            <CustomCheckbox
              id="class_has_sections_toggle"
              checked={formData.has_sections}
              disabled={activeSectionCount > 0}
              onChange={handleSectionToggle}
              label={
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-xs @[480px]:text-sm theme-text-primary">
                    Enable Section Divisions
                  </span>
                  {activeSectionCount > 0 && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border-0 bg-[var(--accent-main)]/15 theme-accent">
                      {activeSectionCount} Section{activeSectionCount > 1 ? 's' : ''} Active
                    </span>
                  )}
                </span>
              }
              description={
                activeSectionCount > 0 ? (
                  <span>
                    This class has <strong className="theme-accent font-semibold">{activeSectionCount} active section(s)</strong>. To disable section divisions, delete or reassign sections under this class first.
                  </span>
                ) : (
                  'Enable if this class will have multiple sections (e.g. Section A, Section B). If disabled, students will belong directly to this class without section division.'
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
                        This class has <strong className="theme-accent font-semibold">{activeGroupCount} active group(s)</strong>. To disable group divisions, delete or migrate all existing groups under this class first.
                      </span>
                    ) : (
                      'Enable if this direct class will be divided into study groups, batches, or circles (e.g. Group A, Group B).'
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
          saveLabel={isEdit ? 'Save Changes' : 'Create Class'}
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
