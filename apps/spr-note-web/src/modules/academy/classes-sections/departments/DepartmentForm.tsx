import React, { useState, useEffect, useMemo } from "react";
import { useToast } from "../../../../context/ToastContext";
import { useTenant } from "../../../../context/TenantContext";
import { useAcademicSession } from "../../../../context/AcademicSessionContext";
import { useClassesSectionsTranslation } from "../locales";
import { getLocalizedValue, normalizeLocalizedValue } from "@/i18n/localizedEntity";
import {
  BookOpenIcon,
  BuildingIcon,
  DepartmentIcon,
  TrendingUpIcon,
} from "../../../../components/ui/Icons";
import CustomInput from "../../../../components/ui/custom-input";
import { RadioCard } from "../../../../components/ui";
import { TeacherSelect } from "../../../../components/selectors";
import { DrawerContainer, DrawerSection, DrawerFooter } from "../../../../components/layout";
import { createDepartment, updateDepartment } from "../../../../api/academy";
import { useFormAutoSave } from "../../../../hooks";
import { DepartmentFormData, DepartmentFormProps } from "./types";

function resolvePrimaryText(map: Record<string, string>, fallback: string, lang: any): string {
  const localized = getLocalizedValue(map, lang)?.trim();
  if (localized) return localized;
  if (fallback.trim()) return fallback.trim();
  const anyVal = Object.values(map || {}).find((v) => typeof v === "string" && v.trim().length > 0);
  return anyVal ? anyVal.trim() : "";
}

function areDeptValuesEqual(a: DepartmentFormData, b: DepartmentFormData): boolean {
  return (
    a.institution === b.institution &&
    a.branch === b.branch &&
    a.name === b.name &&
    a.code === b.code &&
    a.department_head === b.department_head &&
    a.has_quran_tracker === b.has_quran_tracker &&
    a.order_rank === b.order_rank &&
    a.is_active === b.is_active &&
    JSON.stringify(a.name_i18n || {}) === JSON.stringify(b.name_i18n || {}) &&
    JSON.stringify(a.code_i18n || {}) === JSON.stringify(b.code_i18n || {})
  );
}

