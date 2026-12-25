import React, { useState, useEffect, useRef, useCallback, useMemo, Suspense } from "react";
import { useLocation, useNavigate, Outlet } from "react-router-dom";
import { WorkspaceRouteSkeleton } from "../ui/ModuleSkeletons";
import { calendarSettings, sidebarSettings } from "../../utils/localStore";
import Sidebar from "./SidebarContainer";
import SidebarScreenBlockView from "./SidebarScreenBlockView";
import RightSidebarPanel from "../ui/RightSidebarPanel";
import PanelResizer from "../ui/PanelResizer";
import { useRightSidebar, useDrawerRegistration } from "../../context/RightSidebarContext";
import { useTenant } from "../../context/TenantContext";
import { NotificationCenterDrawer, NotificationDetailDrawer } from "@/modules/notifications";
import { useAcademicSession } from "../../context/AcademicSessionContext";
import { useToast } from "../../context/ToastContext";
import { useTheme } from "../../context/useTheme";
import { useAuth } from "../../context/AuthContext";
import { ShieldCheckIcon } from "../ui/Icons";
import { QuickAccessDock } from "../common";
import { setLastActiveRoute, getRouteHistoryStack } from "../../utils/navigationHistory";
import { quickDeskStore } from "../../modules/dashboard/components/widgets/executive-kpi/quickDeskStore";
import AppHeader from "./AppHeader";
import { ROUTE_TITLE_MAP, resolveRouteMeta, type RouteMeta } from "./routeMeta";
import {
  useAppKeyboardShortcuts,
  useMobileEdgeSwipe,
  useDrawerResizing,
  useAppSyncAndAuth,
} from "./hooks";
import {
  useVersionControl,
  ReleaseNotesDrawer,
  ForceUpdateModal,
} from "../../modules/version-control";
import { GlobalApprovalReviewDrawer } from "../../modules/approvals";

// Re-export ROUTE_TITLE_MAP and RouteMeta for complete backward compatibility
export { ROUTE_TITLE_MAP, resolveRouteMeta, type RouteMeta };

/**
 * SPR Note — Enterprise Main Application Layout (TypeScript)
 * Decomposed architecture orchestrating top navigation, dynamic collapsible sidebar,
 * centered screen view blocks, resizable dockable action panels, and mobile drawers.
 */
