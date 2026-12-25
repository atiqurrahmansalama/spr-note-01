import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { auth as authStore } from "../../utils/localStore";
import { useFeatureControl } from "../../context/FeatureControlContext";
import { useTenant } from "../../context/TenantContext";
import { useAuth } from "../../context/AuthContext";
import { useFont } from "../../context/useFont";
import { useTranslation } from "../../i18n";
import { extractRoleCode, isUserSuperAdmin, isUserAcademyAdmin } from "../../utils/roleUtils";
import { preloadRouteChunk } from "../../utils/routePreloader";
import { 
  DashboardIcon, 
  AppearanceIcon, 
  SettingsIcon, 
  GroupsIcon, 
  AppGuideIcon, 
  AboutIcon,
  ChevronIcon,
  CalendarIcon,
  ExternalLinkIcon,
  GlobeIcon,
  ClassIcon,
  StudentIcon,
  AdmissionIcon,
  BuildingOfficeIcon,
  TeacherIcon,
  DutyIcon,
  MatrixIcon,
  TimerIcon,
  ClockIcon,
  BellIcon,
  HomeIcon,
  BookOpenIcon,
  TrendingUpIcon,
  AcademicCapIcon,
  ChartBarIcon,
  IdentificationIcon,
  BanknotesIcon,
  ScaleIcon,
  CalculatorIcon,
  InvoiceIcon,
  ChecklistIcon,
  HeadsetIcon,
  BugIcon,
  MessageSquareIcon,
  AdjustmentsHorizontalIcon,
  ShieldCheckIcon,
  SectionControlIcon,
  UsersIcon,
  KeyIcon,
  QrCodeIcon,
} from "../ui/Icons";

export interface SidebarContainerProps {
  isOpen: boolean;
  onClose: () => void;
  activePath?: string;
  sidebarMode?: 'inline' | 'collapsed' | 'overlay' | string;
  setSidebarMode?: (mode: string) => void;
  isProfileOpen?: boolean;
  setIsProfileOpen?: (open: boolean) => void;
}

export interface SidebarSubItem {
  id: string;
  name: string;
  i18nKey: string;
  path: string;
  matchPaths?: string[];
  exactMatchPaths?: string[];
  Icon: React.ComponentType<{ className?: string }>;
  key: string;
  anyKeys?: string[];
  adminOnly?: boolean;
  superAdminOnly?: boolean;
}

export interface SidebarMenuItem {
  id: string;
  name: string;
  i18nKey: string;
  path?: string;
  matchPaths?: string[];
  exactMatchPaths?: string[];
  Icon: React.ComponentType<{ className?: string }>;
  key: string;
  hasSub?: boolean;
  subItems?: SidebarSubItem[];
  adminOnly?: boolean;
  superAdminOnly?: boolean;
}

/**
 * Creates canonical sidebar navigation structure
 */
