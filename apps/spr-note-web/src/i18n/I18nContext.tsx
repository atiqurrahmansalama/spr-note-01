import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import type {
  LanguageCode,
  TextDirection,
  LanguageConfig,
  I18nContextType,
  TranslationParams,
  NumeralSystem,
} from './types';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  LANGUAGE_COOKIE_NAME,
  SUPPORTED_LANGUAGES,
  LANGUAGE_MAP,
} from './constants';
import { LOCALES } from './locales';
import { formatLocalizedNumber, formatLocalizedDate } from './formatters';
import { getLanguageFromPath, buildLocalizedPath, stripLanguagePrefix } from './routing';
import { resolveEntityText } from './localizedEntity';

// Module-level dynamic translation registry for colocated module locales
const MODULE_LOCALES: Record<string, Partial<Record<LanguageCode, any>>> = {};

export function registerModuleLocales(
  namespace: string,
  locales: Partial<Record<LanguageCode, any>>
) {
  MODULE_LOCALES[namespace] = {
    ...MODULE_LOCALES[namespace],
    ...locales,
  };
}

/**
 * Universal translation resolver function with full fallback chaining.
 * Usable both inside I18nProvider and as safe standalone fallback.
 */
function resolveTranslation(
  language: LanguageCode,
  key: string,
  defaultTextOrParams?: string | TranslationParams,
  params?: TranslationParams
): string {
  let defaultText = '';
  let interpolatedParams: TranslationParams = {};

  if (typeof defaultTextOrParams === 'string') {
    defaultText = defaultTextOrParams;
    if (params && typeof params === 'object') {
      interpolatedParams = params;
    }
  } else if (defaultTextOrParams && typeof defaultTextOrParams === 'object') {
    interpolatedParams = defaultTextOrParams;
  }

  const keys = key.split('.');
  const rootNs = keys[0];
  const subKeys = keys.slice(1);

  const getNested = (dict: any, pathKeys: string[]): string | null => {
    if (!dict) return null;
    let curr = dict;
    for (const k of pathKeys) {
      if (curr && typeof curr === 'object' && k in curr) {
        curr = curr[k];
      } else {
        return null;
      }
    }
    return typeof curr === 'string' ? curr : null;
  };

  // 1. Try active language in module-level registry
  let translation: string | null = MODULE_LOCALES[rootNs]?.[language]
    ? getNested(MODULE_LOCALES[rootNs]![language], subKeys)
    : null;

  // 2. Try active language in global LOCALES dictionary
  if (!translation) {
    translation = getNested(LOCALES[language], keys);
  }

  // 3. Fallback to English in module-level registry
  if (!translation && language !== DEFAULT_LANGUAGE) {
    translation = MODULE_LOCALES[rootNs]?.[DEFAULT_LANGUAGE]
      ? getNested(MODULE_LOCALES[rootNs]![DEFAULT_LANGUAGE], subKeys)
      : null;
  }

  // 4. Fallback to English dictionary if missing in active language
  if (!translation && language !== DEFAULT_LANGUAGE) {
    translation = getNested(LOCALES[DEFAULT_LANGUAGE], keys);
  }

  // 5. Fallback to provided default text or raw key
  if (!translation) {
    translation = defaultText || keys[keys.length - 1] || key;
  }

  // 6. Interpolate variables (supports both {name} and {{name}})
  if (interpolatedParams && Object.keys(interpolatedParams).length > 0) {
    return translation.replace(/\{\{?(\w+)\}?\}/g, (_, varName) => {
      return varName in interpolatedParams ? String(interpolatedParams[varName]) : `{${varName}}`;
    });
  }

  return translation;
}

/**
 * Creates a fully functional, resilient default i18n context object.
 * Guarantees zero white-screen crashes even if components mount before I18nProvider.
 */
