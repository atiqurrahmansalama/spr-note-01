import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { getInstitutions } from '../api/institutions';
import { useAuth } from './AuthContext';
import { auth as authStore } from '../utils/localStore';
import { isUserSuperAdmin, isUserAcademyAdmin } from '../utils/roleUtils';

export interface InstitutionItem {
  id: string | number;
  name: string;
  code?: string;
  slug?: string;
  logo_url?: string;
  [key: string]: any;
}

export interface TenantContextValue {
  institutions: InstitutionItem[];
  availableInstitutions: InstitutionItem[];
  hasMultipleInstitutions: boolean;
  currentInstitution: InstitutionItem | null;
  activeTenant: InstitutionItem | null;
  tenant?: InstitutionItem | null;
  currentTenant?: InstitutionItem | null;
  activeTenantId: string;
  activeTenantSlug: string;
  buildTenantUrl: (path: string) => string;
  isMultiTenantAdmin: boolean;
  isAcademyAdmin: boolean;
  isTenantAdmin: boolean;
  isAdmin: boolean;
  isLoadingInstitutions: boolean;
  switchInstitution: (targetId: string | number | null) => void;
  requestSwitchInstitution: (target: InstitutionItem | string | number | null) => void;
  refreshInstitutions: () => Promise<void>;
  [key: string]: any;
}

export function extractTenantSlugFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const pathname = window.location.pathname;
  const match = pathname.match(/^\/a\/([^/]+)/);
  if (match && match[1]) {
    return match[1].toLowerCase();
  }
  const searchParams = new URLSearchParams(window.location.search);
  const qTenant = searchParams.get('academy') || searchParams.get('tenant') || searchParams.get('tenantSlug');
  if (qTenant) {
    return qTenant.toLowerCase();
  }
  return '';
}

const TenantContext = createContext<TenantContextValue | null>(null);

export interface TenantProviderProps {
  children: React.ReactNode;
}

