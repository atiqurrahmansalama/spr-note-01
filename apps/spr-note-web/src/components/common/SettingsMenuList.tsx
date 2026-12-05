import React, { useEffect, useRef } from 'react';
import { ChevronRightIcon } from '../ui/Icons';

export type SettingsMenuBadgeVariant = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface SettingsMenuItem {
  id: string;
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  tag?: string;
  badge?: string | number;
  badgeVariant?: SettingsMenuBadgeVariant;
  isActive?: boolean;
  isDanger?: boolean;
  onClick?: () => void;
}

export interface SettingsMenuGroup {
  id?: string;
  title?: string;
  items: SettingsMenuItem[];
}

export interface SettingsMenuListProps {
  groups: SettingsMenuGroup[];
  activeItemId?: string | null;
  onSelectItem?: (item: SettingsMenuItem) => void;
  showSubtitles?: boolean;
  centerActiveItem?: boolean;
  focusActiveItem?: boolean;
  emptyText?: string;
  className?: string;
}

const BADGE_VARIANT_CLASSES: Record<SettingsMenuBadgeVariant, string> = {
  neutral: 'theme-bg-elevated/70 theme-text-secondary',
  accent: 'theme-bg-accent-soft theme-accent',
  success: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  warning: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  danger: 'bg-rose-500/15 theme-danger',
};

/**
 * Shared Project Settings Navigation Menu Component
 * Used identically across Institution Settings (`SettingsSplitLayout`) and Profile Settings
 * to guarantee unified borderless Apple/Linear aesthetics and RTL responsiveness.
 */