function createMenuItems(dashboardRoleSlug: string): SidebarMenuItem[] {
  return [
    {
      id: "Dashboard",
      name: "Dashboard",
      i18nKey: "dashboard",
      path: `/dashboard/${dashboardRoleSlug}`,
      matchPaths: ["/dashboard"],
      Icon: DashboardIcon,
      key: "nav_dashboard"
    },
    {
      id: "Action & Helpdesk",
      name: "Action & Helpdesk",
      i18nKey: "actionHelpdesk",
      Icon: ChecklistIcon,
      hasSub: true,
      key: "nav_action_helpdesk",
      subItems: [
        { id: "Approvals & Decisions", name: "Approvals & Decisions", i18nKey: "approvalsDecisions", path: "/approvals", matchPaths: ["/approvals"], Icon: ChecklistIcon, key: "app_approvals", adminOnly: true },
        { id: "Academy Announcements", name: "Academy Announcements", i18nKey: "academyAnnouncements", path: "/announcements", matchPaths: ["/announcements", "/action-helpdesk/announcements"], Icon: BellIcon, key: "app_announcements" },
        { id: "Institutional Helpdesk & Issues", name: "Institutional Helpdesk & Issues", i18nKey: "institutionalHelpdesk", path: "/helpdesk", matchPaths: ["/helpdesk"], Icon: HeadsetIcon, key: "app_helpdesk" },
        { id: "Communications", name: "Communications", i18nKey: "communications", path: "/communications", matchPaths: ["/communications"], Icon: MessageSquareIcon, key: "app_communications" },
        { id: "Bug Reporting", name: "Bug Reporting", i18nKey: "bugReporting", path: "/bug-reports", matchPaths: ["/bug-reports"], Icon: BugIcon, key: "app_bug_reporting" },
      ]
    },
    {
      id: "Academy",
      name: "Institution & Campus",
      i18nKey: "academy",
      Icon: BuildingOfficeIcon,
      hasSub: true,
      key: "nav_institution",
      subItems: [
        { id: "Academy Profile", name: "Academy Profile", i18nKey: "institutionProfile", path: "/academy-profile", matchPaths: ["/academy-profile", "/academy/profile", "/settings/institution", "/institution-profile"], Icon: BuildingOfficeIcon, key: "settings_institution" },
        { id: "Campus Structure", name: "Campus Structure", i18nKey: "campusProfile", path: "/academy/campus-profile", matchPaths: ["/academy/campus-profile", "/campus-profile", "/academy/branches"], Icon: BuildingOfficeIcon, key: "campus_profile" },
        { id: "Calendar & Working Hours", name: "Calendar & Working Hours", i18nKey: "calendarSchedule", path: "/academy/calendar-events", matchPaths: ["/academy/calendar-events", "/academy/calendar-schedule", "/academy/working-hours"], Icon: CalendarIcon, key: "academy_calendar_events" },
      ]
    },
    {
      id: "Daily Classroom",
      name: "Academic & Classroom",
      i18nKey: "dailyClassroom",
      Icon: BookOpenIcon,
      hasSub: true,
      key: "nav_academic_studies",
      subItems: [
        {
          id: "Classes & Sections",
          name: "Classes & Sections",
          i18nKey: "classesGroups",
          path: "/academy/classes-sections",
          matchPaths: [
            "/academy/classes-sections",
            "/classes-sections",
            "/academy/classes-groups",
            "/classes-groups",
            "/academy/departments",
            "/academy/classes",
            "/classes",
            "/academy/sections",
            "/sections",
            "/academy/groups",
            "/student-management/departments",
            "/student-management/classes",
            "/student-management/groups",
          ],
          Icon: ClassIcon,
          key: "student_classes",
        },
        { id: "Curriculum & Routine", name: "Curriculum & Routine", i18nKey: "routineCurriculum", path: "/academy/periods", matchPaths: ["/academy/periods"], Icon: TimerIcon, key: "class_period_slots" },
        {
          id: "Class Attendance",
          name: "Class Attendance",
          i18nKey: "classAttendance",
          path: "/attendance/students/monthly-matrix",
          matchPaths: [
            "/attendance/students/monthly-matrix",
            "/attendance/student",
            "/attendance/monthly-register"
          ],
          Icon: MatrixIcon,
          key: "monthly_attendance_matrix"
        },
        {
          id: "Lesson Management",
          name: "Lesson Management",
          i18nKey: "lessonManagement",
          path: "/studies/lesson-management",
          exactMatchPaths: ["/studies"],
          matchPaths: [
            "/studies/lesson-management",
            "/studies/daily-lessons",
            "/studies/lesson-assessments",
            "/studies/lesson-analytics",
            "/studies/recitations",
            "/studies/homework",
            "/daily-lessons",
            "/lesson-analytics",
            "/recitations",
            "/studies/daily-classroom"
          ],
          Icon: BookOpenIcon,
          key: "lesson_management"
        },
        {
          id: "Progress Management",
          name: "Progress Management",
          i18nKey: "progressManagement",
          path: "/studies/progress-management",
          matchPaths: [
            "/studies/progress-management",
            "/studies/daily-progress",
            "/studies/progress-reports",
            "/studies/progress-assessments",
            "/studies/progress-analytics",
            "/progress-management",
            "/daily-progress",
            "/progress-reports",
            "/progress-assessments",
            "/progress-analytics"
          ],
          Icon: TrendingUpIcon,
          key: "progress_management"
        },
      ]
    },
    {
      id: "Examination & Results",
      name: "Examination & Results",
      i18nKey: "examinations",
      Icon: AcademicCapIcon,
      hasSub: true,
      key: "nav_examinations",
      subItems: [
        {
          id: "Exam Schedules",
          name: "Exam Schedules",
          i18nKey: "examSchedules",
          path: "/examinations/schedules",
          exactMatchPaths: ["/examinations", "/exams"],
          matchPaths: [
            "/examinations/schedules",
            "/examinations/routine-matrix",
            "/examinations/routine-board",
            "/examinations/visual-timetable",
            "/examinations/invigilation",
            "/examinations/invigilation-schedule",
            "/routine-matrix",
            "/routine-board",
            "/visual-timetable",
            "/invigilation-schedule"
          ],
          Icon: CalendarIcon,
          key: "exam_schedules"
        },
        {
          id: "Admit Cards & Hall Planning",
          name: "Admit Cards & Hall Planning",
          i18nKey: "hallLogistics",
          path: "/examinations/hall-logistics",
          matchPaths: [
            "/examinations/hall-logistics",
            "/examinations/admit-cards",
            "/examinations/seat-plan",
            "/examinations/desk-slips",
            "/examinations/hall-attendance",
            "/examinations/attendance-sheets",
            "/admit-cards",
            "/seat-plan",
            "/desk-slips",
            "/hall-attendance"
          ],
          Icon: IdentificationIcon,
          key: "exam_hall_logistics"
        },
        {
          id: "Mark Sheet & Tabulation",
          name: "Mark Sheet & Tabulation",
          i18nKey: "tabulationSheet",
          path: "/examinations/marksheet",
          matchPaths: [
            "/examinations/marksheet",
            "/examinations/mark-sheet",
            "/examinations/tabulation",
            "/examinations/transcripts",
            "/examinations/mark-entry",
            "/mark-entry",
            "/marksheet",
            "/tabulation-sheet",
            "/mark-sheet",
            "/transcripts",
            "/academic-transcripts"
          ],
          Icon: ChartBarIcon,
          key: "exam_tabulation"
        },
        {
          id: "Nazira & Tajwid Sheet",
          name: "Nazira & Tajwid Sheet",
          i18nKey: "naziraTajwidSheet",
          path: "/examinations/nazira-tajwid-sheet",
          matchPaths: [
            "/examinations/nazira-tajwid-sheet",
            "/nazira-tajwid-sheet"
          ],
          Icon: BookOpenIcon,
          key: "exam_nazira_tajwid_sheet"
        },
      ]
    },
    {
      id: "Hostel & Residential",
      name: "Hostel & Residential",
      i18nKey: "hostelResidential",
      Icon: HomeIcon,
      hasSub: true,
      key: "nav_residential",
      subItems: [
        { id: "Residential Attendance", name: "Residential Attendance", i18nKey: "residentialAttendance", path: "/attendance/students/residential", matchPaths: ["/attendance/students/residential"], Icon: TimerIcon, key: "residential_attendance" },
        { id: "Ad-hoc Headcount", name: "Ad-hoc Headcount", i18nKey: "adhocHeadcount", path: "/attendance/students/adhoc", matchPaths: ["/attendance/students/adhoc"], Icon: ChecklistIcon, key: "student_adhoc_headcount" },
        { id: "Entry & Exit", name: "Entry & Exit", i18nKey: "entryExitLogs", path: "/attendance/entry-exit", matchPaths: ["/attendance/entry-exit", "/attendance/gate-logs"], Icon: ClockIcon, key: "gate_entry_exit", anyKeys: ["monthly_attendance_matrix", "residential_attendance", "staff_daily_attendance", "student_adhoc_headcount"] },
        { id: "Residential & Quarters", name: "Residential & Quarters", i18nKey: "residentialDormitory", path: "/academy/residential-quarters", matchPaths: ["/academy/residential-quarters", "/academy/residential", "/academy/dormitory", "/residential-quarters"], Icon: HomeIcon, key: "residential_quarters" },
      ]
    },
    {
      id: "Finance & Accounts",
      name: "Finance & Accounts",
      i18nKey: "finance",
      Icon: BanknotesIcon,
      hasSub: true,
      key: "nav_finance",
      subItems: [
        { id: "Finance Overview", name: "Overview", i18nKey: "financeOverview", path: "/finance", exactMatchPaths: ["/finance", "/finance/overview"], Icon: BanknotesIcon, key: "finance_dashboard" },
        { id: "Income & Billing", name: "Income & Billing", i18nKey: "financeStudentBilling", path: "/finance/student-billing", matchPaths: ["/finance/student-billing", "/student-billing"], Icon: InvoiceIcon, key: "finance_student_billing" },
        { id: "Expenses & Payroll", name: "Expenses & Payroll", i18nKey: "financeStaffPayroll", path: "/finance/staff-payroll", matchPaths: ["/finance/staff-payroll", "/staff-payroll"], Icon: CalculatorIcon, key: "finance_staff_payroll" },
        { id: "General Ledger", name: "General Ledger & Vouchers", i18nKey: "financeGeneralLedger", path: "/finance/general-ledger", matchPaths: ["/finance/general-ledger", "/general-ledger"], Icon: ScaleIcon, key: "finance_general_ledger" },
        { id: "Financial Statements", name: "Financial Statements", i18nKey: "financeReports", path: "/finance/reports", matchPaths: ["/finance/reports"], Icon: ChartBarIcon, key: "finance_reports" },
      ]
    },
    {
      id: "Staff Management",
      name: "Staff Management",
      i18nKey: "staffManagement",
      Icon: TeacherIcon,
      hasSub: true,
      key: "nav_staff_management",
      subItems: [
        { id: "Staff Directory", name: "Staff Directory", i18nKey: "staffRoster", path: "/staff/roster", exactMatchPaths: ["/staff"], matchPaths: ["/staff/roster"], Icon: TeacherIcon, key: "staff_roster" },
        { id: "Staff Attendance", name: "Staff Attendance", i18nKey: "staffAttendance", path: "/staff/attendance", matchPaths: ["/staff/attendance", "/staff/daily-attendance", "/staff/teacher-attendance"], Icon: DutyIcon, key: "staff_daily_attendance", anyKeys: ["staff_daily_attendance", "teacher_class_attendance"] },
        { id: "Official Duties", name: "Official Duties", i18nKey: "officialDuties", path: "/staff/official-duties", matchPaths: ["/staff/official-duties"], Icon: ChecklistIcon, key: "staff_official_duties" },
        { id: "Staff Onboarding", name: "Staff Onboarding", i18nKey: "staffOnboarding", path: "/staff/onboarding", matchPaths: ["/staff/onboarding"], Icon: AdmissionIcon, key: "staff_onboarding" },
      ]
    },
    {
      id: "Student",
      name: "Student",
      i18nKey: "students",
      Icon: GroupsIcon,
      hasSub: true,
      key: "nav_student_management",
      subItems: [
        { id: "Student Directory", name: "Student Directory", i18nKey: "studentDirectory", path: "/students", matchPaths: ["/students", "/student-roster", "/groups-students"], Icon: StudentIcon, key: "student_roster" },
        { id: "Admission", name: "Admission", i18nKey: "admission", path: "/admission", matchPaths: ["/admission", "/short-admission", "/admission/short"], Icon: AdmissionIcon, key: "student_admission" },
      ]
    },
    {
      id: "Guardian Management",
      name: "Guardian Management",
      i18nKey: "guardianManagement",
      Icon: UsersIcon,
      hasSub: true,
      key: "nav_guardian_management",
      subItems: [
        { id: "Guardian Directory", name: "Guardian Directory", i18nKey: "guardianDirectory", path: "/guardians/roster", exactMatchPaths: ["/guardians"], matchPaths: ["/guardians/roster"], Icon: UsersIcon, key: "guardian_roster" },
        { id: "Portal Credentials", name: "Portal Credentials", i18nKey: "guardianCredentials", path: "/guardians/credentials", matchPaths: ["/guardians/credentials"], Icon: KeyIcon, key: "guardian_credentials" },
        { id: "PTM & Communications", name: "PTM & Communications", i18nKey: "guardianCommunications", path: "/guardians/communications", matchPaths: ["/guardians/communications"], Icon: MessageSquareIcon, key: "guardian_communications" },
      ]
    },
    {
      id: "App Management",
      name: "App Management",
      i18nKey: "appManagement",
      Icon: ShieldCheckIcon,
      hasSub: true,
      key: "nav_app_management",
      adminOnly: true,
      subItems: [
        {
          id: "Access & Users",
          name: "Access & Users",
          i18nKey: "accessUsers",
          path: "/app-management/access",
          matchPaths: ["/app-management/access", "/user-management", "/role-management", "/app-management/role-invites"],
          Icon: UsersIcon,
          key: "app_user_management",
          adminOnly: true,
        },
        {
          id: "Academy Onboarding",
          name: "Academy Onboarding",
          i18nKey: "onboardingHub",
          path: "/app-management/onboarding",
          matchPaths: ["/app-management/onboarding", "/onboarding"],
          Icon: AdmissionIcon,
          key: "app_onboarding",
          adminOnly: true,
        },
        {
          id: "Feature & Module Control",
          name: "Feature & Module Control",
          i18nKey: "sectionControl",
          path: "/section-control",
          matchPaths: ["/section-control", "/app-management/feature-control"],
          Icon: SectionControlIcon,
          key: "app_section_control",
          adminOnly: true,
          superAdminOnly: true,
        },
        {
          id: "Notification Console",
          name: "Notification Console",
          i18nKey: "messagingConsole",
          path: "/app-management/notifications",
          matchPaths: ["/app-management/notifications", "/notifications"],
          Icon: BellIcon,
          key: "notification_management",
          adminOnly: true,
        },
        {
          id: "Monitoring & System",
          name: "Monitoring & System",
          i18nKey: "monitoringSystem",
          path: "/app-management/monitoring-system",
          matchPaths: ["/app-management/monitoring-system", "/activity-analytics", "/data-backup", "/trash-restoration", "/version-control", "/releases"],
          Icon: DashboardIcon,
          key: "app_activity_analytics",
          adminOnly: true,
        },
      ]
    },
    { 
      id: "Settings", 
      name: "Settings", 
      i18nKey: "settings",
      Icon: SettingsIcon, 
      hasSub: true, 
      key: "nav_settings",
      subItems: [
        { id: "Profile Settings", name: "Profile Settings", i18nKey: "profileSettings", path: "/profile-settings", matchPaths: ["/profile-settings"], Icon: SettingsIcon, key: "settings_profile" },
        { 
          id: "Institution Settings", 
          name: "Institution Settings", 
          i18nKey: "institutionSettings", 
          path: "/institution-settings", 
          matchPaths: [
            "/institution-settings",
            "/admin-tools",
            "/developer-tools",
            "/sp-management",
            "/attendance/settings",
            "/report-sessions",
            "/study-sessions",
            "/classroom-report-format",
            "/classroom-date-timezone",
            "/classroom-config",
            "/classroom-settings",
            "/classroom-timezone",
            "/classroom-teacher-tag",
            "/classroom-date-format",
            "/copy-report",
            "/report-settings",
            "/sessions-comments",
          ], 
          Icon: AdjustmentsHorizontalIcon, 
          key: "admin_tools", 
          adminOnly: true 
        },
        {
          id: "Super Admin Settings",
          name: "Super Admin Settings",
          i18nKey: "superAdminSettings",
          path: "/super-admin-settings",
          matchPaths: ["/super-admin-settings"],
          Icon: ShieldCheckIcon,
          key: "super_admin_settings",
          superAdminOnly: true,
        },
        { id: "Preferences", name: "Preferences", i18nKey: "preferences", path: "/preferences", matchPaths: ["/preferences", "/personalize", "/appearance", "/date-time", "/language"], Icon: AppearanceIcon, key: "settings_personalize" },
      ]
    },
    { id: "App Guide", name: "App Guide", i18nKey: "appGuide", path: "/guide", matchPaths: ["/guide"], Icon: AppGuideIcon, key: "nav_app_guide" },
    { id: "About", name: "About", i18nKey: "about", path: "/about", matchPaths: ["/about"], Icon: AboutIcon, key: "nav_about" },
  ];
}

