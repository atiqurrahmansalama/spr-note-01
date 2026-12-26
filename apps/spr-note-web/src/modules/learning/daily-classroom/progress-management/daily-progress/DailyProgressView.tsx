import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense, lazy } from "react";
import { useLocation } from "react-router-dom";
import {
  DAILY_PROGRESS_SCOPE_ID,
  buildDailyProgressReportData,
} from "./dailyProgressDocLabKeys";

// Preloadable DocLab Quick Report Modal for 0ms perceived latency on Make Report
const loadDocLabModal = () => import("@/components/print/DocLabQuickReportModal");
const DocLabQuickReportModal = lazy(loadDocLabModal);
import { PageContainer } from "@/components/layout";
import { useToast } from "@/context/ToastContext";
import { useTenant } from "@/context/TenantContext";
import { useFont } from "@/context/useFont";
import { useUndoRedo } from "@/context/useUndoRedo";
import { useFeatureControl } from "@/context/FeatureControlContext";
import { useAcademicData } from "@/hooks/useAcademicData";
import DailyClassroomFilterControls from "../../components/DailyClassroomFilterControls";
import SegmentedSwitch from "@/components/ui/SegmentedSwitch";
import { getClassroomTodayDate } from "@/constants/calendarConstants";
import { classroomSettings } from "@/stores";

import type {
  DailyProgressViewProps,
  SectionVisibilityConfig,
} from "./types";
import {
  useReportForm,
  useDailyProgressHierarchy,
  useProgressDragReorder,
} from "./hooks";
import {
  DailyProgressSkeleton,
  EditModeBanner,
  DraftRecoveryBanner,
  StudentInputSection,
  SessionInputSection,
  LessonInputSection,
  BookSubjectInputSection,
  JuzPageSection,
  DetailSection,
  CommentSection,
} from "./components";
import { BookOpenIcon, LayersIcon } from "@/components/ui/Icons";
import { useDailyProgressTranslation } from "./locales";

// Re-export domain items and submodules for backward compatibility
export * from "./types";
export * from "./quranRules";
export * from "./hooks";
export * from "./components";

