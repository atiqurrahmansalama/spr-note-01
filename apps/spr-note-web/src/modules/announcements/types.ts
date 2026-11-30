export type AnnouncementCategory =
  | 'GENERAL'
  | 'ACADEMIC'
  | 'EVENT'
  | 'HOLIDAY'
  | 'ADMIN'
  | 'URGENT';

export type AnnouncementPriority = 'NORMAL' | 'IMPORTANT' | 'URGENT';

export type AnnouncementAudience =
  | 'ALL'
  | 'TEACHERS'
  | 'STAFF'
  | 'STUDENTS'
  | 'ADMINS';

export type AnnouncementStatusFilter = 'ACTIVE' | 'PINNED' | 'DRAFT' | 'ARCHIVED';

export interface AcademyAnnouncement {
  id: string;
  institution?: string | number;
  title: string;
  body: string;
  category: AnnouncementCategory;
  category_label?: string;
  priority: AnnouncementPriority;
  priority_label?: string;
  audience: AnnouncementAudience;
  audience_label?: string;
  target_class?: string | number | null;
  target_class_name?: string;
  is_pinned: boolean;
  is_published: boolean;
  is_archived: boolean;
  notify_in_app: boolean;
  expires_at?: string | null;
  is_expired?: boolean;
  sender?: string | number | null;
  sender_name?: string;
  sender_role?: string;
  attachments?: unknown[];
  created_at: string;
  updated_at: string;
}

export interface AnnouncementSummary {
  active_count: number;
  pinned_count: number;
  urgent_count: number;
  draft_count: number;
  archived_count: number;
}

export interface AnnouncementFormPayload {
  title: string;
  body: string;
  category: AnnouncementCategory;
  priority: AnnouncementPriority;
  audience: AnnouncementAudience;
  target_class?: string | number | null;
  is_pinned: boolean;
  is_published: boolean;
  notify_in_app: boolean;
  expires_at?: string | null;
}

export interface TaxonomyMeta {
  value: string;
  i18nKey: string;
  defaultLabel: string;
  badgeClass: string;
}

export const ANNOUNCEMENT_CATEGORIES: Record<AnnouncementCategory, TaxonomyMeta> = {
  GENERAL: {
    value: 'GENERAL',
    i18nKey: 'categoryGeneral',
    defaultLabel: 'General Notice',
    badgeClass: 'theme-bg-app theme-text-secondary',
  },
  ACADEMIC: {
    value: 'ACADEMIC',
    i18nKey: 'categoryAcademic',
    defaultLabel: 'Academic & Exams',
    badgeClass: 'bg-[var(--accent-main)]/12 text-[var(--accent-main)]',
  },
  EVENT: {
    value: 'EVENT',
    i18nKey: 'categoryEvent',
    defaultLabel: 'Campus Event',
    badgeClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  HOLIDAY: {
    value: 'HOLIDAY',
    i18nKey: 'categoryHoliday',
    defaultLabel: 'Holiday / Break',
    badgeClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  },
  ADMIN: {
    value: 'ADMIN',
    i18nKey: 'categoryAdmin',
    defaultLabel: 'Administrative',
    badgeClass: 'bg-purple-500/12 text-purple-600 dark:text-purple-400',
  },
  URGENT: {
    value: 'URGENT',
    i18nKey: 'categoryUrgent',
    defaultLabel: 'Urgent Alert',
    badgeClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  },
};

export const ANNOUNCEMENT_PRIORITIES: Record<AnnouncementPriority, TaxonomyMeta> = {
  NORMAL: {
    value: 'NORMAL',
    i18nKey: 'priorityNormal',
    defaultLabel: 'Normal',
    badgeClass: 'theme-bg-app theme-text-secondary',
  },
  IMPORTANT: {
    value: 'IMPORTANT',
    i18nKey: 'priorityImportant',
    defaultLabel: 'Important',
    badgeClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  URGENT: {
    value: 'URGENT',
    i18nKey: 'priorityUrgent',
    defaultLabel: 'Urgent',
    badgeClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  },
};

export const ANNOUNCEMENT_AUDIENCES: Record<AnnouncementAudience, TaxonomyMeta> = {
  ALL: {
    value: 'ALL',
    i18nKey: 'audienceAll',
    defaultLabel: 'All Members',
    badgeClass: 'theme-bg-app theme-text-primary',
  },
  TEACHERS: {
    value: 'TEACHERS',
    i18nKey: 'audienceTeachers',
    defaultLabel: 'Teachers Only',
    badgeClass: 'bg-[var(--accent-main)]/10 text-[var(--accent-main)]',
  },
  STAFF: {
    value: 'STAFF',
    i18nKey: 'audienceStaff',
    defaultLabel: 'All Staff & Faculty',
    badgeClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  },
  STUDENTS: {
    value: 'STUDENTS',
    i18nKey: 'audienceStudents',
    defaultLabel: 'Students & Guardians',
    badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  ADMINS: {
    value: 'ADMINS',
    i18nKey: 'audienceAdmins',
    defaultLabel: 'Leadership',
    badgeClass: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
  },
};
