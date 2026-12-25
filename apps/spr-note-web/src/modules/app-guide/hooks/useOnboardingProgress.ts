import { useState, useCallback, useEffect } from 'react';
import { useTenant } from '@/context/TenantContext';

function buildChecklistStorageKey(tenantId?: string | null): string {
  const safeTenant = tenantId && tenantId !== 'ALL' ? String(tenantId) : 'default';
  return `spr_app_guide_checklist_${safeTenant}_v1`;
}

export function useOnboardingProgress() {
  const { activeTenantId } = useTenant();
  const storageKey = buildChecklistStorageKey(activeTenantId);

  const readIds = useCallback((): string[] => {
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }, [storageKey]);

  const [completedIds, setCompletedIds] = useState<string[]>(() => readIds());

  useEffect(() => {
    setCompletedIds(readIds());
  }, [readIds]);

  const toggleItem = useCallback(
    (id: string) => {
      setCompletedIds((prev) => {
        const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [storageKey]
  );

  const resetProgress = useCallback(() => {
    setCompletedIds([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  }, [storageKey]);

  return { completedIds, toggleItem, resetProgress };
}