export const SettingsMenuList: React.FC<SettingsMenuListProps> = ({
  groups,
  activeItemId = null,
  onSelectItem,
  showSubtitles = false,
  centerActiveItem = true,
  focusActiveItem = true,
  emptyText = 'No matching settings found',
  className = '',
}) => {
  const visibleGroups = groups.filter((g) => g.items && g.items.length > 0);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasCenteredInitiallyRef = useRef<boolean>(false);

  // Resolve the active item ID (from prop or item.isActive flag)
  const resolvedActiveId = React.useMemo(() => {
    if (activeItemId !== null && activeItemId !== undefined) return activeItemId;
    for (const group of visibleGroups) {
      const flagged = group.items.find((item) => item.isActive);
      if (flagged) return flagged.id;
    }
    return null;
  }, [activeItemId, visibleGroups]);

  // Center and focus the active menu item inside its scrollable menu container
  useEffect(() => {
    if (!centerActiveItem || !resolvedActiveId) return;
    const activeEl = itemRefs.current[resolvedActiveId];
    if (!activeEl) return;

    const rafId = window.requestAnimationFrame(() => {
      // Find nearest scrollable container enclosing the menu list
      let scrollParent: HTMLElement | null = activeEl.parentElement;
      while (scrollParent && scrollParent !== document.body && scrollParent !== document.documentElement) {
        const style = window.getComputedStyle(scrollParent);
        const overflowY = style.overflowY;
        if (
          (overflowY === 'auto' || overflowY === 'scroll') &&
          scrollParent.scrollHeight > scrollParent.clientHeight + 2
        ) {
          break;
        }
        scrollParent = scrollParent.parentElement;
      }

      const behavior: ScrollBehavior = hasCenteredInitiallyRef.current ? 'smooth' : 'auto';
      hasCenteredInitiallyRef.current = true;

      if (
        scrollParent &&
        scrollParent !== document.body &&
        scrollParent !== document.documentElement
      ) {
        const containerRect = scrollParent.getBoundingClientRect();
        const itemRect = activeEl.getBoundingClientRect();
        const itemOffsetInsideScroll = itemRect.top - containerRect.top + scrollParent.scrollTop;
        const targetScrollTop =
          itemOffsetInsideScroll - containerRect.height / 2 + itemRect.height / 2;
        const maxScroll = Math.max(0, scrollParent.scrollHeight - containerRect.height);
        const clampedScrollTop = Math.max(0, Math.min(maxScroll, targetScrollTop));

        scrollParent.scrollTo({
          top: clampedScrollTop,
          behavior,
        });
      } else {
        const rect = activeEl.getBoundingClientRect();
        if (rect.top < 80 || rect.bottom > window.innerHeight - 80) {
          activeEl.scrollIntoView({
            behavior,
            block: 'center',
            inline: 'nearest',
          });
        }
      }

      // Programmatic focus without scrolling or stealing focus from active form inputs
      if (focusActiveItem) {
        const currentFocused = document.activeElement as HTMLElement | null;
        const tag = currentFocused?.tagName?.toLowerCase();
        const isTypingInField =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          Boolean(currentFocused?.isContentEditable);

        if (!isTypingInField && currentFocused !== activeEl) {
          try {
            activeEl.focus({ preventScroll: true });
          } catch {
            // ignore focus errors on hidden/unmounted elements
          }
        }
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [resolvedActiveId, centerActiveItem, focusActiveItem, visibleGroups.length]);

  if (visibleGroups.length === 0) {
    return (
      <div className="p-6 rounded-3xl theme-bg-surface shadow-xs border-0 text-center">
        <p className="text-xs theme-text-secondary">{emptyText}</p>
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {visibleGroups.map((group, groupIdx) => (
        <div key={group.id || group.title || `group-${groupIdx}`} className="space-y-1.5">
          {group.title && (
            <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary px-2 select-none">
              {group.title}
            </div>
          )}

          <div className="rounded-3xl theme-bg-surface shadow-xs p-1.5 space-y-1 border-0">
            {group.items.map((item) => {
              const isActive = item.isActive ?? (activeItemId !== null && item.id === activeItemId);
              const isDanger = Boolean(item.isDanger);
              const hasSubtitle = showSubtitles && Boolean(item.subtitle);

              const renderIcon = () => {
                if (!item.icon) return null;
                if (React.isValidElement(item.icon)) {
                  return item.icon;
                }
                const IconComp = item.icon as React.ComponentType<{ className?: string }>;
                return (
                  <IconComp
                    className={`w-4 h-4 transition-colors ${
                      isDanger
                        ? 'theme-danger'
                        : isActive
                          ? 'theme-accent'
                          : 'theme-accent/75 group-hover:theme-accent'
                    }`}
                  />
                );
              };

              const resolvedBadgeCls =
                BADGE_VARIANT_CLASSES[item.badgeVariant || (isActive ? 'accent' : 'neutral')];

              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[item.id] = el;
                  }}
                  type="button"
                  data-settings-menu-item={item.id}
                  data-active={isActive ? 'true' : 'false'}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    item.onClick?.();
                    onSelectItem?.(item);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 ${
                    hasSubtitle ? 'py-3' : 'py-3'
                  } rounded-2xl text-left rtl:text-right transition-all cursor-pointer group select-none border-0 ring-0 focus:outline-none focus-visible:outline-none ${
                    isDanger
                      ? 'hover:bg-rose-500/10 theme-danger'
                      : isActive
                        ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold shadow-xs'
                        : 'hover:theme-bg-elevated/60 theme-text-secondary hover:theme-text-primary'
                  }`}
                >
                  {/* Left: Theme-Colored Icon + Title & Optional Subtitle */}
                  <div className="flex items-center gap-2.5 min-w-0 pr-2 rtl:pr-0 rtl:pl-2 flex-1">
                    {item.icon && (
                      <div className="shrink-0 flex items-center justify-center">
                        {renderIcon()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <span
                        className={`text-xs truncate block ${
                          isDanger
                            ? 'theme-danger font-semibold'
                            : isActive
                              ? 'theme-accent font-bold'
                              : 'theme-text-primary font-medium group-hover:theme-text-primary'
                        }`}
                      >
                        {item.title}
                      </span>
                      {hasSubtitle && (
                        <span className="text-[11px] theme-text-secondary font-normal mt-0.5 truncate block">
                          {item.subtitle}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right: Optional tag/badge + Chevron */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.tag && (
                      <span className="text-[11px] theme-text-secondary font-medium">
                        {item.tag}
                      </span>
                    )}

                    {item.badge !== undefined && item.badge !== null && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${resolvedBadgeCls}`}
                      >
                        {item.badge}
                      </span>
                    )}

                    <ChevronRightIcon
                      className={`w-3.5 h-3.5 transition-transform rtl:rotate-180 ${
                        isDanger
                          ? 'theme-danger group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5'
                          : isActive
                            ? 'theme-accent group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5'
                            : 'theme-text-secondary group-hover:theme-text-primary group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};

export default SettingsMenuList;
