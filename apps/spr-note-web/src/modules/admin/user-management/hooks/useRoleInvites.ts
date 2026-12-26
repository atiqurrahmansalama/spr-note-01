import { useState, useEffect, useMemo, useCallback } from 'react';
import { useToast } from '../../../../context/ToastContext';
import { fetchWithAuth } from '../../../../utils/authService';
import { useGlobalPageSearch } from '../../../../hooks/useGlobalPageSearch';
import {
  RoleInviteRecord,
  RoleInviteFormData,
  RoleInviteFilterState,
  RoleInviteMetrics,
} from '../types';
import { useUserTranslation } from './useUserTranslation';
import { getPublicJoinUrl } from '@/utils/tenantUrlUtils';

const STORAGE_KEY_INVITES_VIEW_MODE = 'spr_role_invites_view_mode';

export const useRoleInvites = (onRefresh?: () => void) => {
  const { showToast } = useToast();
  const { t } = useUserTranslation();

  const [invites, setInvites] = useState<RoleInviteRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_INVITES_VIEW_MODE);
      if (saved === 'grid' || saved === 'table') return saved;
    } catch {
      // Ignore
    }
    return 'table';
  });

  const [globalSearch, setGlobalSearch] = useGlobalPageSearch();
  const [filters, setFilters] = useState<RoleInviteFilterState>({
    role: 'ALL',
    status: 'ALL',
    search: '',
  });
  const effectiveSearch = globalSearch || filters.search;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const handleSelectRow = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleSelectAll = useCallback((selectedList: string[] | boolean) => {
    if (Array.isArray(selectedList)) {
      setSelectedIds(selectedList);
    } else {
      setSelectedIds([]);
    }
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  // 1. Fetch Invites
  const loadInvites = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth('/api/v1/admin/invites/');
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.results || [];
        setInvites(list);
      } else {
        showToast(t('toasts.loadInvitesError', 'Failed to load user invites.'), 'error');
      }
    } catch {
      showToast(t('toasts.loadInvitesError', 'Failed to load user invites.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    loadInvites();
  }, [loadInvites]);

  // 2. View Mode Toggle
  const handleToggleViewMode = useCallback((mode: 'table' | 'grid') => {
    setViewMode(mode);
    try {
      localStorage.setItem(STORAGE_KEY_INVITES_VIEW_MODE, mode);
    } catch {
      // Ignore
    }
  }, []);

  // 3. Filter Controls
  const updateFilters = useCallback((updates: Partial<RoleInviteFilterState>) => {
    setFilters((prev) => ({ ...prev, ...updates }));
  }, []);

  const resetFilters = useCallback(() => {
    setGlobalSearch('');
    setFilters({
      role: 'ALL',
      status: 'ALL',
      search: '',
    });
  }, [setGlobalSearch]);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        effectiveSearch.trim() ||
          filters.role !== 'ALL' ||
          filters.status !== 'ALL'
      ),
    [effectiveSearch, filters.role, filters.status]
  );

  // 4. Filtered Invites (driven by top global search bar)
  const filteredInvites = useMemo(() => {
    return invites.filter((invite) => {
      // Search matching
      if (effectiveSearch.trim()) {
        const query = effectiveSearch.toLowerCase().trim();
        const matchesTitle = (invite.title || '').toLowerCase().includes(query);
        const matchesRole = (invite.target_role_name || '').toLowerCase().includes(query);
        const matchesToken = (invite.token || '').toLowerCase().includes(query);
        if (!matchesTitle && !matchesRole && !matchesToken) return false;
      }

      // Role filter
      if (filters.role !== 'ALL') {
        if (
          String(invite.target_role) !== String(filters.role) &&
          invite.target_role_code !== filters.role
        ) {
          return false;
        }
      }

      // Status filter
      if (filters.status !== 'ALL') {
        const isExpired = Boolean(
          invite.expires_at && new Date(invite.expires_at) < new Date()
        );
        const isRevoked = !invite.is_active;
        const isActive = invite.is_active && !isExpired;

        if (filters.status === 'ACTIVE' && !isActive) return false;
        if (filters.status === 'REVOKED' && !isRevoked) return false;
        if (filters.status === 'EXPIRED' && !isExpired) return false;
      }

      return true;
    });
  }, [invites, filters.role, filters.status, effectiveSearch]);

  // 5. Aggregate Metrics
  const metrics: RoleInviteMetrics = useMemo(() => {
    let activeCount = 0;
    let revokedCount = 0;
    let expiredCount = 0;
    let totalUses = 0;

    const now = new Date();
    invites.forEach((invite) => {
      totalUses += invite.used_count || 0;
      const isExpired = Boolean(invite.expires_at && new Date(invite.expires_at) < now);
      if (!invite.is_active) {
        revokedCount += 1;
      } else if (isExpired) {
        expiredCount += 1;
      } else {
        activeCount += 1;
      }
    });

    return {
      totalInvites: invites.length,
      activeInvites: activeCount,
      revokedInvites: revokedCount,
      expiredInvites: expiredCount,
      totalUses,
    };
  }, [invites]);

  // 6. Join URL Generator (Multi-Tenant Canonical Slug)
  const getJoinUrl = useCallback((token: string) => {
    return getPublicJoinUrl(null, token);
  }, []);

  // 7. Copy Link to Clipboard
  const copyInviteLink = useCallback(
    (token: string) => {
      const url = getJoinUrl(token);
      navigator.clipboard.writeText(url);
      showToast(t('invites.copiedToast', 'Join link copied to clipboard!'), 'success');
    },
    [getJoinUrl, showToast, t]
  );

  // 8. Create Invite
  const createInvite = useCallback(
    async (formData: RoleInviteFormData): Promise<boolean> => {
      setSubmitting(true);
      try {
        let expires_at: string | null = null;
        if (formData.expiryPreset && formData.expiryPreset !== 'never') {
          const now = new Date();
          if (formData.expiryPreset === '1h') now.setHours(now.getHours() + 1);
          else if (formData.expiryPreset === '24h') now.setDate(now.getDate() + 1);
          else if (formData.expiryPreset === '7d') now.setDate(now.getDate() + 7);
          else if (formData.expiryPreset === '30d') now.setDate(now.getDate() + 30);
          expires_at = now.toISOString();
        } else if (formData.expires_at) {
          expires_at = formData.expires_at;
        }

        const payload = {
          title: formData.title.trim(),
          target_role: parseInt(String(formData.target_role), 10),
          max_uses: parseInt(String(formData.max_uses), 10) || 0,
          expires_at,
          is_active: true,
          is_demo_guest: Boolean(formData.is_demo_guest),
        };

        const res = await fetchWithAuth('/api/v1/admin/invites/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          showToast(t('invites.createdToast', 'Invite token and QR generated successfully!'), 'success');
          loadInvites();
          onRefresh?.();
          return true;
        } else {
          const errData = await res.json().catch(() => ({}));
          showToast(errData.error || errData.detail || t('toasts.validationError', 'Failed to generate invite.'), 'error');
          return false;
        }
      } catch {
        showToast(t('toasts.networkError', 'Network connection error.'), 'error');
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [loadInvites, onRefresh, showToast, t]
  );

  // 9. Revoke Invite
  const revokeInvite = useCallback(
    async (id: string): Promise<boolean> => {
      setSubmitting(true);
      try {
        const res = await fetchWithAuth(`/api/v1/admin/invites/${id}/revoke/`, {
          method: 'POST',
        });
        if (res.ok) {
          showToast(t('invites.revokedToast', 'Invitation token revoked.'), 'success');
          loadInvites();
          onRefresh?.();
          return true;
        } else {
          showToast(t('toasts.revokeError', 'Failed to revoke invitation.'), 'error');
          return false;
        }
      } catch {
        showToast(t('toasts.networkError', 'Network connection error.'), 'error');
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [loadInvites, onRefresh, showToast, t]
  );

  // 10. Delete Invite
  const deleteInvite = useCallback(
    async (invite: RoleInviteRecord): Promise<boolean> => {
      setSubmitting(true);
      try {
        const res = await fetchWithAuth(`/api/v1/admin/invites/${invite.id}/`, {
          method: 'DELETE',
        });
        if (res.ok) {
          showToast(
            t('invites.deletedToast', 'Invite "{{title}}" deleted successfully.', {
              title: invite.title,
            }),
            'success'
          );
          loadInvites();
          onRefresh?.();
          return true;
        } else {
          const errData = await res.json().catch(() => ({}));
          showToast(errData.error || errData.detail || t('toasts.deleteError', 'Failed to delete invite.'), 'error');
          return false;
        }
      } catch {
        showToast(t('toasts.networkError', 'Network connection error.'), 'error');
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [loadInvites, onRefresh, showToast, t]
  );

  // 10b. Bulk Revoke Invites
  const bulkRevokeInvites = useCallback(
    async (ids: string[]): Promise<boolean> => {
      if (!ids || ids.length === 0) return false;
      setSubmitting(true);
      try {
        const results = await Promise.allSettled(
          ids.map((id) => fetchWithAuth(`/api/v1/admin/invites/${id}/revoke/`, { method: 'POST' }))
        );
        const okCount = results.filter(
          (r) => r.status === 'fulfilled' && r.value.ok
        ).length;
        if (okCount > 0) {
          showToast(
            t('invites.bulkRevokedToast', '{{count}} user invites revoked successfully.', {
              count: okCount,
            }),
            'success'
          );
          loadInvites();
          onRefresh?.();
          return true;
        }
        showToast(t('toasts.revokeError', 'Failed to revoke selected invitations.'), 'error');
        return false;
      } catch {
        showToast(t('toasts.networkError', 'Network connection error.'), 'error');
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [loadInvites, onRefresh, showToast, t]
  );

  // 10c. Bulk Delete Invites
  const bulkDeleteInvites = useCallback(
    async (ids: string[]): Promise<boolean> => {
      if (!ids || ids.length === 0) return false;
      setSubmitting(true);
      try {
        const results = await Promise.allSettled(
          ids.map((id) => fetchWithAuth(`/api/v1/admin/invites/${id}/`, { method: 'DELETE' }))
        );
        const okCount = results.filter(
          (r) => r.status === 'fulfilled' && r.value.ok
        ).length;
        if (okCount > 0) {
          showToast(
            t('invites.bulkDeletedToast', '{{count}} user invites deleted successfully.', {
              count: okCount,
            }),
            'success'
          );
          loadInvites();
          onRefresh?.();
          return true;
        }
        showToast(t('toasts.deleteError', 'Failed to delete selected invites.'), 'error');
        return false;
      } catch {
        showToast(t('toasts.networkError', 'Network connection error.'), 'error');
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [loadInvites, onRefresh, showToast, t]
  );

  // 11. Export Invites CSV
  const exportInvitesCsv = useCallback(
    (itemsToExport?: RoleInviteRecord[]) => {
      try {
        const source = itemsToExport && itemsToExport.length > 0 ? itemsToExport : filteredInvites;
        const headers = ['ID', 'Title', 'Role', 'Role Code', 'Usages', 'Max Uses', 'Expires At', 'Status', 'Created At'];
        const rows = source.map((inv) => {
          const isExpired = Boolean(inv.expires_at && new Date(inv.expires_at) < new Date());
          const statusLabel = !inv.is_active ? 'REVOKED' : isExpired ? 'EXPIRED' : 'ACTIVE';

          return [
            inv.id,
            `"${(inv.title || '').replace(/"/g, '""')}"`,
            `"${(inv.target_role_name || '').replace(/"/g, '""')}"`,
            inv.target_role_code,
            inv.used_count || 0,
            inv.max_uses === 0 ? 'Unlimited' : inv.max_uses,
            inv.expires_at || 'Never',
            statusLabel,
            inv.created_at,
          ];
        });

        const csvContent =
          'data:text/csv;charset=utf-8,' +
          [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', `user_invites_export_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        showToast(t('toasts.exportSuccess', 'Invites exported successfully.'), 'success');
      } catch (err: any) {
        showToast(err.message || 'Export failed', 'error');
      }
    },
    [filteredInvites, showToast, t]
  );

  const effectiveFilters = useMemo<RoleInviteFilterState>(
    () => ({
      ...filters,
      search: effectiveSearch,
    }),
    [filters, effectiveSearch]
  );

  return {
    invites,
    loading,
    submitting,
    viewMode,
    filters: effectiveFilters,
    selectedIds,
    filteredInvites,
    metrics,
    hasActiveFilters,
    loadInvites,
    updateFilters,
    resetFilters,
    handleToggleViewMode,
    handleSelectRow,
    handleSelectAll,
    handleClearSelection,
    createInvite,
    revokeInvite,
    bulkRevokeInvites,
    deleteInvite,
    bulkDeleteInvites,
    copyInviteLink,
    getJoinUrl,
    exportInvitesCsv,
  };
};

export default useRoleInvites;