export default function DepartmentForm({
  department = null,
  editingDepartment = null,
  onSaved,
  onCancel,
}: DepartmentFormProps) {
  const activeDept = department || editingDepartment;
  const { showToast } = useToast();
  const { t, language } = useClassesSectionsTranslation();
  const { activeTenantId, institutions, isMultiTenantAdmin, currentInstitution } = useTenant();
  const { activeBranch, branches } = useAcademicSession();
  const isEdit = Boolean(activeDept?.id);

  const initialValues: DepartmentFormData = useMemo(() => {
    const activeSelectedInstId =
      (activeTenantId && activeTenantId !== "ALL" ? String(activeTenantId) : "") ||
      (currentInstitution?.id ? String(currentInstitution.id) : "");

    const defaultInstId =
      activeDept?.institution ||
      activeSelectedInstId ||
      (institutions?.[0]?.id ? String(institutions[0].id) : "");

    const defaultBranchId =
      activeDept?.branch !== undefined && activeDept?.branch !== null
        ? String(activeDept.branch || "")
        : activeBranch?.id && String(activeBranch.id) !== "ALL"
        ? String(activeBranch.id)
        : "";

    if (activeDept) {
      const nameI18n = normalizeLocalizedValue(
        activeDept.name_i18n || activeDept.name || "",
        language
      ) as Record<string, string>;
      const codeI18n = normalizeLocalizedValue(
        activeDept.code_i18n || activeDept.code || "",
        language
      ) as Record<string, string>;

      return {
        institution: String(defaultInstId),
        branch: defaultBranchId,
        name: activeDept.name || "",
        name_i18n: nameI18n,
        code: activeDept.code || "",
        code_i18n: codeI18n,
        department_head: activeDept.department_head || "",
        has_quran_tracker: Boolean(activeDept.has_quran_tracker),
        order_rank: activeDept.order_rank ?? 1,
        is_active: activeDept.is_active ?? true,
      };
    }
    return {
      institution: String(defaultInstId),
      branch: defaultBranchId,
      name: "",
      name_i18n: {},
      code: "",
      code_i18n: {},
      department_head: "",
      has_quran_tracker: false,
      order_rank: 1,
      is_active: true,
    };
  }, [activeDept, activeTenantId, activeBranch, currentInstitution, institutions, language]);

  const [formData, setFormData] = useState<DepartmentFormData>(initialValues);
  const [submitting, setSubmitting] = useState(false);

  // Auto-Save / Draft Persistence (Strictly tenant-scoped)
  const scopedTenantKey =
    activeTenantId && activeTenantId !== "ALL"
      ? activeTenantId
      : formData.institution || "default";
  const storageKey = isEdit
    ? `dept_${scopedTenantKey}_edit_${activeDept?.id}`
    : `dept_create_${scopedTenantKey}`;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  useEffect(() => {
    setFormData(initialValues);
  }, [initialValues]);

  const selectedInst = useMemo(() => {
    const activeSelectedInstId =
      (activeTenantId && activeTenantId !== "ALL" ? String(activeTenantId) : "") ||
      (currentInstitution?.id ? String(currentInstitution.id) : "");

    const targetId = activeSelectedInstId || formData.institution;
    if (targetId) {
      return (
        institutions.find((i: any) => String(i.id) === String(targetId)) ||
        currentInstitution
      );
    }
    return currentInstitution;
  }, [activeTenantId, currentInstitution, formData.institution, institutions]);

  const deptQuotaLimit = selectedInst?.max_departments || 10;
  const currentDeptCount = selectedInst?.total_departments_count || 0;
  const isQuotaReached = !isEdit && currentDeptCount >= deptQuotaLimit && !isMultiTenantAdmin;

  const hasMultipleBranches = useMemo(() => {
    const branchCount =
      (branches && Array.isArray(branches) ? branches.length : 0) ||
      (selectedInst?.total_branches_count ?? 0);
    return branchCount > 1;
  }, [selectedInst, branches]);

  const resolvedBranchName = useMemo(() => {
    const targetBranchId =
      formData.branch && formData.branch !== "ALL"
        ? String(formData.branch)
        : activeBranch?.id && String(activeBranch.id) !== "ALL"
        ? String(activeBranch.id)
        : "";
    if (!targetBranchId) {
      return t("forms.allCampuses", "All Campuses");
    }
    const matched = branches?.find((b: any) => String(b.id) === String(targetBranchId));
    return (
      matched?.branch_name ||
      matched?.name ||
      (activeBranch && String(activeBranch.id) === String(targetBranchId)
        ? activeBranch.branch_name || activeBranch.name
        : "") ||
      t("forms.assignedCampus", "Assigned Campus")
    );
  }, [formData.branch, activeBranch, branches, t]);

  const resolvedPrimaryName = resolvePrimaryText(formData.name_i18n, formData.name, language);
  const resolvedPrimaryCode = resolvePrimaryText(formData.code_i18n, formData.code, language);

  const isDirty = useMemo(() => !areDeptValuesEqual(formData, initialValues), [formData, initialValues]);
  const isFormValid = resolvedPrimaryName.length > 0;
  const canSave = isDirty && isFormValid && !submitting && !isQuotaReached;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (isQuotaReached) {
      showToast(
        t("forms.department.quotaToast", `Department quota limit of ${deptQuotaLimit} reached for this academy.`, {
          limit: deptQuotaLimit,
        }),
        "error"
      );
      return;
    }
    if (!resolvedPrimaryName) {
      showToast(t("forms.department.nameRequired", "Department name is required."), "warning");
      return;
    }

    const targetInstId =
      (activeTenantId && activeTenantId !== "ALL" ? String(activeTenantId) : "") ||
      (currentInstitution?.id ? String(currentInstitution.id) : "") ||
      formData.institution ||
      (institutions?.[0]?.id ? String(institutions[0].id) : undefined);

    const targetBranchId =
      formData.branch && formData.branch !== "ALL"
        ? formData.branch
        : activeBranch?.id && String(activeBranch.id) !== "ALL"
        ? String(activeBranch.id)
        : null;

    setSubmitting(true);
    const payload = {
      institution: targetInstId || undefined,
      branch: targetBranchId,
      name: resolvedPrimaryName,
      name_i18n: formData.name_i18n || {},
      code: resolvedPrimaryCode,
      code_i18n: formData.code_i18n || {},
      department_head:
        formData.department_head && formData.department_head !== "ALL"
          ? formData.department_head
          : null,
      has_quran_tracker: formData.has_quran_tracker,
      order_rank: Number(formData.order_rank) || 1,
      is_active: formData.is_active,
    };

    try {
      if (isEdit && activeDept?.id) {
        await updateDepartment(activeDept.id, payload);
        showToast(t("forms.department.updated", "Department updated successfully."), "success");
      } else {
        await createDepartment(payload);
        showToast(t("forms.department.created", "Department created successfully."), "success");
      }
      clearDraft();
      window.dispatchEvent(new CustomEvent("spr_departments_updated"));
      onSaved?.();
    } catch (err: any) {
      showToast(err?.message || t("forms.department.saveError", "Failed to save department."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="space-y-6 pt-2 text-start">
        {/* Context Scope Indicator (Borderless Soft Surface) */}
        <div className="@container">
          <div
            className={`p-3 rounded-2xl theme-bg-app border-0 text-xs ${
              hasMultipleBranches
                ? "grid grid-cols-1 @[480px]:grid-cols-2 gap-3"
                : "flex items-center gap-2.5"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-xl theme-bg-surface flex items-center justify-center shrink-0">
                <BuildingIcon className="w-3.5 h-3.5 theme-accent" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-semibold tracking-wider theme-text-muted leading-tight">
                  {t("forms.academyLabel", "Academy")}
                </div>
                <div className="font-semibold theme-text-primary truncate text-xs">
                  {selectedInst?.name || t("forms.currentAcademy", "Current Academy")}
                </div>
              </div>
            </div>

            {hasMultipleBranches && (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-xl theme-bg-surface flex items-center justify-center shrink-0">
                  <DepartmentIcon className="w-3.5 h-3.5 theme-accent" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-semibold tracking-wider theme-text-muted leading-tight">
                    {t("forms.campusScopeLabel", "Campus Scope")}
                  </div>
                  <div className="font-semibold theme-text-primary truncate text-xs">
                    {resolvedBranchName}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Quota Limit Notice */}
        {isQuotaReached && (
          <div className="p-3.5 rounded-2xl bg-amber-500/15 border-0 text-amber-600 dark:text-amber-400 text-xs flex items-start gap-2.5 animate-fade-in">
            <DepartmentIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {t(
                  "forms.department.quotaTitle",
                  `Department Quota Limit Reached (${currentDeptCount}/${deptQuotaLimit})`,
                  { current: currentDeptCount, limit: deptQuotaLimit }
                )}
              </p>
              <p className="opacity-90 text-[11px] mt-0.5">
                {t(
                  "forms.department.quotaDesc",
                  `This academy has allocated all ${deptQuotaLimit} allowed departments. Update the quota limit to add more.`,
                  { limit: deptQuotaLimit }
                )}
              </p>
            </div>
          </div>
        )}

        {/* Section 1: Department Information */}
        <DrawerSection
          title={t("forms.department.sectionInfo", "Department Information")}
          icon={DepartmentIcon}
        >
          <div className="@container space-y-3.5">
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
              <CustomInput
                multiLanguage={true}
                label={t("forms.department.nameLabel", "Department Name")}
                required
                placeholder={t("forms.department.namePlaceholder", "e.g. Hifzul Quran or General Studies")}
                value={formData.name_i18n}
                onChange={(val: any) => {
                  const map = normalizeLocalizedValue(val, language) as Record<string, string>;
                  const primary = resolvePrimaryText(map, "", language);
                  setFormData((prev) => ({
                    ...prev,
                    name: primary,
                    name_i18n: map,
                  }));
                }}
              />
              <CustomInput
                multiLanguage={true}
                label={t("forms.department.codeLabel", "Department Code")}
                placeholder={t("forms.department.codePlaceholder", "e.g. HIFZ or GEN")}
                value={formData.code_i18n}
                onChange={(val: any) => {
                  const map = normalizeLocalizedValue(val, language) as Record<string, string>;
                  const primary = resolvePrimaryText(map, "", language);
                  setFormData((prev) => ({
                    ...prev,
                    code: primary,
                    code_i18n: map,
                  }));
                }}
              />
            </div>

            <TeacherSelect
              label={t("forms.department.headLabel", "Department Head")}
              value={formData.department_head}
              onChange={(val: string | number) =>
                setFormData((prev) => ({ ...prev, department_head: val === "ALL" ? "" : val }))
              }
              onlyTeachers={true}
              valueKey="user"
              allowAll={true}
              allValue=""
              allLabel={t("forms.department.noHeadAssigned", "No Head Assigned")}
              placeholder={t("forms.department.headPlaceholder", "Select Department Head...")}
              searchable={false}
            />
          </div>
        </DrawerSection>

        {/* Section 2: Curriculum & Assessment Presets */}
        <DrawerSection
          title={t("forms.department.sectionPresets", "Curriculum & Tracking Presets")}
          icon={BookOpenIcon}
        >
          <div className="@container">
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
              <RadioCard
                title={t("forms.department.classAssessmentTitle", "Class Assessment")}
                description={t(
                  "forms.department.classAssessmentDesc",
                  "Standard subject-based syllabus coverage, daily lesson plans, homework dispatch and classroom evaluation."
                )}
                icon={BookOpenIcon}
                selected={!formData.has_quran_tracker}
                onClick={() => setFormData((prev) => ({ ...prev, has_quran_tracker: false }))}
              />
              <RadioCard
                title={t("forms.department.progressAssessmentTitle", "Progress Assessment")}
                description={t(
                  "forms.department.progressAssessmentDesc",
                  "Individual student milestone tracking, daily progress logs and retention metrics."
                )}
                icon={TrendingUpIcon}
                selected={formData.has_quran_tracker}
                onClick={() => setFormData((prev) => ({ ...prev, has_quran_tracker: true }))}
              />
            </div>
          </div>
        </DrawerSection>

        {/* Action Buttons */}
        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          isSaveDisabled={!canSave}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={
            isEdit
              ? t("forms.saveChanges", "Save Changes")
              : t("forms.department.createBtn", "Create Department")
          }
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
