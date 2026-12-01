import React from 'react';
import { AttendanceRegisterFilterPanel } from '@/modules/attendance/shared';
import type { ResidentialCheckpoint } from '../types';

export interface ResidentialFilterPanelProps {
  t: (key: string, fallback: string) => string;
  gregorianTitle: string;
  hijriTitle: string;
  isFullHijriMonth: boolean;
  isHijriEnabled: boolean;
  isEditing: boolean;
  stepLabels: { prev: string; next: string };
  isCurrentPeriodToday: boolean;
  isAtMinBound: boolean;
  isAtMaxBound: boolean;
  activeYearName?: string;
  onStepBackward: () => void;
  onStepForward: () => void;
  onGoToToday: () => void;
  departments: any[];
  classes: any[];
  sections: any[];
  groups: any[];
  checkpoints: ResidentialCheckpoint[];
  departmentId: string;
  classId: string;
  sectionId: string;
  groupId: string;
  checkpointId: string;
  startDate: string;
  endDate: string;
  minDate?: string;
  maxDate?: string;
  onDepartmentChange: (val: string) => void;
  onClassChange: (val: string) => void;
  onSectionChange: (val: string) => void;
  onGroupChange: (val: string) => void;
  onCheckpointChange: (val: string) => void;
  onRangeSelect: (start: string, end: string) => void;
  onResetDateRange: () => void;
  onResetAllFilters: () => void;
}

export default function ResidentialFilterPanel(
  props: ResidentialFilterPanelProps
): React.JSX.Element {
  return (
    <AttendanceRegisterFilterPanel
      {...props}
      slots={props.checkpoints}
      slotId={props.checkpointId}
      slotLabel={props.t('checkpointLabel', 'Checkpoint')}
      allSlotsLabel={props.t('allCheckpoints', 'All Checkpoints (Daily Roll Call)')}
      onSlotChange={props.onCheckpointChange}
    />
  );
}
