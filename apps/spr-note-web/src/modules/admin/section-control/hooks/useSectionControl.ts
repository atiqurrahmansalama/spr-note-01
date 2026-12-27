import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchWithAuth } from '../../../../utils/authService';
import { useToast } from '../../../../context/ToastContext';
import { useFeatureControl } from '../../../../context/FeatureControlContext';
import { useTenant } from '../../../../context/TenantContext';
import { useSectionTranslation } from './useSectionTranslation';
import {
  ScopeType,
  SectionCategory,
  SectionItem,
  AuditLogEntry,
  RoleOption,
  UserSearchResult,
  BatchUpdatePayload,
  AcademyOption,
  StructureQuotas,
} from '../types';

const VALID_SCOPES: ScopeType[] = ['global', 'role', 'academy', 'user', 'audit'];

const DEFAULT_STRUCTURE_QUOTAS: StructureQuotas = {
  max_institutions: 1,
  max_branches: 5,
  max_departments: 10,
  max_classes: 50,
  max_sections: 100,
  max_groups: 100,
};

const QUOTA_MAX_LIMITS: Record<keyof StructureQuotas, number> = {
  max_institutions: 99,
  max_branches: 99,
  max_departments: 99,
  max_classes: 999,
  max_sections: 999,
  max_groups: 999,
};

export interface UseSectionControlOptions {
  isolatedMode?: boolean;
  forcedScope?: ScopeType;
  forcedRole?: string;
  forcedUser?: string;
  forcedAcademy?: string;
}

