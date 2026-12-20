/**
 * SPR Note — Curriculum & Routine Type Definitions
 * Strict TypeScript contracts for Syllabus/Curriculum, Period Slots, and Class Routines.
 */

export type RoutineCurriculumTabKey = 'curriculum' | 'periods' | 'routines';

export interface SyllabusVolume {
  id: string;
  name: string;
  startPage: number | string;
  endPage: number | string;
  startChapter?: string;
  endChapter?: string;
  semester?: string;
  totalPages?: number;
}

export interface SyllabusItem {
  id: string;
  name: string;
  subject?: string;
  departmentId?: string | number | null;
  department?: string | number | null;
  departmentName?: string;
  classId?: string | number | null;
  className?: string;
  academic_class?: string | number | null;
  sectionId?: string | number | null;
  sectionName?: string;
  periodSlotId?: string | number | null;
  period_slot?: string | number | null;
  period_order?: number;
  periodName?: string;
  scheduleType?: 'FULL_WEEK' | 'SPLIT_DAYS' | string;
  scheduleDays?: string[];
  teacherId?: string | number | null;
  teacherName?: string;
  semesters?: string[];
  semester?: string;
  hasVolumes?: boolean;
  volumes?: SyllabusVolume[];
  startPage?: number | string;
  endPage?: number | string;
  startChapter?: string;
  endChapter?: string;
  totalPages?: number;
  currentPage?: number | string;
  targetDate?: string;
  notes?: string;
}

export interface PeriodSlot {
  id: string | number;
  period_name: string;
  slot_type?: string;
  period_order?: number;
  start_time?: string;
  end_time?: string;
  duration_minutes?: number;
  effective_from?: string;
  department?: string | number | null;
  department_id?: string | number | null;
  department_name?: string;
  student_class?: string | number | null;
  student_class_id?: string | number | null;
  student_class_name?: string;
  section?: string | number | null;
  section_id?: string | number | null;
  section_name?: string;
  branch?: string | number | null;
  teacher?: string | number | null;
  teacher_name?: string;
  teacher_designation?: string;
  is_active?: boolean;
  is_deleted?: boolean;
}

export type { PeriodCategory, PeriodSequence } from '@/stores/academic/types';

export interface ClassRoutineEntry {
  id: string;
  classId: string;
  sectionId?: string;
  day: string;
  periodId: string;
  periodNumber: number;
  bookId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
}

export interface CurriculumMetricsSummary {
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  totalTargetPages: number;
  totalCoveredPages: number;
  completionRate: number;
}

export interface PeriodMetricsSummary {
  totalSlots: number;
  teachingPeriods: number;
  nonTeachingSlots: number;
  avgDurationMinutes: number;
}

export interface RoutineMetricsSummary {
  assignedSlots: number;
  totalCapacitySlots: number;
  coverageRate: number;
  uniqueSubjects: number;
  uniqueTeachers: number;
}

export interface RoutineCurriculumHubProps {
  hideHeader?: boolean;
  isEmbedded?: boolean;
}
