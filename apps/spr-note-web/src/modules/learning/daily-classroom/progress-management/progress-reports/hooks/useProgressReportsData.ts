import { useState, useEffect, useRef, useCallback } from "react";
import { fetchWithAuth } from "@/utils/authService";
import { useGlobalRefreshListener } from "@/hooks/useGlobalRefresh";
import { isOnline } from "@/utils/localStore";
import {
  triggerCloudSync,
  getIsCloudSyncInProgress,
  isReportUnsynced,
  getLocalReports,
  deleteReportFromSync,
  persistUnsyncedLocalReports,
} from "@/utils/sync";
import { formatDate } from "@/utils/reportGenerator";
import { getClassroomEffectiveTimezone, getSystemTimezone } from "@/constants/calendarConstants";
import { dailyProgressRepository, offlineDB } from "@/offline";
import { auth as authStore } from "@/utils/localStore";
import { ReportItem, SyncErrorItem } from "../types";
import { getMistakesCount, getStucksCount, getTotalPages, isReportEdited } from "../utils/studentMetaResolver";

const AUTO_SYNC_RETRY_INTERVAL_MS = 3 * 60 * 1000;
const MAX_AUTO_SYNC_RETRIES = 3;

export interface UseProgressReportsDataOptions {
  activeTenantId?: string | null;
  academicData: any;
  startDate?: string;
  endDate?: string;
  showToast: (msg: string, type?: "info" | "success" | "warning" | "error") => void;
}

/**
 * Canonical Deduplication Utility for Progress Reports
 * Guarantees zero duplicate entities across id, server_id, and report_unique_id aliases.
 */
export function deduplicateReports<T extends { id?: any; server_id?: any; report_unique_id?: any }>(reports: T[]): T[] {
  if (!Array.isArray(reports) || reports.length === 0) return [];
  const result: T[] = [];
  const seenKeys = new Set<string>();

  for (const r of reports) {
    if (!r) continue;
    const uniq = r.report_unique_id ? String(r.report_unique_id).trim().toLowerCase() : "";
    const srv = r.server_id !== undefined && r.server_id !== null ? String(r.server_id).trim().toLowerCase() : "";
    const idStr = r.id !== undefined && r.id !== null ? String(r.id).trim().toLowerCase() : "";

    const isSeen =
      (uniq && seenKeys.has(uniq)) ||
      (srv && (seenKeys.has(`srv_${srv}`) || seenKeys.has(srv))) ||
      (idStr && (seenKeys.has(`id_${idStr}`) || seenKeys.has(idStr)));

    if (!isSeen) {
      if (uniq) seenKeys.add(uniq);
      if (srv) {
        seenKeys.add(`srv_${srv}`);
        seenKeys.add(srv);
      }
      if (idStr) {
        seenKeys.add(`id_${idStr}`);
        seenKeys.add(idStr);
      }
      result.push(r);
    }
  }

  return result;
}

