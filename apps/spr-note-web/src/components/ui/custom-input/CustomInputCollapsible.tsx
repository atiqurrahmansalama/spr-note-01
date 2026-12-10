import React from "react";
import { ChevronIcon } from "../Icons";

export interface CustomInputCollapsibleProps {
  isExpanded: boolean;
  onToggle: () => void;
  disabled?: boolean;
  effectiveTitle: React.ReactNode;
  effectiveDescription: React.ReactNode;
  stringValue: string;
  sizeContainerClasses: string;
  variantClasses: string;
  className: string;
  size: string;
  style?: React.CSSProperties;
  startAdornment?: React.ReactNode;
  prefix?: React.ReactNode;
  defaultIconNode: React.ReactNode;
  indicator?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  endAdornment?: React.ReactNode;
  children?: React.ReactNode;
  expandableContentClassName?: string;
  bodyClassName?: string;
}

/**
 * Collapsible Accordion header and expandable body wrapper for CustomInput.
 */
export default function CustomInputCollapsible({
  isExpanded,
  onToggle,
  disabled,
  effectiveTitle,
  effectiveDescription,
  stringValue,
  sizeContainerClasses,
  variantClasses,
  className,
  size,
  style,
  startAdornment,
  prefix,
  defaultIconNode,
  indicator,
  badge,
  actions,
  endAdornment,
  children,
  expandableContentClassName = "",
  bodyClassName = "",
}: CustomInputCollapsibleProps) {
  const cardRadius = size === "xs" || size === "sm" ? "rounded-xl" : "rounded-2xl";
  const bodyPadding =
    size === "xs"
      ? "p-2.5 space-y-2.5"
      : size === "sm"
      ? "p-3 space-y-3"
      : "p-3.5 sm:p-4 space-y-3";

  const renderLeftSlot = () =>
    startAdornment ? (
      <div className="shrink-0 flex items-center">{startAdornment}</div>
    ) : prefix ? (
      <div className="shrink-0 text-xs font-bold theme-text-secondary font-mono">{prefix}</div>
    ) : (
      defaultIconNode
    );

  const renderHeaderSummary = (expandedMode: boolean) => (
    <div className="flex items-center gap-2.5 flex-1 min-w-0 mr-2 text-left">
      {renderLeftSlot()}
      {effectiveDescription ? (
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-xs sm:text-sm font-semibold truncate ${
                disabled ? "theme-text-secondary" : "theme-text-primary"
              }`}
            >
              {effectiveTitle}
            </span>
            {indicator && <div className="shrink-0 flex items-center">{indicator}</div>}
            {badge && (
              <div className="shrink-0 text-[10px] font-bold theme-accent font-mono uppercase px-1.5 py-0.5 rounded theme-bg-sub">
                {badge}
              </div>
            )}
          </div>
          <p className="text-[11px] theme-text-secondary truncate mt-0.5 leading-tight">
            {effectiveDescription}
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 min-w-0 flex-1 text-left">
          <span
            className={`font-semibold text-xs sm:text-sm truncate select-none ${
              expandedMode
                ? disabled
                  ? "theme-text-secondary"
                  : "theme-text-primary"
                : stringValue
                ? "theme-text-primary"
                : "theme-text-secondary opacity-60"
            }`}
          >
            {effectiveTitle}
          </span>
          {indicator && <div className="shrink-0 flex items-center">{indicator}</div>}
          {badge && (
            <div className="shrink-0 text-[10px] font-bold theme-accent font-mono uppercase px-1.5 py-0.5 rounded theme-bg-sub">
              {badge}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isExpanded) {
    return (
      <div
        className={`w-full ${cardRadius} border theme-border theme-bg-sub/10 shadow-2xs overflow-hidden transition-all text-left`}
      >
        <div
          role="button"
          onClick={disabled ? undefined : onToggle}
          style={style}
          className={`relative flex items-center justify-between w-full ${
            effectiveDescription ? "p-2.5 sm:p-3 min-h-[38px]" : sizeContainerClasses
          } ${cardRadius} rounded-b-none border-0 border-b theme-border theme-bg-surface shadow-none ${
            disabled
              ? "opacity-60 cursor-not-allowed select-none"
              : "cursor-pointer hover:theme-bg-sub/30 select-none"
          } ${className}`}
        >
          {renderHeaderSummary(true)}
          <div
            className="flex items-center gap-1 shrink-0 ml-2"
            onClick={(e) => (actions ? e.stopPropagation() : undefined)}
          >
            {actions}
            {endAdornment}
            <div
              className="w-6 h-6 rounded-lg flex items-center justify-center theme-text-secondary hover:theme-text-primary hover:theme-bg-sub/80 transition-colors cursor-pointer"
              title="Collapse"
            >
              <ChevronIcon
                isOpen={true}
                className="w-3.5 h-3.5 theme-accent transition-transform duration-200"
              />
            </div>
          </div>
        </div>

        {children && (
          <div
            className={`animate-fade-in ${bodyPadding} ${expandableContentClassName || bodyClassName}`}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      role="button"
      onClick={disabled ? undefined : onToggle}
      style={style}
      className={`relative flex items-center justify-between w-full ${
        effectiveDescription ? "p-2.5 sm:p-3 min-h-[38px]" : sizeContainerClasses
      } ${cardRadius} ${variantClasses} hover:border-[var(--accent-main)]/40 ${
        disabled
          ? "opacity-60 cursor-not-allowed select-none"
          : "cursor-pointer hover:theme-bg-sub/30 select-none"
      } ${className}`}
    >
      {renderHeaderSummary(false)}
      <div
        className="flex items-center gap-1 shrink-0 ml-2"
        onClick={(e) => (actions ? e.stopPropagation() : undefined)}
      >
        {actions}
        {endAdornment}
        <div
          className="w-6 h-6 rounded-lg flex items-center justify-center theme-text-secondary hover:theme-text-primary hover:theme-bg-sub/80 transition-colors cursor-pointer"
          title="Expand"
        >
          <ChevronIcon
            isOpen={false}
            className="w-3.5 h-3.5 theme-accent transition-transform duration-200"
          />
        </div>
      </div>
    </div>
  );
}
