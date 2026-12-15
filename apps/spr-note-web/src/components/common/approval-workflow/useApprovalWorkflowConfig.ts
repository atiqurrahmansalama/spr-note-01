import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { getStaffList } from '@/api/staff';
import { taxonomiesApi } from '@/api/taxonomies';
import { syncTenantTaxonomies } from '@/utils/sync/taxonomySync';
import { readJSON, writeJSON } from '@/stores/coreStore';
import { admissionSettingsStore } from '@/utils/localStore';
import { useApprovalWorkflowTranslation } from './locales';
import type {
  ApproverStaffOption,
  StaffApprovalStageRule,
  WorkflowTaxonomyKey,
} from './types';

function buildStorageKey(taxonomyKey: WorkflowTaxonomyKey, tenantId: string): string {
  return `spr_${taxonomyKey}_${tenantId || 'default'}`;
}

function readWorkflowSettings(taxonomyKey: WorkflowTaxonomyKey, tenantId: string): Record<string, any> {
  if (taxonomyKey === 'admission_settings') {
    return admissionSettingsStore.getSettings(tenantId) || {};
  }
  const raw = readJSON(buildStorageKey(taxonomyKey, tenantId), null);
  return raw && typeof raw === 'object' ? raw : {};
}

function persistWorkflowSettings(
  taxonomyKey: WorkflowTaxonomyKey,
  tenantId: string,
  nextData: Record<string, any>
): Record<string, any> {
  if (taxonomyKey === 'admission_settings') {
    return admissionSettingsStore.saveSettings(tenantId, nextData);
  }
  const safeData = {
    ...nextData,
    updatedAt: new Date().toISOString(),
  };
  writeJSON(buildStorageKey(taxonomyKey, tenantId), safeData);
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(`spr_${taxonomyKey}_updated`, { detail: safeData }));
    }
  } catch {}
  return safeData;
}

/**
 * Shared hook managing Staff-only multi-stage approval workflow settings
 * with bidirectional TenantTaxonomySetting cloud synchronization.
 */
