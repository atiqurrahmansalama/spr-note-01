/**
 * SPR Note — Enterprise Input Validators & Sanitizers
 * 
 * Provides pure validation functions, auto-sanitizers, and formatters
 * for all input fields across the application.
 */

// ============================================================================
// 1. PURE VALIDATORS
// ============================================================================

/**
 * Normalizes Bengali, Arabic, and Urdu numerals to ASCII digits and strips formatting symbols.
 */
export function normalizePhoneDigits(phone) {
  if (!phone) return "";
  const map = {
    "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
    "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
    "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
    "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  };
  return String(phone)
    .trim()
    .replace(/[০-৯٠-٩۰-۹]/g, (d) => map[d] ?? d)
    .replace(/[\s\-().]/g, "");
}

/**
 * Detects whether a phone number uses a Bangladeshi prefix (+880, 00880, 880, or 01).
 */
export function isBangladeshiPhonePrefix(phone) {
  const cleaned = normalizePhoneDigits(phone);
  return (
    cleaned.startsWith("+880") ||
    cleaned.startsWith("00880") ||
    cleaned.startsWith("880") ||
    cleaned.startsWith("01")
  );
}

/**
 * Validates Bangladesh mobile phone numbers.
 * Supports standard local 11 digits (01[3-9]XXXXXXXX) as well as +880 / 00880 / 880 country codes.
 */
export function validateBDPhone(phone) {
  if (!phone) return false;
  const cleaned = normalizePhoneDigits(phone);

  // 1) +8801[3-9]XXXXXXXX (14 chars) or 008801[3-9]XXXXXXXX (16 chars)
  if (/^(\+880|00880)1[3-9]\d{8}$/.test(cleaned)) return true;

  // 2) 8801[3-9]XXXXXXXX (13 digits)
  if (/^8801[3-9]\d{8}$/.test(cleaned)) return true;

  // 3) Standard local 01[3-9]XXXXXXXX (11 digits)
  if (/^01[3-9]\d{8}$/.test(cleaned)) return true;

  return false;
}

/**
 * Smart phone validator:
 * - If input starts with +880, 00880, 880, or 01 -> strictly enforces Bangladeshi mobile format.
 * - Otherwise (foreign/international number) -> accepts standard international format (7-15 digits, optional leading +).
 */
export function validateSmartPhone(phone) {
  if (!phone) return { valid: false, region: "unknown", reason: "empty" };
  const cleaned = normalizePhoneDigits(phone);
  if (!cleaned) return { valid: false, region: "unknown", reason: "empty" };

  if (isBangladeshiPhonePrefix(cleaned)) {
    const valid = validateBDPhone(cleaned);
    return {
      valid,
      region: "BD",
      reason: valid ? null : "invalid_bd",
    };
  }

  // Foreign/international number: optional leading +, 7 to 15 digits (E.164 compliant, no BD restriction)
  const digits = cleaned.replace(/[^\d]/g, "");
  const valid = /^\+?\d{7,15}$/.test(cleaned) && digits.length >= 7 && digits.length <= 15;
  return {
    valid,
    region: "INTL",
    reason: valid ? null : "invalid_intl",
  };
}

/**
 * Validates international phone numbers while strictly enforcing BD rules for +880 / 880 / 01 prefixes.
 */
export function validateInternationalPhone(phone) {
  return validateSmartPhone(phone).valid;
}

/**
 * Validates National ID Number (NID).
 * Accepts 10 (Smart NID), 13 (Old NID), or 17 (13 digit prefixed with birth year) digits.
 */
export function validateNID(nid) {
  if (!nid) return false;
  const cleaned = String(nid).replace(/[^\d]/g, "");
  return [10, 13, 17].includes(cleaned.length);
}

/**
 * Validates 17-digit Birth Registration Certificate Number (BRN).
 */
export function validateBRN(brn) {
  if (!brn) return false;
  const cleaned = String(brn).replace(/[^\d]/g, "");
  return cleaned.length === 17;
}

/**
 * Validates standard email address format according to RFC 5322 specs.
 */
export function validateEmail(email) {
  if (!email) return false;
  const trimmed = String(email).trim();
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmed);
}

/**
 * Validates web URL format (http://, https://, or www.).
 */
export function validateURL(url) {
  if (!url) return false;
  const trimmed = String(url).trim();
  try {
    const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    return Boolean(parsed.hostname && parsed.hostname.includes("."));
  } catch {
    return false;
  }
}

/**
 * Validates numeric value within optional min and max bounds.
 * @param {unknown} value
 * @param {{ min?: number; max?: number; allowDecimals?: boolean; allowNegative?: boolean }} [options]
 */
export function validateNumber(value, { min, max, allowDecimals = true, allowNegative = false } = {}) {
  if (value === "" || value === null || value === undefined) return false;
  const num = Number(value);
  if (isNaN(num)) return false;
  if (!allowNegative && num < 0) return false;
  if (!allowDecimals && !Number.isInteger(num)) return false;
  if (min !== undefined && num < min) return false;
  if (max !== undefined && num > max) return false;
  return true;
}

/**
 * Formats and calculates age from DOB string to "X Yrs Y Mos" format.
 */
export function calculateAge(dobString) {
  if (!dobString) return "";
  const dob = new Date(dobString);
  if (isNaN(dob.getTime())) return "";

  const today = new Date();
  let years = today.getFullYear() - dob.getFullYear();
  let months = today.getMonth() - dob.getMonth();

  if (months < 0 || (months === 0 && today.getDate() < dob.getDate())) {
    years--;
    months += 12;
  }

  if (today.getDate() < dob.getDate()) {
    months--;
    if (months < 0) {
      months = 11;
      years--;
    }
  }

  if (years < 0) return "0 Yrs 0 Mos";
  return `${years} Yrs ${months} Mos`;
}

