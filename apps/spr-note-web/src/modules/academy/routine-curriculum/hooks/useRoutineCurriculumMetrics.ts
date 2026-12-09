import {
  BookOpenIcon,
  CalendarIcon,
  ChartBarIcon,
  ClockIcon,
  FilledCheckCircleIcon,
  SparklesIcon,
  TeacherIcon,
  TimerIcon,
} from '@/components/ui/Icons';
import type { MetricItem } from '@/components/ui/MetricsGrid';
import { resolveEntityText } from '@/i18n/localizedEntity';
import type { LanguageCode } from '@/i18n/types';
import { periodCategoriesStore } from '@/utils/localStore';
import type {
  ClassRoutineEntry,
  CurriculumMetricsSummary,
  PeriodMetricsSummary,
  PeriodSlot,
  RoutineCurriculumTabKey,
  RoutineMetricsSummary,
  SyllabusItem,
} from '../types';

/**
 * Computes canonical Syllabus / Curriculum progress metrics (Single Source of Truth).
 */
export function computeSyllabusProgressStats(item: SyllabusItem) {
  const start = Number(item.startPage) || 1;
  const end = Number(item.endPage) || start;
  const cur = Number(item.currentPage) || 0;
  const total = Number(item.totalPages) || Math.max(1, end - start + 1);
  const covered = Math.max(0, Math.min(total, cur >= start ? cur - start + 1 : cur));
  const remaining = Math.max(0, total - covered);
  const pct = Math.min(100, Math.round((covered / total) * 100));
  return { start, end, cur, total, covered, remaining, pct };
}

export function computeCurriculumMetrics(items: SyllabusItem[]): CurriculumMetricsSummary {
  const total = items.length;
  let completed = 0;
  let inProgress = 0;
  let notStarted = 0;
  let totalTargetPages = 0;
  let totalCoveredPages = 0;

  items.forEach((item) => {
    const { start, end, cur, total: vol, covered } = computeSyllabusProgressStats(item);
    totalTargetPages += vol;
    totalCoveredPages += covered;

    if (cur >= end && vol > 0) {
      completed += 1;
    } else if (cur >= start && cur > 0) {
      inProgress += 1;
    } else {
      notStarted += 1;
    }
  });

  const completionRate =
    totalTargetPages > 0 ? Math.round((totalCoveredPages / totalTargetPages) * 100) : 0;

  return {
    total,
    completed,
    inProgress,
    notStarted,
    totalTargetPages,
    totalCoveredPages,
    completionRate,
  };
}

export function computePeriodMetrics(
  periodSlots: PeriodSlot[],
  tenantId: string
): PeriodMetricsSummary {
  const totalSlots = periodSlots.length;
  let teachingPeriods = 0;
  let nonTeachingSlots = 0;
  let totalDuration = 0;

  periodSlots.forEach((slot) => {
    const tracked = periodCategoriesStore.isAttendanceTrackedForSlot(tenantId, slot);
    if (tracked) teachingPeriods += 1;
    else nonTeachingSlots += 1;
    totalDuration += Number(slot.duration_minutes) || 0;
  });

  const avgDurationMinutes = totalSlots > 0 ? Math.round(totalDuration / totalSlots) : 0;
  return {
    totalSlots,
    teachingPeriods,
    nonTeachingSlots,
    avgDurationMinutes,
  };
}

export function computeRoutineMetrics(
  scopedEntries: ClassRoutineEntry[],
  teachingSlotCount: number,
  workingDayCount: number
): RoutineMetricsSummary {
  const totalCapacitySlots = Math.max(0, teachingSlotCount * workingDayCount);
  const assignedEntries = scopedEntries.filter((e) => Boolean(e.bookId || e.teacherId));
  const assignedSlots = assignedEntries.length;
  const coverageRate =
    totalCapacitySlots > 0 ? Math.min(100, Math.round((assignedSlots / totalCapacitySlots) * 100)) : 0;

  const uniqueSubjects = new Set(
    assignedEntries.map((e) => e.bookId || e.subjectName).filter(Boolean)
  ).size;
  const uniqueTeachers = new Set(
    assignedEntries.map((e) => e.teacherId || e.teacherName).filter(Boolean)
  ).size;

  return {
    assignedSlots,
    totalCapacitySlots,
    coverageRate,
    uniqueSubjects,
    uniqueTeachers,
  };
}

