import React, { useCallback } from 'react';
import { MatrixIcon } from '@/components/ui/Icons';
import { StudentAttendanceRegister } from '@/modules/attendance/shared';
import { attendanceFilters } from '@/utils/localStore';
import { useClassAttendanceTranslation } from './locales';
import type { ClassAttendanceViewProps } from './types';

/**
 * Class Attendance Matrix View
 * Reuses the unified StudentAttendanceRegister engine from Residential Attendance
 * with dynamic Class Period (`Time & Period`) slots and zero hardcoded presets.
 */
export default function ClassAttendanceView({
  departmentId: propDepartmentId,
  classId: propClassId,
  sectionId: propSectionId,
  groupId: propGroupId,
  hideHeader = false,
  onStudentClick,
}: ClassAttendanceViewProps & {
  departmentId?: string | number | null;
  sectionId?: string | number | null;
}): React.JSX.Element {
  const { t } = useClassAttendanceTranslation();

  const loadSavedFilters = useCallback(
    (tid?: string | null) => attendanceFilters.getMonthlyFilters(tid),
    []
  );
  const saveFilters = useCallback(
    (tid: string | null | undefined, state: any) =>
      attendanceFilters.saveMonthlyFilters(tid, state),
    []
  );

  return (
    <StudentAttendanceRegister
      mode="class"
      t={t}
      departmentId={propDepartmentId}
      classId={propClassId}
      sectionId={propSectionId}
      groupId={propGroupId}
      hideHeader={hideHeader}
      onStudentClick={onStudentClick}
      headerIcon={MatrixIcon}
      title={t('title', 'Class Attendance')}
      subtitle={t(
        'subtitle',
        'Time & Period attendance register for daily academic classes and student sections'
      )}
      descriptorLabel={t('descriptorLabel', 'Time & Period')}
      slotLabel={t('periodLabel', 'Period')}
      allSlotsLabel={t('allPeriods', 'All Periods (Daily Routine)')}
      showTeacherFilter={true}
      timelineDrawerKey="period-timeline"
      timelineTitle={t('periodTimelineTitle', 'Class Period Timeline')}
      adminOverrideTitle={t('adminOverrideTitle', 'Admin Period Override')}
      csvFilePrefix="class_attendance"
      emptyMessage={t('emptyMessage', 'No students found for the selected class filters.')}
      loadSavedFilters={loadSavedFilters}
      saveFilters={saveFilters}
    />
  );
}
