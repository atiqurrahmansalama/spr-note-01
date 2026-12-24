/**
 * SPR Note — Enterprise Localized Entity Field Utilities
 * =======================================================
 * Pure TypeScript utilities for dynamic multi-language entity data structures.
 * Supports hybrid storage: string fallback and dictionary object { en, bn, ar, ur }.
 */

import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from './constants';
import type { LanguageCode } from './types';

export type LocalizedValue = Partial<Record<LanguageCode, string>> & Record<string, string | undefined>;

export type LocalizedFieldInput = string | LocalizedValue | null | undefined;

/**
 * Normalizes any input value into a canonical LocalizedValue dictionary object.
 */
export function normalizeLocalizedValue(
  value: LocalizedFieldInput,
  currentLanguage: LanguageCode = DEFAULT_LANGUAGE
): LocalizedValue {
  if (value === null || value === undefined) {
    return {};
  }

  if (typeof value === 'string') {
    if (value === '') return {};
    const detected = detectScriptLanguage(value, currentLanguage);
    if (detected !== DEFAULT_LANGUAGE) {
      return {
        [detected]: value,
      };
    }
    return {
      [currentLanguage]: value,
      [DEFAULT_LANGUAGE]: value,
    };
  }

  if (typeof value === 'object') {
    const result: LocalizedValue = {};
    for (const [key, val] of Object.entries(value)) {
      if (typeof val === 'string') {
        result[key as LanguageCode] = val;
      }
    }
    return result;
  }

  return {};
}

/**
 * Resolves the best human-readable text from a LocalizedFieldInput for a requested language.
 * Follows enterprise English-default fallback cascade:
 * 1. Target Language
 * 2. English Default ('en')
 * 3. Fallback empty string (or specified fallbackLang if provided and non-'en')
 */
export function getLocalizedValue(
  value: LocalizedFieldInput,
  targetLang: LanguageCode = DEFAULT_LANGUAGE,
  fallbackLang: LanguageCode = DEFAULT_LANGUAGE
): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;

  if (typeof value === 'object') {
    // 1. Target language check (use trim() for presence only so live trailing spaces stay intact)
    if (value[targetLang] !== undefined && value[targetLang] !== null && String(value[targetLang]).trim().length > 0) {
      return String(value[targetLang]);
    }

    // 2. Strict English default fallback when target language data is absent
    if (value[DEFAULT_LANGUAGE] !== undefined && value[DEFAULT_LANGUAGE] !== null && String(value[DEFAULT_LANGUAGE]).trim().length > 0) {
      return String(value[DEFAULT_LANGUAGE]);
    }

    // 3. Explicit secondary fallback if different
    if (fallbackLang !== DEFAULT_LANGUAGE && fallbackLang !== targetLang && value[fallbackLang] !== undefined && value[fallbackLang] !== null && String(value[fallbackLang]).trim().length > 0) {
      return String(value[fallbackLang]);
    }
  }

  return '';
}

const LANGUAGE_FIELD_ALIASES: Record<LanguageCode, (base: string) => string[]> = {
  en: (base) => [`${base}_en`, `english_${base}`, `${base}_english`, base],
  bn: (base) => [`${base}_bn`, `bangla_${base}`, `${base}_bangla`, `bn_${base}`],
  ar: (base) => [`${base}_ar`, `arabic_${base}`, `${base}_arabic`, `ar_${base}`],
  ur: (base) => [`${base}_ur`, `urdu_${base}`, `${base}_urdu`, `ur_${base}`],
};

/**
 * Dynamic Entity Field Resolver for hardcoded/multi-language DB & frontend records.
 * Automatically picks the active application language (from dict fields, `<field>_i18n`,
 * `<field>_bn`, `<field>_ar`, `<field>_ur`, `bangla_name`, etc.), and cleanly falls back
 * to English (`<field>_en` / base `<field>`) whenever the active language value is absent.
 */
