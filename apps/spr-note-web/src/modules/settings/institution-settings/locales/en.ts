const en = {
  title: 'Notification Timing & Policies',
  subtitle:
    'Control how long notifications wait after an event trigger, quiet hours, duplicate protection, and automatic retry behavior.',
  saving: 'Saving...',
  saved: 'Saved',
  resetDefaults: 'Reset Defaults',
  resetToast: 'Default notification policies restored',
  minutesUnit: 'min',
  retriesUnit: 'tries',

  delaySectionTitle: 'Trigger Dispatch Delay',
  delaySectionDesc:
    'Set a grace window after an automated trigger fires before dispatching notifications. Helps avoid premature alerts while teachers or admins finish editing.',
  delayInputLabel: 'Dispatch Delay After Trigger',
  delayInputPlaceholder: '0',
  presetInstant: 'Instant',
  presetMinutes: '{{count}}m',
  delayStatusInstant: 'Notifications dispatch immediately when a trigger fires.',
  delayStatusDelayed:
    'Notifications wait {{count}} minute(s) after a trigger fires before dispatching.',

  quietHoursTitle: 'Quiet Hours & Delivery Window',
  quietHoursDesc:
    'Pause non-urgent outbound alerts during late-night or rest periods to respect families and staff.',
  quietHoursToggleTitle: 'Enable Quiet Hours (Do Not Disturb)',
  quietHoursToggleDesc:
    'Hold outbound SMS, WhatsApp, and email alerts until the quiet window ends.',
  quietStartLabel: 'Start Time',
  quietEndLabel: 'End Time',

  reliabilityTitle: 'Duplicate Protection & Retry Rules',
  reliabilityDesc:
    'Prevent repeated alerts for the same event and control recovery attempts for failed gateway deliveries.',
  duplicateWindowLabel: 'Duplicate Suppression Window',
  duplicateWindowPlaceholder: '5',
  maxRetriesLabel: 'Max Retry Attempts',
  maxRetriesPlaceholder: '2',
  autoRetryTitle: 'Auto-Retry Failed Dispatches',
  autoRetryDesc:
    'Automatically re-attempt failed SMS, WhatsApp, or email sends up to the configured limit.',
  digestTitle: 'Digest Mode for Low-Priority Alerts',
  digestDesc:
    'Bundle informational notifications instead of firing separate alerts for each event.',

  localPolicyNote:
    'These policies are stored locally per campus. Server-side delayed dispatch queueing requires connecting these values to the backend scheduled notification worker.',

  hubAccessRestricted: 'Access Restricted',
  hubSuperAdminOnlyDesc: 'Super Admin Settings are exclusively available to platform Super Administrators.',
  hubNoSettingsTitle: 'No Settings Available',
  hubNoSettingsDesc: 'All modules linked to this settings panel are currently disabled by Feature & Module Control.',
  hubReturnDashboard: 'Return to Dashboard',
  hubClearCacheConfirm: 'Are you sure you want to clear local cache and temporary session data?',
  hubClearCacheSuccess: 'Local application cache cleared successfully.',
  hubClearCacheError: 'Failed to clear cache',

  groups: {
    'Academic Structure': 'Academic Structure',
    'Staff Management': 'Staff Management',
    'Calendar & Schedules': 'Calendar & Schedules',
    'Attendance Policies': 'Attendance Policies',
    'Admissions & Recruitment': 'Admissions & Recruitment',
    'Classroom Configuration': 'Classroom Configuration',
    'Finance & Accounting Policies': 'Finance & Accounting Policies',
    'Notifications & Messaging': 'Notifications & Messaging',
    'System & Runtime': 'System & Runtime',
  },

  sections: {
    categories: {
      title: 'Academy Categories',
      description: 'Manage institution types, curriculum categories, and taxonomies',
    },
    'branch-categories': {
      title: 'Branch & Campus Categories',
      description: 'Configure campus classifications, branch types, and campus scopes',
    },
    'period-sequences': {
      title: 'Period Sequences & Numbers',
      description: 'Manage daily timetable period sequences, ordinal names, and slot orders',
    },
    'period-categories': {
      title: 'Period Categories',
      description: 'Manage lecture slots, break intervals, prayer times, and study session types',
    },
    'academic-subjects': {
      title: 'Curriculum Subjects',
      description: 'Manage textbook subjects and academic disciplines across syllabus tracking',
    },
    'grading-policies': {
      title: 'Grading Policies & GPA Scales',
      description: 'Universal grading scale builder, GPA thresholds, letter marks, and honors',
    },
    'staff-categories': {
      title: 'Staff Categories',
      description: 'Configure teaching, management, administration, finance, and support categories',
    },
    'staff-ranks': {
      title: 'Staff Ranks & Designations',
      description: 'Institutional hierarchy, designations, and faculty rank priorities',
    },
    'staff-recruitment-rules': {
      title: 'Recruitment Rules & Roles',
      description: 'Configure recruitment rules, qualification baselines, and salary grade brackets',
    },
    'staff-onboarding-approval': {
      title: 'Staff Onboarding Approval',
      description: 'Configure multi-stage approvals before new staff onboarding requests are provisioned',
    },
    'working-schedules': {
      title: 'Working Hours & Types',
      description: 'Manage operational shifts, faculty timing presets, and schedule types',
    },
    'weekly-holidays': {
      title: 'Weekly Holidays & Weekends',
      description: 'Manage institutional weekends and recurring weekly off-days',
    },
    'event-types': {
      title: 'Calendar Events & Types',
      description: 'Manage event classifications, exam calendars, holidays, and event types',
    },
    'default-view': {
      title: 'Register View & Defaults',
      description: 'Configure default register date range view, roll-call mode, and automation',
    },
    'timing-rules': {
      title: 'Attendance Timing Policies',
      description: 'Configure late thresholds, lockout windows, auto-absent triggers, and overrides',
    },
    'event-restrictions': {
      title: 'Class Attendance Off Events',
      description: 'Configure which calendar events disable class attendance and mark recess',
    },
    'qr-settings': {
      title: 'QR & Scanner Policies',
      description: 'Configure QR cooldowns, dynamic badge TTL, plain ID fallback, and scanners',
    },
    'hardware-devices': {
      title: 'Hardware Devices & Gate Checkpoints',
      description: 'Register attendance devices and configure Entry & Exit checkpoints',
    },
    'admission-settings': {
      title: 'Admission Policies & Fields',
      description: 'Configure admission academic year, branch gender lock, and field visibility',
    },
    'admission-approval-workflow': {
      title: 'Admission Approval Workflow',
      description: 'Configure multi-stage approvals before new admissions are enrolled',
    },
    'document-types': {
      title: 'Document Titles',
      description: 'Manage document titles, certificates, and identity credentials',
    },
    'admission-doc-requirements': {
      title: 'Admission Requirements',
      description: 'Configure mandatory admission documents by class level',
    },
    'report-sessions': {
      title: 'Daily Progress Study Sessions',
      description: 'Manage study session topics and progress categories by Quran and Book',
    },
    'classroom-report-format': {
      title: 'Daily Progress Report Settings',
      description: 'Configure report date display, teacher mention handle, and footer attribution',
    },
    'classroom-date-timezone': {
      title: 'Classroom Date Timezone',
      description: 'Configure timezone badges and classroom timezone offsets',
    },
    'finance-general-policies': {
      title: 'Currency & POS Policies',
      description: 'Configure default currency, amount-in-words rules, and receipt prefixes',
    },
    'finance-accounts-categories': {
      title: 'Income, Expense Categories & Funds',
      description: 'Configure income/expense heads, cash/bank accounts, funds, and fiscal years',
    },
    'finance-fee-setup': {
      title: 'Fee Heads & Class Schedules',
      description: 'Configure fee heads, revenue GL mappings, and class tuition schedules',
    },
    'finance-payroll-setup': {
      title: 'Salary Pay Heads & Rules',
      description: 'Configure staff earning allowances, deductions, and compensation rules',
    },
    'notification-policies': {
      title: 'Notification Timing & Policies',
      description: 'Configure dispatch delay, quiet hours, duplicate suppression, and auto-retry',
    },
    'version-control': {
      title: 'Version Releases & Changelog',
      description: 'Software version history, milestone notes, and deployment logs',
    },
    'email-templates': {
      title: 'Email Templates & Mailer',
      description: 'Template previews, variable sandbox, and email delivery configuration',
    },
    trash: {
      title: 'Trash & Restoration',
      description: 'Inspect soft-deleted records and restore them back to system history',
    },
    system: {
      title: 'System & Environment',
      description: 'Platform version, environment diagnostics, and local cache manager',
    },
  },

  systemHealthTitle: 'Server & Database Health',
  systemHealthSubtitle: 'Real-time latency and health metrics for backend services.',
  systemRefresh: 'Refresh',
  systemDbLatency: 'Database Latency',
  systemDbEngine: 'Engine',
  systemCachePing: 'Redis & Cache Ping',
  systemCacheBackend: 'Backend',
  systemCeleryBroker: 'Celery Task Broker',
  systemBroker: 'Broker',
  systemEnvTitle: 'System Environment & Build Info',
  systemEnvSubtitle: 'Core client runtime build metadata and environment parameters.',
};

export default en;
