import React, { useState, useMemo, useEffect, useCallback } from "react";
import DataCardGrid from "@/components/ui/DataCardGrid";
import Pagination from "@/components/ui/Pagination";
import ActionMenu from "@/components/ui/ActionMenu";
import CustomCheckbox from "@/components/ui/CustomCheckbox";
import {
  CloudIcon,
  EditIcon,
} from "@/components/ui/Icons";
import { RecordReportsTableProps, ReportItem } from "../types";
import { auth as authStore } from "@/utils/localStore";
import {
  useStudentMetaResolver,
  getPortions,
  getMistakes,
  getStucks,
  getTotalPages,
  isBookReport,
  getBookTitle,
  getLessonTitle,
  isReportEdited,
} from "../utils/studentMetaResolver";
import { isReportUnsynced } from "@/utils/sync";
import { getReportMenuItems } from "./ReportContextMenu";
import { TableBatchToolbar } from "./TableBatchToolbar";
import { EmptyReportsState } from "./EmptyReportsState";
import { useTranslation } from "@/i18n";
import "../locales";

/**
 * Enterprise Record Reports Card Grid
 * Borderless, soft-surface, @container-responsive card layout matching TaleemOS design standards.
 */
export default function RecordReportsCardGrid({
  reports,
  reportsList,
  selectedIds = new Set(),
  onToggleSelect,
  onContextMenu,
  onEdit,
  onDelete,
  onSync,
  onCopyText,
  onExportCSV,
  onExportJSON,
  onPrintPDF,
  onResetFilters,
  onRefresh,
  hideBatchToolbar = false,
}: RecordReportsTableProps) {
  const { t, formatNumber } = useTranslation("progressReports");
  const activeReportsList = reports || reportsList || [];
  const { resolveStudentMeta } = useStudentMetaResolver();

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const [expandedComments, setExpandedComments] = useState<Set<string | number>>(new Set());

  useEffect(() => {
    setCurrentPage(1);
  }, [activeReportsList.length]);

  const sortedReports = useMemo(() => {
    return [...activeReportsList].sort((a, b) => {
      const dateA = new Date(a.date || a.report_date || a.created_at || 0).getTime();
      const dateB = new Date(b.date || b.report_date || b.created_at || 0).getTime();
      return dateB - dateA;
    });
  }, [activeReportsList]);

  const totalItems = sortedReports.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedReports = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return sortedReports.slice(startIndex, startIndex + pageSize);
  }, [sortedReports, safeCurrentPage, pageSize]);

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

  const toggleCommentExpand = (id: string | number) => {
    setExpandedComments((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (activeReportsList.length === 0) {
    return (
      <EmptyReportsState
        t={t}
        onResetFilters={onResetFilters}
        onRefresh={onRefresh}
      />
    );
  }

  return (
    <div className="@container space-y-4 w-full">
      {!hideBatchToolbar && (
        <TableBatchToolbar
          totalItems={totalItems}
          selectedCount={selectedIds.size}
          showExpandAll={false}
          showingLabel={t("showingReports", "Showing {{shown}} of {{total}} reports", {
            shown: formatNumber(paginatedReports.length, { useGrouping: false }),
            total: formatNumber(totalItems, { useGrouping: false }),
          })}
          showSelectedBadge={true}
          selectedBadgeLabel={t("selectedLabel", "selected")}
        />
      )}

      <DataCardGrid
        data={paginatedReports}
        keyExtractor={(rep) => String(rep.id ?? rep.report_unique_id)}
        gridClassName="grid grid-cols-1 @[640px]:grid-cols-2 @[1060px]:grid-cols-3 gap-4"
        renderCard={(report: ReportItem) => {
          const reportKey = String(report.id ?? report.report_unique_id ?? "");
          const isSelected = isReportSelected(report);
          const meta = resolveStudentMeta(report);
          const portions = getPortions(report);
          const mistakes = getMistakes(report).filter(
            (m) => (m.page && String(m.page).trim()) || (m.ayah && String(m.ayah).trim())
          );
          const stucks = getStucks(report).filter(
            (s) => (s.page && String(s.page).trim()) || (s.ayah && String(s.ayah).trim())
          );
          const unsynced = isReportUnsynced(report);
          const isBook = isBookReport(report);
          const bookTitle = isBook ? getBookTitle(report) : "";
          const lessonTitle = isBook ? getLessonTitle(report) : "";
          const isCommentExpanded = expandedComments.has(reportKey);
          const isEdited = isReportEdited(report);
          const teacherLabel =
            report.teacher_name ||
            report.teacher ||
            authStore.getUser?.()?.name ||
            authStore.getUser?.()?.full_name ||
            "Staff Teacher";

          const actionMenuItems = getReportMenuItems({
            report,
            t,
            onSync,
            onCopyText,
            onExportCSV,
            onExportJSON,
            onPrintPDF,
            onEdit,
            onDelete,
          });

          const metaChips = [
            meta.studentId,
            meta.roll ? `${t("roll", "Roll")} ${formatNumber(meta.roll, { useGrouping: false })}` : "",
            meta.group,
          ].filter(Boolean);

          return (
            <article
              key={reportKey}
              onContextMenu={(e) => onContextMenu && onContextMenu(e, report)}
              className={`rounded-3xl transition-all duration-200 p-4 @[480px]:p-5 flex flex-col justify-between gap-3.5 relative border-0 shadow-xs hover:shadow-md ${
                isSelected
                  ? "bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20"
                  : "theme-bg-surface"
              }`}
            >
              <div className="space-y-3 min-w-0">
                {/* 1. Header: Checkbox + Student Identity + Sync Pill + 3-Dot Menu */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {onToggleSelect && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 flex items-center cursor-pointer"
                      >
                        <CustomCheckbox
                          size="sm"
                          checked={isSelected}
                          onChange={(checked) => {
                            onToggleSelect(report.id ?? report.report_unique_id ?? reportKey, checked);
                          }}
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 text-start">
                      <h3
                        className="font-bold theme-text-primary text-sm truncate leading-snug"
                        title={report.student_name}
                      >
                        {report.student_name || t("unnamedStudent", "Unnamed Student")}
                      </h3>
                      {metaChips.length > 0 && (
                        <div className="text-[11px] font-mono theme-text-secondary truncate mt-0.5">
                          {metaChips.join(" · ")}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {unsynced ? (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center gap-1"
                        title={t("pendingSync", "Pending Cloud Sync")}
                      >
                        <CloudIcon className="w-3 h-3" />
                        <span>{t("offlineBadge", "Offline")}</span>
                      </span>
                    ) : (
                      <span
                        className="w-6 h-6 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center"
                        title={t("syncedBadge", "Synced")}
                      >
                        <CloudIcon className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <ActionMenu items={actionMenuItems} />
                  </div>
                </div>

                {/* 2. Date / Time & Session Pill */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-mono theme-text-secondary">
                    {report.formattedReportDate || report.date || report.formattedDate || "Today"}
                    {(report.formattedGenerateTime || report.formattedTime || report.time) && (
                      <> · {report.formattedGenerateTime || report.formattedTime || report.time}</>
                    )}
                  </span>

                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-app theme-text-secondary truncate max-w-[150px]">
                    {report.session_name || t("generalSession", "General Session")}
                  </span>
                </div>

                {/* 3. Recitation Portions Well (Borderless Soft Surface) */}
                <div className="p-3 rounded-2xl theme-bg-app text-start space-y-1.5 border-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
                      {isBook ? t("lessonAndPortions", "Lesson & Portions") : t("portionsRecited", "Portions Recited")}
                    </span>
                    {isEdited && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold theme-accent">
                        <EditIcon className="w-2.5 h-2.5" />
                        <span>{t("editedBadge", "Edited")}</span>
                      </span>
                    )}
                  </div>

                  {isBook ? (
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold theme-text-primary truncate">
                        {bookTitle || "Subject / Book"}
                      </div>
                      {lessonTitle && (
                        <div className="text-[11px] theme-text-secondary truncate">
                          {lessonTitle}
                        </div>
                      )}
                      <div className="text-[11px] font-mono font-bold theme-accent pt-0.5">
                        {portions.length > 0
                          ? portions
                              .flatMap((jp) =>
                                (jp.ranges || [])
                                  .map((r) => {
                                    const s = r.start || r.page_start;
                                    const e = r.end || r.page_end;
                                    if (s && e && String(s) !== String(e)) return `Page ${s}–${e}`;
                                    if (s) return `Page ${s}`;
                                    return "";
                                  })
                                  .filter(Boolean)
                              )
                              .join(", ") || `${formatNumber(getTotalPages(report))} Pages`
                          : `${formatNumber(getTotalPages(report))} Pages`}
                      </div>
                    </div>
                  ) : portions.length > 0 ? (
                    <div className="space-y-0.5 text-[11px] font-mono max-h-20 overflow-y-auto pe-1">
                      {portions.map((jp, idx) => {
                        const rangesStr = Array.isArray(jp.ranges)
                          ? jp.ranges
                              .map((r) => `${r.start || r.page_start || 0}–${r.end || r.page_end || 0}`)
                              .join(", ")
                          : "";
                        const hasJuz =
                          jp.juz !== undefined && jp.juz !== null && String(jp.juz).trim() !== "";
                        return (
                          <div key={idx} className="flex items-center gap-1.5">
                            <span className="font-bold theme-accent shrink-0">
                              {hasJuz ? `Juz ${jp.juz}:` : "Pages:"}
                            </span>
                            <span className="theme-text-primary font-medium truncate">
                              {rangesStr || "—"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-xs font-mono theme-text-secondary opacity-60">—</span>
                  )}
                </div>

                {/* 4. Compact 3-Metric Strip (Pages / Mistakes / Stucks) */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="py-2 px-2 rounded-2xl bg-[var(--accent-main)]/8">
                    <span className="text-[10px] theme-text-secondary block font-semibold">{t("pagesLabel", "Pages")}</span>
                    <span className="text-sm font-extrabold font-mono theme-accent">
                      {formatNumber(getTotalPages(report), { useGrouping: false })}
                    </span>
                  </div>

                  <div
                    className={`py-2 px-2 rounded-2xl ${
                      mistakes.length > 0 ? "bg-rose-500/10" : "theme-bg-app"
                    }`}
                  >
                    <span className="text-[10px] theme-text-secondary block font-semibold">{t("mistakes", "Mistakes")}</span>
                    <span
                      className={`text-sm font-extrabold font-mono ${
                        mistakes.length > 0 ? "text-rose-500" : "theme-text-secondary"
                      }`}
                    >
                      {formatNumber(mistakes.length, { useGrouping: false })}
                    </span>
                  </div>

                  <div
                    className={`py-2 px-2 rounded-2xl ${
                      stucks.length > 0 ? "bg-amber-500/10" : "theme-bg-app"
                    }`}
                  >
                    <span className="text-[10px] theme-text-secondary block font-semibold">{t("stucks", "Stucks")}</span>
                    <span
                      className={`text-sm font-extrabold font-mono ${
                        stucks.length > 0 ? "text-amber-600 dark:text-amber-400" : "theme-text-secondary"
                      }`}
                    >
                      {formatNumber(stucks.length, { useGrouping: false })}
                    </span>
                  </div>
                </div>

                {/* 5. Optional Teacher Comment */}
                {report.comment && report.comment.trim() && (
                  <p
                    className={`text-xs theme-text-secondary italic leading-relaxed px-3 py-2 rounded-2xl theme-bg-app cursor-pointer break-words ${
                      isCommentExpanded ? "" : "line-clamp-2"
                    }`}
                    onClick={() => toggleCommentExpand(reportKey)}
                    title="Click to toggle full comment"
                  >
                    {report.comment.trim()}
                  </p>
                )}
              </div>

              {/* 6. Clean Borderless Footer (Edit/Delete live inside 3-dot ActionMenu) */}
              <div className="pt-2 flex items-center gap-2 min-w-0 truncate text-[11px] font-mono theme-text-secondary">
                <span className="font-bold theme-text-primary shrink-0">
                  {report.report_unique_id || `#${report.id}`}
                </span>
                <span className="opacity-35">·</span>
                <span className="truncate">{teacherLabel}</span>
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
          itemLabel={t("reportsItemLabel", "reports")}
        />
      )}
    </div>
  );
}