export default function DailyProgressView({
  timeZone,
  dateFormat,
  filterProps = null,
  isEmbedded = false,
  maxWidth = "medium",
  className = "",
}: DailyProgressViewProps) {
  const { showToast } = useToast();
  const { activeTenantId } = useTenant();
  const { activeFont, activeFontSize } = useFont();
  const { isFeatureEnabled, loading: featureLoading } = useFeatureControl();
  const { t } = useDailyProgressTranslation();

  const filterStorageKey = `spr_daily_progress_filters_expanded_${activeTenantId || 'default'}`;

  const [isFilterExpanded, setIsFilterExpanded] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(filterStorageKey);
      if (saved !== null) {
        return saved === 'true';
      }
    } catch {}
    return false; // Default: hidden/collapsed per user requirement
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(filterStorageKey);
      if (saved !== null) {
        setIsFilterExpanded(saved === 'true');
      } else {
        setIsFilterExpanded(false);
      }
    } catch {}
  }, [filterStorageKey]);

  const handleToggleFilterExpanded = useCallback((nextExpanded: boolean) => {
    setIsFilterExpanded(nextExpanded);
    try {
      localStorage.setItem(filterStorageKey, String(nextExpanded));
    } catch {}
  }, [filterStorageKey]);

  const isQuranAllowed = isFeatureEnabled("progress_mode_quran");
  const isBookAllowed = isFeatureEnabled("progress_mode_book");

  const sectionConfig: SectionVisibilityConfig = useMemo(
    () => ({
      headerDate: { enabled: isFeatureEnabled("headerDate") },
      studentSelect: { enabled: isFeatureEnabled("studentSelect") },
      sessionSelect: { enabled: isFeatureEnabled("sessionSelect") },
      juzPageInput: { enabled: isFeatureEnabled("juzPageInput") },
      mistakeTracker: { enabled: isFeatureEnabled("mistakeTracker") },
      stuckTracker: { enabled: isFeatureEnabled("stuckTracker") },
      commentSection: { enabled: isFeatureEnabled("commentSection") },
      actionButtons: { enabled: isFeatureEnabled("actionButtons") },
      pdfExport: { enabled: isFeatureEnabled("pdfExport") },
    }),
    [isFeatureEnabled]
  );

  const {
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
    handleJuzPageRefresh,
    handleBookPageReset,
    handleBookMistakeReset,
    handleBookStuckReset,
    handleUndo,
    handleRedo,
    canUndoDraft,
    canRedoDraft,
  } = useReportForm();

  const {
    departments,
    classes,
    sections,
    selectedDepartmentId,
    departmentSelectOptions,
    hasDepartments,
    selectedClassId,
    classSelectOptions,
    selectedSectionId,
    sectionSelectOptions,
    hasSectionsForClass,
    selectedGroupId,
    resolvedAcademicContext,
    allStudentDatabase,
    handleDepartmentChange,
    handleClassChange,
    handleSectionChange,
    handleGroupChange,
    handleStudentSelect,
  } = useDailyProgressHierarchy({
    filterProps,
    studentDatabase,
    studentName,
    setStudentName,
    selectedStudentId,
    setSelectedStudentId,
    setGroupName,
  });

  const { teachers: academicTeachers = [], staff: academicStaff = [] } = useAcademicData() || {};

  const { teacherSelectOptions, effectiveSelectedTeacherId } = useMemo(() => {
    const opts: Array<{ value: string; label: string; rawName: string; raw?: any }> = [];
    const seenIds = new Set<string>();
    const activeList = [...(academicTeachers || []), ...(academicStaff || [])].filter(
      (t: any) => t && !t.is_deleted && t.is_active !== false
    );

    activeList.forEach((t: any) => {
      const val = String(t.user ?? t.user_id ?? t.id ?? "").trim();
      if (!val || seenIds.has(val)) return;
      const baseName = String(
        t.name_en ||
        t.user_name ||
        t.name ||
        t.full_name ||
        t.employee_id ||
        t.user_phone ||
        "Teacher"
      ).replace(/\(.*?\)/g, "").trim();
      if (!baseName) return;
      seenIds.add(val);
      opts.push({
        value: val,
        label: baseName,
        rawName: baseName,
        raw: t,
      });
    });

    if (defaultTeacherId && !seenIds.has(String(defaultTeacherId))) {
      seenIds.add(String(defaultTeacherId));
      const fallbackName = (defaultTeacherName || "Current User").trim();
      opts.unshift({
        value: String(defaultTeacherId),
        label: fallbackName,
        rawName: fallbackName,
      });
    }

    let resolvedVal = String(selectedTeacherId || defaultTeacherId || "").trim();
    if (resolvedVal.toUpperCase() === "ALL") {
      resolvedVal = String(defaultTeacherId || "").trim();
    }

    if (resolvedVal && !seenIds.has(resolvedVal)) {
      const matchedByStaffId = activeList.find((t: any) => String(t.id ?? "") === resolvedVal);
      const canonicalVal = matchedByStaffId
        ? String(matchedByStaffId.user ?? matchedByStaffId.user_id ?? matchedByStaffId.id ?? "").trim()
        : "";
      if (canonicalVal && seenIds.has(canonicalVal)) {
        resolvedVal = canonicalVal;
      } else {
        const display = (selectedTeacherName || defaultTeacherName || `Teacher ${resolvedVal}`).trim();
        seenIds.add(resolvedVal);
        opts.unshift({
          value: resolvedVal,
          label: display,
          rawName: display,
        });
      }
    }

    return { teacherSelectOptions: opts, effectiveSelectedTeacherId: resolvedVal };
  }, [academicTeachers, academicStaff, defaultTeacherId, defaultTeacherName, selectedTeacherId, selectedTeacherName]);

  const studentInputRef = useRef<HTMLInputElement>(null);

  const handleSaveRecordWithContext = useCallback(async (options?: { keepFormOpen?: boolean }) => {
    const result = await handleSaveRecord({
      departmentId: selectedDepartmentId,
      classId: selectedClassId,
      sectionId: selectedSectionId,
      allStudents: allStudentDatabase,
      departments,
      classes,
      sections,
    }, options);

    if (!options?.keepFormOpen) {
      // Auto-focus the student input box after saving so teacher can seamlessly enter next student
      setTimeout(() => {
        if (studentInputRef.current) {
          studentInputRef.current.focus();
          studentInputRef.current.select?.();
        } else {
          const el = document.getElementById("daily-progress-student-input") as HTMLInputElement;
          el?.focus();
          el?.select?.();
        }
      }, 60);
    }

    return result;
  }, [
    handleSaveRecord,
    selectedDepartmentId,
    selectedClassId,
    selectedSectionId,
    allStudentDatabase,
    departments,
    classes,
    sections,
  ]);

  useEffect(() => {
    if (!editingReport && filterProps?.selectedDate && filterProps.selectedDate !== selectedDate) {
      setSelectedDate(filterProps.selectedDate);
    }
  }, [filterProps?.selectedDate, selectedDate, setSelectedDate, editingReport]);

  const [configuredDateFormat, setConfiguredDateFormat] = useState<string>(
    () => classroomSettings?.getDateFormat?.() || "DD/MM/YYYY"
  );

  useEffect(() => {
    const handleFormatChange = () => {
      setConfiguredDateFormat(classroomSettings?.getDateFormat?.() || "DD/MM/YYYY");
    };
    window.addEventListener("spr_copy_settings_updated", handleFormatChange);
    window.addEventListener("spr_classroom_date_format_changed", handleFormatChange);
    window.addEventListener("storage", handleFormatChange);
    return () => {
      window.removeEventListener("spr_copy_settings_updated", handleFormatChange);
      window.removeEventListener("spr_classroom_date_format_changed", handleFormatChange);
      window.removeEventListener("storage", handleFormatChange);
    };
  }, []);

  const dailyProgressReportData = useMemo(() => {
    return buildDailyProgressReportData(
      {
        studentName,
        groupName: resolvedAcademicContext.sectionName,
        departmentName: resolvedAcademicContext.departmentName,
        className: resolvedAcademicContext.className,
        sectionName: resolvedAcademicContext.sectionName,
        selectedSession,
        bookTitle,
        lessonTitle,
        progressMode,
        selectedDate,
        juzPageData,
        mistakeData,
        stuckData,
        totalMistakes,
        totalStuck,
        comment,
      },
      resolvedAcademicContext
    );
  }, [
    studentName,
    resolvedAcademicContext,
    selectedSession,
    bookTitle,
    lessonTitle,
    progressMode,
    selectedDate,
    juzPageData,
    mistakeData,
    stuckData,
    totalMistakes,
    totalStuck,
    comment,
    configuredDateFormat,
  ]);

  // Normalize progress mode if restricted by feature flags
  useEffect(() => {
    if (isQuranAllowed && !isBookAllowed && progressMode !== "QURAN") {
      setProgressMode("QURAN");
    } else if (!isQuranAllowed && isBookAllowed && progressMode !== "BOOK") {
      setProgressMode("BOOK");
    }
  }, [isQuranAllowed, isBookAllowed, progressMode, setProgressMode]);

  const { registerScopeHandler } = useUndoRedo();
  const location = useLocation();
  const isEditMode = Boolean(editingReport);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  useEffect(() => {
    return registerScopeHandler(
      [
        "/studies/daily-classroom",
        "/studies",
        "/studies/daily-progress",
        "/daily-progress",
        location.pathname,
      ],
      {
        undo: handleUndo,
        redo: handleRedo,
        canUndo: canUndoDraft,
        canRedo: canRedoDraft,
        undoTitle: "Restore previous draft state",
        redoTitle: "Restore next draft state",
      }
    );
  }, [registerScopeHandler, handleUndo, handleRedo, canUndoDraft, canRedoDraft, location.pathname]);

  const initialFocusDoneRef = useRef(false);

  useEffect(() => {
    if (!initialFocusDoneRef.current) {
      initialFocusDoneRef.current = true;
      setTimeout(() => {
        const studentInput = document.querySelector<HTMLInputElement>(
          'input[placeholder*="student"], input[placeholder*="Search"]'
        );
        if (studentInput) studentInput.focus();
      }, 150);
    }
  }, []);

  useEffect(() => {
    // Preload DocLabQuickReportModal and cloud templates on idle so Make Report opens with 0ms perceived latency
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

  const handleMakeReportClick = async () => {
    const isValid = validateReportForm({
      departmentId: selectedDepartmentId,
      classId: selectedClassId,
      sectionId: selectedSectionId,
      allStudents: allStudentDatabase,
      departments,
      classes,
      sections,
    });
    if (!isValid) return;

    // Make Report is strictly for generating and viewing formatted text in the modal.
    // Saving to record is exclusively handled by "Add to Record".
    setIsReportModalOpen(true);
  };

  const createBlankRow = () => ({
    id: crypto.randomUUID(),
    juz: "",
    page: "",
    ayahs: [{ id: crypto.randomUUID(), value: "" }],
  });

  const mistakeRefreshCount = useRef(0);
  const handleMistakeRefresh = () => {
    mistakeRefreshCount.current += 1;
    if (mistakeRefreshCount.current === 1) {
      setMistakeData([createBlankRow()]);
      showToast(t("mistakesResetToast", "Mistakes section reset"), "info");
    } else if (mistakeRefreshCount.current >= 2) {
      setMistakeData([createBlankRow()]);
      setStuckData([createBlankRow()]);
      showToast(t("mistakesStuckResetToast", "Mistakes & Stuck sections reset"), "info");
      mistakeRefreshCount.current = 0;
    }
  };

  const handleStuckRefresh = () => {
    setStuckData([createBlankRow()]);
    showToast(t("stuckResetToast", "Stuck section reset"), "info");
  };

  const focusFirstMistakePage = useCallback(() => {
    setTimeout(() => {
      const mistakePageInput =
        document.querySelector<HTMLInputElement>('[data-section="mistake"] input[id*="page"]') ||
        document.querySelector<HTMLInputElement>('input[id^="book-page-mistake"]') ||
        document.querySelector<HTMLInputElement>('input[id^="page-mistake-"]') ||
        document.querySelector<HTMLInputElement>('input[id^="page-"]');
      if (mistakePageInput) {
        mistakePageInput.focus();
        if (typeof mistakePageInput.select === "function") {
          mistakePageInput.select();
        }
      }
    }, 40);
  }, []);

  const focusFirstStuckPage = useCallback(() => {
    setTimeout(() => {
      const stuckPageInput =
        document.querySelector<HTMLInputElement>('[data-section="stuck"] input[id*="page"]') ||
        document.querySelector<HTMLInputElement>('input[id^="book-page-stuck"]') ||
        document.querySelector<HTMLInputElement>('input[id^="page-stuck-"]');
      if (stuckPageInput) {
        stuckPageInput.focus();
        if (typeof stuckPageInput.select === "function") {
          stuckPageInput.select();
        }
      }
    }, 40);
  }, []);

  const focusComments = useCallback(() => {
    setTimeout(() => {
      const commentEl =
        document.getElementById("comment-textarea") ||
        document.querySelector<HTMLTextAreaElement>('textarea[id*="comment"]');
      if (commentEl) {
        commentEl.focus();
        if (typeof (commentEl as HTMLTextAreaElement).select === "function") {
          (commentEl as HTMLTextAreaElement).select();
        }
      }
    }, 40);
  }, []);

  const {
    draggedItem,
    handleDragStart,
    handleDragEnd,
    handleDragOver,
    handleDrop,
    handleReorderRows,
  } = useProgressDragReorder({
    juzPageData,
    setJuzPageData,
    bookPageData,
    setBookPageData,
    mistakeData,
    setMistakeData,
    stuckData,
    setStuckData,
    bookMistakeData,
    setBookMistakeData,
    bookStuckData,
    setBookStuckData,
    createBlankRow,
  });

  const availableJuzs = useMemo(
    () =>
      Array.from(
        new Set(
          juzPageData
            .map((d) => d.juz)
            .filter((j) => j !== "" && j !== undefined && j !== null)
        )
      ),
    [juzPageData]
  );

  if (isLoading && (!studentDatabase || studentDatabase.length === 0)) {
    return (
      <DailyProgressSkeleton
        isEmbedded={isEmbedded || Boolean(filterProps)}
        maxWidth={maxWidth}
        className={className}
      />
    );
  }

  return (
    <PageContainer
      isEmbedded={isEmbedded || Boolean(filterProps)}
      maxWidth={maxWidth}
      style={{ fontFamily: activeFont?.css, fontSize: activeFontSize?.px }}
      className={`space-y-6 pb-12 transition-all animate-fade-in ${className}`}
    >
      {/* Edit Mode Banner */}
      <EditModeBanner editingReport={editingReport} onCancel={cancelEditMode} />

      {/* Draft Recovery Notification Banner */}
      <DraftRecoveryBanner
        draftInfo={draftInfo}
        onRecover={recoverDraft}
        onDiscard={discardDraft}
        onDismiss={dismissDraft}
      />

      {/* Classroom Filter Controls Box (Line 1: Date | Student | Session; Line 2: Dept | Class | Sec | Teacher) */}
      <DailyClassroomFilterControls
        showCardWrapper={true}
        collapsible={true}
        defaultExpanded={false}
        expanded={isFilterExpanded}
        onToggleExpanded={handleToggleFilterExpanded}
        storageKey={filterStorageKey}
        filterProps={filterProps ? {
          ...filterProps,
          selectedDepartmentId,
          onDepartmentChange: handleDepartmentChange,
          departmentSelectOptions,
          allowAllClasses: false,
          selectedClassId,
          onClassChange: handleClassChange,
          classSelectOptions,
          selectedSectionId,
          onSectionChange: handleSectionChange,
          sectionSelectOptions,
          allowAllSections: false,
          selectedGroupId,
          onGroupChange: handleGroupChange,
          allowAllTeachers: false,
          teacherSelectOptions,
          defaultExpanded: false,
          expanded: isFilterExpanded,
          onToggleExpanded: handleToggleFilterExpanded,
          storageKey: filterStorageKey,
        } : undefined}
        showDate={sectionConfig.headerDate?.enabled !== false}
        moveDateToSecondary={true}
        dateLabel={t("dateLabel", "Date")}
        datePlaceholder={t("selectDatePlaceholder", "Select Date")}
        departmentLabel={t("departmentLabel", "Department")}
        departmentPlaceholder={t("selectDepartmentPlaceholder", "Select Department...")}
        classLabel={t("classLabel", "Class")}
        classPlaceholder={t("selectClassPlaceholder", "Select Class...")}
        sectionLabel={t("sectionLabel", "Section")}
        sectionPlaceholder={t("selectSectionPlaceholder", "Select Section...")}
        groupLabel={t("groupLabel", "Group")}
        groupPlaceholder={t("allGroupsPlaceholder", "All Groups")}
        teacherLabel={t("teacherLabel", "Teacher")}
        teacherPlaceholder={t("selectTeacherPlaceholder", "Select Teacher...")}
        selectedDate={selectedDate || getClassroomTodayDate()}
        onDateChange={(dateStr: string) => {
          setSelectedDate(dateStr);
          if (filterProps?.onDateChange) filterProps.onDateChange(dateStr);
        }}
        dateFormat={dateFormat || "DD/MM/YYYY"}
        hasDepartments={hasDepartments}
        selectedDepartmentId={selectedDepartmentId}
        onDepartmentChange={handleDepartmentChange}
        departmentSelectOptions={departmentSelectOptions}
        allowAllClasses={false}
        selectedClassId={selectedClassId}
        onClassChange={handleClassChange}
        classSelectOptions={classSelectOptions}
        hasSectionsForClass={hasSectionsForClass}
        allowAllSections={false}
        selectedSectionId={selectedSectionId}
        onSectionChange={handleSectionChange}
        sectionSelectOptions={sectionSelectOptions}
        selectedGroupId={selectedGroupId}
        onGroupChange={handleGroupChange}
        hasTeachers={true}
        allowAllTeachers={false}
        teacherSelectOptions={teacherSelectOptions}
        selectedTeacherId={effectiveSelectedTeacherId}
        onTeacherChange={(tId: any, tObj?: any) => {
          const nextId = tId && String(tId).toUpperCase() !== 'ALL' ? String(tId) : defaultTeacherId;
          setSelectedTeacherId(nextId);
          const matchedOpt = teacherSelectOptions.find((o) => String(o.value) === String(nextId));
          const resolvedObj = tObj?.raw || tObj || matchedOpt?.raw;
          if (matchedOpt?.rawName) {
            setSelectedTeacherName(matchedOpt.rawName);
          } else if (resolvedObj) {
            setSelectedTeacherName(resolvedObj.name_en || resolvedObj.user_name || resolvedObj.name || resolvedObj.full_name || defaultTeacherName || "");
          } else {
            setSelectedTeacherName(defaultTeacherName || "");
          }
        }}
        showPeriodSwitcher={false}
        studentControl={
          sectionConfig.studentSelect?.enabled && (
            <StudentInputSection
              id="daily-progress-student-input"
              inputRef={studentInputRef}
              studentDatabase={allStudentDatabase}
              studentName={studentName}
              studentId={selectedStudentId}
              departmentId={selectedDepartmentId}
              classId={selectedClassId}
              sectionId={selectedSectionId}
              groupId={selectedGroupId}
              sortMode="frequency"
              trackUsage={false}
              onStudentSelect={handleStudentSelect}
              label={t("studentLabel", "Student")}
              placeholder={t("selectStudentPlaceholder", "Select student...")}
              actionLabel={isFeatureEnabled("progress_action_add_student") ? t("addStudent", "+ Add Student") : null}
              actionTitle={t("addStudentTitle", "Add new student (Quick Admission)")}
              actionTo={isFeatureEnabled("progress_action_add_student") ? undefined : null}
            />
          )
        }
        sessionControl={
          sectionConfig.sessionSelect?.enabled && (
            <SessionInputSection
              sessionList={sessionList}
              selectedSession={selectedSession}
              onSessionChange={setSelectedSession}
            />
          )
        }
      />

      {/* Fallback Mode Switcher (Visible only in standalone page without Hub tab bar when both modes allowed) */}
      {!filterProps && isQuranAllowed && isBookAllowed && (
        <div className="flex flex-row items-center justify-between gap-2 px-1 py-0.5">
          <div className="flex items-center gap-2 text-xs theme-text-secondary font-medium">
            <span className="uppercase tracking-wider text-[11px] font-bold">{t("progressModeLabel", "Progress Mode:")}</span>
            <span className="theme-text-primary font-semibold">
              {progressMode === "QURAN" ? t("quranRecitationMode", "Quran Recitation") : t("bookSubjectMode", "Book / Subject Progress")}
            </span>
          </div>

          <SegmentedSwitch<"QURAN" | "BOOK">
            value={progressMode}
            onChange={setProgressMode}
            hideIconsOnMobile={true}
            options={[
              { value: "QURAN", label: t("quranTab", "Quran"), icon: BookOpenIcon, hideIconOnMobile: true },
              { value: "BOOK", label: t("bookSubjectTab", "Book / Subject"), icon: LayersIcon, hideIconOnMobile: true },
            ]}
            size="sm"
          />
        </div>
      )}

      {/* ── Unified Progress Card: Page / Lesson Details -> Mistakes -> Stuck (Adaptive Quran / Book Mode) ── */}
      {(sectionConfig.juzPageInput?.enabled ||
        sectionConfig.mistakeTracker?.enabled ||
        sectionConfig.stuckTracker?.enabled ||
        progressMode === "BOOK") && (
        <div className="theme-bg-surface theme-radius-card p-3.5 sm:p-5 shadow-xs border-0 space-y-3.5 sm:space-y-4">
          {/* Top Book / Subject Name & Lesson Controls - Displayed when in Book / Subject mode */}
          {progressMode === "BOOK" && (
            <>
              <div className="@container grid grid-cols-1 @[480px]:grid-cols-2 gap-3 sm:gap-4 items-start pb-2 sm:pb-3">
                <div className="w-full">
                  <BookSubjectInputSection
                    bookTitle={bookTitle}
                    onBookChange={setBookTitle}
                    selectedClassId={selectedClassId}
                    selectedSectionId={selectedSectionId}
                  />
                </div>

                {sectionConfig.lessonSelect?.enabled !== false && (
                  <div className="w-full">
                    <LessonInputSection
                      lessonTitle={lessonTitle}
                      onLessonChange={setLessonTitle}
                      selectedClassId={selectedClassId}
                      selectedSectionId={selectedSectionId}
                    />
                  </div>
                )}
              </div>

              {sectionConfig.juzPageInput?.enabled && (
                <div className="border-t theme-border border-opacity-30 my-3.5 sm:my-4" />
              )}
            </>
          )}

          {/* Unified Page Details Section */}
          {sectionConfig.juzPageInput?.enabled && (
            <JuzPageSection
              title={progressMode === "BOOK" ? t("pageDetailsTitle", "PAGE DETAILS") : t("juzPageDetailsTitle", "JUZ / PAGE DETAILS")}
              showJuz={progressMode === "QURAN"}
              data={juzPageData}
              onChange={setJuzPageData}
              onReset={handleJuzPageRefresh}
              onNextSection={focusFirstMistakePage}
              draggedItem={draggedItem}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onReorderRows={handleReorderRows}
            />
          )}

          {sectionConfig.juzPageInput?.enabled &&
            (sectionConfig.mistakeTracker?.enabled || sectionConfig.stuckTracker?.enabled) && (
              <div className="border-t theme-border border-opacity-30 my-3.5 sm:my-4" />
            )}

          {/* Unified Mistake Tracker Section */}
          {sectionConfig.mistakeTracker?.enabled && (
            <DetailSection
              title={t("mistakeDetailsTitle", "MISTAKE DETAILS")}
              listType="mistake"
              data={mistakeData}
              onChange={setMistakeData}
              availableJuzs={progressMode === "QURAN" ? availableJuzs : undefined}
              juzPageData={progressMode === "QURAN" ? juzPageData : undefined}
              showJuz={progressMode === "QURAN"}
              unitLabel={progressMode === "BOOK" ? t("lineUnit", "Line") : t("ayahUnit", "Ayah")}
              draggedItem={draggedItem}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onReorderRows={handleReorderRows}
              onReset={handleMistakeRefresh}
              onNextSection={focusFirstStuckPage}
            />
          )}

          {sectionConfig.mistakeTracker?.enabled && sectionConfig.stuckTracker?.enabled && (
            <div className="border-t theme-border border-opacity-30 my-2.5 sm:my-3" />
          )}

          {/* Unified Stuck Tracker Section */}
          {sectionConfig.stuckTracker?.enabled && (
            <DetailSection
              title={t("stuckDetailsTitle", "STUCK DETAILS")}
              listType="stuck"
              data={stuckData}
              onChange={setStuckData}
              availableJuzs={progressMode === "QURAN" ? availableJuzs : undefined}
              juzPageData={progressMode === "QURAN" ? juzPageData : undefined}
              showJuz={progressMode === "QURAN"}
              unitLabel={progressMode === "BOOK" ? t("lineUnit", "Line") : t("ayahUnit", "Ayah")}
              draggedItem={draggedItem}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onReorderRows={handleReorderRows}
              onReset={handleStuckRefresh}
              onNextSection={focusComments}
            />
          )}
        </div>
      )}

      {/* Card 3: Comment Section & Action Buttons */}
      {sectionConfig.commentSection?.enabled && (
        <CommentSection
          comment={comment}
          setComment={setComment}
          savedComments={savedComments}
          onAddToRecord={handleSaveRecordWithContext}
          onMakeReport={handleMakeReportClick}
          showActions={sectionConfig.actionButtons?.enabled !== false}
          isEditMode={isEditMode}
          isSaving={isSaving}
        />
      )}

      {/* DocLab Quick Report Modal (Loaded on-demand only when triggered) */}
      {isReportModalOpen && (
        <Suspense fallback={null}>
          <DocLabQuickReportModal
            isOpen={isReportModalOpen}
            onClose={() => {
              setIsReportModalOpen(false);
            }}
            scopeId={DAILY_PROGRESS_SCOPE_ID}
            scopeName="Daily Progress"
            title="Daily Progress Report"
            returnUrl="/studies/daily-progress"
            dataRecord={dailyProgressReportData}
            autoCopy={true}
          />
        </Suspense>
      )}
    </PageContainer>
  );
}
