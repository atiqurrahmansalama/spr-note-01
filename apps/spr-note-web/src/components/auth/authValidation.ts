/**
 * Shared client-side form validation helpers for Standalone Auth and Public Portals.
 * Kept pure so rules can be unit tested and shared across LoginView and PublicStaffOnboardingView.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_STRIP_PATTERN = /[\s\-().]/g;

/** Validates standard email format (user@domain.tld). */
export function isValidEmailAddress(value: string): boolean {
  const trimmed = value.trim();
  return EMAIL_PATTERN.test(trimmed);
}

/**
 * Validates mobile/telephone numbers:
 * - If starting with +880, 00880, 880, or 01 -> strictly enforces Bangladeshi mobile format.
 * - Otherwise (foreign/international) -> allows standard international format (7-15 digits, optional leading +).
 */
export function isValidPhoneNumber(value: string): boolean {
  const normalized = value.trim().replace(PHONE_STRIP_PATTERN, "");
  if (!normalized) return false;
  if (
    normalized.startsWith("+880") ||
    normalized.startsWith("00880") ||
    normalized.startsWith("880") ||
    normalized.startsWith("01")
  ) {
    return /^(\+880|00880|880|0)1[3-9]\d{8}$/.test(normalized);
  }
  return /^\+?\d{7,15}$/.test(normalized);
}

/**
 * Validates institutional sign-in identifier (email, phone number, or username).
 * Rejects malformed email strings when '@' is present while permitting phone/username login.
 */
export function isValidLoginIdentifier(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.includes("@")) {
    return EMAIL_PATTERN.test(trimmed);
  }
  return trimmed.length >= 2;
}

/**
 * Extracts a concise human-readable error message from Django REST Framework validation payloads.
 */
export function extractAuthErrorMessage(errors: unknown, fallback: string): string {
  if (!errors) return fallback;
  if (typeof errors === "string") return errors;
  if (typeof errors === "object") {
    const record = errors as Record<string, unknown>;
    if (typeof record.detail === "string" && record.detail) return record.detail;
    if (typeof record.error === "string" && record.error) return record.error;
    for (const val of Object.values(record)) {
      if (Array.isArray(val) && typeof val[0] === "string" && val[0]) {
        return val[0];
      }
      if (typeof val === "string" && val) {
        return val;
      }
    }
  }
  return fallback;
}
