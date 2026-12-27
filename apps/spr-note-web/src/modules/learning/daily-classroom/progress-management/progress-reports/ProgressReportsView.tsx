import React, { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/context/ToastContext";
import { formatDate } from "@/utils/reportGenerator";
import {
  CloudIcon,
  UsersIcon,
  RefreshIcon,
  TrashIcon,
  CopyIcon,
  TableIcon,
  Squares2X2Icon,
  TrendingUpIcon,
  ChevronIcon,
  DotsVerticalIcon,
  FilterIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  CloseIcon,
  SpinnerIcon,
} from "@/components/ui/Icons";
import ActionMenu, { ActionMenuItem } from "@/components/ui/ActionMenu";
import { ConfirmModal } from "@/components/ui/Modal";
import { useTranslation } from "@/i18n";
import CustomSelect from "@/components/ui/CustomSelect";
import IconButton from "@/components/ui/IconButton";
import SelectionActionBar from "@/components/ui/SelectionActionBar";
import { DateRangePicker } from "@/components/selectors";
import SegmentedSwitch, { SegmentedSwitchOption } from "@/components/ui/SegmentedSwitch";
import DailyClassroomFilterControls from "../../components/DailyClassroomFilterControls";
import { StudentSelector } from "../../components";
import { ProgressAnalyticsDashboard } from "../../components/progress-analytics";
import { isReportUnsynced } from "@/utils/sync";
import { normalizeToISODate, getClassId } from "../../utils/dailyClassroomUtils";
import { useAcademicData } from "@/hooks/useAcademicData";
import { DAILY_PROGRESS_SCOPE_ID } from "../daily-progress/dailyProgressDocLabKeys";
import { useAcademicLookupMaps } from "./utils/studentMetaResolver";
import { mapReportItemToDailyProgressData } from "./utils/reportDocLabAdapter";
import { useTenant } from "@/context/TenantContext";
import { useFeatureControl } from "@/context/FeatureControlContext";
import { useAuth } from "@/context/AuthContext";
import { students as studentStore } from "@/utils/localStore";
import {
  RecordReportsTable,
  RecordReportsCardGrid,
  StudentGroupedTable,
  StudentGroupedCardGrid,
  ReportContextMenu,
  SyncErrorsAlertBanner,
  ReportsTableSkeleton,
} from "./components";
import {
  useProgressReportsData,
  useProgressReportsFilters,
  getDefaultLastMonthRange,
} from "./hooks";
import {
  ProgressReportsViewProps,
  ReportItem,
  StudentGroupedItem,
  ContextMenuState,
} from "./types";

// Preloadable DocLab Quick Report Modal for 0ms perceived latency on Copy Report
const loadDocLabModal = () => import("@/components/print/DocLabQuickReportModal");
const DocLabQuickReportModal = lazy(loadDocLabModal);

export default function ProgressReportsView({
  hideHeader = false,
  isEmbedded = false,
  className = "",
  filterProps = null,
  defaultReportView,
}: ProgressReportsViewProps) {
  const { t, formatNumber } = useTranslation("progressReports");
  const { showToast } = useToast();
  const { activeTenantId } = useTenant();
  const academicData: any = useAcademicData() || {};
  const academicLookupMaps = useAcademicLookupMaps();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  const [copyReportModalRecords, setCopyReportModalRecords] = useState<Record<string, string>[] | null>(null);
  const [copyReportModalTitle, setCopyReportModalTitle] = useState<string>("");

  // Preload DocLabQuickReportModal & templates on idle so Copy Report opens with 0ms perceived latency
  useEffect(() => {
    const timer = setTimeout(() => {
      loadDocLabModal().catch(() => {});
      import("@/components/print/docxTemplateEngine")
        .then((mod) => {
          mod.fetchCloudDocxTemplates().catch(() => {});
        })
        .catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, []);

  // Controlled Date Range state (defaults to Last 1 Month so initial fetch never loads all-time history)
  const [startDate, setStartDate] = useState<string>(() => getDefaultLastMonthRange().startDate);
  const [endDate, setEndDate] = useState<string>(() => getDefaultLastMonthRange().endDate);

  // 1. Data management hook (IndexedDB caching, sync queue, multi-endpoint API, permanent delete)
  const {
    reportsList,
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
  } = useProgressReportsData({
    activeTenantId,
    academicData,
    startDate,
    endDate,
    showToast,
  });

  const { isFeatureEnabled } = useFeatureControl();
  const { user: currentUser } = useAuth() as any;
  const canViewAnalytics = isFeatureEnabled("progress_reports_analytics");
  const canViewAllTeachers = isFeatureEnabled("progress_reports_view_all_teachers");

  // 2. Filters & Selection hook (Search, department/class/section, date boundaries, grouping)
  const {
    effectiveFilterProps,
    searchQuery,
    setSearchQuery,
    selectedStudentId,
    setSelectedStudentId,
    selectedGroupFilter,
    setSelectedGroupFilter,
    selectedSessionFilter,
    setSelectedSessionFilter,
    selectedTeacherFilter,
    setSelectedTeacherFilter,
    selectedIds,
    isAllExpanded,
    handleToggleExpandAll,
    todayMaxDate,
    groupOptions,
    sessionOptions,
    selectedDeptFilter,
    selectedClsFilter,
    selectedSecFilter,
    filterUnsyncedOnly,
    setFilterUnsyncedOnly,
    filteredReports,
    studentGroupedData,
    toggleSelectAll,
    toggleSelectReport,
    handleBatchSelect,
    handleDeselectAll,
    handleResetAllFilters,
  } = useProgressReportsFilters({
    reportsList,
    filterProps,
    academicData,
    canViewAllTeachers,
    currentUser,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    showToast,
  });

  const [showSyncErrorsPanel, setShowSyncErrorsPanel] = useState<boolean>(true);

  // Authoritative Derived Sync Errors: keeps track of any failed sync reports persistently
  const derivedSyncErrors = useMemo(() => {
    if (syncErrors && syncErrors.length > 0) return syncErrors;
    const failedFromList = reportsList.filter(
      (r) => (r.sync_status === "FAILED" || (r.sync_error && isReportUnsynced(r)))
    );
    if (failedFromList.length === 0) return [];
    return failedFromList.map((r) => ({
      id: r.id || r.report_unique_id,
      report_unique_id: r.report_unique_id,
      student_name: r.student_name || "Record",
      reason: r.sync_error || "An unexpected internal server error occurred (HTTP 500)",
      status: 500,
    }));
  }, [syncErrors, reportsList]);

  // Dropdown Menu items for the 3-dots action menu next to Record Reports / By Student
  const viewSettingsMenuItems = useMemo<ActionMenuItem[]>(() => {
    const items: ActionMenuItem[] = [
      {
        id: "filter_unsynced",
        label: filterUnsyncedOnly
          ? t("showAllReports", "Show All Reports")
          : t("showUnsyncedOnly", "Show Unsynced Only"),
        icon: filterUnsyncedOnly ? CheckCircleIcon : FilterIcon,
        badge: pendingSyncCount > 0 ? formatNumber(pendingSyncCount, { useGrouping: false }) : undefined,
        badgeClassName: filterUnsyncedOnly
          ? "!bg-amber-500 !text-black font-bold"
          : "!theme-bg-amber/20 !text-amber-500 font-bold",
        onClick: () => {
          setFilterUnsyncedOnly((prev) => !prev);
          if (!filterUnsyncedOnly) {
            showToast(
              pendingSyncCount > 0
                ? t("filteringUnsyncedToast", "Filtering {{count}} unsynced report(s)", {
                    count: formatNumber(pendingSyncCount, { useGrouping: false }),
                  })
                : t("noUnsyncedToast", "No unsynced reports found"),
              "info"
            );
          } else {
            showToast(t("showingAllToast", "Showing all reports"), "info");
          }
        },
      },
    ];

    if (pendingSyncCount > 0 && !offline) {
      items.push({
        id: "sync_all_db",
        label: isSyncing
          ? t("syncing", "Syncing to DB...")
          : t("syncAllToDb", "Sync All to Database"),
        icon: isSyncing ? RefreshIcon : CloudIcon,
        iconClassName: isSyncing ? "animate-spin text-amber-400" : "text-amber-400",
        disabled: loading || isSyncing,
        badge: formatNumber(pendingSyncCount, { useGrouping: false }),
        badgeClassName: "!bg-amber-500/20 !text-amber-500 font-bold",
        onClick: () => handleSyncOfflineReports(),
      });
    }

    if (derivedSyncErrors.length > 0) {
      items.push({
        id: "view_sync_errors",
        label: showSyncErrorsPanel
          ? t("hideSyncIssues", "Hide Sync Issues")
          : t("viewSyncIssues", "View Sync Issues ({{count}})", {
              count: formatNumber(derivedSyncErrors.length, { useGrouping: false }),
            }),
        icon: AlertTriangleIcon,
        iconClassName: "text-rose-400",
        badge: formatNumber(derivedSyncErrors.length, { useGrouping: false }),
        badgeClassName: "!bg-rose-500/20 !text-rose-400 font-bold",
        onClick: () => setShowSyncErrorsPanel((prev) => !prev),
      });
    }

    return items;
  }, [
    filterUnsyncedOnly,
    pendingSyncCount,
    offline,
    isSyncing,
    loading,
    derivedSyncErrors.length,
    showSyncErrorsPanel,
    t,
    formatNumber,
    setFilterUnsyncedOnly,
    showToast,
    handleSyncOfflineReports,
  ]);

  // View modes resolution: "RECORD_REPORTS" | "STUDENT_VIEW" synced with URL
  const getResolvedViewMode = useCallback((): "RECORD_REPORTS" | "STUDENT_VIEW" => {
    const p = window.location.pathname.toLowerCase();
    if (p.includes("/by-student")) return "STUDENT_VIEW";
    if (p.includes("/records")) return "RECORD_REPORTS";
    if (defaultReportView) return defaultReportView;
    return "RECORD_REPORTS";
  }, [defaultReportView]);

  const [viewMode, setViewMode] = useState<"RECORD_REPORTS" | "STUDENT_VIEW">(getResolvedViewMode);

  // Keep viewMode synchronized when browser navigation (back/forward) occurs
  useEffect(() => {
    const handlePopState = () => {
      const resolved = getResolvedViewMode();
      setViewMode((prev) => (prev !== resolved ? resolved : prev));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [getResolvedViewMode]);

  // Memoized stable options for the view mode switch to prevent reference re-creation
  const reportViewOptions = useMemo<SegmentedSwitchOption<"RECORD_REPORTS" | "STUDENT_VIEW">[]>(
    () => [
      {
        value: "RECORD_REPORTS",
        label: t("recordReportsTab", "Record Reports"),
        icon: CloudIcon,
      },
      {
        value: "STUDENT_VIEW",
        label: t("byStudentTab", "By Student"),
        icon: UsersIcon,
      },
    ],
    [t]
  );

  // Zero-flicker view mode switcher
  const handleViewModeChange = useCallback((newMode: "RECORD_REPORTS" | "STUDENT_VIEW") => {
    setViewMode(newMode);
    const targetSub = newMode === "STUDENT_VIEW" ? "by-student" : "records";
    const p = window.location.pathname.toLowerCase();
    let targetPath = `/studies/progress-reports/${targetSub}`;
    if (p.includes("/by-student") || p.includes("/records")) {
      targetPath = window.location.pathname.replace(/\/by-student|\/records/i, `/${targetSub}`);
    } else if (p.includes("/progress-reports")) {
      targetPath = `${window.location.pathname.replace(/\/$/, "")}/${targetSub}`;
    }
    const finalUrl = `${targetPath}${window.location.search}`;
    // Using window.history.replaceState avoids router remounting that caused flicker
    window.history.replaceState(null, "", finalUrl);
  }, []);

  // Layout mode: "table" | "card" (persisted across sessions)
  const [layoutMode, setLayoutMode] = useState<"table" | "card">(() => {
    try {
      return (localStorage.getItem("spr_progress_reports_layout") as "table" | "card") || "table";
    } catch {
      return "table";
    }
  });

  const handleLayoutModeChange = (mode: "table" | "card") => {
    setLayoutMode(mode);
    try {
      localStorage.setItem("spr_progress_reports_layout", mode);
    } catch {}
  };

  // Collapsible Analytics State (persisted & synced with ?analytics=true)
  const [showAnalytics, setShowAnalytics] = useState<boolean>(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("analytics") === "true") return true;
      return localStorage.getItem("spr_progress_reports_show_analytics") === "true";
    } catch {
      return false;
    }
  });

  const handleToggleAnalytics = () => {
    setShowAnalytics((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("spr_progress_reports_show_analytics", String(next));
      } catch {}
      return next;
    });
  };

  const effectiveShowAnalytics = canViewAnalytics && showAnalytics;

  // Context Menu state
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const getActiveTargetReports = useCallback((targetReports: any = null): ReportItem[] => {
    if (Array.isArray(targetReports)) return targetReports;
    if (targetReports && typeof targetReports === "object" && !Array.isArray(targetReports)) {
      return [targetReports];
    }
    if (selectedIds.size > 0) {
      return filteredReports.filter((r) => {
        const id = r.id;
        const uniqId = r.report_unique_id;
        const srvId = r.server_id;
        return (
          (id !== undefined && id !== null && (selectedIds.has(id) || selectedIds.has(String(id)) || (!isNaN(Number(id)) && selectedIds.has(Number(id))))) ||
          (uniqId && (selectedIds.has(uniqId) || selectedIds.has(String(uniqId)))) ||
          (srvId !== undefined && srvId !== null && (selectedIds.has(srvId) || selectedIds.has(String(srvId)) || (!isNaN(Number(srvId)) && selectedIds.has(Number(srvId)))))
        );
      });
    }
    return filteredReports;
  }, [selectedIds, filteredReports]);

  // Context Menu triggers
  const handleContextMenu = (e: React.MouseEvent, report: ReportItem) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      report,
      targetList: [report],
    });
  };

  const handleStudentContextMenu = (e: React.MouseEvent, studentObj: StudentGroupedItem) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      report: studentObj.reports[0] || { student_name: studentObj.student_name, session_name: "All Student Reports" },
      targetList: studentObj.reports,
    });
  };

  // Action: Open Daily Progress DocLab Modal (single report or multi-selected reports joined by `--`)
  const handleCopyTextReport = useCallback(
    (target: any) => {
      const reportsToCopy = getActiveTargetReports(target);
      if (reportsToCopy.length === 0) return;

      const mappedRecords = reportsToCopy.map((rep) =>
        mapReportItemToDailyProgressData(rep, academicLookupMaps)
      );
      const modalTitle =
        reportsToCopy.length === 1
          ? `${mappedRecords[0]["student-name"] || "Daily Progress"} — Report`
          : `${reportsToCopy.length} Progress Reports`;

      setCopyReportModalTitle(modalTitle);
      setCopyReportModalRecords(mappedRecords);
    },
    [getActiveTargetReports, academicLookupMaps]
  );

  // Edit single report
  const handleEditReport = (rep: ReportItem) => {
    const isBook = Boolean(
      rep.mode === "BOOK" ||
      rep.progress_mode === "BOOK" ||
      rep.curriculum_book_name ||
      rep.book_name ||
      rep.book_title ||
      rep.lesson_title ||
      rep.lesson_covered ||
      (Array.isArray(rep.bookPageData) && rep.bookPageData.length > 0)
    );
    const targetMode = isBook ? "book" : "quran";
    const rawDate = rep.report_date || rep.isoDateOnly || rep.date || rep.record_date || rep.selectedDate;
    const normalizedDate = normalizeToISODate(rawDate);
    const query = normalizedDate ? `?date=${encodeURIComponent(normalizedDate)}` : "";

    const editPayload = { ...rep, _returnToTab: "PROGRESS_ASSESSMENT" };
    localStorage.setItem("spr_daily_progress_mode", isBook ? "BOOK" : "QURAN");
    localStorage.setItem("spr_editing_report", JSON.stringify(editPayload));
    window.dispatchEvent(new CustomEvent("spr_daily_progress_mode_change", { detail: isBook ? "BOOK" : "QURAN" }));
    window.dispatchEvent(new CustomEvent("spr_edit_report", { detail: editPayload }));
    if (!isEmbedded) {
      navigate(`/studies/daily-progress/${targetMode}${query}`);
    }
    showToast(`Loaded report for "${rep.student_name}" for editing!`, "info");
  };

  // Batch delete selected reports
  const handleBatchDeleteReports = () => {
    const selected = getActiveTargetReports();
    if (selected.length === 0) return;
    setReportToDelete(selected);
  };

  // Reusable Analytics Toggle Button (always anchored first on the far left)
  const renderAnalyticsButton = () => {
    if (!canViewAnalytics) return null;
    return (
      <button
        type="button"
        onClick={handleToggleAnalytics}
        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border-0 transition flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 select-none ${
          effectiveShowAnalytics
            ? "theme-bg-accent theme-accent-text"
            : "theme-bg-sub hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary"
        }`}
        title={effectiveShowAnalytics ? t("hideAnalytics", "Hide Analytics") : t("showAnalytics", "Show Analytics")}
      >
        <TrendingUpIcon className="w-3.5 h-3.5 shrink-0" />
        <span>{effectiveShowAnalytics ? t("hideAnalytics", "Hide Analytics") : t("analytics", "Analytics")}</span>
        <ChevronIcon isOpen={effectiveShowAnalytics} className="w-3 h-3 shrink-0" />
      </button>
    );
  };

  // Reusable Table Action Toolbar
  const renderTableActionToolbar = (options?: {
    showAnalyticsControls?: boolean;
    moreButton?: React.ReactNode;
  }) => {
    if (selectedIds.size > 0) {
      const activeTargets = getActiveTargetReports();
      const unsyncedTargets = activeTargets.filter(isReportUnsynced);
      const hasUnsynced = unsyncedTargets.length > 0;

      const actions = [
        ...(hasUnsynced
          ? [
              {
                id: "sync",
                label: t("syncToDbCount", "Sync to DB ({{count}})", {
                  count: formatNumber(unsyncedTargets.length, { useGrouping: false }),
                }),
                shortLabel: t("syncToDbCount", "Sync to DB ({{count}})", {
                  count: formatNumber(unsyncedTargets.length, { useGrouping: false }),
                }),
                icon: CloudIcon,
                variant: "sub" as const,
                disabled: offline || isSyncing,
                loading: isSyncing,
                onClick: () => handleSyncSelectedReports(unsyncedTargets),
              },
            ]
          : []),
        {
          id: "copy",
          label: t("copyReportCount", "Copy Report ({{count}})", {
            count: formatNumber(selectedIds.size, { useGrouping: false }),
          }),
          shortLabel: t("copyReport", "Copy Report"),
          icon: CopyIcon,
          variant: "sub" as const,
          onClick: () => handleCopyTextReport(activeTargets),
        },
        {
          id: "delete",
          label: t("deleteCount", "Delete ({{count}})", {
            count: formatNumber(selectedIds.size, { useGrouping: false }),
          }),
          shortLabel: t("deleteCount", "Delete ({{count}})", {
            count: formatNumber(selectedIds.size, { useGrouping: false }),
          }),
          icon: TrashIcon,
          variant: "danger" as const,
          disabled: isDeleting,
          onClick: handleBatchDeleteReports,
        },
      ];

      return (
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex-1 min-w-0">
            <SelectionActionBar
              fullWidth={true}
              bordered={false}
              selectedCount={selectedIds.size}
              totalCount={filteredReports.length}
              onToggleSelectAll={toggleSelectAll}
              onClearSelection={handleDeselectAll}
              actions={actions}
            />
          </div>
          {options?.moreButton && (
            <div className="flex items-center gap-2 ml-auto shrink-0">
              {options.moreButton}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full">
        {/* Left: [Analytics / Hide Analytics] -> [Expand All] -> [Cards/Table] -> [Refresh] -> [Sync to DB] */}
        <div className="flex items-center flex-wrap gap-2">
          {options?.showAnalyticsControls && renderAnalyticsButton()}

          {/* Expand All / Collapse All Button when Analytics is Expanded */}
          {effectiveShowAnalytics && (
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold theme-bg-sub border-0 hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary transition flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 select-none"
              title={isAllExpanded ? t("collapseAll", "Collapse All") : t("expandAll", "Expand All")}
            >
              <ChevronIcon isOpen={isAllExpanded} className="w-3.5 h-3.5 shrink-0" />
              <span>{isAllExpanded ? t("collapseAll", "Collapse All") : t("expandAll", "Expand All")}</span>
            </button>
          )}

          {/* Single Toggle Button for Cards / Table View */}
          <button
            type="button"
            onClick={() => handleLayoutModeChange(layoutMode === "card" ? "table" : "card")}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold theme-bg-sub border-0 hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary transition flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 select-none"
            title={layoutMode === "card" ? t("switchToTable", "Switch to Table View") : t("switchToCards", "Switch to Cards View")}
          >
            {layoutMode === "card" ? (
              <>
                <TableIcon className="w-3.5 h-3.5 theme-accent" />
                <span>{t("tableView", "Table")}</span>
              </>
            ) : (
              <>
                <Squares2X2Icon className="w-3.5 h-3.5 theme-accent" />
                <span>{t("cardsView", "Cards")}</span>
              </>
            )}
          </button>

          {pendingSyncCount > 0 && !offline && (
            <button
              type="button"
              onClick={handleSyncOfflineReports}
              disabled={loading || isSyncing}
              className="py-1 px-3 rounded-xl text-xs font-semibold theme-bg-amber/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-2xs"
              title="Sync offline reports to database"
            >
              {isSyncing ? (
                <SpinnerIcon className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <CloudIcon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {isSyncing
                  ? t("syncing", "Syncing to DB...")
                  : t("syncToDbCount", "Sync to DB ({{count}})", {
                      count: formatNumber(pendingSyncCount, { useGrouping: false }),
                    })}
              </span>
            </button>
          )}
        </div>

        {/* Right: [Unsynced Chip] -> [More] -> [Record Reports | By Student] -> [3-Dots Menu] */}
        <div className="flex items-center justify-end flex-wrap gap-2 sm:ml-auto shrink-0">
          {filterUnsyncedOnly && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 dark:text-amber-400 text-xs font-semibold shadow-2xs animate-fade-in shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <span>
                {t("unsyncedOnly", "Unsynced Only")} ({formatNumber(filteredReports.length, { useGrouping: false })})
              </span>
              <button
                type="button"
                onClick={() => setFilterUnsyncedOnly(false)}
                className="ml-0.5 p-0.5 rounded-md hover:bg-amber-500/20 text-amber-500 hover:text-amber-300 transition cursor-pointer"
                title={t("clearFilter", "Clear Unsynced Filter")}
              >
                <CloseIcon className="w-3 h-3" />
              </button>
            </div>
          )}

          {options?.moreButton}

          <SegmentedSwitch<"RECORD_REPORTS" | "STUDENT_VIEW">
            value={viewMode}
            onChange={handleViewModeChange}
            options={reportViewOptions}
          />

          <ActionMenu
            align="right"
            variant="surface"
            size="sm"
            showChevron={false}
            icon={DotsVerticalIcon}
            buttonClassName="h-9 w-9 p-0 rounded-xl"
            items={viewSettingsMenuItems}
          />
        </div>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`w-full ${isEmbedded ? "" : "max-w-6xl mx-auto"} space-y-4 theme-text-primary flex flex-col items-stretch justify-start text-left ${
        isEmbedded ? "py-1 px-0" : "py-4 px-3 sm:px-6"
      } ${className}`}
    >
      {/* 1. Primary Filter Controls */}
      <DailyClassroomFilterControls
        showCardWrapper={true}
        collapsible={true}
        includeHierarchyInPrimary={true}
        defaultExpanded={false}
        storageKey={`spr_progress_reports_filters_expanded_${activeTenantId || 'default'}`}
        filterProps={effectiveFilterProps}
        showPeriodSwitcher={false}
        hasTeachers={true}
        allowAllTeachers={canViewAllTeachers}
        departmentLabel={t("departmentLabel", "Department")}
        classLabel={t("classLabel", "Class")}
        sectionLabel={t("sectionLabel", "Section")}
        groupLabel={t("groupLabel", "Group")}
        teacherLabel={t("teacherLabel", "Teacher")}
        departmentPlaceholder={t("selectDepartmentPlaceholder", "Select Department...")}
        classPlaceholder={t("selectClassPlaceholder", "Select Class...")}
        sectionPlaceholder={t("selectSectionPlaceholder", "Select Section...")}
        groupPlaceholder={t("allGroups", "All Groups")}
        teacherPlaceholder={t("selectTeacherPlaceholder", "Select Teacher...")}
        selectedTeacherId={selectedTeacherFilter}
        onTeacherChange={(tId: any) => {
          if (!canViewAllTeachers && currentUser?.id) {
            setSelectedTeacherFilter(String(currentUser.id));
            return;
          }
          setSelectedTeacherFilter(tId ? String(tId) : "ALL");
        }}
        searchControl={
          <StudentSelector
            studentName={searchQuery}
            studentId={selectedStudentId}
            departmentId={selectedDeptFilter}
            classId={selectedClsFilter}
            sectionId={selectedSecFilter}
            size="md"
            label={t("studentLabel", "Student")}
            actionLabel={null}
            actionTo={null}
            searchFields="nameAndRoll"
            placeholder={t("searchStudentPlaceholder", "Search by name or roll...")}
            onStudentSelect={(selected) => {
              if (!selected) {
                setSearchQuery("");
                setSelectedStudentId(null);
                return;
              }

              let chosenName = "";
              let studentId = "";
              let studentObj: any = null;

              if (typeof selected === "string") {
                chosenName = selected;
              } else {
                chosenName = selected.label || selected.name || "";
                studentId = selected.id ? String(selected.id) : "";
                studentObj = selected.originalData || selected;
              }

              setSearchQuery(chosenName);
              setSelectedStudentId(studentId || null);

              // Auto-fill Department, Class, and Section based on selected student (Point 4)
              const allCandidates = [
                ...(academicData?.students || []),
                ...(studentStore?.getAll?.() || []),
              ];

              let matchedProfile = studentObj;
              if (studentId) {
                const found = allCandidates.find((s: any) => String(s.id) === studentId);
                if (found) matchedProfile = { ...found, ...studentObj };
              } else if (chosenName) {
                const q = chosenName.toLowerCase().trim();
                const found = allCandidates.find(
                  (s: any) => (s.name_en || s.name || s.label || "").toLowerCase().trim() === q
                );
                if (found) matchedProfile = found;
              }

              if (matchedProfile) {
                // 1. Resolve Section
                let candSecId =
                  matchedProfile.student_section ||
                  matchedProfile.section_id ||
                  matchedProfile.section ||
                  "";
                if (typeof candSecId === "object") candSecId = candSecId?.id || "";
                candSecId = candSecId ? String(candSecId) : "";

                // 2. Resolve Class
                let candClassId =
                  matchedProfile.student_class ||
                  matchedProfile.class_id ||
                  matchedProfile.academic_class ||
                  matchedProfile.academic_class_id ||
                  "";
                if (typeof candClassId === "object") candClassId = candClassId?.id || "";
                candClassId = candClassId ? String(candClassId) : "";

                if (!candClassId && candSecId) {
                  const secObj = (academicData?.sections || []).find((s: any) => String(s.id) === candSecId);
                  if (secObj) {
                    candClassId = getClassId(secObj);
                  }
                }

                // 3. Resolve Department
                let candDeptId =
                  matchedProfile.department ||
                  matchedProfile.department_id ||
                  matchedProfile.dept_id ||
                  "";
                if (typeof candDeptId === "object") candDeptId = candDeptId?.id || "";
                candDeptId = candDeptId ? String(candDeptId) : "";

                if (!candDeptId && candClassId) {
                  const classObj = (academicData?.classes || []).find((c: any) => String(c.id) === candClassId);
                  if (classObj) {
                    candDeptId = String(classObj.department || classObj.department_id || "");
                  }
                }

                // Apply to Progress Reports independent hierarchy filters
                if (effectiveFilterProps?.onBatchHierarchyChange) {
                  effectiveFilterProps.onBatchHierarchyChange({
                    departmentId: candDeptId,
                    classId: candClassId,
                    sectionId: candSecId,
                  });
                } else {
                  if (candDeptId && effectiveFilterProps?.onDepartmentChange) {
                    effectiveFilterProps.onDepartmentChange(candDeptId);
                  }
                  if (candClassId && effectiveFilterProps?.onClassChange) {
                    effectiveFilterProps.onClassChange(candClassId);
                  }
                  if (candSecId && effectiveFilterProps?.onSectionChange) {
                    effectiveFilterProps.onSectionChange(candSecId);
                  }
                }
              }
            }}
          />
        }
        sessionControl={
          <CustomSelect
            label={t("sessionLabel", "Session")}
            placeholder={t("allSessions", "All Sessions")}
            options={sessionOptions}
            value={selectedSessionFilter === "ALL" ? "" : selectedSessionFilter}
            onChange={(val: any) => {
              const selectedVal = typeof val === "object" ? (val?.value || val?.id) : val;
              setSelectedSessionFilter(selectedVal || "ALL");
            }}
            size="md"
          />
        }
        customDateComponent={({ isTimezoneEnabled, effectiveTimezone, timezoneLink }: any) => (
          <DateRangePicker
            label={t("dateRangeLabel", "Date Range")}
            showTimezone={isTimezoneEnabled}
            timeZone={effectiveTimezone}
            timezoneLink={timezoneLink}
            actionLabel={null}
            startDate={startDate}
            endDate={endDate}
            onRangeSelect={(start: string, end: string) => {
              setStartDate(start);
              setEndDate(end);
            }}
            maxDate={todayMaxDate}
            isHijriEnabled={false}
            onReset={() => {
              const defaultRange = getDefaultLastMonthRange();
              setStartDate(defaultRange.startDate);
              setEndDate(defaultRange.endDate);
            }}
          />
        )}
      >
        {({ moreButton }: { moreButton: React.ReactNode }) => (
          <div className="pt-2.5 border-t theme-border-light w-full">
            {effectiveShowAnalytics ? (
              <div className="flex items-center justify-between gap-2 flex-wrap w-full">
                {/* Left: Hide Analytics (Global Refresh in header drives sync & reload) */}
                <div className="flex items-center flex-wrap gap-2">
                  {renderAnalyticsButton()}
                </div>

                {/* Right: More / Hide More button (always anchored on the right) */}
                {moreButton && (
                  <div className="flex items-center justify-end gap-2 ml-auto shrink-0">
                    {moreButton}
                  </div>
                )}
              </div>
            ) : (
              renderTableActionToolbar({
                showAnalyticsControls: true,
                moreButton,
              })
            )}
          </div>
        )}
      </DailyClassroomFilterControls>

      {/* 2. Real-Time Analytics & Trends Dashboard */}
      {effectiveShowAnalytics && (
        <ProgressAnalyticsDashboard
          reports={filteredReports}
          startDate={startDate}
          endDate={endDate}
          variant="full"
          collapsible={false}
          className="w-full"
        />
      )}



      {/* 2b. Sync Errors Alert Banner (Persistently displayed until all records sync cleanly) */}
      {showSyncErrorsPanel && derivedSyncErrors.length > 0 && (
        <SyncErrorsAlertBanner
          syncErrors={derivedSyncErrors}
          reportsList={reportsList}
          isSyncing={isSyncing}
          loading={loading}
          onRetrySync={handleSyncOfflineReports}
          onDismiss={() => {
            setSyncErrors(null);
            setShowSyncErrorsPanel(false);
          }}
          onEditReport={handleEditReport}
          onDeleteReport={handleDeleteReport}
        />
      )}

      {/* 2b. Offline Banner */}
      {offline && (
        <div className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border-0 text-amber-500 dark:text-amber-400 text-xs shadow-xs">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <span className="text-[11px] sm:text-xs">
            {t("offlineModeNotice", "Offline mode active — showing cached reports from LocalStorage.")}
          </span>
        </div>
      )}

      {/* 2c. Dedicated Table Controls Box when Analytics is Expanded */}
      {effectiveShowAnalytics && (
        <div className="w-full theme-bg-surface border-0 rounded-2xl p-2.5 sm:px-4 sm:py-2.5 shadow-xs select-none">
          {renderTableActionToolbar()}
        </div>
      )}

      {/* VIEW MODES */}
      {loading ? (
        <ReportsTableSkeleton layoutMode={layoutMode} />
      ) : (
        <>
          {viewMode === "RECORD_REPORTS" && (
            layoutMode === "table" ? (
              <RecordReportsTable
                reports={filteredReports}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelectReport}
                onBatchSelect={handleBatchSelect}
                onDeselectAll={handleDeselectAll}
                onContextMenu={handleContextMenu}
                onEdit={handleEditReport}
                onDelete={handleDeleteReport}
                onSync={handleSyncSingleReport}
                onCopyText={(rep) => handleCopyTextReport(rep)}
                onResetFilters={handleResetAllFilters}
                onRefresh={handleRefresh}
                isAllExpanded={isAllExpanded}
                onToggleExpandAll={handleToggleExpandAll}
                hideBatchToolbar={effectiveShowAnalytics}
              />
            ) : (
              <RecordReportsCardGrid
                reports={filteredReports}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelectReport}
                onBatchSelect={handleBatchSelect}
                onDeselectAll={handleDeselectAll}
                onContextMenu={handleContextMenu}
                onEdit={handleEditReport}
                onDelete={handleDeleteReport}
                onSync={handleSyncSingleReport}
                onCopyText={(rep) => handleCopyTextReport(rep)}
                onResetFilters={handleResetAllFilters}
                onRefresh={handleRefresh}
                isAllExpanded={isAllExpanded}
                onToggleExpandAll={handleToggleExpandAll}
                hideBatchToolbar={effectiveShowAnalytics}
              />
            )
          )}

          {viewMode === "STUDENT_VIEW" && (
            layoutMode === "table" ? (
              <StudentGroupedTable
                studentGroupedData={studentGroupedData}
                reportsList={reportsList}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelectReport}
                onBatchSelect={handleBatchSelect}
                onDeselectAll={handleDeselectAll}
                onContextMenu={handleContextMenu}
                onStudentContextMenu={handleStudentContextMenu}
                onEdit={handleEditReport}
                onDelete={handleDeleteReport}
                onSync={handleSyncSingleReport}
                onCopyText={(rep) => handleCopyTextReport(rep)}
                onResetFilters={handleResetAllFilters}
                onRefresh={handleRefresh}
                isAllExpanded={isAllExpanded}
                onToggleExpandAll={handleToggleExpandAll}
                hideBatchToolbar={effectiveShowAnalytics}
              />
            ) : (
              <StudentGroupedCardGrid
                studentGroupedData={studentGroupedData}
                reportsList={reportsList}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelectReport}
                onBatchSelect={handleBatchSelect}
                onDeselectAll={handleDeselectAll}
                onContextMenu={handleContextMenu}
                onStudentContextMenu={handleStudentContextMenu}
                onEdit={handleEditReport}
                onDelete={handleDeleteReport}
                onSync={handleSyncSingleReport}
                onCopyText={(rep) => handleCopyTextReport(rep)}
                onResetFilters={handleResetAllFilters}
                onRefresh={handleRefresh}
                isAllExpanded={isAllExpanded}
                onToggleExpandAll={handleToggleExpandAll}
                hideBatchToolbar={effectiveShowAnalytics}
              />
            )
          )}
        </>
      )}

      {/* Right Click Popup Context Menu */}
      {contextMenu && (
        <ReportContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          report={contextMenu.report}
          targetList={contextMenu.targetList}
          onClose={() => setContextMenu(null)}
          onSync={handleSyncSingleReport}
          onCopyText={() => handleCopyTextReport(contextMenu.targetList || contextMenu.report)}
          onEdit={handleEditReport}
          onDelete={handleDeleteReport}
        />
      )}

      {/* Reusable Enterprise Delete Confirmation Modal */}
      {reportToDelete && (
        <ConfirmModal
          isOpen={Boolean(reportToDelete)}
          onClose={() => !isDeleting && setReportToDelete(null)}
          onConfirm={handleConfirmDelete}
          confirmLoading={isDeleting}
          title={
            Array.isArray(reportToDelete)
              ? t("deleteBatchReportsTitle", "Delete {{count}} Progress Reports", {
                  count: formatNumber(reportToDelete.length, { useGrouping: false }),
                })
              : t("deleteReportTitle", "Delete Progress Report")
          }
          subtitle={
            Array.isArray(reportToDelete)
              ? t(
                  "deleteBatchReportsSubtitle",
                  "Are you sure you want to permanently delete {{count}} selected progress reports? This action cannot be undone.",
                  { count: formatNumber(reportToDelete.length, { useGrouping: false }) }
                )
              : t(
                  "deleteReportSubtitle",
                  "Are you sure you want to delete report \"{{id}}\" for {{name}}?",
                  {
                    id: reportToDelete.report_unique_id || `#${reportToDelete.id}`,
                    name: reportToDelete.student_name,
                  }
                )
          }
          confirmText={t("delete", "Delete")}
          cancelText={t("cancel", "Cancel")}
          confirmVariant="danger"
          confirmIcon={TrashIcon}
          summaryItems={
            Array.isArray(reportToDelete)
              ? [
                  {
                    label: t("totalSelected", "Total Selected"),
                    value: t("reportsCount", "{{count}} Reports", {
                      count: formatNumber(reportToDelete.length, { useGrouping: false }),
                    }),
                  },
                ]
              : [
                  {
                    label: t("student", "Student"),
                    value: reportToDelete.student_name,
                    subLabel:
                      reportToDelete.student_unique_id ||
                      (reportToDelete.student_roll
                        ? `${t("roll", "Roll")} ${formatNumber(reportToDelete.student_roll, { useGrouping: false })}`
                        : undefined),
                  },
                  {
                    label: t("reportId", "Report ID"),
                    value: reportToDelete.report_unique_id || `#${reportToDelete.id}`,
                  },
                  {
                    label: t("date", "Date"),
                    value: formatDate(reportToDelete.date || reportToDelete.created_at || "").replace(
                      /\d+/g,
                      (d) => formatNumber(d, { useGrouping: false })
                    ),
                  },
                ]
          }
        />
      )}

      {/* DocLab Quick Report Modal (Identical logic & system as Daily Progress Make Report) */}
      {copyReportModalRecords && copyReportModalRecords.length > 0 && (
        <Suspense fallback={null}>
          <DocLabQuickReportModal
            isOpen={Boolean(copyReportModalRecords)}
            onClose={() => setCopyReportModalRecords(null)}
            scopeId={DAILY_PROGRESS_SCOPE_ID}
            scopeName="Daily Progress"
            title={copyReportModalTitle || "Daily Progress Report"}
            returnUrl="/studies/progress-reports/records"
            dataRecord={copyReportModalRecords[0]}
            dataRecords={copyReportModalRecords}
            separator={"\n\n--\n\n"}
            autoCopy={true}
          />
        </Suspense>
      )}
    </div>
  );
}
