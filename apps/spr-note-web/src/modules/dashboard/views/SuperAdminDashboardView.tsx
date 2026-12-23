import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../i18n';
import DashboardGridEngine from '../components/DashboardGridEngine';
import { useDashboardData } from '../hooks/useDashboardData';
import { getSavedLayout, saveLayout } from '../widgetRegistry';
import type { DashboardRole, DashboardLayoutItem, DashboardMetric, DashboardQuickAction } from '../types';
import { useTenant } from '../../../context/TenantContext';
import { 
  BuildingOfficeIcon, 
  GroupsIcon, 
  TeacherIcon, 
  SparklesIcon, 
  CloudIcon, 
  ShieldCheckIcon,
  BellIcon,
  SettingsIcon,
} from '../../../components/ui/Icons';

export interface SuperAdminDashboardViewProps {
  role?: DashboardRole;
  isEditMode?: boolean;
  onOpenWidgetCatalog?: () => void;
  layoutItems?: DashboardLayoutItem[];
  onUpdateLayout?: (newItems: DashboardLayoutItem[]) => void;
  isFeatureEnabled?: (featureKey?: string) => boolean;
  isSuperAdmin?: boolean;
}

export default function SuperAdminDashboardView({
  role = 'SUPER_ADMIN',
  isEditMode = false,
  onOpenWidgetCatalog,
  layoutItems: propLayoutItems,
  onUpdateLayout,
  isFeatureEnabled,
  isSuperAdmin = true,
}: SuperAdminDashboardViewProps) {
  const { t, formatNumber } = useTranslation('dashboard');
  const navigate = useNavigate();
  const { activeTenantId } = useTenant();
  const { 
    totalStudents, 
    totalStaff, 
    totalTenantsCount, 
    recentActivities,
    upcomingEvents,
    pulseData,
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
      id: 'tenants',
      label: t('totalTenants', 'Total Institutions'),
      value: formatNumber(totalTenantsCount),
      subLabel: t('crossCampusNetwork', 'Cross-campus network'),
      trend: { value: t('newInstitutionsCount', '+{count} new', { count: formatNumber(2) }), isPositive: true },
      icon: BuildingOfficeIcon,
      color: 'accent',
      onClick: () => navigate('/institutions'),
    },
    {
      id: 'students_total',
      label: t('globalStudentRoster', 'Global Student Roster'),
      value: formatNumber(totalStudents),
      subLabel: t('pupilsEnrolledNetwork', '{count} pupils • Enrolled across network', {
        count: formatNumber(totalStudents),
      }),
      trend: { value: `+${formatNumber(8.4)}%`, isPositive: true },
      icon: GroupsIcon,
      color: 'emerald',
      onClick: () => navigate('/students'),
    },
    {
      id: 'staff_total',
      label: t('activeStaff', 'Active Staff & Faculty'),
      value: formatNumber(totalStaff),
      subLabel: t('membersFacultyOps', '{count} members • Faculty & operations', {
        count: formatNumber(totalStaff),
      }),
      trend: { value: t('allActivePercent', '100% active'), isPositive: true },
      icon: TeacherIcon,
      color: 'purple',
      onClick: () => navigate('/staff/roster'),
    },
    {
      id: 'system_health',
      label: t('saasPlatformHealth', 'SaaS Platform Health'),
      value: `${formatNumber(99.98)}%`,
      subLabel: t('realtimeSyncOps', 'Realtime sync & operations'),
      trend: { value: t('optimalStatus', 'Optimal'), isPositive: true },
      icon: SparklesIcon,
      color: 'sky',
    },
  ];

  const quickActions: DashboardQuickAction[] = [
    {
      id: 'new_tenant',
      title: t('qaOnboardAcademyTitle', 'Onboard Academy'),
      description: t('qaOnboardAcademyDesc', 'Create new tenant instance with isolated database'),
      icon: BuildingOfficeIcon,
      color: 'accent',
      path: '/institutions?action=new',
      badge: t('qaMultiTenantBadge', 'Multi-Tenant'),
    },
    {
      id: 'global_audit',
      title: t('qaSecurityAuditTitle', 'Security & Audit Log'),
      description: t('qaSecurityAuditDesc', 'Review cross-institution administrative access'),
      icon: ShieldCheckIcon,
      color: 'emerald',
      path: '/admin/audit-logs',
    },
    {
      id: 'system_backup',
      title: t('qaCloudBackupTitle', 'Database Cloud Sync'),
      description: t('qaCloudBackupDesc', 'Execute instant snapshot & restore test'),
      icon: CloudIcon,
      color: 'purple',
      path: '/settings/backup',
    },
    {
      id: 'broadcast_alert',
      title: t('qaBroadcastNoticeTitle', 'System-Wide Notice'),
      description: t('qaBroadcastNoticeDesc', 'Broadcast maintenance banner to all campuses'),
      icon: BellIcon,
      color: 'amber',
      path: '/admin/broadcasts',
    },
  ];

  const widgetPropsMap = {
    kpi_metrics: {
      metrics,
      cols: 4,
    },
    attendance_pulse: {
      data: pulseData,
      title: t('institutionalAttendancePulse', 'Institutional Attendance Pulse'),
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
    system_gateways: {},
    finance_overview: {},
    notice_board: {},
    working_hours: {},
    academic_events: {},
    agenda_schedule: {},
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
