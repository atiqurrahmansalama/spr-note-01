/**
 * SPR Note — Core Storage Engine & Auth Store
 * ============================================
 * Centralized key constants, JSON read/write helpers,
 * cloud sync triggers, authentication, and multi-account managers.
 */

// ─── Key Constants ─────────────────────────────────────────────────────────
export const KEYS = {
  // Auth & Multi-Account
  ACCESS_TOKEN:   "accessToken",
  REFRESH_TOKEN:  "refreshToken",
  USER:           "user",
  SAVED_ACCOUNTS: "spr_saved_accounts",

  // Student & Session data
  STUDENTS:       "spr_students",
  SESSIONS:       "spr_sessions",
  ACADEMIC_YEARS: "spr_academic_years",

  // Comment templates
  SAVED_COMMENTS: "spr_saved_comments",

  // Calendar / Date-Time settings
  TIMEZONE:       "spr_timezone",
  DATE_FORMAT:    "spr_date_format",
  FIRST_DAY:      "spr_first_day_of_week",
  ENABLE_HIJRI:   "spr_enable_hijri",

  // Appearance
  THEME:          "spr_app_theme",
  MODE:           "spr_app_mode",
  FONT_ID:        "spr_app_font_id",
  FONT_SIZE:      "spr_app_font_size",
  NUMERAL_SYSTEM: "spr_numeral_system",

  // Copy Report settings
  COPY_GROUP:     "spr_copy_include_group",
  COPY_TEACHER:   "spr_copy_include_teacher",
  COPY_AUTO:      "spr_copy_auto_copy",
  COPY_DATE_FORMAT:"spr_copy_date_format",

  // Sync engine & drafts
  REPORTS_PREFIX: "spr_reports_local",
  PENDING_QUEUE:  "spr_reports_pending_queue",
  LAST_SYNCED_AT: "spr_last_synced_at",
  DRAFT_REPORT:   "spr_report_draft",
  SAVE_STATUS:    "spr_save_status",
} as const;

// ─── Generic Storage Helpers ───────────────────────────────────────────────

/** JSON-safe read. Returns `defaultValue` on parse error or missing key. */
export function readJSON<T = any>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === undefined) return defaultValue;
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}

/** JSON-safe write. Silently ignores quota errors and triggers reactive cloud sync. */
export function writeJSON<T = any>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));

    // Reactive background cloud synchronization for taxonomy stores
    if (
      key.startsWith("spr_") &&
      !key.includes("_synced") &&
      !key.includes("_queue") &&
      !key.includes("_status") &&
      !key.includes("_draft")
    ) {
      const withoutPrefix = key.slice(4); // remove 'spr_'
      const lastUnderscoreIndex = withoutPrefix.lastIndexOf("_");
      if (lastUnderscoreIndex > 0) {
        const taxonomyKey = withoutPrefix.slice(0, lastUnderscoreIndex);
        const tenantId = withoutPrefix.slice(lastUnderscoreIndex + 1);

        const monitoredKeys = [
          "staff_ranks",
          "staff_categories",
          "calendar_event_kinds",
          "calendar_event_types",
          "document_types",
          "working_schedules",
          "impact_scopes",
          "admission_doc_requirements",
          "staff_recruitment_requirements",
          "period_categories",
          "academic_subjects",
        ];

        if (monitoredKeys.includes(taxonomyKey)) {
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("spr_taxonomy_changed", {
                detail: { tenantId, taxonomyKey, value },
              })
            );
          }
        }
      }
    }
  } catch (err) {
    console.warn(`[localStore] Failed to write key "${key}":`, err);
  }
}

export function readString(key: string, defaultValue: string = ""): string {
  return localStorage.getItem(key) ?? defaultValue;
}

export function writeString(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn(`[localStore] Failed to write key "${key}":`, err);
  }
}

// ─── Network & Status Utilities ────────────────────────────────────────────

/** Returns true if browser is online */
export const isOnline = (): boolean => (typeof navigator !== "undefined" ? navigator.onLine : true);

export interface SaveStatusPayload {
  type: string;
  label: string;
  timestamp: number;
  detail?: any;
}

