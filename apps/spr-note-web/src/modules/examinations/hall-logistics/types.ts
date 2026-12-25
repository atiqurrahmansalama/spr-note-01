import React from 'react';

export type HallLogisticsTab = 'ADMIT_CARDS' | 'SEAT_PLAN' | 'ATTENDANCE_SHEETS';

export interface AdmitCardRoutineItem {
  id: string;
  subjectName: string;
  subjectCode?: string;
  examDate: string;
  dayOfWeek?: string;
  startTime: string;
  endTime: string;
  roomNumber?: string;
  fullMarks?: number;
}

export interface AdmitCardStudent {
  id: string | number;
  rollNumber: string | number;
  uniqId: string;
  name: string;
  nameBn?: string;
  className: string;
  classId: string | number;
  sectionName?: string;
  sectionId?: string | number;
  groupName?: string;
  photoUrl?: string;
  gender?: string;
  fatherName?: string;
  sessionYear: string;
  examTitle: string;
  examId: string | number;
  roomNumber?: string;
  routine: AdmitCardRoutineItem[];
  codeOfConduct?: string[];
  verificationToken?: string;
  eligibility?: EligibilityEvaluation;
}

export interface DeskSlipItem {
  id: string | number;
  studentId: string | number;
  rollNumber: string | number;
  uniqId: string;
  name: string;
  nameBn?: string;
  className: string;
  classId: string | number;
  sectionName?: string;
  groupName?: string;
  examTitle: string;
  roomName: string;
  benchNumber: string | number;
  seatPosition?: 'Left' | 'Right' | 'Center' | 'Seat 1' | 'Seat 2' | 'Seat 3' | string;
  sessionYear: string;
  allocationStrategy?: SeatAllocationStrategy;
}

export interface HallAttendanceStudentRow {
  sl: number;
  studentId: string | number;
  rollNumber: string | number;
  uniqId: string;
  name: string;
  className: string;
  sectionName?: string;
  scriptSerialNo?: string;
  extraScriptCount?: number | string;
  status?: 'PRESENT' | 'ABSENT' | 'EXPELLED';
  remarks?: string;
}

export interface HallAttendanceSheetData {
  examId: string | number;
  examTitle: string;
  sessionYear: string;
  subjectName: string;
  subjectCode?: string;
  paper?: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomName: string;
  roomCapacity?: number;
  invigilatorName?: string;
  institutionName: string;
  institutionLogo?: string;
  institutionAddress?: string;
  students: HallAttendanceStudentRow[];
}

export type AdmitCardPrintLayout = '1_PER_PAGE' | '2_PER_PAGE' | '4_PER_PAGE';
export type DeskSlipPrintLayout = '6_PER_PAGE' | '8_PER_PAGE' | '10_PER_PAGE';

export type EligibilityStatus = 'ELIGIBLE' | 'WITHHELD' | 'OVERRIDE';
export type SeatAllocationStrategy = 'INTERLEAVED' | 'SEQUENTIAL' | 'SHUFFLED';

export interface EligibilityPolicy {
  requireFeeClearance: boolean;
  requireAttendanceThreshold: boolean;
  minAttendancePercent: number;
  requireRollAssigned: boolean;
}

export interface EligibilityEvaluation {
  status: EligibilityStatus;
  reasons: string[];
  feeDue: number;
  attendancePercent: number | null;
  hasRoll: boolean;
  overrideBy?: string;
  overrideAt?: string;
  overrideReason?: string;
}

export interface HallRoomSpec {
  id: string;
  name: string;
  benches: number;
  seatsPerBench: 1 | 2 | 3;
}

export interface RoomCapacitySummary {
  roomName: string;
  benches: number;
  seatsPerBench: number;
  capacity: number;
  assigned: number;
  available: number;
  occupancyPercent: number;
}

export interface AdmitCardPrintAuditEntry {
  id: string;
  examId: string | number;
  count: number;
  mode: 'ORIGINAL' | 'DUPLICATE' | 'REISSUE';
  printedBy: string;
  printedAt: string;
}