export function createDefaultI18nContext(): I18nContextType {
  const language: LanguageCode = DEFAULT_LANGUAGE;
  const config = LANGUAGE_MAP[DEFAULT_LANGUAGE];
  return {
    language,
    direction: config.dir,
    isRTL: config.isRTL,
    config,
    supportedLanguages: SUPPORTED_LANGUAGES,
    setLanguage: () => {},
    numeralSystem: 'LATIN',
    setNumeralSystem: () => {},
    autoRtl: true,
    setAutoRtl: () => {},
    t: (key: string, defaultTextOrParams?: string | TranslationParams, params?: TranslationParams) =>
      resolveTranslation(language, key, defaultTextOrParams, params),
    localizeEntity: (source: any, fields?: string | string[], fallbackText?: string) =>
      resolveEntityText(source, fields, language, fallbackText),
    formatNumber: (num: number | string, options?: Intl.NumberFormatOptions) =>
      formatLocalizedNumber(num, language, options, 'LATIN'),
    formatDate: (date: Date | string | number, options?: Intl.DateTimeFormatOptions) =>
      formatLocalizedDate(date, language, options),
    getLocalizedPath: (path: string, targetLang?: LanguageCode) =>
      buildLocalizedPath(path, targetLang || language),
  };
}

export const fallbackI18nContext: I18nContextType = createDefaultI18nContext();

const I18nContext = createContext<I18nContextType>(fallbackI18nContext);

type EnabledLangMap = Record<LanguageCode, boolean>;

const DEFAULT_ENABLED_LANGUAGES: EnabledLangMap = {
  en: true,
  bn: true,
  ar: true,
  ur: true,
};

function readEnabledLanguageMap(): EnabledLangMap {
  if (typeof window === 'undefined') return DEFAULT_ENABLED_LANGUAGES;
  try {
    const raw = localStorage.getItem('spr_enabled_languages_config');
    if (raw) {
      const parsed = JSON.parse(raw);
      const next: EnabledLangMap = {
        en: parsed.en !== false,
        bn: parsed.bn !== false,
        ar: parsed.ar !== false,
        ur: parsed.ur !== false,
      };
      // Ensure at least one language stays enabled so UI never breaks
      if (!next.en && !next.bn && !next.ar && !next.ur) {
        next[DEFAULT_LANGUAGE] = true;
      }
      return next;
    }
  } catch {
    // fallback
  }
  return DEFAULT_ENABLED_LANGUAGES;
}

function resolveInitialLanguage(): LanguageCode {
  if (typeof window === 'undefined') return DEFAULT_LANGUAGE;

  // 1. URL Path Priority (e.g. /bn/..., /ar/...)
  const pathLang = getLanguageFromPath(window.location.pathname);
  if (pathLang && LANGUAGE_MAP[pathLang]) {
    try {
      const cleanPath = stripLanguagePrefix(window.location.pathname);
      window.history.replaceState(null, '', cleanPath + window.location.search + window.location.hash);
    } catch {
      // Ignore history errors
    }
    return pathLang;
  }


  // 2. LocalStorage Persistence
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) as LanguageCode | null;
    if (saved && LANGUAGE_MAP[saved]) return saved;
  } catch {
    // Ignore storage errors
  }

  // 3. Document Cookie
  try {
    const match = document.cookie.match(new RegExp(`(^| )${LANGUAGE_COOKIE_NAME}=([^;]+)`));
    if (match) {
      const cookieVal = match[2] as LanguageCode;
      if (LANGUAGE_MAP[cookieVal]) return cookieVal;
    }
  } catch {
    // Ignore cookie errors
  }

  // 4. Browser Navigator Language
  try {
    const browserLang = navigator.language?.split('-')[0]?.toLowerCase() as LanguageCode;
    if (browserLang && LANGUAGE_MAP[browserLang]) return browserLang;
  } catch {
    // Ignore navigator errors
  }

  return DEFAULT_LANGUAGE;
}

export interface I18nProviderProps {
  children: React.ReactNode;
}