export function resolveEntityText(
  source: any,
  fields: string | string[] = ['name', 'full_name', 'title', 'label'],
  targetLang: LanguageCode = DEFAULT_LANGUAGE,
  fallbackText = ''
): string {
  if (source === null || source === undefined) return fallbackText;
  if (typeof source === 'string' || typeof source === 'number') {
    return String(source);
  }

  // Direct localized map { en, bn, ar, ur }
  if (
    typeof source === 'object' &&
    !Array.isArray(source) &&
    ('en' in source || 'bn' in source || 'ar' in source || 'ur' in source)
  ) {
    const resolvedMapVal = getLocalizedValue(source as LocalizedValue, targetLang, DEFAULT_LANGUAGE);
    if (resolvedMapVal) return resolvedMapVal;
  }

  const fieldList = Array.isArray(fields) ? fields : [fields];

  const extractFromField = (base: string, lang: LanguageCode): string => {
    // 1. Check `<field>_i18n` nested dictionary if present
    const i18nObj = source?.[`${base}_i18n`] || source?.translations?.[base] || source?.[`${base}_translations`];
    if (i18nObj && typeof i18nObj === 'object') {
      const val = i18nObj[lang];
      if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    }

    // 2. Check direct field if it is already a LocalizedValue dictionary
    const directVal = source?.[base];
    if (directVal && typeof directVal === 'object' && !Array.isArray(directVal)) {
      const val = directVal[lang];
      if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    }

    // 3. Check language-specific suffixed/aliased keys (`name_bn`, `bangla_name`, `name_ar`, etc.)
    const candidateKeys = LANGUAGE_FIELD_ALIASES[lang]?.(base) || [`${base}_${lang}`];
    for (const key of candidateKeys) {
      const raw = source?.[key];
      if (typeof raw === 'string' && raw.trim().length > 0) {
        return raw.trim();
      }
    }

    return '';
  };

  // Pass 1: Try requested active language across candidate fields
  if (targetLang !== DEFAULT_LANGUAGE) {
    for (const base of fieldList) {
      const matched = extractFromField(base, targetLang);
      if (matched) return matched;
    }
  }

  // Pass 2: Strict English default fallback across candidate fields (`<field>_en`, base string `<field>`)
  for (const base of fieldList) {
    const enMatch = extractFromField(base, DEFAULT_LANGUAGE);
    if (enMatch) return enMatch;

    const i18nObj = source?.[`${base}_i18n`] || source?.translations?.[base] || source?.[`${base}_translations`];
    if (i18nObj && typeof i18nObj[DEFAULT_LANGUAGE] === 'string' && i18nObj[DEFAULT_LANGUAGE].trim()) {
      return i18nObj[DEFAULT_LANGUAGE].trim();
    }

    const rawBase = source?.[base];
    if (typeof rawBase === 'string' && rawBase.trim().length > 0) {
      return rawBase.trim();
    }
  }

  return fallbackText;
}

/**
 * Returns the count of filled languages for a given localized field.
 */
export function getFilledLanguagesCount(value: LocalizedFieldInput): number {
  if (!value) return 0;
  if (typeof value === 'string') return value.trim().length > 0 ? 1 : 0;
  if (typeof value === 'object') {
    return Object.values(value).filter((v) => typeof v === 'string' && v.trim().length > 0).length;
  }
  return 0;
}

/**
 * Checks if a field has values in multiple languages (2 or more).
 */
export function hasMultiLanguageContent(value: LocalizedFieldInput): boolean {
  return getFilledLanguagesCount(value) > 1;
}

/**
 * Checks if a field has at least one valid language value filled (1 or more).
 */
export function hasAnyLanguageContent(value: LocalizedFieldInput): boolean {
  return getFilledLanguagesCount(value) > 0;
}

/**
 * Returns summary badges or active language codes populated in the value.
 */
export function getPopulatedLanguageCodes(value: LocalizedFieldInput): LanguageCode[] {
  if (!value) return [];
  if (typeof value === 'string') return [DEFAULT_LANGUAGE];
  if (typeof value === 'object') {
    const codes: LanguageCode[] = [];
    for (const langConfig of SUPPORTED_LANGUAGES) {
      if (value[langConfig.code] && String(value[langConfig.code]).trim().length > 0) {
        codes.push(langConfig.code);
      }
    }
    return codes;
  }
  return [];
}

const BENGALI_SCRIPT_REGEX = /[\u0980-\u09FF]/;
const ARABIC_SCRIPT_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const URDU_SPECIFIC_REGEX = /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2\u067E\u0686\u0698\u06AF\u06A9]/;
const LATIN_SCRIPT_REGEX = /[A-Za-z]/;

/**
 * Checks whether a text string contains alphabetic script characters belonging to the given language.
 */
export function hasLettersForLanguage(text: string, langCode: string): boolean {
  if (!text) return false;
  const code = String(langCode || '').toLowerCase();
  if (code === 'en') return LATIN_SCRIPT_REGEX.test(text);
  if (code === 'bn') return BENGALI_SCRIPT_REGEX.test(text);
  if (code === 'ar' || code === 'ur') return ARABIC_SCRIPT_REGEX.test(text);
  return false;
}

/**
 * Extracts the newly inserted substring between a previous input string and next input string.
 */
