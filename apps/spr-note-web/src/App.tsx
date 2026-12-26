import React, { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout";
import RouteLoadingFallback from "./components/ui/RouteLoadingFallback";
import { WorkspaceRouteSkeleton } from "./components/ui/ModuleSkeletons";
import { auth as authStore } from "./utils/localStore";
import { FeatureGuard } from "./components/common/FeatureGuard";
import { UndoRedoProvider } from "./context/UndoRedoContext";
import { GlobalTooltipLayer } from "./components/ui";
import { I18nProvider } from "./i18n";
import { lazyWithRetry as lazy } from "./utils/lazyWithRetry";
import { getLastActiveRoute } from "./utils/navigationHistory";
import { hasInstitutionalWorkspaceAccess } from "./utils/roleUtils";

// ─── Public & Auth Views (Lazy Loaded with Auto-Retry) ────────────────────────
const LandingPageView = lazy(() => import("./modules/landing/LandingPageView"));
const LoginView = lazy(() => import("./modules/auth/LoginView"));
const RegisterView = lazy(() => import("./modules/auth/RegisterView"));
const VerifyEmailView = lazy(() => import("./modules/auth/VerifyEmailView"));
const ResetPasswordView = lazy(() => import("./modules/auth/ResetPasswordView"));
const ForgotPasswordView = lazy(() => import("./modules/auth/ForgotPasswordView"));
const NoAcademyAccessView = lazy(() => import("./modules/auth/NoAcademyAccessView"));
const PublicVerifyReportView = lazy(() => import("./modules/verification/PublicVerifyReportView"));
const JoinWithInviteView = lazy(() => import("./modules/auth/JoinWithInviteView"));
const PublicOnlineAdmissionView = lazy(() => import("./modules/student-management/admission/PublicOnlineAdmissionView"));
const PublicStaffOnboardingView = lazy(() => import("./modules/staff-management/onboarding/PublicStaffOnboardingView"));

// ─── Protected Student & Reports Views (Lazy Loaded with Auto-Retry) ──────────
const HifzReportBuilderModule = lazy(() => import("./modules/learning/daily-classroom/progress-management/daily-progress/DailyProgressView"));
const StudentReportsView = lazy(() => import("./modules/learning/daily-classroom/progress-management/progress-reports/ProgressReportsView"));
const StudentDirectoryView = lazy(() => import("./modules/student-management/directory/StudentDirectoryView"));
const StudentAdmissionView = lazy(() => import("./modules/student-management/admission/StudentAdmissionView"));
const SessionManager = lazy(() => import("./modules/learning/daily-classroom/settings/SessionManager"));
const StudentProfileHubView = lazy(() => import("./modules/student-management/directory/StudentProfileHubView"));

// ─── Protected Staff Management Views (TypeScript Views) ──────────────────────
const TeacherStaffRosterView = lazy(() => import("./modules/staff-management/TeacherStaffRosterView"));
const StaffAttendanceHubView = lazy(() => import("./modules/attendance/staff/StaffAttendanceHubView"));
const StaffOfficialDutiesView = lazy(() => import("./modules/staff-management/duties/StaffOfficialDutiesView"));
const StaffOnboardingView = lazy(() => import("./modules/staff-management/onboarding/StaffOnboardingView"));
const StaffProfileDetailView = lazy(() => import("./modules/staff-management/StaffProfileDetailView"));

// ─── Protected Guardian Management Views (TypeScript Views) ───────────────────
const GuardianDirectoryView = lazy(() => import("./modules/guardian-management/directory/GuardianDirectoryView"));
const GuardianCredentialsView = lazy(() => import("./modules/guardian-management/credentials/GuardianCredentialsView"));
const GuardianCommunicationsView = lazy(() => import("./modules/guardian-management/communications/GuardianCommunicationsView"));
const GuardianProfileHubView = lazy(() => import("./modules/guardian-management/profile/GuardianProfileHubView"));

// ─── Protected Print Studio Views (TypeScript Views) ─────────────────────────
const PrintStudioHubView = lazy(() => import("./components/print/PrintStudioHubView"));

// ─── Protected Attendance Views (Lazy Loaded with Auto-Retry) ─────────────────
const ClassAttendanceView = lazy(() => import("./modules/attendance/class/ClassAttendanceView"));
const AttendanceSettingsView = lazy(() => import("./modules/attendance/AttendanceSettingsView"));
const ResidentialAttendanceView = lazy(() => import("./modules/attendance/ResidentialAttendanceView"));
const AdHocHeadcountView = lazy(() => import("./modules/attendance/AdHocHeadcountView"));
const QrAttendanceHubView = lazy(() => import("./modules/attendance/qr-scanner/QrAttendanceHubView"));
const EntryExitLogView = lazy(() => import("./modules/attendance/entry-exit/EntryExitLogView"));

// ─── Protected Academy & Campus Structure Views (Lazy Loaded with Auto-Retry) ─
const DepartmentManagementView = lazy(() => import("./modules/academy/classes-sections/departments/DepartmentManagementView"));
const ClassManagementView = lazy(() => import("./modules/academy/classes-sections/classes/ClassManagementView"));
const GroupManagementView = lazy(() => import("./modules/academy/classes-sections/groups/GroupManagementView"));
const BranchManagementView = lazy(() => import("./modules/academy/campus-structure/branches/BranchManagementView"));
const SectionManagementView = lazy(() => import("./modules/academy/classes-sections/sections/SectionManagementView"));
const RoutineCurriculumHubView = lazy(() => import("./modules/academy/routine-curriculum/RoutineCurriculumHubView"));
const CampusProfileHubView = lazy(() => import("./modules/academy/campus-structure/CampusProfileHubView"));
const ClassesGroupsHubView = lazy(() => import("./modules/academy/classes-sections/ClassesSectionsHubView"));
const CalendarEventsHubView = lazy(() => import("./modules/academy/calendar-events/CalendarEventsHubView"));
const ResidentialHubView = lazy(() => import("./modules/academy/residential/ResidentialHubView"));
const AcademyProfileView = lazy(() => import("./modules/academy/profile"));
const AnnouncementsHubView = lazy(() => import("./modules/announcements"));

// ─── Protected Academic Learning & Lesson Management Views (Lazy Loaded) ─────
const DailyClassroomHubView = lazy(() => import("./modules/learning/daily-classroom/DailyClassroomHubView"));

// ─── Protected Examination & Result Management Views (Lazy Loaded) ───────────
const ExaminationsHubView = lazy(() => import("./modules/examinations/ExaminationsHubView"));
const NaziraTajwidExamSheetView = lazy(() => import("./modules/examinations/nazira-tajwid-sheet/NaziraTajwidExamSheetView"));

// ─── Protected Settings & Personalization Views (Lazy Loaded) ───────────────
const ProfileSettingsView = lazy(() => import("./modules/profile/ProfileSettingsView"));
const MyAcademicProfileView = lazy(() => import("./modules/profile/MyAcademicProfileView"));
const PersonalizeSettingsHubView = lazy(() => import("./modules/settings/preferences"));
const SecuritySessionsView = lazy(() => import("./modules/settings/components/SecuritySessionsView"));
const ClassroomReportFormatView = lazy(() => import("./modules/learning/daily-classroom/settings/ClassroomReportFormatView"));
const ClassroomTimezoneConfigView = lazy(() => import("./modules/learning/daily-classroom/settings/ClassroomTimezoneConfigView"));
const ClassroomConfigurationView = ClassroomReportFormatView;
const ReportSettingsView = ClassroomReportFormatView;
const AppGuideView = lazy(() => import("./modules/settings/components/AppGuideView"));
const AboutAppView = lazy(() => import("./modules/about"));

// ─── Protected Developer & App Management Views (Lazy Loaded) ───────────────
const AccessUsersHubView = lazy(() => import("./modules/app-management/hubs/AccessUsersHubView"));
const OnboardingHubView = lazy(() => import("./modules/admin/onboarding/OnboardingHubView"));
const SectionControlView = lazy(() => import("./modules/admin/section-control/SectionControlView"));
const MonitoringSystemHubView = lazy(() => import("./modules/app-management/hubs/MonitoringSystemHubView"));
const NotificationManagementView = lazy(() => import("./modules/notifications/admin/NotificationManagementView"));
const InstitutionListView = lazy(() => import("./modules/academy/campus-structure/academies/InstitutionListView"));
const InstitutionSettingsHubView = lazy(() => import("./modules/settings/institution-settings/InstitutionSettingsHubView"));
const DeveloperToolsHubView = InstitutionSettingsHubView;
const DashboardHubView = lazy(() => import("./modules/dashboard/DashboardHubView"));
const FinanceHubView = lazy(() => import("./modules/finance/FinanceHubView"));
const PublicVerifyReceiptView = lazy(() => import("./modules/finance/components/public-verification/PublicVerifyReceiptView"));
const ApprovalsHubView = lazy(() => import("./modules/approvals/ApprovalsHubView"));
const HelpdeskHubView = lazy(() => import("./modules/helpdesk/HelpdeskHubView"));
const CommunicationsHubView = lazy(() => import("./modules/communications/CommunicationsHubView"));
const BugReportingHubView = lazy(() => import("./modules/bug-reporting/BugReportingHubView"));

interface ProtectedRouteProps {
  children: React.ReactElement;
}

function ProtectedRoute({ children }: ProtectedRouteProps): React.ReactElement {
  const location = useLocation();
  const urlParams = new URLSearchParams(window.location.search);
  const isGoogleCallback = urlParams.has("code") || urlParams.has("access_token") || urlParams.has("id_token");

  if (!authStore.isLoggedIn()) {
    if (isGoogleCallback) {
      return <Navigate to="/landing" replace />;
    }
    const currentPath = location.pathname + location.search;
    const returnParam =
      currentPath && currentPath !== "/" && currentPath !== "/login"
        ? `?returnTo=${encodeURIComponent(currentPath)}`
        : "";
    return <Navigate to={`/login${returnParam}`} replace />;
  }

  // Standalone Google / unaffiliated accounts without institutional membership cannot enter the ERP workspace
  const currentUser = authStore.getUserProfile();
  if (!hasInstitutionalWorkspaceAccess(currentUser)) {
    return <Navigate to="/no-academy" replace />;
  }

  return children;
}

function RootRoute(): React.ReactElement {
  if (authStore.isLoggedIn() && hasInstitutionalWorkspaceAccess(authStore.getUserProfile())) {
    const destination = getLastActiveRoute("/dashboard");
    return <Navigate to={destination} replace />;
  }
  return <LandingPageView />;
}

export default function App(): React.ReactElement {
  return (
    <BrowserRouter>
      <I18nProvider>
        <UndoRedoProvider>
          <GlobalTooltipLayer />
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              {/* Standalone Public Auth & Verification Routes */}
              <Route path="/" element={<RootRoute />} />
              <Route path="/landing" element={<LandingPageView />} />
              <Route path="/official-website" element={<LandingPageView />} />
              <Route path="/login" element={<LoginView />} />
              <Route path="/no-academy" element={<NoAcademyAccessView />} />
              <Route path="/register" element={<RegisterView />} />
              <Route path="/verify-email/:token" element={<VerifyEmailView />} />
              <Route path="/reset-password/:token" element={<ResetPasswordView />} />
              <Route path="/forgot-password" element={<ForgotPasswordView />} />
              <Route path="/secure-account" element={<ForgotPasswordView />} />
              <Route path="/verify-report/:report_id" element={<PublicVerifyReportView />} />
              <Route path="/api/v1/hifz/verify-report/:report_id" element={<PublicVerifyReportView />} />
              <Route path="/verify-receipt/:receiptNumber" element={<PublicVerifyReceiptView />} />
              <Route path="/api/v1/public/finance/verify-receipt/:receiptNumber" element={<PublicVerifyReceiptView />} />
              <Route path="/join" element={<JoinWithInviteView />} />
              <Route path="/apply" element={<PublicOnlineAdmissionView />} />
              <Route path="/admission/apply" element={<PublicOnlineAdmissionView />} />
              <Route path="/staff-onboard" element={<PublicStaffOnboardingView />} />
              <Route path="/staff-apply" element={<PublicStaffOnboardingView />} />

              {/* Multi-Tenant Public Institutional Routes (/a/:tenantSlug/...) */}
              <Route path="/a/:tenantSlug" element={<LandingPageView />} />
              <Route path="/a/:tenantSlug/portal" element={<LandingPageView />} />
              <Route path="/a/:tenantSlug/official-website" element={<LandingPageView />} />
              <Route path="/a/:tenantSlug/apply" element={<PublicOnlineAdmissionView />} />
              <Route path="/a/:tenantSlug/admission/apply" element={<PublicOnlineAdmissionView />} />
              <Route path="/a/:tenantSlug/staff-onboard" element={<PublicStaffOnboardingView />} />
              <Route path="/a/:tenantSlug/staff-apply" element={<PublicStaffOnboardingView />} />
              <Route path="/a/:tenantSlug/verify-receipt/:receiptNumber" element={<PublicVerifyReceiptView />} />
              <Route path="/a/:tenantSlug/verify-report/:report_id" element={<PublicVerifyReportView />} />
              <Route path="/a/:tenantSlug/join" element={<JoinWithInviteView />} />
              <Route path="/a/:tenantSlug/login" element={<LoginView />} />

              {/* Protected Dashboard Layout with Nested Page Routes */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardHubView />} />
                <Route path="/dashboard/:roleSlug" element={<DashboardHubView />} />
                <Route path="/approvals" element={<ApprovalsHubView />} />
                <Route path="/announcements" element={<FeatureGuard sectionKey="app_announcements"><AnnouncementsHubView /></FeatureGuard>} />
                <Route path="/action-helpdesk/announcements" element={<FeatureGuard sectionKey="app_announcements"><AnnouncementsHubView /></FeatureGuard>} />
                <Route path="/helpdesk" element={<HelpdeskHubView />} />
                <Route path="/communications" element={<CommunicationsHubView />} />
                <Route path="/bug-reports" element={<BugReportingHubView />} />
                <Route path="/report-builder" element={<Navigate to="/dashboard" replace />} />
                <Route path="/student-reports" element={<Navigate to="/studies/progress-reports" replace />} />
                <Route path="/students" element={<FeatureGuard sectionKey="student_roster"><StudentDirectoryView viewMode="students" /></FeatureGuard>} />
                <Route path="/staff/roster" element={<FeatureGuard sectionKey="staff_roster"><TeacherStaffRosterView /></FeatureGuard>} />
                <Route path="/staff/teacher-attendance" element={<Navigate to="/staff/attendance?tab=conduction" replace />} />
                <Route path="/staff/attendance" element={<FeatureGuard sectionKey={["staff_daily_attendance", "teacher_class_attendance"]} matchMode="any"><StaffAttendanceHubView /></FeatureGuard>} />
                <Route path="/staff/daily-attendance" element={<Navigate to="/staff/attendance?tab=daily" replace />} />
                <Route path="/staff/official-duties" element={<FeatureGuard sectionKey="staff_official_duties"><StaffOfficialDutiesView /></FeatureGuard>} />
                <Route path="/staff/onboarding" element={<FeatureGuard sectionKey="staff_onboarding"><StaffOnboardingView /></FeatureGuard>} />
                <Route path="/staff-onboarding" element={<Navigate to="/staff/onboarding" replace />} />
                <Route path="/staff" element={<Navigate to="/staff/roster" replace />} />
                <Route path="/staff/:id" element={<FeatureGuard sectionKey={["staff_roster", "staff_roster_view_profile"]} matchMode="any"><StaffProfileDetailView /></FeatureGuard>} />
                <Route path="/staff/:id/profile" element={<FeatureGuard sectionKey={["staff_roster", "staff_roster_view_profile"]} matchMode="any"><StaffProfileDetailView /></FeatureGuard>} />

                {/* Guardian Management Routes */}
                <Route path="/guardians" element={<Navigate to="/guardians/roster" replace />} />
                <Route path="/guardians/roster" element={<FeatureGuard sectionKey="guardian_roster"><GuardianDirectoryView /></FeatureGuard>} />
                <Route path="/guardians/credentials" element={<FeatureGuard sectionKey="guardian_credentials"><GuardianCredentialsView /></FeatureGuard>} />
                <Route path="/guardians/communications" element={<FeatureGuard sectionKey="guardian_communications"><GuardianCommunicationsView /></FeatureGuard>} />
                <Route path="/guardians/:id" element={<FeatureGuard sectionKey={["guardian_roster", "guardian_roster_view_profile"]} matchMode="any"><GuardianProfileHubView /></FeatureGuard>} />
                <Route path="/print-studio" element={<FeatureGuard sectionKey="nav_print_studio"><Suspense fallback={<WorkspaceRouteSkeleton />}><PrintStudioHubView /></Suspense></FeatureGuard>} />
                
                {/* Student Attendance Multi-Dimensional Routes */}
                <Route path="/attendance/students/roll-call" element={<Navigate to="/attendance/students/monthly-matrix" replace />} />
                <Route path="/attendance/students/adhoc" element={<FeatureGuard sectionKey="student_adhoc_headcount"><AdHocHeadcountView /></FeatureGuard>} />
                <Route path="/attendance/students/monthly-matrix" element={<FeatureGuard sectionKey="monthly_attendance_matrix"><ClassAttendanceView /></FeatureGuard>} />
                <Route path="/attendance/students/residential" element={<FeatureGuard sectionKey="residential_attendance"><ResidentialAttendanceView /></FeatureGuard>} />
                <Route path="/attendance/student" element={<Navigate to="/attendance/students/monthly-matrix" replace />} />
                <Route path="/attendance/monthly-register" element={<FeatureGuard sectionKey="monthly_attendance_matrix"><ClassAttendanceView /></FeatureGuard>} />
                <Route path="/attendance/qr-scanner" element={<FeatureGuard sectionKey={["monthly_attendance_matrix", "residential_attendance", "staff_daily_attendance", "student_adhoc_headcount"]} matchMode="any"><QrAttendanceHubView /></FeatureGuard>} />
                <Route path="/attendance/entry-exit" element={<FeatureGuard sectionKey={["monthly_attendance_matrix", "residential_attendance", "staff_daily_attendance", "student_adhoc_headcount"]} matchMode="any"><EntryExitLogView /></FeatureGuard>} />
                <Route path="/attendance/gate-logs" element={<Navigate to="/attendance/entry-exit" replace />} />

                {/* Attendance Settings Route */}
                <Route path="/attendance/settings" element={<FeatureGuard sectionKey="attendance_policies_slots"><AttendanceSettingsView /></FeatureGuard>} />
                <Route path="/student-management/departments" element={<Navigate to="/academy/classes-sections?tab=departments" replace />} />
                <Route path="/student-management/classes" element={<Navigate to="/academy/classes-sections?tab=classes" replace />} />
                <Route path="/student-management/groups" element={<Navigate to="/academy/classes-sections?tab=groups" replace />} />
                <Route path="/groups-students" element={<FeatureGuard sectionKey="student_roster"><StudentDirectoryView /></FeatureGuard>} />
                <Route path="/student-roster" element={<FeatureGuard sectionKey="student_roster"><StudentDirectoryView viewMode="students" /></FeatureGuard>} />
                <Route path="/group-roster" element={<Navigate to="/academy/classes-sections?tab=groups" replace />} />
                <Route path="/short-admission" element={<Navigate to="/admission" replace />} />
                <Route path="/admission/short" element={<Navigate to="/admission" replace />} />
                <Route path="/admission" element={<FeatureGuard sectionKey={["student_admission", "student_quick_admission"]} matchMode="any"><StudentAdmissionView /></FeatureGuard>} />
                <Route path="/students/:id/profile" element={<FeatureGuard sectionKey={["student_roster", "student_roster_view_profile"]} matchMode="all"><StudentProfileHubView /></FeatureGuard>} />
                <Route path="/sessions-comments" element={<FeatureGuard sectionKey="report_sessions_comments"><SessionManager /></FeatureGuard>} />
                <Route path="/report-sessions" element={<FeatureGuard sectionKey="report_sessions_comments"><SessionManager /></FeatureGuard>} />
                <Route path="/study-sessions" element={<FeatureGuard sectionKey="report_sessions_comments"><SessionManager /></FeatureGuard>} />
                <Route path="/app-management/access" element={<FeatureGuard sectionKey={["app_user_management", "app_role_management"]} matchMode="any"><AccessUsersHubView defaultTab="users" /></FeatureGuard>} />
                <Route path="/app-management/tenants-features" element={<Navigate to="/app-management/onboarding" replace />} />
                <Route path="/app-management/monitoring-system" element={<FeatureGuard sectionKey={["app_activity_analytics", "settings_backup", "nav_trash"]} matchMode="any"><MonitoringSystemHubView defaultTab="analytics" /></FeatureGuard>} />
                <Route path="/user-management" element={<FeatureGuard sectionKey="app_user_management"><AccessUsersHubView defaultTab="users" /></FeatureGuard>} />
                <Route path="/app-management/onboarding" element={<FeatureGuard sectionKey="app_onboarding"><OnboardingHubView /></FeatureGuard>} />
                <Route path="/onboarding" element={<FeatureGuard sectionKey="app_onboarding"><OnboardingHubView /></FeatureGuard>} />
                <Route path="/role-management" element={<FeatureGuard sectionKey="app_role_management"><AccessUsersHubView defaultTab="roles" /></FeatureGuard>} />
                <Route path="/activity-analytics" element={<FeatureGuard sectionKey="app_activity_analytics"><MonitoringSystemHubView defaultTab="analytics" /></FeatureGuard>} />
                <Route path="/trash-restoration" element={<FeatureGuard sectionKey="nav_trash"><MonitoringSystemHubView defaultTab="trash" /></FeatureGuard>} />
                <Route path="/profile-settings" element={<FeatureGuard sectionKey="settings_profile"><ProfileSettingsView /></FeatureGuard>} />
                <Route path="/my-profile" element={<FeatureGuard sectionKey="settings_profile"><MyAcademicProfileView /></FeatureGuard>} />
                
                {/* Academy Multi-Branch, Section & Period Routes */}
                <Route path="/academy/campus-profile" element={<CampusProfileHubView />} />
                <Route path="/campus-profile" element={<CampusProfileHubView />} />
                <Route path="/academy/classes-sections" element={<ClassesGroupsHubView />} />
                <Route path="/classes-sections" element={<ClassesGroupsHubView />} />
                <Route path="/academy/classes-groups" element={<ClassesGroupsHubView />} />
                <Route path="/classes-groups" element={<ClassesGroupsHubView />} />
                <Route path="/academy/departments" element={<ClassesGroupsHubView />} />
                <Route path="/academy/classes" element={<ClassesGroupsHubView />} />
                <Route path="/classes" element={<ClassesGroupsHubView />} />
                <Route path="/academy/sections" element={<ClassesGroupsHubView />} />
                <Route path="/sections" element={<ClassesGroupsHubView />} />
                <Route path="/academy/groups" element={<ClassesGroupsHubView />} />
                <Route path="/academy/branches" element={<FeatureGuard sectionKey="academic_branches"><BranchManagementView /></FeatureGuard>} />
                <Route path="/academy/periods" element={<FeatureGuard sectionKey="class_period_slots"><RoutineCurriculumHubView /></FeatureGuard>} />
                <Route path="/academy/calendar-events" element={<FeatureGuard sectionKey="academy_calendar_events"><CalendarEventsHubView /></FeatureGuard>} />
                <Route path="/academy/calendar-schedule" element={<FeatureGuard sectionKey="academy_calendar_events"><CalendarEventsHubView /></FeatureGuard>} />
                <Route path="/academy/working-hours" element={<FeatureGuard sectionKey="academy_calendar_events"><CalendarEventsHubView /></FeatureGuard>} />
                <Route path="/academy/residential-quarters" element={<FeatureGuard sectionKey="residential_quarters"><ResidentialHubView /></FeatureGuard>} />
                <Route path="/academy/residential" element={<FeatureGuard sectionKey="residential_quarters"><ResidentialHubView /></FeatureGuard>} />
                <Route path="/academy/dormitory" element={<FeatureGuard sectionKey="residential_quarters"><ResidentialHubView /></FeatureGuard>} />
                <Route path="/residential-quarters" element={<FeatureGuard sectionKey="residential_quarters"><ResidentialHubView /></FeatureGuard>} />

                {/* Academic Studies — Lesson Management Routes */}
                <Route path="/studies" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON" />} />
                <Route path="/studies/daily-classroom" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON" />} />
                <Route path="/studies/lesson-management" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON" />} />
                <Route path="/studies/daily-lessons" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON" />} />
                <Route path="/studies/lesson-assessments" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON_ASSESSMENT" />} />
                <Route path="/studies/lesson-analytics" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON_ANALYTICS" />} />
                <Route path="/daily-lessons" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON" />} />
                <Route path="/lesson-analytics" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON_ANALYTICS" />} />
                <Route path="/studies/recitations" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON_ASSESSMENT" />} />
                <Route path="/recitations" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="LESSON_ASSESSMENT" />} />
                <Route path="/studies/homework" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="HOMEWORK" />} />
                <Route path="/homework-tasks" element={<DailyClassroomHubView hubType="LESSON_MANAGEMENT" defaultTab="HOMEWORK" />} />

                {/* Academic Studies — Progress Management Routes */}
                <Route path="/studies/progress-management" element={<FeatureGuard sectionKey="progress_management"><DailyClassroomHubView hubType="PROGRESS_MANAGEMENT" defaultTab="PROGRESS" /></FeatureGuard>} />
                <Route path="/studies/daily-progress" element={<Navigate to="/studies/daily-progress/quran" replace />} />
                <Route path="/studies/daily-progress/quran" element={<FeatureGuard sectionKey={["progress_management", "progress_tab_daily_progress"]}><DailyClassroomHubView hubType="PROGRESS_MANAGEMENT" defaultTab="PROGRESS" defaultMode="QURAN" /></FeatureGuard>} />
                <Route path="/studies/daily-progress/book" element={<FeatureGuard sectionKey={["progress_management", "progress_tab_daily_progress"]}><DailyClassroomHubView hubType="PROGRESS_MANAGEMENT" defaultTab="PROGRESS" defaultMode="BOOK" /></FeatureGuard>} />
                <Route path="/studies/progress-reports" element={<Navigate to="/studies/progress-reports/records" replace />} />
                <Route path="/studies/progress-reports/records" element={<FeatureGuard sectionKey={["progress_management", "progress_tab_reports"]}><DailyClassroomHubView hubType="PROGRESS_MANAGEMENT" defaultTab="PROGRESS_ASSESSMENT" defaultReportView="RECORD_REPORTS" /></FeatureGuard>} />
                <Route path="/studies/progress-reports/by-student" element={<FeatureGuard sectionKey={["progress_management", "progress_tab_reports"]}><DailyClassroomHubView hubType="PROGRESS_MANAGEMENT" defaultTab="PROGRESS_ASSESSMENT" defaultReportView="STUDENT_VIEW" /></FeatureGuard>} />
                <Route path="/studies/progress-analytics" element={<Navigate to="/studies/progress-reports/records?analytics=true" replace />} />
                <Route path="/studies/progress-assessments" element={<Navigate to="/studies/progress-reports/records" replace />} />
                <Route path="/studies/progress-management/daily-progress" element={<Navigate to="/studies/daily-progress/quran" replace />} />
                <Route path="/studies/progress-management/daily-progress/quran" element={<Navigate to="/studies/daily-progress/quran" replace />} />
                <Route path="/studies/progress-management/daily-progress/book" element={<Navigate to="/studies/daily-progress/book" replace />} />
                <Route path="/studies/progress-management/reports" element={<Navigate to="/studies/progress-reports/records" replace />} />
                <Route path="/studies/progress-management/progress-reports" element={<Navigate to="/studies/progress-reports/records" replace />} />
                <Route path="/studies/progress-management/progress-reports/records" element={<Navigate to="/studies/progress-reports/records" replace />} />
                <Route path="/studies/progress-management/progress-reports/by-student" element={<Navigate to="/studies/progress-reports/by-student" replace />} />
                <Route path="/studies/progress-management/analytics" element={<Navigate to="/studies/progress-reports/records?analytics=true" replace />} />
                <Route path="/progress-management" element={<Navigate to="/studies/progress-management" replace />} />
                <Route path="/daily-progress" element={<Navigate to="/studies/daily-progress/quran" replace />} />
                <Route path="/daily-progress/quran" element={<Navigate to="/studies/daily-progress/quran" replace />} />
                <Route path="/daily-progress/book" element={<Navigate to="/studies/daily-progress/book" replace />} />
                <Route path="/progress-reports" element={<Navigate to="/studies/progress-reports/records" replace />} />
                <Route path="/progress-reports/records" element={<Navigate to="/studies/progress-reports/records" replace />} />
                <Route path="/progress-reports/by-student" element={<Navigate to="/studies/progress-reports/by-student" replace />} />
                <Route path="/progress-assessments" element={<Navigate to="/studies/progress-reports/records" replace />} />
                <Route path="/progress-analytics" element={<Navigate to="/studies/progress-reports/records?analytics=true" replace />} />

                {/* Examination & Result Management Hub Routes */}
                <Route path="/examinations" element={<ExaminationsHubView />} />
                <Route path="/examinations/schedules" element={<ExaminationsHubView defaultTab="SCHEDULES" />} />
                <Route path="/examinations/routine-matrix" element={<ExaminationsHubView defaultTab="SUBJECT_MATRIX" />} />
                <Route path="/examinations/routine-board" element={<ExaminationsHubView defaultTab="SUBJECT_MATRIX" />} />
                <Route path="/examinations/visual-timetable" element={<ExaminationsHubView defaultTab="SUBJECT_MATRIX" />} />
                <Route path="/examinations/invigilation" element={<ExaminationsHubView defaultTab="INVIGILATION_SCHEDULE" />} />
                <Route path="/examinations/invigilation-schedule" element={<ExaminationsHubView defaultTab="INVIGILATION_SCHEDULE" />} />
                <Route path="/examinations/mark-entry" element={<ExaminationsHubView defaultTab="MARK_ENTRY" />} />
                <Route path="/examinations/tabulation" element={<ExaminationsHubView defaultTab="TABULATION" />} />
                <Route path="/examinations/marksheet" element={<ExaminationsHubView defaultTab="TABULATION" />} />
                <Route path="/examinations/mark-sheet" element={<ExaminationsHubView defaultTab="TABULATION" />} />
                <Route path="/examinations/transcripts" element={<ExaminationsHubView defaultTab="TRANSCRIPTS" />} />
                <Route path="/examinations/hall-logistics" element={<ExaminationsHubView defaultTab="HALL_LOGISTICS" />} />
                <Route path="/examinations/admit-cards" element={<ExaminationsHubView defaultTab="ADMIT_CARDS" />} />
                <Route path="/examinations/seat-plan" element={<ExaminationsHubView defaultTab="SEAT_PLAN" />} />
                <Route path="/examinations/desk-slips" element={<ExaminationsHubView defaultTab="SEAT_PLAN" />} />
                <Route path="/examinations/hall-attendance" element={<ExaminationsHubView defaultTab="ATTENDANCE_SHEETS" />} />
                <Route path="/examinations/attendance-sheets" element={<ExaminationsHubView defaultTab="ATTENDANCE_SHEETS" />} />
                <Route path="/admit-cards" element={<ExaminationsHubView defaultTab="ADMIT_CARDS" />} />
                <Route path="/seat-plan" element={<ExaminationsHubView defaultTab="SEAT_PLAN" />} />
                <Route path="/desk-slips" element={<ExaminationsHubView defaultTab="SEAT_PLAN" />} />
                <Route path="/hall-attendance" element={<ExaminationsHubView defaultTab="ATTENDANCE_SHEETS" />} />
                <Route path="/examinations/grading-rules" element={<Navigate to="/admin-tools?section=grading-policies" replace />} />
                <Route path="/examinations/nazira-tajwid-sheet" element={<FeatureGuard sectionKey="exam_nazira_tajwid_sheet"><NaziraTajwidExamSheetView /></FeatureGuard>} />
                <Route path="/nazira-tajwid-sheet" element={<FeatureGuard sectionKey="exam_nazira_tajwid_sheet"><NaziraTajwidExamSheetView /></FeatureGuard>} />
                <Route path="/exams" element={<ExaminationsHubView defaultTab="SCHEDULES" />} />
                <Route path="/routine-matrix" element={<ExaminationsHubView defaultTab="SUBJECT_MATRIX" />} />
                <Route path="/routine-board" element={<ExaminationsHubView defaultTab="SUBJECT_MATRIX" />} />
                <Route path="/visual-timetable" element={<ExaminationsHubView defaultTab="SUBJECT_MATRIX" />} />
                <Route path="/invigilation-schedule" element={<ExaminationsHubView defaultTab="INVIGILATION_SCHEDULE" />} />
                <Route path="/mark-entry" element={<ExaminationsHubView defaultTab="MARK_ENTRY" />} />
                <Route path="/tabulation-sheet" element={<ExaminationsHubView defaultTab="TABULATION" />} />
                <Route path="/marksheet" element={<ExaminationsHubView defaultTab="TABULATION" />} />
                <Route path="/mark-sheet" element={<ExaminationsHubView defaultTab="TABULATION" />} />
                <Route path="/transcripts" element={<ExaminationsHubView defaultTab="TRANSCRIPTS" />} />
                <Route path="/grading-rules" element={<Navigate to="/admin-tools?section=grading-policies" replace />} />

                <Route path="/academy/departments" element={<FeatureGuard sectionKey="student_departments"><DepartmentManagementView /></FeatureGuard>} />
                <Route path="/academy/profile" element={<AcademyProfileView />} />
                <Route path="/academy-profile" element={<AcademyProfileView />} />
                <Route path="/settings/institution" element={<AcademyProfileView />} />
                <Route path="/institution-profile" element={<AcademyProfileView />} />
                <Route path="/security-sessions" element={<FeatureGuard sectionKey="settings_security"><SecuritySessionsView /></FeatureGuard>} />
                <Route path="/preferences" element={<PersonalizeSettingsHubView />} />
                <Route path="/preferences/:sectionId" element={<PersonalizeSettingsHubView />} />
                <Route path="/personalize" element={<PersonalizeSettingsHubView />} />
                <Route path="/personalize/:sectionId" element={<PersonalizeSettingsHubView />} />
                <Route path="/appearance" element={<PersonalizeSettingsHubView />} />
                <Route path="/date-time" element={<PersonalizeSettingsHubView />} />
                <Route path="/language" element={<PersonalizeSettingsHubView />} />
                <Route path="/classroom-config" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomReportFormatView /></FeatureGuard>} />
                <Route path="/classroom-settings" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomReportFormatView /></FeatureGuard>} />
                <Route path="/classroom-report-format" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomReportFormatView /></FeatureGuard>} />
                <Route path="/classroom-date-timezone" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomTimezoneConfigView /></FeatureGuard>} />
                <Route path="/classroom-timezone" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomTimezoneConfigView /></FeatureGuard>} />
                <Route path="/classroom-teacher-tag" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomReportFormatView /></FeatureGuard>} />
                <Route path="/classroom-date-format" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomReportFormatView /></FeatureGuard>} />
                <Route path="/copy-report" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomReportFormatView /></FeatureGuard>} />
                <Route path="/report-settings" element={<FeatureGuard sectionKey="report_copy_settings"><ClassroomReportFormatView /></FeatureGuard>} />
                <Route path="/data-backup" element={<FeatureGuard sectionKey="settings_backup"><MonitoringSystemHubView defaultTab="backup" /></FeatureGuard>} />
                <Route path="/guide" element={<FeatureGuard sectionKey="nav_app_guide"><AppGuideView /></FeatureGuard>} />
                <Route path="/about" element={<FeatureGuard sectionKey="nav_about"><AboutAppView /></FeatureGuard>} />
                <Route path="/section-control" element={<FeatureGuard sectionKey="app_section_control"><SectionControlView /></FeatureGuard>} />
                <Route path="/app-management/feature-control" element={<FeatureGuard sectionKey="app_section_control"><SectionControlView /></FeatureGuard>} />
                <Route path="/app-management/institutions" element={<FeatureGuard sectionKey="app_institutions"><InstitutionListView /></FeatureGuard>} />
                <Route path="/institutions" element={<FeatureGuard sectionKey="app_institutions"><InstitutionListView /></FeatureGuard>} />
                <Route path="/admin-tools" element={<DeveloperToolsHubView />} />
                <Route path="/admin-tools/:sectionId" element={<DeveloperToolsHubView />} />
                <Route path="/institution-settings" element={<DeveloperToolsHubView />} />
                <Route path="/institution-settings/:sectionId" element={<DeveloperToolsHubView />} />
                <Route path="/super-admin-settings" element={<InstitutionSettingsHubView scope="super_admin" />} />
                <Route path="/super-admin-settings/:sectionId" element={<InstitutionSettingsHubView scope="super_admin" />} />
                <Route path="/developer-tools" element={<DeveloperToolsHubView />} />
                <Route path="/developer-tools/:sectionId" element={<DeveloperToolsHubView />} />
                <Route path="/sp-management" element={<DeveloperToolsHubView />} />
                <Route path="/sp-management/:sectionId" element={<DeveloperToolsHubView />} />
                <Route path="/app-management/role-invites" element={<Navigate to="/app-management/access?tab=invites" replace />} />
                <Route path="/app-management/notifications" element={<NotificationManagementView />} />
                <Route path="/notifications" element={<NotificationManagementView />} />
                <Route path="/version-control" element={<MonitoringSystemHubView defaultTab="system-releases" />} />
                <Route path="/releases" element={<MonitoringSystemHubView defaultTab="system-releases" />} />
                {/* Enterprise Finance, Accounts, Billing & Payroll Hub Routes */}
                <Route path="/finance" element={<FeatureGuard sectionKey="nav_finance"><FinanceHubView /></FeatureGuard>} />
                <Route path="/finance/:tab" element={<FeatureGuard sectionKey="nav_finance"><FinanceHubView /></FeatureGuard>} />
                <Route path="/student-billing" element={<FeatureGuard sectionKey="finance_student_billing" fallback={<Navigate to="/finance" replace />}><FinanceHubView /></FeatureGuard>} />
                <Route path="/staff-payroll" element={<FeatureGuard sectionKey="finance_staff_payroll" fallback={<Navigate to="/finance" replace />}><FinanceHubView /></FeatureGuard>} />
                <Route path="/general-ledger" element={<FeatureGuard sectionKey="finance_general_ledger" fallback={<Navigate to="/finance" replace />}><FinanceHubView /></FeatureGuard>} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </UndoRedoProvider>
      </I18nProvider>
    </BrowserRouter>
  );
}
