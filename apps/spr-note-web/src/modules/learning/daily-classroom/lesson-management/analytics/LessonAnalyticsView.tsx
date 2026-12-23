import React from "react";
import DailyClassroomFilterControls, {
  DailyClassroomFilterProps,
} from "../../components/DailyClassroomFilterControls";
import { useLessonAnalytics } from "./hooks/useLessonAnalytics";
import {
  LessonKPIOverview,
  LessonTrendHistory,
  EvaluationStatusBreakdown,
  SubjectCoverageMatrix,
  PeriodRoutineMatrix,
  LessonStudentLeaderboard,
} from "./components";

export interface LessonAnalyticsViewProps {
  hideFilters?: boolean;
  filterProps?: DailyClassroomFilterProps | null;
  filteredLessons?: any[];
  baseFilteredLessons?: any[];
  lessons?: any[];
  evaluations?: any[];
  assessmentRows?: any[];
  assessmentMetrics?: any;
  enrolledStudents?: any[];
  periodSlots?: any[];
  getSlotLessonsCount?: (slotId: string) => number;
  classes?: any[];
  tenantId?: string;
  loadData?: () => void;
  [key: string]: any;
}

export const LessonAnalyticsView: React.FC<LessonAnalyticsViewProps> = ({
  hideFilters = false,
  filterProps = null,
  filteredLessons = [],
  baseFilteredLessons = [],
  lessons = [],
  evaluations = [],
  assessmentRows = [],
  assessmentMetrics = {},
  enrolledStudents = [],
  periodSlots = [],
  getSlotLessonsCount,
}) => {
  const selectedDate = filterProps?.selectedDate || "";
  const activePeriodId = filterProps?.activePeriodId || "1";

  const analytics = useLessonAnalytics({
    lessons,
    evaluations,
    baseFilteredLessons,
    filteredLessons,
    assessmentRows,
    assessmentMetrics,
    enrolledStudents,
    periodSlots,
    selectedDate,
    activePeriodId,
    getPeriodSubtitle: filterProps?.getPeriodSubtitle,
  });

  return (
    <div className="@container w-full space-y-4 animate-fade-in select-none">
      {/* 1. Optional Filter Controls (when mounted standalone outside unified Lesson Management Hub) */}
      {!hideFilters && (
        <DailyClassroomFilterControls
          showCardWrapper={true}
          layoutMode="unified_top"
          dateLabel="Delivery Date"
          filterProps={filterProps}
          getSlotCount={getSlotLessonsCount || filterProps?.getSlotCount}
          showPeriodSwitcher={true}
        />
      )}

      {/* 2. Top KPI Overview Cards (Shared MetricsGrid Borderless Standard matching Progress Analytics) */}
      <LessonKPIOverview kpis={analytics.kpis} />

      {/* 3. Visual Trends (8-Col) & Curriculum/Subject Distribution Breakdown (4-Col) Split */}
      <div className="@container grid grid-cols-1 @[1024px]:grid-cols-12 gap-4 items-stretch">
        <div className="@[1024px]:col-span-8 flex flex-col">
          <LessonTrendHistory
            trendHistory={analytics.trendHistory}
            selectedDate={selectedDate}
            deliveryRate={analytics.deliveryRate}
            averageScore={analytics.averageScore}
            totalSubjectsCount={analytics.subjectCoverage.length}
            className="h-full flex flex-col justify-between"
          />
        </div>
        <div className="@[1024px]:col-span-4 flex flex-col">
          <SubjectCoverageMatrix
            subjectCoverage={analytics.subjectCoverage}
            deliveryRate={analytics.deliveryRate}
            evaluationRate={analytics.evaluationRate}
            className="h-full flex flex-col justify-between"
          />
        </div>
      </div>

      {/* 4. Student Assessment Status Distribution */}
      <EvaluationStatusBreakdown
        statusBreakdown={analytics.statusBreakdown}
        totalStudents={assessmentRows.length}
      />

      {/* 5. Period Routine Delivery Matrix */}
      <PeriodRoutineMatrix periodRoutines={analytics.periodRoutines} />

      {/* 6. Student Performance Spectrum (Excellence Board vs Remedial Action) */}
      <LessonStudentLeaderboard
        topPerformers={analytics.topPerformers}
        remedialStudents={analytics.remedialStudents}
      />
    </div>
  );
};

export default LessonAnalyticsView;
