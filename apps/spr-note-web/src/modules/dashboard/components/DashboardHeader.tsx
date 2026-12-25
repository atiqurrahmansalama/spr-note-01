import React, { useMemo } from 'react';
import { useTranslation } from '../../../i18n';
import type { DashboardBreakpoint, DashboardRole } from '../types';
import ActionMenu, { ActionMenuItem } from '../../../components/ui/ActionMenu';
import SegmentedSwitch from '../../../components/ui/SegmentedSwitch';
import { useRoleManagement } from '../../admin/role-management/hooks/useRoleManagement';
import { normalizeRoleCode } from '../../../utils/roleUtils';
import { 
  CalendarIcon, 
  AcademicCapIcon, 
  TeacherIcon, 
  GroupsIcon, 
  BuildingOfficeIcon,
  ShieldCheckIcon,
  AdjustmentsHorizontalIcon,
  CheckCircleIcon,
  UserIcon,
  MoreVerticalIcon,
  GripVerticalIcon,
} from '../../../components/ui/Icons';

export interface DashboardHeaderProps {
  userName: string;
  userRole: DashboardRole;
  effectiveRole: DashboardRole;
  onRoleChange?: (role: DashboardRole) => void;
  isSuperAdmin: boolean;
  academicYearName?: string;
  onQuickAction?: () => void;
  isEditMode?: boolean;
  onToggleEditMode?: () => void;
  onOpenCustomizerDrawer?: () => void;
  editPreviewBreakpoint?: DashboardBreakpoint;
  onEditPreviewBreakpointChange?: (bp: DashboardBreakpoint) => void;
}

/**
 * Dynamically resolves the visual icon for a role based on its canonical code.
 */
export function getRoleIcon(code: string): React.ComponentType<{ className?: string }> {
  const c = String(code || '').toUpperCase();
  if (c.includes('SUPER')) return ShieldCheckIcon;
  if (c.includes('TEACHER') || c.includes('USTADH')) return TeacherIcon;
  if (c.includes('STAFF') || c.includes('OPERAT') || c.includes('HOSTEL')) return GroupsIcon;
  if (c.includes('STUDENT')) return AcademicCapIcon;
  if (c.includes('GUARDIAN') || c.includes('PARENT')) return UserIcon;
  return BuildingOfficeIcon;
}

