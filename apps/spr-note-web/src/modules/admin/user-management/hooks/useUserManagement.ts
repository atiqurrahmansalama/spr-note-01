import { useState, useEffect, useMemo, useCallback } from 'react';
import { fetchWithAuth } from '../../../../utils/authService';
import { useToast } from '../../../../context/ToastContext';
import { useTenant } from '../../../../context/TenantContext';
import { useAuth } from '../../../../context/AuthContext';
import { useGlobalPageSearch } from '../../../../hooks/useGlobalPageSearch';
import { isUserSuperAdmin } from '../../../../utils/roleUtils';
import { UserRecord, UserRole, UserFilterState, UserMetrics } from '../types';
import { resolveUserAuthProvider } from '../utils/authProvider';

export function useUserManagement() {
  const { showToast } = useToast();
  const { activeTenantId, isMultiTenantAdmin } = useTenant() as any;
  const { user: currentUser } = useAuth() as any;

  const isSuperAdmin = useMemo(
    () => Boolean(isMultiTenantAdmin || isUserSuperAdmin(currentUser)),
    [isMultiTenantAdmin, currentUser]
  );

  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() => {
    try {
      return (localStorage.getItem('spr_user_view_mode') as 'table' | 'grid') || 'table';
    } catch {
      return 'table';
    }
  });

  const [globalSearch, setGlobalSearch] = useGlobalPageSearch();
  const [filters, setFilters] = useState<UserFilterState>(() => ({
    role: 'ALL',
    status: 'ALL',
    provider: 'ALL',
    scope: isSuperAdmin ? 'ALL' : 'CURRENT',
    search: '',
  }));
  const effectiveSearch = globalSearch || filters.search;

  // Ensure scope initializes to ALL once Super Admin session hydrates
  useEffect(() => {
    if (isSuperAdmin) {
      setFilters((prev) => (prev.scope === 'CURRENT' ? prev : { ...prev, scope: prev.scope || 'ALL' }));
    } else {
      setFilters((prev) => (prev.scope === 'CURRENT' ? prev : { ...prev, scope: 'CURRENT' }));
    }
  }, [isSuperAdmin]);

  const cacheScopeKey = useMemo(() => {
    if (isSuperAdmin && filters.scope !== 'CURRENT') {
      return `global_${filters.scope.toLowerCase()}`;
    }
    return `tenant_${activeTenantId || 'default'}`;
  }, [isSuperAdmin, filters.scope, activeTenantId]);

  const [users, setUsers] = useState<UserRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`spr_local_users_${cacheScopeKey}_v1`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [roles, setRoles] = useState<UserRole[]>(() => {
    try {
      const saved = localStorage.getItem(`spr_local_roles_${activeTenantId || 'default'}_v1`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [loading, setLoading] = useState<boolean>(() => users.length === 0);
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const handleToggleViewMode = useCallback((mode: 'table' | 'grid') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_user_view_mode', mode);
    } catch {}
  }, []);

  const loadUsersAndRoles = useCallback(async () => {
    setLoading(true);
    try {
      let usersEndpoint = '/api/v1/users/';
      if (isSuperAdmin) {
        if (filters.scope === 'ALL') {
          usersEndpoint = '/api/v1/users/?scope=all';
        } else if (filters.scope === 'UNASSIGNED') {
          usersEndpoint = '/api/v1/users/?scope=unassigned';
        }
      }

      const [rRes, uRes] = await Promise.all([
        fetchWithAuth('/api/v1/roles/').catch(() => null),
        fetchWithAuth(usersEndpoint).catch(() => null),
      ]);

      if (rRes && rRes.ok) {
        const rData = await rRes.json();
        const rList: UserRole[] = Array.isArray(rData) ? rData : [];
        setRoles(rList);
        localStorage.setItem(`spr_local_roles_${activeTenantId || 'default'}_v1`, JSON.stringify(rList));
      }

      if (uRes && uRes.ok) {
        const data = await uRes.json();
        const fetchedUsers: UserRecord[] = Array.isArray(data) ? data : data.results || [];
        setUsers(fetchedUsers);
        localStorage.setItem(`spr_local_users_${cacheScopeKey}_v1`, JSON.stringify(fetchedUsers));
      } else {
        // Fallback endpoint
        try {
          const fallbackPath = isSuperAdmin && filters.scope === 'ALL' ? '/users/?scope=all' : '/users/';
          const fb = await fetchWithAuth(fallbackPath);
          if (fb.ok) {
            const data = await fb.json();
            const fetchedUsers: UserRecord[] = Array.isArray(data) ? data : data.results || [];
            setUsers(fetchedUsers);
            localStorage.setItem(`spr_local_users_${cacheScopeKey}_v1`, JSON.stringify(fetchedUsers));
          }
        } catch {}
      }
    } catch {
      showToast('Error loading user management data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, isSuperAdmin, filters.scope, activeTenantId, cacheScopeKey]);

  useEffect(() => {
    loadUsersAndRoles();
  }, [loadUsersAndRoles]);

  // Multi-Selection Handlers
  const handleSelectRow = useCallback((id: number | string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleSelectAll = useCallback((selectedList: (number | string)[] | boolean) => {
    if (Array.isArray(selectedList)) {
      setSelectedIds(selectedList);
    } else {
      setSelectedIds([]);
    }
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  // Filtered & Searched Users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      // 1. Role Filter
      const uRoleCode = (u.role?.code || u.role_info?.code || u.user_type || '').toUpperCase();
      const roleMatch = filters.role === 'ALL' || uRoleCode === filters.role.toUpperCase();

      // 2. Status Filter
      let statusMatch = true;
      if (filters.status === 'ACTIVE') {
        statusMatch = u.is_active !== false && !u.is_deactivated;
      } else if (filters.status === 'INACTIVE') {
        statusMatch = u.is_active === false || Boolean(u.is_deactivated);
      }

      // 3. Auth Provider Filter (Single Source of Truth)
      let providerMatch = true;
      if (filters.provider !== 'ALL') {
        const resolvedProvider = resolveUserAuthProvider(u);
        providerMatch = resolvedProvider === filters.provider.toLowerCase();
      }

      // 4. Search Filter (driven by top global search bar)
      const search = effectiveSearch.toLowerCase().trim();
      const nameMatch =
        !search ||
        (u.name || '').toLowerCase().includes(search) ||
        (u.first_name || '').toLowerCase().includes(search) ||
        (u.last_name || '').toLowerCase().includes(search) ||
        (u.phone_number || '').toLowerCase().includes(search) ||
        (u.email || '').toLowerCase().includes(search) ||
        (u.institution_name || '').toLowerCase().includes(search);

      return roleMatch && statusMatch && providerMatch && nameMatch;
    });
  }, [users, filters.role, filters.status, filters.provider, effectiveSearch]);

  // Reset pagination when filtered list shrinks or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filters.role, filters.status, filters.provider, filters.scope, effectiveSearch, activeTenantId]);

  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  // Metrics Calculations
  const metrics = useMemo<UserMetrics>(() => {
    const totalUsers = users.length;
    const activeUsers = users.filter((u) => u.is_active !== false && !u.is_deactivated).length;
    const inactiveUsers = totalUsers - activeUsers;
    const googleUsers = users.filter((u) => resolveUserAuthProvider(u) === 'google').length;
    const systemRoles = roles.length || 5;

    return {
      totalUsers,
      activeUsers,
      inactiveUsers,
      googleUsers,
      systemRoles,
    };
  }, [users, roles]);

  const updateFilters = useCallback((partial: Partial<UserFilterState>) => {
    setFilters((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetFilters = useCallback(() => {
    setGlobalSearch('');
    setFilters({
      role: 'ALL',
      status: 'ALL',
      provider: 'ALL',
      scope: isSuperAdmin ? 'ALL' : 'CURRENT',
      search: '',
    });
  }, [isSuperAdmin, setGlobalSearch]);

  const hasActiveFilters = useMemo(() => {
    const defaultScope = isSuperAdmin ? 'ALL' : 'CURRENT';
    return (
      filters.role !== 'ALL' ||
      filters.status !== 'ALL' ||
      filters.provider !== 'ALL' ||
      filters.scope !== defaultScope ||
      Boolean(effectiveSearch.trim())
    );
  }, [filters, isSuperAdmin, effectiveSearch]);

  const effectiveFilters = useMemo<UserFilterState>(
    () => ({
      ...filters,
      search: effectiveSearch,
    }),
    [filters, effectiveSearch]
  );

  return {
    users,
    roles,
    loading,
    isSuperAdmin,
    viewMode,
    filters: effectiveFilters,
    selectedIds,
    filteredUsers,
    paginatedUsers,
    currentPage,
    pageSize,
    setCurrentPage,
    setPageSize,
    metrics,
    hasActiveFilters,
    updateFilters,
    resetFilters,
    handleToggleViewMode,
    handleSelectRow,
    handleSelectAll,
    handleClearSelection,
    loadUsersAndRoles,
    setUsers,
  };
}
