/**
 * Global Overlay Scrollbar Indicator (Draggable)
 * ----------------------------------------------
 * Replaces inconsistent browser-native scrollbars (and their long thumbs / arrows)
 * with a single sleek, short (32px–56px), theme-tinted draggable pill bar that:
 *  - Travels the full height/width of the actively scrolled container (no artificial track gap)
 *  - Appears while scrolling and stays visible long enough (2.5s) to hover & drag smoothly
 *  - Adapts automatically to LTR/RTL direction and active theme accent tokens
 *  - Works uniformly for window/document scroll AND every inner container (drawers, modals, tables)
 */

const MIN_THUMB_LENGTH = 32;
const MAX_THUMB_LENGTH = 56;
const THUMB_THICKNESS = 4;
const THUMB_HOVER_THICKNESS = 7;
const EDGE_INSET = 2;
const HIDE_DELAY_MS = 1400;
const BASE_PAGE_SCROLLBAR_Z = 20;

/**
 * Resolves the floating thumb z-index so page-level scroll containers (e.g. Settings split menus)
 * stay underneath global chrome/search bars (z-30 / z-40), while scroll containers inside modals,
 * drawers, or popovers stay visible just above their own host stacking layer.
 */
function resolveThumbZIndex(el: Element, isDoc: boolean): string {
  if (isDoc) return String(BASE_PAGE_SCROLLBAR_Z);

  let highestOverlayZ = 0;
  let current: Element | null = el;
  while (current && current !== document.body && current !== document.documentElement) {
    const rawZ = window.getComputedStyle(current).zIndex;
    if (rawZ && rawZ !== 'auto') {
      const parsed = parseInt(rawZ, 10);
      if (Number.isFinite(parsed) && parsed > highestOverlayZ) {
        highestOverlayZ = parsed;
      }
    }
    current = current.parentElement;
  }

  return String(highestOverlayZ >= 40 ? highestOverlayZ + 1 : BASE_PAGE_SCROLLBAR_Z);
}

interface ScrollState {
  lastScrollTop: number;
  lastScrollLeft: number;
}

interface ActiveTarget {
  el: Element;
  isDoc: boolean;
  rectTop: number;
  rectLeft: number;
  rectWidth: number;
  rectHeight: number;
  thumbLen: number;
  trackSpan: number;
  maxScroll: number;
  isRTL: boolean;
}

