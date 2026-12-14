import React, { useMemo } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import TabSwitcher from '@/components/ui/TabSwitcher';
import {
  BellIcon,
  FileTextIcon,
  HistoryIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
} from '@/components/ui/Icons';
import { useTranslation } from '@/i18n';
import {
  ANNOUNCEMENT_CATEGORIES,
  type AnnouncementStatusFilter,
  type AnnouncementSummary,
  type TargetingOptionItem,
} from '../types';

export interface AnnouncementToolbarProps {
  statusFilter: AnnouncementStatusFilter;
  onStatusChange: (next: AnnouncementStatusFilter) => void;
  categoryFilter: string;
  onCategoryChange: (next: string) => void;
  audienceFilter: string;
  onAudienceChange: (next: string) => void;
  audienceGroupOptions: TargetingOptionItem[];
  searchQuery: string;
  onSearchChange: (next: string) => void;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  onResetFilters: () => void;
  summary: AnnouncementSummary;
  canManage: boolean;
  onCreateNew: () => void;
}

export const AnnouncementToolbar: React.FC<AnnouncementToolbarProps> = ({
  statusFilter,
  onStatusChange,
  categoryFilter,
  onCategoryChange,
  audienceFilter,
  onAudienceChange,
  audienceGroupOptions,
  searchQuery,
  onSearchChange,
  hasActiveFilters,
  activeFilterCount,
  onResetFilters,
  summary,
  canManage,
  onCreateNew,
}) => {
  const { t } = useTranslation('announcements');

  const statusTabs = useMemo(
    () => [
      {
        id: 'ACTIVE',
        label: t('statusActive', 'Active'),
        badge: summary.active_count,
        icon: BellIcon,
      },
      {
        id: 'PINNED',
        label: t('statusPinned', 'Pinned'),
        badge: summary.pinned_count,
        icon: PinIcon,
      },
      ...(canManage
        ? [
            {
              id: 'DRAFT',
              label: t('statusDraft', 'Drafts'),
              badge: summary.draft_count,
              icon: FileTextIcon,
            },
            {
              id: 'ARCHIVED',
              label: t('statusArchived', 'Archived'),
              badge: summary.archived_count,
              icon: HistoryIcon,
            },
          ]
        : []),
    ],
    [summary, canManage, t]
  );

  const categoryOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allCategories', 'All Categories') },
      ...Object.values(ANNOUNCEMENT_CATEGORIES).map((c) => ({
        value: c.value,
        label: t(c.i18nKey, c.defaultLabel),
      })),
    ],
    [t]
  );

  const audienceOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allAudiences', 'All Audiences') },
      ...audienceGroupOptions.map((a) => ({
        value: a.value,
        label: a.i18n_key ? t(a.i18n_key, a.label) : a.label,
      })),
    ],
    [audienceGroupOptions, t]
  );

  const scopeItems = useMemo<FilterBoxScopeItem[]>(() => {
    const items: FilterBoxScopeItem[] = [];
    if (searchQuery.trim()) {
      items.push({ label: t('searchLabel', 'Search'), value: `"${searchQuery.trim()}"` });
    }
    if (categoryFilter !== 'ALL') {
      const matched = categoryOptions.find((c) => c.value === categoryFilter);
      if (matched) items.push({ label: t('fieldCategory', 'Category'), value: matched.label });
    }
    if (audienceFilter !== 'ALL') {
      const matched = audienceOptions.find((a) => a.value === audienceFilter);
      if (matched) items.push({ label: t('fieldAudience', 'Target Group'), value: matched.label });
    }
    return items;
  }, [searchQuery, categoryFilter, audienceFilter, categoryOptions, audienceOptions, t]);

  return (
    <div className="@container space-y-4">
      <TabSwitcher
        tabs={statusTabs}
        activeTab={statusFilter}
        onChange={(id: string) => onStatusChange(id as AnnouncementStatusFilter)}
        inlineAction={
          canManage
            ? {
                label: t('newAnnouncement', 'New Announcement'),
                icon: PlusIcon,
                onClick: onCreateNew,
              }
            : undefined
        }
      />

      <FilterBox
        variant="card"
        showCardWrapper={true}
        collapsible={false}
        hasActiveFilters={hasActiveFilters}
        activeFilterCount={activeFilterCount}
        onResetFilters={onResetFilters}
        resetLabel={t('resetFilters', 'Clear Filters')}
        scopeItems={scopeItems}
        className="!rounded-3xl p-3 @[520px]:p-4"
        primaryRow={
          <div className="grid grid-cols-1 @[680px]:grid-cols-12 gap-3 w-full items-end">
            <div className="@[680px]:col-span-6 min-w-0">
              <CustomInput
                type="search"
                variant="app"
                value={searchQuery}
                onChange={(val: string) => onSearchChange(String(val || ''))}
                placeholder={t('searchPlaceholder', 'Search announcements...')}
                icon={SearchIcon}
                clearable
              />
            </div>

            <div className="@[680px]:col-span-6 grid grid-cols-2 gap-2.5 min-w-0">
              <CustomSelect
                value={categoryFilter}
                onChange={(val: string) => onCategoryChange(val || 'ALL')}
                options={categoryOptions}
                searchable={false}
              />
              <CustomSelect
                value={audienceFilter}
                onChange={(val: string) => onAudienceChange(val || 'ALL')}
                options={audienceOptions}
                searchable={false}
              />
            </div>
          </div>
        }
      />
    </div>
  );
};

export default AnnouncementToolbar;
