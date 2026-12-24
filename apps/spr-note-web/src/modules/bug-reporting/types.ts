export type BugReportSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'BLOCKER';

export type BugReportStatus =
  | 'NEW'
  | 'INVESTIGATING'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED';

export interface BugReportItem {
  id: string;
  report_code: string;
  institution?: string | null;
  reporter?: string | number | null;
  reporter_name: string;
  title: string;
  description: string;
  steps_to_reproduce: string;
  severity: BugReportSeverity;
  status: BugReportStatus;
  client_metadata: Record<string, any>;
  screenshot_url: string;
  admin_notes: string;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BugReportFormPayload {
  title: string;
  description: string;
  steps_to_reproduce: string;
  severity: BugReportSeverity;
  screenshot_url?: string;
  client_metadata?: Record<string, any>;
}

export interface BugReportSummary {
  total_count: number;
  new_count: number;
  investigating_count: number;
  resolved_count: number;
  blocker_count: number;
}

export const BUG_SEVERITIES: Record<
  BugReportSeverity,
  { value: BugReportSeverity; i18nKey: string; defaultLabel: string; badgeClass: string }
> = {
  LOW: {
    value: 'LOW',
    i18nKey: 'sevLow',
    defaultLabel: 'Low',
    badgeClass: 'theme-bg-app theme-text-secondary',
  },
  MEDIUM: {
    value: 'MEDIUM',
    i18nKey: 'sevMedium',
    defaultLabel: 'Medium',
    badgeClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  HIGH: {
    value: 'HIGH',
    i18nKey: 'sevHigh',
    defaultLabel: 'High',
    badgeClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  BLOCKER: {
    value: 'BLOCKER',
    i18nKey: 'sevBlocker',
    defaultLabel: 'Blocker',
    badgeClass: 'bg-rose-500/12 text-rose-500',
  },
};

export const BUG_STATUSES: Record<
  BugReportStatus,
  { value: BugReportStatus; i18nKey: string; defaultLabel: string; badgeClass: string }
> = {
  NEW: {
    value: 'NEW',
    i18nKey: 'statusNew',
    defaultLabel: 'New',
    badgeClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  INVESTIGATING: {
    value: 'INVESTIGATING',
    i18nKey: 'statusInvestigating',
    defaultLabel: 'Investigating',
    badgeClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  IN_PROGRESS: {
    value: 'IN_PROGRESS',
    i18nKey: 'statusInProgress',
    defaultLabel: 'In Progress',
    badgeClass: 'bg-[var(--accent-main)]/15 theme-accent',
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

export function captureClientDiagnostics(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  return {
    url: window.location.pathname + window.location.search,
    userAgent: navigator.userAgent,
    language: navigator.language,
    online: navigator.onLine,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    capturedAt: new Date().toISOString(),
  };
}
