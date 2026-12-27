/**
 * PaginatedDocumentEditor
 *
 * Authoritative Single-Host Real Browser Automatic Pagination Document Editor for SPR Note DocLab.
 *
 * Core Principles:
 * 1. Exactly ONE single authoritative editing host (contentEditable="true") for all pages.
 * 2. Visual physical A4/Letter paper cards rendered beneath the continuous editing host.
 * 3. Real DOM measurement algorithm that detects when blocks cross printable page boundaries
 *    and inserts non-canonical runtime page-jump spacers.
 * 4. 100% native browser typing, selection, caret survival, and clipboard flow across all pages.
 * 5. Persistent canonical HTML remains 100% pure and clean of runtime spacers or page shells.
 * 6. Full support for ribbon commands, tokens, headings, lists, tables, images, and undo/redo.
 */

import React, { useRef, useState, useEffect, useCallback, useMemo, memo } from 'react';
import { PageGeometryCalculator, PageGeometry } from '../geometry/PageGeometry';
import { LayoutDocumentOptions } from '../types/documentTypes';
import { MeasurementContext } from '../measurement/measurementTypes';
import { separateDocxStylesAndBody } from '../../docxStyleUtils';
import { ParagraphFragmenter } from '../fragmentation/ParagraphFragmenter';
import { TableFragmenter } from '../fragmentation/TableFragmenter';
import { ListFragmenter } from '../fragmentation/ListFragmenter';
import { EditorSerializer } from './EditorSerializer';
import { EditorHistory } from './EditorHistory';
import { EditorCommands, buildTransactionSelection } from './EditorCommands';
import { EditorDomAdapter } from './EditorDomAdapter';
import { EditorPositionMapper } from './EditorPositionMapper';
import { EditorTransaction } from './editorTypes';
import { PageBreakIcon } from '../../../ui/Icons';
import {
  RunningHeader,
  RunningFooter,
  WatermarkLayer,
  RuntimeVariableResolver,
} from '../chrome';
import { TokenInspectorPopover } from '../../components/tokens/TokenInspectorPopover';
import { extractTokenSummary } from '../../components/tokens/tokenChipRenderer';
import { captureActiveCaret } from '../../caretInsertManager';

export interface PaginatedDocumentEditorProps {
  /** Initial canonical HTML content or template body */
  htmlContent?: string;
  /** Shared document CSS styles */
  styles?: string;
  /** Whether the document is interactively editable */
  isEditable?: boolean;
  /** Callback fired when canonical document content changes */
  onContentChange?: (updatedCanonicalHtml: string) => void;
  /** Layout document options (pageSize, orientation, margin, density, etc.) */
  options?: LayoutDocumentOptions;
  /** Additional container CSS class */
  className?: string;
  /** Current page index if single-page mode */
  pageIndex?: number;
  /** Total pages count */
  totalPages?: number;
  /** Transparent background mode */
  transparentBackground?: boolean;
  /** Add next page callback */
  onAddNextPage?: () => void;
  /** Debug layout inspector flag */
  debugLayout?: boolean;
}

const PAGE_GAP_PX = 32;
const SCREEN_HEADER_HEIGHT_PX = 32;

/**
 * Recombines sibling continuation fragments back into their leading fragment
 * prior to a new measurement pass.
 */
function mergeContinuationFragments(host: HTMLElement): void {
  const continuations = Array.from(
    host.querySelectorAll<HTMLElement>(
      '[data-is-continuation="true"], [data-table-continuation="true"], [data-list-continuation="true"]'
    )
  );

  for (const el of continuations) {
    if (!el.isConnected) continue;

    const sourceId =
      el.getAttribute('data-source-node-id') ||
      el.getAttribute('data-source-id') ||
      el.getAttribute('data-node-id');

    // Strict requirement: MUST have a source identity
    if (!sourceId) {
      continue;
    }

    let prev = el.previousElementSibling as HTMLElement | null;
    while (prev && prev.getAttribute('data-spr-runtime-pagination') === 'true') {
      prev = prev.previousElementSibling as HTMLElement | null;
    }

    if (!prev) {
      continue;
    }

    const prevSourceId =
      prev.getAttribute('data-source-node-id') ||
      prev.getAttribute('data-source-id') ||
      prev.getAttribute('data-node-id') ||
      prev.id;

    const tag = el.tagName.toLowerCase();
    const prevTag = prev.tagName.toLowerCase();

    // Strict requirement: exact source ID match AND matching tag
    const matchesSource = prevSourceId && sourceId === prevSourceId && tag === prevTag;

    if (!matchesSource) {
      // Source identity does not match -> leave continuation untouched
      continue;
    }

    if (tag === 'table') {
      // Table recombination:
      // The continuation table has a repeated <thead> (skip it)
      // and a <tbody> with rows that belong back in prev's <tbody>.
      const prevTbody = prev.querySelector('tbody') || prev;
      const elTbody = el.querySelector('tbody');
      if (elTbody) {
        while (elTbody.firstChild) {
          prevTbody.appendChild(elTbody.firstChild);
        }
      } else {
        const trs = Array.from(el.querySelectorAll('tr'));
        const elThead = el.querySelector('thead');
        const elTheadTrs = elThead ? Array.from(elThead.querySelectorAll('tr')) : [];
        trs.filter((tr) => !elTheadTrs.includes(tr)).forEach((tr) => prevTbody.appendChild(tr));
      }

      const elTfoot = el.querySelector('tfoot');
      if (elTfoot) {
        const prevTfoot = prev.querySelector('tfoot');
        if (prevTfoot) prevTfoot.remove();
        prev.appendChild(elTfoot);
      }

      el.remove();
      prev.removeAttribute('data-is-fragment');
      prev.removeAttribute('data-table-continuation');
      prev.removeAttribute('data-is-continuation');
      prev.removeAttribute('data-fragment-index');
      prev.removeAttribute('data-fragment-total');
      if (prev.hasAttribute('data-orig-margin-bottom')) {
        prev.style.marginBottom = prev.getAttribute('data-orig-margin-bottom') || '';
        prev.removeAttribute('data-orig-margin-bottom');
      }
    } else if (tag === 'ul' || tag === 'ol') {
      // List recombination:
      // Move all top-level <li> elements from el to prev
      const lis = Array.from(el.querySelectorAll(':scope > li'));
      if (lis.length > 0) {
        lis.forEach((li) => prev.appendChild(li));
      } else {
        while (el.firstChild) {
          prev.appendChild(el.firstChild);
        }
      }

      el.remove();
      prev.removeAttribute('data-is-fragment');
      prev.removeAttribute('data-list-continuation');
      prev.removeAttribute('data-is-continuation');
      prev.removeAttribute('data-fragment-index');
      prev.removeAttribute('data-fragment-total');
      if (prev.hasAttribute('data-orig-margin-bottom')) {
        prev.style.marginBottom = prev.getAttribute('data-orig-margin-bottom') || '';
        prev.removeAttribute('data-orig-margin-bottom');
      }
    } else {
      // Paragraph or general block:
      while (el.firstChild) {
        prev.appendChild(el.firstChild);
      }
      el.remove();
      prev.removeAttribute('data-is-fragment');
      prev.removeAttribute('data-is-continuation');
      prev.removeAttribute('data-fragment-index');
      prev.removeAttribute('data-fragment-total');
      if (prev.hasAttribute('data-orig-margin-bottom')) {
        prev.style.marginBottom = prev.getAttribute('data-orig-margin-bottom') || '';
        prev.removeAttribute('data-orig-margin-bottom');
      }
    }
  }
}

const TOP_LEVEL_BLOCK_TAGS = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'div',
  'section',
  'article',
  'main',
  'table',
  'ul',
  'ol',
  'blockquote',
  'figure',
  'pre',
  'hr',
]);

/**
 * Groups stray consecutive top-level inline nodes (bare text, <span>, <b>, <br>, etc.)
 * directly inside the contentEditable host into a single semantic `<p>` block so:
 * 1. The coordinate paginator never skips raw text.
 * 2. `<br>`-separated lines are NOT inflated into dozens of margin-padded `<p>` blocks.
 */
function ensureTopLevelBlocksWrapped(host: HTMLElement): void {
  if (!host || typeof document === 'undefined') return;

  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  let savedStartContainer: Node | null = null;
  let savedStartOffset = 0;
  if (sel && sel.rangeCount > 0 && host.contains(sel.getRangeAt(0).startContainer)) {
    savedStartContainer = sel.getRangeAt(0).startContainer;
    savedStartOffset = sel.getRangeAt(0).startOffset;
  }

  let changed = false;
  let inlineRun: ChildNode[] = [];

  const flushInlineRun = (insertBeforeNode: ChildNode | null) => {
    if (inlineRun.length === 0) return;
    const hasMeaningfulContent = inlineRun.some((n) => {
      if (n.nodeType === Node.TEXT_NODE) return (n.textContent || '').trim().length > 0;
      if (n.nodeType === Node.ELEMENT_NODE) {
        const t = (n as HTMLElement).tagName.toLowerCase();
        return t !== 'br' || inlineRun.length > 1;
      }
      return false;
    });

    if (hasMeaningfulContent) {
      const p = document.createElement('p');
      p.style.margin = '0';
      host.insertBefore(p, insertBeforeNode);
      for (const n of inlineRun) {
        p.appendChild(n);
      }
      changed = true;
    }
    inlineRun = [];
  };

  for (const node of Array.from(host.childNodes)) {
    const isBlockEl =
      node.nodeType === Node.ELEMENT_NODE &&
      TOP_LEVEL_BLOCK_TAGS.has((node as HTMLElement).tagName.toLowerCase());
    if (isBlockEl) {
      flushInlineRun(node);
    } else if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.ELEMENT_NODE) {
      inlineRun.push(node);
    }
  }
  flushInlineRun(null);

  if (changed && savedStartContainer && sel && host.contains(savedStartContainer)) {
    try {
      const r = document.createRange();
      const maxOff =
        savedStartContainer.nodeType === Node.TEXT_NODE
          ? savedStartContainer.textContent?.length || 0
          : savedStartContainer.childNodes.length;
      r.setStart(savedStartContainer, Math.min(savedStartOffset, maxOff));
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    } catch {
      // ignore selection restore errors
    }
  }
}

/**
 * Unwraps non-atomic container wrappers (<div>, <section>, <article>, <main>) that
 * wrap block-level children — such as imported `.docx` wrappers, starter templates,
 * or pasted Word/Docs HTML — so every paragraph, heading, list, and table becomes a
 * direct paginatable child of `host` instead of trapping an entire multi-page document
 * inside one giant unsplittable container.
 */