// ============================================================================
// 2. SANITIZERS (Pasting & Typing Cleaners)
// ============================================================================

/**
 * Strips all non-digit characters.
 */
export function sanitizeNumeric(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[^\d]/g, "");
}

/**
 * Strips non-decimal characters (keeps digits, single decimal dot, and optional leading minus).
 */
export function sanitizeDecimal(value, allowNegative = false) {
  if (value === null || value === undefined) return "";
  let str = String(value);
  let isNeg = false;
  if (allowNegative && str.startsWith("-")) {
    isNeg = true;
    str = str.slice(1);
  }
  str = str.replace(/[^\d.]/g, "");
  const parts = str.split(".");
  if (parts.length > 2) {
    str = parts[0] + "." + parts.slice(1).join("");
  }
  return isNeg ? `-${str}` : str;
}

/**
 * Cleans phone input allowing optional leading +, digits, spaces, and dashes
 * for worldwide international phone numbers (up to 22 characters).
 */
export function sanitizePhone(value) {
  if (value === null || value === undefined) return "";
  const str = String(value).replace(/[^\d+\s\-()]/g, "");
  const hasPlus = str.trimStart().startsWith("+");
  const body = str.replace(/\+/g, "");
  return (hasPlus ? `+${body}` : body).slice(0, 22);
}

// ============================================================================
// 3. FORMATTERS
// ============================================================================

/**
 * Formats currency number with commas and standard decimal representation.
 */
export function formatCurrency(value, currencySymbol = "৳") {
  if (value === "" || value === null || value === undefined) return "";
  const num = parseFloat(value);
  if (isNaN(num)) return value;
  const parts = num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${currencySymbol} ${parts}`;
}

// ============================================================================
// 4. TYPE CHECKER PRESETS & CONFIGURATIONS
// ============================================================================

export const INPUT_TYPE_CONFIGS = {
  text: {
    inputMode: "text",
    autoSanitize: null,
    maxLength: undefined,
  },
  number: {
    inputMode: "numeric",
    autoSanitize: (val, { allowDecimals, allowNegative } = {}) =>
      allowDecimals ? sanitizeDecimal(val, allowNegative) : sanitizeNumeric(val),
    defaultPlaceholder: "Enter number...",
  },
  phone: {
    inputMode: "tel",
    maxLength: 22,
    autoSanitize: sanitizePhone,
    validate: validateInternationalPhone,
    defaultPlaceholder: "e.g. +8801712345678, +966501234567, +1...",
    errorMessage: "Enter a valid BD number (01[3-9]XXXXXXXX / +8801[3-9]XXXXXXXX) or international number (7–15 digits).",
    showDigitCounter: false,
  },
  tel: {
    inputMode: "tel",
    maxLength: 22,
    autoSanitize: sanitizePhone,
    validate: validateInternationalPhone,
    defaultPlaceholder: "e.g. +8801712345678, +966501234567, +1...",
    errorMessage: "Enter a valid BD number (01[3-9]XXXXXXXX / +8801[3-9]XXXXXXXX) or international number (7–15 digits).",
    showDigitCounter: false,
  },
  "bd-phone": {
    inputMode: "tel",
    maxLength: 14,
    autoSanitize: sanitizePhone,
    validate: validateBDPhone,
    defaultPlaceholder: "e.g. 01712345678 or +88017...",
    errorMessage: "Must be a valid mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX).",
    showDigitCounter: true,
  },
  nid: {
    inputMode: "numeric",
    maxLength: 17,
    autoSanitize: sanitizeNumeric,
    validate: validateNID,
    defaultPlaceholder: "10, 13, or 17 Digit National ID",
    errorMessage: "Must be 10, 13, or 17 digits.",
    showDigitCounter: true,
    targetLengths: [10, 13, 17],
  },
  "national-id": {
    inputMode: "numeric",
    maxLength: 17,
    autoSanitize: sanitizeNumeric,
    validate: validateNID,
    defaultPlaceholder: "10, 13, or 17 Digit National ID",
    errorMessage: "Must be 10, 13, or 17 digits.",
    showDigitCounter: true,
    targetLengths: [10, 13, 17],
  },
  brn: {
    inputMode: "numeric",
    maxLength: 17,
    autoSanitize: sanitizeNumeric,
    validate: validateBRN,
    defaultPlaceholder: "17 Digit Birth Certificate Number",
    errorMessage: "Must be exactly 17 digits.",
    showDigitCounter: true,
    targetLength: 17,
  },
  "birth-certificate": {
    inputMode: "numeric",
    maxLength: 17,
    autoSanitize: sanitizeNumeric,
    validate: validateBRN,
    defaultPlaceholder: "17 Digit Birth Certificate Number",
    errorMessage: "Must be exactly 17 digits.",
    showDigitCounter: true,
    targetLength: 17,
  },
  email: {
    inputMode: "email",
    autoSanitize: (val) => String(val || "").trim(),
    validate: validateEmail,
    defaultPlaceholder: "name@example.com",
    errorMessage: "Please enter a valid email address.",
  },
  url: {
    inputMode: "url",
    autoSanitize: (val) => String(val || "").trim(),
    validate: validateURL,
    defaultPlaceholder: "https://example.com",
    errorMessage: "Please enter a valid web URL.",
  },
  currency: {
    inputMode: "decimal",
    autoSanitize: (val) => sanitizeDecimal(val, false),
    defaultPlaceholder: "0.00",
  },
  password: {
    inputMode: "text",
    defaultPlaceholder: "Enter password...",
  },
  search: {
    inputMode: "search",
    defaultPlaceholder: "Search...",
  },
};
