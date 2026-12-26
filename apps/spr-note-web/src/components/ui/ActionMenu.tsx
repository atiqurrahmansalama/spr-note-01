import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { DotsVerticalIcon, ChevronIcon, ChevronRightIcon, CheckIcon } from './Icons';
import IconButton from './IconButton';

export interface ActionMenuItem {
  label?: string;
  icon?: React.ComponentType<{ className?: string }> | React.ReactElement<{ className?: string }>;
  iconClassName?: string;
  onClick?: (e?: React.MouseEvent) => void;
  variant?: 'default' | 'danger' | 'warning' | 'destructive' | string;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
  badge?: string | number;
  badgeClassName?: string;
  title?: string;
  hidden?: boolean;
  active?: boolean;
  subtitle?: React.ReactNode;
  rightElement?: React.ReactNode;
  wrap?: boolean;
  customContent?: React.ReactNode;
  /** Optional hover flyout submenu items rendered beside this row */
  subItems?: ActionMenuItem[];
  [key: string]: any;
}

export interface ActionMenuHeaderProps {
  title: string;
  icon?: React.ComponentType<{ className?: string }> | null;
  count?: number | string | null;
  badge?: React.ReactNode;
  className?: string;
}

/**
 * Reusable Header sub-component for ActionMenu dropdowns
 * Provides consistent typography, icon, and count pill without double borders
 */
export function ActionMenuHeader({
  title,
  icon: Icon = null,
  count = null,
  badge = null,
  className = '',
}: ActionMenuHeaderProps): React.JSX.Element {
  return (
    <div className={`flex items-center justify-between py-0.5 px-0.5 select-none ${className}`}>
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider theme-text-secondary">
        {Icon && <Icon className="w-3.5 h-3.5 theme-accent shrink-0" />}
        <span>{title}</span>
      </div>
      {count !== null && count !== undefined && (
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full theme-bg-app theme-text-secondary">
          {count}
        </span>
      )}
      {badge}
    </div>
  );
}

export interface ActionMenuProps {
  items?: ActionMenuItem[];
  actions?: ActionMenuItem[] | null;
  align?: 'left' | 'right' | 'center';
  buttonClassName?: string;
  menuClassName?: string;
  icon?: React.ComponentType<{ className?: string }>;
  label?: React.ReactNode;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | string;
  variant?: 'default' | 'sub' | 'surface' | 'app' | 'card' | 'primary' | 'ghost' | string;
  showChevron?: boolean;
  ariaLabel?: string;
  header?: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  showActiveRing?: boolean;
  wrapItems?: boolean;
  // --- Coordinate / Controlled Context Menu Props ---
  isOpen?: boolean;
  onOpenChange?: ((open: boolean) => void) | null;
  onClose?: (() => void) | null;
  coords?: { x?: number; y?: number; left?: number; top?: number } | null;
  x?: number | null;
  y?: number | null;
  headless?: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  outsideClickIgnoreRef?: React.RefObject<HTMLElement | null>;
  highlightedIndex?: number | null;
  onItemHover?: ((index: number) => void) | null;
  preserveFocus?: boolean;
  borderless?: boolean;
  children?: React.ReactNode;
}

/**
 * Universal Action & Context Menu Component (TypeScript)
 *
 * Supports two operational modes:
 * 1. Button Anchor Mode (Default): Renders an interactive trigger button (label or icon)
 *    and positions the dropdown relative to the button element.
 * 2. Coordinate / Context Menu Mode: Controlled via `coords: { x, y }` or `x`, `y` and `isOpen`.
 *    Renders directly at cursor coordinates (e.g. on row right-click) with automatic
 *    viewport overflow protection and headless execution.
 */
