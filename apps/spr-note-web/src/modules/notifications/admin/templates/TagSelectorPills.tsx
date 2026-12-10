import React, { useMemo, useState } from 'react';
import {
  SearchIcon,
  TagIcon,
  PlusIcon,
  CloseIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import IconButton from '@/components/ui/IconButton';
import type { KeyTaxonomyItem } from '@/components/print/keyLibrary';
import {
  getKeysForNotificationScope,
  getAllGroupedNotificationKeys,
  SAMPLE_PREVIEW_CONTEXT,
} from '../../utils/notificationScopeRegistry';
import { useNotificationsAdminTranslation } from '../../locales';

export interface TagSelectorPillsProps {
  onInsertTag: (tagToken: string) => void;
  scopeId?: string;
  eventType?: string;
  compact?: boolean;
  liveContext?: Record<string, unknown>;
}

const LOGIC_AND_FORMAT_HELPERS: Array<{ title: string; code: string; snippet: string }> = [
  {
    title: 'If / Else',
    code: '{{#if}}',
    snippet: '{{#if remarks}}Remarks: {{remarks}}{{else}}No remarks{{/if}}',
  },
  {
    title: 'Bengali Digits',
    code: '|bengali_digits',
    snippet: '{{roll_number|bengali_digits}}',
  },
  {
    title: 'Arabic Digits',
    code: '|arabic_digits',
    snippet: '{{roll_number|arabic_digits}}',
  },
  {
    title: 'Currency',
    code: '|currency',
    snippet: '{{due_amount|currency}}',
  },
  {
    title: 'Default Fallback',
    code: '|default',
    snippet: "{{section_name|default:'General'}}",
  },
  {
    title: 'Uppercase',
    code: '|upper',
    snippet: '{{status|upper}}',
  },
];

/**
 * DocLab-powered Dynamic Key & Conditional Logic Palette for notifications.
 * - Same-line group selector + responsive search bar (icon-only toggle on narrow screens -> full-line search input)
 * - Clean single-line variable labels in a permanent 2-column borderless grid
 */
export default function TagSelectorPills({
  onInsertTag,
  scopeId,
  eventType,
  compact = false,
  liveContext = SAMPLE_PREVIEW_CONTEXT,
}: TagSelectorPillsProps) {
  const { t } = useNotificationsAdminTranslation();
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchExpanded, setIsSearchExpanded] = useState<boolean>(false);
  const [showHelpers, setShowHelpers] = useState<boolean>(false);
  const [activeGroup, setActiveGroup] = useState<string>('recommended');

  const recommendedKeys = useMemo<KeyTaxonomyItem[]>(
    () => getKeysForNotificationScope(scopeId, eventType, liveContext),
    [scopeId, eventType, liveContext]
  );

  const groupedKeys = useMemo(
    () => getAllGroupedNotificationKeys(liveContext),
    [liveContext]
  );

  const groupSelectOptions = useMemo(
    () => [
      {
        value: 'recommended',
        label: t('templates.keyPalette.scopeRecommended', 'Recommended for Scope'),
      },
      {
        value: 'all',
        label: t('templates.keyPalette.allGroups', 'All Keys'),
      },
      ...groupedKeys.map((grp) => ({
        value: grp.categoryKey,
        label: grp.label,
      })),
    ],
    [groupedKeys, t]
  );

  const visibleItems = useMemo<KeyTaxonomyItem[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const seen = new Set<string>();
      const merged: KeyTaxonomyItem[] = [];
      for (const item of [...recommendedKeys, ...groupedKeys.flatMap((g) => g.items)]) {
        if (seen.has(item.key)) continue;
        if (
          item.key.toLowerCase().includes(q) ||
          item.label.toLowerCase().includes(q) ||
          String(item.example || '').toLowerCase().includes(q)
        ) {
          seen.add(item.key);
          merged.push(item);
        }
      }
      return merged;
    }

    if (activeGroup === 'recommended') return recommendedKeys;
    if (activeGroup === 'all') return groupedKeys.flatMap((g) => g.items);
    const foundGroup = groupedKeys.find((g) => g.categoryKey === activeGroup);
    return foundGroup ? foundGroup.items : recommendedKeys;
  }, [searchQuery, activeGroup, recommendedKeys, groupedKeys]);

  const handleKeyClick = (item: KeyTaxonomyItem) => {
    const rawKey = item.key.replace(/[{}]/g, '').trim();
    onInsertTag(`{{${rawKey}}}`);
  };

  return (
    <div className="@container rounded-3xl theme-bg-app p-3.5 space-y-3 border-0 shadow-xs">
      {/* Header + Same-Line Controls */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <TagIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider theme-text-primary">
            {t('templates.keyPalette.title', 'DocLab Variable & Logic Palette')}
          </span>
        </div>

        {/* Full-line search input when toggled on narrow screens */}
        {isSearchExpanded ? (
          <div className="flex items-center gap-2 @[460px]:hidden animate-fade-in">
            <div className="flex-1 min-w-0">
              <CustomInput
                size="sm"
                autoFocus
                leftIcon={SearchIcon}
                value={searchQuery}
                onChange={(val: string) => setSearchQuery(val)}
                placeholder={t(
                  'templates.keyPalette.searchPlaceholder',
                  'Search keys (e.g. guardian, roll, sabaq)...'
                )}
              />
            </div>
            <IconButton
              type="button"
              variant="card"
              size="sm"
              icon={CloseIcon}
              title="Close search"
              onClick={() => {
                setSearchQuery('');
                setIsSearchExpanded(false);
              }}
            />
          </div>
        ) : null}

        {/* Same-line Dropdown + Search Bar (Icon on <460px, Full input alongside on >=460px) */}
        <div
          className={`flex items-center gap-2 ${
            isSearchExpanded ? 'hidden @[460px]:flex' : 'flex'
          }`}
        >
          <div className="flex-1 min-w-0">
            <CustomSelect
              size="sm"
              options={groupSelectOptions}
              value={activeGroup}
              onChange={(val: string) => {
                setActiveGroup(val);
                setSearchQuery('');
              }}
            />
          </div>

          {/* Narrow screen: icon-only search button on right */}
          <div className="shrink-0 @[460px]:hidden">
            <IconButton
              type="button"
              variant="card"
              size="md"
              icon={SearchIcon}
              title={t('templates.keyPalette.searchPlaceholder', 'Search keys...')}
              onClick={() => setIsSearchExpanded(true)}
            />
          </div>

          {/* Wide container: inline search input on the exact same row */}
          <div className="hidden @[460px]:block w-52 shrink-0">
            <CustomInput
              size="sm"
              leftIcon={SearchIcon}
              value={searchQuery}
              onChange={(val: string) => setSearchQuery(val)}
              placeholder={t(
                'templates.keyPalette.searchPlaceholder',
                'Search keys...'
              )}
            />
          </div>
        </div>
      </div>

      {/* Permanent 2-Column Single-Line Key Grid (Clean Label Only) */}
      {visibleItems.length === 0 ? (
        <div className="py-4 text-center text-xs theme-text-secondary rounded-2xl theme-bg-surface">
          {t('templates.keyPalette.noMatches', 'No matching keys found')}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-0.5 scrollbar-none">
          {visibleItems.map((item) => {
            const cleanKey = item.key.replace(/[{}]/g, '');
            return (
              <button
                key={cleanKey}
                type="button"
                onClick={() => handleKeyClick(item)}
                title={`{{${cleanKey}}}${item.example ? ` â€” e.g. ${item.example}` : ''}`}
                className="group flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border-0 ring-0 theme-bg-surface hover:bg-[var(--accent-main)]/12 transition cursor-pointer select-none min-w-0 text-start"
              >
                <span className="text-[11px] font-medium theme-text-primary truncate leading-tight flex-1 min-w-0">
                  {item.label}
                </span>
                <span className="w-5 h-5 rounded-full theme-bg-app group-hover:theme-bg-accent group-hover:theme-accent-text theme-accent flex items-center justify-center shrink-0 transition-colors">
                  <PlusIcon className="w-2.5 h-2.5" />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Conditionals & Formatters â€” Collapsed by Default with Expand Toggle */}
      {!compact && (
        <div className="space-y-1.5 pt-0.5">
          <CustomButton
            type="button"
            variant="sub"
            size="xs"
            icon={showHelpers ? ChevronDownIcon : ChevronRightIcon}
            onClick={() => setShowHelpers((prev) => !prev)}
            className="w-full justify-between"
          >
            <span>{t('templates.keyPalette.helpersTitle', 'Conditionals & Formatters')}</span>
          </CustomButton>

          {showHelpers && (
            <div className="grid grid-cols-2 @[420px]:grid-cols-3 gap-1.5">
              {LOGIC_AND_FORMAT_HELPERS.map((helper) => (
                <button
                  key={helper.code}
                  type="button"
                  title={helper.code}
                  onClick={() => onInsertTag(helper.snippet)}
                  className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-2xl border-0 ring-0 theme-bg-surface hover:bg-[var(--accent-main)]/12 transition cursor-pointer min-w-0 text-start"
                >
                  <span className="text-[10px] font-medium theme-text-primary truncate leading-tight">
                    {helper.title}
                  </span>
                  <PlusIcon className="w-2.5 h-2.5 theme-accent shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
