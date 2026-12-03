import React, { useEffect, useMemo } from 'react';
import { LifecycleTimelineTab } from '@/components/common/timeline';
import { lifecycleTimelineStore } from '@/components/common/timeline/lifecycleTimelineStore';
import { useTenant } from '@/context/TenantContext';
import type { StudentFullProfile } from '../types';
import type { LifecycleTimelineRecord } from '@/components/common/timeline';

export interface StudentTimelineTabProps {
  student?: StudentFullProfile | any;
  timeline?: any[];
  className?: string;
}

export const StudentTimelineTab: React.FC<StudentTimelineTabProps> = ({
  student,
  className = '',
}) => {
  const { currentInstitution, activeTenantId } = useTenant() as any;
  const resolvedTenantId = currentInstitution?.id || activeTenantId;
  const initialDate = student?.admission_date || student?.created_at || new Date().toISOString().split('T')[0];
  const initialRecord: LifecycleTimelineRecord = {
    id: `admission_${student?.id || 'new'}`,
    date: typeof initialDate === 'string' ? initialDate.split('T')[0] : '2026-01-01',
    badge: 'Admission Enrolment',
    title: `Enrolled in ${student?.student_class_name || 'Academic Class'}`,
    subtitle: `Academic Session ${student?.session_year || student?.academic_year || 'Current'}`,
    description: `Student officially enrolled in ${student?.student_class_name || 'Academy'}${
      student?.section_name ? ` (Section: ${student.section_name})` : ''
    }.`,
    iconKey: 'admission',
    created_at: new Date().toISOString(),
  };

  // Sync backend StudentAcademicHistory records into editable Lifecycle Timeline milestones
  const academicTransferMilestones = useMemo<LifecycleTimelineRecord[]>(() => {
    const historyList = Array.isArray(student?.academic_history) ? student.academic_history : [];
    if (historyList.length === 0) return [];

    // Order chronologically so we can describe previous -> new placement cleanly
    const ordered = [...historyList].sort((a: any, b: any) => {
      const da = new Date(a.start_date || a.created_at || 0).getTime();
      const db = new Date(b.start_date || b.created_at || 0).getTime();
      return da - db;
    });

    return ordered.map((item: any, idx: number) => {
      const destParts = [item.student_class_name, item.student_group_name].filter(Boolean);
      const destSummary = destParts.join(' • ') || item.department_name || 'Updated Academic Placement';

      const prevItem = idx > 0 ? ordered[idx - 1] : null;
      const prevParts = prevItem
        ? [prevItem.student_class_name, prevItem.student_group_name].filter(Boolean)
        : [];
      const prevSummary = prevParts.join(' • ');

      const dateVal =
        typeof item.start_date === 'string' && item.start_date
          ? item.start_date.split('T')[0]
          : typeof item.created_at === 'string'
          ? item.created_at.split('T')[0]
          : new Date().toISOString().split('T')[0];

      return {
        id: `acad_hist_${item.id}`,
        date: dateVal,
        badge: 'Academic Transfer',
        title: `Transferred to ${destSummary}`,
        subtitle: prevSummary
          ? `From ${prevSummary} → ${destSummary}`
          : item.department_name || 'Academic Placement Update',
        description: item.transition_reason || 'Academic Reassignment / Level Promotion',
        iconKey: 'transfer',
        color: 'cobalt',
        created_at: item.created_at || new Date().toISOString(),
      };
    });
  }, [student?.academic_history]);

  useEffect(() => {
    if (!student?.id || academicTransferMilestones.length === 0) return;
    lifecycleTimelineStore.syncExternalEvents(
      resolvedTenantId,
      'student',
      student.id,
      academicTransferMilestones
    );
  }, [resolvedTenantId, student?.id, academicTransferMilestones]);

  return (
    <LifecycleTimelineTab
      entityType="student"
      entityId={student?.id || 'unknown'}
      entityName={student?.name_en || student?.name || 'Student'}
      entitySubtitle={student?.student_class_name}
      initialRecord={initialRecord}
      className={className}
    />
  );
};

export default StudentTimelineTab;
