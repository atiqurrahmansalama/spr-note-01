import { InstitutionSettingsSectionItem } from "./types";
import {
  BuildingOfficeIcon,
  TimerIcon,
  ClockIcon,
  BookOpenIcon,
  AcademicCapIcon,
  GroupsIcon,
  TeacherIcon,
  ChecklistIcon,
  CalendarIcon,
  SessionsIcon,
  SettingsIcon,
  RefreshIcon,
  MailIcon,
  TrashIcon,
  SparklesIcon,
  ShieldCheckIcon,
  QrCodeIcon,
  ServerStackIcon,
  InvoiceIcon,
  CalculatorIcon,
  BanknotesIcon,
  ScaleIcon,
  BellIcon,
} from "@/components/ui/Icons";

// ─── Group 1: Academic Structure ─────────────────────────────────────────────

export const academyCategoriesSectionConfig: InstitutionSettingsSectionItem = {
  id: "categories",
  group: "Academic Structure",
  title: "Academy Categories",
  description: "Manage institution types, curriculum categories, and taxonomies",
  icon: BuildingOfficeIcon,
};

export const branchCategoriesSectionConfig: InstitutionSettingsSectionItem = {
  id: "branch-categories",
  group: "Academic Structure",
  title: "Branch & Campus Categories",
  description: "Configure campus classifications, branch types (Main Campus, Sub Branch, Residential Complex), and campus scopes",
  icon: BuildingOfficeIcon,
};

export const periodSequencesSectionConfig: InstitutionSettingsSectionItem = {
  id: "period-sequences",
  group: "Academic Structure",
  title: "Period Sequences & Numbers",
  description: "Manage configurable daily timetable period sequences, ordinal names (1st Period, 2nd Period, etc.), and slot rank orders",
  icon: TimerIcon,
  featureKey: ["nav_academic_studies", "class_period_slots"],
};

export const periodCategoriesSectionConfig: InstitutionSettingsSectionItem = {
  id: "period-categories",
  group: "Academic Structure",
  title: "Period Categories",
  description: "Manage pre-configured lecture slots, break intervals, prayer times, and study session types",
  icon: ClockIcon,
  featureKey: ["nav_academic_studies", "class_period_slots", "period_tab_slots"],
};

export const academicSubjectsSectionConfig: InstitutionSettingsSectionItem = {
  id: "academic-subjects",
  group: "Academic Structure",
  title: "Curriculum Subjects",
  description: "Manage textbook subjects, Islamic sciences (Fiqh, Hadith, Tafsir, Nahw), and academic disciplines across syllabus tracking",
  icon: BookOpenIcon,
  featureKey: ["nav_academic_studies", "class_period_slots", "period_tab_curriculum"],
};

export const gradingPoliciesSectionConfig: InstitutionSettingsSectionItem = {
  id: "grading-policies",
  group: "Academic Structure",
  title: "Grading Policies & GPA Scales",
  description: "Universal grading scale builder, GPA thresholds, letter marks, and division honors across Dars-e-Nizami, National 5.0 GPA, and University 4.0 scales",
  icon: AcademicCapIcon,
  featureKey: "nav_examinations",
};

// ─── Group 2: Staff Management ───────────────────────────────────────────────

export const staffCategoriesSectionConfig: InstitutionSettingsSectionItem = {
  id: "staff-categories",
  group: "Staff Management",
  title: "Staff Categories",
  description: "Configure institutional staff classification categories (Teaching Faculty, Management, Administration, Finance, Support)",
  icon: GroupsIcon,
  featureKey: "nav_staff_management",
};

export const staffRanksSectionConfig: InstitutionSettingsSectionItem = {
  id: "staff-ranks",
  group: "Staff Management",
  title: "Staff Ranks & Designations",
  description: "Institutional hierarchy, designations, and faculty rank priorities (Principal, Professor, Senior Faculty, etc.)",
  icon: TeacherIcon,
  featureKey: "nav_staff_management",
};

export const staffRecruitmentRulesSectionConfig: InstitutionSettingsSectionItem = {
  id: "staff-recruitment-rules",
  group: "Staff Management",
  title: "Recruitment Rules & Roles",
  description: "Configure employee recruitment rules, designation qualification baselines, and institutional salary grade brackets",
  icon: ChecklistIcon,
  featureKey: ["nav_staff_management", "staff_onboarding"],
};

