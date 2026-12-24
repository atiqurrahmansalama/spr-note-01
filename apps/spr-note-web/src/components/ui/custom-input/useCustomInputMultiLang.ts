import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SUPPORTED_LANGUAGES } from "@/i18n/constants";
import type { LanguageCode, LanguageConfig } from "@/i18n/types";
import { useTranslation } from "@/i18n/useTranslation";
import {
  detectScriptLanguage,
  extractNewlyTypedSegment,
  hasLettersForLanguage,
  hasMultiLanguageContent,
  normalizeLocalizedValue,
  sanitizeScriptForLanguage,
  type LocalizedValue,
} from "@/i18n/localizedEntity";

export interface UseCustomInputMultiLangOptions {
  multiLanguage?: boolean;
  type?: string;
  name?: string;
  id?: string;
  label?: any;
  value?: any;
  defaultValue?: any;
  isControlled: boolean;
  requireEnglish?: boolean;
  validateOn?: "blur" | "change" | "both";
  onChange?: (val: any, event?: any) => void;
  setInternalValue: (val: any) => void;
  triggerValidation: (val: any) => void;
}

/**
 * Encapsulates multi-language map normalization, per-field expand/collapse persistence,
 * and script-sanitized updates across active enabled languages.
 */
export function useCustomInputMultiLang({
  multiLanguage,
  type,
  name,
  id,
  label,
  value,
  defaultValue,
  isControlled,
  requireEnglish,
  validateOn,
  onChange,
  setInternalValue,
  triggerValidation,
}: UseCustomInputMultiLangOptions) {
  const isMultiLang = Boolean(multiLanguage || type === "multilang");
  const { language: currentLang, supportedLanguages } = useTranslation();
  const multiLangTextareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const activeMultiLanguages = useMemo<LanguageConfig[]>(() => {
    return Array.isArray(supportedLanguages) && supportedLanguages.length > 0
      ? supportedLanguages
      : SUPPORTED_LANGUAGES;
  }, [supportedLanguages]);

  const sanitizedFieldKey = name || id || (label ? String(label).toLowerCase().replace(/[^a-z0-9]/g, "_") : "global");
  const expandStorageKey = `spr_multilang_open_${sanitizedFieldKey}`;

  const [isMultiLangExpanded, setIsMultiLangExpanded] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(expandStorageKey);
      if (saved === "true") return true;
      if (saved === "false") return false;
    } catch {
      // Ignore storage errors
    }
    const initialMap = normalizeLocalizedValue(value !== undefined ? value : defaultValue, currentLang);
    if (requireEnglish && currentLang !== "en") return true;
    return hasMultiLanguageContent(initialMap);
  });

  const toggleMultiLangExpanded = () => {
    setIsMultiLangExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(expandStorageKey, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const localizedMap = useMemo<LocalizedValue | null>(() => {
    if (!isMultiLang) return null;
    return normalizeLocalizedValue(value !== undefined ? value : defaultValue, currentLang);
  }, [isMultiLang, value, defaultValue, currentLang]);

  useEffect(() => {
    if (isMultiLang && localizedMap && hasMultiLanguageContent(localizedMap)) {
      setIsMultiLangExpanded(true);
    }
  }, [isMultiLang, localizedMap]);

  const primaryLang = useMemo<LanguageConfig | null>(() => {
    if (!isMultiLang) return null;
    return (
      activeMultiLanguages.find((l) => l.code === currentLang) ||
      activeMultiLanguages[0] ||
      SUPPORTED_LANGUAGES[0]
    );
  }, [isMultiLang, currentLang, activeMultiLanguages]);

  const resolvedInputId = id || sanitizedFieldKey;
  const pendingFocusRef = useRef<{ lang: string; caretPos: number } | null>(null);
  const lastComposingTextRef = useRef<Record<string, string>>({});

  useLayoutEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    const targetEl = document.getElementById(
      `${resolvedInputId}-${pending.lang}`
    ) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!targetEl) return;

    pendingFocusRef.current = null;
    targetEl.focus({ preventScroll: true });
    try {
      targetEl.setSelectionRange(pending.caretPos, pending.caretPos);
    } catch {
      // Ignore selection range errors on unsupported input types
    }
  }, [isMultiLangExpanded, localizedMap, resolvedInputId]);

  const emitMultiLangUpdate = (updated: LocalizedValue) => {
    if (!isControlled) {
      setInternalValue(updated);
    }
    if (validateOn === "change" || validateOn === "both") {
      triggerValidation(updated);
    }
    if (onChange) {
      const syntheticEvent = {
        target: { name, value: updated, id: resolvedInputId },
        currentTarget: { name, value: updated, id: resolvedInputId },
        type: "change",
        preventDefault: () => {},
        stopPropagation: () => {},
      };
      onChange(updated, syntheticEvent);
    }
  };

  /**
   * Handles multi-language text changes with IME composition safety and
   * automatic cross-script language routing so typing in another script
   * smoothly moves into that language's input box without getting blocked.
   */
  const handleMultiLangFieldChange = (
    langCode: string,
    textVal: string,
    changeOptions?: { isComposing?: boolean; prevTextOverride?: string }
  ) => {
    // Preserve raw IME composition text until composition finalizes
    if (changeOptions?.isComposing) {
      if (!(langCode in lastComposingTextRef.current)) {
        lastComposingTextRef.current[langCode] =
          changeOptions?.prevTextOverride !== undefined
            ? changeOptions.prevTextOverride
            : String(localizedMap?.[langCode] ?? "");
      }
      emitMultiLangUpdate({ ...(localizedMap || {}), [langCode]: textVal });
      return;
    }

    const allowedCodes = activeMultiLanguages.map((l) => l.code);
    const hasPendingCompositionBaseline = langCode in lastComposingTextRef.current;
    const prevVal = hasPendingCompositionBaseline
      ? lastComposingTextRef.current[langCode]
      : changeOptions?.prevTextOverride !== undefined
      ? changeOptions.prevTextOverride
      : String(localizedMap?.[langCode] ?? "");
    if (hasPendingCompositionBaseline) {
      delete lastComposingTextRef.current[langCode];
    }

    const newlyTyped = extractNewlyTypedSegment(prevVal, textVal);
    // Check newly typed segment first, then full text (covers IME compositionEnd & pasted text)
    const probeText = newlyTyped || textVal;
    const detectedLang = probeText
      ? detectScriptLanguage(probeText, langCode as LanguageCode, allowedCodes)
      : (langCode as LanguageCode);

    if (detectedLang !== langCode && allowedCodes.includes(detectedLang)) {
      const existingTarget = String(localizedMap?.[detectedLang] ?? "");
      const hasSourceLetters = hasLettersForLanguage(prevVal, langCode);

      const nextSourceVal = hasSourceLetters
        ? sanitizeScriptForLanguage(prevVal, langCode)
        : "";
      const routedRaw = hasSourceLetters ? (newlyTyped || textVal) : textVal;
      const routedSegment = sanitizeScriptForLanguage(routedRaw, detectedLang);
      const nextTargetVal =
        existingTarget && routedSegment && !routedSegment.startsWith(existingTarget)
          ? existingTarget + routedSegment
          : routedSegment || existingTarget;

      const updated: LocalizedValue = {
        ...(localizedMap || {}),
        [langCode]: nextSourceVal,
        [detectedLang]: nextTargetVal,
      };

      if (activeMultiLanguages.length > 1 && !isMultiLangExpanded) {
        setIsMultiLangExpanded(true);
      }
      if (activeMultiLanguages.length > 1) {
        pendingFocusRef.current = {
          lang: detectedLang,
          caretPos: nextTargetVal.length,
        };
      }

      emitMultiLangUpdate(updated);
      return;
    }

    const cleanText = sanitizeScriptForLanguage(textVal, langCode);
    const updated: LocalizedValue = { ...(localizedMap || {}), [langCode]: cleanText };
    emitMultiLangUpdate(updated);
  };

  const multiLangFilledCount = localizedMap
    ? activeMultiLanguages.filter((l) => Boolean(String(localizedMap[l.code] || "").trim())).length
    : 0;

  return {
    isMultiLang,
    currentLang,
    activeMultiLanguages,
    isMultiLangExpanded,
    toggleMultiLangExpanded,
    localizedMap,
    primaryLang,
    handleMultiLangFieldChange,
    multiLangFilledCount,
    multiLangTextareaRefs,
  };
}
