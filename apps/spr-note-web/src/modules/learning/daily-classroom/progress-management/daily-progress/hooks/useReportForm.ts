import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { useDailyProgressTranslation } from "../locales";
import {
  auth as authStore,
  students as studentStore,
  sessions as sessionStore,
  savedComments as commentStore,
  isOnline,
  mergeStudents,
  mergeSessions,
  mergeComments,
  draftReport,
  saveStatusStore,
} from "@/utils/localStore";
import {
  saveReportLocally,
  getLocalReports,
  syncSessionsAndComments,
  scheduleGracePeriodSync,
  clearGracePeriodTimer,
  commitReportToCloud,
} from "@/utils/sync";
import { dailyProgressRepository } from "@/offline";
import { updateReport } from "@/api/reports";
import { fetchWithAuth } from "@/utils/authService";
import { recordStudentUsage } from "@/utils/studentUsageTracker";
import { getClassroomTodayDate } from "@/constants/calendarConstants";
import { useAcademicData } from "@/hooks/useAcademicData";
import {
  doesStudentMatchDepartment,
  doesStudentMatchClass,
  doesStudentMatchSection,
  normalizeToISODate,
} from "@/modules/learning/daily-classroom/utils/dailyClassroomUtils";
import type { JuzRowData, DetailRowData, DailyProgressDraft } from "../types";
import { calculateTotalMistakes, calculateTotalStucks } from "../progressCalculations";
import {
  getTotalPages,
  getMistakesCount,
  getStucksCount,
  getPortions,
} from "../../progress-reports/utils/studentMetaResolver";

export interface AcademicValidationContext {
  departmentId?: string | number | null;
  classId?: string | number | null;
  sectionId?: string | number | null;
  allStudents?: any[];
  departments?: any[];
  classes?: any[];
  sections?: any[];
}

const TAB_DRAFT_SESSION_KEY = "spr_daily_progress_tab_draft_id";

/**
 * Single Source of Truth predicate checking whether a draft contains substantive user input
 * (excludes retained session defaults or section labels left behind by navigation/resetForm).
 */
const hasSubstantiveDraftContent = (d: any): boolean => {
  if (!d || typeof d !== "object") return false;
  return Boolean(
    (d.studentName && String(d.studentName).trim()) ||
    (d.bookTitle && String(d.bookTitle).trim()) ||
    (d.lessonTitle && String(d.lessonTitle).trim()) ||
    (d.comment && String(d.comment).trim()) ||
    (Array.isArray(d.juzPageData) &&
      d.juzPageData.some((j: any) => j.juz || (j.ranges || []).some((r: any) => r.start || r.end))) ||
    (Array.isArray(d.mistakeData) &&
      d.mistakeData.some((m: any) => m.page || m.juz || (m.ayahs || []).some((a: any) => a.value))) ||
    (Array.isArray(d.stuckData) &&
      d.stuckData.some((s: any) => s.page || s.juz || (s.ayahs || []).some((a: any) => a.value))) ||
    (Array.isArray(d.bookPageData) &&
      d.bookPageData.some((b: any) => (b.ranges || []).some((r: any) => r.start || r.end))) ||
    (Array.isArray(d.bookMistakeData) &&
      d.bookMistakeData.some((m: any) => m.page || (m.ayahs || []).some((a: any) => a.value))) ||
    (Array.isArray(d.bookStuckData) &&
      d.bookStuckData.some((s: any) => s.page || (s.ayahs || []).some((a: any) => a.value)))
  );
};

/**
 * Resolves a tab-scoped draft ID via sessionStorage so normal page refreshes in the
 * same browser tab seamlessly restore the in-progress form without triggering a recovery banner,
 * while closed/other tabs' unsaved drafts surface cleanly in DraftRecoveryBanner.
 */
const getOrCreateTabDraftId = (): string => {
  const fallbackId = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if (typeof window === "undefined") return fallbackId;
  try {
    const params = new URLSearchParams(window.location.search);
    const recoverId = params.get("recover_draft_id");
    if (recoverId) {
      sessionStorage.setItem(TAB_DRAFT_SESSION_KEY, recoverId);
      return recoverId;
    }
    const existing = sessionStorage.getItem(TAB_DRAFT_SESSION_KEY);
    if (existing && existing.trim()) {
      return existing.trim();
    }
    sessionStorage.setItem(TAB_DRAFT_SESSION_KEY, fallbackId);
    return fallbackId;
  } catch {
    return fallbackId;
  }
};

