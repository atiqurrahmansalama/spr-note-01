/**
 * SPR Note — Unified Attendance Module Barrel
 * ===========================================
 * Consolidates Class, Residential, Staff & Teacher Conduction, Ad-Hoc Headcount,
 * QR Check-In, Attendance Settings, and all shared Attendance Register components/hooks.
 */

export * from './shared';
export { ClassAttendanceView } from './class';
export type {
  ClassAttendanceViewProps,
  AttendanceRecordItem,
  AttendanceStudentItem,
  AttendanceMatrixData,
} from './class';
export * from './staff';
export { default as ResidentialAttendanceView } from './ResidentialAttendanceView';
export { default as AdHocHeadcountView } from './AdHocHeadcountView';
export { default as AttendanceSettingsView } from './AttendanceSettingsView';
export { default as QrAttendanceHubView } from './qr-scanner/QrAttendanceHubView';
export {
  EntryExitLogView,
  EntryExitLogPanel,
  ManualGatePunchDrawer,
  useEntryExitLogs,
  pairGatePunchesByPersonAndDate,
} from './entry-exit';
export type {
  GateDirection,
  GatePersonType,
  EntryExitSessionStatus,
  GateEntryExitRawLog,
  PairedEntryExitRow,
  ManualGatePunchPayload,
  EntryExitPanelProps,
} from './entry-exit';
