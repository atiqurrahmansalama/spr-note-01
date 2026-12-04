import type { SyncReportRecord } from "./types";

export const LEGACY_GLOBAL_STORAGE_KEY = "spr_reports_local_v1";
export const PENDING_SYNC_KEY = "spr_reports_pending_queue";

/**
 * Resolves the canonical active tenant ID consistently with TenantContext and tenantManager.
 */
export const resolveSyncTenantId = (explicitTenantId?: string | null): string => {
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
    if (
      raw &&
      raw !== "null" &&
      raw !== "undefined" &&
      raw !== "ALL" &&
      raw.trim() !== ""
    ) {
      return raw.trim();
    }
    const userRaw = localStorage.getItem("user");
    if (userRaw) {
      const parsed = JSON.parse(userRaw);
      const userTid =
        parsed?.tenant_id || parsed?.institution_id || parsed?.institution?.id;
      if (userTid) return String(userTid);
    }
  } catch {}
  return "default";
};

export const getTenantReportsStorageKey = (tenantId?: string | null): string =>
  `spr_reports_local_${resolveSyncTenantId(tenantId)}_v1`;

/**
 * Detects browser QuotaExceededError across Chromium, Firefox, and Safari.
 */
export const isQuotaExceededError = (err: unknown): boolean => {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === "QuotaExceededError" ||
    e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === "string" && e.message.toLowerCase().includes("quota"))
  );
};

/**
 * Authoritative check if a report has pending sync changes to the cloud database.
 */
export const isReportUnsynced = (
  r: SyncReportRecord | null | undefined
): boolean => {
  if (!r) return false;

  const status = String(r.sync_status || "").toUpperCase();
  if (
    status === "PENDING" ||
    status === "GRACE_PERIOD" ||
    status === "FAILED" ||
    status === "ERROR"
  ) {
    return true;
  }

  if (r.sync_error && String(r.sync_error).trim() !== "" && status !== "SYNCED") {
    return true;
  }

  if (status === "SYNCED" && !r.is_local_edited) {
    return false;
  }

  const hasNumericId =
    (typeof r.id === "number" && !isNaN(r.id)) ||
    (typeof r.id === "string" && /^\d+$/.test(r.id.trim()) && !r.id.includes("-"));
  const hasNumericServerId =
    (typeof r.server_id === "number" && !isNaN(r.server_id)) ||
    (typeof r.server_id === "string" && /^\d+$/.test(r.server_id.trim()));

  if (!hasNumericId && !hasNumericServerId) return true;
  if (r.is_local_edited === true || r.is_local_draft === true) return true;

  if (r.client_updated_at && (r.updated_at || r.created_at)) {
    try {
      const clientTime = new Date(r.client_updated_at).getTime();
      const serverTime = new Date(r.updated_at || r.created_at || 0).getTime();
      if (!isNaN(clientTime) && !isNaN(serverTime) && clientTime > serverTime + 2000) {
        return true;
      }
    } catch {}
  }

  try {
    const rawQueue = localStorage.getItem(PENDING_SYNC_KEY);
    if (rawQueue) {
      const q = JSON.parse(rawQueue);
      if (Array.isArray(q) && q.length > 0) {
        const idStr = String(r.id || "");
        const uniqStr = String(r.report_unique_id || "");
        const srvStr = String(r.server_id || "");
        if (
          (idStr && q.includes(idStr)) ||
          (uniqStr && q.includes(uniqStr)) ||
          (srvStr && q.includes(srvStr))
        ) {
          return true;
        }
      }
    }
  } catch {}

  return false;
};

/**
 * Strips bulky redundant UI/form mirror properties for compact localStorage persistence
 * while preserving every canonical field needed for rendering and backend API sync.
 */
export const compactReportForLocalStorage = (
  r: SyncReportRecord
): SyncReportRecord => {
  if (!r || typeof r !== "object") return r;
  const {
    student_details: _sd,
    teacher_details: _td,
    created_by_details: _cbd,
    juzPageData: _jpd,
    bookPageData: _bpd,
    mistakeData: _md,
    bookMistakeData: _bmd,
    stuckData: _std,
    bookStuckData: _bstd,
    ...rest
  } = r;

  return {
    ...rest,
    student_name:
      r.student_name ||
      r.studentName ||
      _sd?.name_en ||
      _sd?.name ||
      _sd?.label ||
      undefined,
    roll_number: r.roll_number ?? r.rollNumber ?? _sd?.roll_number ?? _sd?.roll,
    uniq_id: r.uniq_id ?? r.uniqId ?? _sd?.uniq_id ?? _sd?.student_id_card_number,
    className:
      r.className ||
      r.student_class_name ||
      _sd?.student_class_name ||
      _sd?.class_name,
    sectionName:
      r.sectionName ||
      r.student_section_name ||
      _sd?.student_section_name ||
      _sd?.section_name,
    departmentCode: r.departmentCode || _sd?.department_code || _sd?.dept_code,
  };
};

export const isBlankPendingReport = (item: SyncReportRecord): boolean =>
  (!item.student || item.student === "N/A") &&
  (!item.student_name || item.student_name === "N/A") &&
  (!item.juz_and_pages || item.juz_and_pages.length === 0) &&
  (!item.bookPageData || item.bookPageData.length === 0) &&
  (!item.portions || item.portions.length === 0) &&
  (!item.mistakes || item.mistakes.length === 0) &&
  (!item.bookMistakeData || item.bookMistakeData.length === 0) &&
  (!item.stucks || item.stucks.length === 0) &&
  (!item.bookStuckData || item.bookStuckData.length === 0) &&
  !item.book_title &&
  !item.curriculum_book_name &&
  !item.lesson_title;

/**
 * Human-readable parser for Django REST Framework error payloads.
 */
export const parseErrorReason = (errorData: any): string => {
  if (!errorData) return "Unknown server error";
  if (typeof errorData === "string") return errorData;

  const target = errorData.details || errorData.errors || errorData;
  if (typeof target === "string") return target;
  if (target.detail && typeof target.detail === "string") return target.detail;
  if (target.message && typeof target.message === "string") return target.message;
  if (target.error && typeof target.error === "string") return target.error;

  const formatValue = (v: any): string => {
    if (v === null || v === undefined) return "";
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return v.map(formatValue).filter(Boolean).join(", ");
    if (typeof v === "object") {
      return Object.entries(v)
        .map(([k, subVal]) => `${k.replace(/_/g, " ")}: ${formatValue(subVal)}`)
        .join("; ");
    }
    return String(v);
  };

  if (typeof target === "object" && target !== null) {
    const entries = Object.entries(target)
      .filter(
        ([key]) =>
          !["success", "status_code", "error_type", "request_id", "timestamp"].includes(key)
      )
      .map(([key, val]) => {
        const formattedKey = key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
        return `${formattedKey}: ${formatValue(val)}`;
      });

    if (entries.length > 0) return entries.join(" • ");
  }

  return errorData.error_type || errorData.message || JSON.stringify(errorData);
};