export function useReportForm() {
  const { showToast } = useToast();
  const { t: tDaily } = useDailyProgressTranslation();
  const academicData = (useAcademicData() as any) || {};
  const {
    departments: defaultDepartments = [],
    classes: defaultClasses = [],
    sections: defaultSections = [],
    students: defaultAcademicStudents = [],
  } = academicData;

  const [currentDraftId] = useState<string>(() => getOrCreateTabDraftId());

  // Auto-hydrate the current tab's own in-progress draft across normal refreshes (same sessionStorage tab),
  // or an explicit ?recover_draft_id=... opened from DraftRecoveryBanner.
  const initialActiveDraft = useMemo(() => {
    if (typeof window === "undefined") return null;
    try {
      const d = draftReport.getById(currentDraftId);
      if (d && hasSubstantiveDraftContent(d)) return d;
    } catch {}
    return null;
  }, [currentDraftId]);

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlDate = params.get("date");
      if (urlDate) {
        const norm = normalizeToISODate(urlDate);
        if (norm) return norm;
      }
    }
    return initialActiveDraft?.selectedDate || getClassroomTodayDate();
  });
  const [studentName, setStudentName] = useState<string>(() => initialActiveDraft?.studentName || "");
  const [selectedStudentId, setSelectedStudentId] = useState<string | number | null>(() => initialActiveDraft?.selectedStudentId || null);
  const [groupName, setGroupName] = useState<string>(() => initialActiveDraft?.groupName || "");
  const [selectedSession, setSelectedSession] = useState<string>(() => initialActiveDraft?.selectedSession || "");

  // Current logged-in user as default teacher (guaranteed fallback to never be empty)
  const authContext = (useAuth() as any) || {};
  const user = authContext.user;

  const defaultTeacherId = useMemo(() => {
    const u = user || authStore.getUser?.() || authStore.getUserProfile?.() || null;
    if (u?.id) return String(u.id);
    if (u?.user_id) return String(u.user_id);
    if (u?.staff_id) return String(u.staff_id);
    if (u?.pk) return String(u.pk);
    return "";
  }, [user]);

  const defaultTeacherName = useMemo(() => {
    const u = user || authStore.getUser?.() || authStore.getUserProfile?.() || null;
    if (u?.name && String(u.name).trim()) return String(u.name).trim();
    if (u?.full_name && String(u.full_name).trim()) return String(u.full_name).trim();
    if (u?.first_name || u?.last_name) {
      return [u.first_name, u.last_name].filter(Boolean).join(" ");
    }
    if (u?.user_name && String(u.user_name).trim()) return String(u.user_name).trim();
    if (u?.username && String(u.username).trim()) return String(u.username).trim();
    return "Staff Teacher";
  }, [user]);

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(() => initialActiveDraft?.selectedTeacherId || defaultTeacherId);
  const [selectedTeacherName, setSelectedTeacherName] = useState<string>(() => initialActiveDraft?.selectedTeacherName || defaultTeacherName);

  // Guarantee teacher is never empty or "ALL" in Daily Progress
  useEffect(() => {
    if (defaultTeacherId && (!selectedTeacherId || selectedTeacherId === "ALL" || selectedTeacherId === "")) {
      setSelectedTeacherId(defaultTeacherId);
    }
    if (defaultTeacherName && (!selectedTeacherName || selectedTeacherName === "All Teachers" || selectedTeacherName === "")) {
      setSelectedTeacherName(defaultTeacherName);
    }
  }, [defaultTeacherId, defaultTeacherName, selectedTeacherId, selectedTeacherName]);

  const [progressMode, setProgressModeState] = useState<"QURAN" | "BOOK">(() => {
    if (typeof window !== "undefined") {
      if (window.location.pathname.includes("/daily-progress/book")) return "BOOK";
      if (window.location.pathname.includes("/daily-progress/quran")) return "QURAN";
    }
    if (initialActiveDraft?.progressMode) return initialActiveDraft.progressMode;
    try {
      return (localStorage.getItem("spr_daily_progress_mode") as "QURAN" | "BOOK") || "QURAN";
    } catch {
      return "QURAN";
    }
  });

  const setProgressMode = useCallback((mode: "QURAN" | "BOOK") => {
    setProgressModeState(mode);
    try {
      localStorage.setItem("spr_daily_progress_mode", mode);
      window.dispatchEvent(new CustomEvent("spr_daily_progress_mode_change", { detail: mode }));
      if (typeof window !== "undefined") {
        const curPath = window.location.pathname;
        if (curPath.includes("/daily-progress/")) {
          const target = `/studies/daily-progress/${mode.toLowerCase()}${window.location.search}`;
          if (curPath !== `/studies/daily-progress/${mode.toLowerCase()}`) {
            window.history.replaceState(null, "", target);
          }
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    const handleSync = (e: any) => {
      if (e?.detail && (e.detail === "QURAN" || e.detail === "BOOK")) {
        setProgressModeState(e.detail);
      }
    };
    window.addEventListener("spr_daily_progress_mode_change", handleSync);
    return () => window.removeEventListener("spr_daily_progress_mode_change", handleSync);
  }, []);

  useEffect(() => {
    const handleUrlSync = () => {
      if (typeof window !== "undefined") {
        if (window.location.pathname.includes("/daily-progress/book")) {
          setProgressModeState("BOOK");
        } else if (window.location.pathname.includes("/daily-progress/quran")) {
          setProgressModeState("QURAN");
        }
      }
    };
    window.addEventListener("popstate", handleUrlSync);
    return () => window.removeEventListener("popstate", handleUrlSync);
  }, []);

  const [bookTitle, setBookTitle] = useState<string>(() => initialActiveDraft?.bookTitle || "");
  const [lessonTitle, setLessonTitle] = useState<string>(() => initialActiveDraft?.lessonTitle || "");

  // Single Unified Form Engine State
  const [juzPageData, setJuzPageData] = useState<JuzRowData[]>(() => {
    const rawPages = initialActiveDraft?.juzPageData?.length
      ? initialActiveDraft.juzPageData
      : initialActiveDraft?.bookPageData?.length
      ? initialActiveDraft.bookPageData
      : null;
    if (Array.isArray(rawPages) && rawPages.length > 0) {
      return rawPages.map((jp: any) => ({
        id: jp.id || crypto.randomUUID(),
        juz: jp.juz !== undefined ? String(jp.juz) : "",
        ranges: Array.isArray(jp.ranges) && jp.ranges.length > 0
          ? jp.ranges.map((r: any) => ({
              id: r.id || crypto.randomUUID(),
              start: r.start !== undefined ? String(r.start) : "",
              end: r.end !== undefined ? String(r.end) : "",
            }))
          : [{ id: crypto.randomUUID(), start: "", end: "" }],
      }));
    }
    return [
      {
        id: crypto.randomUUID(),
        juz: "",
        ranges: [{ id: crypto.randomUUID(), start: "", end: "" }],
      },
    ];
  });

  const [mistakeData, setMistakeData] = useState<DetailRowData[]>(() => {
    const rawMistakes = initialActiveDraft?.mistakeData?.length
      ? initialActiveDraft.mistakeData
      : initialActiveDraft?.bookMistakeData?.length
      ? initialActiveDraft.bookMistakeData
      : null;
    if (Array.isArray(rawMistakes) && rawMistakes.length > 0) {
      return rawMistakes.map((m: any) => ({
        id: m.id || crypto.randomUUID(),
        juz: m.juz !== undefined ? String(m.juz) : "",
        page: m.page !== undefined ? String(m.page) : "",
        ayahs: Array.isArray(m.ayahs) && m.ayahs.length > 0
          ? m.ayahs.map((a: any) => ({
              id: a.id || crypto.randomUUID(),
              value: a.value !== undefined ? String(a.value) : (typeof a === "string" || typeof a === "number" ? String(a) : ""),
            }))
          : [{ id: crypto.randomUUID(), value: "" }],
      }));
    }
    return [
      { id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] },
    ];
  });

  const [stuckData, setStuckData] = useState<DetailRowData[]>(() => {
    const rawStucks = initialActiveDraft?.stuckData?.length
      ? initialActiveDraft.stuckData
      : initialActiveDraft?.bookStuckData?.length
      ? initialActiveDraft.bookStuckData
      : null;
    if (Array.isArray(rawStucks) && rawStucks.length > 0) {
      return rawStucks.map((s: any) => ({
        id: s.id || crypto.randomUUID(),
        juz: s.juz !== undefined ? String(s.juz) : "",
        page: s.page !== undefined ? String(s.page) : "",
        ayahs: Array.isArray(s.ayahs) && s.ayahs.length > 0
          ? s.ayahs.map((a: any) => ({
              id: a.id || crypto.randomUUID(),
              value: a.value !== undefined ? String(a.value) : (typeof a === "string" || typeof a === "number" ? String(a) : ""),
            }))
          : [{ id: crypto.randomUUID(), value: "" }],
      }));
    }
    return [
      { id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] },
    ];
  });

  // Backward-compatible unified aliases
  const bookPageData = juzPageData;
  const setBookPageData = setJuzPageData;
  const bookMistakeData = mistakeData;
  const setBookMistakeData = setMistakeData;
  const bookStuckData = stuckData;
  const setBookStuckData = setStuckData;

  // Authoritative Domain Calculations (Decoupled Single Source of Truth)
  const totalMistakes = useMemo(() => calculateTotalMistakes(mistakeData), [mistakeData]);
  const totalStuck = useMemo(() => calculateTotalStucks(stuckData), [stuckData]);

  const [comment, setComment] = useState<string>(() => initialActiveDraft?.comment || "");
  const [savedComments, setSavedComments] = useState<string[]>(() => commentStore.getAll());

  const [studentDatabase, setStudentDatabase] = useState<any[]>(() => {
    try {
      const fromStore = studentStore.getAll() || [];
      if (fromStore.length > 0) return fromStore;
      const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
      const fromCache = JSON.parse(localStorage.getItem(`spr_students_cache_${tenantId}`) || "[]");
      if (Array.isArray(fromCache) && fromCache.length > 0) {
        return fromCache.map((s: any) => ({
          ...(typeof s === "object" ? s : {}),
          id: typeof s === "object" ? s.id : null,
          label: typeof s === "object" ? (s.name_en || s.name || s.student_name || s.label || String(s)) : String(s),
          sub: s?.section_name || s?.student_section_name || s?.sub || s?.group_name || "",
          section_name: s?.section_name || s?.student_section_name || s?.sub || "",
          student_section: s?.student_section || s?.section_id || s?.section,
          student_class: s?.student_class || s?.class_id,
        }));
      }
      return [];
    } catch {
      return [];
    }
  });
  const [sessionList, setSessionList] = useState<any[]>(() => {
    try {
      const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
      return sessionStore.getAll(tenantId) || [];
    } catch {
      return [];
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingReport, setEditingReport] = useState<any | null>(null);

  const historyStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const isRestoringRef = useRef(false);
  const isInitialMountRef = useRef(true);
  const isFormDirtyRef = useRef(false);
  const [canUndoDraft, setCanUndoDraft] = useState(false);
  const [canRedoDraft, setCanRedoDraft] = useState(false);

  const captureSnapshot = useCallback(() => {
    return JSON.stringify({
      studentName,
      selectedStudentId,
      groupName,
      selectedSession,
      progressMode,
      bookTitle,
      lessonTitle,
      selectedDate,
      juzPageData,
      mistakeData,
      stuckData,
      bookPageData,
      bookMistakeData,
      bookStuckData,
      comment,
      savedReportId: editingReport?.id,
      savedReportKey: editingReport?.report_unique_id,
      serverId: editingReport?.server_id,
      isGracePeriod: editingReport?.isGracePeriod,
    });
  }, [
    studentName,
    selectedStudentId,
    groupName,
    selectedSession,
    progressMode,
    bookTitle,
    lessonTitle,
    selectedDate,
    juzPageData,
    mistakeData,
    stuckData,
    bookPageData,
    bookMistakeData,
    bookStuckData,
    comment,
    editingReport,
  ]);

  useEffect(() => {
    if (isRestoringRef.current) {
      isRestoringRef.current = false;
      return;
    }
    const snap = captureSnapshot();
    const stack = historyStackRef.current;
    if (stack.length === 0 || stack[stack.length - 1] !== snap) {
      stack.push(snap);
      if (stack.length > 35) stack.shift();
      redoStackRef.current = [];
      setCanUndoDraft(stack.length > 1);
      setCanRedoDraft(false);
    }
  }, [captureSnapshot]);

  const handleUndo = useCallback(() => {
    const stack = historyStackRef.current;
    if (stack.length <= 1) {
      showToast("Nothing to undo", "info");
      return;
    }
    const currentSnap = stack.pop();
    if (currentSnap) redoStackRef.current.push(currentSnap);
    setCanUndoDraft(stack.length > 1);
    setCanRedoDraft(redoStackRef.current.length > 0);

    const prevSnapStr = stack[stack.length - 1];
    if (prevSnapStr) {
      try {
        const data = JSON.parse(prevSnapStr);
        isRestoringRef.current = true;
        setStudentName(data.studentName || "");
        setSelectedStudentId(data.selectedStudentId || null);
        setGroupName(data.groupName || "");
        setSelectedSession(data.selectedSession || "");
        if (data.progressMode) {
          setProgressMode(data.progressMode);
        }
        setBookTitle(data.bookTitle || "");
        setLessonTitle(data.lessonTitle || "");
        if (data.selectedDate) setSelectedDate(data.selectedDate);

        // Restore pages (unified engine)
        const resolvedPages =
          (Array.isArray(data.juzPageData) && data.juzPageData.length > 0)
            ? data.juzPageData
            : (Array.isArray(data.bookPageData) && data.bookPageData.length > 0)
            ? data.bookPageData
            : [];
        if (resolvedPages.length > 0) {
          setJuzPageData(resolvedPages);
        } else {
          setJuzPageData([{ id: crypto.randomUUID(), juz: "", ranges: [{ id: crypto.randomUUID(), start: "", end: "" }] }]);
        }

        // Restore mistakes
        const resolvedMistakes =
          (Array.isArray(data.mistakeData) && data.mistakeData.length > 0)
            ? data.mistakeData
            : (Array.isArray(data.bookMistakeData) && data.bookMistakeData.length > 0)
            ? data.bookMistakeData
            : [];
        if (resolvedMistakes.length > 0) {
          setMistakeData(resolvedMistakes);
        } else {
          setMistakeData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
        }

        // Restore stucks
        const resolvedStucks =
          (Array.isArray(data.stuckData) && data.stuckData.length > 0)
            ? data.stuckData
            : (Array.isArray(data.bookStuckData) && data.bookStuckData.length > 0)
            ? data.bookStuckData
            : [];
        if (resolvedStucks.length > 0) {
          setStuckData(resolvedStucks);
        } else {
          setStuckData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
        }

        setComment(data.comment || "");

        if (data.savedReportId || data.savedReportKey || data.serverId) {
          if (data.savedReportId) clearGracePeriodTimer(data.savedReportId);
          setEditingReport({
            id: data.savedReportId,
            server_id: data.serverId,
            report_unique_id: data.savedReportKey,
            student_name: data.studentName,
            isGracePeriod: data.isGracePeriod ?? true,
          });
          showToast(`Restored report #${data.savedReportKey || ""}. You can edit and confirm changes.`, "info");
        } else {
          setEditingReport(null);
          showToast("Undo: Restored previous draft state", "info");
        }
      } catch (err) {
        console.error("Undo restore failed", err);
      }
    }
  }, [showToast]);

  const handleRedo = useCallback(() => {
    const rStack = redoStackRef.current;
    if (rStack.length === 0) {
      showToast("Nothing to redo", "info");
      return;
    }
    const nextSnapStr = rStack.pop();
    if (!nextSnapStr) return;
    historyStackRef.current.push(nextSnapStr);
    setCanUndoDraft(historyStackRef.current.length > 1);
    setCanRedoDraft(rStack.length > 0);

    try {
      const data = JSON.parse(nextSnapStr);
      isRestoringRef.current = true;
      setStudentName(data.studentName || "");
      setSelectedStudentId(data.selectedStudentId || null);
      setGroupName(data.groupName || "");
      setSelectedSession(data.selectedSession || "");
      if (data.progressMode) {
        setProgressMode(data.progressMode);
      }
      setBookTitle(data.bookTitle || "");
      setLessonTitle(data.lessonTitle || "");
      if (data.selectedDate) setSelectedDate(data.selectedDate);

      // Restore pages (unified engine)
      const resolvedPages =
        (Array.isArray(data.juzPageData) && data.juzPageData.length > 0)
          ? data.juzPageData
          : (Array.isArray(data.bookPageData) && data.bookPageData.length > 0)
          ? data.bookPageData
          : [];
      if (resolvedPages.length > 0) {
        setJuzPageData(resolvedPages);
      } else {
        setJuzPageData([{ id: crypto.randomUUID(), juz: "", ranges: [{ id: crypto.randomUUID(), start: "", end: "" }] }]);
      }

      // Restore mistakes
      const resolvedMistakes =
        (Array.isArray(data.mistakeData) && data.mistakeData.length > 0)
          ? data.mistakeData
          : (Array.isArray(data.bookMistakeData) && data.bookMistakeData.length > 0)
          ? data.bookMistakeData
          : [];
      if (resolvedMistakes.length > 0) {
        setMistakeData(resolvedMistakes);
      } else {
        setMistakeData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
      }

      // Restore stucks
      const resolvedStucks =
        (Array.isArray(data.stuckData) && data.stuckData.length > 0)
          ? data.stuckData
          : (Array.isArray(data.bookStuckData) && data.bookStuckData.length > 0)
          ? data.bookStuckData
          : [];
      if (resolvedStucks.length > 0) {
        setStuckData(resolvedStucks);
      } else {
        setStuckData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
      }

      setComment(data.comment || "");

      if (data.savedReportId || data.savedReportKey || data.serverId) {
        if (data.savedReportId) clearGracePeriodTimer(data.savedReportId);
        setEditingReport({
          id: data.savedReportId,
          server_id: data.serverId,
          report_unique_id: data.savedReportKey,
          student_name: data.studentName,
          isGracePeriod: data.isGracePeriod ?? true,
        });
      } else {
        setEditingReport(null);
      }
      showToast("Redo: Restored next draft state", "info");
    } catch (err) {
      console.error("Redo restore failed", err);
    }
  }, [showToast]);
  const [draftInfo, setDraftInfo] = useState<DailyProgressDraft[] | null>(() => {
    try {
      const allDrafts = draftReport.getAll();
      const unsavedDrafts = allDrafts.filter(
        (d: any) => d && d.id && d.id !== currentDraftId && hasSubstantiveDraftContent(d)
      );
      return unsavedDrafts.length > 0 ? unsavedDrafts : null;
    } catch {
      return null;
    }
  });

  const applyReportToForm = useCallback((rep: any) => {
    if (!rep) return;

    let sName = rep.student_name || rep.studentName || (typeof rep.student === "object" ? rep.student?.name || rep.student?.name_en : null) || (typeof rep.student === "string" && isNaN(Number(rep.student)) ? rep.student : "") || "";
    const gName = rep.student_group || rep.subject_course || "";
    const sSession = rep.session_name || rep.session || "";
    const sId =
      rep.student_id ||
      rep.studentId ||
      (typeof rep.student === "object" ? rep.student?.id : null) ||
      (typeof rep.student === "number" || (typeof rep.student === "string" && !isNaN(Number(rep.student)))
        ? rep.student
        : null);

    const isNumericName = Boolean(sName && /^\d+$/.test(String(sName).trim()));
    if (isNumericName) {
      const realCandidate =
        rep.student_details?.name_en ||
        rep.student_details?.name ||
        rep.student_details?.label ||
        (sId ? defaultAcademicStudents.find((s: any) => String(s.id) === String(sId))?.name_en : null) ||
        (sId ? defaultAcademicStudents.find((s: any) => String(s.id) === String(sId))?.name : null);
      if (realCandidate) {
        sName = realCandidate;
      }
    }

    const rDate = normalizeToISODate(
      rep.report_date ||
      rep.isoDateOnly ||
      rep.date ||
      rep.record_date ||
      rep.selectedDate ||
      rep.date_time ||
      rep.created_at
    );

    // Authoritative Student Resolution: Never let a stale or mismatched student ID override the real student name
    let resolvedStudentId = sId != null ? String(sId) : null;
    if (sName && sName.trim()) {
      const matchByName = (defaultAcademicStudents || []).find((s: any) => {
        const candidate = (s.name_en || s.name || s.label || s.bangla_name || "").trim().toLowerCase();
        return candidate === sName.trim().toLowerCase();
      });
      if (matchByName?.id) {
        resolvedStudentId = String(matchByName.id);
      }
    }

    setStudentName(sName);
    setSelectedStudentId(resolvedStudentId);
    setGroupName(gName);
    setSelectedSession(sSession);
    if (rDate) setSelectedDate(rDate);

    const repTeacherId =
      rep.teacher_id ||
      rep.teacher?.id ||
      (typeof rep.teacher === "number" || (typeof rep.teacher === "string" && /^\d+$/.test(rep.teacher)) ? String(rep.teacher) : "");
    const repTeacherName =
      rep.teacher_name ||
      rep.teacher?.name ||
      rep.teacher?.user_name ||
      (typeof rep.teacher === "string" && isNaN(Number(rep.teacher)) ? rep.teacher : "");

    setSelectedTeacherId(repTeacherId || defaultTeacherId);
    setSelectedTeacherName(repTeacherName || defaultTeacherName);

    const quranPagesSource =
      Array.isArray(rep.juz_and_pages) && rep.juz_and_pages.length > 0
        ? rep.juz_and_pages
        : getPortions(rep);

    if (quranPagesSource.length > 0) {
      setJuzPageData(
        quranPagesSource.map((jp: any) => ({
          id: crypto.randomUUID(),
          juz: String(jp.juz || ""),
          ranges: Array.isArray(jp.ranges)
            ? jp.ranges.map((r: any) => ({
                id: crypto.randomUUID(),
                start: String(r.start || r.page_start || ""),
                end: String(r.end || r.page_end || ""),
              }))
            : [{ id: crypto.randomUUID(), start: "", end: "" }],
        }))
      );
    } else {
      setJuzPageData([{ id: crypto.randomUUID(), juz: "", ranges: [{ id: crypto.randomUUID(), start: "", end: "" }] }]);
    }

    const mistakesList =
      Array.isArray(rep.mistake_details) && rep.mistake_details.length > 0
        ? rep.mistake_details
        : Array.isArray(rep.mistakes) && rep.mistakes.length > 0
        ? rep.mistakes
        : Array.isArray(rep.error_details)
        ? rep.error_details.filter((e: any) => e.type === "Mistake")
        : [];

    if (mistakesList.length > 0) {
      setMistakeData(
        mistakesList.map((m: any) => ({
          id: crypto.randomUUID(),
          juz: String(m.juz || ""),
          page: String(m.page || ""),
          ayahs: Array.isArray(m.ayahs) && m.ayahs.length > 0
            ? m.ayahs.map((a: any) => ({ id: crypto.randomUUID(), value: String(a.value || a.ayah || a || "") }))
            : m.ayah
            ? [{ id: crypto.randomUUID(), value: String(m.ayah) }]
            : [{ id: crypto.randomUUID(), value: "" }],
        }))
      );
    } else {
      setMistakeData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
    }

    const stucksList =
      Array.isArray(rep.stuck_details) && rep.stuck_details.length > 0
        ? rep.stuck_details
        : Array.isArray(rep.stucks) && rep.stucks.length > 0
        ? rep.stucks
        : Array.isArray(rep.error_details)
        ? rep.error_details.filter((e: any) => e.type === "Stuck")
        : [];

    if (stucksList.length > 0) {
      setStuckData(
        stucksList.map((s: any) => ({
          id: crypto.randomUUID(),
          juz: String(s.juz || ""),
          page: String(s.page || ""),
          ayahs: Array.isArray(s.ayahs) && s.ayahs.length > 0
            ? s.ayahs.map((a: any) => ({ id: crypto.randomUUID(), value: String(a.value || a.ayah || a || "") }))
            : s.ayah
            ? [{ id: crypto.randomUUID(), value: String(s.ayah) }]
            : [{ id: crypto.randomUUID(), value: "" }],
        }))
      );
    } else {
      setStuckData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
    }

    const isBookMode = Boolean(
      rep.mode === "BOOK" ||
      rep.progress_mode === "BOOK" ||
      rep.book_title ||
      rep.curriculum_book_name ||
      rep.lesson_title ||
      rep.lesson_covered ||
      (Array.isArray(rep.bookPageData) && rep.bookPageData.length > 0)
    );
    if (isBookMode) {
      setProgressMode("BOOK");
      const bookPagesSource = rep.bookPageData || rep.juz_and_pages || rep.portions || [];
      if (Array.isArray(bookPagesSource) && bookPagesSource.length > 0) {
        setJuzPageData(
          bookPagesSource.map((jp: any) => ({
            id: crypto.randomUUID(),
            juz: "",
            ranges: Array.isArray(jp.ranges)
              ? jp.ranges.map((r: any) => ({
                  id: crypto.randomUUID(),
                  start: String(r.start || r.page_start || ""),
                  end: String(r.end || r.page_end || ""),
                }))
              : [{ id: crypto.randomUUID(), start: "", end: "" }],
          }))
        );
      }
      const bookMistakesSource = rep.bookMistakeData || rep.mistake_details || rep.mistakes || (Array.isArray(rep.error_details) ? rep.error_details.filter((e: any) => e.type === "Mistake") : []);
      if (Array.isArray(bookMistakesSource) && bookMistakesSource.length > 0) {
        setMistakeData(
          bookMistakesSource.map((m: any) => ({
            id: crypto.randomUUID(),
            juz: "",
            page: String(m.page || ""),
            ayahs: Array.isArray(m.ayahs)
              ? m.ayahs.map((a: any) => ({ id: crypto.randomUUID(), value: String(a.value || a || "") }))
              : [{ id: crypto.randomUUID(), value: String(m.ayah || "") }],
          }))
        );
      }
      const bookStucksSource = rep.bookStuckData || rep.stuck_details || rep.stucks || (Array.isArray(rep.error_details) ? rep.error_details.filter((e: any) => e.type === "Stuck") : []);
      if (Array.isArray(bookStucksSource) && bookStucksSource.length > 0) {
        setStuckData(
          bookStucksSource.map((s: any) => ({
            id: crypto.randomUUID(),
            juz: "",
            page: String(s.page || ""),
            ayahs: Array.isArray(s.ayahs)
              ? s.ayahs.map((a: any) => ({ id: crypto.randomUUID(), value: String(a.value || a || "") }))
              : [{ id: crypto.randomUUID(), value: String(s.ayah || "") }],
          }))
        );
      }
    } else {
      setProgressMode("QURAN");
    }

    setComment(rep.comment || "");
    setBookTitle(rep.curriculum_book_name || rep.book_name || rep.bookName || rep.bookTitle || rep.book || "");
    setLessonTitle(rep.lesson_title || rep.lesson_covered || rep.lessonTitle || rep.lesson || "");
    setEditingReport(rep);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const params = new URLSearchParams(window.location.search);
    const recoverId = params.get("recover_draft_id");

    if (recoverId) {
      const recovered = draftReport.getById(recoverId);
      if (recovered && hasSubstantiveDraftContent(recovered)) {
        const cleanParams = new URLSearchParams(window.location.search);
        cleanParams.delete("recover_draft_id");
        const nextSearch = cleanParams.toString();
        window.history.replaceState(
          {},
          document.title,
          `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`
        );
        showToast("Report draft recovered successfully!", "success");
      } else {
        // Fallback to IndexedDB draft repository if not present in localStorage
        dailyProgressRepository
          .getDraft(recoverId)
          .then((idbDraft) => {
            if (isMounted && idbDraft && hasSubstantiveDraftContent(idbDraft)) {
              recoverDraft({ ...idbDraft, id: recoverId });
              const cleanParams = new URLSearchParams(window.location.search);
              cleanParams.delete("recover_draft_id");
              const nextSearch = cleanParams.toString();
              window.history.replaceState(
                {},
                document.title,
                `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`
              );
            }
          })
          .catch(() => {});
      }
    } else {
      // Load drafts synchronously from localStorage and merge asynchronously with IndexedDB drafts
      const mergeUnsavedDrafts = (extraDrafts: any[] = []) => {
        const byId = new Map<string, any>();
        [...draftReport.getAll(), ...extraDrafts].forEach((d: any) => {
          if (!d || !d.id || d.id === currentDraftId) return;
          if (!hasSubstantiveDraftContent(d)) return;
          const prev = byId.get(d.id);
          const prevTs = prev?.timestamp ? new Date(prev.timestamp).getTime() : 0;
          const nextTs = d?.timestamp ? new Date(d.timestamp).getTime() : 0;
          if (!prev || nextTs >= prevTs) {
            byId.set(d.id, d);
          }
        });
        const merged = Array.from(byId.values()).sort((a, b) => {
          const tA = a?.timestamp ? new Date(a.timestamp).getTime() : 0;
          const tB = b?.timestamp ? new Date(b.timestamp).getTime() : 0;
          return tB - tA;
        });
        if (isMounted) {
          setDraftInfo(merged.length > 0 ? merged : null);
        }
      };

      mergeUnsavedDrafts();
      dailyProgressRepository
        .listDrafts()
        .then((idbDrafts) => {
          if (Array.isArray(idbDrafts) && idbDrafts.length > 0) {
            mergeUnsavedDrafts(idbDrafts);
          }
        })
        .catch(() => {});
    }

    // Auto-sync academic hierarchy filters on mount if initial active draft has department/class/section
    if (initialActiveDraft) {
      if (
        initialActiveDraft.departmentId ||
        initialActiveDraft.classId ||
        initialActiveDraft.sectionId ||
        initialActiveDraft.selectedDepartmentId ||
        initialActiveDraft.selectedClassId ||
        initialActiveDraft.selectedSectionId
      ) {
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("spr_sync_hierarchy_filters", {
              detail: {
                departmentId: initialActiveDraft.departmentId || initialActiveDraft.selectedDepartmentId,
                classId: initialActiveDraft.classId || initialActiveDraft.selectedClassId,
                sectionId: initialActiveDraft.sectionId || initialActiveDraft.selectedSectionId,
                student_name: initialActiveDraft.studentName,
                selectedDate: initialActiveDraft.selectedDate,
              },
            })
          );
        }, 60);
      }
    }

    const pendingEditRaw = localStorage.getItem("spr_editing_report");
    if (pendingEditRaw) {
      try {
        const pendingEdit = JSON.parse(pendingEditRaw);
        if (pendingEdit && typeof pendingEdit === "object") {
          applyReportToForm(pendingEdit);
          setTimeout(() => {
            try {
              localStorage.removeItem("spr_editing_report");
            } catch {}
          }, 800);
        }
      } catch (err) {
        console.error("Failed to parse pending edit report:", err);
      }
    }

    return () => {
      isMounted = false;
    };
  }, [currentDraftId, applyReportToForm, showToast]);

  useEffect(() => {
    const handleEditEvent = (e: any) => {
      const rep = e?.detail;
      if (rep && typeof rep === "object") {
        applyReportToForm(rep);
      }
    };
    window.addEventListener("spr_edit_report", handleEditEvent);
    return () => window.removeEventListener("spr_edit_report", handleEditEvent);
  }, [applyReportToForm]);

  useEffect(() => {
    commentStore.saveAll(savedComments);
  }, [savedComments]);

  useEffect(() => {
    // Do not overwrite/create new-report drafts while editing an existing saved record
    if (editingReport) return;

    const hasAnyContent = hasSubstantiveDraftContent({
      studentName,
      bookTitle,
      lessonTitle,
      comment,
      juzPageData,
      mistakeData,
      stuckData,
      bookPageData,
      bookMistakeData,
      bookStuckData,
    });

    const activeStudentObj = (studentDatabase || []).find(
      (s: any) =>
        (selectedStudentId && String(s.id) === String(selectedStudentId)) ||
        (studentName && (s.name === studentName || s.name_en === studentName))
    );

    let fallbackFilters: { departmentId?: string; classId?: string; sectionId?: string } = {};
    try {
      const savedFilters = localStorage.getItem("spr_daily_progress_filters_v1");
      if (savedFilters) fallbackFilters = JSON.parse(savedFilters) || {};
    } catch {}

    const draftPayload = {
      id: currentDraftId,
      studentName,
      selectedStudentId,
      groupName,
      selectedSession,
      selectedTeacherId,
      selectedTeacherName,
      progressMode,
      bookTitle,
      lessonTitle,
      selectedDate,
      juzPageData,
      mistakeData,
      stuckData,
      bookPageData: juzPageData,
      bookMistakeData: mistakeData,
      bookStuckData: stuckData,
      comment,
      departmentId:
        activeStudentObj?.department_id ||
        activeStudentObj?.department ||
        fallbackFilters.departmentId,
      classId:
        activeStudentObj?.academic_class_id ||
        activeStudentObj?.class_id ||
        activeStudentObj?.student_class ||
        fallbackFilters.classId,
      sectionId:
        activeStudentObj?.section_id ||
        activeStudentObj?.student_section ||
        fallbackFilters.sectionId,
      hasData: hasAnyContent,
    };

    // Guard against clearing or overwriting saved drafts on pristine initial mount / page refresh
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      if (!hasAnyContent) {
        return;
      }
    }

    if (hasAnyContent) {
      isFormDirtyRef.current = true;
      draftReport.save(currentDraftId, draftPayload);
      dailyProgressRepository.saveDraft(currentDraftId, draftPayload).catch(() => {});
      saveStatusStore.set("local", "Saved");
    } else if (isFormDirtyRef.current) {
      // Only clear if the user actively interacted and then cleared the form
      draftReport.remove(currentDraftId);
      dailyProgressRepository.clearDraft(currentDraftId).catch(() => {});
    }
  }, [
    editingReport,
    studentName,
    selectedStudentId,
    groupName,
    selectedSession,
    selectedTeacherId,
    selectedTeacherName,
    progressMode,
    bookTitle,
    lessonTitle,
    selectedDate,
    juzPageData,
    mistakeData,
    stuckData,
    bookPageData,
    bookMistakeData,
    bookStuckData,
    comment,
    currentDraftId,
  ]);

  const recoverDraft = (draft: any) => {
    if (!draft) return;
    isRestoringRef.current = true;

    // Explicitly guarantee edit mode is disabled for draft recovery (no "Editing report for" banner)
    setEditingReport(null);

    if (draft.studentName !== undefined) setStudentName(draft.studentName);
    if (draft.selectedStudentId !== undefined) setSelectedStudentId(draft.selectedStudentId);
    if (draft.groupName !== undefined) setGroupName(draft.groupName);
    if (draft.selectedSession !== undefined) setSelectedSession(draft.selectedSession);
    if (draft.selectedTeacherId !== undefined) setSelectedTeacherId(draft.selectedTeacherId);
    if (draft.selectedTeacherName !== undefined) setSelectedTeacherName(draft.selectedTeacherName);
    if (draft.progressMode !== undefined) setProgressMode(draft.progressMode);
    if (draft.bookTitle !== undefined) setBookTitle(draft.bookTitle);
    if (draft.lessonTitle !== undefined) setLessonTitle(draft.lessonTitle);
    if (draft.selectedDate !== undefined) setSelectedDate(draft.selectedDate);

    const isBook = draft.progressMode === "BOOK";

    // Recover Juz / Pages with all ranges fully intact
    const pagesSource = isBook
      ? (draft.bookPageData?.length ? draft.bookPageData : draft.juzPageData)
      : (draft.juzPageData?.length ? draft.juzPageData : draft.bookPageData);

    if (Array.isArray(pagesSource) && pagesSource.length > 0) {
      setJuzPageData(
        pagesSource.map((jp: any) => ({
          id: jp.id || crypto.randomUUID(),
          juz: jp.juz !== undefined ? String(jp.juz) : "",
          ranges: Array.isArray(jp.ranges) && jp.ranges.length > 0
            ? jp.ranges.map((r: any) => ({
                id: r.id || crypto.randomUUID(),
                start: r.start !== undefined ? String(r.start) : "",
                end: r.end !== undefined ? String(r.end) : "",
              }))
            : [{ id: crypto.randomUUID(), start: "", end: "" }],
        }))
      );
    }

    // Recover Mistakes
    const mistakesSource = isBook
      ? (draft.bookMistakeData?.length ? draft.bookMistakeData : draft.mistakeData)
      : (draft.mistakeData?.length ? draft.mistakeData : draft.bookMistakeData);

    if (Array.isArray(mistakesSource) && mistakesSource.length > 0) {
      setMistakeData(
        mistakesSource.map((m: any) => ({
          id: m.id || crypto.randomUUID(),
          juz: m.juz !== undefined ? String(m.juz) : "",
          page: m.page !== undefined ? String(m.page) : "",
          ayahs: Array.isArray(m.ayahs) && m.ayahs.length > 0
            ? m.ayahs.map((a: any) => ({
                id: a.id || crypto.randomUUID(),
                value: a.value !== undefined ? String(a.value) : (typeof a === "string" || typeof a === "number" ? String(a) : ""),
              }))
            : [{ id: crypto.randomUUID(), value: "" }],
        }))
      );
    }

    // Recover Stucks
    const stucksSource = isBook
      ? (draft.bookStuckData?.length ? draft.bookStuckData : draft.stuckData)
      : (draft.stuckData?.length ? draft.stuckData : draft.bookStuckData);

    if (Array.isArray(stucksSource) && stucksSource.length > 0) {
      setStuckData(
        stucksSource.map((s: any) => ({
          id: s.id || crypto.randomUUID(),
          juz: s.juz !== undefined ? String(s.juz) : "",
          page: s.page !== undefined ? String(s.page) : "",
          ayahs: Array.isArray(s.ayahs) && s.ayahs.length > 0
            ? s.ayahs.map((a: any) => ({
                id: a.id || crypto.randomUUID(),
                value: a.value !== undefined ? String(a.value) : (typeof a === "string" || typeof a === "number" ? String(a) : ""),
              }))
            : [{ id: crypto.randomUUID(), value: "" }],
        }))
      );
    }

    if (draft.comment !== undefined) setComment(draft.comment);

    // Sync academic hierarchy WITHOUT dispatching spr_edit_report (preventing EditModeBanner and data wipe)
    if (
      draft.departmentId ||
      draft.classId ||
      draft.sectionId ||
      draft.selectedDepartmentId ||
      draft.selectedClassId ||
      draft.selectedSectionId
    ) {
      window.dispatchEvent(
        new CustomEvent("spr_sync_hierarchy_filters", {
          detail: {
            departmentId: draft.departmentId || draft.selectedDepartmentId,
            classId: draft.classId || draft.selectedClassId,
            sectionId: draft.sectionId || draft.selectedSectionId,
            student_name: draft.studentName,
            selectedDate: draft.selectedDate,
          },
        })
      );
    }

    setDraftInfo((prev) => {
      const updated = prev ? prev.filter((d) => d.id !== draft.id) : null;
      return updated && updated.length > 0 ? updated : null;
    });
    draftReport.remove(draft.id);
    dailyProgressRepository.clearDraft(draft.id).catch(() => {});
    isFormDirtyRef.current = true;
    showToast("Report draft recovered successfully!", "success");
    saveStatusStore.set("local", "Saved (Local)");
  };

  const discardDraft = (draft: any) => {
    if (!draft) return;
    setDraftInfo((prev) => {
      const updated = prev ? prev.filter((d) => d.id !== draft.id) : null;
      return updated && updated.length > 0 ? updated : null;
    });
    draftReport.remove(draft.id);
    dailyProgressRepository.clearDraft(draft.id).catch(() => {});
    showToast("Report draft discarded", "info");
  };

  const dismissDraft = (draft: any) => {
    if (!draft) return;
    setDraftInfo((prev) => {
      const updated = prev ? prev.filter((d) => d.id !== draft.id) : null;
      return updated && updated.length > 0 ? updated : null;
    });
  };

  const fetchData = async () => {
    const tenantId = localStorage.getItem("spr_active_tenant_id") || "default";
    const cachedStudents = studentStore.getAll();
    const cachedSessions = sessionStore.getAll(tenantId);

    if (cachedStudents.length > 0) setStudentDatabase(cachedStudents);
    if (cachedSessions.length > 0) setSessionList(cachedSessions);
    if (cachedStudents.length > 0 || cachedSessions.length > 0) setIsLoading(false);
    if (!isOnline()) return;

    // Run sync in the background without blocking UI initialization
    syncSessionsAndComments().catch((err) => {
      console.warn("[useReportForm] Background sync error:", err);
    });

    try {
      const unpackList = (raw: any): any[] =>
        Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : [];

      const [studentsSettled, sessionsSettled, messagesSettled] = await Promise.allSettled([
        fetchWithAuth("/api/v1/students/?page_size=500&all=true"),
        fetchWithAuth("/api/v1/sessions/?page_size=200"),
        fetchWithAuth("/api/v1/messages/?category=report_builder_comments&page_size=200"),
      ]);

      if (studentsSettled.status === "fulfilled" && studentsSettled.value.ok) {
        const rawStudents = unpackList(await studentsSettled.value.json());
        const apiStudents = rawStudents.map((s: any) => ({
          ...(typeof s === "object" ? s : {}),
          id: typeof s === "object" ? s.id : null,
          label: typeof s === "object" ? (s.name_en || s.name || s.student_name || s.label || String(s)) : String(s),
          sub: s?.section_name || s?.student_section_name || s?.sub || s?.group_name || "",
          section_name: s?.section_name || s?.student_section_name || s?.sub || "",
          student_section: s?.student_section || s?.section_id || s?.section,
          student_class: s?.student_class || s?.class_id,
        }));
        const merged = mergeStudents(apiStudents, studentStore.getAll());
        setStudentDatabase(merged);
      }

      if (sessionsSettled.status === "fulfilled" && sessionsSettled.value.ok) {
        const rawSessions = unpackList(await sessionsSettled.value.json());
        const apiSessions = rawSessions.map((s: any) => {
          const cat = String(typeof s === "object" ? (s.category || s.type || "QURAN") : "QURAN").toUpperCase() === "BOOK" ? "BOOK" : "QURAN";
          return {
            id: typeof s === "object" ? (s.id || s.name) : String(s),
            name: typeof s === "object" ? (s.name || s.session_name || s.label || String(s)) : String(s),
            category: cat as "QURAN" | "BOOK",
            type: cat,
            description: typeof s === "object" ? (s.description || "") : "",
            order_rank: typeof s === "object" ? Number(s.order_rank || 0) : 0,
            is_active: typeof s === "object" ? s.is_active !== false : true,
            institution: typeof s === "object" ? s.institution : undefined,
          };
        });
        const merged = mergeSessions(apiSessions, sessionStore.getAll(tenantId), tenantId);
        sessionStore.saveAll(merged, tenantId);
        setSessionList(merged);
      }

      if (messagesSettled.status === "fulfilled" && messagesSettled.value.ok) {
        const rawMessages = unpackList(await messagesSettled.value.json());
        const apiComments = rawMessages
          .map((m: any) => (typeof m === "object" ? { id: m.id, text: m.text || m.comment || "" } : { text: String(m) }))
          .filter((c: any) => Boolean(c.text && c.text.trim()));
        const mergedComments = mergeComments(apiComments, commentStore.getAll());
        setSavedComments(mergedComments);
      }
    } catch (error: any) {
      console.warn("[useReportForm] API unreachable, using cached data:", error.message);
    }
  };

  useEffect(() => {
    let isMounted = true;
    async function initLoad() {
      try {
        await fetchData();
      } catch (err) {
        console.error("Init load error:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    initLoad();

    const handleTenantChanged = () => {
      if (isMounted) {
        const tid = localStorage.getItem("spr_active_tenant_id") || "default";
        setSessionList(sessionStore.getAll(tid));
        fetchData();
      }
    };
    const handleStudentsUpdated = () => {
      if (isMounted) {
        const cached = studentStore.getAll();
        if (cached && cached.length > 0) setStudentDatabase(cached);
      }
    };

    window.addEventListener("spr_tenant_changed", handleTenantChanged);
    window.addEventListener("spr_students_updated", handleStudentsUpdated);

    return () => {
      isMounted = false;
      window.removeEventListener("spr_tenant_changed", handleTenantChanged);
      window.removeEventListener("spr_students_updated", handleStudentsUpdated);
    };
  }, []);

  const resolveStudentFromInputs = (context?: AcademicValidationContext) => {
    const currentDepts = context?.departments || defaultDepartments;
    const currentClasses = context?.classes || defaultClasses;
    const currentSections = context?.sections || defaultSections;

    const allCandidates: any[] = [
      ...(context?.allStudents || []),
      ...(defaultAcademicStudents || []),
      ...(studentDatabase || []),
      ...(studentStore.getAll() || []),
    ];

    const query = (studentName || "").trim().toLowerCase();
    const idQuery = selectedStudentId != null ? String(selectedStudentId).trim() : "";

    let matched: any = null;

    if (idQuery) {
      matched = allCandidates.find(
        (s: any) => String(s.id) === idQuery || (s.uniq_id && String(s.uniq_id) === idQuery)
      );
    }

    if (!matched && query) {
      matched = allCandidates.find(
        (s: any) =>
          String(s.id) === query ||
          (s.uniq_id && String(s.uniq_id).toLowerCase() === query) ||
          (s.student_id_card_number && String(s.student_id_card_number).toLowerCase() === query)
      );
    }

    if (!matched && query) {
      const nameMatches = allCandidates.filter(
        (s: any) =>
          (s.name_en || s.name || s.label || s.bangla_name || "").trim().toLowerCase() === query
      );
      if (nameMatches.length === 1) {
        matched = nameMatches[0];
      } else if (nameMatches.length > 1) {
        const activeSec = context?.sectionId;
        const activeCls = context?.classId;
        const activeDept = context?.departmentId;
        matched =
          (activeSec && nameMatches.find((s: any) => doesStudentMatchSection(s, activeSec, currentSections))) ||
          (activeCls && nameMatches.find((s: any) => doesStudentMatchClass(s, activeCls, currentClasses))) ||
          (activeDept && nameMatches.find((s: any) => doesStudentMatchDepartment(s, activeDept, currentDepts, currentClasses))) ||
          nameMatches[0];
      }
    }

    if (!matched && query && /^\d+$/.test(query)) {
      const rollMatches = allCandidates.filter(
        (s: any) => String(s.roll_number ?? s.roll ?? "").trim() === query
      );
      if (rollMatches.length === 1) {
        matched = rollMatches[0];
      } else if (rollMatches.length > 1) {
        const activeSec = context?.sectionId;
        const activeCls = context?.classId;
        matched =
          (activeSec && rollMatches.find((s: any) => doesStudentMatchSection(s, activeSec, currentSections))) ||
          (activeCls && rollMatches.find((s: any) => doesStudentMatchClass(s, activeCls, currentClasses))) ||
          rollMatches[0];
      }
    }

    return matched;
  };

  const validateReportForm = (context?: AcademicValidationContext) => {
    if (!studentName.trim()) {
      showToast("Please specify a student name first", "warning");
      return false;
    }

    const currentDepts = context?.departments || defaultDepartments;
    const currentClasses = context?.classes || defaultClasses;
    const currentSections = context?.sections || defaultSections;

    const matchedStudent = resolveStudentFromInputs(context);
    const queryName = studentName.trim();

    // Strict Check 1: Student Existence in Admissions DB
    if (!matchedStudent) {
      showToast(`No student found with name "${queryName}" in Admissions Directory`, "error");
      return false;
    }

    const displayName = matchedStudent.name_en || matchedStudent.name || matchedStudent.label || queryName;

    // Strict Check 2: Academic Hierarchy Matching
    const activeDeptId = context?.departmentId && String(context.departmentId) !== "ALL" ? String(context.departmentId) : null;
    const activeClassId = context?.classId && String(context.classId) !== "ALL" ? String(context.classId) : null;
    const activeSecId = context?.sectionId && String(context.sectionId) !== "ALL" ? String(context.sectionId) : null;

    if (activeDeptId && !doesStudentMatchDepartment(matchedStudent, activeDeptId, currentDepts, currentClasses)) {
      const activeDeptObj = currentDepts.find((d: any) => String(d.id) === activeDeptId);
      const activeDeptName = activeDeptObj?.name || activeDeptObj?.department_name || activeDeptId;
      const stuDeptName = matchedStudent.department_name || (typeof matchedStudent.department === 'string' ? matchedStudent.department : null);
      if (!stuDeptName) {
        showToast(`Student "${displayName}" has no department assigned. Selected: "${activeDeptName}".`, "error");
      } else {
        showToast(`Student "${displayName}" belongs to "${stuDeptName}", not "${activeDeptName}".`, "error");
      }
      return false;
    }

    if (activeClassId && !doesStudentMatchClass(matchedStudent, activeClassId, currentClasses)) {
      const activeClassObj = currentClasses.find((c: any) => String(c.id) === activeClassId);
      const activeClassName = activeClassObj?.name || activeClassObj?.class_name || activeClassId;
      const stuClassName = matchedStudent.student_class_name || matchedStudent.class_name || (typeof matchedStudent.student_class === 'string' ? matchedStudent.student_class : null);
      if (!stuClassName) {
        showToast(`Student "${displayName}" has no class assigned. Selected: "${activeClassName}".`, "error");
      } else {
        showToast(`Student "${displayName}" belongs to class "${stuClassName}", not "${activeClassName}".`, "error");
      }
      return false;
    }

    if (activeSecId && !doesStudentMatchSection(matchedStudent, activeSecId, currentSections)) {
      const activeSecObj = currentSections.find((s: any) => String(s.id) === activeSecId);
      const activeSecName = activeSecObj?.section_name || activeSecObj?.name || activeSecId;
      const stuSecName = matchedStudent.section_name || matchedStudent.student_section_name || (typeof matchedStudent.section === 'string' ? matchedStudent.section : null) || matchedStudent.sub || matchedStudent.group_name;
      if (!stuSecName) {
        showToast(`Student "${displayName}" has no section assigned. Selected: "${activeSecName}".`, "error");
      } else {
        showToast(`Student "${displayName}" belongs to section "${stuSecName}", not "${activeSecName}".`, "error");
      }
      return false;
    }

    if (!selectedSession.trim()) {
      showToast("Please select a session first", "warning");
      return false;
    }

    if (progressMode === "BOOK") {
      if (!bookTitle.trim()) {
        showToast("Please specify a Book / Subject Title first", "warning");
        return false;
      }
      const hasBookData = juzPageData.some(
        (d) => (d.ranges || []).some((r) => (r.start && String(r.start).trim()) || (r.end && String(r.end).trim()))
      );
      if (!hasBookData) {
        showToast("Please enter Book Page details first", "warning");
        return false;
      }
      for (let i = 0; i < juzPageData.length; i++) {
        const row = juzPageData[i];
        const validRanges = (row.ranges || []).filter(
          (r) => (r.start && String(r.start).trim()) || (r.end && String(r.end).trim())
        );
        for (const r of validRanges) {
          const sPage = parseInt(String(r.start || ""), 10);
          if (isNaN(sPage) || sPage < 1) {
            showToast(`Please enter a valid start page for row #${i + 1}.`, "warning");
            return false;
          }
          if (r.end && String(r.end).trim()) {
            const ePage = parseInt(String(r.end), 10);
            if (isNaN(ePage) || ePage < sPage) {
              showToast(`End page cannot be less than start page for row #${i + 1}.`, "warning");
              return false;
            }
          }
        }
      }

      // Check Mistake pages for Book mode
      const cleanMistakes = mistakeData.filter(
        (m) => (m.page && String(m.page).trim()) || ((m.ayahs || []).some((a) => a.value && String(a.value).trim()))
      );
      for (let i = 0; i < cleanMistakes.length; i++) {
        const m = cleanMistakes[i];
        if (!m.page || String(m.page).trim() === "") {
          showToast(`Please specify a valid Page number for Mistake entry #${i + 1}.`, "warning");
          return false;
        }
      }

      // Check Stuck pages for Book mode
      const cleanStucks = stuckData.filter(
        (s) => (s.page && String(s.page).trim()) || ((s.ayahs || []).some((a) => a.value && String(a.value).trim()))
      );
      for (let i = 0; i < cleanStucks.length; i++) {
        const s = cleanStucks[i];
        if (!s.page || String(s.page).trim() === "") {
          showToast(`Please specify a valid Page number for Stuck entry #${i + 1}.`, "warning");
          return false;
        }
      }
    } else {
      // QURAN MODE: Strict Juz & Page Validation
      const activeJuzRows = juzPageData.filter(
        (row) => (row.juz && String(row.juz).trim() !== "") || (row.ranges || []).some((r) => r.start || r.end)
      );

      if (activeJuzRows.length === 0) {
        showToast("Please enter Juz & Page information first", "warning");
        return false;
      }

      // Check each recitation entry for valid Juz number (1-30) and valid page ranges
      for (let i = 0; i < activeJuzRows.length; i++) {
        const row = activeJuzRows[i];
        const rawJuz = String(row.juz || "").trim();
        const jNum = parseInt(rawJuz, 10);

        if (!rawJuz || isNaN(jNum) || jNum < 1 || jNum > 30) {
          showToast(`Please enter a valid Juz number (1–30) for recitation entry #${i + 1}.`, "warning");
          return false;
        }

        const validRanges = (row.ranges || []).filter(
          (r) => (r.start && String(r.start).trim()) || (r.end && String(r.end).trim())
        );

        if (validRanges.length === 0) {
          showToast(`Please enter page range for Juz ${jNum}.`, "warning");
          return false;
        }

        for (const range of validRanges) {
          const sPage = parseInt(String(range.start || ""), 10);
          if (isNaN(sPage) || sPage < 1) {
            showToast(`Please enter a valid start page for Juz ${jNum}.`, "warning");
            return false;
          }
          if (range.end && String(range.end).trim()) {
            const ePage = parseInt(String(range.end), 10);
            if (isNaN(ePage) || ePage < sPage) {
              showToast(`End page cannot be less than start page for Juz ${jNum}.`, "warning");
              return false;
            }
          }
        }
      }

      // Strict Validation for Mistakes: each recorded mistake row must have a valid Juz and Page
      const cleanMistakes = mistakeData.filter(
        (m) => (m.page && String(m.page).trim()) || ((m.ayahs || []).some((a) => a.value && String(a.value).trim()))
      );
      for (let i = 0; i < cleanMistakes.length; i++) {
        const m = cleanMistakes[i];
        if (!m.page || String(m.page).trim() === "") {
          showToast(`Please specify a valid Page number for Mistake entry #${i + 1}.`, "warning");
          return false;
        }
        const rawJuz = String(m.juz || "").trim();
        const jNum = parseInt(rawJuz, 10);
        if (!rawJuz || isNaN(jNum) || jNum < 1 || jNum > 30) {
          const inheritedJuz = parseInt(String(activeJuzRows[0]?.juz || ""), 10);
          if (inheritedJuz >= 1 && inheritedJuz <= 30) {
            m.juz = inheritedJuz;
          } else {
            showToast(`Please specify a valid Juz number (1–30) for Mistake entry #${i + 1}.`, "warning");
            return false;
          }
        }
      }

      // Strict Validation for Stucks: each recorded stuck row must have a valid Juz and Page
      const cleanStucks = stuckData.filter(
        (s) => (s.page && String(s.page).trim()) || ((s.ayahs || []).some((a) => a.value && String(a.value).trim()))
      );
      for (let i = 0; i < cleanStucks.length; i++) {
        const s = cleanStucks[i];
        if (!s.page || String(s.page).trim() === "") {
          showToast(`Please specify a valid Page number for Stuck entry #${i + 1}.`, "warning");
          return false;
        }
        const rawJuz = String(s.juz || "").trim();
        const jNum = parseInt(rawJuz, 10);
        if (!rawJuz || isNaN(jNum) || jNum < 1 || jNum > 30) {
          const inheritedJuz = parseInt(String(activeJuzRows[0]?.juz || ""), 10);
          if (inheritedJuz >= 1 && inheritedJuz <= 30) {
            s.juz = inheritedJuz;
          } else {
            showToast(`Please specify a valid Juz number (1–30) for Stuck entry #${i + 1}.`, "warning");
            return false;
          }
        }
      }
    }

    return true;
  };

  const resetForm = () => {
    localStorage.removeItem("spr_editing_report");
    setStudentName("");
    setSelectedStudentId(null);
    setGroupName("");
    // Note: Retain selectedSession so the teacher doesn't have to re-select the session for consecutive student records
    setSelectedTeacherId(defaultTeacherId);
    setSelectedTeacherName(defaultTeacherName);
    setSelectedDate(getClassroomTodayDate());
    setJuzPageData([{ id: crypto.randomUUID(), juz: "", ranges: [{ id: crypto.randomUUID(), start: "", end: "" }] }]);
    setMistakeData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
    setStuckData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
    setBookPageData([{ id: crypto.randomUUID(), juz: "", ranges: [{ id: crypto.randomUUID(), start: "", end: "" }] }]);
    setBookMistakeData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
    setBookStuckData([{ id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] }]);
    setComment("");
    setBookTitle("");
    setLessonTitle("");
    draftReport.remove(currentDraftId);
    dailyProgressRepository.clearDraft(currentDraftId).catch(() => {});
    setDraftInfo((prev) => {
      if (!prev) return null;
      const remaining = prev.filter((d) => d.id !== currentDraftId);
      return remaining.length > 0 ? remaining : null;
    });
    setEditingReport(null);
    isFormDirtyRef.current = false;
  };

  const cancelEditMode = () => {
    const returnTab = editingReport?._returnToTab;
    if (editingReport?.id && editingReport.isGracePeriod) {
      scheduleGracePeriodSync(editingReport.id, 10 * 60 * 1000);
    }
    resetForm();
    if (returnTab) {
      window.dispatchEvent(
        new CustomEvent("spr_switch_classroom_tab", { detail: { tab: returnTab } })
      );
    }
    showToast("Edit cancelled. Form cleared.", "info");
  };

  const handleSaveRecord = async (context?: AcademicValidationContext, options?: { keepFormOpen?: boolean }) => {
    if (isSaving) return;
    if (!validateReportForm(context)) return { success: false };
    setIsSaving(true);

    try {
      const selectedStudent = resolveStudentFromInputs(context);
      if (!selectedStudent) {
        setIsSaving(false);
        showToast(`No student found with name "${studentName.trim()}" in Admissions Directory.`, "error");
        return { success: false };
      }

      const cleanActiveMistakes = mistakeData.filter(
        (m) => (m.page && String(m.page).trim()) || ((m.ayahs || []).some((a) => a.value && String(a.value).trim()))
      );
      const cleanActiveStucks = stuckData.filter(
        (s) => (s.page && String(s.page).trim()) || ((s.ayahs || []).some((a) => a.value && String(a.value).trim()))
      );
      const activePages = juzPageData;

      const updatedPortions = (activePages || []).flatMap((row: any) => {
        const rawJuz = row.juz !== undefined && row.juz !== null ? String(row.juz).trim() : "";
        const juzNum = rawJuz && !isNaN(parseInt(rawJuz, 10)) ? parseInt(rawJuz, 10) : null;
        return (row.ranges || [])
          .filter((r: any) => r.start || r.page_start)
          .map((r: any) => {
            const s = parseInt(r.start || r.page_start, 10);
            const e = parseInt(r.end || r.page_end || r.start || r.page_start, 10);
            return {
              start_juz: juzNum,
              end_juz: juzNum,
              juz: juzNum,
              start_page: s,
              end_page: isNaN(e) ? s : e,
              start_ayah: 1,
              end_ayah: 30,
              ranges: [{ start: s, end: isNaN(e) ? s : e }],
            };
          });
      });

      const updatedMistakeDetails = cleanActiveMistakes.map((m: any) => ({
        id: m.id || crypto.randomUUID(),
        type: "Mistake",
        juz: m.juz !== undefined && m.juz !== null ? String(m.juz) : "",
        page: String(m.page || ""),
        ayah: (m.ayahs || []).map((a: any) => (typeof a === "object" ? a.value || a.ayah : a)).filter(Boolean).join(", "),
        ayahs: Array.isArray(m.ayahs) ? m.ayahs : [],
      }));

      const updatedStuckDetails = cleanActiveStucks.map((s: any) => ({
        id: s.id || crypto.randomUUID(),
        type: "Stuck",
        juz: s.juz !== undefined && s.juz !== null ? String(s.juz) : "",
        page: String(s.page || ""),
        ayah: (s.ayahs || []).map((a: any) => (typeof a === "object" ? a.value || a.ayah : a)).filter(Boolean).join(", "),
        ayahs: Array.isArray(s.ayahs) ? s.ayahs : [],
      }));

      const buildNormalizedErrors = (list: any[], type: "Mistake" | "Stuck") => {
        const result: any[] = [];
        list.forEach((item: any) => {
          const rawJuz = item.juz !== undefined && item.juz !== null ? String(item.juz).trim() : "";
          const juz = rawJuz && !isNaN(parseInt(rawJuz, 10)) ? parseInt(rawJuz, 10) : null;
          const rawPage = item.page !== undefined && item.page !== null ? String(item.page).trim() : "";
          const page = rawPage && !isNaN(parseInt(rawPage, 10)) ? parseInt(rawPage, 10) : 1;

          let found = false;
          if (Array.isArray(item.ayahs) && item.ayahs.length > 0) {
            item.ayahs.forEach((a: any) => {
              const val = typeof a === "object" ? (a.value ?? a.ayah) : a;
              const cleanStr = String(val ?? "").replace(/\D+/g, "");
              const aNum = parseInt(cleanStr, 10);
              if (!isNaN(aNum) && aNum > 0) {
                found = true;
                result.push({
                  id: crypto.randomUUID(),
                  type,
                  juz,
                  page,
                  ayah: aNum,
                });
              }
            });
          }

          if (!found) {
            const rawAyahStr = String(item.ayah ?? item.line ?? "1");
            const nums = rawAyahStr.match(/\d+/g);
            if (nums && nums.length > 0) {
              nums.forEach((n: string) => {
                const aNum = parseInt(n, 10);
                if (!isNaN(aNum) && aNum > 0) {
                  result.push({
                    id: crypto.randomUUID(),
                    type,
                    juz,
                    page,
                    ayah: aNum,
                  });
                }
              });
            } else {
              result.push({
                id: crypto.randomUUID(),
                type,
                juz,
                page,
                ayah: 1,
              });
            }
          }
        });
        return result;
      };

      const updatedErrorDetails = [
        ...buildNormalizedErrors(cleanActiveMistakes, "Mistake"),
        ...buildNormalizedErrors(cleanActiveStucks, "Stuck"),
      ];

      // Authoritative Single Source of Truth aggregations (Rule 10 Compliance)
      const calculatedTotalPages = getTotalPages({ juz_and_pages: activePages, portions: updatedPortions }) || 1;
      const calculatedMistakesCount = getMistakesCount({
        mistakes: cleanActiveMistakes,
        mistake_details: updatedMistakeDetails,
        error_details: updatedErrorDetails,
      });
      const calculatedStucksCount = getStucksCount({
        stucks: cleanActiveStucks,
        stuck_details: updatedStuckDetails,
        error_details: updatedErrorDetails,
      });

      const editedAt = new Date().toISOString();
      const isEditing = Boolean(editingReport);

      const realStudentName = (
        selectedStudent.name_en ||
        selectedStudent.name ||
        selectedStudent.label ||
        selectedStudent.bangla_name ||
        studentName.trim()
      );
      const studentNumericId =
        selectedStudent.id && !isNaN(Number(selectedStudent.id))
          ? Number(selectedStudent.id)
          : (selectedStudentId && !isNaN(Number(selectedStudentId)) ? Number(selectedStudentId) : null);
      const studentRollNumber = selectedStudent.roll_number ?? selectedStudent.roll ?? "";
      const studentUniqId = selectedStudent.uniq_id || selectedStudent.student_id_card_number || "";

      // Ensure form state reflects authoritative student name
      setStudentName(realStudentName);
      if (studentNumericId) setSelectedStudentId(String(studentNumericId));

      recordStudentUsage(selectedStudent);

      const finalTeacherId =
        selectedTeacherId && selectedTeacherId !== "ALL"
          ? selectedTeacherId
          : defaultTeacherId;

      const resolvedTeacherId =
        finalTeacherId && !isNaN(Number(finalTeacherId))
          ? Number(finalTeacherId)
          : finalTeacherId || null;

      const finalTeacherName =
        selectedTeacherName && selectedTeacherName !== "All Teachers"
          ? selectedTeacherName
          : defaultTeacherName || "Staff Teacher";

      const payload = {
        student: studentNumericId || realStudentName,
        student_name: realStudentName,
        teacher: resolvedTeacherId,
        teacher_id: resolvedTeacherId,
        teacher_name: finalTeacherName,
        session: selectedSession.trim(),
        session_name: selectedSession.trim(),
        progress_mode: progressMode,
        mode: progressMode,
        book_title: (bookTitle || "").trim(),
        curriculum_book_name: (bookTitle || "").trim(),
        book_name: (bookTitle || "").trim(),
        bookTitle: (bookTitle || "").trim(),
        lesson_title: (lessonTitle || "").trim(),
        lesson_covered: (lessonTitle || "").trim(),
        lessonTitle: (lessonTitle || "").trim(),
        lesson: (lessonTitle || "").trim(),
        date: selectedDate || getClassroomTodayDate(),
        report_date: selectedDate || getClassroomTodayDate(),
        subject_course: (bookTitle.trim() || groupName || ""),
        juz_and_pages: activePages,
        portions: updatedPortions,
        total_page: calculatedTotalPages,
        totalPages: calculatedTotalPages,
        total_pages: calculatedTotalPages,
        mistakes: cleanActiveMistakes,
        stucks: cleanActiveStucks,
        mistake_details: updatedMistakeDetails,
        stuck_details: updatedStuckDetails,
        error_details: updatedErrorDetails,
        total_mistake: calculatedMistakesCount,
        total_stuck: calculatedStucksCount,
        total_mistakes: calculatedMistakesCount,
        total_stucks: calculatedStucksCount,
        comment: comment,
        overall_status: "Completed",
        status: "Completed",
        created_at: isEditing ? (editingReport.created_at || editingReport.client_created_at || editedAt) : editedAt,
        client_created_at: isEditing ? (editingReport.client_created_at || editingReport.created_at || editedAt) : editedAt,
        client_updated_at: editedAt,
        ...(isEditing ? { edited_at: editedAt, is_edited: true } : {}),
      };

      let savedResultReport: any = null;

      if (isEditing) {
        const repId = editingReport.id || editingReport.report_unique_id;
        const repUniqueId = editingReport.report_unique_id || (typeof repId === "string" && repId.startsWith("REP-") ? repId : `REP-${String(repId).slice(0, 8)}`);
        const allReports = getLocalReports();
        const existingRepIndex = allReports.findIndex((r: any) => {
          return (
            (r.id && (String(r.id) === String(repId) || (editingReport.server_id && String(r.id) === String(editingReport.server_id)))) ||
            (r.server_id && editingReport.server_id && String(r.server_id) === String(editingReport.server_id)) ||
            (r.report_unique_id && (String(r.report_unique_id) === String(repUniqueId) || String(r.report_unique_id) === String(repId)))
          );
        });

        const existingRep = existingRepIndex > -1 ? allReports[existingRepIndex] : null;
        const resolvedServerId =
          editingReport.server_id ||
          existingRep?.server_id ||
          (!isNaN(Number(editingReport.id)) && !String(editingReport.id).includes("-") ? Number(editingReport.id) : null) ||
          (existingRep && !isNaN(Number(existingRep.id)) && !String(existingRep.id).includes("-") ? Number(existingRep.id) : null);

        const updatedRecord = {
          ...(existingRep || {}),
          ...payload,
          id: existingRep?.id || editingReport.id || crypto.randomUUID(),
          server_id: resolvedServerId || undefined,
          report_unique_id: existingRep?.report_unique_id || repUniqueId,
          client_updated_at: editedAt,
          edited_at: editedAt,
          edit_time: editedAt,
          is_edited: true,
          is_local_edited: true,
          sync_status: "PENDING" as const,
          sync_error: null,
          last_sync_error_at: null,
          date: selectedDate || getClassroomTodayDate(),
          report_date: selectedDate || getClassroomTodayDate(),
          selectedDate,
          total_page: calculatedTotalPages,
          totalPages: calculatedTotalPages,
          total_pages: calculatedTotalPages,
          portions: updatedPortions,
          mistakes: cleanActiveMistakes,
          stucks: cleanActiveStucks,
          mistake_details: updatedMistakeDetails,
          stuck_details: updatedStuckDetails,
          error_details: updatedErrorDetails,
          total_mistake: calculatedMistakesCount,
          total_stuck: calculatedStucksCount,
          total_mistakes: calculatedMistakesCount,
          total_stucks: calculatedStucksCount,
          totalMistakes: calculatedMistakesCount,
          totalStuck: calculatedStucksCount,
          teacher: resolvedTeacherId || existingRep?.teacher,
          teacher_id: resolvedTeacherId || existingRep?.teacher_id,
          teacher_name: finalTeacherName,
          student: studentNumericId || realStudentName,
          studentId: studentNumericId,
          studentName: realStudentName,
          student_name: realStudentName,
          student_details: selectedStudent || existingRep?.student_details || undefined,
          rollNumber: studentRollNumber || existingRep?.rollNumber,
          roll_number: studentRollNumber || existingRep?.roll_number,
          uniqId: studentUniqId || existingRep?.uniqId,
          uniq_id: studentUniqId || existingRep?.uniq_id,
          className: selectedStudent?.student_class_name || selectedStudent?.class_name || existingRep?.className,
          student_class_name: selectedStudent?.student_class_name || selectedStudent?.class_name || existingRep?.student_class_name,
          sectionName: selectedStudent?.student_section_name || selectedStudent?.section_name || existingRep?.sectionName,
          student_section_name: selectedStudent?.student_section_name || selectedStudent?.section_name || existingRep?.student_section_name,
          departmentCode: selectedStudent?.department_code || selectedStudent?.dept_code || existingRep?.departmentCode,
          groupName: groupName || "",
          progress_mode: progressMode,
          mode: progressMode,
          book_title: (bookTitle || "").trim(),
          curriculum_book_name: (bookTitle || "").trim(),
          book_name: (bookTitle || "").trim(),
          bookTitle: (bookTitle || "").trim(),
          lesson_title: (lessonTitle || "").trim(),
          lesson_covered: (lessonTitle || "").trim(),
          lessonTitle: (lessonTitle || "").trim(),
          lesson: (lessonTitle || "").trim(),
          subject_course: (bookTitle.trim() || groupName || ""),
          selectedSession: selectedSession.trim(),
          session_name: selectedSession.trim(),
          juz_and_pages: activePages,
          juzPageData: activePages,
          bookPageData: progressMode === "BOOK" ? activePages : [],
          mistakeData: cleanActiveMistakes,
          bookMistakeData: progressMode === "BOOK" ? cleanActiveMistakes : [],
          stuckData: cleanActiveStucks,
          bookStuckData: progressMode === "BOOK" ? cleanActiveStucks : [],
        };

        // 1. Instant Millisecond Local Persistence & Cache Update (< 5ms)
        const localUpdatedReport = saveReportLocally(updatedRecord, { skipGrace: true, syncStatus: "PENDING" });
        savedResultReport = localUpdatedReport;
        dailyProgressRepository.saveOptimistic(localUpdatedReport, "UPDATE", `/reports/${resolvedServerId || updatedRecord.id}/`, { skipOutbox: true }).catch(() => {});
        showToast(`Report #${repUniqueId} for "${realStudentName}" updated!`, "success");
        saveStatusStore.set("local", "Saved (Local)");
        window.dispatchEvent(new CustomEvent("spr_report_saved", { detail: { source: "local", data: localUpdatedReport } }));

        // 2. Asynchronous Background Cloud Push (Non-blocking: "পরে ডাটাবেজে যাবে")
        if (isOnline() && (authStore.getAccessToken() || authStore.getRefreshToken())) {
          saveStatusStore.set("saving", "Syncing to Database...");
          const pushPromise = resolvedServerId
            ? updateReport(resolvedServerId, payload)
            : commitReportToCloud(updatedRecord.id);

          pushPromise
            .then((apiResult: any) => {
              if (apiResult && (apiResult.success || apiResult.data)) {
                const resData = apiResult.data || apiResult;
                const mergedReport = {
                  ...resData,
                  ...updatedRecord,
                  id: updatedRecord.id,
                  server_id: resolvedServerId || resData.id || updatedRecord.server_id,
                  report_unique_id: updatedRecord.report_unique_id || resData.report_unique_id,
                  date: updatedRecord.date,
                  report_date: updatedRecord.report_date,
                  total_page: calculatedTotalPages,
                  totalPages: calculatedTotalPages,
                  total_pages: calculatedTotalPages,
                  portions: updatedPortions.length > 0 ? updatedPortions : (resData.portions || []),
                  mistakes: updatedRecord.mistakes,
                  stucks: updatedRecord.stucks,
                  mistake_details: updatedMistakeDetails,
                  stuck_details: updatedStuckDetails,
                  error_details: updatedErrorDetails,
                  total_mistake: calculatedMistakesCount,
                  total_stuck: calculatedStucksCount,
                  total_mistakes: calculatedMistakesCount,
                  total_stucks: calculatedStucksCount,
                  sync_status: "SYNCED" as const,
                  sync_error: null,
                  last_sync_error_at: null,
                  is_edited: true,
                  is_local_edited: false,
                  edited_at: editedAt,
                };
                saveReportLocally(
                  mergedReport,
                  { skipGrace: true, syncStatus: "SYNCED" }
                );
                dailyProgressRepository.saveOptimistic(mergedReport, "UPDATE", `/reports/${mergedReport.server_id || mergedReport.id}/`, { skipOutbox: true }).catch(() => {});
                saveStatusStore.set("database", "Database Synced");
                window.dispatchEvent(
                  new CustomEvent("spr_report_saved", { detail: { source: "database", data: mergedReport } })
                );
              } else {
                saveStatusStore.set("local", "Saved (Local)");
              }
            })
            .catch((err: any) => {
              console.warn("[useReportForm] Background edit sync notice:", err?.message);
              saveStatusStore.set("local", "Saved (Local)");
            });
        }

        const savedSnapshot = JSON.stringify({
          studentName: realStudentName,
          selectedStudentId: studentNumericId,
          groupName: groupName || "",
          selectedSession: selectedSession.trim(),
          progressMode,
          bookTitle: bookTitle.trim(),
          lessonTitle: lessonTitle.trim(),
          selectedDate,
          juzPageData,
          mistakeData,
          stuckData,
          comment,
          savedReportId: updatedRecord.id,
          savedReportKey: repUniqueId,
          serverId: resolvedServerId,
          isGracePeriod: false,
        });
        if (historyStackRef.current.length > 0) {
          historyStackRef.current[historyStackRef.current.length - 1] = savedSnapshot;
        } else {
          historyStackRef.current.push(savedSnapshot);
        }
      } else {
        const localSavedReport = saveReportLocally({
          ...payload,
          total_page: calculatedTotalPages,
          totalPages: calculatedTotalPages,
          total_pages: calculatedTotalPages,
          portions: updatedPortions,
          mistake_details: updatedMistakeDetails,
          stuck_details: updatedStuckDetails,
          error_details: updatedErrorDetails,
          teacher: resolvedTeacherId,
          teacher_id: resolvedTeacherId,
          teacher_name: finalTeacherName,
          student: studentNumericId || realStudentName,
          studentId: studentNumericId,
          studentName: realStudentName,
          student_name: realStudentName,
          student_details: selectedStudent || undefined,
          rollNumber: studentRollNumber,
          roll_number: studentRollNumber,
          uniqId: studentUniqId,
          uniq_id: studentUniqId,
          className:
            selectedStudent?.student_class_name ||
            selectedStudent?.class_name ||
            (context?.classes?.find((c: any) => String(c.id) === String(context.classId))?.name) ||
            undefined,
          student_class_name:
            selectedStudent?.student_class_name ||
            selectedStudent?.class_name ||
            (context?.classes?.find((c: any) => String(c.id) === String(context.classId))?.name) ||
            undefined,
          sectionName:
            selectedStudent?.student_section_name ||
            selectedStudent?.section_name ||
            (context?.sections?.find((s: any) => String(s.id) === String(context.sectionId))?.section_name) ||
            groupName ||
            undefined,
          student_section_name:
            selectedStudent?.student_section_name ||
            selectedStudent?.section_name ||
            (context?.sections?.find((s: any) => String(s.id) === String(context.sectionId))?.section_name) ||
            groupName ||
            undefined,
          departmentCode: selectedStudent?.department_code || selectedStudent?.dept_code,
          groupName: groupName || (context?.sections?.find((s: any) => String(s.id) === String(context.sectionId))?.section_name) || "",
          progress_mode: progressMode,
          mode: progressMode,
          book_title: (bookTitle || "").trim(),
          curriculum_book_name: (bookTitle || "").trim(),
          book_name: (bookTitle || "").trim(),
          bookTitle: (bookTitle || "").trim(),
          lesson_title: (lessonTitle || "").trim(),
          lesson_covered: (lessonTitle || "").trim(),
          lessonTitle: (lessonTitle || "").trim(),
          lesson: (lessonTitle || "").trim(),
          subject_course: (bookTitle.trim() || groupName || ""),
          selectedSession: selectedSession.trim(),
          session_name: selectedSession.trim(),
          selectedDate,
          juz_and_pages: activePages,
          mistakes: cleanActiveMistakes,
          stucks: cleanActiveStucks,
          total_mistake: calculatedMistakesCount,
          total_stuck: calculatedStucksCount,
          total_mistakes: calculatedMistakesCount,
          total_stucks: calculatedStucksCount,
          totalMistakes: calculatedMistakesCount,
          totalStuck: calculatedStucksCount,
          juzPageData: activePages,
          bookPageData: progressMode === "BOOK" ? activePages : [],
          mistakeData: cleanActiveMistakes,
          bookMistakeData: progressMode === "BOOK" ? cleanActiveMistakes : [],
          stuckData: cleanActiveStucks,
          bookStuckData: progressMode === "BOOK" ? cleanActiveStucks : [],
        }, { skipGrace: true, syncStatus: "PENDING" });

        dailyProgressRepository.saveOptimistic(localSavedReport, "CREATE", "/reports/", { skipOutbox: true }).catch(() => {});
        savedResultReport = localSavedReport;
        showToast(`Report #${localSavedReport.report_unique_id} for "${realStudentName}" saved to Record!`, "success");
        saveStatusStore.set("local", "Saved (Local)");
        window.dispatchEvent(new CustomEvent("spr_report_saved", { detail: { source: "local", data: localSavedReport } }));

        // 2. Asynchronous Background Cloud Push (Non-blocking: "পরে ডাটাবেজে যাবে")
        if (isOnline() && (authStore.getAccessToken() || authStore.getRefreshToken())) {
          saveStatusStore.set("saving", "Syncing to Database...");
          commitReportToCloud(localSavedReport.id)
            .then((syncResult) => {
              if (syncResult && syncResult.success) {
                saveStatusStore.set("database", "Database Synced");
                window.dispatchEvent(
                  new CustomEvent("spr_report_saved", {
                    detail: { source: "database", data: syncResult.data },
                  })
                );
              } else {
                saveStatusStore.set("local", "Saved (Local)");
              }
            })
            .catch((err) => {
              console.warn("[useReportForm] Background cloud sync notice:", err?.message);
              saveStatusStore.set("local", "Saved (Local)");
            });
        }

        const savedSnapshot = JSON.stringify({
          studentName: realStudentName,
          selectedStudentId: studentNumericId,
          groupName: groupName || "",
          selectedSession: selectedSession.trim(),
          progressMode,
          bookTitle: bookTitle.trim(),
          lessonTitle: lessonTitle.trim(),
          selectedDate,
          juzPageData,
          mistakeData,
          stuckData,
          bookPageData,
          bookMistakeData,
          bookStuckData,
          comment,
          savedReportId: localSavedReport.id,
          savedReportKey: localSavedReport.report_unique_id,
          serverId: localSavedReport.server_id,
          isGracePeriod: false,
        });
        if (historyStackRef.current.length > 0) {
          historyStackRef.current[historyStackRef.current.length - 1] = savedSnapshot;
        } else {
          historyStackRef.current.push(savedSnapshot);
        }
      }

      const returnTab = isEditing ? editingReport?._returnToTab : null;
      if (!options?.keepFormOpen) {
        resetForm();
        if (returnTab) {
          setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent("spr_switch_classroom_tab", {
                detail: { tab: returnTab, date: selectedDate },
              })
            );
          }, 120);
        } else {
          // Auto-focus student input so teacher can immediately type the next student's name
          setTimeout(() => {
            const el = document.getElementById("daily-progress-student-input") as HTMLInputElement;
            el?.focus();
            el?.select?.();
          }, 60);
        }
      }

      return {
        success: true,
        savedReport: savedResultReport,
      };
    } catch (err: any) {
      console.error("[useReportForm] Failed to save record:", err);
      showToast(
        err?.message ? `Failed to save report: ${err.message}` : "Failed to save report locally.",
        "error"
      );
      return {
        success: false,
        error: err?.message || "Failed to save report",
      };
    } finally {
      setIsSaving(false);
    }
  };

  const handleJuzPageRefresh = () => {
    setJuzPageData([
      {
        id: crypto.randomUUID(),
        juz: "",
        juzInputId: `juz-input-${crypto.randomUUID()}`,
        ranges: [{ id: crypto.randomUUID(), start: "", end: "" }],
      },
    ]);
    showToast(tDaily("juzPageResetToast", "Juz & Page section reset"), "info");
  };

  const handleBookPageReset = () => {
    setBookPageData([
      {
        id: crypto.randomUUID(),
        juz: "",
        ranges: [{ id: crypto.randomUUID(), start: "", end: "" }],
      },
    ]);
    showToast(tDaily("pageResetToast", "Page section reset"), "info");
  };

  const handleBookMistakeReset = () => {
    setBookMistakeData([
      { id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] },
    ]);
    showToast(tDaily("mistakesResetToast", "Mistakes section reset"), "info");
  };

  const handleBookStuckReset = () => {
    setBookStuckData([
      { id: crypto.randomUUID(), juz: "", page: "", ayahs: [{ id: crypto.randomUUID(), value: "" }] },
    ]);
    showToast(tDaily("stuckResetToast", "Stuck section reset"), "info");
  };

  return {
    selectedDate,
    setSelectedDate,
    studentName,
    setStudentName,
    selectedStudentId,
    setSelectedStudentId,
    groupName,
    setGroupName,
    selectedSession,
    setSelectedSession,
    selectedTeacherId,
    setSelectedTeacherId,
    selectedTeacherName,
    setSelectedTeacherName,
    defaultTeacherId,
    defaultTeacherName,
    progressMode,
    setProgressMode,
    bookTitle,
    setBookTitle,
    lessonTitle,
    setLessonTitle,
    juzPageData,
    setJuzPageData,
    mistakeData,
    setMistakeData,
    stuckData,
    setStuckData,
    bookPageData,
    setBookPageData,
    bookMistakeData,
    setBookMistakeData,
    bookStuckData,
    setBookStuckData,
    totalMistakes,
    totalStuck,
    comment,
    setComment,
    savedComments,
    setSavedComments,
    studentDatabase,
    sessionList,
    isLoading,
    isSaving,
    draftInfo,
    recoverDraft,
    discardDraft,
    dismissDraft,
    editingReport,
    cancelEditMode,
    handleSaveRecord,
    validateReportForm,
    resolveStudentFromInputs,
    handleJuzPageRefresh,
    handleBookPageReset,
    handleBookMistakeReset,
    handleBookStuckReset,
    handleUndo,
    handleRedo,
    canUndoDraft,
    canRedoDraft,
  };
}
