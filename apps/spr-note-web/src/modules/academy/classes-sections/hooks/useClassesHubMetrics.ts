import { useCallback, useEffect, useState } from 'react';
import { getSectionMetrics } from '@/api/academy';
import { fetchWithAuth } from '@/utils/authService';
import type {
  ClassMetrics,
  DepartmentMetrics,
  GroupMetrics,
  SectionMetrics,
} from '../types';

const DEFAULT_DEPT_METRICS: DepartmentMetrics = {
  total_departments: 0,
  total_classes: 0,
  total_enrolled_students: 0,
  quran_tracker_count: 0,
};

const DEFAULT_CLASS_METRICS: ClassMetrics = {
  total_classes: 0,
  total_enrolled_students: 0,
  avg_students_per_class: 0.0,
  total_departments: 0,
};

const DEFAULT_SECTION_METRICS: SectionMetrics = {
  total_sections: 0,
  total_capacity: 0,
  total_enrolled: 0,
  occupancy_rate: 0,
};

const DEFAULT_GROUP_METRICS: GroupMetrics = {
  total_groups: 0,
  total_assigned_students: 0,
  total_classes: 0,
  active_mentors: 0,
};

function getMetricsCacheKey(tenantId: string | number | null | undefined): string {
  return `spr_classes_metrics_${tenantId || 'default'}_v1`;
}

export function useClassesHubMetrics(activeTenantId: string | number | null | undefined) {
  const initialSnapshot = (() => {
    try {
      const raw = localStorage.getItem(getMetricsCacheKey(activeTenantId));
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          deptMetrics: parsed.deptMetrics || DEFAULT_DEPT_METRICS,
          classMetrics: parsed.classMetrics || DEFAULT_CLASS_METRICS,
          sectionMetrics: parsed.sectionMetrics || DEFAULT_SECTION_METRICS,
          groupMetrics: parsed.groupMetrics || DEFAULT_GROUP_METRICS,
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      deptMetrics: DEFAULT_DEPT_METRICS,
      classMetrics: DEFAULT_CLASS_METRICS,
      sectionMetrics: DEFAULT_SECTION_METRICS,
      groupMetrics: DEFAULT_GROUP_METRICS,
    };
  })();

  const [deptMetrics, setDeptMetrics] = useState<DepartmentMetrics>(initialSnapshot.deptMetrics);
  const [classMetrics, setClassMetrics] = useState<ClassMetrics>(initialSnapshot.classMetrics);
  const [sectionMetrics, setSectionMetrics] = useState<SectionMetrics>(initialSnapshot.sectionMetrics);
  const [groupMetrics, setGroupMetrics] = useState<GroupMetrics>(initialSnapshot.groupMetrics);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(getMetricsCacheKey(activeTenantId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.deptMetrics) setDeptMetrics(parsed.deptMetrics);
        if (parsed.classMetrics) setClassMetrics(parsed.classMetrics);
        if (parsed.sectionMetrics) setSectionMetrics(parsed.sectionMetrics);
        if (parsed.groupMetrics) setGroupMetrics(parsed.groupMetrics);
      }
    } catch {
      // ignore storage errors
    }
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

    window.addEventListener('spr_tenant_changed', handleRefresh);
    window.addEventListener('spr_departments_updated', handleRefresh);
    window.addEventListener('spr_class_updated', handleRefresh);
    window.addEventListener('spr_section_updated', handleRefresh);
    window.addEventListener('spr_group_updated', handleRefresh);

    return () => {
      window.removeEventListener('spr_tenant_changed', handleRefresh);
      window.removeEventListener('spr_departments_updated', handleRefresh);
      window.removeEventListener('spr_class_updated', handleRefresh);
      window.removeEventListener('spr_section_updated', handleRefresh);
      window.removeEventListener('spr_group_updated', handleRefresh);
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