export const staffApprovalWorkflowSectionConfig: InstitutionSettingsSectionItem = {
  id: "staff-onboarding-approval",
  group: "Staff Management",
  title: "Staff Onboarding Approval",
  description: "Configure multi-stage sequential staff approvals before new staff or faculty onboarding requests are provisioned",
  icon: ShieldCheckIcon,
  featureKey: ["nav_staff_management", "staff_onboarding"],
};

// ─── Group 3: Calendar & Schedules ───────────────────────────────────────────

export const workingSchedulesSectionConfig: InstitutionSettingsSectionItem = {
  id: "working-schedules",
  group: "Calendar & Schedules",
  title: "Working Hours & Types",
  description: "Manage operational shifts, faculty timing presets, and working schedule types",
  icon: ClockIcon,
  featureKey: ["nav_institution", "academy_calendar_events", "calendar_tab_working_hours"],
};

export const weeklyHolidaysSectionConfig: InstitutionSettingsSectionItem = {
  id: "weekly-holidays",
  group: "Calendar & Schedules",
  title: "Weekly Holidays & Weekends",
  description: "Manage institutional weekends, Friday Jummah half-days, and weekly recurring off-days",
  icon: CalendarIcon,
  featureKey: ["nav_institution", "academy_calendar_events"],
};

export const eventTypesSectionConfig: InstitutionSettingsSectionItem = {
  id: "event-types",
  group: "Calendar & Schedules",
  title: "Calendar Events & Types",
  description: "Manage institutional event classifications, exam calendars, holidays, and event types",
  icon: CalendarIcon,
  featureKey: ["nav_institution", "academy_calendar_events", "calendar_tab_events"],
};

export const scheduleAndEventTypesSectionConfig: InstitutionSettingsSectionItem = workingSchedulesSectionConfig;

// ─── Group 4: Attendance Policies ────────────────────────────────────────────

export const attendanceDefaultViewSectionConfig: InstitutionSettingsSectionItem = {
  id: "default-view",
  group: "Attendance Policies",
  title: "Register View & Defaults",
  description: "Configure default register date range view, roll-call mode, and calendar/notification automation",
  icon: CalendarIcon,
  featureKey: ["nav_academic_studies", "monthly_attendance_matrix"],
};

export const attendanceTimingSectionConfig: InstitutionSettingsSectionItem = {
  id: "timing-rules",
  group: "Attendance Policies",
  title: "Attendance Timing Policies",
  description: "Configure start/late thresholds, edit lockout windows, auto-absent triggers, and overrides",
  icon: ClockIcon,
  featureKey: ["nav_academic_studies", "monthly_attendance_matrix"],
};

export const attendanceEventRestrictionsSectionConfig: InstitutionSettingsSectionItem = {
  id: "event-restrictions",
  group: "Attendance Policies",
  title: "Attendance Off Events",
  description: "Configure which event types and events disable attendance across class, residential, and staff registers",
  icon: CalendarIcon,
  featureKey: ["nav_academic_studies", "monthly_attendance_matrix"],
};

export const attendanceQrSettingsSectionConfig: InstitutionSettingsSectionItem = {
  id: "qr-settings",
  group: "Attendance Policies",
  title: "QR & Scanner Policies",
  description: "Configure QR anti-bounce cooldowns, dynamic badge TTL, plain ID fallback, and registered hardware scanners",
  icon: QrCodeIcon,
  featureKey: ["nav_academic_studies", "monthly_attendance_matrix"],
};

export const attendanceHardwareDevicesSectionConfig: InstitutionSettingsSectionItem = {
  id: "hardware-devices",
  group: "Attendance Policies",
  title: "Hardware Devices & Gate Checkpoints",
  description: "Register external attendance/headcount/gate machines and configure Entry & Exit checkpoints",
  icon: ServerStackIcon,
  featureKey: ["nav_academic_studies", "monthly_attendance_matrix"],
};

// ─── Group 5: Admissions & Recruitment ───────────────────────────────────────

export const admissionSettingsSectionConfig: InstitutionSettingsSectionItem = {
  id: "admission-settings",
  group: "Admissions & Recruitment",
  title: "Admission Policies & Fields",
  description: "Configure ongoing admission academic year, branch gender locking, and mother/emergency field visibility controls",
  icon: ChecklistIcon,
  featureKey: ["nav_student_management", "student_admission"],
};

