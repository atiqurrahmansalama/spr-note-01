export type ResidentialAttendanceStatus =
  | 'PRESENT'
  | 'ABSENT'
  | 'LATE'
  | 'ON_LEAVE'
  | 'LEAVE'
  | 'NOT_APPLICABLE'
  | '';

export interface ResidentialCheckpoint {
  id: string;
  name: string;
  time: string;
  warden_name?: string;
  warden_id?: string;
  effective_from?: string;
  effective_to?: string;
  is_deleted?: boolean;
  deleted_at?: string;
  history_log?: any[];
}

export interface ResidentialCellRecord {
  status: ResidentialAttendanceStatus | string;
  recorded_by_id?: string | number | null;
  recorded_by_name?: string;
  recorded_at?: string;
  in_time?: string;
  time_in?: string;
  late_minutes?: number;
  remarks?: string;
  notes?: string;
  verified_by_name?: string;
}

export type ResidentialRecordsMap = Record<string, ResidentialCellRecord | string>;

export interface ResidentialFiltersState {
  departmentId?: string;
  classId?: string;
  sectionId?: string;
  groupId?: string;
  checkpointId?: string;
  year?: number;
  month?: number;
  startDate?: string;
  endDate?: string;
  hasExplicitDateChoice?: boolean;
}

export interface ResidentialAttendanceViewProps {
  departmentId?: string | number;
  classId?: string | number;
  sectionId?: string | number;
  groupId?: string | number;
  hideHeader?: boolean;
  onStudentClick?: (studentId: string | number) => void;
}
