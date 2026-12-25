import React, { useEffect } from 'react';
import { useHorizontalScroll } from '../../hooks';
import CustomButton from './CustomButton';

/**
 * Reusable Borderless Modern Tab Switcher Component
 * Soft-surface segmented pill bar with smooth horizontal drag/wheel scrolling,
 * `@container` responsiveness, RTL support, and optional inline trailing action.
 */
/** @type {any} */
export default function TabSwitcher({
  tabs = [],
  activeTab = '',
  onChange = null,
  onTabChange = null,
  rightContent = null,
  inlineAction = null,
  className = '',
  keepRightContentInline = false,
}) {
  const tabsContainerRef = useHorizontalScroll();
  const handleTabSelect = onChange || onTabChange;
  const forceInlineRow = Boolean(keepRightContentInline || inlineAction);

  // Auto-scroll active tab into view horizontally within container only
  useEffect(() => {
    const container = tabsContainerRef.current;
    if (!container) return;
    const activeEl = container.querySelector('[data-active="true"]');
    if (!activeEl) return;
    const containerRect = container.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    if (elRect.left < containerRect.left || elRect.right > containerRect.right) {
      const scrollLeft =
        activeEl.offsetLeft - container.clientWidth / 2 + activeEl.clientWidth / 2;
      container.scrollTo({ left: Math.max(0, scrollLeft), behavior: 'smooth' });
    }
  }, [activeTab]);

  return (
    <div className={`w-full min-w-0 @container ${className}`}>
      <div
        className={
          forceInlineRow
            ? 'flex flex-row items-center justify-between gap-2 @[640px]:gap-3 w-full min-w-0'
            : 'flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-2.5 @[640px]:gap-3 w-full min-w-0'
        }
      >
        {/* Borderless Soft-Surface Segmented Tabs Track */}
        <div
          ref={tabsContainerRef}
          role="tablist"
          className="inline-flex items-center gap-1 p-1 theme-radius-md theme-bg-surface shadow-xs overflow-x-auto scrollbar-none min-w-0 max-w-full cursor-grab active:cursor-grabbing border-0"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const IconComponent = tab.icon || tab.Icon;

            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                data-active={isActive}
                type="button"
                onClick={() => handleTabSelect && handleTabSelect(tab.id)}
                className={`group h-8.5 @[640px]:h-9 px-3 @[640px]:px-4 text-xs theme-radius-sm transition-all duration-200 cursor-pointer whitespace-nowrap flex items-center gap-1.5 @[640px]:gap-2 outline-none focus:outline-none focus:ring-0 select-none shrink-0 border-0 ${
                  isActive
                    ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold shadow-2xs'
                    : 'bg-transparent theme-text-secondary font-semibold hover:theme-text-primary hover:theme-bg-app/80'
                }`}
              >
                {IconComponent && (
                  <IconComponent
                    className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                      isActive ? 'theme-accent' : 'opacity-70 group-hover:opacity-100'
                    }`}
                  />
                )}
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge !== null && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold leading-none border-0 ${
                      isActive
                        ? 'theme-bg-accent theme-accent-text'
                        : 'theme-bg-app theme-text-secondary'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right-aligned Slot (Built-in inlineAction button or custom rightContent) */}
        {(inlineAction || rightContent) && (
          <div
            className={
              forceInlineRow
                ? 'flex items-center justify-end gap-1.5 @[640px]:gap-2 shrink-0 w-auto'
                : 'flex items-center justify-stretch @[640px]:justify-end gap-2 shrink-0 w-full @[640px]:w-auto'
            }
          >
            {inlineAction && (
              <CustomButton
                type="button"
                variant={inlineAction.variant || 'primary'}
                size="sm"
                icon={inlineAction.icon}
                onClick={inlineAction.onClick}
                disabled={inlineAction.disabled}
                title={inlineAction.title || inlineAction.label}
                className="whitespace-nowrap shrink-0"
              >
                {inlineAction.label}
              </CustomButton>
            )}
            {rightContent}
          </div>
        )}
      </div>
    </div>
  );
}
