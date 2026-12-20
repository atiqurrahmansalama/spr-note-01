export type StudentRegisterMode = 'residential' | 'class';

export interface AttendanceSlotItem {
  id: string;
  name: string;
  period_name?: string;
  order?: number;
  period_order?: number | null;
  order_rank?: number;
  time?: string;
  start_time?: string;
  end_time?: string;
  student_class?: string | null;
  student_class_name?: string;
  section?: string | null;
  section_name?: string;
  teacher_id?: string | null;
  teacher_name?: string;
  effective_from?: string | null;
  effective_to?: string | null;
  history_log?: any[];
  is_deleted?: boolean;
}

export interface DayPeriodItem {
  date: string;
  day: number;
  weekday: string;
  is_holiday?: boolean;
  is_disabled?: boolean;
  holiday_title?: string;
  calendar_event?: any;
  event_title?: string;
  event_color?: string;
  event_colors?: any;
}

export interface UseAttendanceDateManagerParams {
  activeTenantId?: string;
  moduleType?: string;
  isAdmin?: boolean;
  academicYearId?: string | null;
  enforceAcademicBounds?: boolean;
  initialYear?: number;
  initialMonth?: number;
  initialStartDate?: string;
  initialEndDate?: string;
  hasCustomDateOverride?: boolean;
}

export interface UseAttendanceDateManagerReturn {
  todayStr: string;
  minDate: string;
  maxDate: string;
  activeAcademicYear: any;
  isDateInAcademicYear: (dStr: string) => boolean;
  selectedYear: number;
  setSelectedYear: React.Dispatch<React.SetStateAction<number>>;
  selectedMonth: number;
  setSelectedMonth: React.Dispatch<React.SetStateAction<number>>;
  startDate: string;
  setStartDate: React.Dispatch<React.SetStateAction<string>>;
  endDate: string;
  setEndDate: React.Dispatch<React.SetStateAction<string>>;
  handleResetDate: () => void;
  daysInPeriod: DayPeriodItem[];
  enrichedDaysHeader: DayPeriodItem[];
  gregorianTitle: string;
  hijriTitle: string;
  isSingleDay: boolean;
  isFullHijriMonth: boolean;
  isHijriEnabled: boolean;
  isFullscreen: boolean;
  setIsFullscreen: React.Dispatch<React.SetStateAction<boolean>> | ((val: boolean | ((prev: boolean) => boolean)) => void) | any;
  calendarEventsVersion: number;
  setCalendarEventsVersion: React.Dispatch<React.SetStateAction<number>>;
  stepLabels: { prev: string; next: string };
  currentPeriodLabel: string;
  currentPeriodTooltip: string;
  configuredDefaultView: string;
  isAtMinBound: boolean;
  isAtMaxBound: boolean;
  handleStepBackward: () => void;
  handleStepForward: () => void;
  handleGoToToday: () => void;
  isCurrentPeriodToday: boolean;
}

export interface StudentAttendanceFiltersState {
  academicYearId?: string;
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