export function useApprovalWorkflowConfig(
  taxonomyKey: WorkflowTaxonomyKey,
  propTenantId?: string | null
) {
  const { showToast } = useToast() as any;
  const { activeTenantId: contextTenantId } = useTenant() as any;
  const { t } = useApprovalWorkflowTranslation();
  const activeTenantId = String(propTenantId || contextTenantId || 'default');

  const [settings, setSettings] = useState<Record<string, any>>(() =>
    readWorkflowSettings(taxonomyKey, activeTenantId)
  );
  const [staffMembers, setStaffMembers] = useState<any[]>([]);
  const [loadingStaff, setLoadingStaff] = useState<boolean>(false);

  useEffect(() => {
    setSettings(readWorkflowSettings(taxonomyKey, activeTenantId));
  }, [taxonomyKey, activeTenantId]);

  useEffect(() => {
    const eventName = `spr_${taxonomyKey}_updated`;
    const handleSyncUpdate = () => {
      setSettings(readWorkflowSettings(taxonomyKey, activeTenantId));
    };
    window.addEventListener(eventName, handleSyncUpdate);
    window.addEventListener('spr_taxonomies_synced', handleSyncUpdate);
    return () => {
      window.removeEventListener(eventName, handleSyncUpdate);
      window.removeEventListener('spr_taxonomies_synced', handleSyncUpdate);
    };
  }, [taxonomyKey, activeTenantId]);

  useEffect(() => {
    let isMounted = true;
    const loadStaffAndCloud = async () => {
      setLoadingStaff(true);
      try {
        const [staffData] = await Promise.all([
          getStaffList({ is_active: true }).catch(() => []),
          syncTenantTaxonomies(activeTenantId).catch(() => null),
        ]);
        if (!isMounted) return;
        const list = Array.isArray(staffData) ? staffData : (staffData as any)?.results || [];
        setStaffMembers(list);
      } catch (err) {
        console.warn('[ApprovalWorkflowConfig] Failed to load staff directory:', err);
      } finally {
        if (isMounted) setLoadingStaff(false);
      }
    };
    loadStaffAndCloud();
    return () => {
      isMounted = false;
    };
  }, [activeTenantId]);

  const staffOptions: ApproverStaffOption[] = useMemo(() => {
    return staffMembers
      .filter((s) => s && (s.user || s.user_id))
      .map((s) => {
        const userId = s.user || s.user_id;
        const userName = s.user_name || s.name || `Staff #${userId}`;
        const sub = s.designation || s.user_role || '';
        return {
          value: String(userId),
          label: sub ? `${userName} (${sub})` : userName,
          userId,
          userName,
          designation: sub,
        };
      });
  }, [staffMembers]);

  const approvalStages: StaffApprovalStageRule[] = useMemo(() => {
    const rawList = Array.isArray(settings.approval_stages) ? settings.approval_stages : [];
    const fallbackStaff = staffOptions[0];

    if (rawList.length === 0) {
      return [
        {
          id: 'stage_1',
          stage_order: 1,
          title: t('defaultStageTitle', 'Review Stage {{num}}', { num: 1 }),
          approver_type: 'USER',
          approver_user_id: fallbackStaff?.userId || '',
          approver_user_name: fallbackStaff?.userName || '',
        },
      ];
    }

    return rawList.map((st: any, idx: number) => ({
      id: String(st?.id || `stage_${idx + 1}`),
      stage_order: idx + 1,
      title: String(st?.title || t('defaultStageTitle', 'Review Stage {{num}}', { num: idx + 1 })),
      approver_type: 'USER',
      approver_user_id: st?.approver_user_id || '',
      approver_user_name: String(st?.approver_user_name || ''),
    }));
  }, [settings.approval_stages, staffOptions, t]);

  const saveUpdate = useCallback(
    (patch: Record<string, any>) => {
      const current = readWorkflowSettings(taxonomyKey, activeTenantId);
      const merged = { ...current, ...patch };
      const saved = persistWorkflowSettings(taxonomyKey, activeTenantId, merged);
      setSettings(saved);
      if (typeof navigator === 'undefined' || navigator.onLine) {
        taxonomiesApi.bulkSyncTaxonomies({ [taxonomyKey]: saved }, activeTenantId).catch(() => {});
      }
      showToast(t('savedToast', 'Approval workflow configuration saved'), 'success');
    },
    [taxonomyKey, activeTenantId, showToast, t]
  );

  const handleToggleApproval = useCallback(
    (enabled: boolean) => {
      const stagesWithDefaults = approvalStages.map((st) => {
        if (st.approver_user_id || staffOptions.length === 0) return st;
        return {
          ...st,
          approver_user_id: staffOptions[0].userId,
          approver_user_name: staffOptions[0].userName,
        };
      });
      saveUpdate({
        approval_enabled: enabled,
        approval_stages: stagesWithDefaults,
      });
    },
    [approvalStages, staffOptions, saveUpdate]
  );

  const handleToggleQuickApproval = useCallback(
    (enabled: boolean) => {
      saveUpdate({
        require_quick_approval: enabled,
      });
    },
    [saveUpdate]
  );

  const handleAddStage = useCallback(() => {
    const nextNum = approvalStages.length + 1;
    const defaultStaff = staffOptions[Math.min(nextNum - 1, Math.max(0, staffOptions.length - 1))];
    const nextStage: StaffApprovalStageRule = {
      id: `stage_${Date.now()}`,
      stage_order: nextNum,
      title: t('defaultStageTitle', 'Review Stage {{num}}', { num: nextNum }),
      approver_type: 'USER',
      approver_user_id: defaultStaff?.userId || '',
      approver_user_name: defaultStaff?.userName || '',
    };
    saveUpdate({
      approval_enabled: true,
      approval_stages: [...approvalStages, nextStage],
    });
  }, [approvalStages, staffOptions, saveUpdate, t]);

  const handleUpdateStage = useCallback(
    (stageId: string, updates: Partial<StaffApprovalStageRule>) => {
      const next = approvalStages.map((stage) =>
        stage.id === stageId ? { ...stage, ...updates, approver_type: 'USER' as const } : stage
      );
      saveUpdate({ approval_stages: next });
    },
    [approvalStages, saveUpdate]
  );

  const handleRemoveStage = useCallback(
    (stageId: string) => {
      if (approvalStages.length <= 1) return;
      const next = approvalStages
        .filter((s) => s.id !== stageId)
        .map((s, idx) => ({ ...s, stage_order: idx + 1 }));
      saveUpdate({ approval_stages: next });
    },
    [approvalStages, saveUpdate]
  );

  const handleMoveStage = useCallback(
    (stageId: string, direction: 'up' | 'down') => {
      const idx = approvalStages.findIndex((s) => s.id === stageId);
      if (idx < 0) return;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= approvalStages.length) return;
      const next = [...approvalStages];
      const [moved] = next.splice(idx, 1);
      next.splice(swapIdx, 0, moved);
      saveUpdate({
        approval_stages: next.map((s, i) => ({ ...s, stage_order: i + 1 })),
      });
    },
    [approvalStages, saveUpdate]
  );

  return {
    approvalEnabled: Boolean(settings.approval_enabled),
    requireQuickApproval: Boolean(settings.require_quick_approval),
    approvalStages,
    staffOptions,
    loadingStaff,
    handleToggleApproval,
    handleToggleQuickApproval,
    handleAddStage,
    handleUpdateStage,
    handleRemoveStage,
    handleMoveStage,
  };
}
