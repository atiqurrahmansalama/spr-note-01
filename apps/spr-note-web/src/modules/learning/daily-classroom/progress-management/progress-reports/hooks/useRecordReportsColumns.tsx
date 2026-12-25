import React, { useMemo } from "react";
import { Column } from "@/components/ui/DataTable";
import { ChevronIcon, ChecklistIcon } from "@/components/ui/Icons";
import ActionMenu from "@/components/ui/ActionMenu";
import { ReportItem } from "../types";
import { ResolvedStudentMeta, getMistakesCount, getStucksCount } from "../utils/studentMetaResolver";
import { getReportDateTimeSortValue } from "../utils/tableSortUtils";
import { useTranslation } from "@/i18n";
import {
  StudentInfoCell,
  AcademicClassDeptCell,
  ReportDateTimeCell,
  ReportSessionPagesCell,
  MistakesStucksBadge,
  localizeNumericTokens,
} from "../components/sharedReportCells";
import { getReportMenuItems } from "../components/ReportContextMenu";
import { isReportUnsynced } from "@/utils/sync";

export interface UseRecordReportsColumnsOptions {
  t: (key: string, defaultText: string, params?: Record<string, any>) => string;
  resolveStudentMeta: (rep: ReportItem) => ResolvedStudentMeta;
  expandedIds: Set<number | string>;
  selectedIds: Set<number | string>;
  onToggleSelect?: (id: number | string, checked?: boolean) => void;
  handleToggleExpand: (id: number | string) => void;
  onCopyText?: (rep: ReportItem) => void;
  onExportCSV?: (rep: ReportItem) => void;
  onExportJSON?: (rep: ReportItem) => void;
  onPrintPDF?: (rep: ReportItem) => void;
  onEdit?: (rep: ReportItem) => void;
  onDelete?: (rep: ReportItem) => void;
  onSync?: (rep: ReportItem) => void;
}

/**
 * Enterprise column definitions hook for Record Reports flat data grid
 * Directly aligns with the 5+1 column architecture matching RecordReportExpandedCells.
 */
