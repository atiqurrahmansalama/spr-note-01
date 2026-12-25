const hijriDateStringCache = new Map();
const hijriDetailsCache = new Map();

/**
 * Convert Gregorian date string (YYYY-MM-DD) to Islamic Hijri Date string
 * Format returned: "3 Safar, 1448h"
 */
export function getHijriDateString(gregorianDateStr) {
  if (!gregorianDateStr) return "";

  if (hijriDateStringCache.has(gregorianDateStr)) {
    return hijriDateStringCache.get(gregorianDateStr);
  }

  try {
    const [year, month, day] = gregorianDateStr.split("-").map(Number);
    if (isNaN(year) || isNaN(month) || isNaN(day)) return "";

    let m = month;
    let y = year;
    if (m <= 2) {
      y -= 1;
      m += 12;
    }
    const a = Math.floor(y / 100);
    const b = 2 - a + Math.floor(a / 4);
    const jdn = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;

    // Islamic Epoch JDN (July 16, 622 CE)
    const islamicEpoch = 1948439.5;
    const daysSinceEpoch = jdn - islamicEpoch;
    const cycle = Math.floor(daysSinceEpoch / 10631);
    const dayOfCycle = daysSinceEpoch - cycle * 10631;

    let yearOfCycle = Math.floor((dayOfCycle - 0.5) / 354.366);
    let dayOfYear = Math.floor(dayOfCycle - yearOfCycle * 354.366);
    if (dayOfYear < 0) dayOfYear = 0;

    const hijriYear = Math.floor(cycle * 30 + yearOfCycle + 1);

    const ISLAMIC_MONTHS = [
      "Muharram",
      "Safar",
      "Rabi' al-Awwal",
      "Rabi' al-Thani",
      "Jumada al-Awwal",
      "Jumada al-Thani",
      "Rajab",
      "Sha'ban",
      "Ramadan",
      "Shawwal",
      "Dhu al-Qi'dah",
      "Dhu al-Hijjah"
    ];

    let hijriMonth = 0;
    let accumulatedDays = 0;
    for (let i = 0; i < 12; i++) {
      const monthDays = (i % 2 === 0) ? 30 : 29;
      if (dayOfYear < accumulatedDays + monthDays) {
        hijriMonth = i;
        break;
      }
      accumulatedDays += monthDays;
    }

    const hijriDay = Math.max(1, Math.floor(dayOfYear - accumulatedDays) + 1);
    const monthName = ISLAMIC_MONTHS[hijriMonth] || "Safar";

    const formatted = `${hijriDay} ${monthName}, ${hijriYear}h`;
    if (hijriDateStringCache.size < 10000) {
      hijriDateStringCache.set(gregorianDateStr, formatted);
    }
    return formatted;
  } catch {
    return "3 Safar, 1448h";
  }
}

/**
 * Convert a Gregorian Date to structured Hijri details
 */
export function getHijriDetails(gregorianDate = new Date()) {
  const d = new Date(gregorianDate);
  const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (hijriDetailsCache.has(dateKey)) {
    return hijriDetailsCache.get(dateKey);
  }

  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();

  let m = month;
  let y = year;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  const jdn = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;

  const islamicEpoch = 1948439.5;
  const daysSinceEpoch = jdn - islamicEpoch;
  const cycle = Math.floor(daysSinceEpoch / 10631);
  const dayOfCycle = daysSinceEpoch - cycle * 10631;

  let yearOfCycle = Math.floor((dayOfCycle - 0.5) / 354.366);
  let dayOfYear = Math.floor(dayOfCycle - yearOfCycle * 354.366);
  if (dayOfYear < 0) dayOfYear = 0;

  const hijriYear = Math.floor(cycle * 30 + yearOfCycle + 1);

  const ISLAMIC_MONTHS = [
    "Muharram",
    "Safar",
    "Rabi' al-Awwal",
    "Rabi' al-Thani",
    "Jumada al-Awwal",
    "Jumada al-Thani",
    "Rajab",
    "Sha'ban",
    "Ramadan",
    "Shawwal",
    "Dhu al-Qi'dah",
    "Dhu al-Hijjah"
  ];

  let hijriMonth = 0;
  let accumulatedDays = 0;
  for (let i = 0; i < 12; i++) {
    const monthDays = (i % 2 === 0) ? 30 : 29;
    if (dayOfYear < accumulatedDays + monthDays) {
      hijriMonth = i;
      break;
    }
    accumulatedDays += monthDays;
  }

  const hijriDay = Math.max(1, Math.floor(dayOfYear - accumulatedDays) + 1);
  const totalDaysInThisMonth = (hijriMonth % 2 === 0) ? 30 : 29;
  const monthName = ISLAMIC_MONTHS[hijriMonth] || "Safar";

  const result = {
    year: hijriYear,
    month: hijriMonth + 1,
    monthName,
    day: hijriDay,
    daysInMonth: totalDaysInThisMonth,
  };

  if (hijriDetailsCache.size < 10000) {
    hijriDetailsCache.set(dateKey, result);
  }

  return result;
}

