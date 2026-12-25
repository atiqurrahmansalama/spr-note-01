import { useEffect, useMemo, useRef, useState } from "react";
import {
  detectSlashTemplateMatch,
  useTemplateStore,
  type SlashTriggerMatch,
  type TemplateItem,
  type TemplateScopeMode,
} from "@/hooks/useTemplateStore";

export interface UseCustomInputTemplatesOptions {
  enableTemplates: boolean;
  isTextareaElement: boolean;
  disabled: boolean;
  readOnly: boolean;
  resolvedCategory: string;
  resolvedModule?: string;
  initialTemplates: Array<string | Partial<TemplateItem>>;
  userScoped: boolean;
  scopeMode?: TemplateScopeMode;
  stringValue: string;
  innerRef: React.RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  undoRedoCtx: any;
  onApplyValue: (nextVal: string) => void;
}

/**
 * Manages unified DB-backed template loading, caret selection tracking,
 * plain-text cursor insertion, and `/` slash-command menu navigation for CustomInput textareas.
 */
export function useCustomInputTemplates({
  enableTemplates,
  isTextareaElement,
  disabled,
  readOnly,
  resolvedCategory,
  resolvedModule,
  initialTemplates,
  userScoped,
  scopeMode,
  stringValue,
  innerRef,
  undoRedoCtx,
  onApplyValue,
}: UseCustomInputTemplatesOptions) {
  const isSlashTemplatesEnabled = Boolean(
    enableTemplates && isTextareaElement && !disabled && !readOnly
  );
  const lastSelectionRef = useRef<{ start: number | null; end: number | null }>({
    start: null,
    end: null,
  });

  const templateStore = useTemplateStore({
    enabled: Boolean(enableTemplates && isTextareaElement),
    category: resolvedCategory,
    namespace: resolvedCategory,
    moduleKey: resolvedModule,
    initialTemplates,
    userScoped,
    scopeMode,
    syncWithServer: true,
  });

  const [slashMatch, setSlashMatch] = useState<SlashTriggerMatch | null>(null);
  const [slashDismissedStart, setSlashDismissedStart] = useState<number | null>(null);
  const [slashHighlightedIndex, setSlashHighlightedIndex] = useState<number>(0);
  // Prevents Enter keyup / focus / setSelectionRange right after inserting a template from re-opening the menu
  const suppressInspectUntilRef = useRef<number>(0);

  const slashFilteredTemplates = useMemo(() => {
    if (!slashMatch) return [];
    const q = (slashMatch.query || "").trim().toLowerCase();
    const list = templateStore.sortedTemplates || [];
    if (!q) return list;
    return list.filter((item) => {
      const text = item.text || "";
      const title = item.title || "";
      return text.toLowerCase().includes(q) || title.toLowerCase().includes(q);
    });
  }, [slashMatch, templateStore.sortedTemplates]);

  const isSlashMenuOpen = Boolean(
    isSlashTemplatesEnabled &&
      slashMatch !== null &&
      slashDismissedStart !== slashMatch.startIndex
  );

  useEffect(() => {
    if (slashFilteredTemplates.length === 0 || slashHighlightedIndex >= slashFilteredTemplates.length) {
      setSlashHighlightedIndex(0);
    }
  }, [slashFilteredTemplates.length, slashHighlightedIndex]);

  const applyCursorTemplateInsertion = (nextValue: string, nextCaret: number) => {
    const prev = stringValue;
    onApplyValue(nextValue);
    lastSelectionRef.current = { start: nextCaret, end: nextCaret };

    if (undoRedoCtx?.pushAction && prev !== nextValue) {
      undoRedoCtx.pushAction({
        title: "Insert template at cursor",
        domain: "Input",
        scope: "global",
        undo: () => onApplyValue(prev),
        redo: () => onApplyValue(nextValue),
      });
    }

    requestAnimationFrame(() => {
      const targetEl = innerRef.current;
      if (targetEl && typeof targetEl.focus === "function") {
        targetEl.focus();
        try {
          targetEl.setSelectionRange(nextCaret, nextCaret);
        } catch {
          // Non-selectable element fallback
        }
      }
    });
  };

  const inspectSlashCaret = (nextText: string, caretPos: number | null | undefined) => {
    if (!isSlashTemplatesEnabled || Date.now() < suppressInspectUntilRef.current) {
      return;
    }
    const nextMatch = detectSlashTemplateMatch(String(nextText ?? ""), caretPos);
    if (!nextMatch) {
      setSlashMatch(null);
      setSlashDismissedStart(null);
      return;
    }
    if (slashDismissedStart !== null && slashDismissedStart !== nextMatch.startIndex) {
      setSlashDismissedStart(null);
    }
    setSlashMatch((prev) => {
      if (!prev || prev.startIndex !== nextMatch.startIndex || prev.query !== nextMatch.query) {
        setSlashHighlightedIndex(0);
      }
      return nextMatch;
    });
  };

  const syncSelectionFromElement = (
    el: HTMLTextAreaElement | HTMLInputElement | null,
    overrideText?: string
  ) => {
    if (!el || typeof el.selectionStart !== "number") return;
    lastSelectionRef.current = {
      start: el.selectionStart,
      end: typeof el.selectionEnd === "number" ? el.selectionEnd : el.selectionStart,
    };
    if (isSlashTemplatesEnabled) {
      inspectSlashCaret(
        overrideText !== undefined ? overrideText : el.value ?? stringValue,
        el.selectionStart
      );
    }
  };

  const handleSlashSelectItem = (item: TemplateItem | string) => {
    const startIdx = slashMatch ? slashMatch.startIndex : lastSelectionRef.current.start;
    const endIdx = slashMatch ? slashMatch.endIndex : lastSelectionRef.current.end;
    suppressInspectUntilRef.current = Date.now() + 280;
    setSlashMatch(null);
    setSlashDismissedStart(null);
    setSlashHighlightedIndex(0);
    const { nextValue, nextCaret } = templateStore.applyTemplateAtCursor(
      item,
      stringValue,
      startIdx,
      endIdx,
      slashMatch ? { replaceStart: slashMatch.startIndex, replaceEnd: slashMatch.endIndex } : undefined
    );
    applyCursorTemplateInsertion(nextValue, nextCaret);
  };

  const handleSlashKeyDown = (e: React.KeyboardEvent<any>): boolean => {
    if (!isSlashMenuOpen || !slashMatch) return false;

    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      suppressInspectUntilRef.current = Date.now() + 200;
      setSlashDismissedStart(slashMatch.startIndex);
      setSlashMatch(null);
      return true;
    }

    if (e.key === "ArrowDown" && slashFilteredTemplates.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      setSlashHighlightedIndex((prev) => (prev + 1) % slashFilteredTemplates.length);
      return true;
    }

    if (e.key === "ArrowUp" && slashFilteredTemplates.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      setSlashHighlightedIndex(
        (prev) => (prev - 1 + slashFilteredTemplates.length) % slashFilteredTemplates.length
      );
      return true;
    }

    if (((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") && slashFilteredTemplates.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      const chosen = slashFilteredTemplates[slashHighlightedIndex] || slashFilteredTemplates[0];
      if (chosen) {
        handleSlashSelectItem(chosen);
      }
      return true;
    }

    return false;
  };

  const handleSlashClose = () => {
    if (slashMatch) {
      setSlashDismissedStart(slashMatch.startIndex);
    }
    setSlashMatch(null);
  };

  return {
    lastSelectionRef,
    isSlashMenuOpen,
    slashMatch,
    slashHighlightedIndex,
    setSlashHighlightedIndex,
    applyCursorTemplateInsertion,
    syncSelectionFromElement,
    inspectSlashCaret,
    handleSlashSelectItem,
    handleSlashKeyDown,
    handleSlashClose,
  };
}