export const saveStatusStore = {
  get: (): SaveStatusPayload =>
    readJSON(KEYS.SAVE_STATUS, { type: "local", label: "Saved", timestamp: Date.now() }),
  set: (
    statusOrType: string | { type?: string; label?: string; detail?: any },
    optionalLabel?: string,
    optionalDetail?: any
  ): SaveStatusPayload => {
    let type = "local";
    let label = "Saved";
    let detail: any = null;

    if (typeof statusOrType === "string") {
      type = statusOrType;
      label =
        optionalLabel ||
        (type === "database" ? "Database Synced" : type === "saving" ? "Saving..." : "Saved");
      detail = optionalDetail || null;
    } else if (typeof statusOrType === "object" && statusOrType !== null) {
      type = statusOrType.type || "local";
      label =
        statusOrType.label ||
        (type === "database" ? "Database Synced" : type === "saving" ? "Saving..." : "Saved");
      detail = statusOrType.detail || null;
    }

    const payload: SaveStatusPayload = {
      type,
      label,
      timestamp: Date.now(),
      detail,
    };
    writeJSON(KEYS.SAVE_STATUS, payload);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("spr_save_status_updated", { detail: payload }));
    }
    return payload;
  },
};

const LEGACY_DRAFT_LIST_KEY = "spr_draft_reports_list";

const resolveDraftTenantId = (explicitTenantId?: string): string => {
  if (
    explicitTenantId &&
    explicitTenantId !== "null" &&
    explicitTenantId !== "undefined" &&
    explicitTenantId !== "ALL" &&
    String(explicitTenantId).trim() !== ""
  ) {
    return String(explicitTenantId).trim();
  }
  if (typeof localStorage === "undefined") return "default";
  try {
    const raw =
      localStorage.getItem("active_tenant_id") ||
      localStorage.getItem("spr_active_tenant_id");
    if (raw && raw !== "null" && raw !== "undefined" && raw !== "ALL" && raw.trim() !== "") {
      return raw.trim();
    }
  } catch {}
  return "default";
};

const getDraftListKey = (tenantId?: string): string =>
  `${LEGACY_DRAFT_LIST_KEY}_${resolveDraftTenantId(tenantId)}`;

export const draftReport = {
  getAll: (tenantId?: string): any[] => {
    const key = getDraftListKey(tenantId);
    const scoped = readJSON<any[]>(key, []);
    const legacy = readJSON<any[]>(LEGACY_DRAFT_LIST_KEY, []);
    if (!Array.isArray(legacy) || legacy.length === 0) {
      return Array.isArray(scoped) ? scoped : [];
    }
    const mergedMap = new Map<string, any>();
    (Array.isArray(legacy) ? legacy : []).forEach((d) => {
      if (d?.id) mergedMap.set(String(d.id), d);
    });
    (Array.isArray(scoped) ? scoped : []).forEach((d) => {
      if (d?.id) mergedMap.set(String(d.id), d);
    });
    const merged = Array.from(mergedMap.values());
    writeJSON(key, merged);
    try {
      localStorage.removeItem(LEGACY_DRAFT_LIST_KEY);
    } catch {}
    return merged;
  },
  getById: (id: string, tenantId?: string): any | null => {
    if (!id) return null;
    const list = draftReport.getAll(tenantId);
    return list.find((d) => d.id === id) || null;
  },
  save: (id: string, formData: any, tenantId?: string): any | null => {
    if (!id) return null;
    const key = getDraftListKey(tenantId);
    const list = draftReport.getAll(tenantId);
    const payload = {
      ...formData,
      id,
      timestamp: new Date().toISOString(),
      savedAtTime: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      savedAtDate: new Date().toLocaleDateString(),
    };
    const idx = list.findIndex((d) => d.id === id);
    if (idx > -1) {
      list[idx] = payload;
    } else {
      list.push(payload);
    }
    if (list.length > 10) {
      list.shift();
    }
    writeJSON(key, list);
    return payload;
  },
  remove: (id: string, tenantId?: string): void => {
    const key = getDraftListKey(tenantId);
    const list = draftReport.getAll(tenantId);
    const updated = list.filter((d) => d.id !== id);
    writeJSON(key, updated);
    try {
      if (localStorage.getItem(LEGACY_DRAFT_LIST_KEY) !== null) {
        const legacy = readJSON<any[]>(LEGACY_DRAFT_LIST_KEY, []).filter((d) => d.id !== id);
        if (legacy.length === 0) {
          localStorage.removeItem(LEGACY_DRAFT_LIST_KEY);
        } else {
          writeJSON(LEGACY_DRAFT_LIST_KEY, legacy);
        }
      }
    } catch {}
  },
  clear: (tenantId?: string): void => {
    try {
      localStorage.removeItem(getDraftListKey(tenantId));
      localStorage.removeItem(LEGACY_DRAFT_LIST_KEY);
    } catch {}
  },
  get: (tenantId?: string): any | null => {
    const list = draftReport.getAll(tenantId);
    return list[list.length - 1] || null;
  },
};

