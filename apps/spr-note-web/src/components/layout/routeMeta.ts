/**
 * SPR Note — Layout Route Metadata Registry & Resolver
 * ====================================================
 * Maps application paths to their corresponding category and breadcrumb title.
 */

import { INSTITUTION_SETTINGS_SECTIONS, SUPER_ADMIN_SETTINGS_SECTIONS } from "@/modules/settings/institution-settings/institutionSettingsSections";

export interface RouteMeta {
  title: string;
  category: string;
  subCategory?: string;
  breadcrumbs?: string[];
  isDashboard?: boolean;
}

export const ROUTE_TITLE_MAP: Record<string, RouteMeta> = {
  "/": { title: "Dashboard", category: "Dashboard", isDashboard: true },
  "/dashboard": { title: "Dashboard", category: "Dashboard", isDashboard: true },
  "/studies": { title: "Lesson Management", category: "Daily Classroom" },
  "/studies/daily-classroom": { title: "Lesson Management", category: "Daily Classroom" },
  "/studies/lesson-management": { title: "Lesson Management", category: "Daily Classroom" },
  "/studies/progress-management": { title: "Progress Management", category: "Daily Classroom" },
  "/studies/daily-progress": { title: "Daily Progress", subCategory: "Progress Management", category: "Daily Classroom" },
  "/studies/daily-progress/quran": { title: "Daily Progress", subCategory: "Progress Management", category: "Daily Classroom" },
  "/studies/daily-progress/book": { title: "Daily Progress", subCategory: "Progress Management", category: "Daily Classroom" },
  "/studies/progress-reports": { title: "Progress Reports", subCategory: "Progress Management", category: "Daily Classroom" },
  "/studies/progress-reports/records": { title: "Progress Reports", subCategory: "Progress Management", category: "Daily Classroom" },
  "/studies/progress-reports/by-student": { title: "Progress Reports", subCategory: "Progress Management", category: "Daily Classroom" },
  "/studies/progress-assessments": { title: "Progress Reports", subCategory: "Progress Management", category: "Daily Classroom" },
  "/studies/progress-analytics": { title: "Progress Analytics", subCategory: "Progress Management", category: "Daily Classroom" },
  "/progress-analytics": { title: "Progress Analytics", subCategory: "Progress Management", category: "Daily Classroom" },
  "/studies/lesson-assessments": { title: "Lesson Assessments", category: "Daily Classroom" },
  "/studies/daily-lessons": { title: "Daily Lessons", category: "Daily Classroom" },
  "/studies/lesson-analytics": { title: "Lesson Analytics", category: "Daily Classroom" },
  "/lesson-analytics": { title: "Lesson Analytics", category: "Daily Classroom" },
  "/studies/recitations": { title: "Lesson Assessments", category: "Daily Classroom" },
  "/studies/homework": { title: "Daily Homework", category: "Daily Classroom" },
  "/progress-management": { title: "Progress Management", category: "Daily Classroom" },
  "/daily-progress": { title: "Daily Progress", subCategory: "Progress Management", category: "Daily Classroom" },
  "/daily-progress/quran": { title: "Daily Progress", subCategory: "Progress Management", category: "Daily Classroom" },
  "/daily-progress/book": { title: "Daily Progress", subCategory: "Progress Management", category: "Daily Classroom" },
  "/progress-reports": { title: "Progress Reports", subCategory: "Progress Management", category: "Daily Classroom" },
  "/progress-reports/records": { title: "Progress Reports", subCategory: "Progress Management", category: "Daily Classroom" },
  "/progress-reports/by-student": { title: "Progress Reports", subCategory: "Progress Management", category: "Daily Classroom" },
  "/daily-lessons": { title: "Daily Lessons", category: "Daily Classroom" },
  "/recitations": { title: "Daily Assessment", category: "Daily Classroom" },
  "/homework-tasks": { title: "Daily Homework", category: "Daily Classroom" },
  "/classroom-config": {
    title: "Daily Progress Report Settings",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/classroom-settings": {
    title: "Daily Progress Report Settings",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/classroom-report-format": {
    title: "Daily Progress Report Settings",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/classroom-date-timezone": {
    title: "Classroom Date Timezone",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/classroom-timezone": {
    title: "Classroom Date Timezone",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/classroom-teacher-tag": {
    title: "Daily Progress Report Settings",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/classroom-date-format": {
    title: "Daily Progress Report Settings",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/copy-report": {
    title: "Daily Progress Report Settings",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/report-settings": {
    title: "Daily Progress Report Settings",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/sessions-comments": {
    title: "Daily Progress Study Sessions",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/report-sessions": {
    title: "Daily Progress Study Sessions",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },
  "/study-sessions": {
    title: "Daily Progress Study Sessions",
    subCategory: "Classroom Configuration",
    category: "Settings",
    breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
  },

  "/attendance/students/adhoc": { title: "Surprise Headcount", category: "Student Management" },
  "/attendance/students/monthly-matrix": { title: "Class Attendance", category: "Academic & Classroom" },
  "/attendance/students/residential": { title: "Residential Attendance", category: "Hostel & Residential" },
  "/attendance/monthly-register": { title: "Class Attendance", category: "Academic & Classroom" },
  "/attendance/qr-scanner": { title: "QR Attendance Terminal", category: "Academic & Classroom" },
  "/attendance/entry-exit": { title: "Entry & Exit", category: "Hostel & Residential" },
  "/attendance/gate-logs": { title: "Entry & Exit", category: "Hostel & Residential" },

  "/attendance/settings": { title: "Attendance Policies & Slots", category: "Settings" },
  "/institution-settings": { title: "Institution Settings", category: "Settings" },
  "/super-admin-settings": { title: "Super Admin Settings", category: "Settings" },
  "/admin-tools": { title: "Institution Settings", category: "Settings" },
  "/developer-tools": { title: "Institution Settings", category: "Settings" },

  "/student-management/departments": { title: "Department", category: "Academy" },
  "/student-management/classes": { title: "Class", category: "Academy" },
  "/student-management/groups": { title: "Group", category: "Academy" },
  "/students": { title: "Student Directory", category: "Student" },
  "/groups-students": { title: "Student Directory", category: "Student" },
  "/student-roster": { title: "Student Directory", category: "Student" },
  "/guardians": { title: "Guardian Directory", category: "Guardian Management" },
  "/guardians/roster": { title: "Guardian Directory", category: "Guardian Management" },
  "/guardians/credentials": { title: "Portal Credentials", category: "Guardian Management" },
  "/guardians/communications": { title: "PTM & Communications", category: "Guardian Management" },
  "/staff/roster": { title: "Staff Directory", category: "Staff Management" },
  "/staff/teacher-attendance": { title: "Staff Attendance • Class Conduction", category: "Staff Management" },
  "/staff/attendance": { title: "Staff Attendance", category: "Staff Management" },
  "/staff/daily-attendance": { title: "Staff Attendance • Daily", category: "Staff Management" },
  "/staff/official-duties": { title: "Official Duties", category: "Staff Management" },
  "/staff/onboarding": { title: "Staff Onboarding", category: "Staff Management" },
  "/staff": { title: "Staff Directory", category: "Staff Management" },
  "/print-studio": { title: "DocLab Studio", category: "DocLab" },
  "/finance": { title: "Finance Overview", category: "Finance & Accounts" },
  "/finance/overview": { title: "Finance Overview", category: "Finance & Accounts" },
  "/finance/student-billing": { title: "Income & Billing", category: "Finance & Accounts" },
  "/finance/staff-payroll": { title: "Expenses & Payroll", category: "Finance & Accounts" },
  "/finance/general-ledger": { title: "General Ledger & Vouchers", category: "Finance & Accounts" },
  "/finance/reports": { title: "Financial Statements", category: "Finance & Accounts" },
  "/student-billing": { title: "Income & Billing", category: "Finance & Accounts" },
  "/staff-payroll": { title: "Expenses & Payroll", category: "Finance & Accounts" },
  "/general-ledger": { title: "General Ledger & Vouchers", category: "Finance & Accounts" },
  "/group-roster": { title: "Group", category: "Academy" },
  "/admission": { title: "Admission", category: "Student" },

  "/app-management/notifications": { title: "Messaging Console", category: "App Management" },
  "/notifications": { title: "Messaging Console", category: "App Management" },
  "/app-management/access": { title: "Access & Users", category: "App Management" },
  "/app-management/monitoring-system": { title: "Monitoring & System", category: "App Management" },
  "/app-management/institutions": { title: "Academies", subCategory: "Campus Structure", category: "Institution & Campus" },
  "/institutions": { title: "Academies", subCategory: "Campus Structure", category: "Institution & Campus" },
  "/academy/campus-profile": { title: "Branches", subCategory: "Campus Structure", category: "Institution & Campus" },
  "/academy/academies": { title: "Academies", subCategory: "Campus Structure", category: "Institution & Campus" },
  "/academy/academic-years": { title: "Academic Years", subCategory: "Campus Structure", category: "Institution & Campus" },
  "/academic-years": { title: "Academic Years", subCategory: "Campus Structure", category: "Institution & Campus" },
  "/academy/classes-sections": { title: "Classes & Sections", category: "Academic & Classroom" },
  "/classes-sections": { title: "Classes & Sections", category: "Academic & Classroom" },
  "/academy/classes-groups": { title: "Classes & Sections", category: "Academic & Classroom" },
  "/classes-groups": { title: "Classes & Sections", category: "Academic & Classroom" },
  "/academy/departments": { title: "Departments", subCategory: "Classes & Sections", category: "Academic & Classroom" },
  "/academy/classes": { title: "Classes", subCategory: "Classes & Sections", category: "Academic & Classroom" },
  "/classes": { title: "Classes", subCategory: "Classes & Sections", category: "Academic & Classroom" },
  "/academy/sections": { title: "Sections", subCategory: "Classes & Sections", category: "Academic & Classroom" },
  "/sections": { title: "Sections", subCategory: "Classes & Sections", category: "Academic & Classroom" },
  "/academy/groups": { title: "Groups", subCategory: "Classes & Sections", category: "Academic & Classroom" },
  "/academy/periods": { title: "Curriculum & Routine", category: "Academic & Classroom" },
  "/academy/calendar-events": { title: "Calendar & Working Hours", category: "Institution & Campus" },
  "/academy/calendar-schedule": { title: "Calendar & Working Hours", category: "Institution & Campus" },
  "/academy/working-hours": { title: "Calendar & Working Hours", category: "Institution & Campus" },
  "/academy/branches": { title: "Branches", subCategory: "Campus Structure", category: "Institution & Campus" },
  "/branches": { title: "Branches", subCategory: "Campus Structure", category: "Institution & Campus" },
  "/academy/residential-quarters": { title: "Residential & Quarters", category: "Hostel & Residential" },
  "/academy/residential": { title: "Residential & Quarters", category: "Hostel & Residential" },
  "/academy/dormitory": { title: "Residential & Quarters", category: "Hostel & Residential" },
  "/residential-quarters": { title: "Residential & Quarters", category: "Hostel & Residential" },
  "/academy-profile": { title: "Academy Profile", category: "Institution & Campus" },
  "/settings/institution": { title: "Academy Profile", category: "Institution & Campus" },
  "/institution-profile": { title: "Academy Profile", category: "Institution & Campus" },
  "/my-profile": { title: "My Profile", category: "Settings" },
  "/sp-management": { title: "SP Management", category: "Settings" },
  "/user-management": { title: "Access & Users", subCategory: "Users Directory", category: "App Management" },
  "/app-management/onboarding": { title: "Academy Onboarding", category: "App Management" },
  "/onboarding": { title: "Academy Onboarding", category: "App Management" },
  "/role-management": { title: "Access & Users", subCategory: "Roles & Permissions", category: "App Management" },
  "/activity-analytics": { title: "Monitoring & System", subCategory: "Activity Analytics", category: "App Management" },
  "/section-control": { title: "Feature & Module Control", category: "App Management" },
  "/app-management/feature-control": { title: "Feature & Module Control", category: "App Management" },

  "/profile-settings": { title: "Profile Settings", category: "Settings" },
  "/security-sessions": { title: "Security & Sessions", category: "Settings" },
  "/preferences": { title: "Preferences", category: "Settings" },
  "/personalize": { title: "Preferences", category: "Settings" },
  "/appearance": { title: "Appearance", subCategory: "Preferences", category: "Settings" },
  "/date-time": { title: "Date & Time", subCategory: "Preferences", category: "Settings" },
  "/language": { title: "Language", subCategory: "Preferences", category: "Settings" },

  "/shortcuts": { title: "Shortcuts", category: "Shortcuts" },
  "/guide": { title: "App Guide", category: "App Guide" },
  // Examination & Result Management
  "/examinations": { title: "Examination & Results", category: "Examination & Results" },
  "/examinations/schedules": { title: "Exam Schedules", category: "Examination & Results" },
  "/examinations/routine-matrix": { title: "Subject Routine Matrix", category: "Examination & Results" },
  "/examinations/routine-board": { title: "2D Routine Board", category: "Examination & Results" },
  "/examinations/visual-timetable": { title: "2D Routine Board", category: "Examination & Results" },
  "/examinations/invigilation": { title: "Invigilation Schedule", category: "Examination & Results" },
  "/examinations/invigilation-schedule": { title: "Invigilation Schedule", category: "Examination & Results" },
  "/examinations/mark-entry": { title: "Mark Entry Desk", category: "Examination & Results" },
  "/examinations/tabulation": { title: "Tabulation Ledger", category: "Examination & Results" },
  "/examinations/transcripts": { title: "Marksheet Studio", category: "Examination & Results" },
  "/examinations/hall-logistics": { title: "Admit Cards & Hall Planning", category: "Examination & Results" },
  "/examinations/admit-cards": { title: "Admit Card Generator", category: "Examination & Results" },
  "/examinations/seat-plan": { title: "Seat Plan & Desk Slips", category: "Examination & Results" },
  "/examinations/desk-slips": { title: "Seat Plan & Desk Slips", category: "Examination & Results" },
  "/examinations/hall-attendance": { title: "Hall Attendance Sheets", category: "Examination & Results" },
  "/examinations/attendance-sheets": { title: "Hall Attendance Sheets", category: "Examination & Results" },
  "/admit-cards": { title: "Admit Card Generator", category: "Examination & Results" },
  "/seat-plan": { title: "Seat Plan & Desk Slips", category: "Examination & Results" },
  "/desk-slips": { title: "Seat Plan & Desk Slips", category: "Examination & Results" },
  "/hall-attendance": { title: "Hall Attendance Sheets", category: "Examination & Results" },
  "/examinations/grading-rules": { title: "Grading Policies", category: "Examination & Results" },
  "/examinations/nazira-tajwid-sheet": { title: "Nazira & Tajwid Sheet", category: "Examination & Results" },
  "/nazira-tajwid-sheet": { title: "Nazira & Tajwid Sheet", category: "Examination & Results" },
  "/exams": { title: "Exam Schedules", category: "Examination & Results" },
  "/routine-matrix": { title: "Subject Routine Matrix", category: "Examination & Results" },
  "/routine-board": { title: "2D Routine Board", category: "Examination & Results" },
  "/visual-timetable": { title: "2D Routine Board", category: "Examination & Results" },
  "/invigilation-schedule": { title: "Invigilation Schedule", category: "Examination & Results" },
  "/mark-entry": { title: "Mark Entry Desk", category: "Examination & Results" },
  "/tabulation-sheet": { title: "Tabulation Ledger", category: "Examination & Results" },
  "/transcripts": { title: "Marksheet Studio", category: "Examination & Results" },
  "/grading-rules": { title: "Grading Policies", category: "Examination & Results" },

  "/about": { title: "About", category: "" },
  "/approvals": { title: "Approvals & Decisions", category: "Action & Helpdesk" },
  "/announcements": { title: "Academy Announcements", category: "Action & Helpdesk" },
  "/action-helpdesk/announcements": { title: "Academy Announcements", category: "Action & Helpdesk" },
  "/helpdesk": { title: "Institutional Helpdesk & Issues", category: "Action & Helpdesk" },
  "/communications": { title: "Communications", category: "Action & Helpdesk" },
  "/bug-reports": { title: "Bug Reporting", category: "Action & Helpdesk" },
  "/data-backup": { title: "Monitoring & System", subCategory: "Data & Backup", category: "App Management" },
  "/trash-restoration": { title: "Monitoring & System", subCategory: "Trash & Restoration", category: "App Management" },
  "/version-control": { title: "Monitoring & System", subCategory: "System & Releases", category: "App Management" },
  "/releases": { title: "Monitoring & System", subCategory: "System & Releases", category: "App Management" },
};