function SidebarContainerComponent({ 
  isOpen, 
  onClose, 
  activePath: propActivePath,
  sidebarMode = "inline",
}: SidebarContainerProps): React.JSX.Element | null {
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = propActivePath || location.pathname;
  const { t, isRTL } = useTranslation('navigation');

  const { isMultiTenantAdmin, isAcademyAdmin } = useTenant();
  // Parent options are collapsed by default
  const [openSubMenus, setOpenSubMenus] = useState<Record<string, boolean>>({});
  const lastToggledParentIdRef = useRef<string | null>(null);

  // Floating flyout state for icon-only (collapsed) sidebar mode
  const [flyoutState, setFlyoutState] = useState<{
    item: SidebarMenuItem;
    top: number;
    left?: number;
    right?: number;
    centered?: boolean;
  } | null>(null);
  const flyoutCloseTimerRef = useRef<number | null>(null);
  const flyoutPanelRef = useRef<HTMLDivElement | null>(null);

  const clearFlyoutTimer = useCallback(() => {
    if (flyoutCloseTimerRef.current !== null) {
      window.clearTimeout(flyoutCloseTimerRef.current);
      flyoutCloseTimerRef.current = null;
    }
  }, []);

  const scheduleCloseFlyout = useCallback(() => {
    clearFlyoutTimer();
    flyoutCloseTimerRef.current = window.setTimeout(() => {
      setFlyoutState(null);
    }, 150);
  }, [clearFlyoutTimer]);

  const openFlyoutForItem = useCallback(
    (item: SidebarMenuItem, triggerEl: HTMLElement | null) => {
      if (!triggerEl) return;
      clearFlyoutTimer();
      const rect = triggerEl.getBoundingClientRect();
      const hasSubs = Boolean(item.hasSub && item.subItems && item.subItems.length > 0);
      if (!hasSubs) {
        const centerTop = Math.max(24, Math.min(window.innerHeight - 24, rect.top + rect.height / 2));
        setFlyoutState(
          isRTL
            ? { item, top: centerTop, right: Math.max(8, window.innerWidth - rect.left + 10), centered: true }
            : { item, top: centerTop, left: Math.max(8, rect.right + 10), centered: true }
        );
        return;
      }
      const estimatedHeight = Math.min(420, 48 + (item.subItems?.length || 1) * 40);
      const maxTop = Math.max(12, window.innerHeight - estimatedHeight - 12);
      const top = Math.max(12, Math.min(rect.top, maxTop));
      setFlyoutState(
        isRTL
          ? { item, top, right: Math.max(8, window.innerWidth - rect.left + 10), centered: false }
          : { item, top, left: Math.max(8, rect.right + 10), centered: false }
      );
    },
    [clearFlyoutTimer, isRTL]
  );

  useEffect(() => {
    return () => clearFlyoutTimer();
  }, [clearFlyoutTimer]);

  useEffect(() => {
    if (!flyoutState) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (flyoutPanelRef.current?.contains(target)) return;
      if (target.closest('[data-sidebar-flyout-trigger="true"]')) return;
      setFlyoutState(null);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFlyoutState(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [flyoutState]);

  // Optimistic active path for 0ms instantaneous active state feedback on click
  const [optimisticActivePath, setOptimisticActivePath] = useState<string | null>(null);

  useEffect(() => {
    setOptimisticActivePath(null);
  }, [currentPath]);

  const effectivePath = optimisticActivePath || currentPath;

  const toggleSubMenu = useCallback((menuName: string, currentEffectiveOpen?: boolean) => {
    lastToggledParentIdRef.current = menuName;
    setOpenSubMenus((prev) => {
      const isCurrentlyOpen = currentEffectiveOpen !== undefined 
        ? currentEffectiveOpen 
        : Boolean(prev[menuName]);
      return {
        ...prev,
        [menuName]: !isCurrentlyOpen,
      };
    });
  }, []);

  const { isSectionEnabled } = useFeatureControl();
  const isOfficialWebsiteEnabled =
    isSectionEnabled('sidebar_features') && isSectionEnabled('nav_official_website');

  const { user: authUser } = useAuth();
  const { activeFont, fontRevision } = useFont();
  const currentUser = (authUser && typeof authUser === 'object' ? authUser : null) || authStore.getUser() || {};
  const isSuper = isUserSuperAdmin(currentUser, isMultiTenantAdmin);
  const isAcademyAdministrator = isUserAcademyAdmin(currentUser, isMultiTenantAdmin, isAcademyAdmin);

  const resolvedCode = extractRoleCode(currentUser);
  const dashboardRoleSlug = isSuper
    ? 'super-admin'
    : (resolvedCode || (isAcademyAdministrator ? 'ADMIN' : 'TEACHER'))
        .toLowerCase()
        .replace(/[_\s]+/g, '-');

  const menuItems = useMemo(() => createMenuItems(dashboardRoleSlug), [dashboardRoleSlug]);

  const isCollapsed = sidebarMode === "collapsed";
  const isOverlay = sidebarMode === "overlay";
  const isMobileScreen = typeof window !== "undefined" && window.innerWidth < 768;

  useEffect(() => {
    if (!isCollapsed) setFlyoutState(null);
  }, [isCollapsed]);

  const displayMenuItems = useMemo(() => {
    return menuItems
      .map((item) => {
        if (item.hasSub && item.subItems) {
          const visibleSubItems = item.subItems.filter((sub) => {
            if (sub.superAdminOnly && !isSuper) return false;
            if (sub.adminOnly && !isAcademyAdministrator && !isSuper) return false;
            if (Array.isArray(sub.anyKeys) && sub.anyKeys.length > 0) {
              return sub.anyKeys.some((k) => isSectionEnabled(k));
            }
            return isSectionEnabled(sub.key);
          });
          return { ...item, subItems: visibleSubItems };
        }
        return item;
      })
      .filter((item) => {
        if (isMobileScreen && item.id === "Shortcuts") return false;
        if (item.superAdminOnly && !isSuper) return false;
        if (item.adminOnly && !isAcademyAdministrator && !isSuper) return false;
        
        const isSidebarUtility =
          item.key === 'nav_app_guide' || item.key === 'nav_about';
        if (isSidebarUtility && !isSectionEnabled('sidebar_features')) return false;

        const isVisible = isSectionEnabled(item.key);
        if (!isVisible && !(isAcademyAdministrator && (item.id === "Dashboard" || item.id === "Academy" || item.id === "Action & Helpdesk"))) return false;
        
        if (item.hasSub && item.subItems && item.subItems.length === 0) return false;
        
        return true;
      });
  }, [menuItems, isSuper, isAcademyAdministrator, isSectionEnabled, isMobileScreen]);

  const checkIsActive = useCallback((path?: string, item: SidebarMenuItem | SidebarSubItem | null = null) => {
    if (!path && !item) return false;
    if (path === "/") {
      return effectivePath === "/" || effectivePath === "/dashboard";
    }
    if (effectivePath === path) return true;
    if (item && Array.isArray(item.exactMatchPaths)) {
      if (item.exactMatchPaths.some((p) => effectivePath === p)) return true;
    }
    if (item && Array.isArray(item.matchPaths)) {
      return item.matchPaths.some((p) => effectivePath === p || effectivePath.startsWith(p + '/'));
    }
    return false;
  }, [effectivePath]);

  const handleNavigate = useCallback((path?: string) => {
    if (!path) return;
    setFlyoutState(null);
    if (path === currentPath) return;

    // Optimistically update active state immediately (0ms visual latency)
    setOptimisticActivePath(path);

    // Use React concurrent transition for smooth, non-blocking route change
    React.startTransition(() => {
      navigate(path);
      if (sidebarMode === "overlay" && isOpen) {
        onClose();
      }
    });
  }, [currentPath, navigate, sidebarMode, isOpen, onClose]);

  const navRef = useRef<HTMLElement | null>(null);

  // Smoothly scroll the sidebar nav container so either the clicked parent group or active route sits centered
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      const navEl = navRef.current;
      if (!navEl) return;

      const toggledParentId = lastToggledParentIdRef.current;
      if (toggledParentId) {
        lastToggledParentIdRef.current = null;
        const safeId =
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(toggledParentId)
            : toggledParentId.replace(/"/g, '\\"');
        const groupEl = navEl.querySelector(`[data-sidebar-group="${safeId}"]`) as HTMLElement | null;
        const parentBtnEl = navEl.querySelector(`[data-sidebar-parent="${safeId}"]`) as HTMLElement | null;
        const targetEl = groupEl || parentBtnEl;
        if (targetEl) {
          const navRect = navEl.getBoundingClientRect();
          const groupRect = targetEl.getBoundingClientRect();
          const parentRect = (parentBtnEl || targetEl).getBoundingClientRect();
          const groupTopWithinNav = groupRect.top - navRect.top + navEl.scrollTop;
          const parentTopWithinNav = parentRect.top - navRect.top + navEl.scrollTop;
          const centeredGroupTop = Math.max(
            0,
            groupTopWithinNav - navEl.clientHeight / 2 + groupRect.height / 2
          );
          const targetScrollTop = Math.min(centeredGroupTop, Math.max(0, parentTopWithinNav - 20));
          navEl.scrollTo({
            top: targetScrollTop,
            behavior: "smooth",
          });
          return;
        }
      }

      const activeEl = navEl.querySelector('[data-sidebar-active="true"]') as HTMLElement | null;
      if (!activeEl) return;
      const navRect = navEl.getBoundingClientRect();
      const itemRect = activeEl.getBoundingClientRect();
      const offsetWithinNav = itemRect.top - navRect.top + navEl.scrollTop;
      const targetScrollTop = Math.max(
        0,
        offsetWithinNav - navEl.clientHeight / 2 + itemRect.height / 2
      );
      navEl.scrollTo({
        top: targetScrollTop,
        behavior: "smooth",
      });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [effectivePath, isOpen, sidebarMode, openSubMenus]);

  if (!isOpen) return null;

  return (
    <>
      {isOverlay && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 animate-fade-in"
          onClick={onClose}
        />
      )}

      <aside
        data-font-rev={fontRevision}
        style={{ fontFamily: activeFont.css }}
        className={`
          ${isOverlay ? "fixed top-0 left-0 z-50 shadow-2xl h-full" : "relative z-20 h-full"}
          ${isCollapsed ? "w-16 sm:w-20" : "w-[280px] sm:w-[275px] max-w-[88vw]"}
          theme-bg-surface theme-text-secondary shrink-0 flex flex-col justify-between transition-colors duration-150 ease-out select-none
        `}
      >
        {/* App Name Header at the top of Sidebar when open in Overlay Mode */}
        {isOverlay && (
          <div className="px-4 py-3.5 border-b theme-border flex justify-between items-center shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl theme-bg-accent theme-accent-text flex items-center justify-center font-bold text-xs shadow-sm">
                {t('brandShort', 'TO')}
              </div>
              <span className="font-bold theme-text-primary text-base tracking-normal">
                {t('brandName', 'TaleemOS')}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl theme-text-secondary hover:theme-text-primary hover:theme-bg-sub transition-colors cursor-pointer flex items-center justify-center text-sm"
              title={t('closeNavigation', 'Close Navigation')}
            >
              ✕
            </button>
          </div>
        )}

        <nav 
          ref={navRef}
          onScroll={() => {
            if (isCollapsed && flyoutState) setFlyoutState(null);
          }}
          className={`flex-1 overflow-y-auto ${isCollapsed ? "px-2 py-4 space-y-2 flex flex-col items-center" : "px-3 sm:px-3.5 py-3.5 sm:py-4 space-y-1 sm:space-y-1.5"} text-sm font-medium`}
          style={{ scrollbarGutter: isCollapsed ? undefined : "stable" }}
        >
          {displayMenuItems.map((item) => {
            const isParentActive = checkIsActive(item.path, item);
            const ItemIcon = item.Icon;
            const isAnySubActive = item.hasSub && item.subItems ? item.subItems.some((sub) => checkIsActive(sub.path, sub)) : false;
            const isSubOpen = openSubMenus[item.id] !== undefined
              ? openSubMenus[item.id]
              : isAnySubActive;
            const isFlyoutOpen = isCollapsed && flyoutState?.item.id === item.id;

            if (item.hasSub && item.subItems) {
              if (isCollapsed) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-sidebar-parent={item.id}
                    data-sidebar-flyout-trigger="true"
                    data-sidebar-active={isParentActive || isAnySubActive ? "true" : undefined}
                    onMouseEnter={(e) => openFlyoutForItem(item, e.currentTarget)}
                    onMouseLeave={scheduleCloseFlyout}
                    onClick={(e) => {
                      if (isFlyoutOpen) {
                        setFlyoutState(null);
                      } else {
                        openFlyoutForItem(item, e.currentTarget);
                      }
                    }}
                    aria-label={t(item.i18nKey, item.name)}
                    aria-expanded={isFlyoutOpen}
                    className={`w-11 h-11 flex items-center justify-center rounded-2xl transition-all duration-150 cursor-pointer select-none border-0 shrink-0 ${
                      isParentActive || isAnySubActive || isFlyoutOpen
                        ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent shadow-xs"
                        : "hover:bg-[var(--accent-main)]/15 dark:hover:bg-[var(--accent-main)]/25 theme-text-secondary hover:theme-accent"
                    }`}
                  >
                    <ItemIcon className={`w-[22px] h-[22px] shrink-0 transition-colors ${isParentActive || isAnySubActive || isFlyoutOpen ? "theme-accent" : "opacity-85"}`} />
                  </button>
                );
              }

              return (
                <div key={item.id} data-sidebar-group={item.id} className="space-y-1">
                  <button
                    type="button"
                    data-sidebar-parent={item.id}
                    onClick={() => toggleSubMenu(item.id, isSubOpen)}
                    className={`w-full flex items-center justify-between px-3 sm:px-3.5 py-2.5 sm:py-2.5 rounded-xl transition-colors duration-150 cursor-pointer select-none ${
                      isParentActive || isAnySubActive
                        ? "theme-bg-elevated theme-text-primary font-semibold shadow-sm"
                        : "hover:theme-bg-sub theme-text-secondary hover:theme-text-primary"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ItemIcon className={`w-[18px] h-[18px] shrink-0 ${isParentActive || isAnySubActive ? "theme-accent" : "opacity-80"}`} />
                      <span className="truncate text-[14px] sm:text-[13.5px] font-medium tracking-normal leading-normal">{t(item.i18nKey, item.name)}</span>
                    </div>

                    <ChevronIcon 
                      isOpen={isSubOpen} 
                      className="w-3.5 h-3.5 theme-text-secondary shrink-0 opacity-60 ml-1" 
                    />
                  </button>

                  {isSubOpen && (
                    <div className="ml-3 sm:ml-3.5 pl-1.5 space-y-1 pt-1">
                      {item.subItems.map((sub) => {
                        const isSubActive = checkIsActive(sub.path, sub);
                        const SubIcon = sub.Icon;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            data-sidebar-active={isSubActive ? "true" : undefined}
                            onClick={() => handleNavigate(sub.path)}
                            onMouseEnter={() => preloadRouteChunk(sub.path)}
                            onFocus={() => preloadRouteChunk(sub.path)}
                            className={`w-full flex items-center gap-3 relative px-3 py-2 rounded-xl transition-colors duration-150 cursor-pointer select-none ${
                              isSubActive
                                ? "theme-bg-elevated theme-text-primary font-semibold shadow-sm"
                                : "hover:theme-bg-sub theme-text-secondary hover:theme-text-primary"
                            }`}
                          >
                            <SubIcon className={`w-4 h-4 shrink-0 ${isSubActive ? "theme-accent" : "opacity-80"}`} />
                            <span className="truncate text-[13.5px] sm:text-[13px] font-medium tracking-normal leading-normal">{t(sub.i18nKey, sub.name)}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            const isActive = checkIsActive(item.path, item);
            if (isCollapsed) {
              return (
                <button
                  key={item.id}
                  type="button"
                  data-sidebar-active={isActive ? "true" : undefined}
                  onClick={() => handleNavigate(item.path)}
                  onMouseEnter={(e) => {
                    preloadRouteChunk(item.path);
                    openFlyoutForItem(item, e.currentTarget);
                  }}
                  onMouseLeave={scheduleCloseFlyout}
                  onFocus={() => preloadRouteChunk(item.path)}
                  aria-label={t(item.i18nKey, item.name)}
                  className={`w-11 h-11 flex items-center justify-center rounded-2xl transition-all duration-150 cursor-pointer select-none border-0 shrink-0 ${
                    isActive
                      ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent shadow-xs"
                      : "hover:bg-[var(--accent-main)]/15 dark:hover:bg-[var(--accent-main)]/25 theme-text-secondary hover:theme-accent"
                  }`}
                >
                  <ItemIcon className={`w-[22px] h-[22px] shrink-0 transition-colors ${isActive ? "theme-accent" : "opacity-85"}`} />
                </button>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                data-sidebar-active={isActive ? "true" : undefined}
                onClick={() => handleNavigate(item.path)}
                onMouseEnter={() => preloadRouteChunk(item.path)}
                onFocus={() => preloadRouteChunk(item.path)}
                className={`w-full flex items-center px-3 sm:px-3.5 py-2.5 sm:py-2.5 rounded-xl transition-colors duration-150 cursor-pointer select-none ${
                  isActive
                    ? "theme-bg-elevated theme-text-primary font-semibold shadow-sm"
                    : "hover:theme-bg-sub theme-text-secondary hover:theme-text-primary"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ItemIcon className={`w-[18px] h-[18px] shrink-0 ${isActive ? "theme-accent" : "opacity-80"}`} />
                  <span className="truncate text-[14px] sm:text-[13.5px] font-medium tracking-normal leading-normal">{t(item.i18nKey, item.name)}</span>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Bottom Footer: Portal & Verification & Version */}
        <div className={`${isCollapsed ? "px-2 py-3 flex flex-col items-center" : "px-3 sm:px-3.5 py-3"} border-0 shrink-0 space-y-2`}>
          {isOfficialWebsiteEnabled && (
            <Link
              to="/landing"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (isOverlay) onClose();
              }}
              aria-label={t('officialWebsite', 'Portal & Verification')}
              title={isCollapsed ? t('officialWebsite', 'Portal & Verification') : undefined}
              className={
                isCollapsed
                  ? "w-11 h-11 flex items-center justify-center rounded-2xl transition-all duration-150 cursor-pointer select-none border-0 shrink-0 hover:bg-[var(--accent-main)]/15 dark:hover:bg-[var(--accent-main)]/25 theme-text-secondary hover:theme-accent no-underline"
                  : "w-full flex items-center justify-between px-3 sm:px-3.5 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer select-none hover:theme-bg-sub theme-text-secondary hover:theme-text-primary group no-underline"
              }
            >
              {isCollapsed ? (
                <GlobeIcon className="w-[22px] h-[22px] shrink-0 opacity-85 transition-colors" />
              ) : (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <GlobeIcon className="w-[18px] h-[18px] shrink-0 opacity-80" />
                    <span className="truncate text-[14px] sm:text-[13.5px] font-medium tracking-normal leading-normal">
                      {t('officialWebsite', 'Portal & Verification')}
                    </span>
                  </div>
                  <ExternalLinkIcon className="w-3.5 h-3.5 theme-text-secondary opacity-60 group-hover:opacity-100 group-hover:theme-accent group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 ml-1" />
                </>
              )}
            </Link>
          )}

          {!isCollapsed && (
            <div className="flex items-center justify-between px-1.5 pt-0.5 text-[11px] theme-text-secondary select-none">
              <span className="font-medium tracking-tight">{t('ecosystemTag', 'TaleemOS Ecosystem')}</span>
              <button
                type="button"
                onClick={() => {
                  if (isOverlay) onClose();
                  navigate('/version-control');
                }}
                className="font-mono font-semibold px-2 py-0.5 rounded-lg theme-bg-sub/80 hover:theme-bg-elevated border-0 ring-0 hover:theme-accent transition-colors duration-150 cursor-pointer select-none"
                title={t('viewReleaseNotes', 'View Release Notes')}
              >
                v1.4.0
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Floating Flyout Menu for Collapsed Icon-Only Sidebar */}
      {isCollapsed && flyoutState && (
        <div
          ref={flyoutPanelRef}
          onMouseEnter={clearFlyoutTimer}
          onMouseLeave={scheduleCloseFlyout}
          style={{
            position: 'fixed',
            top: `${flyoutState.top}px`,
            ...(flyoutState.centered ? { transform: 'translateY(-50%)' } : {}),
            ...(flyoutState.left !== undefined ? { left: `${flyoutState.left}px` } : {}),
            ...(flyoutState.right !== undefined ? { right: `${flyoutState.right}px` } : {}),
            fontFamily: 'var(--font-active, var(--font-sans, inherit))',
          }}
          className={`z-[70] rounded-2xl theme-bg-surface border-0 shadow-2xl animate-fade-in select-none ${
            flyoutState.item.hasSub && flyoutState.item.subItems?.length
              ? 'w-60 p-2 space-y-1 max-h-[75vh] overflow-y-auto scrollbar-none'
              : 'px-3.5 py-2'
          }`}
        >
          <div
            className={
              flyoutState.item.hasSub && flyoutState.item.subItems?.length
                ? 'px-2.5 py-1.5 text-xs font-bold theme-text-primary flex items-center gap-2 whitespace-nowrap'
                : 'text-xs font-bold theme-text-primary flex items-center gap-2 whitespace-nowrap'
            }
          >
            <flyoutState.item.Icon className="w-4 h-4 theme-accent shrink-0" />
            <span className="truncate">{t(flyoutState.item.i18nKey, flyoutState.item.name)}</span>
          </div>

          {flyoutState.item.hasSub && flyoutState.item.subItems && flyoutState.item.subItems.length > 0 && (
            <div className="space-y-0.5 pt-0.5">
              {flyoutState.item.subItems.map((sub) => {
                const isSubActive = checkIsActive(sub.path, sub);
                const SubIcon = sub.Icon;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleNavigate(sub.path)}
                    onMouseEnter={() => preloadRouteChunk(sub.path)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-colors duration-150 cursor-pointer border-0 text-start ${
                      isSubActive
                        ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold'
                        : 'bg-transparent theme-text-secondary hover:theme-bg-app hover:theme-text-primary font-medium'
                    }`}
                  >
                    <SubIcon className={`w-4 h-4 shrink-0 ${isSubActive ? 'theme-accent' : 'opacity-75'}`} />
                    <span className="truncate">{t(sub.i18nKey, sub.name)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}

const SidebarContainer = React.memo(SidebarContainerComponent);
export default SidebarContainer;
