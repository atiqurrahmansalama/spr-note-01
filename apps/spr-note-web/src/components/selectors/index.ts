/**
 * Central Enterprise Selectors Barrel Module
 * 
 * Exports all universal reusable selectors and their TypeScript interfaces:
 * - ClassSelect / ClassSelector
 * - SectionSelect / SectionSelector
 * - GroupSelect / GroupSelector
 * - DepartmentSelect / DepartmentSelector
 * - TeacherSelect / TeacherSelector
 * - RoleSelect / RoleSelector
 * - DateRangePicker / DateRangeSelector
 * - SubjectSelect / SubjectSelector
 * - SemesterSelect / SemesterSelector
 * - BranchSelect / BranchSelector
 * - ResidentialBuildingSelect
 * - DormitoryRoomSelect
 * - TimezoneSelect / TimezoneSelector
 */

export { default as ClassSelect } from './ClassSelect';
export { default as ClassSelector } from './ClassSelect';
export type { ClassSelectProps, ClassItem } from './ClassSelect';

export { default as SectionSelect } from './SectionSelect';
export { default as SectionSelector } from './SectionSelect';
export type { SectionSelectProps, SectionItem } from './SectionSelect';

export { default as GroupSelect } from './GroupSelect';
export { default as GroupSelector } from './GroupSelect';
export type { GroupSelectProps, GroupItem } from './GroupSelect';

export { default as TeacherSelect } from './TeacherSelect';
export { default as TeacherSelector } from './TeacherSelect';
export type { TeacherSelectProps, TeacherItem } from './TeacherSelect';

export { default as RoleSelect } from './RoleSelect';
export { default as RoleSelector } from './RoleSelect';

export { default as DateRangePicker } from './DateRangePicker';
export { default as DateRangeSelector } from './DateRangePicker';
export type { DateRangePickerProps } from './DateRangePicker';

export { default as TimezoneSelect } from './TimezoneSelect';
export { default as TimezoneSelector } from './TimezoneSelect';

export { default as SubjectSelect } from './SubjectSelect';
export { default as SubjectSelector } from './SubjectSelect';

export { default as SemesterSelect } from './SemesterSelect';
export { default as SemesterSelector } from './SemesterSelect';

export { default as AcademicYearSelect } from './AcademicYearSelect';
export { default as AcademicYearSelector } from './AcademicYearSelect';
export type { AcademicYearSelectProps, AcademicYearOption } from './AcademicYearSelect';

export { default as BranchSelect } from './BranchSelect';
export { default as BranchSelector } from './BranchSelect';

export { default as ResidentialBuildingSelect } from './ResidentialBuildingSelect';
export { default as DormitoryRoomSelect } from './DormitoryRoomSelect';

export { default as DepartmentSelect } from './DepartmentSelect';
export { default as DepartmentSelector } from './DepartmentSelect';
export type { DepartmentSelectProps, DepartmentItem } from './DepartmentSelect';

export {
  default as StudentSelector,
  StudentSelect,
  StudentInputSection,
} from './StudentSelector';
export type {
  StudentSelectorProps,
  StudentInputSectionProps,
  StudentProfileOption,
} from './StudentSelector';

export {
  default as AcademicHierarchyFilter,
  useAcademicHierarchy,
  resolveHierarchyFromStudent,
} from './AcademicHierarchyFilter';
export type {
  AcademicHierarchyFilterProps,
  UseAcademicHierarchyParams,
  HierarchyOption,
  HierarchyValues,
} from './AcademicHierarchyFilter';

export {
  default as AttendanceScopeSelect,
  ALL_ATTENDANCE_SCOPES,
  ATTENDANCE_SCOPE_OPTIONS_DEF,
} from './AttendanceScopeSelect';
export type {
  AttendanceScopeSelectProps,
  AttendanceScopeKey,
} from './AttendanceScopeSelect';
