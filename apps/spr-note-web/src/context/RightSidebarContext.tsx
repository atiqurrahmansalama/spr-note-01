import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';

export const DRAWER_SIZES: Record<string, number> = {
  sm: 440,
  small: 440,
  md: 580,
  medium: 580,
  lg: 760,
  big: 760,
  large: 760,
  xl: 960,
};

export interface DrawerConfig {
  title?: string | any;
  category?: string | any;
  subtitle?: string | any;
  content?: React.ReactNode;
  size?: string;
  width?: number | string;
  onClose?: () => void;
  ownerId?: string | null;
  drawerKey?: string | null;
  syncUrl?: boolean;
  _renderKey?: string;
  [key: string]: any;
}

export interface DrawerRendererParams {
  get: (key: string) => string | null;
  has: (key: string) => boolean;
  [key: string]: any;
}

export type DrawerRendererFn<TParams = any> = (params: TParams) => DrawerConfig | null | any;

export interface RightSidebarContextValue {
  isRightSidebarOpen: boolean;
  rightSidebarConfig: DrawerConfig | null;
  drawerWidth: number;
  setDrawerWidth: React.Dispatch<React.SetStateAction<number>>;
  openRightSidebar: (config: DrawerConfig | null) => void;
  closeRightSidebar: (optionsOrSkip?: boolean | any) => void;
  openDrawer: (
    drawerKeyOrConfig: string | DrawerConfig,
    queryParams?: Record<string, any>,
    options?: { syncUrl?: boolean }
  ) => void;
  closeDrawer: () => void;
}

export function resolveDrawerWidth(sizeOrWidth?: number | string): number {
  if (typeof sizeOrWidth === 'number' && sizeOrWidth > 0) return sizeOrWidth;
  if (typeof sizeOrWidth === 'string') {
    const key = sizeOrWidth.toLowerCase();
    if (DRAWER_SIZES[key]) return DRAWER_SIZES[key];
    const parsed = parseInt(sizeOrWidth, 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return DRAWER_SIZES.md;
}

export function getSavedDrawerWidth(drawerKey?: string | null, defaultSizeOrWidth: number | string = 'md'): number {
  if (typeof window === 'undefined') return resolveDrawerWidth(defaultSizeOrWidth);
  try {
    if (drawerKey) {
      const keySaved = localStorage.getItem(`spr_drawer_width_${drawerKey}`);
      if (keySaved) {
        const parsed = parseInt(keySaved, 10);
        if (!isNaN(parsed) && parsed >= 360 && parsed <= 1200) {
          return parsed;
        }
      }
    }
  } catch {
    // ignore
  }
  return resolveDrawerWidth(defaultSizeOrWidth);
}

export function saveDrawerWidthToStorage(drawerKey: string | null | undefined, width: number | string): void {
  if (typeof window === 'undefined' || !width) return;
  try {
    const num = typeof width === 'number' ? width : parseInt(String(width), 10);
    if (!isNaN(num) && num >= 360 && num <= 1200) {
      if (drawerKey) {
        localStorage.setItem(`spr_drawer_width_${drawerKey}`, String(num));
      }
      localStorage.setItem('spr_right_drawer_width', String(num));
    }
  } catch {
    // ignore
  }
}

// Global registry for drawer renderers
const drawerRegistry = new Map<string, DrawerRendererFn>();

// Global active drawer ref accessible synchronously across hooks
const activeDrawerRef: { current: string | null } = { current: null };

function updateUrlParams(updater: (params: URLSearchParams) => void, notifyRouter = false): void {
  if (typeof window === 'undefined') return;
  try {
    const prevHref = window.location.href;
    const url = new URL(prevHref);
    updater(url.searchParams);

    const searchStr = url.searchParams.toString();
    const cleanSearch = searchStr ? `?${searchStr}` : '';
    const nextHref = `${url.origin}${url.pathname}${cleanSearch}${url.hash || ''}`;

    window.history.replaceState(window.history.state || {}, '', nextHref);
    if (notifyRouter && nextHref !== prevHref) {
      window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    }
  } catch (e) {
    console.warn('Failed to update URL parameters:', e);
  }
}

function pushUrlParams(updater: (params: URLSearchParams) => void, state: Record<string, any> = {}): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    updater(url.searchParams);
    window.history.pushState(state, '', url.toString());
  } catch (e) {
    console.warn('Failed to push URL parameters:', e);
  }
}