// ─── Auth ───────────────────────────────────────────────────────────────────

export const auth = {
  getUser: (): any => readJSON(KEYS.USER, null),
  getUserProfile: (): any => readJSON(KEYS.USER, null),
  saveUser: (u: any): void => writeJSON(KEYS.USER, u),
  saveUserProfile: (u: any): void => writeJSON(KEYS.USER, u),
  getAccessToken: (): string => readString(KEYS.ACCESS_TOKEN),
  getToken: (): string => readString(KEYS.ACCESS_TOKEN),
  saveAccessToken: (t: string): void => writeString(KEYS.ACCESS_TOKEN, t),
  getRefreshToken: (): string => readString(KEYS.REFRESH_TOKEN),
  saveRefreshToken: (t: string): void => writeString(KEYS.REFRESH_TOKEN, t),
  saveTokens: (access: string, refresh?: string): void => {
    if (access) writeString(KEYS.ACCESS_TOKEN, access);
    if (refresh) writeString(KEYS.REFRESH_TOKEN, refresh);
  },
  clearTokens: (): void => {
    localStorage.removeItem(KEYS.ACCESS_TOKEN);
    localStorage.removeItem(KEYS.REFRESH_TOKEN);
    localStorage.removeItem(KEYS.USER);
  },
  clear: (): void => {
    localStorage.removeItem(KEYS.ACCESS_TOKEN);
    localStorage.removeItem(KEYS.REFRESH_TOKEN);
    localStorage.removeItem(KEYS.USER);
  },
  isLoggedIn: (): boolean => {
    return !!readString(KEYS.ACCESS_TOKEN) && !!readJSON(KEYS.USER, null);
  },
};

export const multiAccount = {
  getAccounts: (): any[] => readJSON(KEYS.SAVED_ACCOUNTS, []),

  saveAccount: (accountData: any): any[] => {
    const list = multiAccount.getAccounts();
    const id = accountData.user?.phone_number || accountData.user?.username || accountData.user?.id;
    if (!id) return list;

    const filtered = list.filter((a) => {
      const existingId = a.user?.phone_number || a.user?.username || a.user?.id;
      return existingId !== id;
    });

    const updated = [accountData, ...filtered];
    writeJSON(KEYS.SAVED_ACCOUNTS, updated);
    return updated;
  },

  removeAccount: (identifier: string): any[] => {
    const list = multiAccount.getAccounts();
    const updated = list.filter((a) => {
      const id = a.user?.phone_number || a.user?.username || a.user?.id;
      return id !== identifier;
    });
    writeJSON(KEYS.SAVED_ACCOUNTS, updated);
    return updated;
  },

  switchAccount: (identifier: string): boolean => {
    const list = multiAccount.getAccounts();
    const target = list.find((a) => {
      const id = a.user?.phone_number || a.user?.username || a.user?.id;
      return id === identifier;
    });

    if (target && target.access && target.user) {
      const currentUser = auth.getUser();
      const currentToken = auth.getAccessToken();
      const currentRefresh = auth.getRefreshToken();
      if (currentUser && currentToken) {
        multiAccount.saveAccount({
          user: currentUser,
          access: currentToken,
          refresh: currentRefresh,
        });
      }

      auth.saveAccessToken(target.access);
      if (target.refresh) auth.saveRefreshToken(target.refresh);
      auth.saveUser(target.user);

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("spr_auth_updated"));
      }
      return true;
    }
    return false;
  },
};
