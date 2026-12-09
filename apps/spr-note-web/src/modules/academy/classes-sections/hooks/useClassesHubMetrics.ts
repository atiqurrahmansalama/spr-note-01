import { useCallback, useEffect, useState } from 'react';
import { getSectionMetrics } from '@/api/academy';
import {
  ClassIcon,
  DashboardIcon,
  DepartmentIcon,
  GroupIcon,
  SectionIcon,
  SparklesIcon,
  StudentIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import type { MetricItem } from '@/components/ui/MetricsGrid';
import { fetchWithAuth } from '@/utils/authService';
import type {
  ClassMetrics,
  DepartmentMetrics,
  GroupMetrics,
  SectionMetrics,
} from '../types';

export type ClassesHubTabKey = 'departments' | 'classes' | 'sections' | 'groups';

export const DEFAULT_DEPT_METRICS: DepartmentMetrics = {
  total_departments: 0,
  total_classes: 0,
  total_enrolled_students: 0,
  quran_tracker_count: 0,
};

export const DEFAULT_CLASS_METRICS: ClassMetrics = {
  total_classes: 0,
  total_enrolled_students: 0,
  avg_students_per_class: 0.0,
  total_departments: 0,
};

export const DEFAULT_SECTION_METRICS: SectionMetrics = {
  total_sections: 0,
  total_capacity: 0,
  total_enrolled: 0,
  occupancy_rate: 0,
};

export const DEFAULT_GROUP_METRICS: GroupMetrics = {
  total_groups: 0,
  total_assigned_students: 0,
  total_classes: 0,
  active_mentors: 0,
};

function getMetricsCacheKey(tenantId: string | number | null | undefined): string {
  return `spr_classes_metrics_${tenantId || 'default'}_v1`;
}

function readCachedMetrics(tenantId: string | number | null | undefined) {
  try {
    const raw = localStorage.getItem(getMetricsCacheKey(tenantId));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        deptMetrics: { ...DEFAULT_DEPT_METRICS, ...(parsed.deptMetrics || {}) },
        classMetrics: { ...DEFAULT_CLASS_METRICS, ...(parsed.classMetrics || {}) },
        sectionMetrics: { ...DEFAULT_SECTION_METRICS, ...(parsed.sectionMetrics || {}) },
        groupMetrics: { ...DEFAULT_GROUP_METRICS, ...(parsed.groupMetrics || {}) },
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    deptMetrics: { ...DEFAULT_DEPT_METRICS },
    classMetrics: { ...DEFAULT_CLASS_METRICS },
    sectionMetrics: { ...DEFAULT_SECTION_METRICS },
    groupMetrics: { ...DEFAULT_GROUP_METRICS },
  };
}

/**
 * Canonical Single Source of Truth KPI card builder for Classes & Sections tabs and standalone views.
 */
export function buildClassesHubKpiCards(
  tab: ClassesHubTabKey,
  metrics: {
    deptMetrics: DepartmentMetrics;
    classMetrics: ClassMetrics;
    sectionMetrics: SectionMetrics;
    groupMetrics: GroupMetrics;
  },
  t: (key: string, fallback: string, params?: Record<string, any>) => string,
  formatNumber: (val: number | string) => string
): MetricItem[] {
  const { deptMetrics, classMetrics, sectionMetrics, groupMetrics } = metrics;

  if (tab === 'departments') {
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
        label: t('quranTrackerDepts', 'Progress Tracking Depts'),
        value: formatNumber(deptMetrics.quran_tracker_count ?? 0),
        icon: SparklesIcon,
        color: 'emerald',
        subLabel: t('hifzEnabled', 'Progress assessment'),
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

  if (tab === 'sections') {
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

  if (tab === 'groups') {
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
}

export function useClassesHubMetrics(activeTenantId: string | number | null | undefined) {
  const initialSnapshot = readCachedMetrics(activeTenantId);

  const [deptMetrics, setDeptMetrics] = useState<DepartmentMetrics>(initialSnapshot.deptMetrics);
  const [classMetrics, setClassMetrics] = useState<ClassMetrics>(initialSnapshot.classMetrics);
  const [sectionMetrics, setSectionMetrics] = useState<SectionMetrics>(initialSnapshot.sectionMetrics);
  const [groupMetrics, setGroupMetrics] = useState<GroupMetrics>(initialSnapshot.groupMetrics);

  // Immediately hydrate or reset when switching tenants to prevent cross-tenant stale data
  useEffect(() => {
    const snap = readCachedMetrics(activeTenantId);
    setDeptMetrics(snap.deptMetrics);
    setClassMetrics(snap.classMetrics);
    setSectionMetrics(snap.sectionMetrics);
    setGroupMetrics(snap.groupMetrics);
  }, [activeTenantId]);

  const loadAllMetrics = useCallback(async () => {
    try {
      const tenantParam =
        activeTenantId && activeTenantId !== 'ALL' ? `?institution=${activeTenantId}` : '';
      const [classRes, deptRes, secRes, groupRes, groupsListRes] = await Promise.allSettled([
        fetchWithAuth(`/api/v1/classes/metrics/${tenantParam}`),
        fetchWithAuth(`/api/v1/departments/metrics/${tenantParam}`),
        getSectionMetrics({
          ...(activeTenantId && activeTenantId !== 'ALL' ? { institution: activeTenantId } : {}),
        }),
        fetchWithAuth(`/api/v1/groups/metrics/${tenantParam}`),
        fetchWithAuth(`/api/v1/groups/${tenantParam}`),
      ]);

      let nextDeptMetrics: DepartmentMetrics = { ...DEFAULT_DEPT_METRICS };
      if (deptRes.status === 'fulfilled' && deptRes.value.ok) {
        const deptData = await deptRes.value.json();
        nextDeptMetrics = {
          total_departments: deptData.total_departments ?? 0,
          total_classes: deptData.total_classes ?? 0,
          total_enrolled_students: deptData.total_enrolled_students ?? 0,
          quran_tracker_count: deptData.quran_tracker_count ?? 0,
        };
        setDeptMetrics(nextDeptMetrics);
      }
      const totalDepts = nextDeptMetrics.total_departments;

      let nextClassMetrics: ClassMetrics = {
        ...DEFAULT_CLASS_METRICS,
        total_departments: totalDepts,
      };
      if (classRes.status === 'fulfilled' && classRes.value.ok) {
        const d = await classRes.value.json();
        nextClassMetrics = {
          total_classes: d.total_classes ?? 0,
          total_enrolled_students: d.total_enrolled_students ?? 0,
          avg_students_per_class: d.avg_students_per_class ?? 0,
          total_departments: d.total_departments ?? totalDepts,
        };
        setClassMetrics(nextClassMetrics);
      }

      let nextSectionMetrics: SectionMetrics = { ...DEFAULT_SECTION_METRICS };
      if (secRes.status === 'fulfilled') {
        const sd = secRes.value || {};
        nextSectionMetrics = {
          total_sections: sd.total_sections ?? 0,
          total_capacity: sd.total_capacity ?? 0,
          total_enrolled: sd.total_enrolled ?? 0,
          occupancy_rate: sd.occupancy_rate ?? 0,
        };
        setSectionMetrics(nextSectionMetrics);
      }

      let nextGroupMetrics: GroupMetrics = { ...DEFAULT_GROUP_METRICS };
      if (groupRes.status === 'fulfilled' && groupRes.value.ok) {
        const gd = await groupRes.value.json();
        let mentorsCount = gd.active_mentors ?? 0;
        if (!mentorsCount && groupsListRes.status === 'fulfilled' && groupsListRes.value.ok) {
          const gl = await groupsListRes.value.json();
          const items = Array.isArray(gl) ? gl : gl.results || [];
          mentorsCount = items.filter((i: any) => i.mentor_teacher_name).length;
        }
        nextGroupMetrics = {
          total_groups: gd.total_groups ?? 0,
          total_assigned_students: gd.total_assigned_students ?? 0,
          total_classes: gd.total_classes ?? 0,
          active_mentors: mentorsCount,
        };
        setGroupMetrics(nextGroupMetrics);
      }

      try {
        localStorage.setItem(
          getMetricsCacheKey(activeTenantId),
          JSON.stringify({
            deptMetrics: nextDeptMetrics,
            classMetrics: nextClassMetrics,
            sectionMetrics: nextSectionMetrics,
            groupMetrics: nextGroupMetrics,
          })
        );
      } catch {
        // ignore quota errors
      }
    } catch {
      // graceful fallback
    }
  }, [activeTenantId]);

  useEffect(() => {
    loadAllMetrics();
    const handleRefresh = () => loadAllMetrics();

    const refreshEvents = [
      'spr_tenant_changed',
      'spr_departments_updated',
      'spr_class_updated',
      'spr_section_updated',
      'spr_group_updated',
      'spr_student_updated',
      'spr_admission_updated',
      'spr_academy_updated',
    ];

    refreshEvents.forEach((evt) => window.addEventListener(evt, handleRefresh));
    return () => {
      refreshEvents.forEach((evt) => window.removeEventListener(evt, handleRefresh));
    };
  }, [loadAllMetrics]);

  return {
    deptMetrics,
    classMetrics,
    sectionMetrics,
    groupMetrics,
    loadAllMetrics,
  };
}
