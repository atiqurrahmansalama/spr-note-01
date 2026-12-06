import React, { useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  ClassIcon,
  DashboardIcon,
  DepartmentIcon,
  GroupIcon,
  PlusIcon,
  SectionIcon,
  SparklesIcon,
  StudentIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import MetricsGrid from '@/components/ui/MetricsGrid';
import TabSwitcher from '@/components/ui/TabSwitcher';
import { PageContainer } from '@/components/layout';
import { useAuth } from '@/context/AuthContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { isUserSuperAdmin } from '@/utils/roleUtils';
import { ClassManagementView } from './classes';
import { DepartmentManagementView } from './departments';
import { GroupManagementView } from './groups';
import { SectionManagementView } from './sections';
import { useClassesHubMetrics } from './hooks';
import { useClassesSectionsTranslation } from './locales';

export default function ClassesSectionsHubView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { openDrawer } = useRightSidebar();
  const { isSectionEnabled, quotas } = useFeatureControl();
  const { activeTenantId, currentInstitution, isMultiTenantAdmin } = useTenant();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { t, formatNumber } = useClassesSectionsTranslation();

  const isSuperAdmin = isUserSuperAdmin(user, isMultiTenantAdmin);
  const { deptMetrics, classMetrics, sectionMetrics, groupMetrics } =
    useClassesHubMetrics(activeTenantId);

  const urlTab = searchParams.get('tab');
  const pathTab =
    location.pathname === '/academy/departments' ||
    location.pathname === '/student-management/departments'
      ? 'departments'
      : location.pathname === '/academy/sections' || location.pathname === '/sections'
        ? 'sections'
        : location.pathname === '/academy/groups' || location.pathname === '/groups'
          ? 'groups'
          : null;

  const isDepartmentDrawer = searchParams.get('drawer') === 'department';
  const isSectionDrawer = searchParams.get('drawer') === 'section';
  const isGroupDrawer = searchParams.get('drawer') === 'group';
  const rawTab =
    urlTab ||
    pathTab ||
    (isDepartmentDrawer
      ? 'departments'
      : isSectionDrawer
        ? 'sections'
        : isGroupDrawer
          ? 'groups'
          : 'departments');

  const candidateTabs = useMemo(
    () => [
      {
        id: 'departments',
        label: t('departments', 'Departments'),
        icon: DepartmentIcon,
        featureKey: 'campus_tab_departments',
        groupKey: 'campus_group_departments',
      },
      {
        id: 'classes',
        label: t('classes', 'Classes'),
        icon: ClassIcon,
        featureKey: 'classes_tab_classes',
      },
      {
        id: 'sections',
        label: t('sections', 'Sections'),
        icon: SectionIcon,
        featureKey: 'classes_tab_sections',
      },
      {
        id: 'groups',
        label: t('groups', 'Groups'),
        icon: GroupIcon,
        featureKey: 'classes_tab_groups',
      },
    ],
    [t]
  );

  const TABS = useMemo(() => {
    const list = candidateTabs.filter(
      (tab) =>
        isSectionEnabled(tab.featureKey) !== false &&
        (!tab.groupKey || isSectionEnabled(tab.groupKey) !== false)
    );
    return list.length > 0 ? list : candidateTabs;
  }, [candidateTabs, isSectionEnabled]);

  const defaultTab = TABS[0]?.id || 'classes';
  const activeTab = useMemo(() => {
    if (rawTab && TABS.some((tab) => tab.id === rawTab)) return rawTab;
    return defaultTab;
  }, [rawTab, TABS, defaultTab]);

  const [visitedTabs] = useState<Record<string, boolean>>({
    departments: true,
    classes: true,
    sections: true,
    groups: true,
  });

  const handleTabChange = (tabId: string) => {
    if (tabId === activeTab) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tabId);
        return next;
      },
      { replace: true }
    );
  };

  const effectiveQuotas = useMemo(() => {
    const multiDept =
      isSectionEnabled('campus_group_departments') &&
      isSectionEnabled('campus_multi_department');
    return {
      maxDepartments: multiDept
        ? Number(currentInstitution?.max_departments ?? quotas?.max_departments ?? 10) || 1
        : 1,
      maxClasses: Number(currentInstitution?.max_classes ?? quotas?.max_classes ?? 50) || 1,
      maxSections: Number(currentInstitution?.max_sections ?? quotas?.max_sections ?? 100) || 1,
      maxGroups: Number(currentInstitution?.max_groups ?? quotas?.max_groups ?? 100) || 1,
    };
  }, [currentInstitution, quotas, isSectionEnabled]);

  const handlePrimaryAction = () => {
    if (!isSuperAdmin) {
      if (
        activeTab === 'departments' &&
        (deptMetrics.total_departments ?? 0) >= effectiveQuotas.maxDepartments
      ) {
        showToast(
          t(
            'departmentLimitReached',
            `Department limit reached (${effectiveQuotas.maxDepartments}). Update quota in Feature & Module Control.`,
            { count: formatNumber(effectiveQuotas.maxDepartments) }
          ),
          'warning'
        );
        return;
      }
      if (
        activeTab === 'classes' &&
        (classMetrics.total_classes ?? 0) >= effectiveQuotas.maxClasses
      ) {
        showToast(
          t(
            'classLimitReached',
            `Class limit reached (${effectiveQuotas.maxClasses}). Update quota in Feature & Module Control.`,
            { count: formatNumber(effectiveQuotas.maxClasses) }
          ),
          'warning'
        );
        return;
      }
      if (
        activeTab === 'sections' &&
        (sectionMetrics.total_sections ?? 0) >= effectiveQuotas.maxSections
      ) {
        showToast(
          t(
            'sectionLimitReached',
            `Section limit reached (${effectiveQuotas.maxSections}). Update quota in Feature & Module Control.`,
            { count: formatNumber(effectiveQuotas.maxSections) }
          ),
          'warning'
        );
        return;
      }
      if (
        activeTab === 'groups' &&
        (groupMetrics.total_groups ?? 0) >= effectiveQuotas.maxGroups
      ) {
        showToast(
          t(
            'groupLimitReached',
            `Group limit reached (${effectiveQuotas.maxGroups}). Update quota in Feature & Module Control.`,
            { count: formatNumber(effectiveQuotas.maxGroups) }
          ),
          'warning'
        );
        return;
      }
    }

    if (activeTab === 'departments') openDrawer('department', { mode: 'add' });
    else if (activeTab === 'sections') openDrawer('section', { mode: 'add' });
    else if (activeTab === 'groups') openDrawer('group', { mode: 'add' });
    else openDrawer('class', { mode: 'add' });
  };

  const isPrimaryActionAllowed = useMemo(() => {
    if (activeTab === 'departments') {
      return (
        isSectionEnabled('campus_group_departments') !== false &&
        isSectionEnabled('campus_tab_departments') !== false
      );
    }
    if (activeTab === 'sections') return isSectionEnabled('sections_action_add_section') !== false;
    if (activeTab === 'groups') return isSectionEnabled('groups_action_add_group') !== false;
    return isSectionEnabled('classes_action_add_class') !== false;
  }, [activeTab, isSectionEnabled]);

  const primaryActionLabel = useMemo(() => {
    if (activeTab === 'departments') return t('addDepartment', 'Add Department');
    if (activeTab === 'sections') return t('addSection', 'Add Section');
    if (activeTab === 'groups') return t('addGroup', 'Add Group');
    return t('addClass', 'Add Class');
  }, [activeTab, t]);

  const dynamicCards = useMemo(() => {
    if (activeTab === 'departments') {
      return [
        {
          id: 'metric_0',
          label: t('academicDepartments', 'Academic Departments'),
          value: formatNumber(deptMetrics.total_departments ?? 0),
          icon: DepartmentIcon,
          color: 'accent',
          subLabel: t('activeDivisions', 'Active divisions'),
        },
        {
          id: 'metric_1',
          label: t('quranTrackerDepts', 'Quran Tracker Depts'),
          value: formatNumber(deptMetrics.quran_tracker_count ?? 0),
          icon: SparklesIcon,
          color: 'emerald',
          subLabel: t('hifzEnabled', 'Hifz enabled'),
        },
        {
          id: 'metric_2',
          label: t('assignedClasses', 'Assigned Classes'),
          value: formatNumber(deptMetrics.total_classes ?? 0),
          icon: ClassIcon,
          color: 'sky',
          subLabel: t('acrossDepartments', 'Across departments'),
        },
        {
          id: 'metric_3',
          label: t('enrolledStudents', 'Enrolled Students'),
          value: formatNumber(deptMetrics.total_enrolled_students ?? 0),
          icon: StudentIcon,
          color: 'amber',
          subLabel: t('departmentRoll', 'Department roll'),
        },
      ];
    }

    if (activeTab === 'sections') {
      return [
        {
          id: 'metric_0',
          label: t('totalSections', 'Total Sections'),
          value: formatNumber(sectionMetrics.total_sections ?? 0),
          icon: SectionIcon,
          color: 'accent',
          subLabel: t('activeSections', 'Active sections'),
        },
        {
          id: 'metric_1',
          label: t('totalCapacity', 'Total Capacity'),
          value: formatNumber(sectionMetrics.total_capacity ?? 0),
          icon: StudentIcon,
          color: 'sky',
          subLabel: t('allocatedSeats', 'Allocated seats'),
        },
        {
          id: 'metric_2',
          label: t('enrolledStudents', 'Enrolled Students'),
          value: formatNumber(sectionMetrics.total_enrolled ?? 0),
          icon: StudentIcon,
          color: 'emerald',
          subLabel: t('activeEnrollment', 'Active enrollment'),
        },
        {
          id: 'metric_3',
          label: t('occupancyRate', 'Occupancy Rate'),
          value: `${formatNumber(sectionMetrics.occupancy_rate ?? 0)}%`,
          icon: SparklesIcon,
          color: 'amber',
          subLabel: t('seatUtilization', 'Seat utilization'),
        },
      ];
    }

    if (activeTab === 'groups') {
      return [
        {
          id: 'metric_0',
          label: t('totalGroups', 'Total Groups'),
          value: formatNumber(groupMetrics.total_groups ?? 0),
          icon: GroupIcon,
          color: 'accent',
          subLabel: t('activeBatches', 'Active batches'),
        },
        {
          id: 'metric_1',
          label: t('assignedStudents', 'Assigned Students'),
          value: formatNumber(groupMetrics.total_assigned_students ?? 0),
          icon: StudentIcon,
          color: 'sky',
          subLabel: t('groupEnrollment', 'Group enrollment'),
        },
        {
          id: 'metric_2',
          label: t('parentClasses', 'Parent Classes'),
          value: formatNumber(groupMetrics.total_classes ?? 0),
          icon: ClassIcon,
          color: 'emerald',
          subLabel: t('targetClasses', 'Target classes'),
        },
        {
          id: 'metric_3',
          label: t('activeMentors', 'Active Mentors'),
          value: formatNumber(groupMetrics.active_mentors ?? 0),
          icon: TeacherIcon,
          color: 'amber',
          subLabel: t('groupMentors', 'Group mentors'),
        },
      ];
    }

    return [
      {
        id: 'metric_0',
        label: t('totalClasses', 'Total Classes'),
        value: formatNumber(classMetrics.total_classes ?? 0),
        icon: ClassIcon,
        color: 'accent',
        subLabel: t('academicGrades', 'Academic grades'),
      },
      {
        id: 'metric_1',
        label: t('enrolledStudents', 'Enrolled Students'),
        value: formatNumber(classMetrics.total_enrolled_students ?? 0),
        icon: StudentIcon,
        color: 'sky',
        subLabel: t('activeEnrollment', 'Active enrollment'),
      },
      {
        id: 'metric_2',
        label: t('avgStudentsPerClass', 'Avg Students / Class'),
        value: formatNumber(classMetrics.avg_students_per_class ?? 0),
        icon: DashboardIcon,
        color: 'emerald',
        subLabel: t('classDensity', 'Class density'),
      },
      {
        id: 'metric_3',
        label: t('academicDepartments', 'Academic Departments'),
        value: formatNumber(classMetrics.total_departments ?? 0),
        icon: DepartmentIcon,
        color: 'amber',
        subLabel: t('activeDivisions', 'Active divisions'),
      },
    ];
  }, [activeTab, deptMetrics, sectionMetrics, groupMetrics, classMetrics, formatNumber, t]);

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <TabSwitcher
        tabs={TABS}
        activeTab={activeTab}
        onChange={handleTabChange}
        inlineAction={
          isPrimaryActionAllowed
            ? {
                label: primaryActionLabel,
                icon: PlusIcon,
                onClick: handlePrimaryAction,
              }
            : undefined
        }
      />

      <MetricsGrid items={dynamicCards} variant="kpi" cols={4} />

      <div className="w-full min-h-[460px]">
        {visitedTabs.departments && (
          <div className={activeTab === 'departments' ? 'block' : 'hidden'}>
            <ErrorBoundary componentName="Departments Management">
              <DepartmentManagementView hideHeader hideMetrics isEmbedded />
            </ErrorBoundary>
          </div>
        )}
        {visitedTabs.classes && (
          <div className={activeTab === 'classes' ? 'block' : 'hidden'}>
            <ErrorBoundary componentName="Classes Management">
              <ClassManagementView
                hideHeader
                hideMetrics
                isEmbedded
                isSuperAdmin={isSuperAdmin}
                showSectionsTab={true}
                showGroupsTab={true}
              />
            </ErrorBoundary>
          </div>
        )}
        {visitedTabs.sections && (
          <div className={activeTab === 'sections' ? 'block' : 'hidden'}>
            <ErrorBoundary componentName="Sections Management">
              <SectionManagementView hideHeader hideMetrics isEmbedded />
            </ErrorBoundary>
          </div>
        )}
        {visitedTabs.groups && (
          <div className={activeTab === 'groups' ? 'block' : 'hidden'}>
            <ErrorBoundary componentName="Groups Management">
              <GroupManagementView hideHeader hideMetrics isEmbedded />
            </ErrorBoundary>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
