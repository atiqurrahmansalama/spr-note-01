import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import DataCardGrid from "@/components/ui/DataCardGrid";
import Pagination from "@/components/ui/Pagination";
import ActionMenu from "@/components/ui/ActionMenu";
import CustomCheckbox from "@/components/ui/CustomCheckbox";
import {
  CloudIcon,
  TrashIcon,
  ChevronIcon,
  CopyIcon,
} from "@/components/ui/Icons";
import { StudentGroupedTableProps, ReportItem } from "../types";
import {
  useStudentMetaResolver,
  getPortions,
  getMistakes,
  getStucks,
  getTotalPages,
  isBookReport,
  getBookTitle,
  getLessonTitle,
} from "../utils/studentMetaResolver";
import { isReportUnsynced } from "@/utils/sync";
import { getReportMenuItems } from "./ReportContextMenu";
import { TableBatchToolbar } from "./TableBatchToolbar";
import { EmptyReportsState } from "./EmptyReportsState";
import { ReportCommentsCell } from "./sharedReportCells";
import { useStudentGroupedData, EnrichedStudentRow } from "../hooks";
import { useTranslation } from "@/i18n";
import "../locales";

/**
 * Enterprise Student-Grouped Card Grid View
 * Borderless, soft-surface, @container-responsive student rollup cards with expandable session timelines.
 */
