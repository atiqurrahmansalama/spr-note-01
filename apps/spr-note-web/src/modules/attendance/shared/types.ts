export type StudentRegisterMode = 'residential' | 'class';

export interface AttendanceSlotItem {
  id: string;
  name: string;
  order?: number;
  order_rank?: number;
  time?: string;
  start_time?: string;
  end_time?: string;
  teacher_id?: string | null;
  teacher_name?: string;
  effective_from?: string | null;
  effective_to?: string | null;
  history_log?: any[];
  is_deleted?: boolean;
}

export interface StudentAttendanceFiltersState {
  departmentId?: string;
  classId?: string;
  sectionId?: string;
  groupId?: string;
  checkpointId?: string;
  slotId?: string;
  teacherId?: string;
  year?: number;
  month?: number;
  startDate?: string;
  endDate?: string;
  hasExplicitDateChoice?: boolean;
  hasCustomDateOverride?: boolean;
}