export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const themeContext = useTheme();
  const { logout } = useAuth();
  const { showToast } = useToast();
  const { currentInstitution, activeTenantId } = useTenant();
  const { activeBranch, activeYear } = useAcademicSession();

  const {
    isRightSidebarOpen,
    rightSidebarConfig,
    closeRightSidebar,
    closeDrawer,
    openDrawer,
    drawerWidth,
    setDrawerWidth,
  } = useRightSidebar();

  // Version Control Handshake & State
  const {
    hasUpdate,
    isForceUpdate,
    latestRelease,
    currentVersion,
    loading: checkingVersion,
    triggerWebReload,
  } = useVersionControl({ autoCheck: true });

  // Global Drawer Registration: Release Notes
  useDrawerRegistration('release_notes', () => {
    return {
      title: 'Release Notes',
      category: 'System Release',
      size: 'md',
      content: (
        <ReleaseNotesDrawer
          release={latestRelease}
          currentVersion={currentVersion}
          onClose={closeDrawer || closeRightSidebar}
          onReloadAndUpdate={triggerWebReload}
        />
      ),
    };
  });

  // Global Drawer Registration: Notification Center (Master List)
  useDrawerRegistration('notifications', (params) => {
    const notifId = params.get('id');
    if (notifId) {
      return {
        title: 'Notification Detail',
        category: 'Notifications',
        size: 'md',
        onBack: () => openDrawer('notifications'),
        content: (
          <NotificationDetailDrawer
            key={`notification_detail_${notifId}`}
            notificationId={notifId}
            initialNotification={(params as any).initialNotification || null}
            onBackToList={() => openDrawer('notifications')}
            onClose={closeDrawer || closeRightSidebar}
          />
        ),
      };
    }
    return {
      title: 'Notifications',
      category: 'System Alerts',
      size: 'md',
      content: (
        <NotificationCenterDrawer
          key="notifications_center_list"
          onClose={closeDrawer || closeRightSidebar}
        />
      ),
    };
  });

  // Global Drawer Registration: Notification Detail (Dedicated File & Drawer)
  useDrawerRegistration('notification_detail', (params) => {
    const notifId = params.get('id');
    return {
      title: 'Notification Detail',
      category: 'Notifications',
      size: 'md',
      onBack: () => openDrawer('notifications'),
      content: (
        <NotificationDetailDrawer
          key={`notification_detail_${notifId || 'active'}`}
          notificationId={notifId}
          initialNotification={(params as any).initialNotification || null}
          onBackToList={() => openDrawer('notifications')}
          onClose={closeDrawer || closeRightSidebar}
        />
      ),
    };
  });

  // Global Drawer Registration: Unified Approval Review & Decision
  useDrawerRegistration('approval-review', (params) => {
    const reqId = params.get('id');
    const trackingCode = params.get('trackingCode');
    return {
      title: trackingCode ? `Review Request — ${trackingCode}` : 'Review Approval Request',
      category: 'Approvals',
      size: 'md',
      content: (
        <GlobalApprovalReviewDrawer
          key={`global_approval_review_${reqId || 'active'}`}
          requestId={reqId || undefined}
          onClose={closeDrawer || closeRightSidebar}
        />
      ),
    };
  });

  // Sidebar Open State & Display Mode
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    try {
      const isMob = typeof window !== "undefined" && window.innerWidth < 768;
      if (isMob) return false;
      const saved = localStorage.getItem("spr_sidebar_is_open");
      if (saved !== null) return saved === "true";
      const mode = sidebarSettings.getMode();
      return mode === "inline" || mode === "collapsed";
    } catch {
      return true;
    }
  });

  const [sidebarMode, setSidebarMode] = useState<string>(() => {
    try {
      return sidebarSettings.getMode() || "inline";
    } catch {
      return "inline";
    }
  });

  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Layout Resizing Hook (Drawer & Right Panel)
  const {
    isDrawerResizing,
    isResizing,
    drawerContainerRef,
    startDrawerResizing,
    handleDrawerResizerDoubleClick,
  } = useDrawerResizing({
    drawerWidth: drawerWidth || 580,
    setDrawerWidth,
    rightSidebarConfig,
  });

  // Mobile View Detection & Viewport Synchronization
  const [isMobile, setIsMobile] = useState<boolean>(
    typeof window !== "undefined" && window.innerWidth < 768
  );
  const wasMobileRef = useRef<boolean>(
    typeof window !== "undefined" && window.innerWidth < 768
  );

  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      const wasMobile = wasMobileRef.current;
      wasMobileRef.current = mobile;
      setIsMobile(mobile);

      if (mobile) {
        setIsSidebarOpen(false);
        setSidebarMode("overlay");
      } else if (wasMobile && !mobile) {
        try {
          const savedOpen = localStorage.getItem("spr_sidebar_is_open");
          const shouldBeOpen = savedOpen !== null ? savedOpen === "true" : true;
          setIsSidebarOpen(shouldBeOpen);

          const savedMode = sidebarSettings.getMode() || "inline";
          setSidebarMode(savedMode === "overlay" ? "inline" : savedMode);
        } catch {
          setIsSidebarOpen(true);
          setSidebarMode("inline");
        }
      }
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Background Sync, Activity Tracker & Auth Lifecycle Hook
  const { user, avatarChar } = useAppSyncAndAuth({
    activeTenantId,
    showToast,
  });

  // Mobile Touch Edge-Swipe Hook
  useMobileEdgeSwipe({
    isSidebarOpen,
    setIsSidebarOpen,
  });

  // Universal App Keyboard Shortcuts Hook
  useAppKeyboardShortcuts({
    themeContext,
    isSidebarOpen,
    setIsSidebarOpen,
    isProfileOpen,
    setIsProfileOpen,
  });

  // ── Persistent Route Tracking Across App Restarts & Quick Desk Recents ──
  useEffect(() => {
    if (location.pathname) {
      setLastActiveRoute(location.pathname + location.search);
      const meta = resolveRouteMeta(location.pathname, location.search);
      if (meta && !meta.isDashboard) {
        quickDeskStore.recordVisitedPage(activeTenantId, {
          path: location.pathname + (location.search || ''),
          title: meta.title,
          category: meta.category,
          subCategory: meta.subCategory,
        });
      }
    }
  }, [location.pathname, location.search, activeTenantId]);

  // Close right sidebar drawer when navigating away unless requested by the new route
  const prevPathnameRef = useRef(location.pathname);
  useEffect(() => {
    if (prevPathnameRef.current !== location.pathname) {
      prevPathnameRef.current = location.pathname;
      const searchParams = new URLSearchParams(location.search);
      if (!searchParams.get("drawer") && isRightSidebarOpen) {
        closeRightSidebar();
      }
    }
  }, [location.pathname, location.search, isRightSidebarOpen, closeRightSidebar]);

  // Calendar settings synchronization
  const [timeZone, setTimeZone] = useState(() => calendarSettings.getTimezone());
  const [dateFormat, setDateFormat] = useState(() => calendarSettings.getDateFormat());

  useEffect(() => {
    const handleSettingsUpdate = () => {
      setTimeZone(calendarSettings.getTimezone());
      setDateFormat(calendarSettings.getDateFormat());
    };
    window.addEventListener("spr_calendar_settings_updated", handleSettingsUpdate);
    window.addEventListener("storage", handleSettingsUpdate);
    return () => {
      window.removeEventListener("spr_calendar_settings_updated", handleSettingsUpdate);
      window.removeEventListener("storage", handleSettingsUpdate);
    };
  }, []);

  // Programmatic navigation & Demo Read-Only feedback listeners
  useEffect(() => {
    const handleNavDashboard = () => navigate("/dashboard");
    const handleDemoReadonlyBlocked = (e: Event) => {
      const customEv = e as CustomEvent<{ message?: string }>;
      showToast(
        customEv?.detail?.message || "Demo sandbox mode is read-only. Changes cannot be saved.",
        "info"
      );
    };
    window.addEventListener("spr_navigate_dashboard", handleNavDashboard);
    window.addEventListener("spr_demo_readonly_blocked", handleDemoReadonlyBlocked);
    return () => {
      window.removeEventListener("spr_navigate_dashboard", handleNavDashboard);
      window.removeEventListener("spr_demo_readonly_blocked", handleDemoReadonlyBlocked);
    };
  }, [navigate, showToast]);

  // Memoized Outlet Context to prevent cascading re-renders across child routes
  const outletContext = useMemo(
    () => ({ timeZone, setTimeZone, dateFormat, setDateFormat }),
    [timeZone, dateFormat]
  );

  // Route Meta Resolution
  const currentPath = location.pathname;
  const isDashboardRoute = currentPath === "/" || currentPath.startsWith("/dashboard");
  const showRoutePanel = !isDashboardRoute;
  const routeMeta = resolveRouteMeta(currentPath, location.search);

  const handleToggleMenu = () => {
    if (isMobile) {
      setIsSidebarOpen((prev) => !prev);
      setSidebarMode("overlay");
    } else {
      if (!isSidebarOpen) {
        setIsSidebarOpen(true);
        setSidebarMode("inline");
        sidebarSettings.saveMode("inline");
        try { localStorage.setItem("spr_sidebar_is_open", "true"); } catch {}
      } else if (sidebarMode === "inline") {
        setSidebarMode("collapsed");
        sidebarSettings.saveMode("collapsed");
        try { localStorage.setItem("spr_sidebar_is_open", "true"); } catch {}
      } else if (sidebarMode === "collapsed") {
        setIsSidebarOpen(false);
        setSidebarMode("overlay");
        sidebarSettings.saveMode("overlay");
        try { localStorage.setItem("spr_sidebar_is_open", "false"); } catch {}
      } else {
        setIsSidebarOpen(true);
        setSidebarMode("inline");
        sidebarSettings.saveMode("inline");
        try { localStorage.setItem("spr_sidebar_is_open", "true"); } catch {}
      }
    }
  };

  const handleCloseSidebar = useCallback(() => {
    setIsSidebarOpen(false);
    if (!isMobile) {
      try { localStorage.setItem("spr_sidebar_is_open", "false"); } catch {}
    }
  }, [isMobile]);

  const handleBlockViewBack = () => {
    // If a drawer/right sidebar is currently active, back navigation dismisses the drawer first
    if (isRightSidebarOpen) {
      closeRightSidebar();
      return;
    }

    const path = window.location.pathname;
    const search = new URLSearchParams(window.location.search);

    const isSuperAdminSettingsSubPath = path.startsWith("/super-admin-settings/");
    const isSuperAdminSettingsQuery =
      path === "/super-admin-settings" &&
      Boolean(search.get("tab") || search.get("section"));

    if (isMobile && (isSuperAdminSettingsSubPath || isSuperAdminSettingsQuery)) {
      navigate("/super-admin-settings", { replace: true });
      return;
    }

    // 1. If on mobile (<768px) and inside any sub-section or content tab of Institution Settings, return to the main settings menu first
    const isInstitutionSettingsSubPath =
      path.startsWith("/institution-settings/") ||
      path.startsWith("/admin-tools/") ||
      path.startsWith("/developer-tools/") ||
      path.startsWith("/sp-management/");
    const isInstitutionSettingsQuery =
      (path === "/institution-settings" ||
        path === "/admin-tools" ||
        path === "/developer-tools" ||
        path === "/sp-management") &&
      Boolean(search.get("tab") || search.get("section"));

    if (isMobile && (isInstitutionSettingsSubPath || isInstitutionSettingsQuery)) {
      navigate("/institution-settings", { replace: true });
      return;
    }

    // 2. If on mobile (<768px) and inside any sub-section or content tab of Preferences, return to the main preferences menu first
    const isPreferencesSubPath =
      path.startsWith("/preferences/") ||
      path.startsWith("/personalize/");
    const isPreferencesQuery =
      (path === "/preferences" || path === "/personalize") &&
      Boolean(search.get("tab") || search.get("section"));

    if (isMobile && (isPreferencesSubPath || isPreferencesQuery)) {
      navigate("/preferences", { replace: true });
      return;
    }

    // 3. For Institution Settings & Preferences on Desktop (or on Mobile when already on the root menu),
    // safely navigate back to the previous application module / page
    const isSettingsDomain =
      path.startsWith("/institution-settings") ||
      path.startsWith("/super-admin-settings") ||
      path.startsWith("/admin-tools") ||
      path.startsWith("/developer-tools") ||
      path.startsWith("/sp-management") ||
      path.startsWith("/preferences") ||
      path.startsWith("/personalize");

    if (isSettingsDomain) {
      // Find the most recent non-settings route from the session history stack
      const stack = getRouteHistoryStack();
      const prevAppRoute = stack.find((item) => {
        if (!item || !item.path) return false;
        const p = item.path.split("?")[0];
        return (
          !p.startsWith("/institution-settings") &&
          !p.startsWith("/super-admin-settings") &&
          !p.startsWith("/admin-tools") &&
          !p.startsWith("/developer-tools") &&
          !p.startsWith("/sp-management") &&
          !p.startsWith("/preferences") &&
          !p.startsWith("/personalize") &&
          p !== path
        );
      });

      if (prevAppRoute && prevAppRoute.path) {
        navigate(prevAppRoute.path);
        return;
      }

      if (typeof window !== "undefined" && window.history.length > 1) {
        navigate(-1);
        return;
      }

      navigate("/dashboard");
      return;
    }

    // 4. If on direct standalone classroom settings routes, navigate back to Institution Settings
    if (
      path === "/classroom-date-timezone" ||
      path === "/classroom-timezone" ||
      path === "/classroom-report-format" ||
      path === "/classroom-config" ||
      path === "/classroom-settings" ||
      path === "/classroom-teacher-tag" ||
      path === "/classroom-date-format" ||
      path === "/copy-report" ||
      path === "/report-settings" ||
      path === "/report-sessions" ||
      path === "/study-sessions" ||
      path === "/sessions-comments"
    ) {
      if (typeof window !== "undefined" && window.history.length > 1) {
        navigate(-1);
      } else {
        navigate("/institution-settings");
      }
      return;
    }

    // 5. Default standard back navigation with fallback to /dashboard
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden theme-bg-app theme-text-primary">
      {/* Global Top Navigation Bar */}
      <AppHeader
        onToggleMenu={handleToggleMenu}
        user={user}
        avatarChar={avatarChar}
        currentInstitution={currentInstitution}
        activeBranch={activeBranch}
        activeYear={activeYear}
        versionControl={{
          currentVersion,
          hasUpdate,
          isChecking: checkingVersion,
          onClick: () => openDrawer('release_notes'),
        }}
      />

      {/* Global Demo Sandbox Read-Only Banner */}
      {Boolean((user as any)?.is_demo_readonly) && (
        <div className="@container shrink-0 px-3 @[640px]:px-6 py-2 theme-bg-accent-soft flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheckIcon className="w-4 h-4 theme-accent shrink-0" />
            <span className="font-semibold theme-accent truncate">
              Demo Sandbox Mode (Read-Only)
            </span>
            <span className="hidden @[580px]:inline theme-text-secondary truncate">
              Showcase data only — edits and deletions are disabled.
            </span>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout?.();
              navigate("/login", { replace: true });
            }}
            className="px-3 py-1 rounded-xl theme-bg-surface theme-text-primary hover:theme-bg-elevated text-[11px] font-semibold border-0 shadow-2xs transition cursor-pointer shrink-0"
          >
            Exit Demo
          </button>
        </div>
      )}

      {/* Main Content Body */}
      <div className="flex flex-1 h-full overflow-hidden relative min-w-0">
        {/* Left Sidebar Navigation */}
        <Sidebar 
          isOpen={isSidebarOpen}
          onClose={handleCloseSidebar}
          activePath={currentPath}
          sidebarMode={sidebarMode}
          setSidebarMode={setSidebarMode}
          isProfileOpen={isProfileOpen}
          setIsProfileOpen={setIsProfileOpen}
        />

        {/* Center / Dashboard Main Content Area */}
        {isDashboardRoute && (
          <div className="flex-1 h-full overflow-hidden relative min-w-0">
            <main className="workspace-scroll-container w-full h-full overflow-y-auto overflow-x-hidden min-w-0">
              <Suspense fallback={<WorkspaceRouteSkeleton />}>
                <Outlet context={outletContext} />
              </Suspense>
            </main>
          </div>
        )}

        {/* Route Content Panel */}
        {showRoutePanel && (
          <div className="flex-1 h-full overflow-hidden relative min-w-0">
            <div className="w-full h-full flex-1 overflow-hidden min-w-0">
              <SidebarScreenBlockView
                title={routeMeta.title}
                category={routeMeta.category || "General"}
                subCategory={routeMeta.subCategory}
                breadcrumbs={routeMeta.breadcrumbs}
                onBack={handleBlockViewBack}
                onClose={() => {
                  closeRightSidebar();
                  navigate("/dashboard");
                }}
                dockPosition="left"
              >
                <Suspense fallback={<WorkspaceRouteSkeleton />}>
                  <Outlet context={outletContext} />
                </Suspense>
              </SidebarScreenBlockView>
            </div>
          </div>
        )}

        {/* Secondary Right Sidebar / Slide-Over Panel (Opened by Sub-Views / Forms) */}
        {isRightSidebarOpen && (
          isMobile ? (
            /* Mobile Slide-Over Overlay (< 768px): 100% full-width slide-over drawer */
            <div className="fixed inset-0 z-[999] overflow-hidden flex justify-end">
              {/* Backdrop */}
              <div 
                className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-xs transition-opacity duration-300 animate-fade-in cursor-pointer"
                onClick={() => closeRightSidebar()}
                aria-hidden="true"
              />

              {/* Slide-over Drawer Panel (100% full width on mobile/small screens) */}
              <div 
                className="w-full max-w-full h-full z-10 theme-bg-app shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out animate-slide-in-right relative min-w-0"
                role="dialog"
                aria-modal="true"
              >
                <div className="w-full h-full flex-1 overflow-hidden min-w-0">
                  <RightSidebarPanel
                    key={rightSidebarConfig?._renderKey || rightSidebarConfig?.drawerKey || 'panel-mobile'}
                    title={rightSidebarConfig?.title || "Action Panel"}
                    subtitle={rightSidebarConfig?.subtitle}
                    category={rightSidebarConfig?.category || "Action Panel"}
                    size={rightSidebarConfig?.size || "md"}
                    width={undefined}
                    onClose={() => closeRightSidebar(false)}
                    onBack={rightSidebarConfig?.onBack}
                    headerRight={rightSidebarConfig?.headerRight}
                    footer={rightSidebarConfig?.footer}
                    formId={rightSidebarConfig?.formId}
                    onSave={rightSidebarConfig?.onSave}
                    onCancel={rightSidebarConfig?.onCancel}
                    saveLabel={rightSidebarConfig?.saveLabel || "SAVE"}
                    cancelLabel={rightSidebarConfig?.cancelLabel || "Cancel"}
                    isSubmitting={rightSidebarConfig?.isSubmitting}
                    isSaveDisabled={rightSidebarConfig?.isSaveDisabled}
                  >
                    {rightSidebarConfig?.content}
                  </RightSidebarPanel>
                </div>
              </div>
            </div>
          ) : (
            /* Desktop Docked Sidebar (>= 768px) */
            <div 
              ref={drawerContainerRef}
              className="h-full shrink-0 z-50 shadow-2xl relative border-l theme-border flex theme-bg-app min-w-0"
              style={{
                width: isDrawerResizing ? undefined : `${drawerWidth || 580}px`,
                maxWidth: 'min(1280px, calc(100vw - 360px))',
                minWidth: '360px',
                transition: isDrawerResizing ? "none" : "width 0.15s ease-out"
              }}
            >
              <PanelResizer
                onStartResize={startDrawerResizing}
                onResetResize={handleDrawerResizerDoubleClick}
                isResizing={isDrawerResizing}
                position="left"
              />
              <div className="w-full h-full flex-1 overflow-hidden">
                <RightSidebarPanel
                  key={rightSidebarConfig?.drawerKey || 'panel-desktop'}
                  title={rightSidebarConfig?.title || "Action Panel"}
                  subtitle={rightSidebarConfig?.subtitle}
                  category={rightSidebarConfig?.category || "Action Panel"}
                  size={rightSidebarConfig?.size || "md"}
                  width={drawerWidth}
                  onClose={() => closeRightSidebar(false)}
                  onBack={rightSidebarConfig?.onBack}
                  headerRight={rightSidebarConfig?.headerRight}
                  footer={rightSidebarConfig?.footer}
                  formId={rightSidebarConfig?.formId}
                  onSave={rightSidebarConfig?.onSave}
                  onCancel={rightSidebarConfig?.onCancel}
                  saveLabel={rightSidebarConfig?.saveLabel || "SAVE"}
                  cancelLabel={rightSidebarConfig?.cancelLabel || "Cancel"}
                  isSubmitting={rightSidebarConfig?.isSubmitting}
                  isSaveDisabled={rightSidebarConfig?.isSaveDisabled}
                >
                  {rightSidebarConfig?.content}
                </RightSidebarPanel>
              </div>
            </div>
          )
        )}
      </div>

      {/* Active Global Drag Overlay to ensure uninterrupted smooth resizing */}
      {(isDrawerResizing || isResizing) && (
        <div 
          className="fixed inset-0 z-[99999] select-none bg-transparent cursor-ew-resize pointer-events-auto"
          style={{ cursor: 'ew-resize' }}
        />
      )}

      {/* High-Priority Security Gating Modal for Outdated Client Versions */}
      <ForceUpdateModal
        isOpen={isForceUpdate}
        currentVersion={currentVersion}
        latestRelease={latestRelease}
        onReloadAndUpdate={triggerWebReload}
      />

      {/* Screen-Edge Floating Quick Access & History Dock */}
      <QuickAccessDock />
    </div>
  );
}