export function initGlobalOverlayScrollbar(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  // Prevent double initialization in StrictMode / HMR
  if (document.getElementById('spr-overlay-scrollbar-v')) {
    return () => {};
  }

  const stateMap = new WeakMap<Element, ScrollState>();
  let vHideTimer: number | null = null;
  let hHideTimer: number | null = null;
  let vHovering = false;
  let hHovering = false;
  let draggingAxis: 'v' | 'h' | null = null;
  let dragStartCoord = 0;
  let dragStartScroll = 0;
  let dragStartThumbPos = 0;
  let dragRafId: number | null = null;
  let pendingDragScroll: number | null = null;
  let activeV: ActiveTarget | null = null;
  let activeH: ActiveTarget | null = null;

  const cancelDragRaf = () => {
    if (dragRafId !== null) {
      window.cancelAnimationFrame(dragRafId);
      dragRafId = null;
    }
    pendingDragScroll = null;
  };

  const clearHideTimer = (axis: 'v' | 'h') => {
    if (axis === 'v' && vHideTimer) {
      window.clearTimeout(vHideTimer);
      vHideTimer = null;
    } else if (axis === 'h' && hHideTimer) {
      window.clearTimeout(hHideTimer);
      hHideTimer = null;
    }
  };

  const forceHide = (axis?: 'v' | 'h') => {
    const hideAxis = (a: 'v' | 'h') => {
      clearHideTimer(a);
      if (draggingAxis === a) {
        draggingAxis = null;
        cancelDragRaf();
      }
      const thumb = a === 'v' ? vThumb : hThumb;
      if (!thumb) return;
      if (a === 'v') {
        vHovering = false;
        activeV = null;
        thumb.style.width = `${THUMB_THICKNESS}px`;
      } else {
        hHovering = false;
        activeH = null;
        thumb.style.height = `${THUMB_THICKNESS}px`;
      }
      thumb.style.opacity = '0';
      thumb.style.pointerEvents = 'none';
    };
    if (axis) hideAxis(axis);
    else {
      hideAxis('v');
      hideAxis('h');
    }
  };

  const scheduleHide = (axis: 'v' | 'h') => {
    clearHideTimer(axis);
    if (draggingAxis === axis) return;
    if (axis === 'v' && vHovering) return;
    if (axis === 'h' && hHovering) return;

    const timer = window.setTimeout(() => {
      if (draggingAxis === axis) return;
      if (axis === 'v' && !vHovering && vThumb) {
        vThumb.style.opacity = '0';
        vThumb.style.pointerEvents = 'none';
      }
      if (axis === 'h' && !hHovering && hThumb) {
        hThumb.style.opacity = '0';
        hThumb.style.pointerEvents = 'none';
      }
    }, HIDE_DELAY_MS);

    if (axis === 'v') vHideTimer = timer;
    else hHideTimer = timer;
  };

  const createThumb = (axis: 'v' | 'h'): HTMLDivElement => {
    const el = document.createElement('div');
    el.id = `spr-overlay-scrollbar-${axis}`;
    el.setAttribute('aria-hidden', 'true');
    el.className = `spr-overlay-scrollbar spr-overlay-scrollbar-${axis}`;
    Object.assign(el.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: axis === 'v' ? `${THUMB_THICKNESS}px` : `${MIN_THUMB_LENGTH}px`,
      height: axis === 'h' ? `${THUMB_THICKNESS}px` : `${MIN_THUMB_LENGTH}px`,
      borderRadius: '9999px',
      pointerEvents: 'auto',
      cursor: 'grab',
      touchAction: 'none',
      zIndex: String(BASE_PAGE_SCROLLBAR_Z),
      opacity: '0',
      transition: 'opacity 0.22s ease, width 0.14s ease, height 0.14s ease, background-color 0.14s ease',
      background:
        'color-mix(in srgb, var(--accent-main, #6366f1) 48%, rgba(148, 163, 184, 0.35))',
      willChange: 'transform, opacity',
    });

    el.addEventListener('pointerenter', () => {
      if (el.style.opacity === '0') return;
      if (axis === 'v') {
        vHovering = true;
        el.style.width = `${THUMB_HOVER_THICKNESS}px`;
      } else {
        hHovering = true;
        el.style.height = `${THUMB_HOVER_THICKNESS}px`;
      }
      el.style.background =
        'color-mix(in srgb, var(--accent-main, #6366f1) 72%, rgba(148, 163, 184, 0.45))';
      clearHideTimer(axis);
    });

    el.addEventListener('pointerleave', () => {
      if (axis === 'v') {
        vHovering = false;
        if (draggingAxis !== 'v') el.style.width = `${THUMB_THICKNESS}px`;
      } else {
        hHovering = false;
        if (draggingAxis !== 'h') el.style.height = `${THUMB_THICKNESS}px`;
      }
      if (draggingAxis !== axis) {
        el.style.background =
          'color-mix(in srgb, var(--accent-main, #6366f1) 48%, rgba(148, 163, 184, 0.35))';
        scheduleHide(axis);
      }
    });

    el.addEventListener('pointerdown', (e: PointerEvent) => {
      const target = axis === 'v' ? activeV : activeH;
      if (!target || target.maxScroll <= 0) return;
      e.preventDefault();
      e.stopPropagation();

      cancelDragRaf();
      draggingAxis = axis;
      dragStartCoord = axis === 'v' ? e.clientY : e.clientX;
      dragStartScroll = axis === 'v' ? target.el.scrollTop : target.el.scrollLeft;

      if (axis === 'v') {
        const progress = Math.max(0, Math.min(1, dragStartScroll / target.maxScroll));
        dragStartThumbPos = target.rectTop + EDGE_INSET + progress * target.trackSpan;
      } else {
        const progress = Math.max(0, Math.min(1, Math.abs(dragStartScroll) / target.maxScroll));
        dragStartThumbPos = target.isRTL
          ? target.rectLeft + target.rectWidth - EDGE_INSET - target.thumbLen - progress * target.trackSpan
          : target.rectLeft + EDGE_INSET + progress * target.trackSpan;
      }

      el.style.cursor = 'grabbing';
      el.style.opacity = '1';
      el.style.transition = 'opacity 0.12s ease, background-color 0.12s ease';
      el.setPointerCapture?.(e.pointerId);
      clearHideTimer(axis);
    });

    document.body.appendChild(el);
    return el;
  };

  let vThumb: HTMLDivElement | null = null;
  let hThumb: HTMLDivElement | null = null;

  const ensureThumbs = () => {
    if (!document.body) return false;
    if (!vThumb) vThumb = createThumb('v');
    if (!hThumb) hThumb = createThumb('h');
    return true;
  };

  const applyPendingDragScroll = () => {
    dragRafId = null;
    if (!draggingAxis || pendingDragScroll === null) return;
    const target = draggingAxis === 'v' ? activeV : activeH;
    const nextScroll = pendingDragScroll;
    pendingDragScroll = null;
    if (!target) return;

    if (draggingAxis === 'v') {
      if (target.isDoc) {
        window.scrollTo({ top: nextScroll, behavior: 'auto' });
      } else {
        target.el.scrollTop = nextScroll;
      }
    } else {
      if (target.isDoc) {
        window.scrollTo({ left: nextScroll, behavior: 'auto' });
      } else {
        target.el.scrollLeft = nextScroll;
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!draggingAxis) return;
    const target = draggingAxis === 'v' ? activeV : activeH;
    if (!target || target.trackSpan <= 0) return;

    const currentCoord = draggingAxis === 'v' ? e.clientY : e.clientX;
    const deltaPx = currentCoord - dragStartCoord;

    if (draggingAxis === 'v' && vThumb) {
      const minY = target.rectTop + EDGE_INSET;
      const maxY = minY + target.trackSpan;
      const nextY = Math.max(minY, Math.min(maxY, dragStartThumbPos + deltaPx));
      const x = target.isRTL
        ? target.rectLeft + EDGE_INSET
        : target.rectLeft + target.rectWidth - EDGE_INSET - THUMB_HOVER_THICKNESS;

      // Direct 1:1 GPU transform update (zero scroll-event echo jitter)
      vThumb.style.transform = `translate3d(${Math.round(x)}px, ${nextY.toFixed(1)}px, 0)`;

      const progress = target.trackSpan > 0 ? (nextY - minY) / target.trackSpan : 0;
      pendingDragScroll = Math.max(0, Math.min(target.maxScroll, progress * target.maxScroll));
    } else if (draggingAxis === 'h' && hThumb) {
      const minX = target.rectLeft + EDGE_INSET;
      const maxX = target.rectLeft + target.rectWidth - EDGE_INSET - target.thumbLen;
      const nextX = Math.max(minX, Math.min(maxX, dragStartThumbPos + deltaPx));
      const y = target.rectTop + target.rectHeight - EDGE_INSET - THUMB_HOVER_THICKNESS;

      // Direct 1:1 GPU transform update (zero scroll-event echo jitter)
      hThumb.style.transform = `translate3d(${nextX.toFixed(1)}px, ${Math.round(y)}px, 0)`;

      const progress = target.isRTL
        ? target.trackSpan > 0
          ? (maxX - nextX) / target.trackSpan
          : 0
        : target.trackSpan > 0
        ? (nextX - minX) / target.trackSpan
        : 0;
      pendingDragScroll = target.isRTL
        ? -Math.max(0, Math.min(target.maxScroll, progress * target.maxScroll))
        : Math.max(0, Math.min(target.maxScroll, progress * target.maxScroll));
    }

    if (dragRafId === null) {
      dragRafId = window.requestAnimationFrame(applyPendingDragScroll);
    }
  };

  const onPointerUp = () => {
    if (!draggingAxis) return;
    if (pendingDragScroll !== null) {
      applyPendingDragScroll();
    } else {
      cancelDragRaf();
    }
    const released = draggingAxis;
    draggingAxis = null;
    const thumb = released === 'v' ? vThumb : hThumb;
    if (thumb) {
      thumb.style.cursor = 'grab';
      thumb.style.transition =
        'opacity 0.22s ease, width 0.14s ease, height 0.14s ease, background-color 0.14s ease';
      if (released === 'v' && !vHovering) {
        thumb.style.width = `${THUMB_THICKNESS}px`;
      } else if (released === 'h' && !hHovering) {
        thumb.style.height = `${THUMB_THICKNESS}px`;
      }
      thumb.style.background =
        'color-mix(in srgb, var(--accent-main, #6366f1) 48%, rgba(148, 163, 184, 0.35))';
    }
    scheduleHide(released);
  };

  const onScroll = (event: Event) => {
    if (!ensureThumbs() || !vThumb || !hThumb) return;

    const rawTarget = event.target;
    const isDoc = rawTarget === document || rawTarget === window;
    const el = isDoc
      ? document.scrollingElement || document.documentElement
      : rawTarget instanceof Element
      ? rawTarget
      : null;

    if (!el) return;

    const scrollTop = el.scrollTop;
    const scrollLeft = el.scrollLeft;
    const scrollHeight = el.scrollHeight;
    const scrollWidth = el.scrollWidth;
    const clientHeight = isDoc ? window.innerHeight : el.clientHeight;
    const clientWidth = isDoc ? window.innerWidth : el.clientWidth;

    const prev = stateMap.get(el) || {
      lastScrollTop: scrollTop,
      lastScrollLeft: scrollLeft,
    };

    const deltaY = Math.abs(scrollTop - prev.lastScrollTop);
    const deltaX = Math.abs(scrollLeft - prev.lastScrollLeft);
    prev.lastScrollTop = scrollTop;
    prev.lastScrollLeft = scrollLeft;
    stateMap.set(el, prev);

    const rect = isDoc
      ? {
          top: 0,
          left: 0,
          right: window.innerWidth,
          bottom: window.innerHeight,
          width: window.innerWidth,
          height: window.innerHeight,
        }
      : el.getBoundingClientRect();

    const maxScrollY = scrollHeight - clientHeight;
    const maxScrollX = scrollWidth - clientWidth;
    const isRTL =
      document.documentElement.dir === 'rtl' ||
      getComputedStyle(el).direction === 'rtl';

    // Vertical compact short draggable pill bar (skip repositioning while user drags this thumb)
    if (maxScrollY > 1 && (deltaY > 0 || deltaX === 0) && !(draggingAxis === 'v' && activeV?.el === el)) {
      const ratio = clientHeight / scrollHeight;
      const thumbH = Math.max(
        MIN_THUMB_LENGTH,
        Math.min(MAX_THUMB_LENGTH, Math.round(clientHeight * ratio * 0.45))
      );
      const trackSpan = Math.max(0, rect.height - EDGE_INSET * 2 - thumbH);
      const progress = Math.max(0, Math.min(1, scrollTop / maxScrollY));
      const y = rect.top + EDGE_INSET + progress * trackSpan;
      const thickness = vHovering || draggingAxis === 'v' ? THUMB_HOVER_THICKNESS : THUMB_THICKNESS;
      const x = isRTL
        ? rect.left + EDGE_INSET
        : rect.right - EDGE_INSET - thickness;

      activeV = {
        el,
        isDoc,
        rectTop: rect.top,
        rectLeft: rect.left,
        rectWidth: rect.width,
        rectHeight: rect.height,
        thumbLen: thumbH,
        trackSpan,
        maxScroll: maxScrollY,
        isRTL,
      };

      vThumb.style.zIndex = resolveThumbZIndex(el, isDoc);
      vThumb.style.height = `${thumbH}px`;
      vThumb.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      vThumb.style.opacity = '1';
      vThumb.style.pointerEvents = 'auto';
      scheduleHide('v');
    }

    // Horizontal compact short draggable pill bar (skip repositioning while user drags this thumb)
    if (maxScrollX > 1 && deltaX > 0 && !(draggingAxis === 'h' && activeH?.el === el)) {
      const ratio = clientWidth / scrollWidth;
      const thumbW = Math.max(
        MIN_THUMB_LENGTH,
        Math.min(MAX_THUMB_LENGTH, Math.round(clientWidth * ratio * 0.45))
      );
      const trackSpan = Math.max(0, rect.width - EDGE_INSET * 2 - thumbW);
      const absLeft = Math.abs(scrollLeft);
      const progress = Math.max(0, Math.min(1, absLeft / maxScrollX));
      const thickness = hHovering || draggingAxis === 'h' ? THUMB_HOVER_THICKNESS : THUMB_THICKNESS;
      const x = isRTL
        ? rect.right - EDGE_INSET - thumbW - progress * trackSpan
        : rect.left + EDGE_INSET + progress * trackSpan;
      const y = rect.bottom - EDGE_INSET - thickness;

      activeH = {
        el,
        isDoc,
        rectTop: rect.top,
        rectLeft: rect.left,
        rectWidth: rect.width,
        rectHeight: rect.height,
        thumbLen: thumbW,
        trackSpan,
        maxScroll: maxScrollX,
        isRTL,
      };

      hThumb.style.zIndex = resolveThumbZIndex(el, isDoc);
      hThumb.style.width = `${thumbW}px`;
      hThumb.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      hThumb.style.opacity = '1';
      hThumb.style.pointerEvents = 'auto';
      scheduleHide('h');
    }
  };

  // Immediately hide thumbs when their scroll container unmounts, hides, or route changes
  const validateActiveContainers = () => {
    if (activeV && !activeV.isDoc) {
      const r = activeV.el.getBoundingClientRect();
      if (!activeV.el.isConnected || r.width === 0 || r.height === 0) {
        forceHide('v');
      }
    }
    if (activeH && !activeH.isDoc) {
      const r = activeH.el.getBoundingClientRect();
      if (!activeH.el.isConnected || r.width === 0 || r.height === 0) {
        forceHide('h');
      }
    }
  };

  const handleRouteOrDismiss = () => forceHide();
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') forceHide();
  };

  const origPushState = window.history.pushState;
  const origReplaceState = window.history.replaceState;
  window.history.pushState = function (...args) {
    forceHide();
    return origPushState.apply(this, args);
  };
  window.history.replaceState = function (...args) {
    forceHide();
    return origReplaceState.apply(this, args);
  };

  const observer = new MutationObserver(() => {
    if (activeV || activeH) validateActiveContainers();
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    window.addEventListener('DOMContentLoaded', () => {
      if (document.body) observer.observe(document.body, { childList: true, subtree: true });
    }, { once: true });
  }

  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });
  window.addEventListener('popstate', handleRouteOrDismiss);
  window.addEventListener('hashchange', handleRouteOrDismiss);
  window.addEventListener('keydown', handleKeyDown);

  return () => {
    observer.disconnect();
    window.history.pushState = origPushState;
    window.history.replaceState = origReplaceState;
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('popstate', handleRouteOrDismiss);
    window.removeEventListener('hashchange', handleRouteOrDismiss);
    window.removeEventListener('keydown', handleKeyDown);
    clearHideTimer('v');
    clearHideTimer('h');
    cancelDragRaf();
    vThumb?.remove();
    hThumb?.remove();
  };
}
