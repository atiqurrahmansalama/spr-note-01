import type React from 'react';
import { useFormAutoSave } from '@/hooks/useFormAutoSave';
import { useTenant } from '@/context/TenantContext';
import type { AutoSaveStatus } from '@/components/ui/AutoSaveBadge';

export interface UseFinanceAutoSaveOptions<T extends Record<string, any>> {
  formData: T;
  setFormData?: React.Dispatch<React.SetStateAction<T>> | ((updater: (prev: T) => T) => void);
  formKey: string;
  debounceMs?: number;
  enabled?: boolean;
  isLocked?: boolean;
  autoRestore?: boolean;
}

export interface UseFinanceAutoSaveResult {
  status: AutoSaveStatus;
  lastSavedAt: string | null;
  isSaving: boolean;
  isSaved: boolean;
  isUnsaved: boolean;
  hasRestoredDraft: boolean;
  clearDraft: () => void;
  forceSave: () => Promise<void>;
}

/**
 * Tenant-scoped Finance Form Auto-Save hook.
 * Wraps the shared `useFormAutoSave` utility and automatically prefixes
 * storage keys with the active tenant/institution ID for strict data isolation.
 */
export function useFinanceAutoSave<T extends Record<string, any>>({
  formData,
  setFormData,
  formKey,
  debounceMs = 450,
  enabled = true,
  isLocked = false,
  autoRestore = true,
}: UseFinanceAutoSaveOptions<T>): UseFinanceAutoSaveResult {
  const { activeTenantId } = useTenant() as { activeTenantId?: string | null };
  const tenantSlug =
    activeTenantId && activeTenantId !== 'null' && activeTenantId !== 'undefined'
      ? activeTenantId
      : 'default';

  return useFormAutoSave({
    formData,
    setFormData: setFormData as any,
    storageKey: `finance_${tenantSlug}_${formKey}`,
    debounceMs,
    enabled,
    isLocked,
    autoRestore,
  }) as UseFinanceAutoSaveResult;
}
