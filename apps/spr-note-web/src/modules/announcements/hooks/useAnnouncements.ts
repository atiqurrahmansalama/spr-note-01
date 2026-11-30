import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  getAnnouncementSummary,
  toggleArchiveAnnouncement,
  togglePinAnnouncement,
  togglePublishAnnouncement,
  updateAnnouncement,
} from '@/api/announcements';
import { fetchWithAuth } from '@/utils/authService';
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
  const [classOptions, setClassOptions] = useState<Array<{ value: string; label: string }>>([]);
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

  const loadClasses = useCallback(async () => {
    try {
      const res = await fetchWithAuth('/api/v1/classes/?page_size=500&all=true');
      if (!res.ok) return;
      const raw = await res.json();
      const list = Array.isArray(raw) ? raw : raw?.results || [];
      setClassOptions(
        list
          .filter((cls: any) => !cls?.is_deleted)
          .map((cls: any) => ({
            value: String(cls.id),
            label: cls.name || `Class #${cls.id}`,
          }))
      );
    } catch {
      // ignore optional class load error
    }
  }, [activeTenantId]);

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
    loadClasses();
  }, [loadClasses]);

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

  const hasActiveFilters =
    statusFilter !== 'ACTIVE' ||
    categoryFilter !== 'ALL' ||
    audienceFilter !== 'ALL' ||
    Boolean(searchQuery.trim());

  return {
    announcements,
    summary,
    classOptions,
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
    resetFilters,
    refreshAnnouncements: loadAll,
    handleSaveAnnouncement,
    handleTogglePin,
    handleToggleArchive,
    handleTogglePublish,
    handleDelete,
  };
}
