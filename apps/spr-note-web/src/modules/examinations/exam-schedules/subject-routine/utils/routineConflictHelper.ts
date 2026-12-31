import { RoutineConflictResult } from '../types';
import {
  UnifiedConflictItem,
  detectSharedRoutineConflicts,
} from '../../utils/scheduleConflictEngine';
import { Exam } from '../../exam-details/types';

export type ItemConflict = UnifiedConflictItem;

/**
 * Delegates directly to the canonical shared scheduleConflictEngine (Single Source of Truth).
 */
export function detectRoutineConflicts(
  items: any[] = [],
  activeExam?: Exam | null
): RoutineConflictResult {
  return detectSharedRoutineConflicts(items, activeExam) as unknown as RoutineConflictResult;
}

/**
 * Get conflict details for a specific item
 */
export function getItemConflicts(
  itemId: string | number | undefined | null,
  conflictMap: Map<string, any[]> | undefined | null
) {
  if (!conflictMap || !itemId) return null;
  const list = conflictMap.get(String(itemId));
  if (!list || list.length === 0) return null;

  const hasDanger = list.some((c) => c.severity === 'danger');
  return {
    hasConflict: true,
    severity: hasDanger ? ('danger' as const) : ('warning' as const),
    conflicts: list,
    primaryMessage: list[0]?.message || 'Scheduling conflict detected.',
  };
}
