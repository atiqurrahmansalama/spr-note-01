/**
 * Shared TypeScript utilities and error extractors for SPR Note API clients.
 */

export type ApiQueryValue = string | number | boolean | null | undefined;
export type ApiQueryParams = Record<string, ApiQueryValue>;

export interface ApiHttpError extends Error {
  response?: {
    data?: unknown;
    status?: number;
  };
  fieldErrors?: Record<string, string>;
  details?: unknown;
}

const IGNORED_ERROR_META_KEYS = new Set([
  'success',
  'status_code',
  'request_id',
  'error_type',
]);

/**
 * Universal error extractor for DRF API responses, custom exception wrappers, and field errors.
 */
export function extractApiErrorMessage(err: unknown, fallback = 'Operation failed'): string {
  if (!err) return fallback;
  if (typeof err === 'string' && err.trim()) return err;
  if (typeof err !== 'object') return fallback;

  const extractFromObject = (obj: unknown): string | null => {
    if (!obj || typeof obj !== 'object') return null;
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const msg = extractFromObject(item);
        if (msg) return msg;
      }
      return null;
    }

    const record = obj as Record<string, unknown>;
    if (Array.isArray(record.non_field_errors) && record.non_field_errors[0]) {
      return String(record.non_field_errors[0]);
    }
    if (typeof record.error === 'string' && record.error.trim()) return record.error;
    if (typeof record.detail === 'string' && record.detail.trim()) return record.detail;
    if (typeof record.message === 'string' && record.message.trim()) return record.message;

    for (const key of Object.keys(record)) {
      if (IGNORED_ERROR_META_KEYS.has(key)) continue;
      const val = record[key];
      if (Array.isArray(val) && val[0]) {
        return key === 'details' ? extractFromObject(val) : `${key}: ${String(val[0])}`;
      }
      if (typeof val === 'string' && val.trim()) {
        return key === 'details' ? val : `${key}: ${val}`;
      }
      if (typeof val === 'object' && val !== null) {
        const nested = extractFromObject(val);
        if (nested) return nested;
      }
    }
    return null;
  };

  const record = err as Record<string, unknown>;
  const extracted =
    (record.details ? extractFromObject(record.details) : null) ||
    extractFromObject(record);

  return (
    extracted ||
    (typeof record.error === 'string' ? record.error : '') ||
    (typeof record.detail === 'string' ? record.detail : '') ||
    (typeof record.message === 'string' ? record.message : '') ||
    fallback
  );
}

/**
 * Serializes defined non-'ALL' filter params into a query string suffix (including '?').
 */
export function buildQueryString(
  params: ApiQueryParams = {},
  options: { skipAll?: boolean; rename?: Record<string, string> } = {}
): string {
  const { skipAll = true, rename = {} } = options;
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([rawKey, val]) => {
    if (val === undefined || val === null || val === '') return;
    if (skipAll && String(val) === 'ALL') return;
    const key = rename[rawKey] || rawKey;
    query.append(key, String(val));
  });
  const str = query.toString();
  return str ? `?${str}` : '';
}
