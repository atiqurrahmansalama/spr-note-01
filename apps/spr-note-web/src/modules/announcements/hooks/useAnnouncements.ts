import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  getAnnouncementSummary,
  getAnnouncementTargetingMetadata,
  toggleArchiveAnnouncement,
  togglePinAnnouncement,
  togglePublishAnnouncement,
  updateAnnouncement,
} from '@/api/announcements';
import { auth as authStore } from '@/utils/localStore';
import { isUserAcademyAdmin, isUserSuperAdmin } from '@/utils/roleUtils';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import type {
  AcademyAnnouncement,
  AnnouncementFormPayload,
  AnnouncementStatusFilter,
  AnnouncementSummary,
  TargetingOptionItem,
} from '../types';

const DEFAULT_SUMMARY: AnnouncementSummary = {
  active_count: 0,
  pinned_count: 0,
  urgent_count: 0,
  draft_count: 0,
  archived_count: 0,
};

export function useAnnouncements() {
  const { showToast } = useToast();
  const { t } = useTranslation('announcements');
  const { activeTenantId } = useTenant();

  const [announcements, setAnnouncements] = useState<AcademyAnnouncement[]>([]);
  const [summary, setSummary] = useState<AnnouncementSummary>(DEFAULT_SUMMARY);
  const [targetCategoryOptions, setTargetCategoryOptions] = useState<TargetingOptionItem[]>([]);
  const [audienceGroupOptions, setAudienceGroupOptions] = useState<TargetingOptionItem[]>([]);
  const [roleOptions, setRoleOptions] = useState<TargetingOptionItem[]>([]);
  const [departmentOptions, setDepartmentOptions] = useState<TargetingOptionItem[]>([]);
  const [classOptions, setClassOptions] = useState<TargetingOptionItem[]>([]);
  const [sectionOptions, setSectionOptions] = useState<TargetingOptionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<AnnouncementStatusFilter>('ACTIVE');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [audienceFilter, setAudienceFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const canManage = useMemo(() => {
    const user = authStore.getUser();
    if (!user) return false;
    if (isUserSuperAdmin(user) || isUserAcademyAdmin(user)) return true;
    const roleType = String(user?.user_type || user?.role?.code || '').toUpperCase();
    return Boolean(user?.is_staff) || roleType === 'TEACHER' || roleType === 'STAFF';
  }, [activeTenantId]);

  const loadTargetingOptions = useCallback(async () => {
    try {
      const meta = await getAnnouncementTargetingMetadata();
      setTargetCategoryOptions(
        (meta.target_categories || []).map((tc) => ({
          ...tc,
          label: tc.i18n_key ? t(tc.i18n_key, tc.label) : tc.label,
        }))
      );
      setAudienceGroupOptions(
        (meta.audience_groups || []).map((ag) => ({
          ...ag,
          label: ag.i18n_key ? t(ag.i18n_key, ag.label) : ag.label,
        }))
      );
      setRoleOptions(meta.roles || []);
      setDepartmentOptions(meta.departments || []);
      setClassOptions(meta.classes || []);
      setSectionOptions(meta.sections || []);
    } catch {
      // ignore metadata fallback error
    }
  }, [activeTenantId, t]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, summaryRes] = await Promise.allSettled([
        getAnnouncements({
          status: statusFilter,
          category: categoryFilter,
          audience: audienceFilter,
          search: searchQuery,
        }),
        getAnnouncementSummary(),
      ]);

      if (listRes.status === 'fulfilled') {
        setAnnouncements(listRes.value);
      }
      if (summaryRes.status === 'fulfilled') {
        setSummary(summaryRes.value);
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to load announcements', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, audienceFilter, searchQuery, activeTenantId, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadTargetingOptions();
  }, [loadTargetingOptions]);

  const handleSaveAnnouncement = useCallback(
    async (payload: AnnouncementFormPayload, existingId?: string) => {
      try {
        if (existingId) {
          await updateAnnouncement(existingId, payload);
          showToast(t('updateSuccess', 'Announcement updated successfully!'), 'success');
        } else {
          await createAnnouncement(payload);
          showToast(t('createSuccess', 'Announcement saved successfully!'), 'success');
        }
        await loadAll();
      } catch (err: any) {
        showToast(err?.message || 'Failed to save announcement', 'error');
        throw err;
      }
    },
    [loadAll, showToast, t]
  );

  const handleTogglePin = useCallback(
    async (item: AcademyAnnouncement) => {
      try {
        await togglePinAnnouncement(item.id);
        showToast(t('pinSuccess', 'Pin status updated.'), 'success');
        await loadAll();
      } catch (err: any) {
        showToast(err?.message || 'Failed to toggle pin', 'error');
      }
    },
    [loadAll, showToast, t]
  );

  const handleToggleArchive = useCallback(
    async (item: AcademyAnnouncement) => {
      try {
        await toggleArchiveAnnouncement(item.id);
        showToast(t('archiveSuccess', 'Archive status updated.'), 'success');
        await loadAll();
      } catch (err: any) {
        showToast(err?.message || 'Failed to update archive status', 'error');
      }
    },
    [loadAll, showToast, t]
  );

  const handleTogglePublish = useCallback(
    async (item: AcademyAnnouncement) => {
      try {
        await togglePublishAnnouncement(item.id);
        showToast(t('publishSuccess', 'Publish status updated.'), 'success');
        await loadAll();
      } catch (err: any) {
        showToast(err?.message || 'Failed to publish announcement', 'error');
      }
    },
    [loadAll, showToast, t]
  );

  const handleDelete = useCallback(
    async (item: AcademyAnnouncement) => {
      try {
        await deleteAnnouncement(item.id);
        showToast(t('deleteSuccess', 'Announcement deleted.'), 'success');
        await loadAll();
      } catch (err: any) {
        showToast(err?.message || 'Failed to delete announcement', 'error');
      }
    },
    [loadAll, showToast, t]
  );

  const resetFilters = useCallback(() => {
    setStatusFilter('ACTIVE');
    setCategoryFilter('ALL');
    setAudienceFilter('ALL');
    setSearchQuery('');
  }, []);

  const activeFilterCount =
    (categoryFilter !== 'ALL' ? 1 : 0) +
    (audienceFilter !== 'ALL' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const hasActiveFilters = statusFilter !== 'ACTIVE' || activeFilterCount > 0;

  return {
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
    refreshAnnouncements: loadAll,
    handleSaveAnnouncement,
    handleTogglePin,
    handleToggleArchive,
    handleTogglePublish,
    handleDelete,
  };
}