export function TenantProvider({ children }: TenantProviderProps): React.JSX.Element {
  const { user } = useAuth();
  const [institutions, setInstitutions] = useState<InstitutionItem[]>(() => {
    if (user?.available_institutions && Array.isArray(user.available_institutions) && user.available_institutions.length > 0) {
      return user.available_institutions as InstitutionItem[];
    }
    return [];
  });
  const [activeTenantId, setActiveTenantId] = useState<string>(() => {
    const saved =
      localStorage.getItem('active_tenant_id') ||
      localStorage.getItem('spr_active_tenant_id') ||
      '';
    if (saved && saved !== 'null' && saved !== 'undefined') return saved;
    const fallbackInst = user?.institution_id || user?.staff_profile?.institution_id || user?.institution_details?.id;
    return fallbackInst ? String(fallbackInst) : '';
  });
  const [currentInstitution, setCurrentInstitution] = useState<InstitutionItem | null>(
    () => (user?.institution_details as InstitutionItem | null) || null
  );
  const [isLoadingInstitutions, setIsLoadingInstitutions] = useState<boolean>(false);

  const isMultiTenantAdmin = isUserSuperAdmin(user);
  const isAcademyAdmin = isUserAcademyAdmin(user, isMultiTenantAdmin);
  const isTenantAdmin = isMultiTenantAdmin || isAcademyAdmin;
  const isAdmin = isMultiTenantAdmin || isAcademyAdmin;

  const availableInstitutions = useMemo<InstitutionItem[]>(() => {
    if (institutions && institutions.length > 0) return institutions;
    if (user?.available_institutions && user.available_institutions.length > 0) {
      return user.available_institutions as InstitutionItem[];
    }
    if (currentInstitution) return [currentInstitution];
    return [];
  }, [institutions, user?.available_institutions, currentInstitution]);

  const hasMultipleInstitutions = useMemo(() => {
    return availableInstitutions.length > 1 || Boolean(user?.is_multi_institution);
  }, [availableInstitutions, user?.is_multi_institution]);

  // Fetch institutions list only when authenticated (avoids unauthenticated 401 calls on /login)
  const fetchInstitutionsList = useCallback(async () => {
    const token = authStore.getAccessToken();
    if (!user || !token) {
      return;
    }

    // Immediate optimistic hydration from user profile or staff profile
    if (user?.institution_details && !currentInstitution) {
      setCurrentInstitution(user.institution_details as InstitutionItem);
    }
    const resolvedInstId = user?.institution_id || user?.staff_profile?.institution_id || user?.institution_details?.id;
    if (resolvedInstId && (!activeTenantId || activeTenantId === 'null' || activeTenantId === 'undefined')) {
      const instId = String(resolvedInstId);
      setActiveTenantId(instId);
      try {
        localStorage.setItem('active_tenant_id', instId);
        localStorage.setItem('spr_active_tenant_id', instId);
      } catch {
        // ignore
      }
    }

    try {
      setIsLoadingInstitutions(true);
      const data = await getInstitutions();
      const items = (Array.isArray(data) ? data : data.results || []) as InstitutionItem[];
      setInstitutions(items);

      // Priority 0: URL-driven tenant slug (/a/:tenantSlug/... or ?academy=... / ?tenant=...)
      const urlSlug = extractTenantSlugFromUrl();
      if (urlSlug) {
        const foundBySlug = items.find(
          (i) =>
            (i.slug && i.slug.toLowerCase() === urlSlug) ||
            (i.code && i.code.toLowerCase() === urlSlug) ||
            String(i.id).toLowerCase() === urlSlug ||
            (i.name && i.name.toLowerCase().replace(/\s+/g, '-').includes(urlSlug))
        );
        if (foundBySlug) {
          setCurrentInstitution(foundBySlug);
          setActiveTenantId(String(foundBySlug.id));
          try {
            localStorage.setItem('active_tenant_id', String(foundBySlug.id));
            localStorage.setItem('spr_active_tenant_id', String(foundBySlug.id));
          } catch {
            // ignore
          }
          return;
        }
      }

      const savedTenantId =
        localStorage.getItem('active_tenant_id') ||
        localStorage.getItem('spr_active_tenant_id') ||
        user?.institution_id ||
        user?.staff_profile?.institution_id;

      if (savedTenantId && savedTenantId !== 'ALL' && savedTenantId !== 'null' && savedTenantId !== 'undefined') {
        const found = items.find((i) => String(i.id) === String(savedTenantId));
        if (found) {
          setCurrentInstitution(found);
          setActiveTenantId(String(savedTenantId));
          try {
            localStorage.setItem('active_tenant_id', String(savedTenantId));
            localStorage.setItem('spr_active_tenant_id', String(savedTenantId));
          } catch {
            // ignore
          }
          return;
        }
      } else if (savedTenantId === 'ALL' && isMultiTenantAdmin) {
        setCurrentInstitution(null);
        setActiveTenantId('ALL');
        return;
      }

      // If user profile has pre-resolved institution details, anchor to it
      if (user?.institution_details) {
        setCurrentInstitution(user.institution_details as InstitutionItem);
        setActiveTenantId(String(user.institution_details.id));
        return;
      }

      // If no valid savedTenantId (e.g. initial login or switched environment):
      if (items.length > 0) {
        // Priority 1: User's explicitly assigned institution
        const targetInstId = user?.institution_id || user?.staff_profile?.institution_id;
        const userInst = targetInstId ? items.find((i) => String(i.id) === String(targetInstId)) : null;
        // Priority 2: Primary production academy matching Darus Salam (DS)
        const preferredInst = items.find(
          (i) =>
            /darus\s*salam/i.test(i.name || '') ||
            /\bds\b/i.test(i.code || '') ||
            /darus/i.test(i.slug || '')
        );
        const target = userInst || preferredInst || items[0];
        setCurrentInstitution(target);
        setActiveTenantId(String(target.id));
        try {
          localStorage.setItem('active_tenant_id', String(target.id));
          localStorage.setItem('spr_active_tenant_id', String(target.id));
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.error('[TenantProvider] Error loading institutions:', err);
      if (user?.institution_details) {
        setCurrentInstitution(user.institution_details as InstitutionItem);
        setActiveTenantId(String(user.institution_details.id));
      } else if (user?.institution_name || user?.institution_id || isAcademyAdmin) {
        const fallbackInst: InstitutionItem = {
          id: String(user?.institution_id || 'inst-ds-01'),
          name: user?.institution_name || 'Darus Salam Islamic School (DS)',
          code: 'DS',
        };
        setCurrentInstitution(fallbackInst);
        setActiveTenantId(String(fallbackInst.id));
      }
    } finally {
      setIsLoadingInstitutions(false);
    }
  }, [isMultiTenantAdmin, isAcademyAdmin, user?.id, user?.institution_id, user?.institution_details, user?.institution_name, user?.staff_profile]);

  useEffect(() => {
    fetchInstitutionsList();
  }, [fetchInstitutionsList]);

  // Handle switching active institution
  const switchInstitution = useCallback(
    (targetId: string | number | null) => {
      let targetName = 'All Institutions';
      if (!targetId || targetId === 'ALL') {
        localStorage.setItem('active_tenant_id', 'ALL');
        localStorage.setItem('spr_active_tenant_id', 'ALL');
        setActiveTenantId('ALL');
        setCurrentInstitution(null);
      } else {
        const idStr = String(targetId);
        localStorage.setItem('active_tenant_id', idStr);
        localStorage.setItem('spr_active_tenant_id', idStr);
        setActiveTenantId(idStr);
        const allPool = institutions.length > 0 ? institutions : ((user?.available_institutions || []) as InstitutionItem[]);
        const found = allPool.find((i) => String(i.id) === idStr);
        if (found) {
          setCurrentInstitution(found);
          targetName = found.name;
        }
      }

      // Dispatch sync event for active views to reload data
      window.dispatchEvent(new CustomEvent('spr_tenant_changed', { detail: { tenantId: targetId, targetName } }));
    },
    [institutions, user?.available_institutions]
  );

  const requestSwitchInstitution = useCallback(
    (target: InstitutionItem | string | number | null) => {
      const targetId = typeof target === 'object' && target !== null ? target.id : target;
      if (targetId !== undefined && targetId !== null && targetId !== '') {
        switchInstitution(targetId as string | number);
      }
    },
    [switchInstitution]
  );

  const activeTenantSlug = useMemo(() => {
    return currentInstitution?.slug || currentInstitution?.code?.toLowerCase() || '';
  }, [currentInstitution]);

  const buildTenantUrl = useCallback(
    (path: string) => {
      const slug = activeTenantSlug || extractTenantSlugFromUrl();
      if (!slug) return path;
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      return `/a/${slug}${cleanPath}`;
    },
    [activeTenantSlug]
  );

  const value = useMemo<TenantContextValue>(
    () => ({
      institutions,
      availableInstitutions,
      hasMultipleInstitutions,
      currentInstitution,
      activeTenant: currentInstitution,
      tenant: currentInstitution,
      currentTenant: currentInstitution,
      activeTenantId: activeTenantId || (currentInstitution?.id ? String(currentInstitution.id) : 'default'),
      activeTenantSlug,
      buildTenantUrl,
      isMultiTenantAdmin,
      isAcademyAdmin,
      isTenantAdmin,
      isAdmin,
      isLoadingInstitutions,
      switchInstitution,
      requestSwitchInstitution,
      refreshInstitutions: fetchInstitutionsList,
    }),
    [
      institutions,
      availableInstitutions,
      hasMultipleInstitutions,
      currentInstitution,
      activeTenantId,
      activeTenantSlug,
      buildTenantUrl,
      isMultiTenantAdmin,
      isAcademyAdmin,
      isTenantAdmin,
      isAdmin,
      isLoadingInstitutions,
      switchInstitution,
      requestSwitchInstitution,
      fetchInstitutionsList,
    ]
  );

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantContextValue {
  const context = useContext(TenantContext);
  if (!context) {
    return {
      institutions: [],
      availableInstitutions: [],
      hasMultipleInstitutions: false,
      currentInstitution: null,
      activeTenant: null,
      tenant: null,
      currentTenant: null,
      activeTenantId: typeof localStorage !== 'undefined' ? localStorage.getItem('active_tenant_id') || 'default' : 'default',
      activeTenantSlug: '',
      buildTenantUrl: (path: string) => path,
      isMultiTenantAdmin: false,
      isAcademyAdmin: false,
      isTenantAdmin: false,
      isAdmin: false,
      isLoadingInstitutions: false,
      switchInstitution: () => {},
      requestSwitchInstitution: () => {},
      refreshInstitutions: async () => {},
    };
  }
  return context;
}

export default TenantContext;