export default function ActionMenu({
  items = [],
  actions = null,
  align = 'right',
  buttonClassName = '',
  menuClassName = '',
  icon = undefined,
  label = null,
  disabled = false,
  size = 'md',
  variant = 'default',
  showChevron = true,
  ariaLabel = 'Actions Menu',
  header = null,
  title = null,
  subtitle = null,
  showActiveRing = undefined,
  wrapItems = false,
  // --- Coordinate / Controlled Context Menu Props ---
  isOpen: controlledIsOpen = undefined,
  onOpenChange = null,
  onClose = null,
  coords: externalCoords = null,
  x = null,
  y = null,
  headless = false,
  anchorRef = null,
  outsideClickIgnoreRef = null,
  highlightedIndex = null,
  onItemHover = null,
  preserveFocus = false,
  borderless = false,
  children = null,
}: ActionMenuProps) {
  const EffectiveIcon = icon !== undefined ? icon : (label ? null : DotsVerticalIcon);
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const [openSubIndex, setOpenSubIndex] = useState<number | null>(null);
  const [subMenuPos, setSubMenuPos] = useState<{ top: number; left: number; openLeft: boolean } | null>(null);
  const subCloseTimerRef = useRef<number | null>(null);
  const isControlled = controlledIsOpen !== undefined;
  const isMenuOpen = isControlled ? Boolean(controlledIsOpen) : internalIsOpen;

  const clearSubCloseTimer = () => {
    if (subCloseTimerRef.current !== null) {
      window.clearTimeout(subCloseTimerRef.current);
      subCloseTimerRef.current = null;
    }
  };

  const openSubMenuFor = (index: number, el: HTMLElement) => {
    clearSubCloseTimer();
    const rowRect = el.getBoundingClientRect();
    // Anchor strictly to the outer parent menu panel edge so submenu NEVER overlaps parent items
    const parentRect = menuPortalRef.current?.getBoundingClientRect() || rowRect;
    const submenuWidth = 198;
    const gap = 8;
    const spaceRight = window.innerWidth - parentRect.right;
    const openLeft = spaceRight < submenuWidth + gap + 8 && parentRect.left > submenuWidth + gap;
    const top = Math.max(8, Math.min(window.innerHeight - 280, rowRect.top - 6));
    const left = openLeft
      ? Math.max(8, parentRect.left - submenuWidth - gap)
      : Math.min(window.innerWidth - submenuWidth - 8, parentRect.right + gap);
    setSubMenuPos({ top, left, openLeft });
    setOpenSubIndex(index);
  };

  const scheduleCloseSubMenu = () => {
    clearSubCloseTimer();
    subCloseTimerRef.current = window.setTimeout(() => {
      setOpenSubIndex(null);
      setSubMenuPos(null);
    }, 140);
  };

  useEffect(() => {
    if (!isMenuOpen) {
      clearSubCloseTimer();
      setOpenSubIndex(null);
      setSubMenuPos(null);
    }
  }, [isMenuOpen]);

  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    right: number;
    isFlipped: boolean;
    isCustomCoord: boolean;
  }>({
    top: 0,
    left: 0,
    right: 0,
    isFlipped: false,
    isCustomCoord: false,
  });

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuPortalRef = useRef<HTMLDivElement | null>(null);
  const subMenuPortalRef = useRef<HTMLDivElement | null>(null);
  const menuItemRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  // Check if opening in mouse coordinate mode (external anchorRef uses anchored mode instead)
  const isCoordMode = !anchorRef && (headless || externalCoords !== null || (x !== null && y !== null));
  const hideDefaultTrigger = headless || Boolean(anchorRef) || isCoordMode;

  const closeMenu = useCallback(() => {
    if (!isControlled) {
      setInternalIsOpen(false);
    }
    onOpenChange?.(false);
    onClose?.();
  }, [isControlled, onOpenChange, onClose]);

  const updatePosition = useCallback(() => {
    // 1. Coordinate / Context Menu Mode (Arbitrary mouse position x, y)
    if (isCoordMode) {
      const posX = typeof x === 'number' ? x : externalCoords?.x ?? externalCoords?.left ?? 20;
      const posY = typeof y === 'number' ? y : externalCoords?.y ?? externalCoords?.top ?? 20;
      const estimatedWidth = 224;
      const estimatedHeight = 280;

      const adjustedX = Math.max(10, Math.min(posX, window.innerWidth - estimatedWidth - 10));
      const adjustedY = Math.max(10, Math.min(posY, window.innerHeight - estimatedHeight - 10));

      setCoords({
        top: adjustedY,
        left: adjustedX,
        right: 0,
        isFlipped: false,
        isCustomCoord: true,
      });
      return;
    }

    // 2. Anchor Element Mode (Relative to external anchorRef or internal trigger button DOMRect)
    const anchorEl = anchorRef?.current || buttonRef.current;
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const menuWidth = 240;
    const menuHeight = 220;
    const padding = 6;

    // Check if bottom overflow
    const spaceBelow = window.innerHeight - rect.bottom;
    const isFlipped = spaceBelow < menuHeight && rect.top > menuHeight;

    const top = isFlipped ? rect.top - padding : rect.bottom + padding;
    const clampedLeft = Math.max(10, Math.min(rect.left, window.innerWidth - menuWidth - 10));
    const left = align === 'center' ? rect.left + rect.width / 2 : clampedLeft;
    const right = Math.max(10, window.innerWidth - rect.right);

    setCoords({ top, left, right, isFlipped, isCustomCoord: false });
  }, [isCoordMode, anchorRef, x, y, externalCoords, align]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    if (!isMenuOpen) {
      updatePosition();
      if (!isControlled) setInternalIsOpen(true);
      onOpenChange?.(true);
    } else {
      closeMenu();
    }
  };

  // Keep keyboard-highlighted item scrolled into view when navigating externally (e.g. `/` slash mode)
  useEffect(() => {
    if (!isMenuOpen || highlightedIndex === null || highlightedIndex === undefined) return;
    const targetBtn = menuItemRefs.current[highlightedIndex];
    if (targetBtn && typeof targetBtn.scrollIntoView === 'function') {
      targetBtn.scrollIntoView({ block: 'nearest' });
    }
  }, [isMenuOpen, highlightedIndex]);

  // Synchronously measure and place menu before browser paint
  useLayoutEffect(() => {
    if (isMenuOpen) {
      updatePosition();
    }
  }, [isMenuOpen, updatePosition]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const anchorEl = anchorRef?.current || buttonRef.current;
      const isButtonClicked = anchorEl && anchorEl.contains(target);
      const isMenuClicked = menuPortalRef.current && menuPortalRef.current.contains(target);
      const isSubMenuClicked = subMenuPortalRef.current && subMenuPortalRef.current.contains(target);
      const isIgnoredClicked = outsideClickIgnoreRef?.current && outsideClickIgnoreRef.current.contains(target);

      if (!isButtonClicked && !isMenuClicked && !isSubMenuClicked && !isIgnoredClicked) {
        closeMenu();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeMenu();
        return;
      }

      const menuEl = menuPortalRef.current;
      if (!menuEl) return;

      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'TEXTAREA') return;
      if (activeTag === 'INPUT' && event.key !== 'ArrowDown') return;

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
        const itemsEls = Array.from(
          menuEl.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')
        );
        if (itemsEls.length === 0) return;

        event.preventDefault();
        const currentIdx = itemsEls.findIndex((el) => el === document.activeElement);
        let nextIdx = 0;

        if (event.key === 'Home') {
          nextIdx = 0;
        } else if (event.key === 'End') {
          nextIdx = itemsEls.length - 1;
        } else if (event.key === 'ArrowDown') {
          nextIdx = currentIdx >= 0 ? (currentIdx + 1) % itemsEls.length : 0;
        } else {
          nextIdx = currentIdx >= 0 ? (currentIdx - 1 + itemsEls.length) % itemsEls.length : itemsEls.length - 1;
        }

        itemsEls[nextIdx]?.focus();
      }
    }

    function handleScrollOrResize() {
      if (isMenuOpen) {
        if (isCoordMode) {
          closeMenu();
        } else {
          updatePosition();
        }
      }
    }

    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside, true);
      document.addEventListener('keydown', handleKeyDown);
      window.addEventListener('resize', handleScrollOrResize, true);
      window.addEventListener('scroll', handleScrollOrResize, true);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize, true);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isMenuOpen, isCoordMode, anchorRef, outsideClickIgnoreRef, updatePosition, closeMenu]);

  const rawItems = items && items.length > 0 ? items : actions || [];
  const activeItems = rawItems.filter((item) => item && !item.hidden);

  const renderIcon = (iconInput: any, className: string) => {
    if (!iconInput) return null;
    if (React.isValidElement(iconInput)) {
      return React.cloneElement(iconInput as React.ReactElement<{ className?: string }>, {
        className: `${(iconInput.props as any)?.className || ''} ${className}`.trim(),
      });
    }
    if (typeof iconInput === 'function' || typeof iconInput === 'object') {
      const IconComponent = iconInput;
      return <IconComponent className={className} />;
    }
    return null;
  };

  const sizeClasses =
    size === 'xs'
      ? 'px-2.5 py-1 text-xs gap-1.5 rounded-xl'
      : size === 'sm'
      ? 'px-3 py-1.5 text-xs gap-1.5 rounded-xl'
      : size === 'lg'
      ? 'px-4 py-2.5 text-sm gap-2.5 rounded-xl'
      : 'px-3.5 py-2 text-xs gap-2 rounded-xl';

  const variantClasses =
    variant === 'ghost'
      ? 'border border-transparent bg-transparent hover:theme-bg-sub theme-accent shadow-none'
      : variant === 'primary'
      ? 'border border-transparent theme-bg-accent theme-accent-text hover:opacity-95 shadow-xs'
      : variant === 'app'
      ? 'border-0 theme-bg-app hover:theme-bg-elevated/60 theme-text-secondary hover:theme-text-primary shadow-2xs'
      : variant === 'card'
      ? 'border-0 theme-bg-surface hover:theme-bg-elevated/60 theme-text-secondary hover:theme-text-primary shadow-2xs'
      : variant === 'surface'
      ? 'theme-bg-surface hover:theme-bg-sub/60 border theme-border theme-text-secondary hover:theme-text-primary shadow-2xs'
      : variant === 'sub'
      ? 'theme-bg-sub hover:theme-bg-elevated border theme-border theme-text-secondary hover:theme-text-primary shadow-2xs'
      : 'border theme-border hover:theme-bg-sub theme-text-secondary hover:theme-text-primary shadow-xs';

  return (
    <div
      className={hideDefaultTrigger ? 'contents' : 'relative inline-block text-left'}
      onClick={(e) => e.stopPropagation()}
    >
      {/* 1. Trigger Button (Omitted if in headless, external anchorRef, or coordinate mode) */}
      {!hideDefaultTrigger && (
        label ? (
          <button
            ref={buttonRef}
            type="button"
            disabled={disabled}
            onClick={handleToggle}
            aria-label={ariaLabel}
            aria-expanded={isMenuOpen}
            className={`inline-flex items-center font-semibold border transition-all duration-150 select-none ${sizeClasses} ${variantClasses} ${
              disabled ? 'opacity-50 cursor-not-allowed pointer-events-none shadow-none' : 'cursor-pointer'
            } ${
              isMenuOpen
                ? variant === 'primary'
                  ? 'opacity-95 ring-2 ring-[var(--accent-main)]/40'
                  : variant === 'ghost'
                  ? 'opacity-85'
                  : (showActiveRing ?? (variant !== 'ghost' && variant !== 'sub'))
                  ? 'theme-bg-sub theme-text-primary ring-2 ring-[var(--accent-main)]/30'
                  : 'theme-bg-sub theme-text-primary'
                : ''
            } ${buttonClassName}`}
          >
            {renderIcon(
              EffectiveIcon,
              `w-3.5 h-3.5 shrink-0 ${variant === 'primary' ? '' : 'theme-accent'}`
            )}
            <div className="flex items-center gap-1.5 sm:gap-2 truncate min-w-0">{label}</div>
            {showChevron && (
              <ChevronIcon
                isOpen={isMenuOpen}
                className={`w-3 h-3 ml-0.5 shrink-0 ${variant === 'primary' ? 'opacity-90' : variant === 'ghost' ? 'theme-accent opacity-90' : 'opacity-70'}`}
              />
            )}
          </button>
        ) : (
          <IconButton
            ref={buttonRef}
            type="button"
            disabled={disabled}
            onClick={handleToggle}
            ariaLabel={ariaLabel}
            aria-expanded={isMenuOpen}
            icon={EffectiveIcon || DotsVerticalIcon}
            size={size === 'xs' ? 'xs' : size === 'sm' ? 'sm' : 'md'}
            variant={
              variant === 'ghost'
                ? 'ghost'
                : variant === 'primary'
                ? 'accent-soft'
                : variant === 'app'
                ? 'app'
                : variant === 'card'
                ? 'card'
                : variant === 'surface'
                ? 'surface'
                : 'ghost'
            }
            shape="rounded"
            active={isMenuOpen}
            className={`${
              isMenuOpen
                ? showActiveRing
                  ? 'ring-2 ring-[var(--accent-main)]/30 theme-bg-sub'
                  : 'theme-bg-sub/60'
                : ''
            } ${buttonClassName}`}
          />
        )
      )}

      {/* 2. Menu Popover (Portal to document.body) */}
      {isMenuOpen && (coords.top > 0 || coords.isCustomCoord) && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuPortalRef}
            role="menu"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.isCustomCoord
                ? `${coords.top}px`
                : coords.isFlipped
                ? undefined
                : `${coords.top}px`,
              bottom: coords.isCustomCoord
                ? undefined
                : coords.isFlipped
                ? `${window.innerHeight - coords.top}px`
                : undefined,
              left: coords.isCustomCoord
                ? `${coords.left}px`
                : align === 'center'
                ? `${coords.left}px`
                : align === 'left'
                ? `${coords.left}px`
                : undefined,
              right: coords.isCustomCoord
                ? undefined
                : align === 'right'
                ? `${coords.right}px`
                : undefined,
              transform: !coords.isCustomCoord && align === 'center' ? 'translateX(-50%)' : undefined,
              zIndex: 99999,
            }}
            className={`min-w-[190px] max-w-[min(92vw,420px)] max-h-[380px] overflow-y-auto scrollbar-none no-scrollbar theme-radius-dropdown theme-bg-surface ${
              borderless ? 'border-0' : 'theme-border-dropdown'
            } theme-shadow-popover p-1.5 space-y-0.5 animate-scale-in text-left focus:outline-none select-none print:hidden print-studio-no-print ${menuClassName}`}
          >
            {/* Header: title/subtitle or header label */}
            {(title || subtitle) ? (
              <div className={`px-3 py-2 text-[11px] theme-text-secondary select-none mb-1 ${borderless ? 'border-0' : 'border-b theme-border'}`}>
                {title && <p className="font-bold theme-text-primary truncate">{title}</p>}
                {subtitle && <p className="text-[10px] truncate mt-0.5 opacity-80">{subtitle}</p>}
              </div>
            ) : header ? (
              <div className={`px-3 py-1.5 text-[10px] font-bold theme-text-secondary uppercase tracking-wider ${borderless ? 'border-0 mb-0.5' : 'border-b theme-border-subtle mb-1'}`}>
                {header}
              </div>
            ) : null}

            {/* Menu Items */}
            {activeItems.map((item, index) => {
              if (item.divider) {
                return (
                  <div
                    key={`divider-${index}`}
                    className={borderless ? 'my-1 h-px theme-bg-app mx-1.5' : 'my-1 border-t theme-border-subtle mx-1'}
                  />
                );
              }

              if (item.customContent) {
                return (
                  <div
                    key={item.key || item.label || index}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    {item.customContent}
                  </div>
                );
              }

              const isDanger = item.danger || item.variant === 'danger' || item.variant === 'destructive';
              const isWarning = item.variant === 'warning';
              const isDisabled = item.disabled;
              const shouldWrap = Boolean(item.wrap ?? wrapItems);
              const isKeyboardHighlighted =
                highlightedIndex !== null && highlightedIndex !== undefined && index === highlightedIndex;

              const hasSubItems = Array.isArray(item.subItems) && item.subItems.length > 0;
              return (
                <button
                  key={item.key || item.label || index}
                  ref={(el) => {
                    menuItemRefs.current[index] = el;
                  }}
                  type="button"
                  role="menuitem"
                  aria-haspopup={hasSubItems ? 'menu' : undefined}
                  aria-expanded={hasSubItems ? openSubIndex === index : undefined}
                  disabled={isDisabled}
                  onMouseEnter={(e) => {
                    onItemHover?.(index);
                    if (hasSubItems) {
                      openSubMenuFor(index, e.currentTarget);
                    } else if (openSubIndex !== null) {
                      scheduleCloseSubMenu();
                    }
                  }}
                  onMouseLeave={() => {
                    if (hasSubItems) scheduleCloseSubMenu();
                  }}
                  onMouseDown={(e) => {
                    if (preserveFocus) {
                      e.preventDefault();
                    }
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isDisabled) return;
                    if (hasSubItems) {
                      openSubMenuFor(index, e.currentTarget);
                      return;
                    }
                    try {
                      item.onClick?.(e);
                    } finally {
                      closeMenu();
                    }
                  }}
                  className={`w-full px-3 py-2 text-xs font-semibold rounded-xl flex ${
                    shouldWrap ? 'items-start' : 'items-center'
                  } gap-2.5 transition-all duration-150 cursor-pointer text-left select-none group/item ${
                    isDisabled
                      ? 'opacity-40 cursor-not-allowed theme-text-muted pointer-events-none'
                      : isDanger
                      ? 'text-rose-400 hover:bg-rose-500/15 focus:bg-rose-500/15 active:bg-rose-500/20'
                      : isWarning
                      ? 'text-amber-400 hover:bg-amber-500/15 focus:bg-amber-500/15 active:bg-amber-500/20'
                      : item.active || isKeyboardHighlighted || openSubIndex === index
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold'
                      : 'theme-text-primary hover:theme-bg-elevated focus:theme-bg-elevated'
                  }`}
                  title={item.title || item.label}
                >
                  {renderIcon(
                    item.icon,
                    `w-4 h-4 shrink-0 transition-transform duration-150 group-hover/item:scale-110 ${
                      item.iconClassName || (isDanger ? 'text-rose-400' : isWarning ? 'text-amber-400' : 'theme-accent')
                    }`
                  )}
                  <div className="flex-1 min-w-0">
                    <span
                      className={`block font-semibold ${
                        shouldWrap ? 'whitespace-normal break-words leading-snug' : 'truncate'
                      }`}
                    >
                      {item.label}
                    </span>
                    {item.subtitle && (
                      <span
                        className={`text-[10px] theme-text-secondary block font-normal opacity-85 mt-0.5 ${
                          shouldWrap ? 'whitespace-normal break-words' : 'truncate'
                        }`}
                      >
                        {item.subtitle}
                      </span>
                    )}
                  </div>
                  {hasSubItems ? (
                    <ChevronRightIcon className="w-3.5 h-3.5 theme-text-secondary shrink-0 opacity-75 rtl:rotate-180" />
                  ) : item.rightElement || (item.active ? (
                    <div className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0 ml-1.5">
                      <CheckIcon className="w-2.5 h-2.5" />
                    </div>
                  ) : item.badge ? (
                    <span
                      className={`text-[10px] font-mono tracking-tight opacity-70 px-1.5 py-0.5 rounded theme-bg-sub border theme-border ${
                        item.badgeClassName || ''
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null)}
                </button>
              );
            })}

            {/* Custom Children */}
            {children}
          </div>,
          document.body
        )}

      {/* Hover Submenu Portal */}
      {isMenuOpen &&
        openSubIndex !== null &&
        subMenuPos &&
        activeItems[openSubIndex]?.subItems &&
        createPortal(
          <div
            ref={subMenuPortalRef}
            role="menu"
            onMouseEnter={clearSubCloseTimer}
            onMouseLeave={scheduleCloseSubMenu}
            style={{
              position: 'fixed',
              top: `${subMenuPos.top}px`,
              left: `${subMenuPos.left}px`,
              zIndex: 100000,
              fontFamily: 'var(--font-active, var(--font-sans, inherit))',
            }}
            className="min-w-[198px] max-w-[260px] max-h-[340px] overflow-y-auto scrollbar-none theme-radius-dropdown theme-bg-surface border-0 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16),0_4px_12px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_40px_-4px_rgba(0,0,0,0.62),0_4px_14px_-2px_rgba(0,0,0,0.40)] p-1.5 space-y-0.5 animate-scale-in select-none"
          >
            {activeItems[openSubIndex].subItems!.map((sub, subIdx) => (
              <button
                key={sub.key || sub.label || subIdx}
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  try {
                    sub.onClick?.(e);
                  } finally {
                    setOpenSubIndex(null);
                    setSubMenuPos(null);
                    closeMenu();
                  }
                }}
                className={`w-full px-3 py-2 text-xs font-semibold rounded-xl flex items-center justify-between gap-2 transition-all cursor-pointer border-0 text-start ${
                  sub.active
                    ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold'
                    : 'theme-text-primary hover:theme-bg-app'
                }`}
              >
                <span className="truncate">{sub.label}</span>
                {sub.active && (
                  <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shrink-0">
                    <CheckIcon className="w-2.5 h-2.5" />
                  </span>
                )}
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