export function useRecordReportsColumns({
  t,
  resolveStudentMeta,
  expandedIds,
  selectedIds,
  onToggleSelect,
  handleToggleExpand,
  onCopyText,
  onExportCSV,
  onExportJSON,
  onPrintPDF,
  onEdit,
  onDelete,
  onSync,
}: UseRecordReportsColumnsOptions): Column<ReportItem>[] {
  const { formatNumber } = useTranslation("progressReports");
  return useMemo<Column<ReportItem>[]>(() => [
    {
      key: "student_name",
      header: t("studentAndId", "Student & ID"),
      sortable: true,
      align: "left",
      width: "190px",
      minWidth: "170px",
      headerClassName: "!pl-0",
      cellClassName: "!pl-0",
      sortValue: (rep: ReportItem) => resolveStudentMeta(rep).name,
      render: (rep: ReportItem) => {
        const meta = resolveStudentMeta(rep);
        const hasPendingSync = isReportUnsynced(rep);
        return (
          <StudentInfoCell
            name={meta.name}
            meta={meta}
            hasPendingSync={hasPendingSync}
            t={t}
          />
        );
      },
    },
    {
      key: "className",
      header: t("deptClassSec", "Dept · Class · Sec"),
      sortable: true,
      align: "left",
      width: "220px",
      minWidth: "210px",
      sortValue: (rep: ReportItem) => resolveStudentMeta(rep).className,
      render: (rep: ReportItem) => {
        const meta = resolveStudentMeta(rep);
        return (
          <AcademicClassDeptCell
            className={meta.className}
            deptCode={meta.deptCode}
            sectionName={meta.sectionName}
            group={meta.group}
          />
        );
      },
    },
    {
      key: "date",
      header: t("dateTime", "Date & Time"),
      sortable: true,
      align: "left",
      width: "200px",
      minWidth: "190px",
      sortValue: (rep: ReportItem) => getReportDateTimeSortValue(rep),
      render: (rep: ReportItem) => (
        <ReportDateTimeCell
          date={rep.formattedReportDate || rep.formattedDate || "—"}
          time={rep.formattedGenerateTime || rep.formattedTime || rep.time || "—"}
        />
      ),
    },
    {
      key: "session_name",
      header: t("sessionAndPages", "Session & Pages"),
      sortable: true,
      align: "left",
      width: "155px",
      minWidth: "145px",
      sortValue: (rep: ReportItem) => rep.session_name || "",
      render: (rep: ReportItem) => (
        <ReportSessionPagesCell
          sessionName={rep.session_name}
          totalPages={rep.totalPages || 0}
          report={rep}
        />
      ),
    },
    {
      key: "errors",
      header: t("mistakesAndStucks", "Mistakes & Stucks"),
      sortable: true,
      align: "left",
      width: "145px",
      minWidth: "135px",
      sortValue: (rep: ReportItem) => {
        const m = rep.mistakesCount !== undefined ? rep.mistakesCount : getMistakesCount(rep);
        const s = rep.stucksCount !== undefined ? rep.stucksCount : getStucksCount(rep);
        return m + s;
      },
      render: (rep: ReportItem) => {
        const m = rep.mistakesCount !== undefined ? rep.mistakesCount : getMistakesCount(rep);
        const s = rep.stucksCount !== undefined ? rep.stucksCount : getStucksCount(rep);
        return <MistakesStucksBadge totalMistakes={m} totalStucks={s} t={t} />;
      },
    },
    {
      key: "actions",
      header: t("actions", "Actions"),
      align: "center",
      width: "68px",
      minWidth: "68px",
      maxWidth: "68px",
      headerClassName: "text-center",
      cellClassName: "text-center",
      render: (rep: ReportItem) => {
        const repKey = String(rep.id ?? rep.report_unique_id ?? "");
        const isExpanded = expandedIds.has(repKey);
        const isCurrentSelected = rep.id ? selectedIds.has(rep.id) : false;

        const actionItems = getReportMenuItems({
          report: rep,
          t,
          onSync,
          onCopyText,
          onExportCSV,
          onExportJSON,
          onPrintPDF,
          onEdit,
          onDelete,
          extraItems: [
            {
              label: isCurrentSelected ? t("deselectRecord", "Deselect") : t("selectRecord", "Select"),
              icon: ChecklistIcon,
              onClick: () => rep.id && onToggleSelect?.(rep.id),
            },
            {
              label: isExpanded ? t("collapseDetails", "Collapse Details") : t("expandDetails", "Expand Details"),
              icon: ChevronIcon,
              onClick: () => handleToggleExpand(repKey),
            },
          ],
        });

        return (
          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleExpand(repKey);
              }}
              className="p-1.5 rounded-lg theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated transition cursor-pointer"
              title={isExpanded ? t("collapseDetails", "Collapse Details") : t("expandDetails", "Expand Details")}
            >
              <ChevronIcon isOpen={isExpanded} className="w-3.5 h-3.5" />
            </button>
            <ActionMenu
              size="xs"
              variant="ghost"
              buttonClassName="p-1 rounded-lg theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated transition cursor-pointer"
              title={rep.student_name || t("studentFallback", "Student")}
              subtitle={`${localizeNumericTokens(rep.formattedDate || t("dateFallback", "Date"), formatNumber)} · ${rep.session_name || t("sessionFallback", "Session")}`}
              items={actionItems}
              ariaLabel={t("reportOptions", "Report Options")}
            />
          </div>
        );
      },
    },
  ], [
    t,
    formatNumber,
    resolveStudentMeta,
    expandedIds,
    selectedIds,
    onToggleSelect,
    handleToggleExpand,
    onCopyText,
    onExportCSV,
    onExportJSON,
    onPrintPDF,
    onEdit,
    onDelete,
    onSync,
  ]);
}
