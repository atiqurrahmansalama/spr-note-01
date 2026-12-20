export interface AdHocHeadcountSession {
  id: string | number;
  title: string;
  student_class?: string | number | null;
  student_class_name?: string | null;
  student_group?: string | number | null;
  student_group_name?: string | null;
  date_time: string;
  total_expected: number;
  total_verified: number;
  verified_student_ids?: Array<string | number>;
  notes?: string;
  conducted_by?: string | number | null;
  conducted_by_name?: string | null;
}

export interface HeadcountStudentItem {
  id: string | number;
  roll_number?: string | number | null;
  student_id?: string | number | null;
  name?: string;
  name_en?: string;
  name_bn?: string;
  name_ar?: string;
  name_ur?: string;
  name_i18n?: Record<string, string>;
  group_name?: string | null;
  class_name?: string | null;
  section_name?: string | null;
}

export interface HeadcountClassOption {
  id: string | number;
  name: string;
  department?: string | number | { id?: string | number } | null;
}

export interface HeadcountGroupOption {
  id: string | number;
  name: string;
  student_class?: string | number | { id?: string | number } | null;
  student_class_id?: string | number | null;
}

export interface CreateHeadcountSessionPayload {
  title: string;
  classId: string;
  groupId: string;
  notes: string;
}

export interface UpdateHeadcountSessionPayload {
  id: string | number;
  title: string;
  notes: string;
}

export type HeadcountStudentStatusFilter = 'ALL' | 'VERIFIED' | 'PENDING';
export type HistorySessionStatusFilter = 'ALL' | 'COMPLETED' | 'IN_PROGRESS';
