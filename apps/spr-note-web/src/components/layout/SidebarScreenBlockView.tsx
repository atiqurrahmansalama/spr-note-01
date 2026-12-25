import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CloseIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
  SearchIcon,
  RefreshIcon,
} from "../ui/Icons";
import IconButton from "../ui/IconButton";
import NavigationBackButton from "../ui/NavigationBackButton";
import InlineGlobalSearch from "./InlineGlobalSearch";
import { triggerGlobalRefresh } from "../../hooks/useGlobalRefresh";
import { useRightSidebar } from "../../context/RightSidebarContext";
import { useToast } from "../../context/ToastContext";
import { useTranslation } from "../../i18n";
import { useFont } from "../../context/useFont";

export interface SidebarScreenBlockViewProps {
  title?: React.ReactNode;
  category?: string;
  subCategory?: string;
  breadcrumbs?: (string | React.ReactNode)[];
  onClose?: () => void;
  onBack?: () => void;
  children?: React.ReactNode;
  dockPosition?: "left" | "right";
  onToggleDock?: () => void;
  isDockDisabled?: boolean;
  dockDisabledReason?: string;
}

/**
 * Enterprise Center / Dockable View Container
 * Renders consistent header navigation, localized breadcrumbs, dock toggle, and soft-hover close button.
 */
