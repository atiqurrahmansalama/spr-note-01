import { useCallback, useMemo, useState } from 'react';
import type { KeyTaxonomyItem } from '@/components/print/keyLibrary';
import {
  getAllGroupedNotificationKeys,
  getKeysForNotificationScope,
  SAMPLE_PREVIEW_CONTEXT,
} from '../../utils/notificationScopeRegistry';

interface TokenMatchState {
  startIndex: number;
  endIndex: number;
  query: string;
}

export interface UseMergeTokenAutocompleteOptions {
  value: string;
  onChange: (nextValue: string) => void;
  scopeId?: string;
  eventType?: string;
  liveContext?: Record<string, unknown>;
}

/**
 * Provides inline `{` / `{{` DocLab merge-token detection, filtering,
 * keyboard navigation, and insertion for notification Subject / Body fields.
 */
export function useMergeTokenAutocomplete({
  value,
  onChange,
  scopeId,
  eventType,
  liveContext = SAMPLE_PREVIEW_CONTEXT,
}: UseMergeTokenAutocompleteOptions) {
  const [matchState, setMatchState] = useState<TokenMatchState | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const allKeys = useMemo<KeyTaxonomyItem[]>(() => {
    const scopeKeys = getKeysForNotificationScope(scopeId, eventType, liveContext);
    const grouped = getAllGroupedNotificationKeys(liveContext).flatMap((g) => g.items);
    const map = new Map<string, KeyTaxonomyItem>();
    for (const item of [...scopeKeys, ...grouped]) {
      const clean = item.key.replace(/[{}]/g, '');
      if (!map.has(clean)) {
        map.set(clean, { ...item, key: clean });
      }
    }
    return Array.from(map.values());
  }, [scopeId, eventType, liveContext]);

  const suggestions = useMemo<KeyTaxonomyItem[]>(() => {
    if (!matchState) return [];
    const q = matchState.query.trim().toLowerCase();
    const filtered = q
      ? allKeys.filter(
          (item) =>
            item.key.toLowerCase().includes(q) ||
            item.label.toLowerCase().includes(q)
        )
      : allKeys;
    return filtered.slice(0, 8);
  }, [matchState, allKeys]);

  const inspectCaret = useCallback(
    (text: string, caretPosition: number | null | undefined) => {
      if (caretPosition === null || caretPosition === undefined || caretPosition < 0) {
        setMatchState(null);
        return;
      }
      const beforeCaret = text.slice(0, caretPosition);
      const tokenMatch = beforeCaret.match(/\{\{?([a-zA-Z0-9_.\-]*)$/);
      if (!tokenMatch) {
        setMatchState(null);
        return;
      }
      const startIndex = caretPosition - tokenMatch[0].length;
      setMatchState({
        startIndex,
        endIndex: caretPosition,
        query: tokenMatch[1] || '',
      });
      setSelectedIndex(0);
    },
    []
  );

  const applySuggestion = useCallback(
    (
      item: KeyTaxonomyItem,
      targetElement?: HTMLInputElement | HTMLTextAreaElement | null
    ) => {
      if (!matchState) return;
      const inserted = `{{${item.key}}}`;
      const prefix = value.slice(0, matchState.startIndex);
      const suffix = value.slice(matchState.endIndex);
      const nextText = `${prefix}${inserted}${suffix}`;
      onChange(nextText);
      setMatchState(null);

      if (targetElement) {
        const nextCursor = prefix.length + inserted.length;
        requestAnimationFrame(() => {
          targetElement.focus();
          targetElement.setSelectionRange(nextCursor, nextCursor);
        });
      }
    },
    [matchState, value, onChange]
  );

  const handleKeyDown = useCallback(
    (
      e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
      targetElement?: HTMLInputElement | HTMLTextAreaElement | null
    ) => {
      if (!matchState || suggestions.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % suggestions.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const picked = suggestions[selectedIndex] || suggestions[0];
        if (picked) {
          applySuggestion(picked, targetElement || e.currentTarget);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setMatchState(null);
      }
    },
    [matchState, suggestions, selectedIndex, applySuggestion]
  );

  const closeAutocomplete = useCallback(() => {
    setMatchState(null);
  }, []);

  return {
    isOpen: Boolean(matchState && suggestions.length > 0),
    suggestions,
    selectedIndex,
    inspectCaret,
    applySuggestion,
    handleKeyDown,
    closeAutocomplete,
  };
}
