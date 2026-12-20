import type { DayPeriodItem } from '../shared/types';

export type {
  DayPeriodItem,
  UseAttendanceDateManagerParams,
  UseAttendanceDateManagerReturn,
} from '../shared/types';

export interface ClassAttendanceViewProps {
  classId?: string | number;
  groupId?: string | number;
  hideHeader?: boolean;
  onStudentClick?: (student: any) => void;
  [key: string]: any;
}

export interface AttendanceRecordItem {
  id?: string | number;
  student?: string | number;
  date?: string;
  status?: string; // 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | 'LEAVE'
  check_in_time?: string;
  check_out_time?: string;
  late_minutes?: number;
  note?: string;
  status_display?: string;
  [key: string]: any;
}

export interface AttendanceStudentItem {
  id: string | number;
  student_id?: string | number;
  name: string;
  name_en?: string;
  roll_number?: string | number;
  uniq_id?: string;
  student_id_card_number?: string;
  student_class?: any;
  student_class_name?: string;
  student_section?: any;
  student_section_name?: string;
  section_name?: string;
  department?: any;
  department_name?: string;
  records?: Record<string, AttendanceRecordItem>;
  attendance?: Record<string, AttendanceRecordItem>;
  summary?: {
    present?: number;
    absent?: number;
    late?: number;
    leave?: number;
    excused?: number;
    total_days?: number;
    percentage?: number;
  };
  [key: string]: any;
}

export interface AttendanceMatrixData {
  students?: AttendanceStudentItem[];
  days?: DayPeriodItem[];
  dates?: string[];
  summary?: {
    total_students?: number;
    average_attendance?: number;
    present_count?: number;
    absent_count?: number;
    late_count?: number;
  };
  [key: string]: any;
}