export default function SidebarScreenBlockView({ 
  title, 
  category = "Navigation",
  subCategory,
  breadcrumbs,
  onClose, 
  onBack,
  children, 
  dockPosition = "left", 
  onToggleDock,
  isDockDisabled = false,
  dockDisabledReason,
}: SidebarScreenBlockViewProps) {
  const navigate = useNavigate();
  const { t } = useTranslation("navigation");
  const { showToast } = useToast();
  const { isRightSidebarOpen, closeRightSidebar } = useRightSidebar();
  const { activeFont, fontRevision } = useFont();
  const shouldDisableDock = isDockDisabled || isRightSidebarOpen;
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Only register the global Ctrl+K shortcut on the primary left/main view bar
  useEffect(() => {
    if (dockPosition === "right") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dockPosition]);

  const handleGlobalRefresh = () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    triggerGlobalRefresh();
    showToast(t("headerGlobalRefreshDone", "View refreshed"), "success");
    window.setTimeout(() => setIsRefreshing(false), 600);
  };

  const translateRouteLabel = useCallback(
    (label: React.ReactNode): React.ReactNode => {
      if (typeof label !== "string") return label;
      const trimmed = label.trim();
      if (!trimmed) return label;
      return t(`routeLabels.${trimmed}`, trimmed);
    },
    [t]
  );

  const effectiveDockDisabledReason =
    dockDisabledReason ||
    t("topNavDockDisabled", "Right sidebar dock is disabled while an active action panel is open");

  const resolvedCategory = category
    ? translateRouteLabel(category)
    : t("topNavDefaultCategory", "Navigation");

  const handleBackNavigation = () => {
    // If a drawer/right sidebar is currently active, back navigation dismisses the drawer first
    if (isRightSidebarOpen) {
      closeRightSidebar();
      return;
    }
    if (onBack) {
      onBack();
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div
      data-font-rev={fontRevision}
      style={{ fontFamily: activeFont.css }}
      className={`w-full h-full theme-bg-app flex flex-col overflow-hidden relative @container min-w-0 ${
      dockPosition === "right" ? "z-50 border-l theme-border shadow-2xl" : ""
    }`}>
      {/* Header Bar with Back Button, Localized Breadcrumbs, and Inline Global Search */}
      <div className="bg-[var(--bg-app)]/85 backdrop-blur-md border-0 px-3 @sm:px-5 py-2 @sm:py-2.5 flex justify-between items-center shrink-0 gap-2 h-[48px] @sm:h-[52px] relative z-40">
        <div className="flex items-center gap-2 @sm:gap-3 min-w-0 flex-1">
          {/* Universal Back Navigation Button with Long-Press History Mechanism */}
          <NavigationBackButton
            onBack={handleBackNavigation}
            title={t("topNavBackTooltip", "Go back to previous page (Press & hold for history)")}
            ariaLabel={t("topNavBackAria", "Go back to previous page")}
          />

          {isSearchOpen && dockPosition !== "right" ? (
            <InlineGlobalSearch
              isOpen={isSearchOpen}
              onClose={() => setIsSearchOpen(false)}
            />
          ) : (
            /* Module Category & View Title Breadcrumbs */
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              {Array.isArray(breadcrumbs) && breadcrumbs.length > 0 ? (
                breadcrumbs.map((crumb, idx) => (
                  <span
                    key={idx}
                    className="hidden sm:inline-block text-[10px] @sm:text-[11px] font-medium tracking-wide theme-text-secondary shrink-0"
                  >
                    {translateRouteLabel(crumb)} /
                  </span>
                ))
              ) : (
                <>
                  {category && category.trim() !== '' && category.toLowerCase() !== String(title || '').toLowerCase() && (
                    <span className="hidden sm:inline-block text-[10px] @sm:text-[11px] font-medium tracking-wide theme-text-secondary shrink-0">
                      {resolvedCategory} /
                    </span>
                  )}
                  {subCategory && (
                    <span className="hidden sm:inline-block text-[10px] @sm:text-[11px] font-medium tracking-wide theme-text-secondary shrink-0">
                      {translateRouteLabel(subCategory)} /
                    </span>
                  )}
                </>
              )}
              <span className="text-xs @sm:text-sm font-bold theme-text-primary truncate">
                {translateRouteLabel(title)}
              </span>
            </div>
          )}
        </div>

        <div className={`${isSearchOpen ? "hidden @sm:flex" : "flex"} items-center gap-1.5 shrink-0`}>
          {/* Global Command Search Trigger (Ctrl+K) */}
          {!isSearchOpen && (
            <IconButton
              icon={SearchIcon}
              size="sm"
              variant="ghost"
              onClick={() => setIsSearchOpen(true)}
              title={t("headerGlobalSearch", "Search & Quick Jump (Ctrl+K)")}
              ariaLabel={t("headerGlobalSearchAria", "Open global search")}
            />
          )}

          {/* Global Scoped Refresh Button */}
          <IconButton
            icon={RefreshIcon}
            size="sm"
            variant="ghost"
            onClick={handleGlobalRefresh}
            title={t("headerGlobalRefresh", "Refresh current view")}
            ariaLabel={t("headerGlobalRefresh", "Refresh current view")}
            className={isRefreshing ? "[&_svg]:animate-spin theme-accent" : ""}
          />

          {/* Dock Position Switch Button */}
          {onToggleDock && (
            <div className="hidden md:block">
              <IconButton
                icon={dockPosition === "right" ? ChevronDoubleLeftIcon : ChevronDoubleRightIcon}
                size="sm"
                variant="ghost"
                disabled={shouldDisableDock}
                onClick={shouldDisableDock ? undefined : onToggleDock}
                title={
                  shouldDisableDock
                    ? effectiveDockDisabledReason
                    : dockPosition === "right"
                    ? t("topNavDockLeft", "Dock Panel to Left Main Area")
                    : t("topNavDockRight", "Dock Panel to Right Sidebar")
                }
                ariaLabel={t("topNavToggleDockAria", "Toggle Panel Dock Position")}
              />
            </div>
          )}

          {/* Close Button with subtle, light red hover */}
          {onClose && (
            <IconButton
              icon={CloseIcon}
              size="sm"
              variant="ghost"
              onClick={onClose}
              title={t("topNavCloseView", "Close View")}
              ariaLabel={t("topNavCloseView", "Close View")}
              className="hover:!text-rose-400 dark:hover:!text-rose-400/90 hover:!bg-rose-500/[0.08] active:!bg-rose-500/[0.14]"
            />
          )}
        </div>
      </div>

      <div className="sidebar-screen-container flex-1 overflow-y-auto overflow-x-hidden px-0.5 py-1 @sm:p-2 @md:p-3 @lg:p-4 pb-16 @sm:pb-20 @md:pb-24 w-full min-w-0 flex flex-col no-scrollbar">
        <div className="w-full max-w-full min-w-0 h-full flex flex-col flex-1 min-h-0">
          {children}
        </div>
      </div>
    </div>
  );
}