export function buildRoutineCurriculumKpiCards(
  tab: RoutineCurriculumTabKey,
  data: {
    curriculumMetrics: CurriculumMetricsSummary;
    periodMetrics: PeriodMetricsSummary;
    routineMetrics: RoutineMetricsSummary;
  },
  t: (key: string, fallback: string, params?: Record<string, any>) => string,
  formatNumber: (val: number | string) => string
): MetricItem[] {
  if (tab === 'periods') {
    const { totalSlots, teachingPeriods, nonTeachingSlots, avgDurationMinutes } = data.periodMetrics;
    return [
      {
        id: 'period_total',
        label: t('totalPeriodSlots', 'Total Period Slots'),
        value: formatNumber(totalSlots),
        icon: TimerIcon,
        color: 'accent',
        subLabel: t('configuredSlotsSub', 'Configured timetable slots'),
      },
      {
        id: 'period_teaching',
        label: t('teachingPeriods', 'Teaching Periods'),
        value: formatNumber(teachingPeriods),
        icon: BookOpenIcon,
        color: 'emerald',
        subLabel: t('attendanceTrackedSub', 'Attendance tracked'),
      },
      {
        id: 'period_breaks',
        label: t('nonTeachingSlots', 'Breaks & Activities'),
        value: formatNumber(nonTeachingSlots),
        icon: ClockIcon,
        color: 'sky',
        subLabel: t('nonTrackedSub', 'Breaks, prayer, assembly'),
      },
      {
        id: 'period_duration',
        label: t('avgDuration', 'Avg Duration'),
        value: `${formatNumber(avgDurationMinutes)} ${t('minutesUnit', 'min')}`,
        icon: SparklesIcon,
        color: 'amber',
        subLabel: t('perPeriodSub', 'Per period slot'),
      },
    ];
  }

  if (tab === 'routines') {
    const { assignedSlots, totalCapacitySlots, coverageRate, uniqueSubjects, uniqueTeachers } =
      data.routineMetrics;
    return [
      {
        id: 'routine_slots',
        label: t('scheduledSlots', 'Scheduled Slots'),
        value: `${formatNumber(assignedSlots)} / ${formatNumber(totalCapacitySlots)}`,
        icon: CalendarIcon,
        color: 'accent',
        subLabel: t('weeklySlotsSub', 'Assigned this week'),
      },
      {
        id: 'routine_coverage',
        label: t('weeklyCoverage', 'Weekly Coverage'),
        value: `${formatNumber(coverageRate)}%`,
        icon: ChartBarIcon,
        color: 'emerald',
        subLabel: t('timetableFillSub', 'Timetable utilization'),
      },
      {
        id: 'routine_subjects',
        label: t('assignedSubjects', 'Assigned Subjects'),
        value: formatNumber(uniqueSubjects),
        icon: BookOpenIcon,
        color: 'sky',
        subLabel: t('distinctBooksSub', 'Unique books in week'),
      },
      {
        id: 'routine_teachers',
        label: t('assignedTeachers', 'Assigned Teachers'),
        value: formatNumber(uniqueTeachers),
        icon: TeacherIcon,
        color: 'amber',
        subLabel: t('distinctStaffSub', 'Unique teachers assigned'),
      },
    ];
  }

  const { total, completed, inProgress, totalCoveredPages, totalTargetPages, completionRate } =
    data.curriculumMetrics;
  return [
    {
      id: 'curr_total',
      label: t('curriculumBooks', 'Curriculum Books'),
      value: formatNumber(total),
      icon: BookOpenIcon,
      color: 'accent',
      subLabel: t('activeSyllabusSub', 'Active in syllabus'),
    },
    {
      id: 'curr_completed',
      label: t('completedSyllabi', 'Completed Syllabi'),
      value: formatNumber(completed),
      icon: FilledCheckCircleIcon,
      color: 'emerald',
      subLabel: t('completedSyllabiSub', 'Finished 100%'),
    },
    {
      id: 'curr_in_progress',
      label: t('inProgressSyllabi', 'In Progress'),
      value: formatNumber(inProgress),
      icon: ClockIcon,
      color: 'sky',
      subLabel: t('inProgressSyllabiSub', 'Ongoing tracking'),
    },
    {
      id: 'curr_coverage',
      label: t('curriculumCoverage', 'Curriculum Coverage'),
      value: `${formatNumber(completionRate)}%`,
      icon: ChartBarIcon,
      color: 'amber',
      subLabel: `${formatNumber(totalCoveredPages)} / ${formatNumber(totalTargetPages)} pgs`,
    },
  ];
}

