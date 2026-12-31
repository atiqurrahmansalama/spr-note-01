export type DutyAttendanceStatus =
  | 'ASSIGNED'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'ABSENT'
  | 'REPLACED';

export interface CoInvigilatorEntry {
  teacherId: string;
  teacherName: string;
}

export interface ReserveTeacherEntry {
  teacherId: string;
  teacherName: string;
  departmentName?: string;
}

export interface InvigilationSwapRecord {
  fromTeacherId: string;
  fromTeacherName: string;
  toTeacherId: string;
  toTeacherName: string;
  reason?: string;
  swappedAt: string;
}

export interface InvigilationAssignment {
  id: string;
  examId: string;
  examDate: string;
  shiftId: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  roomNo: string;
  classes: string[];
  subjects: string[];
  examinerIds: string[];
  subjectCount: number;
  leadInvigilatorId: string;
  leadInvigilatorName: string;
  coInvigilators: CoInvigilatorEntry[];
  status: DutyAttendanceStatus;
  notes?: string;
  replacedFrom?: InvigilationSwapRecord | null;
  updatedAt?: string;
}

export interface AutoRosterConfig {
  antiBiasEnabled: boolean;
  fillEmptyOnly: boolean;
  maxDutiesPerTeacher: number;
  coInvigilatorsPerHall: number;
  reserveCount: number;
}

export interface TeacherLoadSlotSummary {
  teacherId: string;
  teacherName: string;
  totalDuties: number;
  slotKeys: Set<string>;
  hasBackToBackFatigue: boolean;
  loadRatio: number; // 0..1 relative to max
}

export interface InvigilationViewOption {
  value: string;
  label: string;
}

export interface InvigilationScheduleViewProps {
  initialExamId?: string | null;
}

export type InvigilationViewMode = 'halls' | 'load' | 'ops';
