/**
 * SPR Note — Localized Number & Date/Time Formatters
 * ==================================================
 * High-performance Intl formatting utilities for multi-language display.
 */

import type { LanguageCode, NumeralSystem } from './types';

const LOCALE_TAG_MAP: Record<LanguageCode, string> = {
  en: 'en-US',
  bn: 'bn-BD',
  ar: 'ar-SA',
  ur: 'ur-PK',
};

/**
 * Formats a numeric value using locale-specific digits and conventions.
 * If numeralSystem is 'LATIN', universally renders standard Western Arabic digits (1, 2, 3...).
 * If numeralSystem is 'LOCALIZED', renders native script digits (১, ২, ৩ / ١, ٢, ٣...).
 */
export function formatLocalizedNumber(
  value: number | string,
  lang: LanguageCode = 'en',
  options?: Intl.NumberFormatOptions,
  numeralSystem?: NumeralSystem
): string {
  const num = typeof value === 'string' ? Number(value) : value;
  if (isNaN(num)) return String(value);

  const effectiveSystem: NumeralSystem =
    numeralSystem ||
    (typeof localStorage !== 'undefined'
      ? (localStorage.getItem('spr_numeral_system') as NumeralSystem) || 'LATIN'
      : 'LATIN');

  const effectiveLang: LanguageCode = effectiveSystem === 'LATIN' ? 'en' : lang;
  const localeTag = LOCALE_TAG_MAP[effectiveLang] || 'en-US';
  try {
    return new Intl.NumberFormat(localeTag, options).format(num);
  } catch {
    return String(num);
  }
}

/**
 * Formats a date using locale-specific calendar and language conventions.
 */
export function formatLocalizedDate(
  date: Date | string | number,
  lang: LanguageCode = 'en',
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
): string {
  if (!date) return '';

  let d: Date;
  if (date instanceof Date) {
    d = date;
  } else if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    // Parse ISO date-only strings in local calendar space to prevent UTC off-by-one shifts
    const [y, m, day] = date.trim().split('-').map(Number);
    d = new Date(y, m - 1, day);
  } else {
    d = new Date(date);
  }

  if (isNaN(d.getTime())) return typeof date === 'string' ? date : '';

  const localeTag = LOCALE_TAG_MAP[lang] || 'en-US';
  try {
    return new Intl.DateTimeFormat(localeTag, options).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}