export function useProgressReportsData({
  activeTenantId,
  academicData,
  startDate = "",
  endDate = "",
  showToast,
}: UseProgressReportsDataOptions) {
  const [reportsList, setReportsList] = useState<ReportItem[]>([]);
  const [reportToDelete, setReportToDelete] = useState<ReportItem | ReportItem[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [offline, setOffline] = useState(!isOnline());
  const [loading, setLoading] = useState(false);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [isBackgroundSyncing, setIsBackgroundSyncing] = useState<boolean>(() =>
    getIsCloudSyncInProgress()
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncErrors, setSyncErrors] = useState<SyncErrorItem[] | null>(null);

  const isSyncing = isManualSyncing || isBackgroundSyncing;

  const recentlyDeletedIdsRef = useRef<Set<string>>(new Set());
  const reportsListRef = useRef<ReportItem[]>([]);
  const autoRetryCountRef = useRef<number>(0);
  const autoRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadSeqRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastScopeKeyRef = useRef<string>("");

  useEffect(() => {
    reportsListRef.current = reportsList;
  }, [reportsList]);

  useEffect(() => {
    const handleSyncState = (e: any) => {
      const next =
        e?.detail?.isSyncing !== undefined
          ? Boolean(e.detail.isSyncing)
          : getIsCloudSyncInProgress();
      setIsBackgroundSyncing(next || getIsCloudSyncInProgress());
    };
    window.addEventListener("spr_sync_state_changed", handleSyncState);
    return () => {
      window.removeEventListener("spr_sync_state_changed", handleSyncState);
    };
  }, []);

  // Normalize a single raw report object into strict typed contract
  const normalizeReport = useCallback(
    (rep: any): ReportItem => {
      const classroomTz = getClassroomEffectiveTimezone() || getSystemTimezone() || "UTC";

      // 1. Report Date (Recitation Date)
      const rawReportDate = rep.report_date || rep.date || rep.selectedDate || "";
      let formattedReportDate = "—";
      let isoDateOnly = "";

      if (rawReportDate) {
        const trimmedRaw = typeof rawReportDate === "string" ? rawReportDate.trim() : "";
        const isPureDateStr = Boolean(trimmedRaw && /^\d{4}-\d{2}-\d{2}$/.test(trimmedRaw));

        if (typeof rawReportDate === "string") {
          const cleanStr = rawReportDate.replace(" ", "T");
          isoDateOnly = cleanStr.split("T")[0];
        }
        try {
          if (isPureDateStr) {
            // Preserve pure calendar dates without UTC-midnight backward shifts
            formattedReportDate = formatDate(trimmedRaw, undefined, classroomTz);
          } else {
            const dateToParse =
              typeof rawReportDate === "string" && rawReportDate.includes(" ")
                ? rawReportDate.replace(" ", "T")
                : rawReportDate;
            const d = new Date(dateToParse);
            if (!isNaN(d.getTime())) {
              formattedReportDate = formatDate(d, undefined, classroomTz);
              if (!isoDateOnly) {
                isoDateOnly = d.toISOString().split("T")[0];
              }
            } else {
              formattedReportDate = formatDate(rawReportDate, undefined, classroomTz);
            }
          }
        } catch {
          formattedReportDate = String(rawReportDate);
        }
      }

      // 2. Generated Date / Created At
      const rawGenerateDate =
        rep.created_at ||
        rep.client_created_at ||
        rep.updated_at ||
        rep.client_updated_at ||
        rep.generate_date ||
        rep.date_time ||
        rawReportDate;
      let formattedGenerateDate = "—";
      let formattedGenerateTime = "";

      if (rawGenerateDate) {
        try {
          let gd = new Date(rawGenerateDate);
          if (isNaN(gd.getTime()) && typeof rawGenerateDate === "string") {
            gd = new Date(rawGenerateDate.replace(" ", "T"));
          }
          if (!isNaN(gd.getTime())) {
            formattedGenerateDate = formatDate(gd, undefined, classroomTz);

            // Timezone-Aware: Format time strictly using the configured classroom timezone
            const hasTimeComponent =
              typeof rawGenerateDate !== "string" ||
              rawGenerateDate.includes("T") ||
              rawGenerateDate.includes(":") ||
              !/^\d{4}-\d{2}-\d{2}$/.test(rawGenerateDate.trim());

            if (hasTimeComponent) {
              try {
                formattedGenerateTime = gd.toLocaleTimeString("en-US", {
                  timeZone: classroomTz,
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                });
              } catch {
                formattedGenerateTime = gd.toLocaleTimeString("en-US", {
                  timeZone: getSystemTimezone() || "UTC",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                });
              }
            }
          } else {
            formattedGenerateDate = String(rawGenerateDate).split(" ")[0];
          }
        } catch {
          formattedGenerateDate = String(rawGenerateDate);
        }
      }

      // Fallback: If no timestamp-derived time, fallback to provided formattedTime or time property
      if (!formattedGenerateTime) {
        if (typeof rep.formattedTime === "string" && rep.formattedTime.trim() && rep.formattedTime.trim() !== "12:00 AM") {
          formattedGenerateTime = rep.formattedTime.trim();
        } else if (typeof rep.time === "string" && rep.time.trim() && rep.time.trim() !== "12:00 AM") {
          formattedGenerateTime = rep.time.trim();
        } else if (typeof rep.formattedTime === "string" && rep.formattedTime.trim()) {
          formattedGenerateTime = rep.formattedTime.trim();
        } else {
          const sourceStr = String(rawGenerateDate || rawReportDate || rep.date || "");
          const timeMatch = sourceStr.match(/(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)/i);
          if (timeMatch && timeMatch[1] !== "12:00:00 AM" && timeMatch[1] !== "12:00 AM") {
            formattedGenerateTime = timeMatch[1];
          }
        }
      }

      // 3. Calculated Total Pages (Authoritative Single Source of Truth)
      const totalPagesValue = getTotalPages(rep);

      const hasEditedFlag = isReportEdited(rep);
      const editedAtTime = hasEditedFlag ? (rep.edited_at || rep.edit_time || null) : null;

      // Mistakes & Stucks Count (Authoritative Single Source of Truth)
      const mistakesCount = getMistakesCount(rep);
      const stucksCount = getStucksCount(rep);

      // 4. Academic Metadata & Hierarchy extraction
      const rawStudentId =
        typeof rep.student === "object"
          ? rep.student?.id || rep.student?.uniq_id
          : rep.student || rep.student_id || rep.studentId;
      const rawStudentName = (
        rep.student_name ||
        rep.studentName ||
        rep.student_details?.name_en ||
        rep.student_details?.name ||
        (typeof rep.student === "object" ? rep.student?.name || rep.student?.name_en : null) ||
        (typeof rep.student === "string" && isNaN(Number(rep.student)) ? rep.student : null) ||
        ""
      ).trim();

      const matchedStudent = (academicData?.students || []).find((s: any) => {
        if (rawStudentId && !isNaN(Number(rawStudentId)) && Number(s.id) === Number(rawStudentId)) {
          return true;
        }
        if (
          rawStudentId &&
          (String(s.id) === String(rawStudentId) ||
            String(s.uniq_id) === String(rawStudentId) ||
            String(s.unique_id) === String(rawStudentId))
        ) {
          return true;
        }
        if (rawStudentName) {
          const sNameEn = (s.name_en || "").trim().toLowerCase();
          const sName = (s.name || "").trim().toLowerCase();
          const sBn = (s.bangla_name || "").trim().toLowerCase();
          const sLabel = (s.label || "").trim().toLowerCase();
          const target = rawStudentName.toLowerCase();
          return sNameEn === target || sName === target || sBn === target || sLabel === target;
        }
        return false;
      });

      const studentDetails =
        rep.student_details ||
        matchedStudent ||
        (typeof rep.student === "object" ? rep.student : null);

      const isNumericName = Boolean(rawStudentName && /^\d+$/.test(rawStudentName.trim()));
      const realStudentName =
        studentDetails?.name_en ||
        studentDetails?.name ||
        matchedStudent?.name_en ||
        matchedStudent?.name;

      const resolvedStudentName =
        isNumericName && realStudentName
          ? realStudentName
          : rawStudentName || realStudentName || "Unnamed Student";

      const studentRollNumber = String(
        studentDetails?.roll_number ??
          studentDetails?.roll ??
          rep.rollNumber ??
          rep.roll_number ??
          rep.roll ??
          matchedStudent?.roll_number ??
          matchedStudent?.roll ??
          ""
      ).trim();

      const studentUniqId = String(
        studentDetails?.uniq_id ||
          studentDetails?.unique_id ||
          studentDetails?.student_id_card_number ||
          rep.uniqId ||
          rep.unique_id ||
          rep.student_uniq_id ||
          matchedStudent?.uniq_id ||
          matchedStudent?.unique_id ||
          matchedStudent?.student_id_card_number ||
          (rep.studentId && !String(rep.studentId).startsWith("stu_") ? String(rep.studentId) : "") ||
          ""
      ).trim();

      // Report's own historical placement snapshot takes strict priority over current student profile
      let studentClassId = String(
        rep.class_id ||
          rep.classId ||
          rep.student_class_id ||
          studentDetails?.student_class?.id ||
          studentDetails?.student_class ||
          studentDetails?.class_id ||
          matchedStudent?.student_class?.id ||
          matchedStudent?.student_class ||
          matchedStudent?.class_id ||
          ""
      );
      let studentClassName = String(
        rep.class_name ||
          rep.student_class_name ||
          rep.className ||
          studentDetails?.student_class_name ||
          studentDetails?.class_name ||
          matchedStudent?.student_class_name ||
          matchedStudent?.class_name ||
          ""
      );

      const foundClass = (academicData?.classes || []).find(
        (c: any) =>
          (studentClassId && String(c.id) === String(studentClassId)) ||
          (studentClassName && c.name && c.name.toLowerCase() === studentClassName.toLowerCase())
      );
      if (foundClass) {
        if (!studentClassName && foundClass.name) studentClassName = foundClass.name;
        if (!studentClassId && foundClass.id) studentClassId = String(foundClass.id);
      }

      let studentSectionId = String(
        rep.section_id ||
          rep.sectionId ||
          rep.student_section_id ||
          studentDetails?.section?.id ||
          studentDetails?.section ||
          studentDetails?.student_section_id ||
          studentDetails?.section_id ||
          matchedStudent?.section?.id ||
          matchedStudent?.section ||
          matchedStudent?.student_section ||
          ""
      );
      let studentSectionName = String(
        rep.section_name ||
          rep.student_section_name ||
          rep.sectionName ||
          studentDetails?.student_section_name ||
          studentDetails?.section_name ||
          matchedStudent?.student_section_name ||
          matchedStudent?.section_name ||
          ""
      );

      const foundSection = (academicData?.sections || []).find(
        (s: any) =>
          (studentSectionId && String(s.id) === String(studentSectionId)) ||
          (studentSectionName &&
            (s.section_name || s.name) &&
            (s.section_name || s.name).toLowerCase() === studentSectionName.toLowerCase())
      );
      if (foundSection) {
        if (!studentSectionName)
          studentSectionName = foundSection.section_name || foundSection.name || "";
        if (!studentSectionId && foundSection.id) studentSectionId = String(foundSection.id);
      }

      let studentDepartmentId = String(
        rep.department_id ||
          rep.departmentId ||
          studentDetails?.department?.id ||
          studentDetails?.department ||
          studentDetails?.department_id ||
          matchedStudent?.department?.id ||
          matchedStudent?.department ||
          foundClass?.department?.id ||
          foundClass?.department_id ||
          (typeof foundClass?.department === "string" || typeof foundClass?.department === "number"
            ? foundClass.department
            : "") ||
          ""
      );

      let studentDepartmentCode = String(
        rep.department_code ||
          rep.departmentCode ||
          rep.dept_code ||
          studentDetails?.department?.code ||
          studentDetails?.department_code ||
          studentDetails?.dept_code ||
          matchedStudent?.department?.code ||
          matchedStudent?.department_code ||
          foundClass?.department?.code ||
          foundClass?.department_code ||
          ""
      );

      let studentDepartmentName = String(
        rep.department_name ||
          rep.departmentName ||
          studentDetails?.department_name ||
          studentDetails?.department?.name ||
          matchedStudent?.department_name ||
          matchedStudent?.department?.name ||
          foundClass?.department?.name ||
          foundClass?.department_name ||
          ""
      );

      let resolvedDeptCode = studentDepartmentCode;
      const foundDept = (academicData?.departments || []).find(
        (d: any) =>
          (studentDepartmentId && String(d.id) === String(studentDepartmentId)) ||
          (studentDepartmentName &&
            d.name &&
            d.name.toLowerCase() === studentDepartmentName.toLowerCase()) ||
          (studentDepartmentCode && d.code && d.code.toLowerCase() === studentDepartmentCode.toLowerCase())
      );
      if (foundDept) {
        if (!resolvedDeptCode && foundDept.code) resolvedDeptCode = foundDept.code;
        if (!studentDepartmentName && foundDept.name) studentDepartmentName = foundDept.name;
        if (!studentDepartmentId && foundDept.id) studentDepartmentId = String(foundDept.id);
      }

      if (!resolvedDeptCode && studentDepartmentName) {
        const words = studentDepartmentName.trim().split(/\s+/);
        resolvedDeptCode =
          words.length === 1
            ? words[0].slice(0, 4).toUpperCase()
            : words.map((w: string) => w.charAt(0)).join("").toUpperCase();
      }

      const groupName =
        rep.student_group ||
        rep.subject_course ||
        studentDetails?.group_name ||
        (typeof rep.student === "object" ? rep.student?.group_name || rep.student?.group : null) ||
        studentSectionName ||
        studentClassName ||
        "";

      const hasNumericId =
        (typeof rep.id === "number" && !isNaN(rep.id)) ||
        (typeof rep.id === "string" && /^\d+$/.test(rep.id.trim()) && !rep.id.includes("-"));
      const serverId = rep.server_id || (hasNumericId ? Number(rep.id) : undefined);
      const syncStatus = rep.sync_status || (hasNumericId ? "SYNCED" : "PENDING");

      // 5. Authoritative Teacher Resolution (Guaranteed to NEVER be empty or "—")
      let resolvedTeacherName = "";

      // 5a. Direct teacher_name string
      if (typeof rep.teacher_name === "string" && rep.teacher_name.trim() && rep.teacher_name.trim() !== "—") {
        resolvedTeacherName = rep.teacher_name.trim();
      }

      // 5b. Direct teacher string (if not numeric ID)
      if (!resolvedTeacherName && typeof rep.teacher === "string" && isNaN(Number(rep.teacher)) && rep.teacher.trim() && rep.teacher.trim() !== "—") {
        resolvedTeacherName = rep.teacher.trim();
      }

      // 5c. Object rep.teacher
      if (!resolvedTeacherName && typeof rep.teacher === "object" && rep.teacher) {
        resolvedTeacherName = rep.teacher.name || rep.teacher.name_en || rep.teacher.full_name || rep.teacher.user_name || "";
      }

      // 5d. Match by teacher_id / numeric teacher / created_by from academicData staff or teachers list
      const rawTeacherId =
        rep.teacher_id ||
        (typeof rep.teacher === "number" || (typeof rep.teacher === "string" && /^\d+$/.test(rep.teacher.trim()))
          ? Number(rep.teacher)
          : null);
      const rawCreatorId =
        typeof rep.created_by === "object"
          ? rep.created_by?.id || rep.created_by?.pk
          : (rep.created_by && !isNaN(Number(rep.created_by)) ? Number(rep.created_by) : null);

      const staffList = (academicData?.staff || academicData?.teachers || []) as any[];
      let matchedStaff = null;
      if (rawTeacherId) {
        matchedStaff = staffList.find(
          (s: any) =>
            String(s.id) === String(rawTeacherId) ||
            String(s.user) === String(rawTeacherId) ||
            String(s.user_id) === String(rawTeacherId) ||
            String(s.employee_id) === String(rawTeacherId)
        );
      }
      if (!matchedStaff && rawCreatorId) {
        matchedStaff = staffList.find(
          (s: any) =>
            String(s.id) === String(rawCreatorId) ||
            String(s.user) === String(rawCreatorId) ||
            String(s.user_id) === String(rawCreatorId)
        );
      }
      if (!matchedStaff && resolvedTeacherName && resolvedTeacherName !== "Staff Teacher") {
        const lowerName = resolvedTeacherName.toLowerCase().trim();
        matchedStaff = staffList.find((s: any) => {
          const sName = (s.name || s.name_en || s.user_name || s.full_name || "").toLowerCase().trim();
          return sName && (sName === lowerName || sName.includes(lowerName) || lowerName.includes(sName));
        });
      }

      if (matchedStaff) {
        if (!resolvedTeacherName || resolvedTeacherName === "Staff Teacher") {
          resolvedTeacherName =
            matchedStaff.name ||
            matchedStaff.name_en ||
            matchedStaff.user_name ||
            matchedStaff.full_name ||
            "";
        }
      }

      // 5e. Match by report creator (created_by)
      if (!resolvedTeacherName && rep.created_by) {
        if (typeof rep.created_by === "object") {
          resolvedTeacherName =
            rep.created_by.name ||
            rep.created_by.full_name ||
            rep.created_by.first_name ||
            rep.created_by.username ||
            "";
        }
      }

      // 5f. Match by student's class / section teacher if assigned
      if (!resolvedTeacherName && matchedStudent) {
        if (matchedStudent.class_teacher_name) {
          resolvedTeacherName = matchedStudent.class_teacher_name;
        }
      }

      // 5g. Automatically pick the currently logged-in user / teacher
      if (!resolvedTeacherName) {
        try {
          const currentUser = authStore.getUser?.() || authStore.getUserProfile?.() || null;
          if (currentUser) {
            resolvedTeacherName =
              currentUser.name ||
              currentUser.full_name ||
              (currentUser.first_name || currentUser.last_name ? [currentUser.first_name, currentUser.last_name].filter(Boolean).join(" ") : "") ||
              currentUser.user_name ||
              currentUser.username ||
              "";
          }
        } catch {
          // fallback gracefully
        }
      }

      // 5h. Guaranteed fallback
      if (!resolvedTeacherName || resolvedTeacherName === "—") {
        resolvedTeacherName = "Staff Teacher";
      }

      const canonicalTeacherId = String(
        matchedStaff?.user ||
        matchedStaff?.user_id ||
        matchedStaff?.id ||
        rawTeacherId ||
        rawCreatorId ||
        ""
      );
      const canonicalStaffId = String(matchedStaff?.id || "");
      const canonicalUserId = String(matchedStaff?.user || matchedStaff?.user_id || rawCreatorId || "");
      const canonicalCreatedById = String(rawCreatorId || (typeof rep.created_by === "object" ? rep.created_by?.id : rep.created_by || "") || "");

      return {
        ...rep,
        server_id: serverId,
        sync_status: syncStatus,
        student_name: resolvedStudentName,
        student_group: groupName,
        session_name: rep.session_name || rep.session || "General Session",
        comment: rep.comment || "",
        formattedDate: formattedReportDate,
        formattedTime: formattedGenerateTime,
        formattedReportDate,
        formattedGenerateDate,
        formattedGenerateTime,
        isoDateOnly,
        is_edited: hasEditedFlag,
        edited_at: editedAtTime,
        totalPages: totalPagesValue,
        mistakesCount,
        stucksCount,
        total_mistake: mistakesCount,
        total_stuck: stucksCount,
        total_mistakes: mistakesCount,
        total_stucks: stucksCount,
        classId: studentClassId,
        className: studentClassName,
        sectionId: studentSectionId,
        sectionName: studentSectionName,
        departmentId: studentDepartmentId,
        departmentName: studentDepartmentName,
        departmentCode: resolvedDeptCode,
        rollNumber: studentRollNumber,
        uniqId: studentUniqId,
        progress_mode: rep.progress_mode || rep.mode || (rep.book_title || rep.lesson_title ? "BOOK" : "QURAN"),
        mode: rep.progress_mode || rep.mode || (rep.book_title || rep.lesson_title ? "BOOK" : "QURAN"),
        book_title: rep.book_title || rep.curriculum_book_name || rep.book_name || "",
        curriculum_book_name: rep.curriculum_book_name || rep.book_title || rep.book_name || "",
        book_name: rep.book_name || rep.book_title || rep.curriculum_book_name || "",
        lesson_title: rep.lesson_title || rep.lesson_covered || "",
        lesson_covered: rep.lesson_covered || rep.lesson_title || "",
        mistakes: rep.mistakes || rep.mistake_details || (Array.isArray(rep.error_details) ? rep.error_details.filter((e: any) => e.type === "Mistake") : []),
        stucks: rep.stucks || rep.stuck_details || (Array.isArray(rep.error_details) ? rep.error_details.filter((e: any) => e.type === "Stuck") : []),
        mistake_details: rep.mistake_details || rep.mistakes || (Array.isArray(rep.error_details) ? rep.error_details.filter((e: any) => e.type === "Mistake") : []),
        stuck_details: rep.stuck_details || rep.stucks || (Array.isArray(rep.error_details) ? rep.error_details.filter((e: any) => e.type === "Stuck") : []),
        error_details: rep.error_details || [],
        teacher: resolvedTeacherName,
        teacher_id: canonicalTeacherId,
        teacher_name: resolvedTeacherName,
        teacher_user_id: canonicalUserId,
        teacher_staff_id: canonicalStaffId,
        created_by_id: canonicalCreatedById,
      };
    },
    [academicData?.students, academicData?.classes, academicData?.sections, academicData?.departments, academicData?.staff, academicData?.teachers]
  );

  const normalizeReportRef = useRef(normalizeReport);
  normalizeReportRef.current = normalizeReport;

  // Re-normalize existing in-memory reports silently when academic hierarchy hydrates
  // without triggering redundant IndexedDB or network fetches
  useEffect(() => {
    setReportsList((prev) => (prev.length > 0 ? prev.map(normalizeReport) : prev));
  }, [normalizeReport]);

  // Load Reports from IndexedDB / LocalStorage & API with monotonic request guard
  const loadReports = useCallback(
    async (isSilent = false) => {
      const seq = ++loadSeqRef.current;
      if (abortControllerRef.current) {
        try {
          abortControllerRef.current.abort();
        } catch {}
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const { signal } = controller;

      const scopeKey = `${activeTenantId || "ALL"}|${startDate || ""}|${endDate || ""}`;
      const isScopeChange = lastScopeKeyRef.current !== scopeKey;
      lastScopeKeyRef.current = scopeKey;

      let localReps: any[] = [];
      const canonicalLocalReports = new Map<string, any>();
      const localLookupIndex = new Map<string, any>();

      const ingestLocal = (list: any[]) => {
        if (!Array.isArray(list)) return;
        list.forEach((r) => {
          if (!r) return;
          const uniqKey = r.report_unique_id ? String(r.report_unique_id).trim() : "";
          const idKey = r.id !== undefined && r.id !== null ? String(r.id).trim() : "";
          const serverKey = r.server_id ? String(r.server_id).trim() : "";

          const canonicalKey = uniqKey || (serverKey ? `srv_${serverKey}` : (idKey ? `id_${idKey}` : ""));
          if (!canonicalKey) return;

          const lowerKeys = [uniqKey.toLowerCase(), idKey.toLowerCase(), serverKey.toLowerCase()].filter(Boolean);
          if (lowerKeys.some((k) => recentlyDeletedIdsRef.current.has(k))) {
            return;
          }

          const existing =
            canonicalLocalReports.get(canonicalKey) ||
            (uniqKey ? localLookupIndex.get(uniqKey.toLowerCase()) : null) ||
            (serverKey ? localLookupIndex.get(`srv_${serverKey.toLowerCase()}`) : null) ||
            (idKey ? localLookupIndex.get(`id_${idKey.toLowerCase()}`) : null);

          let itemToStore = r;
          if (!existing) {
            itemToStore = r;
          } else {
            const existingHasServer = !isNaN(Number(existing.id)) || Boolean(existing.server_id);
            const currentHasServer = !isNaN(Number(r.id)) || Boolean(r.server_id);
            const existingTime = new Date(existing.updated_at || existing.client_updated_at || 0).getTime();
            const currentTime = new Date(r.updated_at || r.client_updated_at || 0).getTime();

            // If existing has uncommitted local edits, protect them from being overwritten by stale cache
            if (existing.is_local_edited && !r.is_local_edited && currentTime <= existingTime) {
              itemToStore = { ...r, ...existing };
            } else if ((!existingHasServer && currentHasServer) || currentTime > existingTime) {
              itemToStore = { ...existing, ...r };
            } else {
              itemToStore = { ...r, ...existing };
            }
          }

          // Canonical entity stored once
          canonicalLocalReports.set(canonicalKey, itemToStore);

          // Fast multi-key lookup index without duplicating entity values
          if (uniqKey) {
            localLookupIndex.set(uniqKey, itemToStore);
            localLookupIndex.set(uniqKey.toLowerCase(), itemToStore);
            localLookupIndex.set(uniqKey.toUpperCase(), itemToStore);
          }
          if (idKey) {
            localLookupIndex.set(idKey, itemToStore);
            localLookupIndex.set(idKey.toLowerCase(), itemToStore);
            localLookupIndex.set(`id_${idKey.toLowerCase()}`, itemToStore);
            localLookupIndex.set(`srv_${idKey}`, itemToStore);
          }
          if (serverKey) {
            localLookupIndex.set(serverKey, itemToStore);
            localLookupIndex.set(serverKey.toLowerCase(), itemToStore);
            localLookupIndex.set(`srv_${serverKey.toLowerCase()}`, itemToStore);
            localLookupIndex.set(`srv_${serverKey}`, itemToStore);
          }
        });
      };

      const filterCachedByActiveRange = (items: any[]): any[] => {
        if (!startDate && !endDate) return items;
        return items.filter((item) => {
          // Always keep pending/unsynced records visible regardless of date filter so sync badge stays accurate
          if (isReportUnsynced(item)) return true;
          const iso = item.isoDateOnly || (typeof item.date === "string" ? item.date.split("T")[0].split(" ")[0] : "") || (typeof item.report_date === "string" ? item.report_date.split("T")[0].split(" ")[0] : "");
          if (!iso) return true;
          if (startDate && iso < startDate) return false;
          if (endDate && iso > endDate) return false;
          return true;
        });
      };

      // 1. Ingest synchronous localStorage cache + asynchronous IndexedDB cache as ONE merged pass
      //    so UI never flickers down to 1 unsynced row before IndexedDB finishes resolving.
      try {
        ingestLocal(getLocalReports(activeTenantId));
      } catch {}

      try {
        const scopedTenant = activeTenantId && activeTenantId !== "ALL" ? activeTenantId : "default";
        const idbReps = await dailyProgressRepository.list(undefined, { tenantId: scopedTenant });
        if (seq !== loadSeqRef.current || signal.aborted) return;
        ingestLocal(idbReps);
      } catch (err) {
        console.warn("[useProgressReportsData] IndexedDB cache read warning:", err);
      }

      if (seq !== loadSeqRef.current || signal.aborted) return;

      localReps = deduplicateReports(filterCachedByActiveRange(Array.from(canonicalLocalReports.values())));
      const shouldPaintCachePreview =
        localReps.length > 0 &&
        ((!isSilent && (reportsListRef.current.length === 0 || isScopeChange)) || !isOnline());

      if (shouldPaintCachePreview) {
        setReportsList(localReps.map((r) => normalizeReportRef.current(r)));
        setLoading(false); // Cache hit! Zero loading delay
      }

      // 2. Only show loading if cache is completely empty and no reports on screen
      if (!isSilent && localReps.length === 0 && reportsListRef.current.length === 0) {
        setLoading(true);
      }

      if (!isOnline()) {
        if (localReps.length === 0 && isScopeChange) {
          setReportsList([]);
        }
        setLoading(false);
        return;
      }

      try {
        const queryParams = new URLSearchParams();
        queryParams.set("page_size", "500");
        if (startDate) queryParams.set("start_date", startDate);
        if (endDate) queryParams.set("end_date", endDate);
        if (activeTenantId && activeTenantId !== "ALL") {
          queryParams.set("institution", String(activeTenantId));
        }
        const qs = queryParams.toString();

        const endpoints = [
          `/api/v1/reports/?${qs}`,
          `/api/reports/?${qs}`,
          `/reports/?${qs}`,
        ];
        let res: Response | null = null;
        for (const ep of endpoints) {
          if (seq !== loadSeqRef.current || signal.aborted) return;
          try {
            const attempt = await fetchWithAuth(ep, { signal });
            if (attempt && attempt.ok) {
              res = attempt;
              break;
            }
          } catch (fetchErr: any) {
            if (fetchErr?.name === "AbortError" || signal.aborted) return;
          }
        }

        if (seq !== loadSeqRef.current || signal.aborted) return;

        if (res && res.ok) {
          const raw = await res.json();
          if (seq !== loadSeqRef.current || signal.aborted) return;

          const extractItems = (payload: any): any[] =>
            Array.isArray(payload) ? payload : payload?.results || payload?.data || [];

          const extractRelativeNextPath = (nextUrl: unknown): string | null => {
            if (!nextUrl || typeof nextUrl !== "string") return null;
            const trimmed = nextUrl.trim();
            if (!trimmed) return null;
            if (trimmed.startsWith("/")) return trimmed;
            try {
              const parsed = new URL(trimmed);
              return `${parsed.pathname}${parsed.search}`;
            } catch {
              return null;
            }
          };

          const rawData: any[] = [...extractItems(raw)];
          const seenPagePaths = new Set<string>();
          let nextPath = extractRelativeNextPath(raw?.next);
          let pageCount = 1;
          const MAX_REPORT_PAGES = !startDate && !endDate ? 50 : 20;

          while (nextPath && !seenPagePaths.has(nextPath) && pageCount < MAX_REPORT_PAGES) {
            if (seq !== loadSeqRef.current || signal.aborted) return;
            seenPagePaths.add(nextPath);
            pageCount += 1;
            try {
              const nextRes = await fetchWithAuth(nextPath, { signal });
              if (seq !== loadSeqRef.current || signal.aborted) return;
              if (!nextRes || !nextRes.ok) break;
              const nextPayload = await nextRes.json();
              const pageItems = extractItems(nextPayload);
              if (pageItems.length === 0) break;
              rawData.push(...pageItems);
              nextPath = extractRelativeNextPath(nextPayload?.next);
            } catch (pageErr: any) {
              if (pageErr?.name === "AbortError" || signal.aborted) return;
              break;
            }
          }

          if (seq !== loadSeqRef.current || signal.aborted) return;

          const apiReports = rawData
            .filter((r: any) => {
              const k1 = String(r.id || "").toLowerCase();
              const k2 = String(r.server_id || "").toLowerCase();
              const k3 = String(r.report_unique_id || "").toLowerCase();
              return (
                !recentlyDeletedIdsRef.current.has(k1) &&
                (!k2 || !recentlyDeletedIdsRef.current.has(k2)) &&
                (!k3 || !recentlyDeletedIdsRef.current.has(k3))
              );
            })
            .map((r: any) => normalizeReportRef.current(r));

          const apiDbIds = new Set<string>();
          const apiUniqueIds = new Set<string>();
          apiReports.forEach((r: ReportItem) => {
            if (r.id !== undefined && r.id !== null) apiDbIds.add(String(r.id));
            if (r.server_id !== undefined && r.server_id !== null) apiDbIds.add(String(r.server_id));
            if (r.report_unique_id) apiUniqueIds.add(String(r.report_unique_id));
          });

          const getLocalMatch = (apiRep: ReportItem) => {
            const uniq = apiRep.report_unique_id ? String(apiRep.report_unique_id).trim() : "";
            const srv = apiRep.server_id ? String(apiRep.server_id).trim() : "";
            const idStr = apiRep.id !== undefined && apiRep.id !== null ? String(apiRep.id).trim() : "";
            return (
              (uniq && (localLookupIndex.get(uniq) || localLookupIndex.get(uniq.toLowerCase()))) ||
              (srv && (localLookupIndex.get(`srv_${srv}`) || localLookupIndex.get(srv) || localLookupIndex.get(`srv_${srv.toLowerCase()}`))) ||
              (idStr && (localLookupIndex.get(`srv_${idStr}`) || localLookupIndex.get(idStr) || localLookupIndex.get(`id_${idStr.toLowerCase()}`))) ||
              null
            );
          };

          const merged = apiReports.map((apiRep: ReportItem) => {
            const localMatch = getLocalMatch(apiRep);

            if (localMatch) {
              const isLocalUnsynced = isReportUnsynced(localMatch);
              const localUpdated = localMatch.client_updated_at ? new Date(localMatch.client_updated_at).getTime() : 0;
              const serverUpdated = apiRep.updated_at || apiRep.created_at ? new Date(apiRep.updated_at || apiRep.created_at).getTime() : 0;

              // Only true uncommitted local edits or newly edited records not yet synced override server state
              const isEditedLocal = Boolean(localMatch.is_local_edited);
              const hasActiveUnsyncedOverride = isEditedLocal || (isLocalUnsynced && localUpdated > serverUpdated + 2000);

              if (hasActiveUnsyncedOverride) {
                return {
                  ...apiRep,
                  ...localMatch,
                  id: apiRep.id || localMatch.id,
                  server_id: apiRep.id || localMatch.server_id,
                  report_unique_id: apiRep.report_unique_id || localMatch.report_unique_id,
                  // Server placement snapshot is authoritative for synced records
                  classId: apiRep.classId || localMatch.classId,
                  className: apiRep.className || localMatch.className,
                  sectionId: apiRep.sectionId || localMatch.sectionId,
                  sectionName: apiRep.sectionName || localMatch.sectionName,
                  departmentId: apiRep.departmentId || localMatch.departmentId,
                  departmentName: apiRep.departmentName || localMatch.departmentName,
                  departmentCode: apiRep.departmentCode || localMatch.departmentCode,
                  totalPages: localMatch.totalPages !== undefined ? localMatch.totalPages : apiRep.totalPages,
                  total_page: localMatch.total_page !== undefined ? localMatch.total_page : apiRep.total_page,
                  juz_and_pages: localMatch.juz_and_pages || apiRep.juz_and_pages,
                  portions: (localMatch.portions && localMatch.portions.length > 0) ? localMatch.portions : apiRep.portions,
                  mistakes: localMatch.mistakes !== undefined ? localMatch.mistakes : apiRep.mistakes,
                  stucks: localMatch.stucks !== undefined ? localMatch.stucks : apiRep.stucks,
                  mistake_details: localMatch.mistake_details !== undefined ? localMatch.mistake_details : apiRep.mistake_details,
                  stuck_details: localMatch.stuck_details !== undefined ? localMatch.stuck_details : apiRep.stuck_details,
                  error_details: localMatch.error_details !== undefined ? localMatch.error_details : apiRep.error_details,
                  is_edited: isEditedLocal ? true : isReportEdited(apiRep),
                  edited_at: isEditedLocal ? (localMatch.edited_at || localMatch.edit_time || null) : (isReportEdited(apiRep) ? (apiRep.edited_at || apiRep.edit_time || null) : null),
                  sync_status: isLocalUnsynced ? "PENDING" : "SYNCED",
                };
              }
              return {
                ...apiRep,
                sync_status: "SYNCED",
                sync_error: null,
                is_edited: isReportEdited(apiRep) || isEditedLocal,
                edited_at: (isEditedLocal ? localMatch.edited_at : (isReportEdited(apiRep) ? (apiRep.edited_at || apiRep.edit_time) : null)) || null,
              };
            }
            return {
              ...apiRep,
              sync_status: "SYNCED",
              sync_error: null,
            };
          });

          let pendingQueue = new Set<string>();
          try {
            pendingQueue = new Set(
              JSON.parse(localStorage.getItem("spr_reports_pending_queue") || "[]").map(String)
            );
          } catch {}

          const localOnly = localReps
            .filter((r) => {
              const rId = String(r.id || "");
              const rUniqId = String(r.report_unique_id || "");
              const rServerId = r.server_id ? String(r.server_id) : "";

              const existsOnServer =
                (rId && apiDbIds.has(rId)) ||
                (rUniqId && apiUniqueIds.has(rUniqId)) ||
                (rServerId && apiDbIds.has(rServerId));

              if (existsOnServer) return false;

              const isUnsynced =
                isReportUnsynced(r) ||
                pendingQueue.has(rId) ||
                pendingQueue.has(rUniqId) ||
                r.sync_status === "PENDING" ||
                r.sync_status === "GRACE_PERIOD";

              if (isUnsynced) return true;

              const hasNumericDbId = r.id && !isNaN(Number(r.id)) && !String(r.id).includes("-");
              if (hasNumericDbId) return false;

              return true;
            })
            .map((r) =>
              normalizeReportRef.current({
                ...r,
                sync_status: r.sync_status || "PENDING",
              })
            );

          const finalMerged = deduplicateReports([...merged, ...localOnly])
            .map((r) => normalizeReportRef.current(r))
            .sort((a: any, b: any) => {
            const tA = new Date(a.date || a.client_updated_at || a.created_at || 0).getTime();
            const tB = new Date(b.date || b.client_updated_at || b.created_at || 0).getTime();
            if (!isNaN(tA) && !isNaN(tB) && tA !== tB) return tB - tA;
            const idA = Number(a.server_id || a.id);
            const idB = Number(b.server_id || b.id);
            if (!isNaN(idA) && !isNaN(idB) && idA !== idB) return idB - idA;
            return 0;
          });
          if (seq !== loadSeqRef.current || signal.aborted) return;
          setReportsList(finalMerged);
          // Only keep unsynced/pending records in localStorage to prevent ~5MB QuotaExceededError;
          // full report history is stored in multi-GB IndexedDB (`dailyProgressRepository`).
          persistUnsyncedLocalReports(finalMerged, activeTenantId);

          dailyProgressRepository.bulkHydrate(finalMerged, { tenantId: activeTenantId }).catch(() => {});
        }
      } catch (err: any) {
        if (err?.name !== "AbortError" && !signal.aborted) {
          console.warn("[useProgressReportsData] Reports fetch failed:", err?.message);
        }
      } finally {
        if (seq === loadSeqRef.current && !signal.aborted) {
          setLoading(false);
        }
      }
    },
    [activeTenantId, startDate, endDate]
  );

  // Online / Offline & auto-refresh
  useEffect(() => {
    const handleOnline = () => {
      setOffline(false);
      autoRetryCountRef.current = 0;
      loadReports();
    };
    const handleOffline = () => setOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [loadReports]);

  // Window event listeners
  useEffect(() => {
    const handleReportSaved = (e: any) => {
      if (e?.detail?.source === "sync") return;
      if (e?.detail?.source === "local") {
        autoRetryCountRef.current = 0;
      }
      const savedData = e?.detail?.data;
      if (savedData) {
        const normalized = normalizeReportRef.current(savedData);
        setReportsList((prev) => {
          const uniq = normalized.report_unique_id ? String(normalized.report_unique_id).toLowerCase() : "";
          const idStr = normalized.id !== undefined && normalized.id !== null ? String(normalized.id).toLowerCase() : "";
          const serverStr = normalized.server_id ? String(normalized.server_id).toLowerCase() : "";

          const existingIdx = prev.findIndex((r) => {
            const rUniq = r.report_unique_id ? String(r.report_unique_id).toLowerCase() : "";
            const rId = r.id !== undefined && r.id !== null ? String(r.id).toLowerCase() : "";
            const rServer = r.server_id ? String(r.server_id).toLowerCase() : "";
            return (uniq && rUniq === uniq) || (idStr && rId === idStr) || (serverStr && rServer === serverStr);
          });

          let nextList: ReportItem[];
          if (existingIdx > -1) {
            nextList = [...prev];
            nextList[existingIdx] = { ...nextList[existingIdx], ...normalized };
          } else {
            nextList = [normalized, ...prev];
          }

          // Stable chronological sort so newly added rows never bounce or shift up/down
          return nextList.sort((a, b) => {
            const tA = new Date(a.date || a.client_updated_at || a.created_at || 0).getTime();
            const tB = new Date(b.date || b.client_updated_at || b.created_at || 0).getTime();
            if (!isNaN(tA) && !isNaN(tB) && tA !== tB) return tB - tA;
            const idA = Number(a.server_id || a.id);
            const idB = Number(b.server_id || b.id);
            if (!isNaN(idA) && !isNaN(idB) && idA !== idB) return idB - idA;
            return 0;
          });
        });
      }
      if (e?.detail?.source !== "local") {
        loadReports(true);
      }
    };
    const handleReportDeleted = (e: any) => {
      if (e?.detail?.source === "progress_reports_view") return;
      const deletedKeys: string[] = e?.detail?.deletedKeys || [];
      if (deletedKeys.length > 0) {
        const delSet = new Set(deletedKeys.map((k) => String(k).toLowerCase()));
        setReportsList((prev) =>
          prev.filter((r) => {
            const k1 = String(r.id || "").toLowerCase();
            const k2 = String(r.server_id || "").toLowerCase();
            const k3 = String(r.report_unique_id || "").toLowerCase();
            return !delSet.has(k1) && (!k2 || !delSet.has(k2)) && (!k3 || !delSet.has(k3));
          })
        );
      } else {
        loadReports(true);
      }
    };
    const handleTenantChanged = () => {
      setReportsList([]);
      autoRetryCountRef.current = 0;
      if (autoRetryTimerRef.current) {
        clearTimeout(autoRetryTimerRef.current);
        autoRetryTimerRef.current = null;
      }
      loadReports(false);
    };
    const handleOfflinePurged = () => {
      setReportsList([]);
    };
    const handleTimezoneOrFormatChanged = () => {
      setReportsList((prev) => prev.map((r) => normalizeReportRef.current(r)));
    };
    window.addEventListener("spr_report_saved", handleReportSaved);
    window.addEventListener("spr_report_deleted", handleReportDeleted);
    window.addEventListener("spr_tenant_changed", handleTenantChanged);
    window.addEventListener("spr_offline_purged", handleOfflinePurged);
    window.addEventListener("spr_classroom_settings_updated", handleTimezoneOrFormatChanged);
    window.addEventListener("spr_calendar_settings_updated", handleTimezoneOrFormatChanged);
    window.addEventListener("spr_date_time_updated", handleTimezoneOrFormatChanged);
    window.addEventListener("spr_copy_settings_updated", handleTimezoneOrFormatChanged);
    window.addEventListener("spr_classroom_date_format_changed", handleTimezoneOrFormatChanged);
    return () => {
      window.removeEventListener("spr_report_saved", handleReportSaved);
      window.removeEventListener("spr_report_deleted", handleReportDeleted);
      window.removeEventListener("spr_tenant_changed", handleTenantChanged);
      window.removeEventListener("spr_offline_purged", handleOfflinePurged);
      window.removeEventListener("spr_classroom_settings_updated", handleTimezoneOrFormatChanged);
      window.removeEventListener("spr_calendar_settings_updated", handleTimezoneOrFormatChanged);
      window.removeEventListener("spr_date_time_updated", handleTimezoneOrFormatChanged);
      window.removeEventListener("spr_copy_settings_updated", handleTimezoneOrFormatChanged);
      window.removeEventListener("spr_classroom_date_format_changed", handleTimezoneOrFormatChanged);
    };
  }, [loadReports]);

  useEffect(() => {
    loadReports(false);
    return () => {
      if (abortControllerRef.current) {
        try {
          abortControllerRef.current.abort();
        } catch {}
      }
    };
  }, [loadReports]);

  // Refresh with DB push (silent when invoked from the header Global Refresh button so only one toast appears)
  const handleRefresh = async (options?: { silent?: boolean }) => {
    const isSilent = Boolean(options?.silent);
    setIsRefreshing(true);
    autoRetryCountRef.current = 0;
    try {
      if (isOnline()) {
        try {
          const syncResult = await triggerCloudSync({ force: true, tenantId: activeTenantId });
          if (!isSilent && syncResult && syncResult.syncedCount && syncResult.syncedCount > 0) {
            showToast(`Synced ${syncResult.syncedCount} report(s) directly to Database!`, "success");
          }
        } catch {}
      }
      await loadReports(false);
      if (!isSilent) {
        showToast("Reports refreshed successfully!", "success");
      }
    } catch (err: any) {
      showToast("Failed to refresh reports: " + (err?.message || "Network error"), "error");
    } finally {
      setIsRefreshing(false);
    }
  };

  const pendingSyncCount = reportsList.filter(isReportUnsynced).length;

  // Bounded Auto-Retry Scheduler: if unsynced items fail or remain pending, retry every 3 minutes
  // up to a maximum of 3 automatic attempts (never looping infinitely).
  useEffect(() => {
    if (autoRetryTimerRef.current) {
      clearTimeout(autoRetryTimerRef.current);
      autoRetryTimerRef.current = null;
    }

    if (pendingSyncCount === 0) {
      autoRetryCountRef.current = 0;
      return;
    }

    if (offline || isSyncing || autoRetryCountRef.current >= MAX_AUTO_SYNC_RETRIES) {
      return;
    }

    autoRetryTimerRef.current = setTimeout(async () => {
      autoRetryTimerRef.current = null;
      if (!isOnline() || getIsCloudSyncInProgress()) return;
      if (autoRetryCountRef.current >= MAX_AUTO_SYNC_RETRIES) return;

      const currentUnsynced = reportsListRef.current.filter(isReportUnsynced);
      if (currentUnsynced.length === 0) {
        autoRetryCountRef.current = 0;
        return;
      }

      autoRetryCountRef.current += 1;
      try {
        const res = await triggerCloudSync({
          force: true,
          tenantId: activeTenantId,
          reports: currentUnsynced,
        });
        if (res?.errors && res.errors.length > 0) {
          setSyncErrors(res.errors);
        }
        await loadReports(true);
      } catch {}
    }, AUTO_SYNC_RETRY_INTERVAL_MS);

    return () => {
      if (autoRetryTimerRef.current) {
        clearTimeout(autoRetryTimerRef.current);
        autoRetryTimerRef.current = null;
      }
    };
  }, [pendingSyncCount, offline, isSyncing, activeTenantId, loadReports]);

  const handleSyncOfflineReports = async () => {
    const unsyncedList = reportsList.filter(isReportUnsynced);
    if (unsyncedList.length === 0) {
      showToast("All local reports are already in sync with Database", "info");
      return;
    }

    autoRetryCountRef.current = 0;
    setIsManualSyncing(true);
    setSyncErrors(null);
    try {
      const res = await triggerCloudSync({
        force: true,
        tenantId: activeTenantId,
        reports: unsyncedList,
      });
      const failedKeys = new Set(
        (res?.errors || []).flatMap((err) =>
          [err.id, err.report_unique_id].filter(Boolean).map((x) => String(x).toLowerCase())
        )
      );

      // Optimistically mark synced items immediately in React state so Sync to DB button disappears cleanly
      if (res && res.syncedCount && res.syncedCount > 0) {
        setReportsList((prev) =>
          prev.map((r) => {
            if (!isReportUnsynced(r)) return r;
            const rKeys = [r.id, r.server_id, r.report_unique_id]
              .filter(Boolean)
              .map((x) => String(x).toLowerCase());
            if (rKeys.some((k) => failedKeys.has(k))) return r;
            return {
              ...r,
              sync_status: "SYNCED",
              sync_error: null,
              is_local_edited: false,
            };
          })
        );
      }

      if (res && res.errors && res.errors.length > 0) {
        setSyncErrors(res.errors);
        if (res.syncedCount && res.syncedCount > 0) {
          showToast(`Synced ${res.syncedCount} report(s), but ${res.errors.length} failed to sync.`, "warning");
        } else {
          showToast(`Failed to sync ${res.errors.length} report(s) to Database. Check details above.`, "error");
        }
      } else if (res && res.syncedCount && res.syncedCount > 0) {
        showToast(`Successfully synced ${res.syncedCount} report(s) to Database!`, "success");
      } else if (unsyncedList.length > 0) {
        showToast(`Sync attempted, but ${unsyncedList.length} report(s) still require review.`, "warning");
      } else {
        showToast("All local reports are already in sync with Database", "info");
      }
    } catch (err: any) {
      showToast("Sync failed: " + (err?.message || "Server error"), "error");
      setSyncErrors([
        {
          id: "err-all",
          student_name: "All Pending Records",
          reason: err?.message || "Server communication error",
        },
      ]);
    } finally {
      setIsManualSyncing(false);
      await loadReports(true);
    }
  };

  const handleSyncSingleReport = async (report: ReportItem) => {
    autoRetryCountRef.current = 0;
    setIsManualSyncing(true);
    setSyncErrors(null);
    try {
      const res = await triggerCloudSync({
        force: true,
        tenantId: activeTenantId,
        reports: [report],
      });
      if (res && res.errors && res.errors.length > 0) {
        setSyncErrors(res.errors);
        showToast(`Failed to sync report: ${res.errors[0]?.reason || "Cloud error"}`, "error");
      } else if (res && res.syncedCount && res.syncedCount > 0) {
        showToast(`Report for "${report.student_name}" synced to Database!`, "success");
      } else {
        showToast(`Report is already in sync with Database`, "info");
      }
    } catch (err: any) {
      showToast("Sync failed: " + (err?.message || "Server error"), "error");
    } finally {
      setIsManualSyncing(false);
      await loadReports(true);
    }
  };

  const handleSyncSelectedReports = async (selectedReports: ReportItem[]) => {
    const unsyncedTargets = selectedReports.filter(isReportUnsynced);
    if (unsyncedTargets.length === 0) {
      showToast("Selected report(s) are already in sync with Database", "info");
      return;
    }
    autoRetryCountRef.current = 0;
    setIsManualSyncing(true);
    setSyncErrors(null);
    try {
      const res = await triggerCloudSync({
        force: true,
        tenantId: activeTenantId,
        reports: unsyncedTargets,
      });
      if (res && res.errors && res.errors.length > 0) {
        setSyncErrors(res.errors);
        if (res.syncedCount && res.syncedCount > 0) {
          showToast(`Synced ${res.syncedCount} report(s), ${res.errors.length} failed.`, "warning");
        } else {
          showToast(`Failed to sync ${res.errors.length} selected report(s): ${res.errors[0]?.reason || "Cloud error"}`, "error");
        }
      } else if (res && res.syncedCount && res.syncedCount > 0) {
        showToast(`Successfully synced ${res.syncedCount} selected report(s) to Database!`, "success");
      } else {
        showToast("Selected report(s) are already in sync with Database", "info");
      }
    } catch (err: any) {
      showToast("Sync failed: " + (err?.message || "Server error"), "error");
    } finally {
      setIsManualSyncing(false);
      await loadReports(true);
    }
  };

  const handleDeleteReport = (rep: ReportItem | ReportItem[]) => {
    setReportToDelete(rep);
  };

  const handleConfirmDelete = async () => {
    if (!reportToDelete) return;
    const targetItems = Array.isArray(reportToDelete) ? reportToDelete : [reportToDelete];
    if (targetItems.length === 0) return;
    setIsDeleting(true);

    try {
      const allTargetKeys: string[] = [];
      const serverLookupIds: string[] = [];

      targetItems.forEach((r) => {
        if (r.id !== undefined && r.id !== null && String(r.id).trim()) {
          const sId = String(r.id).trim();
          allTargetKeys.push(sId);
          serverLookupIds.push(sId);
        }
        if (r.server_id !== undefined && r.server_id !== null && String(r.server_id).trim()) {
          const sId = String(r.server_id).trim();
          allTargetKeys.push(sId);
          serverLookupIds.push(sId);
        }
        if (r.report_unique_id && String(r.report_unique_id).trim()) {
          const uniq = String(r.report_unique_id).trim();
          allTargetKeys.push(uniq);
          serverLookupIds.push(uniq);
        }
      });

      allTargetKeys.forEach((k) => recentlyDeletedIdsRef.current.add(k.toLowerCase()));
      const deleteKeySet = new Set(allTargetKeys.map((k) => k.toLowerCase()));

      deleteReportFromSync(allTargetKeys, activeTenantId);

      try {
        await offlineDB.entities
          .where("module")
          .equals("daily-progress")
          .filter((e) => {
            const eid = String(e.id || "").toLowerCase();
            const dataId = String(e.data?.id || "").toLowerCase();
            const dataServerId = String(e.data?.server_id || "").toLowerCase();
            const dataUniq = String(e.data?.report_unique_id || "").toLowerCase();
            return (
              deleteKeySet.has(eid) ||
              deleteKeySet.has(dataId) ||
              deleteKeySet.has(dataServerId) ||
              deleteKeySet.has(dataUniq)
            );
          })
          .delete();
      } catch (err) {
        console.warn("[useProgressReportsData] IndexedDB purge error:", err);
      }

      for (const key of allTargetKeys) {
        dailyProgressRepository.deleteOptimistic(key, "/reports/", { skipOutbox: true, tenantId: activeTenantId }).catch(() => {});
        if (!isNaN(Number(key))) {
          dailyProgressRepository.deleteOptimistic(Number(key), "/reports/", { skipOutbox: true, tenantId: activeTenantId }).catch(() => {});
        }
      }

      setReportsList((prev) =>
        prev.filter((r) => {
          const id1 = String(r.id || "").toLowerCase();
          const id2 = String(r.server_id || "").toLowerCase();
          const id3 = String(r.report_unique_id || "").toLowerCase();
          return (
            (!id1 || !deleteKeySet.has(id1)) &&
            (!id2 || !deleteKeySet.has(id2)) &&
            (!id3 || !deleteKeySet.has(id3))
          );
        })
      );

      window.dispatchEvent(
        new CustomEvent("spr_report_deleted", {
          detail: { source: "progress_reports_view", deletedKeys: allTargetKeys },
        })
      );
      window.dispatchEvent(new CustomEvent("spr_project_changed"));

      if (targetItems.length === 1) {
        const rep = targetItems[0];
        const reportIdStr = rep.report_unique_id || `REP-#${rep.id}`;
        showToast(`Report ${reportIdStr} deleted permanently!`, "success");
      } else {
        showToast(`${targetItems.length} reports deleted permanently!`, "success");
      }

      // Close modal and unblock UI immediately (< 5ms)
      setIsDeleting(false);
      setReportToDelete(null);

      // Asynchronous Background Cloud Delete ("পরে ডাটাবেজে যাবে")
      if (isOnline() && serverLookupIds.length > 0) {
        const uniqueLookupIds = Array.from(new Set(serverLookupIds));
        (async () => {
          let bulkSuccess = false;
          try {
            const bulkRes = await fetchWithAuth("/api/v1/reports/bulk-delete/", {
              method: "POST",
              body: JSON.stringify({ ids: uniqueLookupIds }),
            });
            if (bulkRes && (bulkRes.ok || bulkRes.status === 200 || bulkRes.status === 204)) {
              bulkSuccess = true;
            }
          } catch {
            bulkSuccess = false;
          }

          if (!bulkSuccess) {
            for (const lookupId of uniqueLookupIds) {
              const endpoints = [
                `/api/v1/reports/${lookupId}/`,
                `/api/reports/${lookupId}/`,
                `/reports/${lookupId}/`,
              ];
              for (const ep of endpoints) {
                try {
                  const res = await fetchWithAuth(ep, { method: "DELETE" });
                  if (res && (res.ok || res.status === 200 || res.status === 204 || res.status === 404)) {
                    break;
                  }
                } catch {}
              }
            }
          }
        })().catch((err) => {
          console.warn("[useProgressReportsData] Background delete sync notice:", err);
        });
      }
    } finally {
      setIsDeleting(false);
      setReportToDelete(null);
    }
  };

  useGlobalRefreshListener(() => handleRefresh({ silent: true }));

  return {
    reportsList,
    setReportsList,
    loading,
    offline,
    isSyncing,
    isRefreshing,
    syncErrors,
    setSyncErrors,
    pendingSyncCount,
    handleRefresh,
    handleSyncOfflineReports,
    handleSyncSingleReport,
    handleSyncSelectedReports,
    reportToDelete,
    setReportToDelete,
    isDeleting,
    handleDeleteReport,
    handleConfirmDelete,
    normalizeReport,
  };
}
