import React from 'react';
import type { KeyTaxonomyItem } from '@/components/print/keyLibrary';
import { TagIcon } from '@/components/ui/Icons';

export interface MergeTokenAutocompletePopoverProps {
  isOpen: boolean;
  suggestions: KeyTaxonomyItem[];
  selectedIndex: number;
  onSelect: (item: KeyTaxonomyItem) => void;
}

/**
 * Floating borderless suggestion list triggered by typing `{` or `{{` inside template inputs.
 */
export default function MergeTokenAutocompletePopover({
  isOpen,
  suggestions,
  selectedIndex,
  onSelect,
}: MergeTokenAutocompletePopoverProps) {
  if (!isOpen || suggestions.length === 0) {
    return null;
  }

  return (
    <div className="mt-1.5 rounded-2xl theme-bg-surface shadow-lg border-0 p-1.5 space-y-0.5 max-h-56 overflow-y-auto z-30">
      {suggestions.map((item, idx) => {
        const isActive = idx === selectedIndex;
        return (
          <button
            key={item.key}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(item);
            }}
            className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer border-0 ${
              isActive
                ? 'bg-[var(--accent-main)]/15 theme-text-primary'
                : 'theme-bg-surface hover:theme-bg-app theme-text-primary'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <TagIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span className="text-xs font-mono font-semibold truncate">
                {`{{${item.key}}}`}
              </span>
              <span className="text-[11px] theme-text-secondary truncate">
                {item.label}
              </span>
            </div>

            {item.example && (
              <span className="text-[10px] px-2 py-0.5 rounded-md theme-bg-app theme-text-secondary truncate max-w-[130px] shrink-0">
                {item.example}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
