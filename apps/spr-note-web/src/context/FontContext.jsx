import { useState, useEffect, useMemo, useCallback } from "react";
import {
  FONT_OPTIONS,
  FONT_SIZES,
  DEFAULT_LANGUAGE_FONT_IDS,
} from "../constants/fontConstants";
import { FontContext } from "./FontContextObject";
import { appearanceSettings as appStore } from "../utils/localStore";
import { useI18n } from "../i18n";
import {
  loadStoredCustomFonts,
  saveCustomFontFile,
  deleteStoredCustomFont,
} from "../utils/customFontStore";

export function FontProvider({ children }) {
  const { language } = useI18n();
  const [fontId, setFontId] = useState(() => appStore.getFontId());
  const [fontSizeId, setFontSizeId] = useState(() => appStore.getFontSize());
  const [languageFonts, setLanguageFonts] = useState(() => appStore.getLanguageFonts() || {});
  const [customFonts, setCustomFonts] = useState([]);

  // Load persisted custom fonts once on mount and when user/tenant auth updates
  const refreshCustomFonts = useCallback(async () => {
    try {
      const list = await loadStoredCustomFonts();
      setCustomFonts(list);
    } catch {
      setCustomFonts([]);
    }
  }, []);

  useEffect(() => {
    refreshCustomFonts();
    const handleAuthOrTenant = () => refreshCustomFonts();
    window.addEventListener("spr_auth_updated", handleAuthOrTenant);
    window.addEventListener("spr_tenant_changed", handleAuthOrTenant);
    return () => {
      window.removeEventListener("spr_auth_updated", handleAuthOrTenant);
      window.removeEventListener("spr_tenant_changed", handleAuthOrTenant);
    };
  }, [refreshCustomFonts]);

  const allFontOptions = useMemo(
    () => [...customFonts, ...FONT_OPTIONS],
    [customFonts]
  );

  const resolveFontById = useCallback(
    (targetId, fallbackId = "Outfit") => {
      return (
        allFontOptions.find((f) => f.id === targetId) ||
        allFontOptions.find((f) => f.id === fallbackId) ||
        FONT_OPTIONS[2] ||
        FONT_OPTIONS[0]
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
    return DEFAULT_LANGUAGE_FONT_IDS[language] || fontId;
  }, [languageFonts, language, fontId]);

  const activeFont = useMemo(
    () => resolveFontById(effectiveFontIdForLanguage, fontId),
    [resolveFontById, effectiveFontIdForLanguage, fontId]
  );

  const globalFont = useMemo(
    () => resolveFontById(fontId, "Outfit"),
    [resolveFontById, fontId]
  );

  const activeFontSize = useMemo(
    () =>
      FONT_SIZES.find((s) => s.id === fontSizeId) ||
      FONT_SIZES.find((s) => s.id === "normal") ||
      FONT_SIZES[2],
    [fontSizeId]
  );

  // Persist & apply CSS font variables for all languages + current document fontFamily
  useEffect(() => {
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
          : DEFAULT_LANGUAGE_FONT_IDS[langCode] || fontId;
      const fontObj = resolveFontById(resolvedId, fontId);
      root.style.setProperty(`--font-${langCode}`, fontObj.css);
    });

    root.style.fontFamily = activeFont.css;
    document.body.style.fontFamily = activeFont.css;
  }, [fontId, languageFonts, activeFont, resolveFontById]);

  useEffect(() => {
    appStore.saveFontSize(fontSizeId);
    if (typeof document !== "undefined") {
      document.documentElement.style.fontSize = activeFontSize.px;
    }
  }, [fontSizeId, activeFontSize]);

  const setLanguageFont = useCallback((langCode, nextFontId) => {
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
    async (file, options = {}) => {
      const { name, targetLanguage } = options || {};
      const record = await saveCustomFontFile(file, name);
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

  const removeCustomFont = useCallback(
    async (targetId) => {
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
    },
    []
  );

  const resetDefaults = useCallback(() => {
    setFontId("Outfit");
    setFontSizeId("normal");
    setLanguageFonts({});
  }, []);

  const value = useMemo(
    () => ({
      fontId,
      setFontId,
      fontSizeId,
      setFontSizeId,
      activeFont,
      globalFont,
      activeFontSize,
      fontOptions: allFontOptions,
      builtInFonts: FONT_OPTIONS,
      customFonts,
      languageFonts,
      setLanguageFont,
      getFontForLanguage: (langCode) => {
        const specificId = languageFonts?.[langCode];
        const targetId =
          specificId && specificId !== "auto"
            ? specificId
            : langCode === "en"
            ? fontId
            : DEFAULT_LANGUAGE_FONT_IDS[langCode] || fontId;
        return resolveFontById(targetId, fontId);
      },
      uploadCustomFont,
      removeCustomFont,
      fontSizes: FONT_SIZES,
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
      resetDefaults,
    ]
  );

  return <FontContext.Provider value={value}>{children}</FontContext.Provider>;
}
