import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback } from "react";
import {
  FONT_OPTIONS,
  FONT_SIZES,
  DEFAULT_LANGUAGE_FONT_IDS,
} from "../constants/fontConstants";
import {
  FontContext,
  type FontContextValue,
  type FontOption,
  type FontSizeOption,
} from "./FontContextObject";
import { appearanceSettings as appStore } from "../utils/localStore";
import { useI18n } from "../i18n";
import {
  loadStoredCustomFonts,
  saveCustomFontFile,
  deleteStoredCustomFont,
} from "../utils/customFontStore";

export interface FontProviderProps {
  children: React.ReactNode;
}

export function FontProvider({ children }: FontProviderProps): React.JSX.Element {
  const { language } = useI18n();
  const [fontId, setFontId] = useState<string>(() => appStore.getFontId());
  const [fontSizeId, setFontSizeId] = useState<string>(() => appStore.getFontSize());
  const [languageFonts, setLanguageFonts] = useState<Record<string, string>>(
    () => (appStore.getLanguageFonts() || {}) as Record<string, string>
  );
  const [customFonts, setCustomFonts] = useState<FontOption[]>([]);
  const [fontRevision, setFontRevision] = useState<number>(0);

  // Load persisted custom fonts once on mount and when user/tenant auth updates
  const refreshCustomFonts = useCallback(async () => {
    try {
      const list = (await loadStoredCustomFonts()) as FontOption[];
      setCustomFonts(list);
    } catch {
      setCustomFonts([]);
    }
  }, []);

  useEffect(() => {
    refreshCustomFonts();
    const handleAuthOrTenant = () => {
      refreshCustomFonts();
    };
    window.addEventListener("spr_auth_updated", handleAuthOrTenant);
    window.addEventListener("spr_tenant_changed", handleAuthOrTenant);
    return () => {
      window.removeEventListener("spr_auth_updated", handleAuthOrTenant);
      window.removeEventListener("spr_tenant_changed", handleAuthOrTenant);
    };
  }, [refreshCustomFonts]);

  const allFontOptions = useMemo<FontOption[]>(
    () => [...customFonts, ...(FONT_OPTIONS as FontOption[])],
    [customFonts]
  );

  const resolveFontById = useCallback(
    (targetId: string, fallbackId = "Outfit"): FontOption => {
      return (
        allFontOptions.find((f) => f.id === targetId) ||
        allFontOptions.find((f) => f.id === fallbackId) ||
        (FONT_OPTIONS as FontOption[])[2] ||
        (FONT_OPTIONS as FontOption[])[0]
      );
    },
    [allFontOptions]
  );

  // Effective font for the currently active UI language
  const effectiveFontIdForLanguage = useMemo(() => {
    const langSpecific = languageFonts?.[language];
    if (langSpecific && langSpecific !== "auto") {
      return langSpecific;
    }
    if (language === "en") {
      return fontId;
    }
    return (DEFAULT_LANGUAGE_FONT_IDS as Record<string, string>)[language] || fontId;
  }, [languageFonts, language, fontId]);

  const activeFont = useMemo(
    () => resolveFontById(effectiveFontIdForLanguage, fontId),
    [resolveFontById, effectiveFontIdForLanguage, fontId]
  );

  const globalFont = useMemo(() => resolveFontById(fontId, "Outfit"), [resolveFontById, fontId]);

  const activeFontSize = useMemo<FontSizeOption>(
    () =>
      (FONT_SIZES as FontSizeOption[]).find((s) => s.id === fontSizeId) ||
      (FONT_SIZES as FontSizeOption[]).find((s) => s.id === "normal") ||
      (FONT_SIZES as FontSizeOption[])[2],
    [fontSizeId]
  );

  // Synchronously persist & apply CSS font variables BEFORE paint so top navbar, breadcrumb bar,
  // sidebar, inputs, and tooltips update instantaneously on first click without page refresh.
  useLayoutEffect(() => {
    appStore.saveFontId(fontId);
    appStore.saveLanguageFonts(languageFonts);

    if (typeof document === "undefined") return;
    const root = document.documentElement;

    const langs = ["en", "bn", "ar", "ur"];
    langs.forEach((langCode) => {
      const specificId = languageFonts?.[langCode];
      const resolvedId =
        specificId && specificId !== "auto"
          ? specificId
          : langCode === "en"
          ? fontId
          : (DEFAULT_LANGUAGE_FONT_IDS as Record<string, string>)[langCode] || fontId;
      const fontObj = resolveFontById(resolvedId, fontId);
      root.style.setProperty(`--font-${langCode}`, fontObj.css);
    });

    root.style.setProperty("--font-active", activeFont.css);
    root.style.setProperty("--font-sans", activeFont.css);
    root.style.setProperty("--font-mono", activeFont.css);
    root.setAttribute("data-font", activeFont.id);
    root.style.fontFamily = activeFont.css;
    document.body.style.fontFamily = activeFont.css;
    // Force immediate composited chrome repaint (header/navbar/buttons) on first language/font switch
    void root.offsetHeight;
    setFontRevision((prev) => prev + 1);

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_font_changed", {
          detail: { fontId: activeFont.id, language, css: activeFont.css },
        })
      );
    }

    let cancelled = false;
    const primaryFamilyMatch = String(activeFont.css || "").match(/^\s*['"]?([^'",]+)['"]?/);
    const primaryFamily = primaryFamilyMatch?.[1]?.trim();
    const isSystemKeyword =
      !primaryFamily ||
      /^(system-ui|-apple-system|BlinkMacSystemFont|sans-serif|serif|monospace|inherit)$/i.test(
        primaryFamily
      );

    if (!isSystemKeyword && typeof document.fonts?.load === "function") {
      const weights = ["400", "500", "600", "700"];
      Promise.allSettled(
        weights.map((w) => document.fonts.load(`${w} 14px "${primaryFamily}"`))
      ).then(() => {
        if (cancelled) return;
        root.style.setProperty("--font-active", activeFont.css);
        root.style.setProperty("--font-sans", activeFont.css);
        root.style.setProperty("--font-mono", activeFont.css);
        root.setAttribute("data-font-rev", String(Date.now()));
        void root.offsetHeight;
        setFontRevision((prev) => prev + 1);
        window.dispatchEvent(
          new CustomEvent("spr_font_changed", {
            detail: { fontId: activeFont.id, language, css: activeFont.css, loaded: true },
          })
        );
      });
    }

    return () => {
      cancelled = true;
    };
  }, [fontId, languageFonts, activeFont, language, resolveFontById]);

  useEffect(() => {
    appStore.saveFontSize(fontSizeId);
    if (typeof document !== "undefined") {
      document.documentElement.style.fontSize = activeFontSize.px;
    }
  }, [fontSizeId, activeFontSize]);

  const setLanguageFont = useCallback((langCode: string, nextFontId: string) => {
    setLanguageFonts((prev) => {
      const updated = { ...(prev || {}) };
      if (!nextFontId || nextFontId === "auto") {
        delete updated[langCode];
      } else {
        updated[langCode] = nextFontId;
      }
      return updated;
    });
  }, []);

  const uploadCustomFont = useCallback(
    async (file: File, options: { name?: string; targetLanguage?: string } = {}) => {
      const { name, targetLanguage } = options || {};
      const record = (await saveCustomFontFile(file, name)) as FontOption;
      setCustomFonts((prev) => [...prev.filter((f) => f.id !== record.id), record]);

      if (targetLanguage && targetLanguage !== "global") {
        setLanguageFont(targetLanguage, record.id);
      } else {
        setFontId(record.id);
      }
      return record;
    },
    [setLanguageFont]
  );

  const removeCustomFont = useCallback(async (targetId: string) => {
    await deleteStoredCustomFont(targetId);
    setCustomFonts((prev) => prev.filter((f) => f.id !== targetId));
    setFontId((prev) => (prev === targetId ? "Outfit" : prev));
    setLanguageFonts((prev) => {
      const next = { ...(prev || {}) };
      let changed = false;
      Object.keys(next).forEach((k) => {
        if (next[k] === targetId) {
          delete next[k];
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  const resetDefaults = useCallback(() => {
    setFontId("Outfit");
    setFontSizeId("normal");
    setLanguageFonts({});
  }, []);

  const value = useMemo<FontContextValue>(
    () => ({
      fontId,
      setFontId,
      fontSizeId,
      setFontSizeId,
      activeFont,
      globalFont,
      activeFontSize,
      fontOptions: allFontOptions,
      builtInFonts: FONT_OPTIONS as FontOption[],
      customFonts,
      languageFonts,
      setLanguageFont,
      getFontForLanguage: (langCode: string) => {
        const specificId = languageFonts?.[langCode];
        const targetId =
          specificId && specificId !== "auto"
            ? specificId
            : langCode === "en"
            ? fontId
            : (DEFAULT_LANGUAGE_FONT_IDS as Record<string, string>)[langCode] || fontId;
        return resolveFontById(targetId, fontId);
      },
      uploadCustomFont,
      removeCustomFont,
      fontSizes: FONT_SIZES as FontSizeOption[],
      fontRevision,
      resetDefaults,
    }),
    [
      fontId,
      fontSizeId,
      activeFont,
      globalFont,
      activeFontSize,
      allFontOptions,
      customFonts,
      languageFonts,
      setLanguageFont,
      resolveFontById,
      uploadCustomFont,
      removeCustomFont,
      fontRevision,
      resetDefaults,
    ]
  );

  return <FontContext.Provider value={value}>{children}</FontContext.Provider>;
}
