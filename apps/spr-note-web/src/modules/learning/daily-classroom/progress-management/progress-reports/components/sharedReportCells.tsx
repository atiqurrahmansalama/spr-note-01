import React from "react";
import { auth as authStore } from "@/utils/localStore";
import { useTranslation } from "@/i18n";
import { ReportItem } from "../types";
import {
  ResolvedStudentMeta,
  getPortions,
  getMistakes,
  getStucks,
  getTotalPages,
  isBookReport,
  getBookTitle,
  getLessonTitle,
} from "../utils/studentMetaResolver";

/**
 * Converts ASCII digit runs inside any pre-formatted string (dates, times, ranges, IDs)
 * to the active numeral system via the centralized i18n formatNumber function.
 */
export function localizeNumericTokens(
  text: string | number | undefined | null,
  formatNumber: (num: number | string, options?: Intl.NumberFormatOptions) => string
): string {
  if (text === undefined || text === null) return "";
  const str = String(text);
  return str.replace(/\d+/g, (digits) => formatNumber(digits, { useGrouping: false }));
}

/**
 * Shared Student Info Cell
 * Displays student name, cloud sync status, roll number, and student ID.
 */
export function StudentInfoCell({
  name,
  meta,
  hasPendingSync = false,
  t,
}: {
  name: string;
  meta: ResolvedStudentMeta;
  hasPendingSync?: boolean;
  t: (key: string, fallback: string) => string;
}) {
  const { formatNumber } = useTranslation("progressReports");
  const hasRoll = Boolean(meta.roll && meta.roll !== "0");
  const hasId = Boolean(meta.studentId);

  return (
    <div className="space-y-0.5 min-w-0">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="font-bold theme-text-primary block break-words leading-tight">
          {name}
        </span>
        {hasPendingSync && (
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 border border-amber-500/30 text-amber-500 dark:text-amber-400 shrink-0 shadow-2xs transition-all duration-200 animate-fade-in select-none"
            title={t("pendingSync", "Pending Cloud Sync")}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
            <span>{t("pending", "Pending")}</span>
          </span>
        )}
      </div>
      <div className="text-[11px] theme-text-secondary flex flex-wrap items-center gap-1.5">
        {hasRoll && <span>{t("roll", "Roll")}: {localizeNumericTokens(meta.roll, formatNumber)}</span>}
        {hasId && <span className="opacity-90">{t("id", "ID")}: {localizeNumericTokens(meta.studentId, formatNumber)}</span>}
        {!hasRoll && !hasId && <span className="opacity-60">{meta.group}</span>}
      </div>
    </div>
  );
}

/**
 * Shared Academic Class, Department & Section Cell
 */