export function useSectionControl(options: UseSectionControlOptions = {}) {
  const {
    isolatedMode = false,
    forcedScope,
    forcedRole,
    forcedUser,
    forcedAcademy,
  } = options;
  const { showToast } = useToast();
  const { refetchConfig } = useFeatureControl();
  const { refreshInstitutions } = useTenant();
  const { t } = useSectionTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Isolated drawer state (used when opened inside User / Role drawers so URL stays untouched)
  const [localScope, setLocalScope] = useState<ScopeType>(forcedScope || 'global');
  const [localRole, setLocalRole] = useState<string>(forcedRole || '');
  const [localAcademy, setLocalAcademy] = useState<string>(forcedAcademy || '');
  const [localUser, setLocalUser] = useState<string>(forcedUser || '');
  const [localAcademyRole, setLocalAcademyRole] = useState<string>('');
  const [localAcademyUser, setLocalAcademyUser] = useState<string>('');

  useEffect(() => {
    if (isolatedMode && forcedScope) setLocalScope(forcedScope);
  }, [isolatedMode, forcedScope]);
  useEffect(() => {
    if (isolatedMode && forcedRole !== undefined) setLocalRole(forcedRole);
  }, [isolatedMode, forcedRole]);
  useEffect(() => {
    if (isolatedMode && forcedUser !== undefined) setLocalUser(forcedUser);
  }, [isolatedMode, forcedUser]);
  useEffect(() => {
    if (isolatedMode && forcedAcademy !== undefined) setLocalAcademy(forcedAcademy);
  }, [isolatedMode, forcedAcademy]);

  // 1. Unified URL-Derived State (or isolated drawer state) as Single Source of Truth
  const activeScope = useMemo<ScopeType>(() => {
    if (isolatedMode) return forcedScope || localScope;
    const tabParam = searchParams.get('tab') as ScopeType | null;
    return tabParam && VALID_SCOPES.includes(tabParam) ? tabParam : 'global';
  }, [isolatedMode, forcedScope, localScope, searchParams]);

  const [dbRoles, setDbRoles] = useState<RoleOption[]>(() => {
    try {
      const saved = localStorage.getItem('spr_local_roles_v1');
      const parsed: RoleOption[] = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed)
        ? parsed.filter((r) => r.code?.toUpperCase() !== 'SUPER_ADMIN')
        : [];
    } catch {
      return [];
    }
  });

  const selectedRole = useMemo(() => {
    if (isolatedMode) {
      if (forcedRole) return forcedRole;
      if (localRole) return localRole;
      const nonSuper = dbRoles.filter((r) => r.code?.toUpperCase() !== 'SUPER_ADMIN');
      return nonSuper.length > 0 ? nonSuper[0].code : '';
    }
    const roleParam = searchParams.get('role');
    if (roleParam && roleParam.toUpperCase() !== 'SUPER_ADMIN') return roleParam;
    const nonSuperRoles = dbRoles.filter((r) => r.code?.toUpperCase() !== 'SUPER_ADMIN');
    if (nonSuperRoles.length > 0) return nonSuperRoles[0].code;
    return '';
  }, [isolatedMode, forcedRole, localRole, searchParams, dbRoles]);

  const [dbAcademies, setDbAcademies] = useState<AcademyOption[]>(() => {
    try {
      const saved = localStorage.getItem('spr_local_academies_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const selectedAcademy = useMemo(() => {
    if (isolatedMode) return forcedAcademy || localAcademy || (dbAcademies[0] ? String(dbAcademies[0].id) : '');
    const academyParam = searchParams.get('academy');
    if (academyParam) return academyParam;
    if (dbAcademies.length > 0) return String(dbAcademies[0].id);
    return '';
  }, [isolatedMode, forcedAcademy, localAcademy, searchParams, dbAcademies]);

  const selectedUser = useMemo(() => {
    if (isolatedMode) return forcedUser || localUser;
    return searchParams.get('user') || '';
  }, [isolatedMode, forcedUser, localUser, searchParams]);

  const selectedAcademyRole = useMemo(() => {
    if (isolatedMode) return localAcademyRole;
    return searchParams.get('academy_role') || '';
  }, [isolatedMode, localAcademyRole, searchParams]);

  const selectedAcademyUser = useMemo(() => {
    if (isolatedMode) return localAcademyUser;
    return searchParams.get('academy_user') || '';
  }, [isolatedMode, localAcademyUser, searchParams]);

  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [userSearchResults, setUserSearchResults] = useState<UserSearchResult[]>([]);

  // Control Rules Data State
  const [categories, setCategories] = useState<SectionCategory[]>(() => {
    try {
      const saved = localStorage.getItem('spr_section_control_tree_cache');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [modifiedFlags, setModifiedFlags] = useState<Record<string, boolean>>({});
  const [baselineQuotas, setBaselineQuotas] = useState<StructureQuotas>(DEFAULT_STRUCTURE_QUOTAS);
  const [modifiedQuotas, setModifiedQuotas] = useState<Partial<StructureQuotas>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [resetting, setResetting] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<string>('');

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false);

  const [dbUsers, setDbUsers] = useState<UserSearchResult[]>(() => {
    try {
      const saved = localStorage.getItem('spr_local_users_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Strictly filter users belonging to selected academy (Rule 11: Multi-tenant user isolation), excluding SUPER_ADMIN
  const filteredAcademyUsers = useMemo(() => {
    if (!selectedAcademy) return [];
    return dbUsers.filter((u) => {
      const uInst = u.institution ?? u.institution_id;
      if (String(uInst) !== String(selectedAcademy)) return false;
      const uType = (u.user_type || '').toUpperCase();
      const rCode = (typeof u.role === 'string' ? u.role : u.role?.code || '').toUpperCase();
      return uType !== 'SUPER_ADMIN' && rCode !== 'SUPER_ADMIN';
    });
  }, [dbUsers, selectedAcademy]);

  // URL-synchronized atomic setters (or isolated local state when rendered in drawer)
  const setActiveScope = useCallback(
    (scope: ScopeType) => {
      if (isolatedMode) {
        setLocalScope(scope);
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', scope);
          return next;
        },
        { replace: true }
      );
    },
    [isolatedMode, setSearchParams]
  );

  const setSelectedRole = useCallback(
    (role: string) => {
      if (isolatedMode) {
        setLocalRole(role);
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (role) {
            next.set('role', role);
          } else {
            next.delete('role');
          }
          return next;
        },
        { replace: true }
      );
    },
    [isolatedMode, setSearchParams]
  );


  const setSelectedAcademy = useCallback(
    (academyId: string) => {
      if (isolatedMode) {
        setLocalAcademy(academyId);
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (academyId) {
            next.set('academy', academyId);
          } else {
            next.delete('academy');
          }
          return next;
        },
        { replace: true }
      );
    },
    [isolatedMode, setSearchParams]
  );

  const setSelectedUser = useCallback(
    (userId: string) => {
      if (isolatedMode) {
        setLocalUser(userId);
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (userId) {
            next.set('user', userId);
          } else {
            next.delete('user');
          }
          return next;
        },
        { replace: true }
      );
    },
    [isolatedMode, setSearchParams]
  );

  const setSelectedAcademyRole = useCallback(
    (roleCode: string) => {
      if (isolatedMode) {
        setLocalAcademyRole(roleCode && roleCode !== 'ALL' ? roleCode : '');
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (roleCode && roleCode !== 'ALL') {
            next.set('academy_role', roleCode);
          } else {
            next.delete('academy_role');
          }
          return next;
        },
        { replace: true }
      );
    },
    [isolatedMode, setSearchParams]
  );

  const setSelectedAcademyUser = useCallback(
    (userId: string) => {
      if (isolatedMode) {
        setLocalAcademyUser(userId && userId !== 'ALL' ? userId : '');
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (userId && userId !== 'ALL') {
            next.set('academy_user', userId);
          } else {
            next.delete('academy_user');
          }
          return next;
        },
        { replace: true }
      );
    },
    [isolatedMode, setSearchParams]
  );

  // Auto-reset selected academy user if the user changes target academy or picked invalid/super_admin user
  useEffect(() => {
    if (activeScope === 'academy' && selectedAcademyUser) {
      const exists = filteredAcademyUsers.some((u) => String(u.id) === String(selectedAcademyUser));
      if (!exists && filteredAcademyUsers.length > 0) {
        setSelectedAcademyUser('');
      }
    }
  }, [activeScope, selectedAcademyUser, filteredAcademyUsers, setSelectedAcademyUser]);

  // Auto-reset selected academy role if SUPER_ADMIN was persisted in URL/state
  useEffect(() => {
    if (activeScope === 'academy' && selectedAcademyRole?.toUpperCase() === 'SUPER_ADMIN') {
      setSelectedAcademyRole('ALL');
    }
  }, [activeScope, selectedAcademyRole, setSelectedAcademyRole]);

  // Ensure initial URL contains explicit ?tab= param for shareable tab links (skipped in isolated drawer mode)
  useEffect(() => {
    if (isolatedMode) return;
    if (!searchParams.get('tab')) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'global');
          return next;
        },
        { replace: true }
      );
    }
  }, [isolatedMode]);

  // 1. Fetch available Roles & Users for Scope Selectors
  useEffect(() => {
    let isMounted = true;

    const fetchRoles = async () => {
      const paths = ['/api/v1/roles/', '/api/roles/', '/roles/'];
      for (const path of paths) {
        try {
          const res = await fetchWithAuth(path);
          if (res.ok && isMounted) {
            const data = await res.json();
            const rawList: RoleOption[] = Array.isArray(data) ? data : data.results || [];
            const list: RoleOption[] = rawList.filter((r) => r.code?.toUpperCase() !== 'SUPER_ADMIN');
            if (list.length > 0) {
              setDbRoles(list);
              try {
                localStorage.setItem('spr_local_roles_v1', JSON.stringify(list));
              } catch {}
              return;
            }
          }
        } catch {}
      }
    };

    const fetchUsers = async () => {
      try {
        let res = await fetchWithAuth('/api/v1/users/');
        if (!res.ok) {
          res = await fetchWithAuth('/api/users/');
        }
        if (!res.ok) {
          res = await fetchWithAuth('/users/');
        }
        if (res.ok && isMounted) {
          const data = await res.json();
          const list: UserSearchResult[] = Array.isArray(data) ? data : data.results || [];
          setDbUsers(list);
          try {
            localStorage.setItem('spr_local_users_v1', JSON.stringify(list));
          } catch {}
        }
      } catch {
        if (isMounted) setDbUsers([]);
      }
    };

    const fetchAcademies = async () => {
      const paths = ['/api/v1/institutions/', '/api/institutions/', '/institutions/'];
      for (const path of paths) {
        try {
          const res = await fetchWithAuth(path);
          if (res.ok && isMounted) {
            const data = await res.json();
            const list: AcademyOption[] = (Array.isArray(data) ? data : data.results || []).map((inst: any) => ({
              id: inst.id,
              name: inst.name || inst.institution_name || `Academy #${inst.id}`,
              code: inst.code,
              short_name: inst.short_name,
            }));
            if (list.length > 0) {
              setDbAcademies(list);
              try {
                localStorage.setItem('spr_local_academies_v1', JSON.stringify(list));
              } catch {}
              return;
            }
          }
        } catch {}
      }
    };

    fetchRoles();
    fetchAcademies();
    fetchUsers();

    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Target Identifier Computation based on Scope
  const currentTargetId = useMemo(() => {
    if (activeScope === 'role') return selectedRole;
    if (activeScope === 'academy') return selectedAcademy;
    if (activeScope === 'user') return selectedUser;
    return '';
  }, [activeScope, selectedRole, selectedAcademy, selectedUser]);

  const isStructureScope = useMemo(() => {
    if (activeScope === 'global') return true;
    if (activeScope === 'academy') {
      const hasRoleFilter = Boolean(selectedAcademyRole && selectedAcademyRole !== 'ALL');
      const hasUserFilter = Boolean(selectedAcademyUser && selectedAcademyUser !== 'ALL');
      return !hasRoleFilter && !hasUserFilter;
    }
    return false;
  }, [activeScope, selectedAcademyRole, selectedAcademyUser]);

  const structureQuotas = useMemo<StructureQuotas>(
    () => ({
      ...baselineQuotas,
      ...modifiedQuotas,
    }),
    [baselineQuotas, modifiedQuotas]
  );

  // 3. Fetch Rules for selected scope and target
  const isLoadingRulesRef = useRef(false);
  const loadRules = useCallback(async (options?: { force?: boolean }) => {
    if (activeScope === 'audit' || (!options?.force && isLoadingRulesRef.current)) return;
    isLoadingRulesRef.current = true;
    setLoading(true);
    setModifiedFlags({});
    setModifiedQuotas({});
    try {
      let url = `/api/v1/admin/section-control/tree/?scope=${activeScope}&_t=${Date.now()}`;
      if (currentTargetId) {
        url += `&target_id=${encodeURIComponent(currentTargetId)}`;
      }
      if (activeScope === 'academy') {
        if (selectedAcademyRole && selectedAcademyRole !== 'ALL') {
          url += `&role=${encodeURIComponent(selectedAcademyRole)}`;
        }
        if (selectedAcademyUser && selectedAcademyUser !== 'ALL') {
          url += `&user=${encodeURIComponent(selectedAcademyUser)}`;
        }
      }

      const scopedCacheKey =
        activeScope === 'academy'
          ? `spr_section_control_tree_academy_${selectedAcademy}_${selectedAcademyRole || 'all'}_${selectedAcademyUser || 'all'}`
          : `spr_section_control_tree_${activeScope}_${currentTargetId || 'default'}`;

      const res = await fetchWithAuth(url);
      if (res.ok) {
        const data = await res.json();
        const resCats: SectionCategory[] = Array.isArray(data) ? data : data.categories || [];
        setCategories(resCats);
        if (data?.structure_quotas && typeof data.structure_quotas === 'object') {
          setBaselineQuotas({
            max_institutions: Number(data.structure_quotas.max_institutions ?? 1) || 1,
            max_branches: Number(data.structure_quotas.max_branches ?? 5) || 1,
            max_departments: Number(data.structure_quotas.max_departments ?? 10) || 1,
            max_classes: Number(data.structure_quotas.max_classes ?? 50) || 1,
            max_sections: Number(data.structure_quotas.max_sections ?? 100) || 1,
            max_groups: Number(data.structure_quotas.max_groups ?? 100) || 1,
          });
        } else {
          setBaselineQuotas(DEFAULT_STRUCTURE_QUOTAS);
        }
        if (resCats.length > 0) {
          try {
            localStorage.setItem('spr_section_control_tree_cache', JSON.stringify(resCats));
            localStorage.setItem(scopedCacheKey, JSON.stringify(resCats));
          } catch {}
        }
      } else {
        try {
          const scopedCache = localStorage.getItem(scopedCacheKey);
          const fallbackCache = scopedCache || localStorage.getItem('spr_section_control_tree_cache');
          if (fallbackCache) {
            setCategories(JSON.parse(fallbackCache));
          } else {
            setCategories([]);
          }
        } catch {
          setCategories([]);
        }
      }
    } catch {
      try {
        const scopedCacheKey =
          activeScope === 'academy'
            ? `spr_section_control_tree_academy_${selectedAcademy}_${selectedAcademyRole || 'all'}_${selectedAcademyUser || 'all'}`
            : `spr_section_control_tree_${activeScope}_${currentTargetId || 'default'}`;
        const scopedCache = localStorage.getItem(scopedCacheKey);
        const fallbackCache = scopedCache || localStorage.getItem('spr_section_control_tree_cache');
        if (fallbackCache) {
          setCategories(JSON.parse(fallbackCache));
        } else {
          setCategories([]);
        }
      } catch {
        setCategories([]);
      }
    } finally {
      isLoadingRulesRef.current = false;
      setLoading(false);
    }
  }, [activeScope, currentTargetId, selectedAcademy, selectedAcademyRole, selectedAcademyUser]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  // 4. Fetch Audit Logs when Audit tab is active with optional scope/search filtering
  const isLoadingLogsRef = useRef(false);
  const loadAuditLogs = useCallback(
    async (filterScope?: string, search?: string) => {
      if (activeScope !== 'audit' || isLoadingLogsRef.current) return;
      isLoadingLogsRef.current = true;
      setLoadingLogs(true);
      try {
        let url = `/api/v1/control-panel/audit-logs/?_t=${Date.now()}`;
        if (filterScope && filterScope !== 'ALL') {
          url += `&scope=${encodeURIComponent(filterScope)}`;
        }
        if (search && search.trim()) {
          url += `&search=${encodeURIComponent(search.trim())}`;
        }
        const res = await fetchWithAuth(url);
        if (res.ok) {
          const data = await res.json();
          setAuditLogs(Array.isArray(data) ? data : data.logs || []);
        }
      } catch {
        showToast(t('toasts.loadAuditError', 'Failed to load audit logs'), 'error');
      } finally {
        isLoadingLogsRef.current = false;
        setLoadingLogs(false);
      }
    },
    [activeScope]
  );

  useEffect(() => {
    if (activeScope === 'audit') {
      loadAuditLogs();
    }
  }, [activeScope, loadAuditLogs]);

  // 5. User Search Auto-complete for User Scope
  useEffect(() => {
    if (activeScope !== 'user' || !userSearchQuery.trim()) {
      setUserSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetchWithAuth(
          `/api/users/?search=${encodeURIComponent(userSearchQuery)}`
        );
        if (res.ok) {
          const data = await res.json();
          const list: UserSearchResult[] = Array.isArray(data) ? data : data.results || [];
          setUserSearchResults(list.slice(0, 5));
        }
      } catch {
        setUserSearchResults([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [activeScope, userSearchQuery]);

  // Baseline map of pristine database values loaded from backend
  const baselineStateMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    const traverse = (items: SectionItem[] = []) => {
      for (const item of items) {
        if (item && item.section_key) {
          map[item.section_key] = Boolean(item.effective_enabled);
        }
        if (item && item.children && item.children.length > 0) {
          traverse(item.children);
        }
      }
    };
    for (const cat of categories) {
      if (cat && cat.sections) {
        traverse(cat.sections);
      }
    }
    return map;
  }, [categories]);

  // Tree topology mapping for hierarchical bidirectional cascade
  const treeTopology = useMemo(() => {
    const parentToChildren = new Map<string, string[]>();
    const childToParent = new Map<string, string>();
    const allKeys = new Set<string>();

    const traverse = (items: SectionItem[] = [], parentKey: string | null = null) => {
      for (const item of items) {
        if (!item || !item.section_key) continue;
        const key = item.section_key;
        allKeys.add(key);

        const effectiveParentKey = item.parent_key || parentKey;
        if (effectiveParentKey) {
          childToParent.set(key, effectiveParentKey);
          const siblings = parentToChildren.get(effectiveParentKey) || [];
          if (!siblings.includes(key)) {
            siblings.push(key);
            parentToChildren.set(effectiveParentKey, siblings);
          }
        }

        if (item.children && item.children.length > 0) {
          traverse(item.children, key);
        }
      }
    };

    for (const cat of categories) {
      if (cat && cat.sections) {
        traverse(cat.sections, null);
      }
    }

    // Build recursive descendants map
    const descendantMap = new Map<string, string[]>();
    const getDescendants = (key: string): string[] => {
      if (descendantMap.has(key)) return descendantMap.get(key)!;
      const directChildren = parentToChildren.get(key) || [];
      const all: string[] = [...directChildren];
      for (const childKey of directChildren) {
        all.push(...getDescendants(childKey));
      }
      descendantMap.set(key, all);
      return all;
    };

    for (const key of allKeys) {
      getDescendants(key);
    }

    return { parentToChildren, childToParent, descendantMap, allKeys };
  }, [categories]);

  // Handle Toggle Switch Change with bidirectional parent-child sync and baseline revert detection
  const handleToggle = useCallback(
    (sectionKey: string, currentEffectiveVal: boolean) => {
      setModifiedFlags((prev) => {
        const nextVal = !currentEffectiveVal;
        const pendingUpdates: Record<string, boolean> = {
          [sectionKey]: nextVal,
        };

        // 1. Top-Down: If sectionKey is a parent, cascade the state change to all its recursive descendants
        const descendants = treeTopology.descendantMap.get(sectionKey) || [];
        for (const desc of descendants) {
          pendingUpdates[desc] = nextVal;
        }

        // Helper to resolve the tentative value of any key in this evaluation pass
        const getTentativeVal = (key: string): boolean => {
          if (pendingUpdates[key] !== undefined) {
            return pendingUpdates[key];
          }
          if (prev[key] !== undefined) {
            return prev[key];
          }
          return Boolean(baselineStateMap[key]);
        };

        // 2. Bottom-Up: Propagate upward through parent hierarchy
        // If all children become OFF -> parent automatically turns OFF
        // If all children become ON -> parent automatically turns ON
        // If any child is turned ON -> parent must be turned ON so child isn't disabled by parent
        let currentKey = sectionKey;
        while (treeTopology.childToParent.has(currentKey)) {
          const parentKey = treeTopology.childToParent.get(currentKey)!;
          const directChildren = treeTopology.parentToChildren.get(parentKey) || [];

          if (directChildren.length > 0) {
            const allChildrenFalse = directChildren.every((child) => getTentativeVal(child) === false);
            const allChildrenTrue = directChildren.every((child) => getTentativeVal(child) === true);

            if (allChildrenFalse) {
              pendingUpdates[parentKey] = false;
            } else if (allChildrenTrue) {
              pendingUpdates[parentKey] = true;
            } else if (getTentativeVal(currentKey) === true) {
              pendingUpdates[parentKey] = true;
            }
          }

          currentKey = parentKey;
        }

        // 3. Reconcile all pendingUpdates with pristine baselineStateMap
        const nextModified = { ...prev };
        for (const [k, val] of Object.entries(pendingUpdates)) {
          const baselineVal = baselineStateMap[k];
          if (baselineVal !== undefined && val === baselineVal) {
            delete nextModified[k];
          } else {
            nextModified[k] = val;
          }
        }

        return nextModified;
      });
    },
    [baselineStateMap, treeTopology]
  );

  // Broadcast Helper to notify all browser windows/tabs
  const broadcastUpdate = useCallback((detailLocal?: any) => {
    try {
      if (typeof window !== 'undefined') {
        if (detailLocal) {
          window.dispatchEvent(
            new CustomEvent('spr_section_config_updated', { detail: detailLocal })
          );
        } else {
          window.dispatchEvent(new CustomEvent('spr_section_config_updated'));
        }
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('spr_section_control_channel');
          bc.postMessage({ type: 'SECTION_CONTROL_UPDATED', timestamp: Date.now() });
          bc.close();
        }
      }
    } catch {}
  }, []);

  // Handle inline quota adjustment (Global Defaults & Academy Base Overrides only)
  const handleQuotaChange = useCallback(
    (quotaKey: keyof StructureQuotas, nextValue: number) => {
      if (!isStructureScope) return;
      const maxLimit = QUOTA_MAX_LIMITS[quotaKey] ?? 999;
      const safeVal = Math.max(1, Math.min(maxLimit, Number.isNaN(nextValue) ? 1 : nextValue));
      setModifiedQuotas((prev) => {
        const next = { ...prev };
        if (safeVal === baselineQuotas[quotaKey]) {
          delete next[quotaKey];
        } else {
          next[quotaKey] = safeVal;
        }
        return next;
      });
    },
    [baselineQuotas, isStructureScope]
  );

  // Discard all unsaved changes
  const handleDiscardChanges = useCallback(() => {
    setModifiedFlags({});
    setModifiedQuotas({});
    showToast(t('toasts.discardSuccess', 'Unsaved changes discarded.'), 'info');
  }, [showToast, t]);

  // Save Batch Updates
  const handleSaveBatch = useCallback(async () => {
    const keys = Object.keys(modifiedFlags);
    const hasQuotaMods = isStructureScope && Object.keys(modifiedQuotas).length > 0;
    if (keys.length === 0 && !hasQuotaMods) {
      showToast(t('toasts.noChanges', 'No flag changes to save.'), 'info');
      return;
    }

    setSaving(true);
    try {
      let effectiveScopeType = activeScope.toUpperCase();
      let effectiveTargetId = currentTargetId;
      let effectiveRole: string | undefined = undefined;
      let effectiveUser: string | undefined = undefined;

      if (activeScope === 'academy') {
        if (selectedAcademyUser && selectedAcademyUser !== 'ALL') {
          effectiveScopeType = 'USER';
          effectiveTargetId = selectedAcademyUser;
          effectiveUser = selectedAcademyUser;
        } else if (selectedAcademyRole && selectedAcademyRole !== 'ALL') {
          effectiveScopeType = 'ACADEMY_ROLE';
          effectiveTargetId = selectedAcademy;
          effectiveRole = selectedAcademyRole;
        } else {
          effectiveScopeType = 'ACADEMY';
          effectiveTargetId = selectedAcademy;
        }
      }

      const payload: BatchUpdatePayload = {
        scope_type: effectiveScopeType,
        scope: activeScope,
        target_identifier: effectiveTargetId,
        target_id: effectiveTargetId,
        role: effectiveRole,
        user: effectiveUser,
        updates: keys.map((k) => ({
          section_key: k,
          is_enabled: modifiedFlags[k],
        })),
        ...(hasQuotaMods ? { structure_quotas: { ...baselineQuotas, ...modifiedQuotas } } : {}),
      };

      let res = await fetchWithAuth('/api/v1/admin/section-control/update/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!res.ok && res.status === 404) {
        res = await fetchWithAuth('/api/v1/control-panel/rules/batch-update/', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.message || t('toasts.saveSuccess', 'Section rules saved successfully!'), 'success');

        broadcastUpdate();

        setModifiedFlags({});
        setModifiedQuotas({});
        await Promise.all([
          refetchConfig(),
          hasQuotaMods && refreshInstitutions ? refreshInstitutions() : Promise.resolve(),
          loadRules({ force: true }),
        ]);
      } else {
        const errorData = await res.json().catch(() => null);
        console.error('[useSectionControl] Save batch error:', res.status, errorData);
        const serverMsg = errorData?.message || errorData?.detail || errorData?.error;
        showToast(serverMsg || t('toasts.saveError', 'Failed to save section rule updates.'), 'error');
      }
    } catch (err: any) {
      console.error('[useSectionControl] Network exception saving rules:', err);
      showToast(t('toasts.serverError', 'Error updating rules on server.'), 'error');
    } finally {
      setSaving(false);
    }
  }, [
    modifiedFlags,
    modifiedQuotas,
    baselineQuotas,
    isStructureScope,
    activeScope,
    currentTargetId,
    selectedAcademy,
    selectedAcademyRole,
    selectedAcademyUser,
    showToast,
    t,
    broadcastUpdate,
    refetchConfig,
    refreshInstitutions,
    loadRules,
  ]);

  // Reset Overrides back to defaults
  const handleResetOverrides = useCallback(async () => {
    if (activeScope === 'global') {
      showToast(
        t('toasts.globalResetBlocked', 'Global defaults cannot be reset. Modify individual flags instead.'),
        'warning'
      );
      return;
    }

    const confirmMsg = t(
      'toasts.resetConfirm',
      `Reset all ${activeScope.toUpperCase()} overrides for "${currentTargetId}" back to defaults?`,
      { scope: activeScope.toUpperCase(), target: currentTargetId }
    );
    if (!window.confirm(confirmMsg)) {
      return;
    }

    setResetting(true);
    try {
      const res = await fetchWithAuth('/api/v1/control-panel/rules/reset/', {
        method: 'POST',
        body: JSON.stringify({ scope: activeScope, target_id: currentTargetId }),
      });

      if (res.ok) {
        showToast(
          t('toasts.resetSuccess', `Reset ${activeScope.toUpperCase()} overrides back to default`, {
            scope: activeScope.toUpperCase(),
          }),
          'success'
        );
        setModifiedFlags({});
        setModifiedQuotas({});
        broadcastUpdate();
        await Promise.all([
          refetchConfig(),
          refreshInstitutions ? refreshInstitutions() : Promise.resolve(),
          loadRules({ force: true }),
        ]);
      } else {
        showToast(t('toasts.resetError', 'Failed to reset section overrides'), 'error');
      }
    } catch {
      showToast(t('toasts.serverError', 'Error resetting overrides on server'), 'error');
    } finally {
      setResetting(false);
    }
  }, [activeScope, currentTargetId, showToast, t, broadcastUpdate, refetchConfig, refreshInstitutions, loadRules]);

  // Force-apply Global Default to ALL accounts by clearing conflicting Role & User overrides
  const handleClearOverridesGlobally = useCallback(async () => {
    const targetKeys = Object.keys(modifiedFlags);
    const hasQuotaMods = isStructureScope && Object.keys(modifiedQuotas).length > 0;
    if (targetKeys.length === 0 && !hasQuotaMods) {
      showToast(
        t('toasts.forceApplyPrompt', 'Toggle sections first, then click this to force-apply globally.'),
        'info'
      );
      return;
    }

    setSaving(true);
    try {
      // 1. Save global batch updates first
      const payload: BatchUpdatePayload = {
        scope_type: 'GLOBAL',
        scope: 'global',
        target_identifier: '',
        target_id: '',
        updates: targetKeys.map((k) => ({
          section_key: k,
          is_enabled: modifiedFlags[k],
        })),
        ...(hasQuotaMods ? { structure_quotas: { ...baselineQuotas, ...modifiedQuotas } } : {}),
      };

      const res = await fetchWithAuth('/api/v1/admin/section-control/update/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        const serverMsg = errorData?.message || errorData?.detail || errorData?.error;
        showToast(serverMsg || t('toasts.saveError', 'Failed to update global section rules.'), 'error');
        return;
      }

      // 2. Clear conflicting overrides for these specific section keys
      const clearRes = await fetchWithAuth('/api/v1/admin/section-control/clear-overrides/', {
        method: 'POST',
        body: JSON.stringify({ section_keys: targetKeys }),
      });

      if (clearRes.ok) {
        showToast(
          t('toasts.saveSuccess', 'Applied globally! All conflicting overrides cleared.'),
          'success'
        );
        broadcastUpdate();

        setModifiedFlags({});
        setModifiedQuotas({});
        await Promise.all([refetchConfig(), loadRules({ force: true })]);
      } else {
        showToast(t('toasts.saveError', 'Updated global, but failed to clear subordinate overrides.'), 'warning');
      }
    } catch {
      showToast(t('toasts.serverError', 'Network error during force apply operation.'), 'error');
    } finally {
      setSaving(false);
    }
  }, [modifiedFlags, modifiedQuotas, baselineQuotas, isStructureScope, showToast, t, broadcastUpdate, refetchConfig, loadRules]);

  const modifiedCount = useMemo(
    () =>
      Object.keys(modifiedFlags).length +
      (isStructureScope ? Object.keys(modifiedQuotas).length : 0),
    [modifiedFlags, modifiedQuotas, isStructureScope]
  );

  const totalSectionsCount = useMemo(() => {
    const countItems = (items: any[] = []): number => {
      return items.reduce((acc, item) => {
        return acc + 1 + countItems(item.children);
      }, 0);
    };
    return categories.reduce((acc, cat) => acc + countItems(cat.sections), 0);
  }, [categories]);

  return {
    activeScope,
    setActiveScope,
    selectedRole,
    setSelectedRole,
    selectedAcademy,
    setSelectedAcademy,
    selectedAcademyRole,
    setSelectedAcademyRole,
    selectedAcademyUser,
    setSelectedAcademyUser,
    filteredAcademyUsers,
    selectedUser,
    setSelectedUser,
    userSearchQuery,
    setUserSearchQuery,
    userSearchResults,
    setUserSearchResults,
    dbRoles,
    dbAcademies,
    dbUsers,
    categories,
    isStructureScope,
    structureQuotas,
    modifiedQuotas,
    modifiedFlags,
    modifiedCount,
    totalSectionsCount,
    searchFilter,
    setSearchFilter,
    loading,
    saving,
    resetting,
    auditLogs,
    loadingLogs,
    handleToggle,
    handleQuotaChange,
    handleSaveBatch,
    handleDiscardChanges,
    handleResetOverrides,
    handleClearOverridesGlobally,
    loadRules,
    loadAuditLogs,
  };
}

export default useSectionControl;
