/**
 * SPR Note — Calendar & Attendance Store Types
 * ============================================
 * Explicit TypeScript interfaces shared across calendar, working schedule,
 * taxonomy, attendance policy, and weekly holiday stores.
 */

export interface PriorityRankOption {
  value: number;
  label: string;
  badge: string;
  description: string;
}

export interface CalendarEventRecord {
  id: string;
  title: string;
  category: string;
  type?: string;
  rawType?: string;
  code?: string;
  workingScheduleId?: string;
  workingScheduleType?: string;
  eventTypeId?: string;
  startDate: string;
  endDate?: string;
  untilDate?: string;
  until?: string;
  startTime?: string;
  endTime?: string;
  isFullDay?: boolean;
  repeats?: boolean;
  frequency?: string;
  repeatDays?: number[];
  exceptions?: string[];
  parentEventId?: string;
  previousEventId?: string;
  isOverride?: boolean;
  priorityRank: number;
  rank?: number;
  color?: string;
  audience?: string;
  impacts?: string[];
  description?: string;
  timezone?: string;
  institution_id?: string;
  tenant_id?: string;
  clientUid?: string;
  server_synced?: boolean;
  pending_sync?: boolean;
  isWeeklyHolidayEvent?: boolean;
  auto_excuse?: boolean;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface WorkingScheduleRecord {
  id: string;
  code: string;
  name: string;
  type?: string;
  color?: string;
  description?: string;
  order: number;
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CalendarTaxonomyKind {
  id: string;
  value: string;
  label: string;
  label_i18n?: Record<string, string>;
  color: string;
}

export interface CalendarEventTypeRecord {
  id: string;
  code?: string;
  name: string;
  type?: string;
  color?: string;
  description?: string;
  order: number;
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SystemImpactScopeRecord {
  id: string;
  name: string;
  code: string;
  badge: string;
  description: string;
  is_active: boolean;
  order: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceRestrictionEntry {
  disabled: boolean;
  disabledModules?: string[];
  auto_excuse?: boolean;
  code?: string;
  eventName?: string;
  eventType?: string;
  isTypeRule?: boolean;
  [key: string]: any;
}

export type AttendanceRestrictionsMap = Record<string, AttendanceRestrictionEntry>;

export interface AttendanceTimingPolicy {
  default_mode: string;
  default_date_range_view: string;
  auto_excuse_holidays: boolean;
  auto_notify_absent: boolean;
  class_late_start_minutes: number;
  class_late_end_minutes: number;
  class_end_buffer_minutes: number;
  class_teacher_edit_window_hours: number;
  class_auto_absent_on_expiry: boolean;
  residential_late_start_minutes: number;
  residential_late_end_minutes: number;
  residential_end_buffer_minutes: number;
  residential_teacher_edit_window_hours: number;
  residential_auto_absent_on_expiry: boolean;
  staff_start_time: string;
  staff_late_start_time: string;
  staff_late_end_time: string;
  staff_end_time: string;
  staff_teacher_edit_window_hours: number;
  staff_auto_absent_on_expiry: boolean;
  admin_edit_window_days: number;
  qr_cooldown_seconds: number;
  qr_allow_plain_id_fallback: boolean;
  qr_dynamic_ttl_seconds: number;
  qr_gate_auto_toggle_direction: boolean;
  effective_from: string;
  history_log: Array<{
    id: string;
    effective_from: string;
    effective_to: string;
    created_at: string;
    policy: Record<string, any>;
  }>;
  [key: string]: any;
}

export interface WeekdayOption {
  code: string;
  label: string;
  short: string;
}

export interface WeekendPreset {
  id: string;
  label: string;
  days: string[];
}

export interface WeeklyHolidaysConfig {
  weekendDays: string[];
  holidays?: number[];
  title: string;
  description: string;
  affectsTimetable: boolean;
  affectsAttendance: boolean;
  updatedAt?: string;
  [key: string]: any;
}