function flattenContainerWrappers(host: HTMLElement, availHeight: number): void {
  if (!host || typeof window === 'undefined') return;

  const isDocWrapperClass = (el: HTMLElement) =>
    el.classList.contains('docx-blank-canvas') ||
    el.classList.contains('docx-parsed-body') ||
    el.classList.contains('docx-preview-content') ||
    el.classList.contains('docx-wrapper') ||
    el.classList.contains('docx');

  const hasVisibleBoxStyle = (el: HTMLElement): boolean => {
    const cs = window.getComputedStyle(el);
    if (cs.display === 'flex' || cs.display === 'inline-flex' || cs.display === 'grid' || cs.display === 'inline-grid') {
      return true;
    }
    const hasBg = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    const hasBorder =
      parseFloat(cs.borderTopWidth) > 0 ||
      parseFloat(cs.borderRightWidth) > 0 ||
      parseFloat(cs.borderBottomWidth) > 0 ||
      parseFloat(cs.borderLeftWidth) > 0;
    return Boolean(hasBg || hasBorder);
  };

  const INHERITED_PROPS = ['color', 'fontFamily', 'fontSize', 'lineHeight', 'textAlign', 'direction'] as const;

  let safety = 0;
  while (safety < 20) {
    safety += 1;
    let unwrappedAny = false;
    const directElements = Array.from(host.children).filter(
      (c): c is HTMLElement => c instanceof HTMLElement && !isRuntimeSpacer(c)
    );
    const isSingleRootWrapper = directElements.length === 1;

    for (const el of directElements) {
      const tag = el.tagName.toLowerCase();
      if (!['div', 'section', 'article', 'main'].includes(tag)) continue;
      if (isAtomicBlock(el) || isExplicitOwnBreak(el)) continue;

      const hasBlockChild = Array.from(el.children).some((ch) =>
        TOP_LEVEL_BLOCK_TAGS.has(ch.tagName.toLowerCase())
      );
      if (!hasBlockChild) continue;

      const elHeight = el.offsetHeight || 0;
      const shouldUnwrap =
        isDocWrapperClass(el) ||
        isSingleRootWrapper ||
        elHeight > availHeight ||
        !hasVisibleBoxStyle(el);

      if (!shouldUnwrap) continue;

      // Preserve inline inherited typography on unwrapped child elements
      const inlineStylesToPropagate: Array<[typeof INHERITED_PROPS[number], string]> = [];
      for (const prop of INHERITED_PROPS) {
        if (el.style[prop]) {
          inlineStylesToPropagate.push([prop, el.style[prop]]);
        }
      }

      const parent = el.parentNode;
      if (!parent) continue;

      const fragmentNodes = Array.from(el.childNodes);
      for (const childNode of fragmentNodes) {
        if (childNode instanceof HTMLElement && inlineStylesToPropagate.length > 0) {
          for (const [prop, val] of inlineStylesToPropagate) {
            if (!childNode.style[prop]) {
              childNode.style[prop] = val;
            }
          }
        }
        parent.insertBefore(childNode, el);
      }
      parent.removeChild(el);
      unwrappedAny = true;
    }

    if (!unwrappedAny) break;
  }
}

function isExplicitOwnBreak(el: HTMLElement): boolean {
  return (
    el.getAttribute('data-manual-break') === 'true' ||
    el.getAttribute('data-doclab-page-break') === 'true' ||
    el.getAttribute('data-section-break') === 'true' ||
    el.getAttribute('data-doclab-section-break') === 'true' ||
    el.classList.contains('spr-page-break') ||
    el.classList.contains('spr-section-break') ||
    el.classList.contains('docx_page_break') ||
    el.classList.contains('docx-page-break') ||
    el.classList.contains('docx_section_break') ||
    el.classList.contains('docx-section-break') ||
    /page-break-(?:after|before)\s*:\s*always/i.test(el.getAttribute('style') || '') ||
    /break-(?:after|before)\s*:\s*(?:page|section)/i.test(el.getAttribute('style') || '')
  );
}

function isManualBreakEl(el: HTMLElement): boolean {
  return (
    isExplicitOwnBreak(el) ||
    el.querySelector?.(
      '[data-manual-break="true"], [data-doclab-page-break="true"], [data-section-break="true"], .spr-page-break, .spr-section-break, .docx_page_break, .docx-page-break, .docx_section_break'
    ) !== null
  );
}

function isRuntimeSpacer(el: Element | null): el is HTMLElement {
  return Boolean(el && el.getAttribute('data-spr-runtime-pagination') === 'true');
}

function removeFollowingSpacers(el: HTMLElement): void {
  let dup = el.nextElementSibling as HTMLElement | null;
  while (isRuntimeSpacer(dup)) {
    const next = dup.nextElementSibling as HTMLElement | null;
    dup.remove();
    dup = next;
  }
}

function setSpacerBefore(el: HTMLElement, heightPx: number): { inserted: boolean; spacer: HTMLElement | null } {
  const safeH = Math.max(0, Math.round(heightPx * 10) / 10);
  const prev = el.previousElementSibling as HTMLElement | null;
  if (isRuntimeSpacer(prev)) {
    prev.style.height = `${safeH}px`;
    let dup = prev.previousElementSibling as HTMLElement | null;
    while (isRuntimeSpacer(dup)) {
      const next = dup.previousElementSibling as HTMLElement | null;
      dup.remove();
      dup = next;
    }
    return { inserted: false, spacer: prev };
  }
  const spacer = createRuntimeSpacer(safeH);
  el.parentNode?.insertBefore(spacer, el);
  return { inserted: true, spacer };
}

function setSpacerAfter(el: HTMLElement, heightPx: number): { inserted: boolean; spacer: HTMLElement | null } {
  const safeH = Math.max(0, Math.round(heightPx * 10) / 10);
  const next = el.nextElementSibling as HTMLElement | null;
  if (isRuntimeSpacer(next)) {
    next.style.height = `${safeH}px`;
    removeFollowingSpacers(next);
    return { inserted: false, spacer: next };
  }
  if (!next) return { inserted: false, spacer: null };
  const spacer = createRuntimeSpacer(safeH);
  el.parentNode?.insertBefore(spacer, next);
  return { inserted: true, spacer };
}

/**
 * Self-calibrates spacer height against the REAL rendered `targetEl.offsetTop`
 * so Page N+1 ALWAYS starts flush with the top printable margin (`0.0px` drift),
 * regardless of CSS margin collapsing, Bengali/Arabic line-height, or table borders.
 */
function calibrateSpacerToTargetY(spacer: HTMLElement | null, targetEl: HTMLElement | null, expectedTopPx: number): void {
  if (!spacer || !targetEl) return;
  const currentH = parseFloat(spacer.style.height) || 0;
  const drift = targetEl.offsetTop - expectedTopPx;
  if (Math.abs(drift) > 0.5) {
    spacer.style.height = `${Math.max(0, Math.round((currentH - drift) * 10) / 10)}px`;
  }
}

function getNextContentSibling(el: HTMLElement): HTMLElement | null {
  let cursor = el.nextElementSibling as HTMLElement | null;
  while (cursor && isRuntimeSpacer(cursor)) {
    cursor = cursor.nextElementSibling as HTMLElement | null;
  }
  return cursor;
}

function isAtomicBlock(child: HTMLElement): boolean {
  const tag = child.tagName.toLowerCase();
  return (
    tag === 'img' ||
    tag === 'svg' ||
    tag === 'figure' ||
    child.classList.contains('print-image-container') ||
    child.classList.contains('print-signature-block') ||
    child.classList.contains('print-signature-footer-container') ||
    child.classList.contains('print-avoid-break') ||
    child.classList.contains('keep-together') ||
    child.getAttribute('data-atomic') === 'true' ||
    /page-break-inside\s*:\s*avoid/i.test(child.getAttribute('style') || '') ||
    (tag === 'p' &&
      child.children.length === 1 &&
      ['img', 'svg', 'figure'].includes(child.children[0].tagName.toLowerCase()))
  );
}

/**
 * Measures real browser DOM blocks inside the single contentEditable host using
 * absolute host-relative page coordinates (ZERO cumulative margin drift across 100+ pages).
 *
 * Each physical page p (1-indexed) spans:
 *   contentTop(p)    = paddingTop + (p - 1) * pageStride
 *   contentBottom(p) = contentTop(p) + availHeight
 * where pageStride = paperHeight + PAGE_GAP_PX + SCREEN_HEADER_HEIGHT_PX.
 */