export function extractNewlyTypedSegment(prevText: string, nextText: string): string {
  if (!nextText) return '';
  if (!prevText) return nextText;
  if (nextText === prevText) return '';

  let prefixLen = 0;
  const minLen = Math.min(prevText.length, nextText.length);
  while (prefixLen < minLen && prevText[prefixLen] === nextText[prefixLen]) {
    prefixLen++;
  }

  let prevSuffix = prevText.length;
  let nextSuffix = nextText.length;
  while (
    prevSuffix > prefixLen &&
    nextSuffix > prefixLen &&
    prevText[prevSuffix - 1] === nextText[nextSuffix - 1]
  ) {
    prevSuffix--;
    nextSuffix--;
  }

  return nextText.slice(prefixLen, nextSuffix);
}

/**
 * Detects the dominant script language of a given text string within optional allowed languages.
 * Returns 'bn' for Bengali, 'ur' for Urdu-specific letters or active 'ur' context,
 * 'ar' for Arabic script, and 'en' for English/Latin.
 */
export function detectScriptLanguage(
  text: string,
  fallback: LanguageCode = DEFAULT_LANGUAGE,
  allowedLanguages?: readonly LanguageCode[]
): LanguageCode {
  if (!text) return fallback;
  const isAllowed = (code: LanguageCode): boolean =>
    !allowedLanguages || allowedLanguages.length === 0 || allowedLanguages.includes(code);

  if (BENGALI_SCRIPT_REGEX.test(text) && isAllowed('bn')) return 'bn';

  if (ARABIC_SCRIPT_REGEX.test(text)) {
    if (fallback === 'ur' && isAllowed('ur')) return 'ur';
    if (URDU_SPECIFIC_REGEX.test(text) && isAllowed('ur')) return 'ur';
    if (fallback === 'ar' && isAllowed('ar')) return 'ar';
    if (isAllowed('ar')) return 'ar';
    if (isAllowed('ur')) return 'ur';
  }

  if (LATIN_SCRIPT_REGEX.test(text) && isAllowed('en')) return 'en';
  return fallback;
}

/**
 * Strips out script characters that do not belong to the target language script.
 * Enforces strict script isolation:
 * - 'en': Allows Latin letters, numbers, punctuation, spaces. Disallows Bengali, Arabic, Urdu scripts.
 * - 'bn': Allows Bengali characters, Bengali digits, standard digits, punctuation, spaces. Disallows Latin letters and Arabic/Urdu scripts.
 * - 'ar': Allows Arabic characters, Arabic digits, standard digits, punctuation, spaces. Disallows Latin and Bengali scripts.
 * - 'ur': Allows Urdu/Arabic characters, digits, punctuation, spaces. Disallows Latin and Bengali scripts.
 */
export function sanitizeScriptForLanguage(text: string, langCode: string): string {
  if (!text) return '';
  const lang = String(langCode || '').toLowerCase();

  if (lang === 'en') {
    // Disallow Bengali (\u0980-\u09FF) and Arabic/Urdu (\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF)
    return text.replace(/[\u0980-\u09FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g, '');
  }

  if (lang === 'bn') {
    // Disallow English letters ([A-Za-z]) and Arabic/Urdu scripts
    return text.replace(/[A-Za-z\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g, '');
  }

  if (lang === 'ar' || lang === 'ur') {
    // Disallow English letters ([A-Za-z]) and Bengali script ([\u0980-\u09FF])
    return text.replace(/[A-Za-z\u0980-\u09FF]/g, '');
  }

  return text;
}

/**
 * Resolves or generates the appropriate native language placeholder for an input.
 */
export function getLocalizedPlaceholder(
  placeholder: string | Record<string, string> | undefined,
  langCode: string,
  label?: any
): string {
  const code = String(langCode || DEFAULT_LANGUAGE).toLowerCase();
  const langConfig = SUPPORTED_LANGUAGES.find((l) => l.code === code);

  // 1. Explicit object dictionary
  if (placeholder && typeof placeholder === 'object') {
    if (placeholder[code]) return placeholder[code];
    if (placeholder[DEFAULT_LANGUAGE]) return placeholder[DEFAULT_LANGUAGE];
  }

  // 2. Custom string placeholder for English
  if (typeof placeholder === 'string' && placeholder.trim().length > 0) {
    if (code === 'en') return placeholder;

    // Common example names translation
    const lower = placeholder.toLowerCase();
    if (lower.includes('abdullah')) {
      if (code === 'bn') return 'যেমন: আব্দুল্লাহ ইবনে ওমর';
      if (code === 'ar') return 'مثال: عبد الله بن عمر';
      if (code === 'ur') return 'مثال: عبداللہ بن عمر';
    }
  }

  // 3. Built-in native language placeholder from language configuration
  if (langConfig?.defaultPlaceholder) {
    return langConfig.defaultPlaceholder;
  }

  // 4. Default fallback
  if (code === 'bn') return 'বাংলায় লিখুন...';
  if (code === 'ar') return 'اكتب بالعربية...';
  if (code === 'ur') return 'اردو میں درج کریں...';
  return 'Enter in English...';
}


