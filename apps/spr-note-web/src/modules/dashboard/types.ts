import React from 'react';

export type DashboardRole = 'SUPER_ADMIN' | 'ADMIN' | 'TEACHER' | 'STAFF' | 'STUDENT' | 'GUARDIAN' | (string & {});

export interface RoleDashboardViewProps {
  role?: DashboardRole;
  isEditMode?: boolean;
  onOpenWidgetCatalog?: () => void;
  layoutItems?: DashboardLayoutItem[];
  onUpdateLayout?: (newItems: DashboardLayoutItem[]) => void;
  isFeatureEnabled?: (featureKey?: string) => boolean;
  isSuperAdmin?: boolean;
}

export interface DashboardMetric {
  id: string;
  label: string;
  value: string | number;
  subLabel?: string;
  trend?: {
    value: string;
    isPositive?: boolean;
    label?: string;
  };
  icon: React.ComponentType<{ className?: string }>;
  color?: 'accent' | 'emerald' | 'purple' | 'amber' | 'rose' | 'sky' | 'indigo';
  requiredFeatureKey?: string;
  onClick?: () => void;
  path?: string;
}

export interface DashboardQuickAction {
  id: string;
  title: string;
  description?: string;
  icon: React.ComponentType<{ className?: string }>;
  color?: 'accent' | 'emerald' | 'purple' | 'amber' | 'rose' | 'sky';
  badge?: string;
  path: string;
  onClick?: () => void;
}

export interface AttendancePulseData {
  total: number;
  present: number;
  presentRate: number;
  absent: number;
  late: number;
  onLeave: number;
  staffPresentRate?: number;
  staffTotal?: number;
}

export interface ScheduleItem {
  id: string;
  periodName: string;
  timeSlot: string;
  className: string;
  sectionName?: string;
  subject: string;
  room?: string;
  teacherName?: string;
  status: 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED';
}

export interface ActivityItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  category: 'ATTENDANCE' | 'ACADEMIC' | 'NOTIFICATION' | 'SECURITY' | 'ADMISSION';
  icon?: React.ComponentType<{ className?: string }>;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string;
  type: 'HOLIDAY' | 'EXAM' | 'MEETING' | 'EVENT';
  impact?: string;
  daysRemaining?: number;
}

export interface ProgressItem {
  id: string;
  label: string;
  percentage: number;
  subLabel?: string;
  color?: 'emerald' | 'amber' | 'purple' | 'accent' | 'sky';
}

export interface HifzProgressData {
  studentName?: string;
  currentJuz: number;
  completedJuz: number;
  currentSurah: string;
  currentAyah: number;
  sabaq: string;
  sabaqStatus: 'EXCELLENT' | 'GOOD' | 'NEEDS_PRACTICE';
  sabqi: string;
  dawr: string;
  dailyMistakes: number;
  dailyStucks: number;
  lastExamScore?: number;
}

export interface FinanceOverviewData {
  todayCollection: number;
  monthlyTotal: number;
  pendingDues: number;
  collectionRate: number;
  recentTransactions: Array<{
    id: string;
    studentName: string;
    studentClass: string;
    amount: number;
    method: string;
    time: string;
  }>;
}

export interface AdmissionPipelineData {
  totalApplications: number;
  underReview: number;
  interviewScheduled: number;
  approved: number;
  enrolled: number;
}

export interface ResidentialOccupancyData {
  totalBeds: number;
  occupiedBeds: number;
  occupancyRate: number;
  presentTonight: number;
  onLeave: number;
}

export interface NoticeItem {
  id: string;
  title: string;
  category: 'ACADEMIC' | 'EXAM' | 'ADMIN' | 'HOLIDAY';
  date: string;
  priority: 'HIGH' | 'NORMAL' | 'LOW';
  content: string;
}

export type WidgetCategory =
  | 'METRICS'
  | 'ACADEMIC'
  | 'ATTENDANCE'
  | 'CALENDAR'
  | 'FINANCE'
  | 'OPERATIONS'
  | 'COMMUNICATION'
  | 'SYSTEM'
  | 'TOOLS';

export type WidgetColSpan = 1 | 2 | 3 | 4;

export interface WidgetDefinition {
  id: string;
  title: string;
  description: string;
  category: WidgetCategory;
  allowedRoles: DashboardRole[];
  defaultColSpan: WidgetColSpan;
  minColSpan?: WidgetColSpan;
  maxColSpan?: WidgetColSpan;
  minHeight?: number;
  maxHeight?: number;
  widgetFeatureKey: string;
  requiredFeatureKey?: string | string[];
  component: React.ComponentType<any>;
}

export type DashboardBreakpoint = 'desktop' | 'tablet' | 'mobile';

export interface DashboardBreakpointLayoutOverride {
  colSpan?: WidgetColSpan;
  gridCols?: number;
  isVisible?: boolean;
  height?: number;
}

export interface DashboardLayoutItem {
  widgetId: string;
  order: number;
  colSpan: WidgetColSpan;
  /** Optional fine-grained 12-column desktop span (2..12) for smooth non-locked resizing */
  gridCols?: number;
  height?: number;
  rowSpan?: number;
  isVisible: boolean;
  /** Per-breakpoint defaults configurable by Super Admin (Desktop / Tablet / Mobile) */
  responsive?: Partial<Record<DashboardBreakpoint, DashboardBreakpointLayoutOverride>>;
  settings?: Record<string, any>;
}