/**
 * Returns Gregorian start & end dates (YYYY-MM-DD) for the current full Hijri month
 */
export function getCurrentHijriMonthRange(gregorianDate = new Date()) {
  const details = getHijriDetails(gregorianDate);
  const today = new Date(gregorianDate);

  // Start date = today - (hijriDay - 1)
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - (details.day - 1));

  // End date = startDate + (daysInMonth - 1)
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + (details.daysInMonth - 1));

  const startStr = startDate.toISOString().split("T")[0];
  const endStr = endDate.toISOString().split("T")[0];

  return {
    start: startStr,
    end: endStr,
    hijriMonthName: details.monthName,
    hijriYear: details.year,
    label: `Full Hijri Month (${details.monthName})`,
  };
}

const HIJRI_INTL_LOCALE_MAP = {
  en: 'en-US',
  bn: 'bn-BD',
  ar: 'ar-SA',
  ur: 'ur-PK',
};

function resolveHijriIntlParts(dateInput, lang = 'en') {
  const safeLang = HIJRI_INTL_LOCALE_MAP[lang] ? lang : 'en';
  const localeBase = HIJRI_INTL_LOCALE_MAP[safeLang];
  let dateObj;
  if (dateInput instanceof Date) {
    dateObj = dateInput;
  } else if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, d] = dateInput.trim().split('-').map(Number);
    dateObj = new Date(Date.UTC(y, m - 1, d));
  } else {
    dateObj = new Date(dateInput);
  }
  if (isNaN(dateObj.getTime())) return null;

  try {
    const formatter = new Intl.DateTimeFormat(`${localeBase}-u-ca-islamic-umalqura`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const parts = formatter.formatToParts(dateObj);
    const monthName = parts.find((p) => p.type === 'month')?.value || '';
    const dayRaw = parts.find((p) => p.type === 'day')?.value || '';
    const yearRaw = parts.find((p) => p.type === 'year')?.value || '';
    const numericDetails = getHijriDetails(dateObj);
    return {
      monthName: monthName || numericDetails.monthName,
      day: numericDetails.day,
      year: numericDetails.year,
      dayRaw,
      yearRaw,
    };
  } catch {
    const fallback = getHijriDetails(dateObj);
    return {
      monthName: fallback.monthName,
      day: fallback.day,
      year: fallback.year,
      dayRaw: String(fallback.day),
      yearRaw: String(fallback.year),
    };
  }
}

/**
 * Formats localized Hijri month & year (e.g. "Rajab 1448 AH")
 * Uses native Intl Islamic calendar so zero non-English strings are hardcoded.
 */
export function getLocalizedHijriMonthYear(
  dateInput,
  lang = 'en',
  formatNum = (n) => String(n),
  eraSuffix = 'AH'
) {
  const info = resolveHijriIntlParts(dateInput, lang);
  if (!info) return '';
  const formattedYear = formatNum(info.year);
  return eraSuffix ? `${info.monthName} ${formattedYear} ${eraSuffix}` : `${info.monthName} ${formattedYear}`;
}

/**
 * Formats full localized Hijri date string (e.g. "16 Rajab, 1448 AH").
 */
export function getLocalizedHijriDateString(
  dateInput,
  lang = 'en',
  formatNum = (n) => String(n),
  eraSuffix = 'AH'
) {
  const info = resolveHijriIntlParts(dateInput, lang);
  if (!info) return '';
  const formattedDay = formatNum(info.day);
  const formattedYear = formatNum(info.year);
  return eraSuffix
    ? `${formattedDay} ${info.monthName}, ${formattedYear} ${eraSuffix}`
    : `${formattedDay} ${info.monthName}, ${formattedYear}`;
}
