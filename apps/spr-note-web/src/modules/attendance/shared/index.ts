export * from './types';
export * from './hooks/useAttendanceMetadata';
export * from './hooks/useStudentRegisterMatrix';
export * from './hooks/useConfiguredClassPeriodSlots';
export {
  default as useAttendanceDateManager,
  isEventImpactedForModule,
  MONTH_NAMES,
  WEEKDAY_NAMES,
} from './hooks/useAttendanceDateManager';
export * from './utils/pendingMarksBuffer';
export * from './utils/exportAttendanceCsv';
export { default as AttendanceRegisterFilterPanel } from './components/AttendanceRegisterFilterPanel';
export { default as StudentAttendanceRegister } from './components/StudentAttendanceRegister';
export {
  default as AttendanceTable,
  TakeAttendanceButton,
  AttendanceDateStepper,
  type AttendanceTableProps,
  type AttendanceRowItem,
  type DayHeaderItem,
} from './components/AttendanceTable';
export {
  default as AdminAttendanceDrawer,
  type AdminAttendanceDrawerProps,
  type AdminAttendanceSavePayload,
} from './components/AdminAttendanceDrawer';
export {
  default as AttendanceCellDetailsDrawer,
  type AttendanceCellDetailsDrawerProps,
} from './components/AttendanceCellDetailsDrawer';
export {
  default as AttendanceRegisterDetailsDrawer,
  type AttendanceRegisterDetailsDrawerProps,
  type RegisterScopeBadgeItem,
  type AttendanceRegisterModuleKind,
} from './components/AttendanceRegisterDetailsDrawer';
export { useAttendanceRegisterDetailsTranslation } from './components/register-details/locales';
export { useAttendanceCellDetailsTranslation } from './components/attendance-details/locales';
export {
  default as AttendanceCellContextMenu,
  type AttendanceCellContextMenuData,
  type AttendanceCellContextMenuProps,
} from './components/AttendanceCellContextMenu';
export {
  default as AttendanceAnalyticsPanel,
  AttendanceAnalyticsToggleButton,
  type AttendanceAnalyticsPanelProps,
  type AttendanceAnalyticsToggleButtonProps,
} from './components/AttendanceAnalyticsPanel';
export { useAttendanceAnalyticsTranslation } from './components/attendance-analytics/locales';
