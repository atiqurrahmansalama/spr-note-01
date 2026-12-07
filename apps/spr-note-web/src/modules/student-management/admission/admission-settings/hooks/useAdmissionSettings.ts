import { useEffect, useMemo, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { getBranches } from '@/api/academy';
import { getStaffList } from '@/api/staff';
import { taxonomiesApi } from '@/api/taxonomies';
import { syncTenantTaxonomies } from '@/utils/sync/taxonomySync';
import { fetchWithAuth } from '@/utils/authService';
import {
  academicYearsStore,
  admissionSettingsStore,
  DEFAULT_PREVIOUS_CLASSES,
  getAcademicYearStatus,
  getBranchDisplayName,
} from '@/utils/localStore';
import { useStudentAdmissionTranslation } from '../../locales';
import type {
  ApprovalStageRule,
  ApproverRoleOption,
  ApproverStaffOption,
} from '../types';

export function useAdmissionSettings(propTenantId?: string | null) {
  const { showToast } = useToast() as any;
  const { activeTenantId: contextTenantId } = useTenant() as any;
  const { t } = useStudentAdmissionTranslation();
  const activeTenantId = propTenantId || contextTenantId;

  const [settings, setSettings] = useState<any>(() =>
    admissionSettingsStore.getSettings(activeTenantId)
  );
  const [academicYears, setAcademicYears] = useState<any[]>(() =>
    academicYearsStore.getAcademicYears(activeTenantId)
  );
  const [branches, setBranches] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [staffMembers, setStaffMembers] = useState<any[]>([]);
  const [loadingApprovers, setLoadingApprovers] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const loadData = async () => {
      setLoadingApprovers(true);
      try {
        const [branchData, deptRes, classRes, rolesRes, staffData] = await Promise.all([
          getBranches().catch(() => []),
          fetchWithAuth('/api/v1/departments/').catch(() => null),
          fetchWithAuth('/api/v1/classes/?page_size=500&all=true').catch(() => null),
          fetchWithAuth('/api/v1/roles/').catch(() => null),
          getStaffList({ is_active: true }).catch(() => []),
          syncTenantTaxonomies(activeTenantId).catch(() => null),
        ]);

        if (!isMounted) return;
        const bList = Array.isArray(branchData) ? branchData : (branchData as any)?.results || [];
        setBranches(bList);

        if (deptRes && (deptRes as any).ok) {
          const dData = await (deptRes as any).json();
          setDepartments(Array.isArray(dData) ? dData : dData.results || []);
        }

        if (classRes && (classRes as any).ok) {
          const cData = await (classRes as any).json();
          setClasses(Array.isArray(cData) ? cData : cData.results || []);
        }

        if (rolesRes && (rolesRes as any).ok) {
          const rData = await (rolesRes as any).json();
          setRoles(Array.isArray(rData) ? rData : rData.results || []);
        }

        const sList = Array.isArray(staffData) ? staffData : (staffData as any)?.results || [];
        setStaffMembers(sList);
      } catch (err) {
        console.warn('Failed to load metadata for admission settings:', err);
      } finally {
        if (isMounted) setLoadingApprovers(false);
      }
    };
    loadData();

    const handleMetadataSync = () => loadData();
    window.addEventListener('spr_branches_updated', handleMetadataSync);
    window.addEventListener('spr_departments_updated', handleMetadataSync);
    window.addEventListener('spr_class_updated', handleMetadataSync);

    return () => {
      isMounted = false;
      window.removeEventListener('spr_branches_updated', handleMetadataSync);
      window.removeEventListener('spr_departments_updated', handleMetadataSync);
      window.removeEventListener('spr_class_updated', handleMetadataSync);
    };
  }, [activeTenantId]);

  useEffect(() => {
    const handleAcademicUpdate = () => {
      setAcademicYears(academicYearsStore.getAcademicYears(activeTenantId));
    };
    const handleSettingsUpdate = () => {
      setSettings(admissionSettingsStore.getSettings(activeTenantId));
    };
    window.addEventListener('spr_academic_years_updated', handleAcademicUpdate);
    window.addEventListener('spr_admission_settings_updated', handleSettingsUpdate);
    return () => {
      window.removeEventListener('spr_academic_years_updated', handleAcademicUpdate);
      window.removeEventListener('spr_admission_settings_updated', handleSettingsUpdate);
    };
  }, [activeTenantId]);

  const currentActiveAcademicYear = useMemo(
    () => academicYearsStore.getActiveYear(activeTenantId),
    [activeTenantId, academicYears]
  );

  const academicYearOptions = useMemo(() => {
    const opts: Array<{ label: string; value: any }> = [
      {
        label: `Active Academic Year (Auto: ${currentActiveAcademicYear?.name || 'Active Session'})`,
        value: 'ACTIVE_YEAR',
      },
    ];
    academicYears.forEach((ay) => {
      const status = getAcademicYearStatus(ay.startDate, ay.endDate);
      const tag = status === 'ACTIVE' ? ' (Active)' : status === 'UPCOMING' ? ' (Upcoming)' : ' (Completed)';
      opts.push({ label: `${ay.name}${tag}`, value: ay.id });
    });
    return opts;
  }, [academicYears, currentActiveAcademicYear]);

  const openBranches = useMemo(() => {
    if (settings.branch_admission_mode === 'SPECIFIC') {
      const allowed = (settings.allowed_admission_branches || []).map(String);
      return allowed.length > 0 ? branches.filter((b) => allowed.includes(String(b.id))) : [];
    }
    return branches;
  }, [branches, settings.branch_admission_mode, settings.allowed_admission_branches]);

  const allBranchOptions = useMemo(
    () =>
      branches.map((b) => {
        const bName = getBranchDisplayName(b);
        const bCode = b.branch_code || b.code;
        return { label: bName + (bCode ? ` (${bCode})` : ''), value: String(b.id) };
      }),
    [branches]
  );

  const openBranchOptions = useMemo(
    () =>
      openBranches.map((b) => {
        const bName = getBranchDisplayName(b);
        const bCode = b.branch_code || b.code;
        return { label: bName + (bCode ? ` (${bCode})` : ''), value: String(b.id) };
      }),
    [openBranches]
  );

  const [selectedGenderBranchId, setSelectedGenderBranchId] = useState<any>(null);
  const [selectedMotherConfigBranchId, setSelectedMotherConfigBranchId] = useState<any>(null);
  const [selectedDeptConfigBranchId, setSelectedDeptConfigBranchId] = useState<any>(null);
  const [selectedClassConfigBranchId, setSelectedClassConfigBranchId] = useState<any>(null);
  const [newPrevClassInput, setNewPrevClassInput] = useState<string>('');

  useEffect(() => {
    if (openBranches.length === 0) return;
    const validIds = openBranches.map((b) => String(b.id));
    if (!selectedGenderBranchId || !validIds.includes(String(selectedGenderBranchId))) {
      setSelectedGenderBranchId(openBranches[0].id);
    }
    if (!selectedMotherConfigBranchId || !validIds.includes(String(selectedMotherConfigBranchId))) {
      setSelectedMotherConfigBranchId(openBranches[0].id);
    }
    if (!selectedDeptConfigBranchId || !validIds.includes(String(selectedDeptConfigBranchId))) {
      setSelectedDeptConfigBranchId(openBranches[0].id);
    }
    if (!selectedClassConfigBranchId || !validIds.includes(String(selectedClassConfigBranchId))) {
      setSelectedClassConfigBranchId(openBranches[0].id);
    }
  }, [
    openBranches,
    selectedGenderBranchId,
    selectedMotherConfigBranchId,
    selectedDeptConfigBranchId,
    selectedClassConfigBranchId,
  ]);

  const resolveActiveBranch = (selectedId: any) =>
    selectedId && openBranches.some((b) => String(b.id) === String(selectedId))
      ? selectedId
      : openBranches[0]?.id;

  const activeGenderBranchId = resolveActiveBranch(selectedGenderBranchId);
  const activeMotherBranchId = resolveActiveBranch(selectedMotherConfigBranchId);
  const activeDeptBranchId = resolveActiveBranch(selectedDeptConfigBranchId);
  const activeClassBranchId = resolveActiveBranch(selectedClassConfigBranchId);

  const getDeptIdFromClass = (c: any) => {
    if (!c) return null;
    const val = c.department !== undefined && c.department !== null ? c.department : c.department_id;
    return val && typeof val === 'object' ? val.id : val;
  };

  const branchDepartmentOptions = useMemo(() => {
    if (!activeDeptBranchId) return [];
    return departments
      .filter((d) => {
        const bVal = d.branch !== undefined && d.branch !== null ? d.branch : d.branch_id;
        const bId = bVal && typeof bVal === 'object' ? bVal.id : bVal;
        return !bId || String(bId) === String(activeDeptBranchId);
      })
      .map((d) => {
        const bVal = d.branch !== undefined && d.branch !== null ? d.branch : d.branch_id;
        return {
          label: `${d.code ? `${d.name} (${d.code})` : d.name}${!bVal ? ' (All Branches)' : ''}`,
          value: String(d.id),
          raw: d,
        };
      });
  }, [departments, activeDeptBranchId]);

  const branchClassOptions = useMemo(() => {
    let list = classes;
    if (activeClassBranchId) {
      list = list.filter((c) => {
        const cBranchVal = c.branch !== undefined && c.branch !== null ? c.branch : c.branch_id;
        const cBranchId = cBranchVal && typeof cBranchVal === 'object' ? cBranchVal.id : cBranchVal;
        if (cBranchId && String(cBranchId) !== String(activeClassBranchId)) return false;

        const dId = getDeptIdFromClass(c);
        if (dId) {
          const deptObj = departments.find((d) => String(d.id) === String(dId));
          if (deptObj) {
            const deptBranchVal =
              deptObj.branch !== undefined && deptObj.branch !== null
                ? deptObj.branch
                : deptObj.branch_id;
            const deptBranchId =
              deptBranchVal && typeof deptBranchVal === 'object' ? deptBranchVal.id : deptBranchVal;
            if (deptBranchId && String(deptBranchId) !== String(activeClassBranchId)) return false;
          }
        }
        return true;
      });

      if (settings.department_admission_mode === 'BRANCH_SPECIFIC') {
        const bDepts = settings.branch_department_rules?.[activeClassBranchId];
        if (Array.isArray(bDepts) && bDepts.length > 0) {
          const allowedDepts = bDepts.map(String);
          list = list.filter((c) => {
            const dId = getDeptIdFromClass(c);
            return dId ? allowedDepts.includes(String(dId)) : false;
          });
        }
      }
    }

    return list.map((c) => {
      const deptName =
        c.department_name || (c.department && typeof c.department === 'object' ? c.department.name : '');
      return {
        label: c.code ? `${c.name} (${c.code})${deptName ? ` - ${deptName}` : ''}` : c.name,
        value: String(c.id),
        raw: c,
      };
    });
  }, [
    classes,
    departments,
    settings.department_admission_mode,
    settings.branch_department_rules,
    activeClassBranchId,
  ]);

  const roleOptions: ApproverRoleOption[] = useMemo(() => {
    const mapped = roles
      .filter((r) => r && (r.id || r.name))
      .map((r) => ({
        value: String(r.id || r.name),
        label: r.description ? `${r.name} — ${r.description}` : String(r.name),
        roleId: r.id,
        roleName: String(r.name),
      }));
    if (mapped.length > 0) return mapped;
    return [
      { value: 'Administrator', label: 'Administrator', roleName: 'Administrator' },
      { value: 'Principal', label: 'Principal', roleName: 'Principal' },
      { value: 'Registrar', label: 'Registrar', roleName: 'Registrar' },
    ];
  }, [roles]);

  const staffOptions: ApproverStaffOption[] = useMemo(() => {
    return staffMembers
      .filter((s) => s && (s.user || s.user_id))
      .map((s) => {
        const userId = s.user || s.user_id;
        const name = s.user_name || s.name || `Staff #${userId}`;
        const sub = s.designation || s.user_role || '';
        return {
          value: String(userId),
          label: sub ? `${name} (${sub})` : name,
          userId,
          userName: name,
          designation: sub,
        };
      });
  }, [staffMembers]);

  const handleSave = (updated: any) => {
    const nextSettings = { ...settings, ...updated };
    setSettings(nextSettings);
    const saved = admissionSettingsStore.saveSettings(activeTenantId, nextSettings);
    if (typeof navigator === 'undefined' || navigator.onLine) {
      taxonomiesApi
        .bulkSyncTaxonomies({ admission_settings: saved }, activeTenantId)
        .catch(() => {});
    }
    showToast(t('policies.savedToast', 'Admission configuration saved successfully'), 'success');
  };

  const normalizedApprovalStages: ApprovalStageRule[] = useMemo(() => {
    const rawList = Array.isArray(settings.approval_stages) ? settings.approval_stages : [];
    if (rawList.length === 0) {
      const firstRole = roleOptions[0];
      return [
        {
          id: 'stage_1',
          stage_order: 1,
          title: t('policies.defaultStageTitle', 'Review Stage {{num}}', { num: 1 }),
          approver_type: 'ROLE',
          approver_role_id: firstRole?.roleId || '',
          approver_role_name: firstRole?.roleName || 'Administrator',
          approver_user_id: '',
          approver_user_name: '',
        },
      ];
    }
    return rawList.map((st: any, idx: number) => ({
      id: String(st?.id || `stage_${idx + 1}`),
      stage_order: idx + 1,
      title: String(st?.title || t('policies.defaultStageTitle', 'Review Stage {{num}}', { num: idx + 1 })),
      approver_type: st?.approver_type === 'USER' ? 'USER' : 'ROLE',
      approver_role_id: st?.approver_role_id ?? '',
      approver_role_name: st?.approver_role_name ?? '',
      approver_user_id: st?.approver_user_id ?? '',
      approver_user_name: st?.approver_user_name ?? '',
    }));
  }, [settings.approval_stages, roleOptions, t]);

  const handleToggleApproval = (enabled: boolean) => {
    handleSave({
      approval_enabled: enabled,
      approval_stages: normalizedApprovalStages,
    });
  };

  const handleAddApprovalStage = () => {
    const nextNum = normalizedApprovalStages.length + 1;
    const defaultRole = roleOptions[0];
    const nextStage: ApprovalStageRule = {
      id: `stage_${Date.now()}`,
      stage_order: nextNum,
      title: t('policies.defaultStageTitle', 'Review Stage {{num}}', { num: nextNum }),
      approver_type: 'ROLE',
      approver_role_id: defaultRole?.roleId || '',
      approver_role_name: defaultRole?.roleName || 'Administrator',
      approver_user_id: '',
      approver_user_name: '',
    };
    handleSave({
      approval_enabled: true,
      approval_stages: [...normalizedApprovalStages, nextStage],
    });
  };

  const handleUpdateApprovalStage = (stageId: string, updates: Partial<ApprovalStageRule>) => {
    const nextStages = normalizedApprovalStages.map((stage) =>
      stage.id === stageId ? { ...stage, ...updates } : stage
    );
    handleSave({ approval_stages: nextStages });
  };

  const handleRemoveApprovalStage = (stageId: string) => {
    if (normalizedApprovalStages.length <= 1) return;
    const filtered = normalizedApprovalStages
      .filter((s) => s.id !== stageId)
      .map((s, idx) => ({ ...s, stage_order: idx + 1 }));
    handleSave({ approval_stages: filtered });
  };

  const handleMoveApprovalStage = (stageId: string, direction: 'up' | 'down') => {
    const idx = normalizedApprovalStages.findIndex((s) => s.id === stageId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= normalizedApprovalStages.length) return;
    const next = [...normalizedApprovalStages];
    const [moved] = next.splice(idx, 1);
    next.splice(swapIdx, 0, moved);
    handleSave({
      approval_stages: next.map((s, i) => ({ ...s, stage_order: i + 1 })),
    });
  };

  const handleBranchRuleUpdate = (ruleKey: string, branchId: any, value: any) => {
    const nextRules = { ...(settings[ruleKey] || {}), [branchId]: value };
    handleSave({ [ruleKey]: nextRules });
  };

  const handleAddPreviousClass = () => {
    const trimmed = newPrevClassInput.trim();
    if (!trimmed) return;
    const currentList: string[] = settings.previous_classes_list || DEFAULT_PREVIOUS_CLASSES;
    if (currentList.some((c) => c.toLowerCase() === trimmed.toLowerCase())) return;
    handleSave({ previous_classes_list: [...currentList, trimmed] });
    setNewPrevClassInput('');
  };

  const handleRemovePreviousClass = (clsName: string) => {
    const currentList: string[] = settings.previous_classes_list || DEFAULT_PREVIOUS_CLASSES;
    handleSave({ previous_classes_list: currentList.filter((c) => c !== clsName) });
  };

  const handleResetPreviousClasses = () => {
    handleSave({ previous_classes_list: DEFAULT_PREVIOUS_CLASSES });
  };

  return {
    settings,
    currentActiveAcademicYear,
    academicYearOptions,
    branches,
    openBranches,
    allBranchOptions,
    openBranchOptions,
    activeGenderBranchId,
    setSelectedGenderBranchId,
    activeMotherBranchId,
    setSelectedMotherConfigBranchId,
    activeDeptBranchId,
    setSelectedDeptConfigBranchId,
    activeClassBranchId,
    setSelectedClassConfigBranchId,
    branchDepartmentOptions,
    branchClassOptions,
    handleSave,
    handleBranchRuleUpdate,
    newPrevClassInput,
    setNewPrevClassInput,
    handleAddPreviousClass,
    handleRemovePreviousClass,
    handleResetPreviousClasses,
    approvalEnabled: Boolean(settings.approval_enabled),
    approvalStages: normalizedApprovalStages,
    roleOptions,
    staffOptions,
    loadingApprovers,
    handleToggleApproval,
    handleAddApprovalStage,
    handleUpdateApprovalStage,
    handleRemoveApprovalStage,
    handleMoveApprovalStage,
  };
}
