import React from 'react';
import { useTranslation } from '../../../i18n';
import DashboardGridEngine from '../components/DashboardGridEngine';
import { useDashboardData } from '../hooks/useDashboardData';
import { getSavedLayout, saveLayout, resetLayout } from '../widgetRegistry';
import type { DashboardRole, DashboardLayoutItem, DashboardMetric } from '../types';
import { useTenant } from '../../../context/TenantContext';
import {
  BookOpenIcon,
  AttendanceIcon,
  SparklesIcon,
  AcademicCapIcon,
} from '../../../components/ui/Icons';

export interface StudentDashboardViewProps {
  role?: DashboardRole;
  isEditMode?: boolean;
  onOpenWidgetCatalog?: () => void;
  layoutItems?: DashboardLayoutItem[];
  onUpdateLayout?: (newItems: DashboardLayoutItem[]) => void;
  isFeatureEnabled?: (featureKey?: string) => boolean;
  isSuperAdmin?: boolean;
}

export default function StudentDashboardView({
  role = 'STUDENT',
  isEditMode = false,
  onOpenWidgetCatalog,
  layoutItems: propLayoutItems,
  onUpdateLayout,
  isFeatureEnabled,
  isSuperAdmin = false,
}: StudentDashboardViewProps) {
  const { t, formatNumber } = useTranslation('dashboard');
  const { activeTenantId } = useTenant();
  const { pulseData, scheduleItems, upcomingEvents, activeAcademyName } = useDashboardData();

  const [internalLayout, setInternalLayout] = React.useState<DashboardLayoutItem[]>(() =>
    propLayoutItems || getSavedLayout(activeTenantId || 'default', role)
  );

  React.useEffect(() => {
    if (propLayoutItems) {
      setInternalLayout(propLayoutItems);
    }
  }, [propLayoutItems]);

  const activeLayout = propLayoutItems || internalLayout;

  const handleUpdateLayout = (newItems: DashboardLayoutItem[]) => {
    if (onUpdateLayout) {
      onUpdateLayout(newItems);
    } else {
      setInternalLayout(newItems);
      saveLayout(activeTenantId || 'default', role, newItems);
    }
  };

  // Student Personalized KPI Metrics
  const metrics: DashboardMetric[] = [
    {
      id: 'hifz_juz',
      label: t('hifzCompletion', 'Completed Juz'),
      value: `${formatNumber(17)} / ${formatNumber(30)}`,
      subLabel: t('surahKahf', 'Surah Al-Kahf'),
      trend: { value: t('pagesThisWeek', '+{count} pages this week', { count: formatNumber(2) }), isPositive: true },
      icon: BookOpenIcon,
      color: 'purple',
    },
    {
      id: 'my_attendance',
      label: t('myAttendanceRate', 'My Attendance Rate'),
      value: `${formatNumber(98.5)}%`,
      subLabel: t('presentDaysCount', '{count} Present', { count: formatNumber(182) }),
      trend: { value: t('punctualBadge', 'Punctual'), isPositive: true },
      icon: AttendanceIcon,
      color: 'emerald',
    },
    {
      id: 'sabaq_streak',
      label: t('sabaqDailyStreak', 'Sabaq Daily Streak'),
      value: t('daysValue', '{count} Days', { count: formatNumber(14) }),
      subLabel: t('continuousFlawlessRecitation', 'Continuous flawless recitation'),
      trend: { value: t('topFivePercent', 'Top 5%'), isPositive: true },
      icon: SparklesIcon,
      color: 'accent',
    },
    {
      id: 'exam_standing',
      label: t('terminalExamScore', 'Terminal Exam Score'),
      value: `${formatNumber(94.2)}%`,
      subLabel: t('gradeMumtaz', 'Grade: Mumtaz (A+)'),
      trend: { value: t('positionSecond', 'Position: 2nd'), isPositive: true },
      icon: AcademicCapIcon,
      color: 'sky',
    },
  ];

  // Visual widgets props map
  const widgetPropsMap = {
    kpi_metrics: {
      metrics,
      cols: 4,
    },
    attendance_pulse: {
      data: pulseData,
      title: t('myAttendanceLedger', 'My Attendance Ledger'),
    },
    timetable_schedule: {
      items: scheduleItems,
      title: t('todaysStudySchedule', "Today's Study Schedule"),
    },
    upcoming_events: {
      items: upcomingEvents,
      title: t('upcomingAssessmentsHolidays', 'Upcoming Assessments & Holidays'),
    },
    recitation_trends_chart: {},
    notice_board: {},
  };

  return (
    <DashboardGridEngine
      items={activeLayout}
      role={role}
      isEditMode={isEditMode}
      onUpdateItems={handleUpdateLayout}
      onOpenWidgetCatalog={onOpenWidgetCatalog}
      widgetPropsMap={widgetPropsMap}
      isFeatureEnabled={isFeatureEnabled}
      isSuperAdmin={isSuperAdmin}
    />
  );
}