export const admissionApprovalWorkflowSectionConfig: InstitutionSettingsSectionItem = {
  id: "admission-approval-workflow",
  group: "Admissions & Recruitment",
  title: "Admission Approval Workflow",
  description: "Configure multi-stage sequential staff approvals before new student admissions are officially enrolled",
  icon: ShieldCheckIcon,
  featureKey: ["nav_student_management", "student_admission"],
};

export const documentTypesSectionConfig: InstitutionSettingsSectionItem = {
  id: "document-types",
  group: "Admissions & Recruitment",
  title: "Document Titles",
  description: "Manage pre-configured document titles, sanads, certificates, and identity credentials for staff and students",
  icon: SessionsIcon,
  featureKey: ["nav_student_management", "student_admission"],
};

export const admissionDocRequirementsSectionConfig: InstitutionSettingsSectionItem = {
  id: "admission-doc-requirements",
  group: "Admissions & Recruitment",
  title: "Admission Requirements",
  description: "Configure mandatory admission document requirements by class level (e.g. Play-5th, Hifz, 6th-10th, Dawra-e Hadith)",
  icon: ChecklistIcon,
  featureKey: ["nav_student_management", "student_admission"],
};

// ─── Group 6: Classroom Configuration ────────────────────────────────────────

export const classroomSessionsSectionConfig: InstitutionSettingsSectionItem = {
  id: "report-sessions",
  group: "Classroom Configuration",
  title: "Daily Progress Study Sessions",
  description: "Manage pre-configured classroom study session topics and lesson progress categories categorized by Quran and Book",
  icon: SessionsIcon,
  featureKey: ["nav_academic_studies", "progress_management", "progress_tab_daily_progress"],
};

export const classroomReportFormatSectionConfig: InstitutionSettingsSectionItem = {
  id: "classroom-report-format",
  group: "Classroom Configuration",
  title: "Daily Progress Report Settings",
  description: "Configure standard report date representation, evaluator teacher mention handle, and footer attribution in copied reports",
  icon: TeacherIcon,
  featureKey: ["nav_academic_studies", "progress_management"],
};

export const classroomTimezoneSectionConfig: InstitutionSettingsSectionItem = {
  id: "classroom-date-timezone",
  group: "Classroom Configuration",
  title: "Classroom Date Timezone",
  description: "Configure date timezone indicator badges and classroom-specific timezone offsets across daily classroom workflows",
  icon: ClockIcon,
  featureKey: ["nav_academic_studies", "progress_management"],
};

export const classroomConfigSectionConfig: InstitutionSettingsSectionItem = classroomReportFormatSectionConfig;

// ─── Group 6.5: Finance & Accounting Policies ────────────────────────────────

export const financeGeneralPoliciesSectionConfig: InstitutionSettingsSectionItem = {
  id: "finance-general-policies",
  group: "Finance & Accounting Policies",
  title: "Currency & POS Policies",
  description: "Configure default institution currency, amount-in-words rules, receipt prefixes, and default treasury/income accounts",
  icon: BanknotesIcon,
  featureKey: ["nav_finance", "finance_student_billing"],
};

export const financeCategoriesAccountsSectionConfig: InstitutionSettingsSectionItem = {
  id: "finance-accounts-categories",
  group: "Finance & Accounting Policies",
  title: "Income, Expense Categories & Funds",
  description: "Configure income categories, expense heads, cash and bank accounts, institutional funds, and fiscal years",
  icon: ScaleIcon,
  featureKey: ["nav_finance", "finance_general_ledger"],
};

export const financeFeeSetupSectionConfig: InstitutionSettingsSectionItem = {
  id: "finance-fee-setup",
  group: "Finance & Accounting Policies",
  title: "Fee Heads & Class Schedules",
  description: "Configure institutional fee heads, revenue GL account mappings, and class-wise tuition schedules",
  icon: InvoiceIcon,
  featureKey: ["nav_finance", "finance_student_billing"],
};

export const financePayrollSetupSectionConfig: InstitutionSettingsSectionItem = {
  id: "finance-payroll-setup",
  group: "Finance & Accounting Policies",
  title: "Salary Pay Heads & Rules",
  description: "Configure staff earning allowances, deduction pay heads, and compensation rules",
  icon: CalculatorIcon,
  featureKey: ["nav_finance", "finance_staff_payroll"],
};

// ─── Group 6.8: Notifications & Messaging ───────────────────────────────────