export function I18nProvider({ children }: I18nProviderProps) {
  const [enabledLangMap, setEnabledLangMap] = useState<EnabledLangMap>(readEnabledLanguageMap);
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const candidate = resolveInitialLanguage();
    const map = readEnabledLanguageMap();
    if (map[candidate] !== false) return candidate;
    const firstAllowed = SUPPORTED_LANGUAGES.find((l) => map[l.code] !== false);
    return firstAllowed?.code || DEFAULT_LANGUAGE;
  });
  const [numeralSystem, setNumeralSystemState] = useState<NumeralSystem>(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('spr_numeral_system') : null;
      if (saved === 'LATIN' || saved === 'LOCALIZED') return saved;
    } catch {}
    const initialLang = resolveInitialLanguage();
    return initialLang === 'en' ? 'LATIN' : 'LOCALIZED';
  });
  const [autoRtl, setAutoRtlState] = useState<boolean>(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('spr_i18n_auto_rtl') : null;
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {}
    return true;
  });

  const setAutoRtl = useCallback((enabled: boolean) => {
    setAutoRtlState(enabled);
    try {
      localStorage.setItem('spr_i18n_auto_rtl', String(enabled));
    } catch {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('spr_auto_rtl_changed', {
          detail: { autoRtl: enabled },
        })
      );
    }
  }, []);

  const setNumeralSystem = useCallback((newSystem: NumeralSystem) => {
    setNumeralSystemState(newSystem);
    try {
      localStorage.setItem('spr_numeral_system', newSystem);
    } catch {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('spr_numeral_system_changed', {
          detail: { numeralSystem: newSystem },
        })
      );
    }
  }, []);

  useEffect(() => {
    const handleStorageUpdate = (e: StorageEvent) => {
      if (!e.key || e.key === 'spr_numeral_system') {
        const val = localStorage.getItem('spr_numeral_system');
        if (val === 'LATIN' || val === 'LOCALIZED') {
          setNumeralSystemState(val);
        }
      }
    };
    const handleCustomUpdate = (e: any) => {
      if (e?.detail?.numeralSystem) {
        setNumeralSystemState(e.detail.numeralSystem);
      }
    };
    window.addEventListener('storage', handleStorageUpdate);
    window.addEventListener('spr_numeral_system_changed', handleCustomUpdate);
    return () => {
      window.removeEventListener('storage', handleStorageUpdate);
      window.removeEventListener('spr_numeral_system_changed', handleCustomUpdate);
    };
  }, []);

  // Listen to Feature & Module Control language enablement changes
  useEffect(() => {
    const syncEnabledLanguages = (detail?: any) => {
      if (detail && typeof detail === 'object') {
        const next: EnabledLangMap = {
          en: detail.en !== false,
          bn: detail.bn !== false,
          ar: detail.ar !== false,
          ur: detail.ur !== false,
        };
        if (!next.en && !next.bn && !next.ar && !next.ur) {
          next[DEFAULT_LANGUAGE] = true;
        }
        setEnabledLangMap(next);
        return;
      }
      setEnabledLangMap(readEnabledLanguageMap());
    };

    const handleFeatureUpdate = (e: any) => syncEnabledLanguages(e?.detail);
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'spr_enabled_languages_config') {
        syncEnabledLanguages();
      }
    };

    window.addEventListener('spr_feature_control_updated', handleFeatureUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('spr_feature_control_updated', handleFeatureUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const availableLanguages = useMemo(() => {
    const filtered = SUPPORTED_LANGUAGES.filter((l) => enabledLangMap[l.code] !== false);
    return filtered.length > 0 ? filtered : [LANGUAGE_MAP[DEFAULT_LANGUAGE]];
  }, [enabledLangMap]);

  // Auto-switch away if current active language gets disabled by Feature Control
  useEffect(() => {
    if (!availableLanguages.some((l) => l.code === language)) {
      setLanguageState(availableLanguages[0]?.code || DEFAULT_LANGUAGE);
    }
  }, [availableLanguages, language]);

  const config = useMemo(() => LANGUAGE_MAP[language] || LANGUAGE_MAP[DEFAULT_LANGUAGE], [language]);
  const isRTL = autoRtl ? config.isRTL : false;
  const direction: TextDirection = isRTL ? 'rtl' : 'ltr';

  // Synchronize document attributes and direction synchronously before paint whenever language changes
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;

    const html = document.documentElement;
    html.setAttribute('lang', language);
    html.setAttribute('dir', direction);

    if (isRTL) {
      html.classList.add('rtl');
      html.classList.remove('ltr');
    } else {
      html.classList.add('ltr');
      html.classList.remove('rtl');
    }

    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      document.cookie = `${LANGUAGE_COOKIE_NAME}=${language};path=/;max-age=31536000;SameSite=Lax`;
    } catch {
      // Ignore storage errors
    }

    window.dispatchEvent(
      new CustomEvent('spr_language_changed', {
        detail: { language, direction, isRTL },
      })
    );
  }, [language, direction, isRTL]);

  const setLanguage = useCallback(
    (newLang: LanguageCode) => {
      if (LANGUAGE_MAP[newLang] && availableLanguages.some((l) => l.code === newLang)) {
        setLanguageState(newLang);
        // Automatically align numerals with the newly selected language;
        // users can still override the numeral system afterwards in Settings.
        const autoNumeral: NumeralSystem = newLang === 'en' ? 'LATIN' : 'LOCALIZED';
        setNumeralSystem(autoNumeral);
      }
    },
    [availableLanguages, setNumeralSystem]
  );

  /**
   * Universal translation lookup with nested key support and variable interpolation.
   * Example: t('common.save') -> "সংরক্ষণ করুন" or "Save"
   * Example: t('common.showingResults', { count: 5 }) -> "Showing 5 results"
   */
  const t = useCallback(
    (
      key: string,
      defaultTextOrParams?: string | TranslationParams,
      params?: TranslationParams
    ): string => {
      let defaultText = '';
      let interpolatedParams: TranslationParams = {};

      if (typeof defaultTextOrParams === 'string') {
        defaultText = defaultTextOrParams;
        if (params && typeof params === 'object') {
          interpolatedParams = params;
        }
      } else if (defaultTextOrParams && typeof defaultTextOrParams === 'object') {
        interpolatedParams = defaultTextOrParams;
      }

      const keys = key.split('.');
      const rootNs = keys[0];
      const subKeys = keys.slice(1);

      const getNested = (dict: any, pathKeys: string[]): string | null => {
        if (!dict) return null;
        let curr = dict;
        for (const k of pathKeys) {
          if (curr && typeof curr === 'object' && k in curr) {
            curr = curr[k];
          } else {
            return null;
          }
        }
        return typeof curr === 'string' ? curr : null;
      };

      // 1. Try active language in module-level registry
      let translation: string | null = MODULE_LOCALES[rootNs]?.[language]
        ? getNested(MODULE_LOCALES[rootNs]![language], subKeys)
        : null;

      // 2. Try active language in global LOCALES dictionary
      if (!translation) {
        translation = getNested(LOCALES[language], keys);
      }

      // 3. Fallback to English in module-level registry
      if (!translation && language !== DEFAULT_LANGUAGE) {
        translation = MODULE_LOCALES[rootNs]?.[DEFAULT_LANGUAGE]
          ? getNested(MODULE_LOCALES[rootNs]![DEFAULT_LANGUAGE], subKeys)
          : null;
      }

      // 4. Fallback to English dictionary if missing in active language
      if (!translation && language !== DEFAULT_LANGUAGE) {
        translation = getNested(LOCALES[DEFAULT_LANGUAGE], keys);
      }

      // 5. Fallback to provided default text or raw key
      if (!translation) {
        translation = defaultText || keys[keys.length - 1] || key;
      }

      // 6. Interpolate variables (supports both {name} and {{name}})
      if (interpolatedParams && Object.keys(interpolatedParams).length > 0) {
        return translation.replace(/\{\{?(\w+)\}?\}/g, (_, varName) => {
          return varName in interpolatedParams ? String(interpolatedParams[varName]) : `{${varName}}`;
        });
      }

      return translation;
    },
    [language]
  );

  const localizeEntity = useCallback(
    (source: any, fields?: string | string[], fallbackText = '') => {
      return resolveEntityText(source, fields, language, fallbackText);
    },
    [language]
  );

  const formatNumber = useCallback(
    (num: number | string, options?: Intl.NumberFormatOptions) => {
      return formatLocalizedNumber(num, language, options, numeralSystem);
    },
    [language, numeralSystem]
  );

  const formatDate = useCallback(
    (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
      return formatLocalizedDate(date, language, options);
    },
    [language]
  );

  const getLocalizedPath = useCallback(
    (path: string, targetLang?: LanguageCode) => {
      return buildLocalizedPath(path, targetLang || language);
    },
    [language]
  );

  const contextValue: I18nContextType = useMemo(
    () => ({
      language,
      direction,
      isRTL,
      config,
      supportedLanguages: availableLanguages,
      setLanguage,
      numeralSystem,
      setNumeralSystem,
      autoRtl,
      setAutoRtl,
      t,
      localizeEntity,
      formatNumber,
      formatDate,
      getLocalizedPath,
    }),
    [
      language,
      direction,
      isRTL,
      config,
      availableLanguages,
      setLanguage,
      numeralSystem,
      setNumeralSystem,
      autoRtl,
      setAutoRtl,
      t,
      localizeEntity,
      formatNumber,
      formatDate,
      getLocalizedPath,
    ]
  );

  return <I18nContext.Provider value={contextValue}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextType {
  const context = useContext(I18nContext);
  return context || fallbackI18nContext;
}