export function AcademicClassDeptCell({
  className,
  deptCode,
  sectionName,
  group,
}: {
  className?: string;
  deptCode?: string;
  sectionName?: string;
  group?: string;
}) {
  const { t } = useTranslation("progressReports");
  const hasDept = Boolean(deptCode && deptCode.trim() !== "");
  const hasSec = Boolean(sectionName && sectionName.trim() !== "");

  return (
    <div className="space-y-0.5 min-w-0">
      <span className="text-xs font-bold theme-text-primary block leading-snug break-words">
        {className || t("generalClass", "General Class")}
      </span>
      <div className="flex items-center gap-1 text-[11px] flex-wrap">
        {hasDept ? (
          <span className="font-semibold theme-accent leading-tight break-words">
            {deptCode}
          </span>
        ) : (
          <span className="theme-text-secondary leading-tight break-words opacity-70">
            {group || t("standard", "Standard")}
          </span>
        )}
        {hasSec && (
          <span className="theme-text-secondary leading-tight opacity-75">
            · {sectionName}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Shared Report Date & Time Cell
 */
export function ReportDateTimeCell({
  date,
  time,
}: {
  date?: string;
  time?: string;
}) {
  const { formatNumber } = useTranslation("progressReports");
  return (
    <div className="space-y-0.5">
      <span className="text-xs font-semibold theme-text-primary block truncate">
        {date ? localizeNumericTokens(date, formatNumber) : "—"}
      </span>
      <span className="text-[11px] theme-text-secondary block truncate opacity-85">
        {time ? localizeNumericTokens(time, formatNumber) : "—"}
      </span>
    </div>
  );
}

/**
 * Shared Report Session & Pages Cell (Parent Row)
 */
export function ReportSessionPagesCell({
  sessionName,
  totalPages,
  report,
}: {
  sessionName?: string;
  totalPages?: number;
  report?: ReportItem;
}) {
  const { t, formatNumber } = useTranslation("progressReports");
  const isBook = isBookReport(report);
  const bookTitle = isBook ? getBookTitle(report) : "";
  const displayPages =
    totalPages !== undefined && totalPages !== null && Number(totalPages) > 0
      ? Number(totalPages)
      : getTotalPages(report);
  const localizedPagesLabel = t("pagesCount", "{{count}} Pages", {
    count: formatNumber(displayPages, { useGrouping: false }),
  });

  return (
    <div className="space-y-0.5 flex flex-col items-start justify-start text-start min-w-0">
      <span
        className="text-xs font-semibold theme-accent truncate max-w-[140px] block"
        title={sessionName || t("generalSession", "General Session")}
      >
        {sessionName || t("generalSession", "General Session")}
      </span>
      <span
        className="text-[11px] font-bold theme-text-primary truncate max-w-[160px] block"
        title={isBook && bookTitle ? `${bookTitle} · ${localizedPagesLabel}` : localizedPagesLabel}
      >
        {isBook && bookTitle ? (
          <>
            <span className="font-semibold theme-text-secondary opacity-90">{bookTitle}</span>
            <span className="mx-1 opacity-60">·</span>
            <span>{localizedPagesLabel}</span>
          </>
        ) : (
          localizedPagesLabel
        )}
      </span>
    </div>
  );
}

/**
 * Shared Report Portions Cell
 * Displays session name, total pages (optional), and detailed Juz/Page or Book/Page ranges.
 */
export function ReportPortionsCell({
  report,
  hideSessionHeader = false,
}: {
  report: ReportItem;
  hideSessionHeader?: boolean;
}) {
  const { t, formatNumber } = useTranslation("progressReports");
  const isBook = isBookReport(report);
  const bookTitle = isBook ? getBookTitle(report) : "";
  const lessonTitle = isBook ? getLessonTitle(report) : "";
  const portions = getPortions(report);
  const juzWord = t("juzPrefix", "Juz");
  const pageWord = t("pagePrefix", "Page");
  const totalPagesNum = getTotalPages(report);
  const localizedTotalPages = t("pagesCount", "{{count}} Pages", {
    count: formatNumber(totalPagesNum, { useGrouping: false }),
  });

  return (
    <div className="space-y-1 text-start min-w-0">
      {!hideSessionHeader && !isBook && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold theme-accent break-words leading-tight">
            {report.session_name || t("generalSession", "General Session")}
          </span>
          <span className="text-[11px] font-semibold theme-text-secondary opacity-80 whitespace-nowrap">
            · {localizedTotalPages}
          </span>
        </div>
      )}
      {isBook ? (
        <div className="space-y-0.5 text-xs text-start min-w-0">
          {/* Line 1: Book / Subject Name */}
          <div
            className="font-bold theme-text-primary text-xs leading-tight truncate max-w-[200px]"
            title={bookTitle || t("bookSubjectFallback", "Book / Subject")}
          >
            {bookTitle || t("bookSubjectFallback", "Book / Subject")}
          </div>

          {/* Line 2: Lesson Title */}
          <div
            className="text-[11px] theme-text-secondary leading-tight truncate max-w-[200px]"
            title={lessonTitle ? `${t("lessonLabel", "Lesson")}: ${lessonTitle}` : `${t("lessonLabel", "Lesson")}: —`}
          >
            <span className="opacity-80">{t("lessonLabel", "Lesson")}:</span>{" "}
            <span className="font-semibold theme-text-primary">{lessonTitle || "—"}</span>
          </div>

          {/* Line 3: Page Range (3rd line) */}
          <div className="text-[11px] font-bold theme-accent leading-tight break-words">
            {portions.length > 0 ? (
              portions
                .flatMap((jp) =>
                  (jp.ranges || []).map((r) => {
                    const s = r.start || r.page_start;
                    const e = r.end || r.page_end;
                    if (s && e && String(s) !== String(e)) {
                      return `${pageWord} ${localizeNumericTokens(s, formatNumber)}–${localizeNumericTokens(e, formatNumber)}`;
                    }
                    if (s) return `${pageWord} ${localizeNumericTokens(s, formatNumber)}`;
                    return "";
                  }).filter(Boolean)
                )
                .join(", ") || localizedTotalPages
            ) : (
              localizedTotalPages
            )}
          </div>
        </div>
      ) : portions.length > 0 ? (
        <div className="space-y-0.5 text-xs max-h-24 overflow-y-auto pe-1">
          {portions.map((jp, idx) => {
            const rangesStr = Array.isArray(jp.ranges)
              ? jp.ranges
                  .map(
                    (r) =>
                      `${pageWord} ${localizeNumericTokens(r.start || r.page_start || 0, formatNumber)}–${localizeNumericTokens(r.end || r.page_end || 0, formatNumber)}`
                  )
                  .join(", ")
              : "";
            const hasJuz = jp.juz !== undefined && jp.juz !== null && String(jp.juz).trim() !== "";
            return (
              <div key={idx} className="flex items-center gap-1.5 text-[11px]">
                {hasJuz ? (
                  <span className="font-bold theme-accent shrink-0">
                    {juzWord} {localizeNumericTokens(jp.juz, formatNumber)}:
                  </span>
                ) : (
                  <span className="font-bold theme-accent shrink-0">{pageWord}:</span>
                )}
                <span className="theme-text-primary font-medium break-words leading-tight">
                  {rangesStr || "—"}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <span className="text-xs theme-text-secondary opacity-60">—</span>
      )}
    </div>
  );
}

/**
 * Shared Report Mistakes Cell
 */
export function ReportMistakesCell({
  report,
  scrollable = false,
}: {
  report: ReportItem;
  scrollable?: boolean;
}) {
  const { t, formatNumber } = useTranslation("progressReports");
  const isBook = isBookReport(report);
  const mistakes = getMistakes(report).filter(
    (m) => (m.page && String(m.page).trim()) || (m.ayah && String(m.ayah).trim())
  );

  if (mistakes.length === 0) {
    return <span className="text-xs theme-text-secondary opacity-60">{formatNumber(0)}</span>;
  }

  const juzWord = t("juzPrefix", "Juz");
  const pageWord = t("pagePrefix", "Page");
  const lineWord = t("linePrefix", "Line");
  const ayahWord = t("ayahPrefix", "Ayah");

  return (
    <div className={`space-y-1 text-xs ${scrollable ? "max-h-24 overflow-y-auto pe-1" : ""}`}>
      {mistakes.map((m, idx) => {
        const parts: string[] = [];
        if (!isBook && m.juz && String(m.juz).trim() !== "") {
          parts.push(`${juzWord} ${localizeNumericTokens(m.juz, formatNumber)}`);
        }
        if (m.page && String(m.page).trim() !== "") {
          parts.push(`${pageWord} ${localizeNumericTokens(m.page, formatNumber)}`);
        }
        if (m.ayah && String(m.ayah).trim() !== "") {
          if (isBook) {
            const raw = String(m.ayah).trim();
            const localizedRaw = localizeNumericTokens(raw, formatNumber);
            const formatted = /^line\b/i.test(raw)
              ? localizedRaw.replace(/^line\b/i, lineWord)
              : isNaN(Number(raw))
              ? localizedRaw
              : `${lineWord} ${localizedRaw}`;
            parts.push(formatted);
          } else {
            parts.push(`${ayahWord} ${localizeNumericTokens(m.ayah, formatNumber)}`);
          }
        }
        return (
          <div key={idx} className="flex items-start gap-1.5 theme-text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0 mt-1" />
            <span className="break-words leading-tight">{parts.join(" ") || "—"}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Shared Report Stucks Cell
 */
export function ReportStucksCell({
  report,
  scrollable = false,
}: {
  report: ReportItem;
  scrollable?: boolean;
}) {
  const { t, formatNumber } = useTranslation("progressReports");
  const isBook = isBookReport(report);
  const stucks = getStucks(report).filter(
    (s) => (s.page && String(s.page).trim()) || (s.ayah && String(s.ayah).trim())
  );

  if (stucks.length === 0) {
    return <span className="text-xs theme-text-secondary opacity-60">{formatNumber(0)}</span>;
  }

  const juzWord = t("juzPrefix", "Juz");
  const pageWord = t("pagePrefix", "Page");
  const lineWord = t("linePrefix", "Line");
  const ayahWord = t("ayahPrefix", "Ayah");

  return (
    <div className={`space-y-1 text-xs ${scrollable ? "max-h-24 overflow-y-auto pe-1" : ""}`}>
      {stucks.map((s, idx) => {
        const parts: string[] = [];
        if (!isBook && s.juz && String(s.juz).trim() !== "") {
          parts.push(`${juzWord} ${localizeNumericTokens(s.juz, formatNumber)}`);
        }
        if (s.page && String(s.page).trim() !== "") {
          parts.push(`${pageWord} ${localizeNumericTokens(s.page, formatNumber)}`);
        }
        if (s.ayah && String(s.ayah).trim() !== "") {
          if (isBook) {
            const raw = String(s.ayah).trim();
            const localizedRaw = localizeNumericTokens(raw, formatNumber);
            const formatted = /^line\b/i.test(raw)
              ? localizedRaw.replace(/^line\b/i, lineWord)
              : isNaN(Number(raw))
              ? localizedRaw
              : `${lineWord} ${localizedRaw}`;
            parts.push(formatted);
          } else {
            parts.push(`${ayahWord} ${localizeNumericTokens(s.ayah, formatNumber)}`);
          }
        }
        return (
          <div key={idx} className="flex items-start gap-1.5 theme-text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-1" />
            <span className="break-words leading-tight">{parts.join(" ") || "—"}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Shared Report Comments Cell
 */
export function ReportCommentsCell({
  comment,
  teacherName,
}: {
  comment?: string;
  teacherName?: string;
}) {
  const { t } = useTranslation("progressReports");
  const hasComment = Boolean(comment && comment.trim());
  const effectiveTeacherName =
    teacherName && String(teacherName).trim() && String(teacherName).trim() !== "—"
      ? String(teacherName).trim()
      : (authStore.getUser?.()?.name || authStore.getUser?.()?.full_name || t("staffTeacher", "Staff Teacher"));
  const hasTeacher = Boolean(effectiveTeacherName && effectiveTeacherName.trim());

  if (!hasComment && !hasTeacher) {
    return <span className="text-xs theme-text-secondary opacity-60">—</span>;
  }

  return (
    <div className="space-y-1 text-start min-w-0">
      {hasComment ? (
        <p
          className="text-xs theme-text-primary leading-relaxed break-words whitespace-pre-wrap italic line-clamp-3"
          title={comment!.trim()}
        >
          "{comment!.trim()}"
        </p>
      ) : (
        <span className="text-xs theme-text-secondary opacity-60">—</span>
      )}
      {hasTeacher && (
        <div className="text-[10px] theme-text-secondary leading-tight truncate">
          - <span className="font-semibold theme-text-primary">{effectiveTeacherName}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Shared Mistakes & Stucks Summary Counter Badge for Parent Rows
 */
export function MistakesStucksBadge({
  totalMistakes,
  totalStucks,
  t,
}: {
  totalMistakes: number;
  totalStucks: number;
  t: (key: string, fallback: string) => string;
}) {
  const { formatNumber } = useTranslation("progressReports");
  return (
    <div className="space-y-0.5 text-start select-none">
      <div className="flex items-center gap-1.5 text-[11px]">
        <span className="theme-text-secondary">{t("mistakes", "Mistakes")}:</span>
        <span className={`font-bold ${totalMistakes > 0 ? "text-rose-400" : "theme-text-secondary opacity-80"}`}>
          {formatNumber(totalMistakes, { useGrouping: false })}
        </span>
      </div>
      <div className="flex items-center gap-1.5 text-[11px]">
        <span className="theme-text-secondary">{t("stucks", "Stucks")}:</span>
        <span className={`font-bold ${totalStucks > 0 ? "text-amber-400" : "theme-text-secondary opacity-80"}`}>
          {formatNumber(totalStucks, { useGrouping: false })}
        </span>
      </div>
    </div>
  );
}