export function repaginateHostDOM(
  host: HTMLElement,
  geometry: PageGeometry,
  measurementContext?: MeasurementContext
): { totalPages: number } {
  if (!host || typeof window === 'undefined') {
    return { totalPages: 1 };
  }

  // 1. Recombine previous runtime continuation fragments before fresh coordinate pass
  mergeContinuationFragments(host);

  // 2. Strip ALL previous runtime auto-spacers upfront so current-pass spacers
  //    (especially continuation spacers!) are NEVER deleted mid-loop!
  host.querySelectorAll('[data-spr-runtime-pagination="true"]').forEach((spacer) => {
    spacer.remove();
  });

  const paperHeight = geometry.paperDimensionsPx.height;
  const marginTop = geometry.marginsPx.top;
  const marginBottom = geometry.marginsPx.bottom;
  const headerHeight = Math.max(0, geometry.headerAreaPx?.height || 0);
  const footerHeight = Math.max(0, geometry.footerAreaPx?.height || 0);
  const availHeight =
    geometry.availableContentHeightPx ||
    Math.max(120, paperHeight - marginTop - marginBottom - headerHeight - footerHeight);
  const pageStride = paperHeight + PAGE_GAP_PX + SCREEN_HEADER_HEIGHT_PX;
  const paddingTop = marginTop + headerHeight;

  // 3. Unwrap non-atomic container wrappers (<div>, <section>, .docx-parsed-body, etc.)
  //    so multi-page documents & starter templates paginate block-by-block instead of
  //    rendering inside a single giant unsplittable wrapper.
  flattenContainerWrappers(host, availHeight);

  // 4. Wrap any top-level inline/bare-text runs (including any exposed by unwrapping)
  ensureTopLevelBlocksWrapped(host);

  const contentTopOfPage = (pageNum: number) => paddingTop + (pageNum - 1) * pageStride;
  const contentBottomOfPage = (pageNum: number) => contentTopOfPage(pageNum) + availHeight;

  // Build authoritative measurement context matching the live paper width & typography
  const computedHost = window.getComputedStyle(host);
  const ctx: MeasurementContext = measurementContext || {
    containerWidth: geometry.availableContentWidthPx || host.clientWidth || 602,
    containerHeight: availHeight,
    margins: geometry.marginsPx,
    fontSizePx: parseFloat(computedHost.fontSize) || 14,
    fontFamily: computedHost.fontFamily || undefined,
    lineHeight: parseFloat(computedHost.lineHeight)
      ? parseFloat(computedHost.lineHeight) / Math.max(1, parseFloat(computedHost.fontSize) || 14)
      : 1.5,
    scale: 1,
  };

  // Helper: get real element box top/bottom relative to `host` top edge in unscaled CSS px
  const getRelMetrics = (el: HTMLElement) => {
    const cs = window.getComputedStyle(el);
    const mTop = parseFloat(cs.marginTop) || 0;
    const mBottom = parseFloat(cs.marginBottom) || 0;
    const top = el.offsetTop;
    const height = Math.max(el.offsetHeight || 0, 1);
    return { top, bottom: top + height, height, mTop, mBottom };
  };

  // Clean leading spacers on page 1
  while (isRuntimeSpacer(host.firstElementChild)) {
    host.firstElementChild.remove();
  }

  let currentPage = 1;
  let safetyLoop = 0;

  // Helper: push an unsplit block cleanly to top of next page (flush with printable top margin)
  const pushBlockToNextPage = (el: HTMLElement, blockMetrics: ReturnType<typeof getRelMetrics>): number => {
    const nextStart = contentTopOfPage(currentPage + 1);
    const prevVisibleBottom = (() => {
      let prev = el.previousElementSibling as HTMLElement | null;
      while (isRuntimeSpacer(prev)) {
        prev = prev.previousElementSibling as HTMLElement | null;
      }
      if (!prev) return paddingTop;
      return prev.offsetTop + prev.offsetHeight;
    })();
    const needed = Math.max(0, nextStart - prevVisibleBottom - blockMetrics.mTop);
    const { inserted, spacer } = setSpacerBefore(el, needed);
    calibrateSpacerToTargetY(spacer, el, nextStart);
    currentPage += 1;

    // Handle genuinely oversized atomic blocks spanning >1 full page
    if (blockMetrics.height > availHeight) {
      const pagesSpanned = Math.max(1, Math.ceil(blockMetrics.height / availHeight));
      currentPage += pagesSpanned - 1;
      const nextSib = getNextContentSibling(el);
      if (nextSib) {
        const afterNextStart = contentTopOfPage(currentPage + 1);
        const afterNextTopM = parseFloat(window.getComputedStyle(nextSib).marginTop) || 0;
        const elEnd = el.offsetTop + el.offsetHeight;
        const afterRes = setSpacerAfter(el, Math.max(0, afterNextStart - elEnd - afterNextTopM));
        calibrateSpacerToTargetY(afterRes.spacer, nextSib, afterNextStart);
        currentPage += 1;
      }
    }
    return inserted ? 1 : 0;
  };

  // Helper: insert a continuation slice right after `child` at the exact top of `currentPage + 1`
  const insertContinuationAtNextPage = (
    child: HTMLElement,
    contEl: HTMLElement
  ): void => {
    // Eliminate phantom gap between split halves (restored cleanly on merge)
    if (!child.hasAttribute('data-orig-margin-bottom')) {
      child.setAttribute('data-orig-margin-bottom', child.style.marginBottom || '');
    }
    child.style.marginBottom = '0px';
    contEl.style.marginTop = '0px';

    const nextStart = contentTopOfPage(currentPage + 1);
    const firstBottom = child.offsetTop + child.offsetHeight;
    const spacerH = Math.max(0, nextStart - firstBottom);
    const spacer = createRuntimeSpacer(spacerH);
    child.parentNode?.insertBefore(spacer, child.nextSibling);
    child.parentNode?.insertBefore(contEl, spacer.nextSibling);
    calibrateSpacerToTargetY(spacer, contEl, nextStart);
    currentPage += 1;
  };

  for (let i = 0; i < host.children.length; i++) {
    if (++safetyLoop > 5000) break;

    const child = host.children[i] as HTMLElement;
    if (!child || isRuntimeSpacer(child)) continue;

    // Manual / Section Page Break
    if (isManualBreakEl(child)) {
      const nextSib = getNextContentSibling(child);
      if (nextSib) {
        const nextStart = contentTopOfPage(currentPage + 1);
        const nextTopM = parseFloat(window.getComputedStyle(nextSib).marginTop) || 0;
        const breakBottom = child.offsetTop + child.offsetHeight;
        const brRes = setSpacerAfter(child, Math.max(0, nextStart - breakBottom - nextTopM));
        calibrateSpacerToTargetY(brRes.spacer, nextSib, nextStart);
      }
      currentPage += 1;
      continue;
    }

    const metrics = getRelMetrics(child);
    const pageStart = contentTopOfPage(currentPage);
    const pageEnd = contentBottomOfPage(currentPage);
    const isAtPageTop = metrics.top <= pageStart + 4;
    const remainingOnPage = Math.max(0, pageEnd - metrics.top);
    const tag = child.tagName.toLowerCase();

    // MS Word / Google Docs keepWithNext orphan heading protection:
    // If a heading leaves fewer than 48px for its following paragraph/block, push heading down with it.
    const isHeading = /^h[1-6]$/.test(tag);
    if (isHeading && !isAtPageTop && metrics.bottom <= pageEnd + 1) {
      const spaceAfterHeading = pageEnd - metrics.bottom;
      if (spaceAfterHeading < 48 && getNextContentSibling(child)) {
        i += pushBlockToNextPage(child, metrics);
        continue;
      }
    }

    // Fits comfortably inside the current physical sheet
    if (metrics.bottom <= pageEnd + 1) {
      continue;
    }

    // Block overflows current page!
    let splitSuccess = false;

    if (isAtomicBlock(child)) {
      if (!isAtPageTop) {
        i += pushBlockToNextPage(child, metrics);
      } else if (metrics.height > availHeight) {
        // Oversized atomic block starting at page top
        const pagesSpanned = Math.max(1, Math.ceil(metrics.height / availHeight));
        currentPage += pagesSpanned - 1;
        const nextSib = getNextContentSibling(child);
        if (nextSib) {
          const afterNextStart = contentTopOfPage(currentPage + 1);
          const afterNextTopM = parseFloat(window.getComputedStyle(nextSib).marginTop) || 0;
          const afterRes = setSpacerAfter(child, Math.max(0, afterNextStart - metrics.bottom - afterNextTopM));
          calibrateSpacerToTargetY(afterRes.spacer, nextSib, afterNextStart);
          currentPage += 1;
        }
      }
      splitSuccess = true;
    } else if (tag === 'table') {
      const targetHeight = isAtPageTop ? availHeight : Math.max(24, remainingOnPage - 2);
      const splitRes = TableFragmenter.splitTable(child, targetHeight, ctx);

      if (
        splitRes.isSplit &&
        splitRes.firstFragmentHtml &&
        splitRes.remainingFragmentHtml &&
        splitRes.rowsOnFirstPage > 0
      ) {
        const temp1 = document.createElement('div');
        temp1.innerHTML = splitRes.firstFragmentHtml;
        const firstEl = (temp1.querySelector('table') || temp1.firstElementChild) as HTMLElement | null;

        const temp2 = document.createElement('div');
        temp2.innerHTML = splitRes.remainingFragmentHtml;
        const contEl = (temp2.querySelector('table') || temp2.firstElementChild) as HTMLElement | null;

        if (firstEl && contEl) {
          const sourceId =
            child.getAttribute('data-source-node-id') ||
            child.getAttribute('data-source-id') ||
            child.id ||
            `table_${Date.now()}_${i}`;

          child.innerHTML = firstEl.innerHTML;
          Array.from(firstEl.attributes).forEach((attr) => {
            child.setAttribute(attr.name, attr.value);
          });
          child.setAttribute('data-source-node-id', sourceId);
          child.setAttribute('data-source-id', sourceId);
          child.setAttribute('data-is-fragment', 'true');

          contEl.setAttribute('data-source-node-id', sourceId);
          contEl.setAttribute('data-source-id', sourceId);
          contEl.setAttribute('data-is-continuation', 'true');
          contEl.setAttribute('data-table-continuation', 'true');

          insertContinuationAtNextPage(child, contEl);
          i += 1; // Advance past spacer so next loop visits contEl
          splitSuccess = true;
        }
      }
    } else if (tag === 'ul' || tag === 'ol') {
      const targetHeight = isAtPageTop ? availHeight : Math.max(24, remainingOnPage - 2);
      const splitRes = ListFragmenter.splitList(child, targetHeight, ctx);

      if (
        splitRes.isSplit &&
        splitRes.firstFragmentHtml &&
        splitRes.remainingFragmentHtml &&
        splitRes.itemsOnFirstPage > 0
      ) {
        const temp1 = document.createElement('div');
        temp1.innerHTML = splitRes.firstFragmentHtml;
        const firstEl = temp1.firstElementChild as HTMLElement | null;

        const temp2 = document.createElement('div');
        temp2.innerHTML = splitRes.remainingFragmentHtml;
        const contEl = temp2.firstElementChild as HTMLElement | null;

        if (firstEl && contEl) {
          const sourceId =
            child.getAttribute('data-source-node-id') ||
            child.getAttribute('data-source-id') ||
            child.id ||
            `list_${Date.now()}_${i}`;

          child.innerHTML = firstEl.innerHTML;
          Array.from(firstEl.attributes).forEach((attr) => {
            child.setAttribute(attr.name, attr.value);
          });
          child.setAttribute('data-source-node-id', sourceId);
          child.setAttribute('data-source-id', sourceId);
          child.setAttribute('data-is-fragment', 'true');

          contEl.setAttribute('data-source-node-id', sourceId);
          contEl.setAttribute('data-source-id', sourceId);
          contEl.setAttribute('data-is-continuation', 'true');
          contEl.setAttribute('data-list-continuation', 'true');

          insertContinuationAtNextPage(child, contEl);
          i += 1;
          splitSuccess = true;
        }
      }
    } else {
      const isSplittable =
        ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div'].includes(tag) &&
        !child.querySelector('table, img, svg, figure, .print-signature-block');

      if (isSplittable && (remainingOnPage >= 24 || isAtPageTop)) {
        const targetHeight = isAtPageTop ? availHeight : Math.max(24, remainingOnPage - 2);
        const splitRes = ParagraphFragmenter.splitParagraph(child, targetHeight, ctx);

        if (splitRes.isSplit && splitRes.firstFragmentHtml && splitRes.remainingFragmentHtml) {
          const temp1 = document.createElement('div');
          temp1.innerHTML = splitRes.firstFragmentHtml;
          const firstEl = temp1.firstElementChild as HTMLElement | null;

          const temp2 = document.createElement('div');
          temp2.innerHTML = splitRes.remainingFragmentHtml;
          const contEl = temp2.firstElementChild as HTMLElement | null;

          if (firstEl && contEl) {
            const sourceId =
              child.getAttribute('data-source-node-id') ||
              child.getAttribute('data-source-id') ||
              child.getAttribute('data-node-id') ||
              (child.id && !child.id.startsWith('fragment-') ? child.id : null) ||
              firstEl.getAttribute('data-source-node-id') ||
              firstEl.getAttribute('data-source-id') ||
              `p_${Date.now()}_${i}`;

            const isAlreadyContinuation = child.getAttribute('data-is-continuation') === 'true';

            child.innerHTML = firstEl.innerHTML;
            Array.from(firstEl.attributes).forEach((attr) => {
              child.setAttribute(attr.name, attr.value);
            });
            child.setAttribute('data-source-node-id', sourceId);
            child.setAttribute('data-source-id', sourceId);
            child.setAttribute('data-is-fragment', 'true');
            if (isAlreadyContinuation) {
              child.setAttribute('data-is-continuation', 'true');
            } else {
              child.removeAttribute('data-is-continuation');
            }

            contEl.setAttribute('data-source-node-id', sourceId);
            contEl.setAttribute('data-source-id', sourceId);
            contEl.setAttribute('data-is-fragment', 'true');
            contEl.setAttribute('data-is-continuation', 'true');

            insertContinuationAtNextPage(child, contEl);
            i += 1;
            splitSuccess = true;
          }
        }
      }
    }

    if (!splitSuccess && !isAtPageTop) {
      i += pushBlockToNextPage(child, metrics);
    }
  }

  // Strip trailing empty spacers
  while (isRuntimeSpacer(host.lastElementChild)) {
    host.lastElementChild.remove();
  }

  return { totalPages: Math.max(1, currentPage) };
}

