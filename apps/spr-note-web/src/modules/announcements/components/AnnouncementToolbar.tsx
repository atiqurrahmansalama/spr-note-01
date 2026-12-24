import React, { useMemo } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import { PlusIcon } from '@/components/ui/Icons';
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
  hasActiveFilters,
  activeFilterCount,
  onResetFilters,
  summary,
  canManage,
  onCreateNew,
}) => {
  const { t, formatNumber } = useTranslation('announcements');

  const statusOptions = useMemo(
    () => [
      {
        value: 'ACTIVE',
        label: `${t('statusActive', 'Active')} (${formatNumber(summary.active_count)})`,
      },
      {
        value: 'PINNED',
        label: `${t('statusPinned', 'Pinned')} (${formatNumber(summary.pinned_count)})`,
      },
      ...(canManage
        ? [
            {
              value: 'DRAFT',
              label: `${t('statusDraft', 'Drafts')} (${formatNumber(summary.draft_count)})`,
            },
            {
              value: 'ARCHIVED',
              label: `${t('statusArchived', 'Archived')} (${formatNumber(summary.archived_count)})`,
            },
          ]
        : []),
    ],
    [summary, canManage, formatNumber, t]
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
    const statusMatch = statusOptions.find((s) => s.value === statusFilter);
    if (statusMatch) items.push({ label: t('statusLabel', 'Status'), value: statusMatch.label });
    if (categoryFilter !== 'ALL') {
      const matched = categoryOptions.find((c) => c.value === categoryFilter);
      if (matched) items.push({ label: t('fieldCategory', 'Category'), value: matched.label });
    }
    if (audienceFilter !== 'ALL') {
      const matched = audienceOptions.find((a) => a.value === audienceFilter);
      if (matched) items.push({ label: t('fieldAudience', 'Target Group'), value: matched.label });
    }
    return items;
  }, [searchQuery, statusFilter, statusOptions, categoryFilter, audienceFilter, categoryOptions, audienceOptions, t]);

  return (
    <div className="@container">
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
          <div className="grid grid-cols-2 @[720px]:grid-cols-3 gap-2.5 @[520px]:gap-3 w-full items-end">
            <CustomSelect
              label={t('statusLabel', 'Status')}
              value={statusFilter}
              onChange={(val: string) => onStatusChange((val as AnnouncementStatusFilter) || 'ACTIVE')}
              options={statusOptions}
              searchable={false}
            />
            <CustomSelect
              label={t('fieldCategory', 'Category')}
              value={categoryFilter}
              onChange={(val: string) => onCategoryChange(val || 'ALL')}
              options={categoryOptions}
              searchable={false}
            />
            <div className="col-span-2 @[720px]:col-span-1">
              <CustomSelect
                label={t('fieldAudience', 'Target Group')}
                value={audienceFilter}
                onChange={(val: string) => onAudienceChange(val || 'ALL')}
                options={audienceOptions}
                searchable={false}
              />
            </div>
          </div>
        }
        footerActions={
          canManage ? (
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={onCreateNew}
            >
              {t('newAnnouncement', 'New Announcement')}
            </CustomButton>
          ) : null
        }
      />
    </div>
  );
};

export default AnnouncementToolbar;