/**
 * Resolves breadcrumbs and category title based on URL pathname & query params
 */
export function resolveRouteMeta(pathname: string, search: string = ""): RouteMeta {
  const currentPath = pathname.length > 1 ? pathname.replace(/\/+$/, "").toLowerCase() : pathname;

  // Dedicated match for all Dashboard routes (including role-slug routes like /dashboard/admin, /dashboard/teacher)
  if (currentPath === "/" || currentPath === "/dashboard" || currentPath.startsWith("/dashboard/")) {
    return {
      title: "Dashboard",
      category: "Dashboard",
      isDashboard: true,
    };
  }

  let meta = ROUTE_TITLE_MAP[pathname] || ROUTE_TITLE_MAP[currentPath];

  if (
    currentPath === "/super-admin-settings" ||
    currentPath.startsWith("/super-admin-settings/")
  ) {
    const parts = currentPath.split("/");
    const pathSection = parts[2];
    const searchParams = new URLSearchParams(search);
    const sectionId = pathSection || searchParams.get("tab") || searchParams.get("section");
    if (sectionId) {
      const matched = SUPER_ADMIN_SETTINGS_SECTIONS.find((s) => s.id === sectionId);
      if (matched) {
        return {
          title: matched.title,
          subCategory: matched.group || "Super Admin Settings",
          category: "Settings",
          breadcrumbs: ["Settings", "Super Admin Settings", matched.group || "Super Admin Settings"],
        };
      }
    }
    return { title: "Super Admin Settings", category: "Settings", breadcrumbs: ["Settings"] };
  }

  if (
    currentPath === "/institution-settings" ||
    currentPath.startsWith("/institution-settings/") ||
    currentPath === "/admin-tools" ||
    currentPath.startsWith("/admin-tools/") ||
    currentPath === "/developer-tools" ||
    currentPath.startsWith("/developer-tools/") ||
    currentPath === "/sp-management" ||
    currentPath.startsWith("/sp-management/")
  ) {
    const parts = currentPath.split("/");
    const pathSection = parts[2];
    const searchParams = new URLSearchParams(search);
    const sectionId = pathSection || searchParams.get("tab") || searchParams.get("section");

    if (sectionId) {
      if (
        sectionId === "classroom-date-timezone" ||
        sectionId === "classroom-timezone" ||
        sectionId === "timezone"
      ) {
        return {
          title: "Classroom Date Timezone",
          subCategory: "Classroom Configuration",
          category: "Settings",
          breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
        };
      }
      if (
        sectionId === "classroom-report-format" ||
        sectionId === "classroom-config" ||
        sectionId === "classroom-settings" ||
        sectionId === "classroom-teacher-tag" ||
        sectionId === "classroom-date-format" ||
        sectionId === "report-settings" ||
        sectionId === "copy-report"
      ) {
        return {
          title: "Daily Progress Report Settings",
          subCategory: "Classroom Configuration",
          category: "Settings",
          breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
        };
      }
      if (
        sectionId === "report-sessions" ||
        sectionId === "study-sessions" ||
        sectionId === "daily-study-sessions" ||
        sectionId === "sessions" ||
        sectionId === "sessions-comments"
      ) {
        return {
          title: "Daily Progress Study Sessions",
          subCategory: "Classroom Configuration",
          category: "Settings",
          breadcrumbs: ["Settings", "Institution Settings", "Classroom Configuration"],
        };
      }

      // Dynamic match against registered sections in Institution Settings
      const matched = INSTITUTION_SETTINGS_SECTIONS.find((s) => s.id === sectionId);
      if (matched) {
        return {
          title: matched.title,
          subCategory: matched.group || "Institution Settings",
          category: "Settings",
          breadcrumbs: ["Settings", "Institution Settings", matched.group || "Institution Settings"],
        };
      }
    }
    return { title: "Institution Settings", category: "Settings", breadcrumbs: ["Settings"] };
  }

  if (
    currentPath === "/app-management/notifications" ||
    currentPath === "/notifications"
  ) {
    const searchParams = new URLSearchParams(search);
    const tab = (searchParams.get("tab") || "gateways").toLowerCase();
    const tabTitles: Record<string, string> = {
      gateways: "Push & SMS Gateways",
      triggers: "Trigger Rules",
      templates: "Template Studio",
      logs: "Delivery Logs",
    };
    return {
      title: tabTitles[tab] || "Messaging Console",
      subCategory: "Messaging Console",
      category: "App Management",
    };
  }

  if (
    currentPath === "/finance" ||
    currentPath.startsWith("/finance/") ||
    currentPath === "/student-billing" ||
    currentPath === "/staff-payroll" ||
    currentPath === "/general-ledger"
  ) {
    const searchParams = new URLSearchParams(search);
    const sec = (searchParams.get("section") || "").toLowerCase().replace(/-/g, "_");
    if (currentPath === "/finance" || currentPath === "/finance/overview") {
      return { title: "Finance Overview", category: "Finance & Accounts" };
    }
    if (currentPath === "/finance/student-billing" || currentPath === "/student-billing") {
      if (sec === "pos") return { title: "Money Receipt", subCategory: "Income & Billing", category: "Finance & Accounts" };
      if (sec === "desk") return { title: "Income & Fee Register", subCategory: "Income & Billing", category: "Finance & Accounts" };
      return { title: "Income & Billing", category: "Finance & Accounts" };
    }
    if (currentPath === "/finance/staff-payroll" || currentPath === "/staff-payroll") {
      if (sec === "voucher") return { title: "Expense Voucher", subCategory: "Expenses & Payroll", category: "Finance & Accounts" };
      if (sec === "register") return { title: "Expense & Payroll Register", subCategory: "Expenses & Payroll", category: "Finance & Accounts" };
      return { title: "Expenses & Payroll", category: "Finance & Accounts" };
    }
    if (currentPath === "/finance/general-ledger" || currentPath === "/general-ledger") {
      if (sec === "vouchers") return { title: "Vouchers", subCategory: "General Ledger", category: "Finance & Accounts" };
      if (sec === "journal_contra") return { title: "Journal & Contra", subCategory: "General Ledger", category: "Finance & Accounts" };
      if (sec === "coa") return { title: "Chart of Accounts", subCategory: "General Ledger", category: "Finance & Accounts" };
      if (sec === "funds_budgets") return { title: "Funds & Budgets", subCategory: "General Ledger", category: "Finance & Accounts" };
      return { title: "General Ledger & Vouchers", category: "Finance & Accounts" };
    }
    if (currentPath === "/finance/reports") {
      const reportTitleMap: Record<string, string> = {
        trial_balance: "Trial Balance",
        income_expense: "Income & Expense",
        balance_sheet: "Balance Sheet",
        cash_flow: "Cash Flow",
        day_book: "Day Book",
        aging: "Dues Aging",
        audit: "Audit Trail",
      };
      if (sec && reportTitleMap[sec]) {
        return { title: reportTitleMap[sec], subCategory: "Financial Statements", category: "Finance & Accounts" };
      }
      return { title: "Financial Statements", category: "Finance & Accounts" };
    }
  }

  if (
    currentPath === "/preferences" ||
    currentPath === "/personalize" ||
    currentPath.startsWith("/preferences/") ||
    currentPath.startsWith("/personalize/") ||
    currentPath === "/appearance" ||
    currentPath === "/notifications-preferences" ||
    currentPath === "/date-time" ||
    currentPath === "/language"
  ) {
    const parts = currentPath.split("/");
    const pathSection = parts[2];
    const searchParams = new URLSearchParams(search);
    const section = pathSection || searchParams.get("section") || searchParams.get("tab") || (
      currentPath === "/appearance" ? "appearance" :
      currentPath === "/notifications-preferences" ? "audio" :
      currentPath === "/date-time" ? "datetime" :
      currentPath === "/language" ? "language" : ""
    );
    if (!section) {
      return { title: "Preferences", category: "Settings" };
    }
    if (section === "appearance") {
      return { title: "Appearance", subCategory: "Preferences", category: "Settings" };
    } else if (section === "audio" || section === "notifications") {
      return { title: "Audio & Sound", subCategory: "Preferences", category: "Settings" };
    } else if (section === "datetime" || section === "date-time") {
      return { title: "Date & Time", subCategory: "Preferences", category: "Settings" };
    } else if (section === "language") {
      return { title: "Language", subCategory: "Preferences", category: "Settings" };
    }
    return { title: "Preferences", category: "Settings" };
  }

  if (currentPath === "/staff/onboarding" || currentPath === "/staff-onboarding") {
    const searchParams = new URLSearchParams(search);
    const activeTab = searchParams.get("tab") || "quick";
    if (activeTab === "approvals") {
      return { title: "Pending Approvals", subCategory: "Staff Onboarding", category: "Staff Management" };
    } else if (activeTab === "online_qr") {
      return { title: "Online Onboarding", subCategory: "Staff Onboarding", category: "Staff Management" };
    } else if (activeTab === "direct" || activeTab === "wizard") {
      return { title: "Full Onboarding Wizard", subCategory: "Staff Onboarding", category: "Staff Management" };
    }
    return { title: "Quick Onboarding", subCategory: "Staff Onboarding", category: "Staff Management" };
  }

  if (currentPath === "/admission" || currentPath === "/student-admission") {
    const searchParams = new URLSearchParams(search);
    const activeTab = searchParams.get("tab") || "quick";
    if (activeTab === "approvals") {
      return { title: "Pending Approvals", subCategory: "Admission", category: "Student" };
    } else if (activeTab === "online_qr") {
      return { title: "Online Admission", subCategory: "Admission", category: "Student" };
    } else if (activeTab === "direct" || activeTab === "wizard") {
      return { title: "Full Admission Wizard", subCategory: "Admission", category: "Student" };
    }
    return { title: "Quick Admission", subCategory: "Admission", category: "Student" };
  }

  if (
    currentPath === "/academy/campus-profile" ||
    currentPath === "/academy/branches" ||
    currentPath === "/branches" ||
    currentPath === "/academy/academies" ||
    currentPath === "/academy/academic-years" ||
    currentPath === "/academic-years" ||
    currentPath === "/institutions" ||
    currentPath === "/app-management/institutions"
  ) {
    const searchParams = new URLSearchParams(search);
    const activeTab = searchParams.get("tab");
    if (
      activeTab === "academic_years" ||
      currentPath.includes("academic-years")
    ) {
      meta = {
        title: "Academic Years",
        subCategory: "Campus Structure",
        category: "Institution & Campus",
      };
    } else if (
      activeTab === "academies" ||
      currentPath.includes("academies") ||
      currentPath.includes("institutions")
    ) {
      meta = {
        title: "Academies",
        subCategory: "Campus Structure",
        category: "Institution & Campus",
      };
    } else {
      meta = {
        title: "Branches",
        subCategory: "Campus Structure",
        category: "Institution & Campus",
      };
    }
  } else if (
    currentPath === "/academy/classes-sections" ||
    currentPath === "/classes-sections" ||
    currentPath === "/academy/classes-groups" ||
    currentPath === "/classes-groups" ||
    currentPath === "/academy/departments" ||
    currentPath === "/academy/classes" ||
    currentPath === "/classes" ||
    currentPath === "/academy/sections" ||
    currentPath === "/sections" ||
    currentPath === "/academy/groups"
  ) {
    const searchParams = new URLSearchParams(search);
    const activeTab = searchParams.get("tab");
    const inferredTab =
      activeTab ||
      (currentPath.includes("departments")
        ? "departments"
        : currentPath.includes("sections")
          ? "sections"
          : currentPath.includes("groups")
            ? "groups"
            : currentPath.includes("classes") && !currentPath.includes("classes-")
              ? "classes"
              : "");
    if (inferredTab === "departments") {
      meta = { title: "Departments", subCategory: "Classes & Sections", category: "Academic & Classroom" };
    } else if (inferredTab === "classes") {
      meta = { title: "Classes", subCategory: "Classes & Sections", category: "Academic & Classroom" };
    } else if (inferredTab === "sections") {
      meta = { title: "Sections", subCategory: "Classes & Sections", category: "Academic & Classroom" };
    } else if (inferredTab === "groups") {
      meta = { title: "Groups", subCategory: "Classes & Sections", category: "Academic & Classroom" };
    } else {
      meta = { title: "Classes & Sections", category: "Academic & Classroom" };
    }
  } else if (!meta) {
    if (/^\/students\/[^/]+/.test(currentPath)) {
      meta = { title: "Student Profile", subCategory: "Student Directory", category: "Student" };
    } else if (/^\/guardians\/[^/]+/.test(currentPath)) {
      meta = { title: "Guardian Profile", subCategory: "Guardian Directory", category: "Guardian Management" };
    } else if (/^\/staff\/[^/]+/.test(currentPath)) {
      meta = { title: "Staff Profile", subCategory: "Staff Directory", category: "Staff Management" };
    } else {
      const segments = currentPath.split("/").filter(Boolean);
      const lastSeg = segments[segments.length - 1];
      const fallbackTitle = lastSeg
        ? lastSeg.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
        : "Overview";
      meta = { title: fallbackTitle, category: "General" };
    }
  }

  return meta;
}

export const getRouteMetadata = resolveRouteMeta;
