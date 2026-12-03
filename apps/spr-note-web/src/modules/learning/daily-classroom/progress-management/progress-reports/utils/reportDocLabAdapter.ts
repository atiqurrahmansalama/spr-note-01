import { normalizeToISODate } from "../../../utils/dailyClassroomUtils";
import { buildDailyProgressReportData } from "../../daily-progress/dailyProgressDocLabKeys";
import type { DetailRowData, JuzRowData } from "../../daily-progress/types";
import type { ReportItem } from "../types";
import {
  AcademicLookupMaps,
  getBookTitle,
  getLessonTitle,
  getMistakes,
  getMistakesCount,
  getPortions,
  getStucks,
  getStucksCount,
  isBookReport,
  resolveStudentMeta,
} from "./studentMetaResolver";

/**
 * Converts flat mistake/stuck items into grouped DetailRowData rows
 * expected by `buildDailyProgressReportData`.
 */
function toDetailRows(
  items: Array<{ juz?: number | string; page?: number | string; ayah?: number | string }>,
  prefix: string
): DetailRowData[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const grouped = new Map<string, DetailRowData>();
  items.forEach((item, index) => {
    const juzStr = item.juz !== undefined && item.juz !== null ? String(item.juz).trim() : "";
    const pageStr = item.page !== undefined && item.page !== null ? String(item.page).trim() : "";
    const ayahStr = item.ayah !== undefined && item.ayah !== null ? String(item.ayah).trim() : "";
    if (!pageStr) return;

    const groupKey = `${juzStr}__${pageStr}`;
    if (!grouped.has(groupKey)) {
      grouped.set(groupKey, {
        id: `${prefix}_${index}`,
        juz: juzStr,
        page: pageStr,
        ayahs: [],
      });
    }

    if (ayahStr) {
      grouped.get(groupKey)!.ayahs.push({
        id: `${prefix}_${index}_a_${grouped.get(groupKey)!.ayahs.length}`,
        value: ayahStr,
      });
    }
  });

  return Array.from(grouped.values());
}

/**
 * Maps a persisted Progress Report (`ReportItem`) into the exact normalized
 * DocLab key-value dictionary used by Daily Progress's `Make Report` modal.
 */
export function mapReportItemToDailyProgressData(
  report: ReportItem,
  lookupMaps?: AcademicLookupMaps
): Record<string, string> {
  const emptyMaps: AcademicLookupMaps = lookupMaps || {
    studentById: new Map(),
    studentByName: new Map(),
    classById: new Map(),
    classByName: new Map(),
    sectionById: new Map(),
    deptById: new Map(),
  };

  const meta = resolveStudentMeta(report, emptyMaps);
  const portions = getPortions(report);
  const juzPageData: JuzRowData[] = portions.map((portion, idx) => ({
    id: `portion_${idx}`,
    juz: portion.juz !== undefined && portion.juz !== null ? String(portion.juz) : "",
    ranges: (portion.ranges || []).map((r, rIdx) => {
      const start = String(r.start ?? r.page_start ?? "").trim();
      const end = String(r.end ?? r.page_end ?? start).trim();
      return {
        id: `range_${idx}_${rIdx}`,
        start,
        end,
      };
    }),
  }));

  const mistakeData = toDetailRows(getMistakes(report), "mis");
  const stuckData = toDetailRows(getStucks(report), "stuck");
  const bookMode = isBookReport(report);

  const rawDate =
    report.report_date ||
    report.isoDateOnly ||
    report.date ||
    report.record_date ||
    report.selectedDate ||
    report.created_at;
  const selectedDate = normalizeToISODate(rawDate) || report.formattedDate || "";

  const matchedDept = meta.deptCode
    ? emptyMaps.deptById.get(meta.deptCode.trim().toUpperCase())
    : null;
  const departmentName = (
    (report as any).departmentName ||
    (report as any).department_name ||
    (report as any).department?.name ||
    matchedDept?.name ||
    meta.deptCode ||
    ""
  ).trim();

  const teacherName = String(
    (report as any).reported_by_name ||
      (report as any).teacher_name ||
      (report as any).teacherName ||
      (report as any).reported_by_username ||
      (typeof (report as any).reported_by === "string" ? (report as any).reported_by : "") ||
      ""
  ).trim();

  return buildDailyProgressReportData(
    {
      studentName: meta.name,
      groupName: meta.sectionName || meta.group,
      departmentName,
      className: meta.className,
      sectionName: meta.sectionName,
      selectedSession: (report.session_name || report.session || "").trim(),
      progressMode: bookMode ? "BOOK" : "QURAN",
      bookTitle: bookMode ? getBookTitle(report) : "",
      lessonTitle: bookMode ? getLessonTitle(report) : "",
      selectedDate,
      juzPageData,
      mistakeData,
      stuckData,
      totalMistakes: getMistakesCount(report),
      totalStuck: getStucksCount(report),
      comment: (report.comment || "").trim(),
      teacherName,
    },
    {
      departmentName,
      className: meta.className,
      sectionName: meta.sectionName,
      teacherName,
    }
  );
}