function getUrlParams(): URLSearchParams {
  if (typeof window === 'undefined') return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

function createEnrichedDrawerParams(
  urlParams: URLSearchParams,
  inMemoryParams: Record<string, any> = {}
): DrawerRendererParams {
  const safeInMemory = typeof inMemoryParams === 'object' && inMemoryParams !== null ? inMemoryParams : {};
  const enriched: Record<string, any> = { ...safeInMemory };

  if (urlParams && typeof urlParams.forEach === 'function') {
    urlParams.forEach((value, key) => {
      if (enriched[key] === undefined) {
        enriched[key] = value;
      }
    });
  }

  enriched.get = (key: string) => {
    if (safeInMemory[key] !== undefined && safeInMemory[key] !== null) {
      return typeof safeInMemory[key] === 'object' ? JSON.stringify(safeInMemory[key]) : String(safeInMemory[key]);
    }
    return urlParams ? urlParams.get(key) : null;
  };

  enriched.has = (key: string) => {
    if (safeInMemory[key] !== undefined) return true;
    return urlParams ? urlParams.has(key) : false;
  };

  return enriched as DrawerRendererParams;
}

const RightSidebarContext = createContext<RightSidebarContextValue>({
  isRightSidebarOpen: false,
  rightSidebarConfig: null,
  drawerWidth: 580,
  setDrawerWidth: () => {},
  openRightSidebar: () => {},
  closeRightSidebar: () => {},
  openDrawer: () => {},
  closeDrawer: () => {},
});

export interface RightSidebarProviderProps {
  children: React.ReactNode;
}

export function RightSidebarProvider({ children }: RightSidebarProviderProps): React.JSX.Element {
  const [rightSidebarConfig, setRightSidebarConfig] = useState<DrawerConfig | null>(null);
  const [drawerWidth, setDrawerWidthState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('spr_right_drawer_width');
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 360 && parsed <= 1200) return parsed;
      }
    } catch {
      // ignore
    }
    return 580;
  });

  const setDrawerWidth = useCallback<React.Dispatch<React.SetStateAction<number>>>((widthOrFn) => {
    setDrawerWidthState((prev) => {
      const nextVal = typeof widthOrFn === 'function' ? widthOrFn(prev) : widthOrFn;
      return nextVal;
    });
  }, []);

  const configRef = useRef<DrawerConfig | null>(null);
  configRef.current = rightSidebarConfig;

  const closeRightSidebar = useCallback((optionsOrSkip: boolean | any = false) => {
    const prevConfig = configRef.current;
    const skipUrlClean = optionsOrSkip === true;

    activeDrawerRef.current = null;
    configRef.current = null;
    setRightSidebarConfig(null);

    if (!skipUrlClean) {
      if (typeof window !== 'undefined' && window.history.state?.sprDrawer) {
        try {
          const nextState = { ...(window.history.state || {}) };
          delete nextState.sprDrawer;
          window.history.replaceState(nextState, '', window.location.href);
        } catch {
          // ignore
        }
      }

      updateUrlParams((params) => {
        const drawerKeysToRemove = [
          'drawer',
          'drawerId',
          'mode',
          'tokenId',
          'id',
          'date',
          'eventId',
          'category',
          'targetId',
          'classId',
          'type',
          'studentId',
          'student_id',
          'transferId',
          'transfer_id',
          'bookId',
          'bookName',
          'subjectName',
          'lessonTitle',
          'startUnit',
          'endUnit',
          'slotId',
          'scope',
          'status',
          'fromCenter',
          'isBulk',
          'bulk',
          'studentIds',
          'student_ids',
          'ids',
          'selectedIds',
        ];
        drawerKeysToRemove.forEach((key) => params.delete(key));
      }, true);
    }

    if (prevConfig?.onClose) {
      try {
        prevConfig.onClose();
      } catch (err) {
        console.warn('Error during right sidebar onClose callback:', err);
      }
    }
  }, []);

  const openRightSidebar = useCallback(
    (config: DrawerConfig | null) => {
      if (!config) {
        closeRightSidebar();
        return;
      }
      const { title, content, size = 'md', width, onClose, ownerId, drawerKey, syncUrl = true, ...restConfig } = config;

      activeDrawerRef.current = drawerKey || 'open';

      const resolvedWidth = getSavedDrawerWidth(drawerKey, width || size || 'md');
      setDrawerWidth(resolvedWidth);

      if (drawerKey && syncUrl) {
        updateUrlParams((params) => {
          params.set('drawer', drawerKey);
        });
      }

      setRightSidebarConfig((prev) => ({
        title: title || 'Action Panel',
        content: content || null,
        size: size || 'md',
        width: resolvedWidth,
        drawerKey: drawerKey || null,
        onClose: onClose || undefined,
        ownerId: ownerId || null,
        syncUrl,
        _renderKey:
          prev && drawerKey && prev.drawerKey === drawerKey && prev._renderKey
            ? prev._renderKey
            : `${drawerKey || 'panel'}-${Date.now()}`,
        ...restConfig,
      }));
    },
    [setDrawerWidth, closeRightSidebar]
  );

  const openDrawer = useCallback(
    (
      drawerKeyOrConfig: string | DrawerConfig,
      queryParams: Record<string, any> = {},
      options: { syncUrl?: boolean } = {}
    ) => {
      if (!drawerKeyOrConfig) return;

      if (typeof drawerKeyOrConfig === 'object' && drawerKeyOrConfig !== null) {
        openRightSidebar(drawerKeyOrConfig);
        return;
      }

      const drawerKey = drawerKeyOrConfig as string;
      const syncUrl = options?.syncUrl !== undefined ? options.syncUrl : true;

      if (syncUrl) {
        pushUrlParams(
          (params) => {
            const drawerParamKeys = [
              'id',
              'mode',
              'tokenId',
              'studentId',
              'bookId',
              'bookName',
              'subjectName',
              'lessonTitle',
              'startUnit',
              'endUnit',
              'slotId',
              'scope',
              'status',
              'classId',
              'fromCenter',
              'category',
              'eventId',
              'date',
              'isBulk',
              'bulk',
              'studentIds',
              'ids',
              'selectedIds',
            ];
            drawerParamKeys.forEach((k) => params.delete(k));

            params.set('drawer', drawerKey);
            Object.entries(queryParams).forEach(([k, v]) => {
              if (v !== undefined && v !== null && v !== '') {
                if (typeof v !== 'object' && typeof v !== 'function') {
                  params.set(k, String(v));
                } else if (Array.isArray(v) && v.every((x) => typeof x === 'string' || typeof x === 'number')) {
                  params.set(k, v.join(','));
                }
              } else {
                params.delete(k);
              }
            });
          },
          { sprDrawer: drawerKey }
        );
      }

      const renderer = drawerRegistry.get(drawerKey);
      if (renderer) {
        const currentParams = getUrlParams();
        const paramsToPass = createEnrichedDrawerParams(currentParams, queryParams);
        const config = renderer(paramsToPass);
        if (config) {
          openRightSidebar({
            ...config,
            drawerKey,
            syncUrl,
          });
        }
      }
    },
    [openRightSidebar]
  );

  const closeDrawer = useCallback(() => {
    closeRightSidebar(false);
  }, [closeRightSidebar]);

  useEffect(() => {
    const handlePopState = () => {
      const currentDrawer = getUrlParams().get('drawer');
      if (!currentDrawer && configRef.current) {
        closeRightSidebar(true);
      } else if (currentDrawer && drawerRegistry.has(currentDrawer)) {
        const renderer = drawerRegistry.get(currentDrawer);
        if (renderer) {
          const config = renderer(createEnrichedDrawerParams(getUrlParams()));
          if (config) {
            openRightSidebar({
              ...config,
              drawerKey: currentDrawer,
            });
          }
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [closeRightSidebar, openRightSidebar]);

  const isRightSidebarOpen = Boolean(rightSidebarConfig);

  const contextValue = React.useMemo<RightSidebarContextValue>(
    () => ({
      isRightSidebarOpen,
      rightSidebarConfig,
      drawerWidth,
      setDrawerWidth,
      openRightSidebar,
      closeRightSidebar,
      openDrawer,
      closeDrawer,
    }),
    [
      isRightSidebarOpen,
      rightSidebarConfig,
      drawerWidth,
      setDrawerWidth,
      openRightSidebar,
      closeRightSidebar,
      openDrawer,
      closeDrawer,
    ]
  );

  return <RightSidebarContext.Provider value={contextValue}>{children}</RightSidebarContext.Provider>;
}

export function useRightSidebar(): RightSidebarContextValue {
  const context = useContext(RightSidebarContext);
  if (!context) {
    return {
      isRightSidebarOpen: false,
      rightSidebarConfig: null,
      drawerWidth: 560,
      setDrawerWidth: () => {},
      openRightSidebar: () => {},
      closeRightSidebar: () => {},
      openDrawer: () => {},
      closeDrawer: () => {},
    };
  }
  return context;
}

export function useScopedRightSidebar() {
  const { openRightSidebar, closeRightSidebar, isRightSidebarOpen, ...rest } = useRightSidebar();
  const isOwnerRef = useRef<boolean>(false);

  const openScopedRightSidebar = useCallback(
    (config: DrawerConfig) => {
      isOwnerRef.current = true;
      openRightSidebar({
        ...config,
        onClose: () => {
          isOwnerRef.current = false;
          if (config.onClose) config.onClose();
        },
      });
    },
    [openRightSidebar]
  );

  const closeScopedRightSidebar = useCallback(() => {
    isOwnerRef.current = false;
    closeRightSidebar();
  }, [closeRightSidebar]);

  useEffect(() => {
    return () => {
      if (isOwnerRef.current) {
        closeRightSidebar();
      }
    };
  }, [closeRightSidebar]);

  return {
    ...rest,
    isRightSidebarOpen,
    openRightSidebar: openScopedRightSidebar,
    closeRightSidebar: closeScopedRightSidebar,
  };
}

export function useDrawerRegistration<TParams = any>(
  drawerKey: string,
  rendererFn: DrawerRendererFn<TParams>,
  dependencies: React.DependencyList = []
): void {
  const { openRightSidebar } = useRightSidebar();
  const rendererRef = useRef<DrawerRendererFn>(rendererFn);
  rendererRef.current = rendererFn;
  const initialCheckedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!drawerKey) return;

    drawerRegistry.set(drawerKey, (params) => {
      if (rendererRef.current) {
        return rendererRef.current(params);
      }
      return null;
    });

    if (!initialCheckedRef.current) {
      initialCheckedRef.current = true;
      const currentParams = getUrlParams();
      const requestedDrawer = currentParams.get('drawer');
      if (requestedDrawer === drawerKey) {
        const config = rendererRef.current(createEnrichedDrawerParams(currentParams));
        if (config) {
          openRightSidebar({
            ...config,
            drawerKey,
          });
        }
      }
    }

    return () => {
      drawerRegistry.delete(drawerKey);
    };
  }, [drawerKey, openRightSidebar]);

  const isUpdatingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!drawerKey) return;
    if (activeDrawerRef.current !== drawerKey) return;
    if (isUpdatingRef.current) return;
    const currentParams = getUrlParams();
    if (currentParams.get('drawer') !== drawerKey) return;

    const config = rendererRef.current ? rendererRef.current(createEnrichedDrawerParams(currentParams)) : null;
    if (config) {
      isUpdatingRef.current = true;
      try {
        openRightSidebar({
          ...config,
          drawerKey,
        });
      } finally {
        queueMicrotask(() => {
          isUpdatingRef.current = false;
        });
      }
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);
}
