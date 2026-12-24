export type HelpdeskTicketCategory =
  | 'FACILITY'
  | 'ACADEMIC'
  | 'GRIEVANCE'
  | 'ADMINISTRATIVE'
  | 'GENERAL';

export type HelpdeskTicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type HelpdeskTicketStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'WAITING'
  | 'RESOLVED'
  | 'CLOSED';

export interface HelpdeskTicketMessage {
  id: string;
  ticket: string;
  sender?: string | number | null;
  sender_name: string;
  sender_role: string;
  message: string;
  is_internal_note: boolean;
  attachments?: any[];
  created_at: string;
}

export interface HelpdeskTicket {
  id: string;
  ticket_number: string;
  institution?: string;
  category: HelpdeskTicketCategory;
  priority: HelpdeskTicketPriority;
  status: HelpdeskTicketStatus;
  subject: string;
  description: string;
  is_confidential: boolean;
  created_by?: string | number | null;
  created_by_name: string;
  assigned_to?: string | number | null;
  assigned_to_name: string;
  resolution_notes: string;
  resolved_at?: string | null;
  metadata?: Record<string, any>;
  message_count: number;
  messages?: HelpdeskTicketMessage[];
  created_at: string;
  updated_at: string;
}

export interface HelpdeskTicketFormPayload {
  subject: string;
  description: string;
  category: HelpdeskTicketCategory;
  priority: HelpdeskTicketPriority;
  is_confidential: boolean;
  assigned_to?: string | number | null;
}

export interface HelpdeskSummary {
  total_count: number;
  open_count: number;
  in_progress_count: number;
  waiting_count: number;
  resolved_count: number;
  closed_count: number;
  urgent_count: number;
}

export interface HelpdeskAssignee {
  id: string;
  name: string;
  user_type: string;
}

export const TICKET_CATEGORIES: Record<
  HelpdeskTicketCategory,
  { value: HelpdeskTicketCategory; i18nKey: string; defaultLabel: string }
> = {
  FACILITY: {
    value: 'FACILITY',
    i18nKey: 'categoryFacility',
    defaultLabel: 'Facility & Dormitory',
  },
  ACADEMIC: {
    value: 'ACADEMIC',
    i18nKey: 'categoryAcademic',
    defaultLabel: 'Academic & Curriculum',
  },
  GRIEVANCE: {
    value: 'GRIEVANCE',
    i18nKey: 'categoryGrievance',
    defaultLabel: 'Discipline & Grievance',
  },
  ADMINISTRATIVE: {
    value: 'ADMINISTRATIVE',
    i18nKey: 'categoryAdmin',
    defaultLabel: 'Administrative & Payroll',
  },
  GENERAL: {
    value: 'GENERAL',
    i18nKey: 'categoryGeneral',
    defaultLabel: 'General Inquiry',
  },
};

export const TICKET_PRIORITIES: Record<
  HelpdeskTicketPriority,
  { value: HelpdeskTicketPriority; i18nKey: string; defaultLabel: string; badgeClass: string }
> = {
  LOW: {
    value: 'LOW',
    i18nKey: 'priorityLow',
    defaultLabel: 'Low',
    badgeClass: 'theme-bg-app theme-text-secondary',
  },
  MEDIUM: {
    value: 'MEDIUM',
    i18nKey: 'priorityMedium',
    defaultLabel: 'Medium',
    badgeClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  HIGH: {
    value: 'HIGH',
    i18nKey: 'priorityHigh',
    defaultLabel: 'High',
    badgeClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  URGENT: {
    value: 'URGENT',
    i18nKey: 'priorityUrgent',
    defaultLabel: 'Urgent',
    badgeClass: 'bg-rose-500/12 text-rose-500',
  },
};

export const TICKET_STATUSES: Record<
  HelpdeskTicketStatus,
  { value: HelpdeskTicketStatus; i18nKey: string; defaultLabel: string; badgeClass: string }
> = {
  OPEN: {
    value: 'OPEN',
    i18nKey: 'statusOpen',
    defaultLabel: 'Open',
    badgeClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  IN_PROGRESS: {
    value: 'IN_PROGRESS',
    i18nKey: 'statusInProgress',
    defaultLabel: 'In Progress',
    badgeClass: 'bg-[var(--accent-main)]/15 theme-accent',
  },
  WAITING: {
    value: 'WAITING',
    i18nKey: 'statusWaiting',
    defaultLabel: 'Waiting',
    badgeClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  RESOLVED: {
    value: 'RESOLVED',
    i18nKey: 'statusResolved',
    defaultLabel: 'Resolved',
    badgeClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  },
  CLOSED: {
    value: 'CLOSED',
    i18nKey: 'statusClosed',
    defaultLabel: 'Closed',
    badgeClass: 'theme-bg-app theme-text-secondary',
  },
};