export const notificationPoliciesSectionConfig: InstitutionSettingsSectionItem = {
  id: "notification-policies",
  group: "Notifications & Messaging",
  title: "Notification Timing & Policies",
  description: "Configure trigger dispatch delay, quiet hours, duplicate suppression, and auto-retry policies",
  icon: BellIcon,
};

// ─── Group 7: System & Platform Environment ──────────────────────────────────

export const versionControlSectionConfig: InstitutionSettingsSectionItem = {
  id: "version-control",
  group: "System & Runtime",
  title: "Version Releases & Changelog",
  description: "Enterprise software version history, milestone notes, and update deployment logs",
  icon: RefreshIcon,
  superAdminOnly: true,
  featureKey: "version_control",
};

export const emailTemplatesSectionConfig: InstitutionSettingsSectionItem = {
  id: "email-templates",
  group: "System & Runtime",
  title: "Email Templates & Mailer",
  description: "Live interactive rendering, variable sandbox, and SMTP testing console",
  icon: MailIcon,
  superAdminOnly: true,
};

export const trashRestorationSectionConfig: InstitutionSettingsSectionItem = {
  id: "trash",
  group: "System & Runtime",
  title: "Trash & Restoration",
  description: "Inspect soft-deleted records and restore them back to system history",
  icon: TrashIcon,
  featureKey: "nav_trash",
};

export const systemEnvironmentSectionConfig: InstitutionSettingsSectionItem = {
  id: "system",
  group: "System & Runtime",
  title: "System & Environment",
  description: "Platform version, environment diagnostics, and local cache manager",
  icon: SparklesIcon,
  featureKey: "admin_tools",
};

// ─── Unified Canonical Menu Structure (Single Source of Truth) ───────────────

/**
 * Metadata and catalog definitions for all Admin & Developer Tools / Institution Settings sections.
 * All groups, headers, menu titles, descriptions, and icons are centralized in this single file.
 */
export const INSTITUTION_SETTINGS_SECTIONS: InstitutionSettingsSectionItem[] = [
  // Group 1: Academic Structure (Institution-level)
  periodCategoriesSectionConfig,
  academicSubjectsSectionConfig,
  gradingPoliciesSectionConfig,

  // Group 2: Staff Management
  staffCategoriesSectionConfig,
  staffRanksSectionConfig,
  staffRecruitmentRulesSectionConfig,
  staffApprovalWorkflowSectionConfig,

  // Group 3: Calendar & Schedules
  weeklyHolidaysSectionConfig,
  workingSchedulesSectionConfig,
  eventTypesSectionConfig,

  // Group 4: Attendance Policies
  attendanceDefaultViewSectionConfig,
  attendanceTimingSectionConfig,
  attendanceEventRestrictionsSectionConfig,
  attendanceQrSettingsSectionConfig,
  attendanceHardwareDevicesSectionConfig,

  // Group 5: Admissions & Recruitment
  admissionSettingsSectionConfig,
  admissionApprovalWorkflowSectionConfig,
  documentTypesSectionConfig,
  admissionDocRequirementsSectionConfig,

  // Group 6: Classroom Configuration
  classroomSessionsSectionConfig,
  classroomReportFormatSectionConfig,
  classroomTimezoneSectionConfig,

  // Group 6.5: Finance & Accounting Policies
  financeGeneralPoliciesSectionConfig,
  financeCategoriesAccountsSectionConfig,
  financeFeeSetupSectionConfig,
  financePayrollSetupSectionConfig,

  // Group 6.8: Notifications & Messaging
  notificationPoliciesSectionConfig,

  // Group 7: System & Runtime
  systemEnvironmentSectionConfig,
];

/**
 * Super Admin Settings Sections (Platform-wide & Super-Admin Exclusive)
 */
export const SUPER_ADMIN_SETTINGS_SECTIONS: InstitutionSettingsSectionItem[] = [
  // Group 1: Academic Structure (Global Classifications & Period Slots)
  academyCategoriesSectionConfig,
  branchCategoriesSectionConfig,
  periodSequencesSectionConfig,

  // Group 2: System & Runtime (Excluding System & Environment)
  versionControlSectionConfig,
  emailTemplatesSectionConfig,
  trashRestorationSectionConfig,
];


export const DEVELOPER_TOOLS_SECTIONS = INSTITUTION_SETTINGS_SECTIONS;