export default function DashboardHeader({
  userName,
  userRole,
  effectiveRole,
  onRoleChange,
  isSuperAdmin,
  academicYearName = '2026-2027',
  onQuickAction,
  isEditMode = false,
  onToggleEditMode,
  onOpenCustomizerDrawer,
  editPreviewBreakpoint = 'desktop',
  onEditPreviewBreakpointChange,
}: DashboardHeaderProps) {
  const { t, formatDate } = useTranslation('dashboard');
  // Dynamic roles from /role-management
  const { roles = [] } = useRoleManagement();

  // Determine comprehensive time-based greeting:
  // Fajr/Dawn (04:00 - 05:59), Morning (06:00 - 11:59), Midday/Noon (12:00 - 13:59),
  // Afternoon (14:00 - 16:59), Evening (17:00 - 19:59), Night (20:00 - 22:59), Midnight (23:00 - 03:59)
  const hour = new Date().getHours();
  let greetingKey = 'greetingMorning';
  let defaultGreeting = 'Good morning, {name}';
  if (hour >= 4 && hour < 6) {
    greetingKey = 'greetingFajr';
    defaultGreeting = 'Blessed early morning, {name}';
  } else if (hour >= 6 && hour < 12) {
    greetingKey = 'greetingMorning';
    defaultGreeting = 'Good morning, {name}';
  } else if (hour >= 12 && hour < 14) {
    greetingKey = 'greetingNoon';
    defaultGreeting = 'Good midday, {name}';
  } else if (hour >= 14 && hour < 17) {
    greetingKey = 'greetingAfternoon';
    defaultGreeting = 'Good afternoon, {name}';
  } else if (hour >= 17 && hour < 20) {
    greetingKey = 'greetingEvening';
    defaultGreeting = 'Good evening, {name}';
  } else if (hour >= 20 && hour < 23) {
    greetingKey = 'greetingNight';
    defaultGreeting = 'Good night, {name}';
  } else {
    greetingKey = 'greetingMidnight';
    defaultGreeting = 'Peaceful late night, {name}';
  }

  // Active role details derived dynamically from role-management
  const normalizedEffectiveRole = normalizeRoleCode(effectiveRole) || 'ADMIN';
  const activeRoleRecord = useMemo(
    () => roles.find((r) => normalizeRoleCode(r.code) === normalizedEffectiveRole),
    [roles, normalizedEffectiveRole]
  );
  const currentRoleName = activeRoleRecord?.name || normalizedEffectiveRole.replace(/_/g, ' ');
  const ActiveRoleIcon = getRoleIcon(normalizedEffectiveRole);

  // Role switch menu items generated dynamically from role-management
  const roleMenuItems = useMemo<ActionMenuItem[]>(() => {
    return roles.map((r) => {
      const normalizedItemCode = normalizeRoleCode(r.code);
      const isCurrent = normalizedItemCode === normalizedEffectiveRole;
      const OptIcon = getRoleIcon(normalizedItemCode);

      return {
        label: r.name,
        icon: OptIcon,
        onClick: () => onRoleChange?.((normalizedItemCode || r.code) as DashboardRole),
        badge: isCurrent ? t('activeBadge', 'Active') : undefined,
      };
    });
  }, [roles, normalizedEffectiveRole, onRoleChange, t]);

  const managementMenuItems = useMemo<ActionMenuItem[]>(() => {
    const list: ActionMenuItem[] = [];
    if (onToggleEditMode) {
      list.push({
        label: isEditMode
          ? t('exitGridLayout', 'Exit Grid Customization')
          : t('configureGridLayout', 'Configure Grid Layout'),
        icon: isEditMode ? CheckCircleIcon : GripVerticalIcon,
        onClick: onToggleEditMode,
      });
    }
    if (onOpenCustomizerDrawer) {
      list.push({
        label: isSuperAdmin
          ? t('workspaceRoleBuilder', 'Workspace Customizer (Role Builder)')
          : t('workspaceCustomizer', 'Workspace Customizer'),
        icon: AdjustmentsHorizontalIcon,
        onClick: onOpenCustomizerDrawer,
      });
    }
    return list;
  }, [isEditMode, onToggleEditMode, onOpenCustomizerDrawer, isSuperAdmin, t]);

  // In Edit Mode, hide greeting, date badge & role switcher, centering the screen-size switcher dead-center
  if (isEditMode) {
    return (
      <div className="@container w-full relative flex items-center justify-center min-h-[42px] pb-1 select-none animate-fade-in">
        {isSuperAdmin && onEditPreviewBreakpointChange && (
          <SegmentedSwitch<DashboardBreakpoint>
            value={editPreviewBreakpoint}
            onChange={onEditPreviewBreakpointChange}
            size="sm"
            options={[
              { value: 'desktop', label: t('screenDesktop', 'Desktop') },
              { value: 'tablet', label: t('screenTablet', 'Tablet') },
              { value: 'mobile', label: t('screenMobile', 'Mobile') },
            ]}
          />
        )}

        <div className="absolute right-0 rtl:left-0 rtl:right-auto top-1/2 -translate-y-1/2 shrink-0">
          <ActionMenu
            icon={MoreVerticalIcon}
            variant="ghost"
            align="right"
            header={t('dashboardManagement', 'Dashboard Management')}
            items={managementMenuItems}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="@container w-full flex flex-col @[640px]:flex-row @[640px]:items-center @[640px]:justify-between gap-3.5 @[640px]:gap-4 pb-1 select-none relative">
      {/* Welcome Title and Subtitle */}
      <div className="space-y-1 min-w-0 w-full @[640px]:w-auto shrink">
        {/* Line 1: Assalamu Alaikum & 3-Dot Menu on small screens */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm @[640px]:text-base font-bold tracking-wide theme-accent select-none">
            {t('greetingAssalamuAlaikum', 'Assalamu Alaikum')}
          </p>

          {/* 3-Dot Menu: Displayed here on small screens (< 640px) */}
          <div className="@[640px]:hidden shrink-0">
            <ActionMenu
              icon={MoreVerticalIcon}
              variant="ghost"
              align="right"
              header={t('dashboardManagement', 'Dashboard Management')}
              items={managementMenuItems}
            />
          </div>
        </div>

        {/* Line 2: Comprehensive Time-Based Greeting */}
        <h1 className="text-xl @[640px]:text-2xl font-bold tracking-tight theme-text-primary truncate">
          {t(greetingKey, defaultGreeting, { name: userName || t('administrator', 'Administrator') })}
        </h1>
      </div>

      {/* Controls: Date Badge, Role Switcher & (on >= 640px) 3-Dot Menu */}
      <div className="flex flex-wrap items-center justify-center @[640px]:justify-end gap-2.5 shrink-0 w-full @[640px]:w-auto pt-1 @[640px]:pt-0">
        <div className="px-3 py-1.5 rounded-xl theme-bg-surface shadow-xs flex items-center gap-2 theme-text-secondary text-xs font-medium select-none">
          <CalendarIcon className="w-3.5 h-3.5 opacity-70" />
          <span>{formatDate(new Date().toISOString(), { dateStyle: 'medium' })}</span>
        </div>

        {isSuperAdmin ? (
          <ActionMenu
            label={currentRoleName}
            icon={ActiveRoleIcon}
            items={roleMenuItems}
            variant="surface"
            align="right"
            header={t('switchView', 'Switch Role View')}
            showChevron={true}
            buttonClassName="px-3 py-1.5 rounded-xl theme-bg-surface hover:theme-bg-sub shadow-xs text-xs font-semibold cursor-pointer border-0"
          />
        ) : (
          <div
            className="px-3 py-1.5 rounded-xl theme-bg-surface shadow-xs flex items-center gap-2 theme-text-primary text-xs font-semibold select-none border-0"
            title={currentRoleName}
          >
            <ActiveRoleIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
            <span className="truncate max-w-[140px] @[640px]:max-w-[200px]">{currentRoleName}</span>
          </div>
        )}

        {/* Far-Right Three-Dot Menu: Only visible here on desktop/medium screens (>= 640px) */}
        <div className="hidden @[640px]:block">
          <ActionMenu
            icon={MoreVerticalIcon}
            variant="ghost"
            align="right"
            header={t('dashboardManagement', 'Dashboard Management')}
            items={managementMenuItems}
          />
        </div>
      </div>
    </div>
  );
}
