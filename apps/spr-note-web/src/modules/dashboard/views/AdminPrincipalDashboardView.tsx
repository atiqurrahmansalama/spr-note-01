import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../i18n';
import DashboardGridEngine from '../components/DashboardGridEngine';
import { useDashboardData } from '../hooks/useDashboardData';
import { getSavedLayout, saveLayout } from '../widgetRegistry';
import type { DashboardRole, DashboardLayoutItem, DashboardMetric, DashboardQuickAction } from '../types';
import { useTenant } from '../../../context/TenantContext';
import {
  GroupsIcon,
  AttendanceIcon,
  SparklesIcon,
  AdmissionIcon,
  BanknotesIcon,
  BookOpenIcon,
  CalendarIcon,
  ShieldCheckIcon,
} from '../../../components/ui/Icons';

export interface AdminPrincipalDashboardViewProps {
  role?: DashboardRole;
  isEditMode?: boolean;
  onOpenWidgetCatalog?: () => void;
  layoutItems?: DashboardLayoutItem[];
  onUpdateLayout?: (newItems: DashboardLayoutItem[]) => void;
  isFeatureEnabled?: (featureKey?: string) => boolean;
  isSuperAdmin?: boolean;
}

export default function AdminPrincipalDashboardView({
  role = 'ADMIN',
  isEditMode = false,
  onOpenWidgetCatalog,
  layoutItems: propLayoutItems,
  onUpdateLayout,
  isFeatureEnabled,
  isSuperAdmin = false,
}: AdminPrincipalDashboardViewProps) {
  const { t, formatNumber } = useTranslation('dashboard');
  const navigate = useNavigate();
  const { activeTenantId } = useTenant();
  const {
    totalStudents,
    pulseData,
    pendingAdmissionsCount,
    recentActivities,
    upcomingEvents,
    todayCollection,
    monthlyCollection,
    activeAcademyName,
  } = useDashboardData();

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

  const metrics: DashboardMetric[] = [
    {
      id: 'enrolled_students',
      label: t('activeEnrollment', 'Active Enrollment'),
      value: formatNumber(totalStudents),
      subLabel: t('sessionLabel', 'Session {session}', { session: '2026-2027' }),
      trend: { value: t('addedThisMonth', '+{count} this month', { count: formatNumber(14) }), isPositive: true },
      icon: GroupsIcon,
      color: 'accent',
      requiredFeatureKey: 'student_roster',
      onClick: () => navigate('/students'),
    },
    {
      id: 'attendance_pulse',
      label: t('todayAttendance', "Today's Attendance"),
      value: `${formatNumber(pulseData.presentRate)}%`,
      subLabel: t('presentOfTotal', '{present} / {total} present', {
        present: formatNumber(pulseData.present),
        total: formatNumber(pulseData.total),
      }),
      trend: {
        value: t('staffAttendanceRateLabel', '{rate}% staff attendance', { rate: formatNumber(96) }),
        isPositive: true,
      },
      icon: AttendanceIcon,
      color: 'emerald',
      requiredFeatureKey: 'monthly_attendance_matrix',
      onClick: () => navigate('/learning/daily-classroom?tab=attendance'),
    },
    {
      id: 'today_collection',
      label: t('todayCollection', "Today's Collection"),
      value: `৳ ${formatNumber(todayCollection)}`,
      subLabel: t('monthlyAmountLabel', 'Monthly: ৳ {amount}', {
        amount: formatNumber(monthlyCollection),
      }),
      trend: { value: t('targetMetLabel', '{rate}% target met', { rate: formatNumber(83) }), isPositive: true },
      icon: BanknotesIcon,
      color: 'purple',
      requiredFeatureKey: 'nav_finance',
      onClick: () => navigate('/finance'),
    },
    {
      id: 'pending_admissions',
      label: t('pendingApplications', 'New Applications'),
      value: formatNumber(pendingAdmissionsCount),
      subLabel: t('verificationQueue', 'Verification Queue'),
      trend: {
        value: t('interviewsScheduledLabel', '{count} interview scheduled', { count: formatNumber(6) }),
        isPositive: true,
      },
      icon: AdmissionIcon,
      color: 'amber',
      requiredFeatureKey: 'student_admission',
      onClick: () => navigate('/student-management/admission?tab=applications'),
    },
  ];

  const quickActions: DashboardQuickAction[] = [
    {
      id: 'admission_action',
      title: t('qaNewAdmissionTitle', 'New Student Admission'),
      description: t('qaNewAdmissionDesc', 'Register student profile, quota & Guardian binding'),
      icon: AdmissionIcon,
      color: 'accent',
      path: '/student-management/admission',
    },
    {
      id: 'daily_rollcall',
      title: t('qaDailyRollCallTitle', 'Institutional Roll Call'),
      description: t('qaDailyRollCallDesc', 'Audit section-wise live student & staff attendance'),
      icon: AttendanceIcon,
      color: 'emerald',
      path: '/learning/daily-classroom?tab=attendance',
    },
    {
      id: 'collection_counter',
      title: t('qaFeeDeskTitle', 'Fee Collection Desk'),
      description: t('qaFeeDeskDesc', 'Process student fee invoice & generate receipt'),
      icon: BanknotesIcon,
      color: 'purple',
      path: '/finance/ledger',
    },
    {
      id: 'hifz_overview',
      title: t('qaHifzConsoleTitle', 'Hifz Velocity Console'),
      description: t('qaHifzConsoleDesc', 'Review Quran memorization milestones and sabqi reviews'),
      icon: BookOpenIcon,
      color: 'amber',
      path: '/learning/daily-classroom?tab=hifz',
    },
  ];

  const widgetPropsMap = {
    kpi_metrics: {
      metrics,
      cols: 4,
    },
    attendance_pulse: {
      data: pulseData,
      onTakeAttendance: () => navigate('/learning/daily-classroom?tab=attendance'),
    },
    recent_activity: {
      items: recentActivities,
    },
    upcoming_events: {
      items: upcomingEvents,
    },
    quick_actions: {
      actions: quickActions,
    },
    finance_overview: {},
    residential_occupancy: {},
    admission_pipeline: {},
    notice_board: {},
    timetable_schedule: {},
    system_gateways: {},
    working_hours: {},
    academic_events: {},
    agenda_schedule: {},
    recitation_kpis: {},
    recitation_trends_chart: {},
    recitation_session_breakdown: {},
    recitation_trends: {},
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
