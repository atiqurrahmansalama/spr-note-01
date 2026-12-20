import React, { useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import TabSwitcher from '@/components/ui/TabSwitcher';
import AccessDeniedView from '@/components/common/AccessDeniedView';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { ClassIcon, DutyIcon } from '@/components/ui/Icons';
import { useStaffTranslation } from '@/modules/staff-management/locales';
import StaffDailyAttendanceView from './StaffDailyAttendanceView';
import TeacherAttendanceView from './TeacherAttendanceView';

export type StaffAttendanceTabId = 'daily' | 'conduction';

export interface StaffAttendanceHubViewProps {
  defaultTab?: StaffAttendanceTabId;
}

/**
 * Enterprise Unified Staff Attendance Hub
 * Consolidates Personnel Daily Attendance (HR/Payroll Source of Truth) and
 * Teacher Class Conduction Monitor (Auto-mirrored from Student Class Attendance)
 * cleanly into a single workspace with URL-synced tab state.
 */
export default function StaffAttendanceHubView({
  defaultTab = 'daily',
}: StaffAttendanceHubViewProps): React.JSX.Element {
  const { t } = useStaffTranslation();
  const { isSectionEnabled } = useFeatureControl();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewDaily = isSectionEnabled('staff_daily_attendance');
  const canViewConduction = isSectionEnabled('teacher_class_attendance');

  const visibleTabs = useMemo(() => {
    const items: Array<{
      id: StaffAttendanceTabId;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [];
    if (canViewDaily) {
      items.push({
        id: 'daily',
        label: t('attendanceHub.tabDaily', 'Staff Daily Attendance'),
        icon: DutyIcon,
      });
    }
    if (canViewConduction) {
      items.push({
        id: 'conduction',
        label: t('attendanceHub.tabConduction', 'Teacher Class Conduction'),
        icon: ClassIcon,
      });
    }
    return items;
  }, [canViewDaily, canViewConduction, t]);

  const rawTab = (searchParams.get('tab') || defaultTab) as StaffAttendanceTabId;
  const isTabAllowed = visibleTabs.some((tab) => tab.id === rawTab);
  const activeTab: StaffAttendanceTabId = isTabAllowed
    ? rawTab
    : visibleTabs[0]?.id || 'daily';

  useEffect(() => {
    if (visibleTabs.length > 0 && !isTabAllowed) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', visibleTabs[0].id);
          return next;
        },
        { replace: true }
      );
    }
  }, [visibleTabs, isTabAllowed, setSearchParams]);

  const handleTabChange = (tabId: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tabId);
        return next;
      },
      { replace: true }
    );
  };

  if (visibleTabs.length === 0) {
    return (
      <ErrorBoundary>
        <PageContainer>
          <AccessDeniedView
            title={t('attendanceHub.accessRestricted', 'Staff Attendance Access Restricted')}
            sectionKey={['staff_daily_attendance', 'teacher_class_attendance']}
          />
        </PageContainer>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <PageContainer className="space-y-4">
        <div className="print:hidden">
          <TabSwitcher
            tabs={visibleTabs}
            activeTab={activeTab}
            onChange={handleTabChange}
          />
        </div>

        <div className="min-w-0">
          {activeTab === 'conduction' ? (
            <TeacherAttendanceView isEmbedded={true} />
          ) : (
            <StaffDailyAttendanceView isEmbedded={true} />
          )}
        </div>
      </PageContainer>
    </ErrorBoundary>
  );
}
