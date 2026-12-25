import React, { useState, useCallback } from "react";
import { ChevronIcon } from "@/components/ui/Icons";

export interface CollapsibleSettingCardProps {
  /** Optional leading icon component */
  icon?: React.ComponentType<{ className?: string }>;
  /** Wrap icon in a soft-tinted rounded pill badge (default: false) */
  iconContainer?: boolean;
  /** Primary section heading */
  title: React.ReactNode;
  /** Optional subtitle/description — automatically hidden on small containers (< 480px) */
  subtitle?: React.ReactNode;
  /** Optional compact uppercase header styling matching section labels */
  compactTitle?: boolean;
  /** Optional right-side summary element (e.g. color dot + active theme name, live sample, timezone) */
  summary?: React.ReactNode;
  /** Optional expand/collapse label shown before chevron (omit for pure chevron toggle) */
  toggleLabel?: string;
  /** Optional label shown when expanded (defaults to toggleLabel if omitted) */
  hideLabel?: string;
  /** Initial expanded state for uncontrolled mode (default: false) */
  defaultOpen?: boolean;
  /** Controlled expanded state */
  isOpen?: boolean;
  /** Callback fired when toggled */
  onToggle?: (nextOpen: boolean) => void;
  /** Optional outer card class overrides */
  className?: string;
  /** Optional body container class overrides */
  bodyClassName?: string;
  /** Expandable section body */
  children?: React.ReactNode;
}

/**
 * Reusable Borderless Collapsible Setting Card
 * Standardized across Preferences and Settings screens (Color Palette, Font & Language Typography,
 * Workspace Timezone, Date Format Standard) with built-in `@container` responsiveness and
 * automatic small-screen subtitle hiding (`hidden @[480px]:block`).
 */
export const CollapsibleSettingCard: React.FC<CollapsibleSettingCardProps> = ({
  icon: Icon,
  iconContainer = false,
  title,
  subtitle,
  compactTitle = false,
  summary,
  toggleLabel,
  hideLabel,
  defaultOpen = false,
  isOpen: controlledOpen,
  onToggle,
  className = "",
  bodyClassName = "",
  children,
}) => {
  const [internalOpen, setInternalOpen] = useState<boolean>(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const handleToggle = useCallback(() => {
    const next = !open;
    if (!isControlled) {
      setInternalOpen(next);
    }
    onToggle?.(next);
  }, [open, isControlled, onToggle]);

  const activeToggleText = open ? hideLabel ?? toggleLabel : toggleLabel;

  return (
    <div
      className={`w-full theme-bg-surface rounded-3xl p-4 @[520px]:p-6 shadow-xs space-y-4 border-0 ring-0 @container min-w-0 ${className}`}
    >
      <button
        type="button"
        onClick={handleToggle}
        className="w-full flex items-center justify-between gap-3 text-start cursor-pointer bg-transparent border-0 p-0 group"
        aria-expanded={open}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {Icon &&
            (iconContainer ? (
              <div className="p-2 rounded-xl theme-bg-accent-soft theme-accent shrink-0 border-0">
                <Icon className="w-4 h-4" />
              </div>
            ) : (
              <Icon className="w-4 h-4 theme-accent shrink-0" />
            ))}
          <div className="min-w-0 flex-1">
            <h3
              className={
                compactTitle
                  ? "text-xs font-bold uppercase tracking-wider theme-text-secondary truncate"
                  : "text-sm font-bold theme-text-primary truncate"
              }
            >
              {title}
            </h3>
            {subtitle && (
              <p className="hidden @[480px]:block text-xs theme-text-secondary truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <span className="inline-flex items-center gap-2 text-xs font-semibold theme-text-primary theme-bg-app px-2.5 py-1.5 rounded-xl shrink-0 group-hover:theme-bg-elevated/40 transition border-0">
          {summary}
          {activeToggleText && (
            <span className="theme-accent font-bold whitespace-nowrap">
              {activeToggleText}
            </span>
          )}
          <ChevronIcon
            className={`w-3.5 h-3.5 theme-accent transition-transform duration-200 shrink-0 ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {open && children && (
        <div className={`pt-1 animate-fade-in ${bodyClassName}`}>{children}</div>
      )}
    </div>
  );
};

export default CollapsibleSettingCard;