export function resolveTeacherDisplayName(
  teachers: any[],
  teacherId?: string | number | null,
  fallbackName?: string,
  language: LanguageCode = 'en'
): string {
  if (teacherId && Array.isArray(teachers) && teachers.length > 0) {
    const found = teachers.find(
      (t) =>
        String(t.id) === String(teacherId) ||
        String(t.user) === String(teacherId) ||
        String(t.teacher_id) === String(teacherId) ||
        (t.user_details && String(t.user_details.id) === String(teacherId))
    );
    if (found) {
      const resolved = resolveEntityText(
        found,
        ['name', 'full_name', 'user_name', 'label', 'username'],
        language
      ) || (found.first_name ? `${found.first_name} ${found.last_name || ''}`.trim() : '');
      if (resolved) return String(resolved).replace(/\(.*?\)/g, '').trim();
    }
  }
  if (fallbackName && fallbackName.trim()) {
    return fallbackName.trim();
  }
  return '';
}

export function resolveClassDisplayName(
  classes: any[],
  classId?: string | number | null,
  fallbackName?: string,
  language: LanguageCode = 'en'
): string {
  if (classId && Array.isArray(classes) && classes.length > 0) {
    const found = classes.find((c) => String(c.id) === String(classId));
    if (found) {
      return (
        resolveEntityText(found, ['name', 'class_name'], language, fallbackName || '') ||
        fallbackName ||
        ''
      );
    }
  }
  return fallbackName || '';
}

/**
 * Strips leading ordinal prefixes ("1st Period:", "2nd Period -") and trailing clock ranges
 * while preserving the descriptive period title such as "Sabqi (Recent Lessons Revision)".
 */
export function getCleanPeriodTitle(periodStr?: string | null): string {
  if (!periodStr) return '';
  const raw = String(periodStr).trim();
  if (!raw) return '';

  const withoutOrdinal = raw
    .replace(/^(?:period\s*\d+|\d+(?:st|nd|rd|th)\s+period)\s*(?:[:\-–—]\s*|\s*$)/i, '')
    .replace(/\s*[-–—]\s*\d{1,2}:\d{2}(?:\s*(?:AM|PM))?(?:\s*(?:to|-|–|—)\s*\d{1,2}:\d{2}(?:\s*(?:AM|PM))?)?$/i, '')
    .trim();

  if (withoutOrdinal) return withoutOrdinal;

  return raw
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*[-–—]\s*\d+.*$/g, '')
    .trim();
}

/**
 * Extracts a clean Period Activity Title for Line 2 of Period headers so Line 2 NEVER
 * duplicates Line 1 (e.g. avoids showing "1st Period" on both Line 1 and Line 2).
 */
export function getPeriodActivityTitle(
  periodStr?: string | null,
  ordinalLabel?: string,
  categoryFallback?: string
): string {
  const raw = String(periodStr || '').trim();
  const normalizedOrdinal = String(ordinalLabel || '').trim().toLowerCase();

  const stripped = raw
    .replace(/^(?:period\s*\d+|\d+(?:st|nd|rd|th)\s+period)\s*(?:[:\-–—]\s*|\s*$)/i, '')
    .replace(/\s*[-–—]\s*\d{1,2}:\d{2}(?:\s*(?:AM|PM))?(?:\s*(?:to|-|–|—)\s*\d{1,2}:\d{2}(?:\s*(?:AM|PM))?)?$/i, '')
    .trim();

  if (stripped && stripped.toLowerCase() !== normalizedOrdinal) {
    return stripped;
  }

  const cleanFallback = String(categoryFallback || '').trim();
  if (cleanFallback && cleanFallback.toLowerCase() !== normalizedOrdinal) {
    return cleanFallback;
  }

  return '';
}
