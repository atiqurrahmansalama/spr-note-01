import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFont } from '../../context/useFont';

interface TooltipState {
  text: string;
  anchorRect: { top: number; bottom: number; left: number; width: number };
  top: number;
  left: number;
  placement: 'top' | 'bottom';
  measured: boolean;
}

const SUPPRESSED_SELECTOR = '[data-tooltip-suppress="true"], [data-sidebar-flyout-trigger="true"]';
const NATIVE_TITLE_ATTR = 'data-spr-native-title';
const SHOW_DELAY_MS = 180;
const VIEWPORT_PADDING = 10;
const ANCHOR_GAP = 8;

/**
 * GlobalTooltipLayer
 * ------------------
 * Replaces default browser OS `title` tooltips across the entire application
 * with a single zero-rerender floating pill styled consistently with the app's
 * borderless soft-surface theme (subtle shadow, crisp text, NO icons by default).
 * Strictly clamped using actual post-render DOM dimensions so no edge ever clips
 * outside the visible viewport.
 */
export const GlobalTooltipLayer: React.FC = () => {
  const { activeFont, fontRevision } = useFont();
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const restoreTitle = (el: HTMLElement | null) => {
      if (!el) return;
      const saved = el.getAttribute(NATIVE_TITLE_ATTR);
      if (saved !== null) {
        if (!el.hasAttribute('title')) {
          el.setAttribute('title', saved);
        }
        el.removeAttribute(NATIVE_TITLE_ATTR);
      }
    };

    const hideTooltip = () => {
      clearTimer();
      restoreTitle(activeElRef.current);
      activeElRef.current = null;
      setTooltip(null);
    };

    const findTitledTarget = (raw: EventTarget | null): HTMLElement | null => {
      if (!(raw instanceof Element)) return null;
      const el = raw.closest('[title], [data-tooltip], [' + NATIVE_TITLE_ATTR + ']') as HTMLElement | null;
      if (!el) return null;
      if (el.closest(SUPPRESSED_SELECTOR)) return null;
      const text = (
        el.getAttribute('data-tooltip') ||
        el.getAttribute('title') ||
        el.getAttribute(NATIVE_TITLE_ATTR) ||
        ''
      ).trim();
      if (!text) return null;
      return el;
    };

    const handlePointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const target = findTitledTarget(e.target);
      if (!target) {
        if (activeElRef.current) hideTooltip();
        return;
      }
      if (target === activeElRef.current) return;

      hideTooltip();

      const text = (
        target.getAttribute('data-tooltip') ||
        target.getAttribute('title') ||
        ''
      ).trim();
      if (!text) return;

      const rawTitle = target.getAttribute('title');
      if (rawTitle !== null) {
        target.setAttribute(NATIVE_TITLE_ATTR, rawTitle);
        target.removeAttribute('title');
      }

      activeElRef.current = target;
      timerRef.current = window.setTimeout(() => {
        if (activeElRef.current !== target || !document.body.contains(target)) {
          hideTooltip();
          return;
        }
        const rect = target.getBoundingClientRect();
        // Skip hidden or off-screen targets
        if (
          rect.width === 0 && rect.height === 0 ||
          rect.bottom < 0 ||
          rect.top > window.innerHeight ||
          rect.right < 0 ||
          rect.left > window.innerWidth
        ) {
          hideTooltip();
          return;
        }
        setTooltip({
          text,
          anchorRect: {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            width: rect.width,
          },
          top: rect.top - ANCHOR_GAP,
          left: rect.left + rect.width / 2,
          placement: 'top',
          measured: false,
        });
      }, SHOW_DELAY_MS);
    };

    const handlePointerOut = (e: PointerEvent) => {
      const current = activeElRef.current;
      if (!current) return;
      const next = e.relatedTarget as Node | null;
      if (next && current.contains(next)) return;
      hideTooltip();
    };

    document.addEventListener('pointerover', handlePointerOver, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    document.addEventListener('pointerdown', hideTooltip, true);
    document.addEventListener('scroll', hideTooltip, true);
    window.addEventListener('resize', hideTooltip);
    window.addEventListener('blur', hideTooltip);

    return () => {
      hideTooltip();
      document.removeEventListener('pointerover', handlePointerOver, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      document.removeEventListener('pointerdown', hideTooltip, true);
      document.removeEventListener('scroll', hideTooltip, true);
      window.removeEventListener('resize', hideTooltip);
      window.removeEventListener('blur', hideTooltip);
    };
  }, []);

  // Measure actual rendered tooltip box and strictly clamp inside viewport bounds
  useLayoutEffect(() => {
    if (!tooltip || tooltip.measured || !tooltipRef.current) return;
    const el = tooltipRef.current;
    const tipRect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const { anchorRect } = tooltip;

    const spaceAbove = anchorRect.top - VIEWPORT_PADDING - ANCHOR_GAP;
    const spaceBelow = vh - anchorRect.bottom - VIEWPORT_PADDING - ANCHOR_GAP;

    let placement: 'top' | 'bottom' = 'top';
    let top: number;
    if (tipRect.height <= spaceAbove || spaceAbove >= spaceBelow) {
      placement = 'top';
      top = anchorRect.top - ANCHOR_GAP - tipRect.height;
    } else {
      placement = 'bottom';
      top = anchorRect.bottom + ANCHOR_GAP;
    }
    top = Math.max(VIEWPORT_PADDING, Math.min(vh - tipRect.height - VIEWPORT_PADDING, top));

    const idealLeft = anchorRect.left + anchorRect.width / 2 - tipRect.width / 2;
    const left = Math.max(VIEWPORT_PADDING, Math.min(vw - tipRect.width - VIEWPORT_PADDING, idealLeft));

    setTooltip((prev) =>
      prev ? { ...prev, top, left, placement, measured: true } : null
    );
  }, [tooltip]);

  if (!tooltip || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={tooltipRef}
      role="tooltip"
      data-font-rev={fontRevision}
      style={{
        position: 'fixed',
        top: `${tooltip.top}px`,
        left: `${tooltip.left}px`,
        visibility: tooltip.measured ? 'visible' : 'hidden',
        maxWidth: `min(280px, calc(100vw - ${VIEWPORT_PADDING * 2}px))`,
        fontFamily: activeFont?.css || 'inherit',
      }}
      className="z-[9999] px-3 py-1.5 rounded-2xl theme-bg-surface border-0 shadow-[0_4px_14px_rgba(15,23,42,0.10)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.40)] text-xs font-semibold theme-text-primary leading-snug break-words text-center pointer-events-none select-none"
    >
      {tooltip.text}
    </div>,
    document.body
  );
};

export default GlobalTooltipLayer;
