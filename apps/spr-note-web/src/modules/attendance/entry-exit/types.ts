export type GateDirection = 'ENTRY' | 'EXIT' | 'AUTO';
export type GatePersonType = 'ALL' | 'STUDENT' | 'STAFF' | 'VISITOR';
export type EntryExitSessionStatus = 'INSIDE' | 'COMPLETED' | 'EXIT_ONLY';

export interface GateEntryExitRawLog {
  id: string | number;
  institution?: string | number | null;
  institution_name?: string;
  person_type?: 'STUDENT' | 'STAFF' | 'VISITOR';
  student?: string | number | null;
  student_name?: string;
  student_roll?: number;
  student_class_name?: string;
  staff?: string | number | null;
  staff_user_id?: string | number | null;
  staff_name?: string;
  person_name?: string;
  barcode_or_rfid?: string;
  punch_time: string;
  direction: 'ENTRY' | 'EXIT';
  direction_display?: string;
  gate_pass_reason?: string;
  device_name?: string;
  recorded_by?: string | number | null;
  recorded_by_name?: string;
  created_at?: string;
}

export interface PairedEntryExitRow {
  rowKey: string;
  date: string;
  personType: 'STUDENT' | 'STAFF' | 'VISITOR';
  personId: string;
  personCode: string;
  personName: string;
  personSub: string;
  status: EntryExitSessionStatus;
  checkInTime: string;
  checkOutTime: string;
  durationLabel: string;
  deviceName: string;
  remarks: string;
  punchCount: number;
  lastPunchDirection: 'ENTRY' | 'EXIT';
  rawPunches: GateEntryExitRawLog[];
}

export interface ManualGatePunchPayload {
  personType: 'STUDENT' | 'STAFF' | 'VISITOR';
  studentId?: string;
  staffId?: string;
  personName?: string;
  barcode?: string;
  direction: GateDirection;
  deviceName: string;
  remarks: string;
  punchTime?: string;
}

export interface EntryExitPanelProps {
  entityScope?: GatePersonType;
  personId?: string | number | null;
  personName?: string;
  lockedBarcode?: string;
  defaultSearchQuery?: string;
  defaultRemarks?: string;
  compact?: boolean;
  showMetrics?: boolean;
  allowManualRecord?: boolean;
  allowQrScanner?: boolean;
  allowDelete?: boolean;
  title?: string;
  subtitle?: string;
}