export function createRuntimeSpacer(heightPx: number): HTMLElement {
  const spacer = document.createElement('div');
  spacer.setAttribute('data-spr-runtime-pagination', 'true');
  spacer.setAttribute('contenteditable', 'false');
  spacer.className = 'spr-runtime-page-spacer select-none pointer-events-none print:hidden';
  spacer.style.height = `${Math.max(0, heightPx)}px`;
  spacer.style.width = '100%';
  spacer.style.display = 'block';
  spacer.style.flexShrink = '0';
  spacer.style.fontSize = '0';
  spacer.style.lineHeight = '0';
  spacer.style.overflow = 'hidden';
  spacer.style.border = '0';
  spacer.style.userSelect = 'none';
  spacer.style.pointerEvents = 'none';
  spacer.style.margin = '0';
  spacer.style.padding = '0';
  return spacer;
}

export const PaginatedDocumentEditorComponent: React.FC<PaginatedDocumentEditorProps> = ({
  htmlContent = '<p><br></p>',
  styles = '',
  isEditable = true,
  onContentChange,
  options = {},
  className = '',
}) => {
  // Authoritative logical editing host ref
  const editorHostRef = useRef<HTMLDivElement>(null);
  const isInternalChangeRef = useRef<boolean>(false);
  const isFocusedRef = useRef<boolean>(false);
  const isComposingRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<any>(null);
  const repaginateTimerRef = useRef<any>(null);
  const lastExportedHtmlRef = useRef<string | null>(null);
  const savedSelectionBookmarkRef = useRef<any>(null);
  const pendingLogicalSelectionRef = useRef<any>(null);

  // Total pages derived from real DOM geometry
  const [totalPagesCount, setTotalPagesCount] = useState<number>(1);

  // Active token inspector popover state
  const [activeInspectorToken, setActiveInspectorToken] = useState<{
    element: HTMLElement;
    rawToken: string;
    rect: DOMRect;
    displayLabel?: string;
    category?: string;
    isPinned?: boolean;
  } | null>(null);
  const activeInspectorTokenRef = useRef(activeInspectorToken);
  activeInspectorTokenRef.current = activeInspectorToken;
  const tokenHoverTimerRef = useRef<any>(null);

  const clearTokenHoverTimer = useCallback(() => {
    if (tokenHoverTimerRef.current) {
      clearTimeout(tokenHoverTimerRef.current);
      tokenHoverTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTokenHoverTimer();
    };
  }, [clearTokenHoverTimer]);

  // 1. Separate styles and clean canonical body
  const { styles: extractedStyles, body: extractedBody } = useMemo(() => {
    return separateDocxStylesAndBody(htmlContent || '');
  }, [htmlContent]);

  const cleanCanonicalBody = useMemo(() => {
    const raw = extractedBody && extractedBody.trim() ? extractedBody : '<p><br></p>';
    return EditorSerializer.sanitize(raw);
  }, [extractedBody]);

  const activeStyles = useMemo(() => {
    const raw = styles || extractedStyles || '';
    return raw.replace(/<\/?style\b[^>]*>/gi, '').trim();
  }, [styles, extractedStyles]);

  // History Manager
  const historyRef = useRef<EditorHistory>(new EditorHistory(cleanCanonicalBody));

  // Page geometry from centralized PageGeometryCalculator
  const pageGeometry = useMemo(() => {
    return PageGeometryCalculator.calculate({
      pageSize: options.pageSize || 'A4',
      orientation: options.orientation || 'PORTRAIT',
      margin: options.margin || 'NORMAL',
      customMarginsMm: options.customMarginsMm,
      pageProperties: options.pageProperties,
      density: options.density || 'NORMAL',
    });
  }, [
    options.pageSize,
    options.orientation,
    options.margin,
    options.customMarginsMm,
    options.pageProperties,
    options.density,
  ]);

  // Save current logical selection bookmark
  const saveSelection = useCallback(() => {
    if (!editorHostRef.current) return;
    try {
      const bookmark = EditorPositionMapper.captureLogicalSelection(editorHostRef.current);
      if (bookmark) {
        savedSelectionBookmarkRef.current = bookmark;
      }
    } catch {
      // ignore
    }
  }, []);

  // Real DOM Pagination trigger
  const runPaginationPass = useCallback(() => {
    if (!editorHostRef.current) return;
    // LIVE TYPING / IME GUARD: Never mutate DOM while user is composing
    if (isComposingRef.current) {
      return;
    }

    try {
      const host = editorHostRef.current;
      const hasFocus =
        typeof document !== 'undefined' &&
        (document.activeElement === host || host.contains(document.activeElement));

      // Selection safety check: ensure selection is valid and strictly inside host before capturing
      let savedSel: any = null;
      if (pendingLogicalSelectionRef.current) {
        savedSel = pendingLogicalSelectionRef.current;
        pendingLogicalSelectionRef.current = null;
      } else if (hasFocus) {
        try {
          const sel = typeof window !== 'undefined' ? window.getSelection() : null;
          if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            if (host.contains(range.startContainer) && host.contains(range.endContainer)) {
              savedSel = EditorPositionMapper.captureLogicalSelection(host);
            }
          }
        } catch {
          savedSel = null;
        }
        if (!savedSel && savedSelectionBookmarkRef.current) {
          savedSel = savedSelectionBookmarkRef.current;
        }
      } else {
        savedSel = savedSelectionBookmarkRef.current;
      }

      const res = repaginateHostDOM(host, pageGeometry);
      setTotalPagesCount(res.totalPages);

      if (savedSel && hasFocus) {
        try {
          EditorPositionMapper.restoreLogicalSelection(host, savedSel, { restoreScroll: false });
          // Smoothly scroll caret into view when typing pushes content across a page break (MS Word / Google Docs UX)
          const sel = typeof window !== 'undefined' ? window.getSelection() : null;
          if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            const rects = range.getClientRects();
            const caretRect = rects.length > 0 ? rects[rects.length - 1] : range.getBoundingClientRect();
            const scrollContainer = host.closest('.universal-print-canvas-wrapper') as HTMLElement | null;
            if (scrollContainer && caretRect && (caretRect.top !== 0 || caretRect.bottom !== 0)) {
              const containerRect = scrollContainer.getBoundingClientRect();
              const pad = 48;
              if (caretRect.bottom > containerRect.bottom - pad) {
                scrollContainer.scrollTop += caretRect.bottom - (containerRect.bottom - pad);
              } else if (caretRect.top < containerRect.top + pad) {
                scrollContainer.scrollTop -= (containerRect.top + pad) - caretRect.top;
              }
            }
          }
        } catch (selErr) {
          // Selection restoration exception must never crash or block input
          console.warn('Selection restoration warning:', selErr);
        }
      }
    } catch (e) {
      console.warn('Pagination calculation error:', e);
    }
  }, [pageGeometry]);

  const schedulePaginationPass = useCallback((delayMs: number = 90) => {
    // If actively composing, defer DOM pagination until compositionend
    if (isComposingRef.current) {
      return;
    }
    if (repaginateTimerRef.current) {
      clearTimeout(repaginateTimerRef.current);
    }
    repaginateTimerRef.current = setTimeout(() => {
      runPaginationPass();
    }, delayMs);
  }, [runPaginationPass]);

  // Centralized Transaction Dispatcher
  const dispatchTransaction = useCallback(
    (tx: EditorTransaction) => {
      isInternalChangeRef.current = true;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (tx.selection) {
        const targetSel = tx.selection.logical || tx.selection;
        savedSelectionBookmarkRef.current = targetSel;
        pendingLogicalSelectionRef.current = targetSel;
      }
      const cleanHtml = EditorSerializer.sanitize(tx.canonicalHtml);
      historyRef.current.push(tx);
      lastExportedHtmlRef.current = cleanHtml;

      const finalExportHtml = activeStyles
        ? `<style>${activeStyles}</style>\n${cleanHtml}`
        : cleanHtml;

      onContentChange?.(finalExportHtml);
      schedulePaginationPass(0);
    },
    [activeStyles, onContentChange, schedulePaginationPass]
  );

  const isInitializedRef = useRef<boolean>(false);
  const previousExternalBodyRef = useRef<string>('');

  // Synchronize incoming canonical HTML content into authoritative single host on mount & external changes
  useEffect(() => {
    if (!editorHostRef.current) return;

    // 1. Initial Mount: populate single host and run initial pagination
    if (!isInitializedRef.current) {
      isInitializedRef.current = true;
      previousExternalBodyRef.current = cleanCanonicalBody;
      editorHostRef.current.innerHTML = cleanCanonicalBody;
      EditorDomAdapter.autoConvertMustacheTokensInHost(editorHostRef.current);
      historyRef.current = new EditorHistory(cleanCanonicalBody);
      lastExportedHtmlRef.current = EditorSerializer.sanitize(editorHostRef.current.innerHTML);
      runPaginationPass();
      return;
    }

    // 2. If this change was triggered internally by user typing/IME/popover in this component, skip overwriting
    if (isInternalChangeRef.current) {
      isInternalChangeRef.current = false;
      previousExternalBodyRef.current = cleanCanonicalBody;
      return;
    }

    // 3. Skip if incoming cleanCanonicalBody is identical to previous external state
    if (previousExternalBodyRef.current === cleanCanonicalBody) {
      return;
    }
    previousExternalBodyRef.current = cleanCanonicalBody;

    // 4. Skip if incoming cleanCanonicalBody is an echo of what this editor just exported
    if (cleanCanonicalBody === lastExportedHtmlRef.current) {
      return;
    }

    const currentHostSanitized = EditorSerializer.sanitize(editorHostRef.current.innerHTML);
    if (currentHostSanitized !== cleanCanonicalBody) {
      editorHostRef.current.innerHTML = cleanCanonicalBody;
      EditorDomAdapter.autoConvertMustacheTokensInHost(editorHostRef.current);
      historyRef.current = new EditorHistory(cleanCanonicalBody);
      lastExportedHtmlRef.current = cleanCanonicalBody;
      runPaginationPass();
    }
  }, [cleanCanonicalBody, runPaginationPass]);

  // Dynamic layout & media observers to trigger pagination when fonts, images, or container dimensions update
  useEffect(() => {
    if (!editorHostRef.current) return;
    const host = editorHostRef.current;

    // 1. ResizeObserver — only re-paginate when WIDTH changes (never on our own spacer height mutations!)
    let ro: ResizeObserver | null = null;
    let lastObservedWidth = host.offsetWidth;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver((entries) => {
        const nextWidth = entries[0]?.contentRect?.width ?? host.offsetWidth;
        if (Math.abs(nextWidth - lastObservedWidth) >= 1) {
          lastObservedWidth = nextWidth;
          schedulePaginationPass(60);
        }
      });
      ro.observe(host);
    }

    // 2. Window resize listener
    const handleWindowResize = () => {
      schedulePaginationPass();
    };

    // 3. Image / Media load event listener (capture phase)
    const handleMediaLoad = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'IMG' || target.tagName === 'IFRAME' || target.tagName === 'OBJECT')) {
        schedulePaginationPass();
      }
    };

    // 4. Web fonts ready listener
    if (typeof document !== 'undefined' && (document as any).fonts && typeof (document as any).fonts.ready?.then === 'function') {
      (document as any).fonts.ready.then(() => {
        schedulePaginationPass();
      }).catch(() => {});
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleWindowResize);
    }
    host.addEventListener('load', handleMediaLoad, true);

    // Initial micro-pass to ensure fonts and layout have settled
    const rafId = typeof requestAnimationFrame !== 'undefined'
      ? requestAnimationFrame(() => {
          runPaginationPass();
        })
      : null;

    return () => {
      if (ro) ro.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleWindowResize);
      }
      host.removeEventListener('load', handleMediaLoad, true);
      if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(rafId);
      }
    };
  }, [schedulePaginationPass, runPaginationPass]);

  // Composition Lifecycle Event Handlers (IME / CJK / Accents / Live Typing Safety)
  const handleCompositionStart = useCallback((e: React.CompositionEvent<HTMLDivElement>) => {
    isComposingRef.current = true;
    if (repaginateTimerRef.current) {
      clearTimeout(repaginateTimerRef.current);
      repaginateTimerRef.current = null;
    }
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const handleCompositionUpdate = useCallback((e: React.CompositionEvent<HTMLDivElement>) => {
    isComposingRef.current = true;
  }, []);

  const handleCompositionEnd = useCallback((e: React.CompositionEvent<HTMLDivElement>) => {
    isComposingRef.current = false;
    // Single controlled debounced pagination and synchronization pass after composition completes
    if (editorHostRef.current) {
      EditorDomAdapter.autoConvertMustacheTokensInHost(editorHostRef.current);
    }
    saveSelection();
    schedulePaginationPass();

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      if (!editorHostRef.current || isComposingRef.current) return;
      try {
        const rawDom = editorHostRef.current.innerHTML;
        const cleanHtml = EditorSerializer.sanitize(rawDom);
        const doc = EditorSerializer.toCanonicalDocument(cleanHtml);

        dispatchTransaction({
          doc,
          canonicalHtml: cleanHtml,
          origin: 'typing',
          timestamp: Date.now(),
          description: 'Composition input',
        });
      } catch (err) {
        console.warn('Composition commit error:', err);
      }
    }, 150);
  }, [saveSelection, schedulePaginationPass, dispatchTransaction]);

  // Focus & Blur Handlers
  const handleFocus = useCallback(() => {
    if (!isEditable) return;
    isFocusedRef.current = true;
    saveSelection();
  }, [isEditable, saveSelection]);

  const handleBlur = useCallback(() => {
    if (!isEditable || !editorHostRef.current) return;
    isFocusedRef.current = false;
    saveSelection();

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const currentRaw = editorHostRef.current.innerHTML;
    const cleanHtml = EditorSerializer.sanitize(currentRaw);
    lastExportedHtmlRef.current = cleanHtml;

    const finalExportHtml = activeStyles
      ? `<style>${activeStyles}</style>\n${cleanHtml}`
      : cleanHtml;

    onContentChange?.(finalExportHtml);
    runPaginationPass();
  }, [isEditable, saveSelection, activeStyles, onContentChange, runPaginationPass]);

  // Native Input Handler with Immediate and Debounced Synchronization
  const handleInput = useCallback(() => {
    if (!isEditable || !editorHostRef.current) return;
    isInternalChangeRef.current = true;

    // During active IME composition, defer pagination and synchronization until compositionend
    if (isComposingRef.current) {
      return;
    }

    // Auto-convert any completed {{...}} into interactive capsule pills instantly
    EditorDomAdapter.autoConvertMustacheTokensInHost(editorHostRef.current);

    saveSelection();

    // Trigger immediate micro-pass for fast visual feedback
    schedulePaginationPass();

    // Instant zero-delay export on every keystroke (0ms latency for crash/reload resilience)
    try {
      const activeSel = EditorPositionMapper.captureLogicalSelection(editorHostRef.current);
      if (activeSel) {
        savedSelectionBookmarkRef.current = activeSel;
      }
      const rawDom = editorHostRef.current.innerHTML;
      const cleanHtml = EditorSerializer.sanitize(rawDom);
      lastExportedHtmlRef.current = cleanHtml;
      const finalExportHtml = activeStyles
        ? `<style>${activeStyles}</style>\n${cleanHtml}`
        : cleanHtml;
      onContentChange?.(finalExportHtml);
    } catch (e) {
      console.warn('Immediate content sync error:', e);
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      if (!editorHostRef.current || isComposingRef.current) return;
      try {
        const currentSel =
          EditorPositionMapper.captureLogicalSelection(editorHostRef.current) ||
          savedSelectionBookmarkRef.current;
        const rawDom = editorHostRef.current.innerHTML;
        const cleanHtml = EditorSerializer.sanitize(rawDom);
        const doc = EditorSerializer.toCanonicalDocument(cleanHtml);

        dispatchTransaction({
          doc,
          canonicalHtml: cleanHtml,
          selection: buildTransactionSelection(editorHostRef.current, currentSel),
          origin: 'typing',
          timestamp: Date.now(),
          description: 'Typing input',
        });
      } catch (err) {
        console.warn('Typing input transaction error:', err);
      }
    }, 150);
  }, [isEditable, saveSelection, schedulePaginationPass, activeStyles, onContentChange, dispatchTransaction]);

  // Flush any pending changes synchronously before window unloads
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (!editorHostRef.current) return;
      try {
        const rawDom = editorHostRef.current.innerHTML;
        const cleanHtml = EditorSerializer.sanitize(rawDom);
        const finalExportHtml = activeStyles
          ? `<style>${activeStyles}</style>\n${cleanHtml}`
          : cleanHtml;
        onContentChange?.(finalExportHtml);
      } catch {}
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', handleBeforeUnload);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', handleBeforeUnload);
      }
    };
  }, [activeStyles, onContentChange]);

  // Native Keydown Handler (Enter, Ctrl+Enter, Ctrl+Z, Ctrl+Y, Tab)
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isEditable || !editorHostRef.current) return;

      // Do not interfere with native IME composition key events
      if (e.nativeEvent.isComposing || isComposingRef.current) {
        return;
      }

      // Ctrl+Enter or Cmd+Enter: Insert explicit manual page break
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        e.stopPropagation();
        const tx = EditorCommands.insertManualPageBreak(editorHostRef.current);
        dispatchTransaction(tx);
        return;
      }

      // Enter (normal): Split block or create logical paragraph
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        const tx = EditorCommands.insertParagraph(editorHostRef.current);
        dispatchTransaction(tx);
        return;
      }

      // Backspace at start of a block on Page 2+: cleanly step across runtime auto-spacer onto Page 1
      if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const sel = typeof window !== 'undefined' ? window.getSelection() : null;
        if (sel && sel.isCollapsed && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          const host = editorHostRef.current;
          const blockEl = EditorDomAdapter.findEnclosingBlockElement(host, range.startContainer);
          if (blockEl && blockEl.parentElement === host) {
            const preRange = document.createRange();
            preRange.selectNodeContents(blockEl);
            preRange.setEnd(range.startContainer, range.startOffset);
            const atBlockStart = preRange.toString().length === 0;
            if (atBlockStart && isRuntimeSpacer(blockEl.previousElementSibling)) {
              const prevSpacer = blockEl.previousElementSibling as HTMLElement;
              let prevContent = prevSpacer.previousElementSibling as HTMLElement | null;
              while (isRuntimeSpacer(prevContent)) {
                prevContent = prevContent.previousElementSibling as HTMLElement | null;
              }
              if (prevContent && !isManualBreakEl(prevContent)) {
                e.preventDefault();
                e.stopPropagation();
                prevSpacer.remove();
                const caretPoint = document.createRange();
                caretPoint.selectNodeContents(prevContent);
                caretPoint.collapse(false);
                sel.removeAllRanges();
                sel.addRange(caretPoint);
                const isCont = blockEl.getAttribute('data-is-continuation') === 'true';
                if (!isCont) {
                  // Merge non-empty text of blockEl into prevContent cleanly
                  while (blockEl.firstChild) {
                    if (blockEl.firstChild.nodeName.toLowerCase() === 'br' && !blockEl.textContent?.trim()) {
                      blockEl.firstChild.remove();
                    } else {
                      prevContent.appendChild(blockEl.firstChild);
                    }
                  }
                  blockEl.remove();
                }
                handleInput();
                schedulePaginationPass(0);
                return;
              }
            }
          }
        }
      }

      // Ctrl+Z: Undo
      if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        const checkpoint = historyRef.current.undoCheckpoint();
        if (checkpoint && editorHostRef.current) {
          editorHostRef.current.innerHTML = checkpoint.html;
          isInternalChangeRef.current = true;
          lastExportedHtmlRef.current = checkpoint.html;
          const targetSel = checkpoint.selection?.logical || checkpoint.selection;
          if (targetSel) {
            pendingLogicalSelectionRef.current = targetSel;
            savedSelectionBookmarkRef.current = targetSel;
            EditorPositionMapper.restoreLogicalSelection(editorHostRef.current, targetSel);
          }
          onContentChange?.(activeStyles ? `<style>${activeStyles}</style>\n${checkpoint.html}` : checkpoint.html);
          schedulePaginationPass();
        }
        return;
      }

      // Ctrl+Shift+Z or Ctrl+Y: Redo
      if (
        (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && e.shiftKey) ||
        (e.key.toLowerCase() === 'y' && (e.ctrlKey || e.metaKey))
      ) {
        e.preventDefault();
        e.stopPropagation();
        const checkpoint = historyRef.current.redoCheckpoint();
        if (checkpoint && editorHostRef.current) {
          editorHostRef.current.innerHTML = checkpoint.html;
          isInternalChangeRef.current = true;
          lastExportedHtmlRef.current = checkpoint.html;
          const targetSel = checkpoint.selection?.logical || checkpoint.selection;
          if (targetSel) {
            pendingLogicalSelectionRef.current = targetSel;
            savedSelectionBookmarkRef.current = targetSel;
            EditorPositionMapper.restoreLogicalSelection(editorHostRef.current, targetSel);
          }
          onContentChange?.(activeStyles ? `<style>${activeStyles}</style>\n${checkpoint.html}` : checkpoint.html);
          schedulePaginationPass();
        }
        return;
      }

      // Tab key: Indent
      if (e.key === 'Tab') {
        e.preventDefault();
        EditorDomAdapter.insertTextAtSelection(editorHostRef.current, '    ');
        handleInput();
      }
    },
    [isEditable, dispatchTransaction, onContentChange, activeStyles, schedulePaginationPass, handleInput]
  );

  // Paste Handler
  const handlePaste = useCallback(() => {
    if (isComposingRef.current) return;
    saveSelection();
    setTimeout(() => {
      if (editorHostRef.current) {
        EditorDomAdapter.autoConvertMustacheTokensInHost(editorHostRef.current);
      }
      handleInput();
      runPaginationPass();
    }, 10);
  }, [saveSelection, handleInput, runPaginationPass]);

  // Apply token updates from TokenInspectorPopover
  const handleApplyTokenUpdate = useCallback(
    (newRawToken: string, closeAfterApply = true) => {
      if (!activeInspectorToken || !editorHostRef.current) return;
      const targetEl = activeInspectorToken.element;
      if (targetEl && editorHostRef.current.contains(targetEl)) {
        const summary = extractTokenSummary(newRawToken);
        const isDirective = newRawToken.startsWith('<') || newRawToken.startsWith('|');
        const cleanKey = isDirective ? newRawToken : newRawToken.replace(/^\{+/, '').replace(/\}+$/, '').trim();

        targetEl.setAttribute('data-token', cleanKey);
        targetEl.setAttribute('data-token-key', summary.baseKey);
        targetEl.setAttribute('data-display', summary.baseKey);
        targetEl.setAttribute('data-label', summary.baseKey);
        if (!targetEl.classList.contains('doclab-token')) {
          targetEl.classList.add('doclab-token');
        }
        targetEl.setAttribute('contenteditable', 'false');
        targetEl.textContent = `{{${cleanKey}}}`;

        const cleanBody = EditorSerializer.sanitize(editorHostRef.current.innerHTML);
        lastExportedHtmlRef.current = cleanBody;
        const doc = EditorSerializer.toCanonicalDocument(cleanBody);
        dispatchTransaction({
          doc,
          canonicalHtml: cleanBody,
          origin: 'command',
          selection: buildTransactionSelection(editorHostRef.current, savedSelectionBookmarkRef.current),
          timestamp: Date.now(),
        });

        if (closeAfterApply) {
          clearTokenHoverTimer();
          setActiveInspectorToken(null);
        } else {
          setActiveInspectorToken((prev) => (prev ? { ...prev, rawToken: cleanKey } : null));
        }
      } else {
        if (closeAfterApply) {
          clearTokenHoverTimer();
          setActiveInspectorToken(null);
        }
      }
    },
    [activeInspectorToken, dispatchTransaction, clearTokenHoverTimer]
  );

  // Delete token from document via TokenInspectorPopover
  const handleDeleteToken = useCallback(() => {
    if (!activeInspectorToken || !editorHostRef.current) return;
    const targetEl = activeInspectorToken.element;
    if (targetEl && editorHostRef.current.contains(targetEl)) {
      targetEl.remove();
      const cleanBody = EditorSerializer.sanitize(editorHostRef.current.innerHTML);
      const doc = EditorSerializer.toCanonicalDocument(cleanBody);
      dispatchTransaction({
        doc,
        canonicalHtml: cleanBody,
        origin: 'command',
        selection: buildTransactionSelection(editorHostRef.current, savedSelectionBookmarkRef.current),
        timestamp: Date.now(),
      });
    }
    setActiveInspectorToken(null);
  }, [activeInspectorToken, dispatchTransaction]);

  // Helper to schedule grace dismissal of hover inspector
  const scheduleInspectorDismissal = useCallback(
    (delayMs = 300) => {
      if (activeInspectorToken && !activeInspectorToken.isPinned) {
        clearTokenHoverTimer();
        tokenHoverTimerRef.current = setTimeout(() => {
          setActiveInspectorToken(null);
        }, delayMs);
      }
    },
    [activeInspectorToken, clearTokenHoverTimer]
  );

  // Hover detection for tokens inside single host editor
  const handleTokenHover = useCallback(
    (e: React.MouseEvent) => {
      if (!isEditable || !editorHostRef.current || activeInspectorToken?.isPinned) return;

      const target = e.target as HTMLElement;
      const tokenEl = target?.closest(
        '.doclab-token, .doclab-token-chip, [data-token], [data-token-key]'
      ) as HTMLElement | null;

      if (tokenEl && editorHostRef.current.contains(tokenEl)) {
        clearTokenHoverTimer();
        const raw =
          tokenEl.getAttribute('data-token') ||
          tokenEl.getAttribute('data-token-key') ||
          tokenEl.textContent?.replace(/[{}]/g, '').trim() ||
          '';

        if (activeInspectorToken?.element === tokenEl && activeInspectorToken?.rawToken === raw) return;

        if (typeof window !== 'undefined') {
          (window as any).__spr_doclab_last_active_token = tokenEl;
        }

        const rect = tokenEl.getBoundingClientRect();
        const label = tokenEl.getAttribute('data-label') || tokenEl.getAttribute('data-display') || undefined;
        const cat = tokenEl.getAttribute('data-category') || undefined;

        setActiveInspectorToken({
          element: tokenEl,
          rawToken: raw,
          rect,
          displayLabel: label,
          category: cat,
          isPinned: false,
        });
      } else {
        scheduleInspectorDismissal(300);
      }
    },
    [isEditable, activeInspectorToken, clearTokenHoverTimer, scheduleInspectorDismissal]
  );

  const handleEditorMouseLeave = useCallback(() => {
    scheduleInspectorDismissal(300);
  }, [scheduleInspectorDismissal]);

  const handlePopoverMouseEnter = useCallback(() => {
    clearTokenHoverTimer();
  }, [clearTokenHoverTimer]);

  const handlePopoverMouseLeave = useCallback(() => {
    scheduleInspectorDismissal(300);
  }, [scheduleInspectorDismissal]);

  // Live selection tracking: dynamically reveal plain text whenever caret is adjacent or token is selected
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const handleSelectionChange = () => {
      const host = editorHostRef.current;
      if (!host) return;

      const sel = typeof window !== 'undefined' ? window.getSelection() : null;
      const tokenEls = host.querySelectorAll<HTMLElement>(
        '.doclab-token, .doclab-token-chip, [data-token]'
      );

      if (!tokenEls.length) return;

      const hasHostFocus =
        sel &&
        sel.rangeCount > 0 &&
        (host.contains(sel.anchorNode) || host.contains(sel.focusNode));

      if (!hasHostFocus) {
        tokenEls.forEach((el) => {
          if (activeInspectorTokenRef.current?.element !== el && el.classList.contains('doclab-token-selected')) {
            el.classList.remove('doclab-token-selected');
          }
        });
        return;
      }

      tokenEls.forEach((tokenEl) => {
        const isPinned = activeInspectorTokenRef.current?.element === tokenEl;
        const isAdjacentOrSelected = isPinned || EditorDomAdapter.isCaretAdjacentToToken(tokenEl, sel);

        if (isAdjacentOrSelected) {
          if (!tokenEl.classList.contains('doclab-token-selected')) {
            tokenEl.classList.add('doclab-token-selected');
          }
        } else {
          if (tokenEl.classList.contains('doclab-token-selected')) {
            tokenEl.classList.remove('doclab-token-selected');
          }
        }
      });
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, []);

  // Click on empty canvas margin to focus editor at end without collapsing selection
  const handleSheetClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isEditable || !editorHostRef.current) return;

      const target = e.target as HTMLElement;

      // Ignore any clicks originating from inside Token Inspector Popover
      if (target?.closest('.doclab-token-popover, [data-token-popover="true"]')) {
        return;
      }

      const sel = typeof window !== 'undefined' ? window.getSelection() : null;
      if (sel && !sel.isCollapsed) return;

      // 1. Detect click on variable token chip to trigger Token Inspector Popover (Pinned)
      const tokenEl = target?.closest(
        '.doclab-token, .doclab-token-chip, [data-token], [data-token-key]'
      ) as HTMLElement | null;
      if (tokenEl && editorHostRef.current.contains(tokenEl)) {
        e.preventDefault();
        e.stopPropagation();
        clearTokenHoverTimer();
        const raw =
          tokenEl.getAttribute('data-token') ||
          tokenEl.getAttribute('data-token-key') ||
          tokenEl.textContent?.replace(/[{}]/g, '').trim() ||
          '';
        const rect = tokenEl.getBoundingClientRect();
        const label = tokenEl.getAttribute('data-label') || tokenEl.getAttribute('data-display') || undefined;
        const cat = tokenEl.getAttribute('data-category') || undefined;

        if (typeof window !== 'undefined') {
          (window as any).__spr_doclab_last_active_token = tokenEl;
        }

        // Visual selection indicator
        editorHostRef.current.querySelectorAll('.doclab-token-selected').forEach((el) => {
          if (el !== tokenEl) el.classList.remove('doclab-token-selected');
        });
        tokenEl.classList.add('doclab-token-selected');

        // Capture active caret pointing to tokenEl
        try {
          const selRange = document.createRange();
          selRange.selectNode(tokenEl);
          const currentSel = window.getSelection();
          if (currentSel) {
            currentSel.removeAllRanges();
            currentSel.addRange(selRange);
          }
          captureActiveCaret();
        } catch {
          // ignore selection errors
        }

        setActiveInspectorToken({
          element: tokenEl,
          rawToken: raw,
          rect,
          displayLabel: label,
          category: cat,
          isPinned: true,
        });
        return;
      }

      if (target !== editorHostRef.current && editorHostRef.current.contains(target)) {
        saveSelection();
        return;
      }

      // If clicked on empty sheet padding/margin:
      try {
        editorHostRef.current.focus({ preventScroll: true });
        const leafElements = Array.from(
          editorHostRef.current.querySelectorAll('p, td, th, div.docx_p, h1, h2, h3, h4, h5, h6, li')
        ) as HTMLElement[];

        if (leafElements.length === 0) {
          const p = document.createElement('p');
          p.innerHTML = '<br>';
          editorHostRef.current.appendChild(p);
          const range = document.createRange();
          range.setStart(p, 0);
          range.collapse(true);
          sel?.removeAllRanges();
          sel?.addRange(range);
          saveSelection();
          return;
        }

        const lastEl = leafElements[leafElements.length - 1];
        const range = document.createRange();
        range.selectNodeContents(lastEl);
        range.collapse(false);
        sel?.removeAllRanges();
        sel?.addRange(range);
        saveSelection();
      } catch (err) {
        console.warn('Click focus error', err);
      }
    },
    [isEditable, saveSelection]
  );

  // Insert Manual Page Break Handler
  const handleManualPageBreak = useCallback(() => {
    if (!editorHostRef.current) return;
    const tx = EditorCommands.insertManualPageBreak(editorHostRef.current);
    dispatchTransaction(tx);
  }, [dispatchTransaction]);

  // Global Command Listener (for Formatting Ribbon, Sidebar, and Shortcuts)
  useEffect(() => {
    const handleCommandEvent = (e: CustomEvent) => {
      if (!isEditable || !editorHostRef.current) return;
      const { command, value, options: cmdOpts } = e.detail || {};

      switch (command) {
        case 'bold':
        case 'italic':
        case 'underline':
        case 'strike':
        case 'code':
        case 'color':
        case 'backgroundColor':
        case 'fontSize':
        case 'fontFamily': {
          const tx = EditorCommands.applyMark(editorHostRef.current, command, value);
          dispatchTransaction(tx);
          break;
        }
        case 'heading': {
          const targetTag = (`h${value || 1}`) as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
          const tx = EditorCommands.toggleBlockType(editorHostRef.current, targetTag);
          dispatchTransaction(tx);
          break;
        }
        case 'paragraph': {
          const tx = EditorCommands.toggleBlockType(editorHostRef.current, 'p');
          dispatchTransaction(tx);
          break;
        }
        case 'unordered-list':
        case 'bullet-list': {
          const tx = EditorCommands.toggleBlockType(editorHostRef.current, 'ul');
          dispatchTransaction(tx);
          break;
        }
        case 'ordered-list': {
          const tx = EditorCommands.toggleBlockType(editorHostRef.current, 'ol');
          dispatchTransaction(tx);
          break;
        }
        case 'align':
        case 'justifyLeft':
        case 'justifyCenter':
        case 'justifyRight':
        case 'justifyFull': {
          const alignMap: Record<string, any> = {
            justifyLeft: 'left',
            justifyCenter: 'center',
            justifyRight: 'right',
            justifyFull: 'justify',
            left: 'left',
            center: 'center',
            right: 'right',
            justify: 'justify',
          };
          const alignVal = alignMap[command] || alignMap[value] || 'left';
          const tx = EditorCommands.setAlignment(editorHostRef.current, alignVal);
          dispatchTransaction(tx);
          break;
        }
        case 'insertTable': {
          const tx = EditorCommands.insertTable(editorHostRef.current, cmdOpts?.rows || 3, cmdOpts?.cols || 3);
          dispatchTransaction(tx);
          break;
        }
        case 'insertImage': {
          const tx = EditorCommands.insertImage(editorHostRef.current, { src: value, ...cmdOpts });
          dispatchTransaction(tx);
          break;
        }
        case 'insertSvg': {
          const tx = EditorCommands.insertSvg(editorHostRef.current, value);
          dispatchTransaction(tx);
          break;
        }
        case 'insertToken': {
          const tokenPayload =
            typeof value === 'object' && value !== null
              ? value
              : {
                  key: typeof value === 'string' ? value : cmdOpts?.key || '',
                  ...cmdOpts,
                };
          const tx = EditorCommands.insertToken(editorHostRef.current, tokenPayload);
          dispatchTransaction(tx);
          break;
        }
        case 'insertPageBreak': {
          const tx = EditorCommands.insertManualPageBreak(editorHostRef.current);
          dispatchTransaction(tx);
          break;
        }
        case 'removeFormat': {
          const tx = EditorCommands.removeFormat(editorHostRef.current);
          dispatchTransaction(tx);
          break;
        }
        case 'undo': {
          const checkpoint = historyRef.current.undoCheckpoint();
          if (checkpoint && editorHostRef.current) {
            editorHostRef.current.innerHTML = checkpoint.html;
            isInternalChangeRef.current = true;
            lastExportedHtmlRef.current = checkpoint.html;
            const targetSel = checkpoint.selection?.logical || checkpoint.selection;
            if (targetSel) {
              pendingLogicalSelectionRef.current = targetSel;
              savedSelectionBookmarkRef.current = targetSel;
              EditorPositionMapper.restoreLogicalSelection(editorHostRef.current, targetSel);
            }
            onContentChange?.(activeStyles ? `<style>${activeStyles}</style>\n${checkpoint.html}` : checkpoint.html);
            schedulePaginationPass();
          }
          break;
        }
        case 'redo': {
          const checkpoint = historyRef.current.redoCheckpoint();
          if (checkpoint && editorHostRef.current) {
            editorHostRef.current.innerHTML = checkpoint.html;
            isInternalChangeRef.current = true;
            lastExportedHtmlRef.current = checkpoint.html;
            const targetSel = checkpoint.selection?.logical || checkpoint.selection;
            if (targetSel) {
              pendingLogicalSelectionRef.current = targetSel;
              savedSelectionBookmarkRef.current = targetSel;
              EditorPositionMapper.restoreLogicalSelection(editorHostRef.current, targetSel);
            }
            onContentChange?.(activeStyles ? `<style>${activeStyles}</style>\n${checkpoint.html}` : checkpoint.html);
            schedulePaginationPass();
          }
          break;
        }
        default:
          break;
      }
    };

    const handlePageBreakEvent = () => {
      if (!isEditable || !editorHostRef.current) return;
      const tx = EditorCommands.insertManualPageBreak(editorHostRef.current);
      dispatchTransaction(tx);
    };

    const handleTokenInsertEvent = (e: CustomEvent) => {
      if (!isEditable || !editorHostRef.current) return;
      const key = e.detail?.key || e.detail?.token || '';
      if (key) {
        const tx = EditorCommands.insertToken(editorHostRef.current, key, e.detail?.category);
        dispatchTransaction(tx);
      }
    };

    const handleTokenUpdatedEvent = (e: CustomEvent) => {
      const updatedEl = e.detail?.element;
      const updatedRaw = e.detail?.rawToken;
      if (updatedEl && updatedRaw) {
        setActiveInspectorToken((prev) => {
          if (prev && (prev.element === updatedEl || prev.element?.isEqualNode?.(updatedEl))) {
            return {
              ...prev,
              rawToken: updatedRaw,
            };
          }
          return prev;
        });
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('spr_doclab_editor_command' as any, handleCommandEvent);
      window.addEventListener('spr_doclab_insert_page_break' as any, handlePageBreakEvent);
      window.addEventListener('spr_doclab_insert_token' as any, handleTokenInsertEvent);
      window.addEventListener('spr_doclab_token_updated' as any, handleTokenUpdatedEvent);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('spr_doclab_editor_command' as any, handleCommandEvent);
        window.removeEventListener('spr_doclab_insert_page_break' as any, handlePageBreakEvent);
        window.removeEventListener('spr_doclab_insert_token' as any, handleTokenInsertEvent);
        window.removeEventListener('spr_doclab_token_updated' as any, handleTokenUpdatedEvent);
      }
    };
  }, [isEditable, dispatchTransaction]);

  return (
    <div
      className={`paginated-document-editor relative flex flex-col items-center select-text ${className}`}
      style={{
        width: '100%',
        maxWidth: '100%',
      }}
    >
      {/* Active Document CSS Style Element */}
      {activeStyles && <style dangerouslySetInnerHTML={{ __html: activeStyles }} />}

      {/* Visual Page Break & Pagination Spacer Styles */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            .spr-page-break {
              display: block;
              page-break-after: always;
              break-after: page;
              margin: 16px 0;
              position: relative;
              user-select: none;
              -webkit-user-select: none;
              background: #090d16;
              padding: 10px 0;
              min-height: 24px;
              height: 24px;
              box-sizing: border-box;
              border-top: 1.5px solid rgba(0, 0, 0, 0.4);
              border-bottom: 1.5px solid rgba(0, 0, 0, 0.4);
              box-shadow: inset 0 8px 16px -4px rgba(0, 0, 0, 0.75), inset 0 -8px 16px -4px rgba(0, 0, 0, 0.75);
              cursor: default;
            }
            .spr-page-break-divider {
              border: none;
              border-top: 1px dashed rgba(255, 255, 255, 0.2);
              margin: 0;
            }
            .spr-page-break-badge {
              position: absolute;
              top: 50%;
              left: 50%;
              transform: translate(-50%, -50%);
              background: #1e293b;
              padding: 3px 14px;
              font-size: 10px;
              font-weight: 700;
              color: #94a3b8;
              border: 1px solid rgba(255, 255, 255, 0.15);
              border-radius: 9999px;
              box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
              letter-spacing: 0.06em;
              text-transform: uppercase;
              pointer-events: none;
            }
            .spr-runtime-page-spacer {
              display: block;
              user-select: none;
              -webkit-user-select: none;
              pointer-events: none;
              background: transparent;
            }
            .doclab-token, .doclab-token-chip, [data-token] {
              display: inline-flex !important;
              align-items: center !important;
              justify-content: center !important;
              width: 22px !important;
              height: 14px !important;
              min-width: 22px !important;
              max-width: 22px !important;
              margin: 0 2px !important;
              padding: 0 !important;
              border-radius: 9999px !important;
              font-size: 0 !important;
              line-height: 0 !important;
              overflow: hidden !important;
              color: transparent !important;
              background: rgba(99, 102, 241, 0.18) !important;
              border: none !important;
              box-shadow: none !important;
              vertical-align: middle !important;
              cursor: pointer !important;
              user-select: text !important;
              -webkit-user-select: text !important;
              transition: background-color 0.15s ease-in-out !important;
            }
            .doclab-token::after, .doclab-token-chip::after {
              content: "" !important;
              display: block !important;
              width: 6px !important;
              height: 6px !important;
              border-radius: 9999px !important;
              background: var(--accent-main, #6366f1) !important;
              opacity: 0.8 !important;
            }
            .doclab-token:hover, .doclab-token-chip:hover, [data-token]:hover {
              background: rgba(99, 102, 241, 0.32) !important;
              border: none !important;
              box-shadow: none !important;
              transform: none !important;
            }
            .doclab-token:hover::after, .doclab-token-chip:hover::after {
              opacity: 1 !important;
            }
            .doclab-token.doclab-token-selected,
            .doclab-token-chip.doclab-token-selected,
            [data-token].doclab-token-selected {
              display: inline !important;
              width: auto !important;
              min-width: 0 !important;
              max-width: none !important;
              height: auto !important;
              font-size: inherit !important;
              line-height: inherit !important;
              color: inherit !important;
              overflow: visible !important;
              background: transparent !important;
              border: none !important;
              box-shadow: none !important;
              padding: 0 !important;
              margin: 0 !important;
              vertical-align: baseline !important;
              border-radius: 0 !important;
              cursor: text !important;
            }
            .doclab-token.doclab-token-selected::after,
            .doclab-token-chip.doclab-token-selected::after,
            [data-token].doclab-token-selected::after {
              display: none !important;
              content: none !important;
            }
            .doclab-token::selection,
            .doclab-token-chip::selection,
            [data-token]::selection {
              background: var(--accent-main, #6366f1) !important;
              color: #ffffff !important;
            }
            @media print {
              .spr-page-break {
                display: block !important;
                page-break-after: always !important;
                break-after: page !important;
                margin: 0 !important;
                padding: 0 !important;
                height: 0 !important;
                border: none !important;
                background: transparent !important;
                box-shadow: none !important;
              }
              .spr-page-break-divider,
              .spr-page-break-badge,
              .spr-runtime-page-spacer {
                display: none !important;
              }
              .doclab-token,
              .doclab-token-chip,
              [data-token] {
                display: inline !important;
                width: auto !important;
                min-width: 0 !important;
                max-width: none !important;
                height: auto !important;
                font-size: inherit !important;
                line-height: inherit !important;
                color: inherit !important;
                overflow: visible !important;
                background: transparent !important;
                border: none !important;
                box-shadow: none !important;
                padding: 0 !important;
                margin: 0 !important;
                vertical-align: baseline !important;
                border-radius: 0 !important;
              }
              .doclab-token::after,
              .doclab-token-chip::after,
              [data-token]::after {
                display: none !important;
                content: none !important;
              }
            }
          `,
        }}
      />

      {/* Main Container Positioning Underlying Physical Sheets and Overlaid Single Host */}
      <div
        className="relative flex flex-col items-center select-text"
        style={{
          width: `${pageGeometry.paperDimensionsPx.width}px`,
          maxWidth: `${pageGeometry.paperDimensionsPx.width}px`,
        }}
      >
        {/* 1. Underlying Visual Physical Paper Cards Layer (Sequential A4 Sheets) */}
        <div
          className="absolute inset-0 pointer-events-none flex flex-col items-center select-none"
          style={{
            width: `${pageGeometry.paperDimensionsPx.width}px`,
            zIndex: 0,
          }}
        >
          {Array.from({ length: totalPagesCount }).map((_, pageIdx) => {
            const pageNum = pageIdx + 1;
            const isFirst = pageIdx === 0;

            return (
              <div
                key={`visual_page_sheet_${pageIdx}`}
                id={`docx-visual-sheet-${pageIdx}`}
                className="paper-sheet-wrapper flex flex-col items-center mb-8 print:mb-0"
                style={{
                  width: `${pageGeometry.paperDimensionsPx.width}px`,
                  maxWidth: `${pageGeometry.paperDimensionsPx.width}px`,
                }}
              >
                {/* Screen-Only Top Physical Page Header Bar */}
                <div
                  style={{
                    width: `${pageGeometry.paperDimensionsPx.width}px`,
                    height: `${SCREEN_HEADER_HEIGHT_PX}px`,
                  }}
                  className="flex items-center justify-between px-2 py-1 text-xs theme-text-secondary select-none print:hidden w-full pointer-events-auto box-border"
                >
                  <div className="flex items-center gap-2 font-medium">
                    <span className="w-2 h-2 rounded-full theme-bg-accent animate-pulse" />
                    <span className="font-bold theme-text-primary font-mono text-[11.5px]">
                      Page {pageNum} of {totalPagesCount} ({options.pageSize || 'A4'} • {options.orientation || 'PORTRAIT'})
                    </span>
                    <span className="text-[10px] font-semibold theme-text-muted px-1.5 py-0.5 rounded-sm theme-bg-sub border theme-border font-mono">
                      {Math.round(pageGeometry.paperDimensionsPx.width)} × {Math.round(pageGeometry.paperDimensionsPx.height)}px
                    </span>
                  </div>

                  {isFirst && (
                    <button
                      type="button"
                      onClick={handleManualPageBreak}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold theme-bg-elevated theme-text-secondary hover:theme-accent transition-colors border theme-border cursor-pointer shadow-2xs"
                      title="Insert an explicit manual page break at cursor (Ctrl+Enter)"
                    >
                      <PageBreakIcon className="w-3.5 h-3.5" />
                      <span>+ Page Break</span>
                    </button>
                  )}
                </div>

                {/* Physical Paper Sheet White Surface with Shadow */}
                <div
                  className="paper-sheet docx-paper-sheet relative text-left box-border shadow-xl rounded-xs print:shadow-none print:border-none print:w-full print:m-0 print:bg-white flex flex-col justify-between overflow-hidden"
                  data-size={options.pageSize || 'A4'}
                  data-orientation={options.orientation || 'PORTRAIT'}
                  data-margin={options.margin || 'NORMAL'}
                  data-density={options.density || 'NORMAL'}
                  data-page-index={pageIdx}
                  data-page-break="true"
                  style={{
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    width: `${pageGeometry.paperDimensionsPx.width}px`,
                    maxWidth: `${pageGeometry.paperDimensionsPx.width}px`,
                    height: `${pageGeometry.paperDimensionsPx.height}px`,
                    minHeight: `${pageGeometry.paperDimensionsPx.height}px`,
                    maxHeight: `${pageGeometry.paperDimensionsPx.height}px`,
                    padding: `${pageGeometry.marginsPx.top}px ${pageGeometry.marginsPx.right}px ${pageGeometry.marginsPx.bottom}px ${pageGeometry.marginsPx.left}px`,
                    boxSizing: 'border-box',
                  }}
                >
                  {/* Background Watermark */}
                  {(options.watermarkConfig || options.watermarkText) && (
                    <WatermarkLayer
                      config={options.watermarkConfig}
                      text={options.watermarkText}
                      variables={RuntimeVariableResolver.buildVariables(pageIdx, totalPagesCount, {
                        documentTitle: options.title || 'Official Document',
                        documentSubtitle: options.subtitle,
                        institutionName: options.institutionName || 'TaleemOS Academy',
                        institutionAddress: options.institutionAddress,
                        pageNumberFormat: options.pageNumberFormat || options.headerConfig?.pageNumberFormat,
                      })}
                    />
                  )}

                  {/* Reserved Running Header */}
                  {options.headerConfig && (pageGeometry.headerAreaPx?.height || 0) > 0 && (
                    <div
                      className="w-full relative z-10 shrink-0 overflow-hidden flex flex-col justify-end"
                      style={{
                        height: `${pageGeometry.headerAreaPx.height}px`,
                        minHeight: `${pageGeometry.headerAreaPx.height}px`,
                      }}
                    >
                      <RunningHeader
                        variables={RuntimeVariableResolver.buildVariables(pageIdx, totalPagesCount, {
                          documentTitle: options.title || 'Official Document',
                          documentSubtitle: options.subtitle,
                          institutionName: options.institutionName || 'TaleemOS Academy',
                          institutionAddress: options.institutionAddress,
                          pageNumberFormat: options.pageNumberFormat || options.headerConfig?.pageNumberFormat,
                        })}
                        config={options.headerConfig}
                      />
                    </div>
                  )}

                  {/* Spacer for flow content */}
                  <div className="flex-1" />

                  {/* Reserved Running Footer */}
                  {options.footerConfig && (pageGeometry.footerAreaPx?.height || 0) > 0 && (
                    <div
                      className="w-full relative z-10 shrink-0 overflow-hidden flex flex-col justify-start"
                      style={{
                        height: `${pageGeometry.footerAreaPx.height}px`,
                        minHeight: `${pageGeometry.footerAreaPx.height}px`,
                      }}
                    >
                      <RunningFooter
                        variables={RuntimeVariableResolver.buildVariables(pageIdx, totalPagesCount, {
                          documentTitle: options.title || 'Official Document',
                          documentSubtitle: options.subtitle,
                          institutionName: options.institutionName || 'TaleemOS Academy',
                          institutionAddress: options.institutionAddress,
                          pageNumberFormat: options.pageNumberFormat || options.headerConfig?.pageNumberFormat,
                        })}
                        config={options.footerConfig}
                        numeralSystem={options.numeralSystem}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* 2. Top-Level Authoritative contentEditable Host */}
        <div
          ref={editorHostRef}
          contentEditable={isEditable}
          suppressContentEditableWarning={true}
          data-doclab-single-host="true"
          onClick={handleSheetClick}
          onMouseMove={handleTokenHover}
          onMouseLeave={handleEditorMouseLeave}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onInput={handleInput}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          onCompositionStart={handleCompositionStart}
          onCompositionUpdate={handleCompositionUpdate}
          onCompositionEnd={handleCompositionEnd}
          className="doclab-single-host-editor docx-preview-content docx-parsed-body docx-live-container font-sans text-xs sm:text-sm leading-relaxed !text-slate-900 w-full text-left focus:outline-none cursor-text select-text relative z-10"
          style={{
            width: `${pageGeometry.paperDimensionsPx.width}px`,
            maxWidth: `${pageGeometry.paperDimensionsPx.width}px`,
            marginTop: `${SCREEN_HEADER_HEIGHT_PX}px`,
            paddingTop: `${pageGeometry.marginsPx.top + (pageGeometry.headerAreaPx?.height || 0)}px`,
            paddingBottom: `${pageGeometry.marginsPx.bottom + (pageGeometry.footerAreaPx?.height || 0)}px`,
            paddingLeft: `${pageGeometry.marginsPx.left}px`,
            paddingRight: `${pageGeometry.marginsPx.right}px`,
            minHeight: `${
              totalPagesCount * pageGeometry.paperDimensionsPx.height +
              Math.max(0, totalPagesCount - 1) * (PAGE_GAP_PX + SCREEN_HEADER_HEIGHT_PX)
            }px`,
            boxSizing: 'border-box',
            outline: 'none',
            wordBreak: 'break-word',
            textAlign: 'left',
            backgroundColor: 'transparent',
            color: '#0f172a',
            userSelect: 'text',
            WebkitUserSelect: 'text',
          }}
        />

        {/* 3. Floating Token & Directive Inspector Popover */}
        {activeInspectorToken && (
          <TokenInspectorPopover
            key={
              activeInspectorToken.element
                ? (activeInspectorToken.element.getAttribute('data-token-id') ||
                   (activeInspectorToken.element as any).__spr_stable_popover_id ||
                   ((activeInspectorToken.element as any).__spr_stable_popover_id = `pop_${Date.now()}_${Math.random()}`))
                : 'active_token_inspector'
            }
            rawToken={activeInspectorToken.rawToken}
            anchorRect={activeInspectorToken.rect}
            targetElement={activeInspectorToken.element}
            displayLabel={activeInspectorToken.displayLabel}
            category={activeInspectorToken.category}
            isPinned={activeInspectorToken.isPinned}
            onApply={handleApplyTokenUpdate}
            onDelete={handleDeleteToken}
            onClose={() => {
              clearTokenHoverTimer();
              setActiveInspectorToken(null);
            }}
            onMouseEnter={handlePopoverMouseEnter}
            onMouseLeave={handlePopoverMouseLeave}
            onPinChange={(isPinned) => {
              clearTokenHoverTimer();
              setActiveInspectorToken((prev) => (prev ? { ...prev, isPinned } : null));
            }}
          />
        )}
      </div>
    </div>
  );
};

export const PaginatedDocumentEditor = memo(PaginatedDocumentEditorComponent);
export default PaginatedDocumentEditor;
