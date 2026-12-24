import React, { useState } from 'react';
import { PageContainer } from '@/components/layout';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import { AnnouncementListSkeleton } from '@/components/ui/ModuleSkeletons';
import { BellIcon, PlusIcon, RefreshIcon } from '@/components/ui/Icons';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useTranslation } from '@/i18n';
import {
  AnnouncementCard,
  AnnouncementDetailDrawer,
  AnnouncementFormDrawer,
  AnnouncementToolbar,
} from './components';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useGlobalRefreshListener } from '@/hooks/useGlobalRefresh';
import { useAnnouncements } from './hooks';
import type { AcademyAnnouncement } from './types';
import './locales';

export const AnnouncementsHubView: React.FC = () => {
  const { t } = useTranslation('announcements');
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();
  const [globalQuery, setGlobalQuery] = useGlobalPageSearch();

  const {
    announcements,
    summary,
    targetCategoryOptions,
    audienceGroupOptions,
    roleOptions,
    departmentOptions,
    classOptions,
    sectionOptions,
    loading,
    canManage,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    audienceFilter,
    setAudienceFilter,
    searchQuery,
    setSearchQuery,
    hasActiveFilters,
    activeFilterCount,
    resetFilters,
    handleSaveAnnouncement,
    handleTogglePin,
    handleToggleArchive,
    handleTogglePublish,
    handleDelete,
    refreshAnnouncements,
  } = useAnnouncements();

  React.useEffect(() => {
    setSearchQuery(globalQuery);
  }, [globalQuery, setSearchQuery]);

  useGlobalRefreshListener(() => {
    void refreshAnnouncements();
  });

  const handleResetAll = () => {
    setGlobalQuery('');
    resetFilters();
  };

  const [deleteTarget, setDeleteTarget] = useState<AcademyAnnouncement | null>(null);

  const openCreateDrawer = () => {
    openRightSidebar({
      drawerKey: 'announcement-create',
      title: t('drawerCreateTitle', 'Create Academy Announcement'),
      subtitle: t(
        'drawerCreateSubtitle',
        'Publish an official notice or circular for targeted academy groups'
      ),
      width: 'lg',
      content: (
        <AnnouncementFormDrawer
          key="announcement-create-new"
          targetCategoryOptions={targetCategoryOptions}
          audienceGroupOptions={audienceGroupOptions}
          roleOptions={roleOptions}
          departmentOptions={departmentOptions}
          classOptions={classOptions}
          sectionOptions={sectionOptions}
          onSave={handleSaveAnnouncement}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const openEditDrawer = (item: AcademyAnnouncement) => {
    openRightSidebar({
      drawerKey: `announcement-edit-${item.id}`,
      title: t('drawerEditTitle', 'Edit Announcement'),
      subtitle: t(
        'drawerEditSubtitle',
        'Update announcement content, priority, or target audience'
      ),
      width: 'lg',
      content: (
        <AnnouncementFormDrawer
          key={`announcement-edit-${item.id}-${item.updated_at}`}
          initialItem={item}
          targetCategoryOptions={targetCategoryOptions}
          audienceGroupOptions={audienceGroupOptions}
          roleOptions={roleOptions}
          departmentOptions={departmentOptions}
          classOptions={classOptions}
          sectionOptions={sectionOptions}
          onSave={handleSaveAnnouncement}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const openDetailDrawer = (item: AcademyAnnouncement) => {
    openRightSidebar({
      drawerKey: `announcement-detail-${item.id}`,
      title: t('drawerReadTitle', 'Announcement Details'),
      width: 'lg',
      content: (
        <AnnouncementDetailDrawer
          key={`announcement-detail-${item.id}-${item.updated_at}`}
          item={item}
          canManage={canManage}
          onEdit={openEditDrawer}
          onTogglePin={async (target) => {
            await handleTogglePin(target);
            closeRightSidebar();
          }}
          onToggleArchive={async (target) => {
            await handleToggleArchive(target);
            closeRightSidebar();
          }}
          onTogglePublish={async (target) => {
            await handleTogglePublish(target);
            closeRightSidebar();
          }}
          onDelete={(target) => setDeleteTarget(target)}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    await handleDelete(target);
    closeRightSidebar();
  };

  return (
    <PageContainer className="pb-12">
      <div className="@container space-y-5">
        <AnnouncementToolbar
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          categoryFilter={categoryFilter}
          onCategoryChange={setCategoryFilter}
          audienceFilter={audienceFilter}
          onAudienceChange={setAudienceFilter}
          audienceGroupOptions={audienceGroupOptions}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          hasActiveFilters={hasActiveFilters}
          activeFilterCount={activeFilterCount}
          onResetFilters={handleResetAll}
          summary={summary}
          canManage={canManage}
          onCreateNew={openCreateDrawer}
        />

        {loading && announcements.length === 0 ? (
          <AnnouncementListSkeleton />
        ) : announcements.length === 0 ? (
          <EmptyState
            variant="flat"
            size="lg"
            icon={BellIcon}
            iconVariant="accent"
            title={
              hasActiveFilters
                ? t('emptyFilteredTitle', 'No Matching Announcements')
                : t('emptyTitle', 'No Announcements Yet')
            }
            description={
              hasActiveFilters
                ? t(
                    'emptyFilteredDescription',
                    'No announcements match the selected filter or search criteria.'
                  )
                : t(
                    'emptyDescription',
                    'Official notices, holiday circulars, and campus announcements will appear here once published.'
                  )
            }
            className="theme-bg-surface rounded-3xl shadow-xs border-0"
            action={
              hasActiveFilters
                ? {
                    label: t('resetFilters', 'Clear Filters'),
                    icon: RefreshIcon,
                    variant: 'secondary',
                    onClick: handleResetAll,
                  }
                : canManage
                ? {
                    label: t('newAnnouncement', 'New Announcement'),
                    icon: PlusIcon,
                    variant: 'primary',
                    onClick: openCreateDrawer,
                  }
                : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 @[780px]:grid-cols-2 gap-4">
            {announcements.map((item) => (
              <AnnouncementCard
                key={item.id}
                item={item}
                canManage={canManage}
                onSelect={openDetailDrawer}
                onEdit={openEditDrawer}
                onTogglePin={handleTogglePin}
                onToggleArchive={handleToggleArchive}
                onTogglePublish={handleTogglePublish}
                onDelete={(target) => setDeleteTarget(target)}
              />
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={t('confirmDeleteTitle', 'Delete Announcement?')}
        message={t(
          'confirmDeleteDesc',
          'This announcement will be permanently removed from the notice board.'
        )}
        confirmText={t('deleteAction', 'Delete')}
        confirmVariant="danger"
      />
    </PageContainer>
  );
};

export default AnnouncementsHubView;
