import React from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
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
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_CATEGORIES,
  type AnnouncementStatusFilter,
  type AnnouncementSummary,
} from '../types';

export interface AnnouncementToolbarProps {
  statusFilter: AnnouncementStatusFilter;
  onStatusChange: (next: AnnouncementStatusFilter) => void;
  categoryFilter: string;
  onCategoryChange: (next: string) => void;
  audienceFilter: string;
  onAudienceChange: (next: string) => void;
  searchQuery: string;
  onSearchChange: (next: string) => void;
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
  searchQuery,
  onSearchChange,
  summary,
  canManage,
  onCreateNew,
}) => {
  const { t } = useTranslation('announcements');

  const statusTabs = [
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
  ];

  const categoryOptions = [
    { value: 'ALL', label: t('allCategories', 'All Categories') },
    ...Object.values(ANNOUNCEMENT_CATEGORIES).map((c) => ({
      value: c.value,
      label: t(c.i18nKey, c.defaultLabel),
    })),
  ];

  const audienceOptions = [
    { value: 'ALL', label: t('allAudiences', 'All Audiences') },
    ...Object.values(ANNOUNCEMENT_AUDIENCES).map((a) => ({
      value: a.value,
      label: t(a.i18nKey, a.defaultLabel),
    })),
  ];

  return (
    <div className="@container space-y-4">
      {/* Top Status Tabs & Primary Action Row */}
      <div className="flex flex-col @[720px]:flex-row @[720px]:items-center justify-between gap-3">
        <TabSwitcher
          tabs={statusTabs}
          activeTab={statusFilter}
          onChange={(id: string) => onStatusChange(id as AnnouncementStatusFilter)}
        />

        {canManage && (
          <div className="shrink-0">
            <CustomButton
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={onCreateNew}
            >
              {t('newAnnouncement', 'New Announcement')}
            </CustomButton>
          </div>
        )}
      </div>

      {/* Borderless Soft-Surface Filter Strip */}
      <div className="p-4 rounded-3xl theme-bg-surface shadow-xs border-0 flex flex-col @[740px]:flex-row @[740px]:items-center gap-3">
        <div className="flex-1 min-w-0">
          <CustomInput
            value={searchQuery}
            onChange={(val: string) => onSearchChange(String(val || ''))}
            placeholder={t('searchPlaceholder', 'Search announcements...')}
            icon={SearchIcon}
            clearable
          />
        </div>

        <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-3 @[740px]:w-[380px] shrink-0">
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
    </div>
  );
};

export default AnnouncementToolbar;
