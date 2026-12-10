import React, { useState, useEffect, useRef, useMemo } from "react";
import PageHeader from "../ui/PageHeader";
import { ArrowLeftIcon } from "../ui/Icons";
import CustomInput from "../ui/custom-input";
import SettingsMenuList, { type SettingsMenuGroup, type SettingsMenuItem } from "./SettingsMenuList";

export interface SettingsSectionItem {
  id: string;
  group?: string;
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tag?: string;
  badge?: string | number;
  superAdminOnly?: boolean;
  adminOnly?: boolean;
  [key: string]: any;
}

export interface SettingsSplitLayoutProps {
  sections?: SettingsSectionItem[];
  activeSection?: string | null;
  onSectionChange?: (sectionId: string | null) => void;
  onBackToMenu?: () => void;
  title?: string;
  subtitle?: string;
  headerIcon?: React.ComponentType<{ className?: string }>;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  searchable?: boolean;
  className?: string;
}

/**
 * Enterprise Modern Master-Detail Settings & Developer Tools Layout
 * 
 * Features:
 * - Wide Containers (>= 740px): 2-Column Split View (Left grouped card list with separate, hidden-scrollbar scrolling + Right content pane).
 * - Compact Containers (< 740px / Mobile / Wide Drawer): Full-width grouped list -> Full-width Detail View with Back navigation.
 * - Grouped category headers (e.g. Academic Structure, Admissions & Documents, System & Runtime).
 * - Independent scrollable left navigation menu with hidden scrollbar cross-browser.
 */
export const SettingsSplitLayout: React.FC<SettingsSplitLayoutProps> = ({
  sections = [],
  activeSection = null,
  onSectionChange,
  onBackToMenu,
  title = "Settings",
  subtitle = "",
  headerIcon: HeaderIcon,
  children,
  actions = null,
  searchable = false,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(1200);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showCompactDetailLocal, setShowCompactDetailLocal] = useState<boolean>(false);

  useEffect(() => {
    if (!containerRef.current) return;
    const updateWidth = (entries: ResizeObserverEntry[]) => {
      for (const entry of entries) {
        if (entry.contentRect) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    };
    const observer = new ResizeObserver(updateWidth);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!activeSection) {
      setShowCompactDetailLocal(false);
    }
  }, [activeSection]);

  const isCompact = containerWidth < 740;

  // On compact/mobile (<740px): show detail view if activeSection is explicitly provided or locally toggled
  const showCompactDetail = isCompact && (Boolean(activeSection) || showCompactDetailLocal);

  // Filter sections by search query if applicable
  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return sections;
    const q = searchQuery.toLowerCase();
    return sections.filter(
      (sec) =>
        sec.title.toLowerCase().includes(q) ||
        (sec.group && sec.group.toLowerCase().includes(q))
    );
  }, [sections, searchQuery]);

  // Group sections by their `group` field
  const groupedSections = useMemo(() => {
    return filteredSections.reduce<Record<string, SettingsSectionItem[]>>((acc, sec) => {
      const groupName = sec.group || "";
      if (!acc[groupName]) {
        acc[groupName] = [];
      }
      acc[groupName].push(sec);
      return acc;
    }, {});
  }, [filteredSections]);

  const handleSelectSection = (secId: string) => {
    setShowCompactDetailLocal(true);
    if (onSectionChange) onSectionChange(secId);
  };

  const menuGroups = useMemo<SettingsMenuGroup[]>(() => {
    return Object.keys(groupedSections).map((groupName) => ({
      id: groupName || "default",
      title: groupName || undefined,
      items: groupedSections[groupName].map<SettingsMenuItem>((sec) => ({
        id: sec.id,
        title: sec.title,
        icon: sec.icon,
        tag: sec.tag,
        badge: sec.badge,
      })),
    }));
  }, [groupedSections]);

  // Highlight the open section's menu item automatically on desktop split view
  // (keeping null on compact mobile view so the menu list stays primary until selected)
  const effectiveActiveItemId = activeSection || (!isCompact ? (sections[0]?.id ?? null) : null);

  /**
   * Renders grouped navigation cards using shared SettingsMenuList component
   */
  const renderNavigationGroups = () => (
    <SettingsMenuList
      groups={menuGroups}
      activeItemId={effectiveActiveItemId}
      onSelectItem={(item) => handleSelectSection(item.id)}
      emptyText="No matching settings found"
    />
  );

  return (
    <div
      ref={containerRef}
      className={`w-full max-w-7xl mx-auto py-3 sm:py-5 px-3 sm:px-6 space-y-5 font-sans text-left theme-text-primary animate-fade-in select-none min-w-0 ${
        isCompact ? "pb-16" : "h-full min-h-0 flex flex-col"
      } ${className}`}
    >
      {/* â”€â”€â”€ 1. Compact Container Mode (< 740px width or mobile) â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {isCompact ? (
        <div className="w-full space-y-4">
          {!showCompactDetail ? (
            /* State A: Full Width Grouped Section List */
            <div className="space-y-4 animate-fade-in">
              {title && (
                <PageHeader
                  icon={HeaderIcon}
                  title={title}
                  subtitle={subtitle}
                  actions={actions}
                />
              )}

              {searchable && (
                <CustomInput
                  type="search"
                  value={searchQuery}
                  onChange={(val: any) => setSearchQuery(val)}
                  placeholder="Search settings..."
                />
              )}

              {renderNavigationGroups()}
            </div>
          ) : (
            /* State B: Full Width Detail View (< 740px / Mobile) */
            <div className="w-full min-w-0 animate-fade-in space-y-3">
              <button
                type="button"
                onClick={() => {
                  setShowCompactDetailLocal(false);
                  if (onBackToMenu) {
                    onBackToMenu();
                  } else if (onSectionChange) {
                    onSectionChange(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold theme-bg-surface theme-text-primary hover:theme-bg-elevated transition shadow-2xs cursor-pointer border-0 select-none"
              >
                <ArrowLeftIcon className="w-3.5 h-3.5 theme-accent" />
                <span>Back to Settings</span>
              </button>
              {children}
            </div>
          )}
        </div>
      ) : (
        /* â”€â”€â”€ 2. Wide Split-Panel Layout (>= 740px width) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
        <div className="w-full flex-1 min-h-0 flex flex-col space-y-5">
          {title && (
            <div className="shrink-0">
              <PageHeader
                icon={HeaderIcon}
                title={title}
                subtitle={subtitle}
                actions={actions}
              />
            </div>
          )}

          <div className="flex flex-row items-stretch gap-5 lg:gap-6 w-full min-w-0 flex-1 min-h-0">
            {/* Left Master Navigation List Panel (Independent Full-Height Scroll) */}
            <div className="w-64 lg:w-72 xl:w-80 shrink-0 h-full min-h-0 flex flex-col">
              {searchable && (
                <div className="pb-3 shrink-0">
                  <CustomInput
                    type="search"
                    value={searchQuery}
                    onChange={(val: any) => setSearchQuery(val)}
                    placeholder="Search settings..."
                  />
                </div>
              )}

              {/* Independently scrollable menu container without visible scrollbar */}
              <div
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 pb-10 space-y-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:w-0 [&::-webkit-scrollbar]:h-0 [&::-webkit-scrollbar]:bg-transparent"
                style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
              >
                {renderNavigationGroups()}
              </div>
            </div>

            {/* Right Detail Configuration Content Area (Independent Scroll) */}
            <div className="flex-1 min-w-0 w-full h-full min-h-0 overflow-y-auto overscroll-contain pb-16 pr-0.5 animate-fade-in">
              {children}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsSplitLayout;