export default function StudentGroupedCardGrid({
  studentGroupedData,
  reportsList = [],
  selectedIds = new Set(),
  onToggleSelect,
  onBatchSelect,
  onDeselectAll,
  onEdit,
  onDelete,
  onSync,
  onCopyText,
  onExportCSV,
  onExportJSON,
  onPrintPDF,
  onResetFilters,
  onRefresh,
  isAllExpanded: propIsAllExpanded,
  onToggleExpandAll: propOnToggleExpandAll,
  hideBatchToolbar = false,
}: StudentGroupedTableProps) {
  const { t, formatNumber } = useTranslation("progressReports");
  const { resolveStudentMeta } = useStudentMetaResolver();

  const [expandedStudents, setExpandedStudents] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(12);

  const enrichedStudentRows = useStudentGroupedData(
    studentGroupedData,
    reportsList,
    resolveStudentMeta
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [enrichedStudentRows.length]);

  const totalItems = enrichedStudentRows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedStudents = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return enrichedStudentRows.slice(startIndex, startIndex + pageSize);
  }, [enrichedStudentRows, safeCurrentPage, pageSize]);

  const handleToggleStudentExpand = useCallback((studentKey: string) => {
    setExpandedStudents((prev) => (prev.has(studentKey) ? new Set() : new Set([studentKey])));
  }, []);

  const prevIsAllExpandedRef = useRef<boolean | undefined>(propIsAllExpanded);
  useEffect(() => {
    if (propIsAllExpanded !== undefined && prevIsAllExpandedRef.current !== propIsAllExpanded) {
      prevIsAllExpandedRef.current = propIsAllExpanded;
      if (propIsAllExpanded) {
        setExpandedStudents(new Set(enrichedStudentRows.map((s) => s.student_key)));
      } else {
        setExpandedStudents(new Set());
      }
    }
  }, [propIsAllExpanded, enrichedStudentRows]);

  const handleToggleExpandAll = useCallback(() => {
    if (propOnToggleExpandAll) {
      propOnToggleExpandAll();
    } else if (expandedStudents.size === paginatedStudents.length && paginatedStudents.length > 0) {
      setExpandedStudents(new Set());
    } else {
      setExpandedStudents(new Set(paginatedStudents.map((s) => s.student_key)));
    }
  }, [propOnToggleExpandAll, expandedStudents.size, paginatedStudents]);

  const isReportSelected = useCallback(
    (report: ReportItem): boolean => {
      if (!selectedIds || selectedIds.size === 0) return false;
      const repKey = String(report.id ?? report.report_unique_id ?? "");
      return Boolean(
        (report.id !== undefined &&
          report.id !== null &&
          (selectedIds.has(report.id) ||
            selectedIds.has(String(report.id)) ||
            (!isNaN(Number(report.id)) && selectedIds.has(Number(report.id))))) ||
          (report.report_unique_id &&
            (selectedIds.has(report.report_unique_id) ||
              selectedIds.has(String(report.report_unique_id)))) ||
          selectedIds.has(repKey)
      );
    },
    [selectedIds]
  );

  const handleToggleSelectStudent = useCallback(
    (studentRow: EnrichedStudentRow) => {
      if (!onBatchSelect || !onDeselectAll || !studentRow.reports?.length) return;
      const allSelected = studentRow.reports.every(isReportSelected);
      const next = new Set(selectedIds);

      studentRow.reports.forEach((r) => {
        const repKey = String(r.id ?? r.report_unique_id ?? "");
        next.delete(repKey);
        if (r.id !== undefined && r.id !== null) {
          next.delete(r.id);
          next.delete(String(r.id));
          if (!isNaN(Number(r.id))) next.delete(Number(r.id));
        }
        if (r.report_unique_id) {
          next.delete(r.report_unique_id);
          next.delete(String(r.report_unique_id));
        }
        if (!allSelected && repKey) {
          next.add(repKey);
        }
      });
      onBatchSelect(next);
    },
    [selectedIds, onBatchSelect, onDeselectAll, isReportSelected]
  );

  if (enrichedStudentRows.length === 0) {
    return (
      <EmptyReportsState
        t={t}
        onResetFilters={onResetFilters}
        onRefresh={onRefresh}
      />
    );
  }

  const isAllExpanded =
    paginatedStudents.length > 0 &&
    paginatedStudents.every((s) => expandedStudents.has(s.student_key));

  return (
    <div className="@container space-y-4 w-full">
      {!hideBatchToolbar && (
        <TableBatchToolbar
          totalItems={totalItems}
          selectedCount={selectedIds.size}
          isAllExpanded={isAllExpanded}
          onToggleExpandAll={handleToggleExpandAll}
          expandAllLabel={t("expandAllStudents", "Expand All Students")}
          collapseAllLabel={t("collapseAllStudents", "Collapse All Students")}
          showingLabel={t("showingStudents", "Showing {{shown}} of {{total}} students", {
            shown: formatNumber(paginatedStudents.length, { useGrouping: false }),
            total: formatNumber(totalItems, { useGrouping: false }),
          })}
          showSelectedBadge={true}
          selectedBadgeLabel={t("selectedLabel", "selected")}
        />
      )}

      <DataCardGrid
        data={paginatedStudents}
        keyExtractor={(stu) => stu.student_key}
        gridClassName="grid grid-cols-1 @[640px]:grid-cols-2 @[1060px]:grid-cols-3 gap-4 items-start"
        renderCard={(stu: EnrichedStudentRow) => {
          const isExpanded = expandedStudents.has(stu.student_key);
          const selectedStudentReportsCount = stu.reports.filter(isReportSelected).length;
          const isStudentAllSelected =
            stu.reports.length > 0 && selectedStudentReportsCount === stu.reports.length;
          const isStudentPartiallySelected =
            selectedStudentReportsCount > 0 && !isStudentAllSelected;
          const latestReport = stu.reports[0];

          const metaChips = [
            stu.meta.studentId,
            stu.meta.roll ? `${t("roll", "Roll")} ${formatNumber(stu.meta.roll, { useGrouping: false })}` : "",
            stu.student_group,
          ].filter(Boolean);

          const studentMenuItems = [
            ...(onCopyText
              ? [
                  {
                    label: t("copyAllReportsCount", "Copy All Reports ({{count}})", {
                      count: formatNumber(stu.totalReports, { useGrouping: false }),
                    }),
                    icon: CopyIcon,
                    onClick: () => onCopyText(stu.reports),
                  },
                ]
              : []),
            ...(onDelete
              ? [
                  {
                    label: t("deleteAllReportsCount", "Delete All Reports ({{count}})", {
                      count: formatNumber(stu.totalReports, { useGrouping: false }),
                    }),
                    icon: TrashIcon,
                    danger: true,
                    onClick: () => onDelete(stu.reports as any),
                  },
                ]
              : []),
          ];

          return (
            <article
              key={stu.student_key}
              className={`rounded-3xl transition-all duration-200 p-4 @[480px]:p-5 flex flex-col justify-between gap-3.5 border-0 shadow-xs hover:shadow-md ${
                isStudentAllSelected
                  ? "bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20"
                  : isStudentPartiallySelected
                  ? "bg-[var(--accent-main)]/6"
                  : "theme-bg-surface"
              }`}
            >
              <div className="space-y-3 min-w-0">
                {/* 1. Header */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {onBatchSelect && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 flex items-center cursor-pointer"
                      >
                        <CustomCheckbox
                          size="sm"
                          checked={isStudentAllSelected}
                          indeterminate={isStudentPartiallySelected}
                          onChange={() => handleToggleSelectStudent(stu)}
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 text-start">
                      <h3
                        className="font-bold theme-text-primary text-sm truncate leading-snug"
                        title={stu.student_name}
                      >
                        {stu.student_name}
                      </h3>
                      {metaChips.length > 0 && (
                        <div className="text-[11px] font-mono theme-text-secondary truncate mt-0.5">
                          {metaChips.join(" · ")}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-[var(--accent-main)]/12 theme-accent border-0">
                      {formatNumber(stu.totalReports)}
                    </span>
                    {studentMenuItems.length > 0 && <ActionMenu items={studentMenuItems} />}
                  </div>
                </div>

                {/* 2. Aggregate 3-Metric Strip */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="py-2 px-2 rounded-2xl bg-[var(--accent-main)]/8">
                    <span className="text-[10px] theme-text-secondary block font-semibold">{t("pagesLabel", "Pages")}</span>
                    <span className="text-sm font-extrabold font-mono theme-accent">
                      {formatNumber(stu.totalPages, { useGrouping: false })}
                    </span>
                  </div>

                  <div
                    className={`py-2 px-2 rounded-2xl ${
                      stu.totalMistakes > 0 ? "bg-rose-500/10" : "theme-bg-app"
                    }`}
                  >
                    <span className="text-[10px] theme-text-secondary block font-semibold">{t("mistakes", "Mistakes")}</span>
                    <span
                      className={`text-sm font-extrabold font-mono ${
                        stu.totalMistakes > 0 ? "text-rose-500" : "theme-text-secondary"
                      }`}
                    >
                      {formatNumber(stu.totalMistakes, { useGrouping: false })}
                    </span>
                  </div>

                  <div
                    className={`py-2 px-2 rounded-2xl ${
                      stu.totalStucks > 0 ? "bg-amber-500/10" : "theme-bg-app"
                    }`}
                  >
                    <span className="text-[10px] theme-text-secondary block font-semibold">{t("stucks", "Stucks")}</span>
                    <span
                      className={`text-sm font-extrabold font-mono ${
                        stu.totalStucks > 0 ? "text-amber-600 dark:text-amber-400" : "theme-text-secondary"
                      }`}
                    >
                      {formatNumber(stu.totalStucks, { useGrouping: false })}
                    </span>
                  </div>
                </div>

                {/* 3. Sessions Preview / Expanded Timeline */}
                <div className="space-y-2">
                  {!isExpanded && latestReport && (
                    <button
                      type="button"
                      onClick={() => handleToggleStudentExpand(stu.student_key)}
                      className="w-full px-3 py-2.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/50 border-0 transition cursor-pointer text-start text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono theme-text-secondary">
                        <span className="font-semibold theme-text-primary truncate">
                          {latestReport.session_name || "General Session"}
                        </span>
                        <span className="shrink-0 flex items-center gap-1.5">
                          {stu.hasPendingSync && (
                            <CloudIcon className="w-3 h-3 text-amber-500" />
                          )}
                          <span>
                            {latestReport.formattedReportDate || latestReport.date || latestReport.formattedDate || "Today"}
                          </span>
                        </span>
                      </div>
                      <div className="text-[11px] font-mono theme-accent font-semibold truncate">
                        {isBookReport(latestReport)
                          ? `${getBookTitle(latestReport)} · ${formatNumber(getTotalPages(latestReport))} Pages`
                          : `${formatNumber(getTotalPages(latestReport))} Pages recited`}
                      </div>
                    </button>
                  )}

                  {isExpanded && (
                    <div className="space-y-2 pt-1">
                      {stu.reports.map((rep, idx) => {
                        const repKey = String(rep.id ?? rep.report_unique_id ?? idx);
                        const isRepSelected = isReportSelected(rep);
                        const isBook = isBookReport(rep);
                        const bookTitle = isBook ? getBookTitle(rep) : "";
                        const lessonTitle = isBook ? getLessonTitle(rep) : "";
                        const portions = getPortions(rep);
                        const repMistakes = getMistakes(rep).filter(
                          (m) => (m.page && String(m.page).trim()) || (m.ayah && String(m.ayah).trim())
                        );
                        const repStucks = getStucks(rep).filter(
                          (s) => (s.page && String(s.page).trim()) || (s.ayah && String(s.ayah).trim())
                        );
                        const unsynced = isReportUnsynced(rep);

                        const reportActions = getReportMenuItems({
                          report: rep,
                          t,
                          onSync,
                          onCopyText,
                          onExportCSV,
                          onExportJSON,
                          onPrintPDF,
                          onEdit,
                          onDelete,
                        });

                        return (
                          <div
                            key={repKey}
                            className={`p-3 rounded-2xl border-0 text-start text-xs space-y-2 transition-colors ${
                              isRepSelected
                                ? "bg-[var(--accent-main)]/15"
                                : "theme-bg-app"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {onToggleSelect && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="shrink-0 flex items-center cursor-pointer"
                                  >
                                    <CustomCheckbox
                                      size="sm"
                                      checked={isRepSelected}
                                      boxClassName={!isRepSelected ? "bg-[var(--bg-surface)] shadow-xs" : ""}
                                      onChange={(checked) => {
                                        onToggleSelect(rep.id ?? rep.report_unique_id ?? repKey, checked);
                                      }}
                                    />
                                  </div>
                                )}
                                <span className="font-bold theme-accent truncate text-xs">
                                  {rep.session_name || "General Session"}
                                </span>
                                <span className="text-[10px] font-mono theme-text-secondary shrink-0">
                                  {rep.formattedReportDate || rep.date || "Today"}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {unsynced && <CloudIcon className="w-3.5 h-3.5 text-amber-500" />}
                                <ActionMenu items={reportActions} />
                              </div>
                            </div>

                            <div className="text-[11px] font-mono space-y-0.5">
                              {isBook ? (
                                <div className="truncate">
                                  <span className="font-semibold theme-text-primary">{bookTitle}</span>
                                  {lessonTitle && (
                                    <span className="theme-text-secondary"> · {lessonTitle}</span>
                                  )}
                                  <span className="mx-1 opacity-40">·</span>
                                  <span className="theme-accent font-bold">
                                    {formatNumber(getTotalPages(rep))}p
                                  </span>
                                </div>
                              ) : portions.length > 0 ? (
                                portions.map((jp, pIdx) => {
                                  const rangesStr = Array.isArray(jp.ranges)
                                    ? jp.ranges
                                        .map((r) => `${r.start || r.page_start || 0}–${r.end || r.page_end || 0}`)
                                        .join(", ")
                                    : "";
                                  const hasJuz =
                                    jp.juz !== undefined && jp.juz !== null && String(jp.juz).trim() !== "";
                                  return (
                                    <div key={pIdx} className="flex items-center gap-1">
                                      <span className="font-bold theme-accent">
                                        {hasJuz ? `Juz ${jp.juz}:` : "Pages:"}
                                      </span>
                                      <span className="theme-text-primary">{rangesStr || "—"}</span>
                                    </div>
                                  );
                                })
                              ) : (
                                <span className="theme-text-secondary">
                                  {formatNumber(getTotalPages(rep))} Pages
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 text-[10px] font-mono">
                              <span
                                className={`px-2 py-0.5 rounded-full ${
                                  repMistakes.length > 0
                                    ? "bg-rose-500/12 text-rose-500 font-bold"
                                    : "theme-bg-surface theme-text-secondary"
                                }`}
                              >
                                {t("mistakesCountBadge", "{{count}} Mistakes", {
                                  count: formatNumber(repMistakes.length, { useGrouping: false }),
                                })}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full ${
                                  repStucks.length > 0
                                    ? "bg-amber-500/12 text-amber-600 dark:text-amber-400 font-bold"
                                    : "theme-bg-surface theme-text-secondary"
                                }`}
                              >
                                {t("stucksCountBadge", "{{count}} Stucks", {
                                  count: formatNumber(repStucks.length, { useGrouping: false }),
                                })}
                              </span>
                            </div>

                            <ReportCommentsCell
                              comment={rep.comment}
                              teacherName={rep.teacher_name || rep.teacher}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 4. Footer */}
              <div className="pt-1 flex items-center justify-between gap-2 text-[11px] font-mono theme-text-secondary">
                <span className="truncate">{stu.meta.studentId || stu.student_name}</span>
                <button
                  type="button"
                  onClick={() => handleToggleStudentExpand(stu.student_key)}
                  className="inline-flex items-center gap-1 theme-accent hover:underline font-bold cursor-pointer text-[11px] bg-transparent border-0 shrink-0"
                >
                  <span>
                    {isExpanded
                      ? t("hideDetails", "Hide Details")
                      : t("details", "Details")}
                  </span>
                  <ChevronIcon isOpen={isExpanded} className="w-3 h-3 theme-accent" />
                </button>
              </div>
            </article>
          );
        }}
      />

      {totalItems > 0 && (
        <Pagination
          currentPage={safeCurrentPage}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[12, 24, 48, 96]}
          itemLabel={t("studentsItemLabel", "students")}
        />
      )}
    </div>
  );
}
