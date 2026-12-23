from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from core.views.backup_views import (
    BackupStatusView,
    DownloadFullBackupView,
    CreateBackupArchiveView,
    RestoreFullBackupView,
    BackupHistoryListView,
    DownloadNamedBackupView,
    DeleteBackupArchiveView,
    RestoreNamedBackupView,
    FeatureAnalyticsView,
    ArchiveActivityLogsView,
    BackupScheduleSettingsView,
    TestCloudStorageView,
    ReplicationStatusView,
    ReplicationSyncNowView,
    TenantInstitutionListView,
    TenantBackupExportView,
    TenantBackupRestoreView,
)

from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

from .views import (
    InstitutionViewSet,
    InstitutionCategoryViewSet,
    TenantTaxonomySettingViewSet,
    AcademicBranchViewSet,
    ResidentialBuildingViewSet,
    DormitoryRoomViewSet,
    BedAllocationViewSet,
    ClassSectionViewSet,
    ClassPeriodSlotViewSet,
    StudentViewSet, 
    AcademicDepartmentViewSet,
    StudentClassViewSet,
    StudentGroupViewSet,
    SessionViewSet,
    SavedMessageViewSet,
    CustomDocxTemplateViewSet,
    StudentDailyReportViewSet, 
    AcademicGoalViewSet,
    DailyLessonPlanViewSet,
    LessonEvaluationViewSet,
    HomeworkAssignmentViewSet,
    HomeworkSubmissionViewSet,
    AcademicReportViewSet,
    AdmissionInviteTokenViewSet,
    PublicAdmissionVerifyView,
    AuthenticatedOnlineAdmissionApplyView,
    AuthenticatedOnlineAdmissionMediaView, 
    CustomTokenObtainPairView,
    GoogleOAuthExchangeView,
    RegisterView,
    VerifyEmailView,
    ResendVerificationView,
    RequestEmailChangeView,
    ConfirmEmailChangeView,
    SendEmailVerificationCodeView,
    VerifyEmailCodeView,
    PasswordResetRequestView,
    PasswordResetConfirmView,
    SendPasswordResetOtpView,
    VerifyPasswordResetOtpView,
    LogoutView,
    DemoLoginView,
    UserSessionsView,
    DeviceAccountsView,
    QuickSwitchAccountView,
    RevokeSessionView,
    ChangePasswordView,
    LogLoginView,
    LogActivityView,
    UserActivitySummaryView,
    HeartbeatView,
    UserActivityAnalyticsView,
    VerifyReportView,
    UserProfileView,
    UserSessionView,
    LogoutAllOtherSessionsView,
    UserViewSet,
    UserNotificationPreferenceView,
    Toggle2FAView,
    GenerateBackupCodesView,
    DeactivateAccountView,
    DeleteAccountView,
    EvaluatedConfigView,
    SectionControlVersionView,
    ResetUserOverridesView,
    ClearSectionOverridesView,
    ControlPanelRulesView,
    ControlPanelSectionTreeView,
    ControlPanelBatchUpdateView,
    ControlPanelResetRulesView,
    ControlPanelAuditLogView,
    UserRoleListCreateView,
    UserRoleDetailView,
    UserRoleCloneView,
    SecurityAuditLogView,
    VerifySessionView,
    QRGenerateView,
    QRStatusView,
    QRAuthorizeView,
    PasskeysListView,
    PasskeyDeleteView,
    PasskeyRegisterOptionsView,
    PasskeyRegisterVerifyView,
    GoogleLinkView,
    GoogleUnlinkView,
    Setup2FAView,
    Enable2FAView,
    Disable2FAView,
    Verify2FAView,
    RegenerateBackupCodesView,
    SetGoogleDefaultRoleAdminView,
    RoleInviteTokenViewSet,
    PublicInviteVerificationView,
    PublicInviteClaimView,
    PublicGuestDemoClaimView,
    EmailTemplateCatalogView,
    EmailTemplateRenderView,
    EmailTemplateTestSendView,
    AppVersionCheckView,
    AppReleaseViewSet,
    DashboardWorkspaceConfigView,
    StaffProfileViewSet,
    SystemHealthDiagnosticsView,
    EnterpriseComplianceDataExportView,
    EnterpriseCompliancePurgeView,
    TeacherAssignmentViewSet,
    GeneralStaffDutyViewSet,
    StaffAttendanceViewSet,
    StaffLeaveRequestViewSet,
    StaffOnboardingTokenViewSet,
    PublicStaffOnboardingVerifyView,
    StaffOnboardingApplyView,
    CalendarEventViewSet,
    InstitutionalTaskViewSet,
    AttendanceSlotViewSet,
    StudentAttendanceViewSet,
    AttendancePolicyViewSet,
    TeacherMatrixViewSet,
    DynamicPeriodSlotViewSet,
    TeacherRoutineScheduleViewSet,
    GateLogViewSet,
    AdHocHeadcountViewSet,
    BiometricDeviceViewSet,
    BiometricGatewayViewSet,
    QrAttendanceViewSet,
    DocumentTemplateViewSet,
    InAppNotificationViewSet,
    NotificationGatewayViewSet,
    NotificationTemplateViewSet,
    NotificationTriggerRuleViewSet,
    NotificationDispatchLogViewSet,
    ManualBroadcastViewSet,
    QuickNotificationViewSet,
    ScheduledNotificationJobViewSet,
    VectorPDFExportAPIView,
    AuditLogViewSet,
    FinanceDashboardKpiView,
    InstitutionalFundViewSet,
    FiscalYearViewSet,
    ChartOfAccountViewSet,
    FinancialVoucherViewSet,
    FeeHeadViewSet,
    FeeStructureViewSet,
    StudentFeeWaiverViewSet,
    StudentMonthlyFeePlanViewSet,
    StudentInvoiceViewSet,
    MoneyReceiptViewSet,
    PublicReceiptVerificationView,
    StaffPayHeadViewSet,
    StaffSalaryStructureItemViewSet,
    StaffSalaryAdvanceViewSet,
    StaffPayrollRunViewSet,
    StaffPayslipViewSet,
    DepartmentBudgetViewSet,
    FinancialStatementReportsView,
    FinancialAuditLogViewSet,
    ApprovalRequestViewSet,
)

router = DefaultRouter()
router.register(r'approvals', ApprovalRequestViewSet, basename='approvals')
router.register(r'audit-logs', AuditLogViewSet, basename='audit-logs')
router.register(r'institutions', InstitutionViewSet, basename='institution')
router.register(r'institution-categories', InstitutionCategoryViewSet, basename='institution-category')
router.register(r'academy-categories', InstitutionCategoryViewSet, basename='academy-category')
router.register(r'academy/branches', AcademicBranchViewSet, basename='academy-branches')
router.register(r'branches', AcademicBranchViewSet, basename='branches')
router.register(r'academy/sections', ClassSectionViewSet, basename='academy-sections')
router.register(r'sections', ClassSectionViewSet, basename='sections')
router.register(r'academy/periods', ClassPeriodSlotViewSet, basename='academy-periods')
router.register(r'periods', ClassPeriodSlotViewSet, basename='periods')
router.register(r'departments', AcademicDepartmentViewSet, basename='department')
router.register(r'classes', StudentClassViewSet, basename='class')
router.register(r'students', StudentViewSet, basename='student')
router.register(r'groups', StudentGroupViewSet, basename='group')
router.register(r'sessions', SessionViewSet, basename='session')
router.register(r'messages', SavedMessageViewSet, basename='message')
router.register(r'templates', SavedMessageViewSet, basename='project-template')
router.register(r'docx-templates', CustomDocxTemplateViewSet, basename='docx-templates')
router.register(r'doclab/templates', CustomDocxTemplateViewSet, basename='doclab-templates')
router.register(r'reports', StudentDailyReportViewSet, basename='report')
router.register(r'users', UserViewSet, basename='user')
router.register(r'document-templates', DocumentTemplateViewSet, basename='document-templates')
router.register(r'tenant-taxonomies', TenantTaxonomySettingViewSet, basename='tenant-taxonomies')
router.register(r'admin/invites', RoleInviteTokenViewSet, basename='admin-invites')
router.register(r'admissions/tokens', AdmissionInviteTokenViewSet, basename='admission-tokens')
router.register(r'system/releases', AppReleaseViewSet, basename='system-releases')

# Enterprise Residential & Dormitory Management Routers
router.register(r'academy/residential-buildings', ResidentialBuildingViewSet, basename='residential-buildings')
router.register(r'residential-buildings', ResidentialBuildingViewSet, basename='residential-buildings-alias')
router.register(r'academy/dormitory-rooms', DormitoryRoomViewSet, basename='dormitory-rooms')
router.register(r'dormitory-rooms', DormitoryRoomViewSet, basename='dormitory-rooms-alias')
router.register(r'academy/bed-allocations', BedAllocationViewSet, basename='bed-allocations')
router.register(r'bed-allocations', BedAllocationViewSet, basename='bed-allocations-alias')

# Enterprise Teacher & Staff Management Routers
router.register(r'staff/teachers', TeacherAssignmentViewSet, basename='staff-teachers')
router.register(r'staff/general/duties', GeneralStaffDutyViewSet, basename='staff-general-duties')
router.register(r'staff/general', GeneralStaffDutyViewSet, basename='staff-general')
router.register(r'staff/attendance', StaffAttendanceViewSet, basename='staff-attendance')
router.register(r'staff/leaves', StaffLeaveRequestViewSet, basename='staff-leaves')
router.register(r'staff-onboarding/tokens', StaffOnboardingTokenViewSet, basename='staff-onboarding-tokens')
router.register(r'staff/tokens', StaffOnboardingTokenViewSet, basename='staff-tokens')
router.register(r'staff', StaffProfileViewSet, basename='staff-profile')

# Enterprise Attendance, Calendar & Task Ecosystem Routers
router.register(r'calendar/events', CalendarEventViewSet, basename='calendar-events')
router.register(r'calendar/tasks', InstitutionalTaskViewSet, basename='calendar-tasks')
router.register(r'institutional-tasks', InstitutionalTaskViewSet, basename='institutional-tasks')
router.register(r'attendance/slots', AttendanceSlotViewSet, basename='attendance-slots')
router.register(r'attendance/period-slots', DynamicPeriodSlotViewSet, basename='attendance-period-slots')
router.register(r'attendance/routines', TeacherRoutineScheduleViewSet, basename='attendance-routines')
router.register(r'attendance/teacher-matrix', TeacherMatrixViewSet, basename='attendance-teacher-matrix')
router.register(r'attendance/gate-logs', GateLogViewSet, basename='attendance-gate-logs')
router.register(r'attendance/adhoc-headcounts', AdHocHeadcountViewSet, basename='attendance-adhoc-headcounts')
router.register(r'attendance/devices', BiometricDeviceViewSet, basename='attendance-devices')
router.register(r'attendance/biometric', BiometricGatewayViewSet, basename='attendance-biometric')
router.register(r'attendance/qr', QrAttendanceViewSet, basename='attendance-qr')
router.register(r'attendance/students', StudentAttendanceViewSet, basename='attendance-students')
router.register(r'attendance/policy', AttendancePolicyViewSet, basename='attendance-policy')

# Enterprise Notification & Dispatch Control Hub Routers
router.register(r'notifications/in-app', InAppNotificationViewSet, basename='notifications-in-app')
router.register(r'notifications/gateways', NotificationGatewayViewSet, basename='notifications-gateways')
router.register(r'notifications/templates', NotificationTemplateViewSet, basename='notifications-templates')
router.register(r'notifications/triggers', NotificationTriggerRuleViewSet, basename='notifications-triggers')
router.register(r'notifications/logs', NotificationDispatchLogViewSet, basename='notifications-logs')
router.register(r'notifications/broadcast', ManualBroadcastViewSet, basename='notifications-broadcast')
router.register(r'notifications/quick-send', QuickNotificationViewSet, basename='notifications-quick-send')
router.register(r'notifications/scheduled', ScheduledNotificationJobViewSet, basename='notifications-scheduled')

# Enterprise Academic Learning, Daily Lessons & Multi-Period Reporting Routers
router.register(r'academic/goals', AcademicGoalViewSet, basename='academic-goals')
router.register(r'learning/daily-lessons', DailyLessonPlanViewSet, basename='learning-daily-lessons')
router.register(r'learning/evaluations', LessonEvaluationViewSet, basename='learning-evaluations')
router.register(r'learning/homeworks', HomeworkAssignmentViewSet, basename='learning-homeworks')
router.register(r'learning/homework-submissions', HomeworkSubmissionViewSet, basename='learning-homework-submissions')
router.register(r'learning/reports', AcademicReportViewSet, basename='learning-reports')

# Enterprise Finance, Accounts, Billing & Payroll Routers
router.register(r'finance/funds', InstitutionalFundViewSet, basename='finance-funds')
router.register(r'finance/fiscal-years', FiscalYearViewSet, basename='finance-fiscal-years')
router.register(r'finance/accounts', ChartOfAccountViewSet, basename='finance-accounts')
router.register(r'finance/vouchers', FinancialVoucherViewSet, basename='finance-vouchers')
router.register(r'finance/fee-heads', FeeHeadViewSet, basename='finance-fee-heads')
router.register(r'finance/fee-structures', FeeStructureViewSet, basename='finance-fee-structures')
router.register(r'finance/waivers', StudentFeeWaiverViewSet, basename='finance-waivers')
router.register(r'finance/student-fee-plans', StudentMonthlyFeePlanViewSet, basename='finance-student-fee-plans')
router.register(r'finance/invoices', StudentInvoiceViewSet, basename='finance-invoices')
router.register(r'finance/receipts', MoneyReceiptViewSet, basename='finance-receipts')
router.register(r'finance/pay-heads', StaffPayHeadViewSet, basename='finance-pay-heads')
router.register(r'finance/salary-structures', StaffSalaryStructureItemViewSet, basename='finance-salary-structures')
router.register(r'finance/salary-advances', StaffSalaryAdvanceViewSet, basename='finance-salary-advances')
router.register(r'finance/payroll-runs', StaffPayrollRunViewSet, basename='finance-payroll-runs')
router.register(r'finance/payslips', StaffPayslipViewSet, basename='finance-payslips')
router.register(r'finance/budgets', DepartmentBudgetViewSet, basename='finance-budgets')
router.register(r'finance/audit-logs', FinancialAuditLogViewSet, basename='finance-audit-logs')


from django.http import JsonResponse

def root_health_check(request):
    return JsonResponse({
        "status": "healthy",
        "service": "TaleemOS ERP & LMS API",
        "version": "1.0.0"
    })

urlpatterns = [
    # Root Health Check & Monitoring Ping Aliases
    path('health/', root_health_check, name='health_check'),
    path('ping/', root_health_check, name='ping'),
    path('api/health/', root_health_check, name='api_health'),
    path('api/v1/health/', root_health_check, name='api_v1_health'),

    # Domain-Driven Modular Endpoints (Rule 16: Progressive Modular Backend Architecture)
    path('api/v1/iam/', include('modules.iam.urls')),
    path('api/v1/academic/', include('modules.academic_structure.urls')),
    path('api/v1/students/', include('modules.student_management.urls')),
    path('api/v1/guardians/', include('modules.guardian_management.urls')),
    path('api/v1/staff/', include('modules.staff_management.urls')),
    path('api/v1/classroom/', include('modules.daily_classroom.urls')),
    path('api/v1/finance/', include('modules.finance.urls')),
    path('api/v1/helpdesk/', include('modules.helpdesk.urls')),
    path('api/v1/system-control/', include('modules.system_control.urls')),

    # OpenAPI 3.0 Documentation Endpoints
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/swagger/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/docs/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),

    # Control Panel & Feature Flagging Endpoints
    path('api/v1/section-control/evaluate/', EvaluatedConfigView.as_view(), name='section_control_evaluate'),
    path('api/v1/section-control/version/', SectionControlVersionView.as_view(), name='section_control_version'),
    path('api/v1/admin/section-control/tree/', ControlPanelSectionTreeView.as_view(), name='admin_section_control_tree'),
    path('api/v1/admin/section-control/update/', ControlPanelBatchUpdateView.as_view(), name='admin_section_control_update'),
    path('api/v1/admin/section-control/override/', ControlPanelBatchUpdateView.as_view(), name='admin_section_control_override'),
    path('api/v1/admin/section-control/reset-user-overrides/', ResetUserOverridesView.as_view(), name='admin_section_control_reset_user_overrides'),
    path('api/v1/admin/section-control/clear-overrides/', ClearSectionOverridesView.as_view(), name='admin_section_control_clear_overrides'),
    path('api/v1/control-panel/evaluated-config/', EvaluatedConfigView.as_view(), name='control_panel_evaluated_config'),
    path('api/v1/control-panel/rules/', ControlPanelRulesView.as_view(), name='control_panel_rules'),
    path('api/v1/control-panel/rules/batch-update/', ControlPanelBatchUpdateView.as_view(), name='control_panel_batch_update'),
    path('api/v1/control-panel/audit-logs/', ControlPanelAuditLogView.as_view(), name='control_panel_audit_logs'),

    # Enterprise APM System Diagnostics & Observability
    path('api/system/health/', SystemHealthDiagnosticsView.as_view(), name='system_health_diagnostics'),
    path('api/v1/system/health/', SystemHealthDiagnosticsView.as_view(), name='system_health_diagnostics_v1'),

    # Enterprise GDPR/SOC2 Self-Service Compliance & Data Export
    path('api/compliance/export/', EnterpriseComplianceDataExportView.as_view(), name='compliance_export'),
    path('api/v1/compliance/export/', EnterpriseComplianceDataExportView.as_view(), name='compliance_export_v1'),
    path('api/compliance/purge/', EnterpriseCompliancePurgeView.as_view(), name='compliance_purge'),
    path('api/v1/compliance/purge/', EnterpriseCompliancePurgeView.as_view(), name='compliance_purge_v1'),


    # Dynamic Role Management Endpoints
    path('api/v1/admin/roles/', UserRoleListCreateView.as_view(), name='admin_role_list_create'),
    path('api/v1/admin/roles/clone/', UserRoleCloneView.as_view(), name='admin_role_clone'),
    path('api/v1/admin/roles/set-google-default/', SetGoogleDefaultRoleAdminView.as_view(), name='admin_role_set_google_default'),
    path('api/v1/roles/', UserRoleListCreateView.as_view(), name='role_list_create'),
    path('roles/', UserRoleListCreateView.as_view(), name='role_list_create_legacy'),
    path('api/v1/roles/<int:pk>/', UserRoleDetailView.as_view(), name='role_detail'),
    path('roles/<int:pk>/', UserRoleDetailView.as_view(), name='role_detail_legacy'),
    path('api/v1/roles/<int:pk>/clone/', UserRoleCloneView.as_view(), name='role_clone'),
    path('roles/<int:pk>/clone/', UserRoleCloneView.as_view(), name='role_clone_legacy'),

    # Profile & Security Endpoints
    path('api/v1/user/profile/', UserProfileView.as_view(), name='user_profile'),
    path('api/v1/user/sessions/', UserSessionView.as_view(), name='user_sessions'),
    path('api/v1/user/sessions/<int:session_id>/', UserSessionView.as_view(), name='user_session_detail'),
    path('api/v1/user/sessions/logout-others/', LogoutAllOtherSessionsView.as_view(), name='user_sessions_logout_others'),
    path('api/v1/user/notification-preferences/', UserNotificationPreferenceView.as_view(), name='user_notification_preferences'),
    path('api/v1/user/2fa/toggle/', Toggle2FAView.as_view(), name='user_2fa_toggle'),
    path('api/v1/user/2fa/generate-backup-codes/', GenerateBackupCodesView.as_view(), name='user_2fa_backup_codes'),
    path('api/v1/user/deactivate/', DeactivateAccountView.as_view(), name='user_deactivate'),
    path('api/v1/user/delete/', DeleteAccountView.as_view(), name='user_delete'),


    # Finance & Accounts Specific Endpoints
    path('api/v1/finance/dashboard/kpis/', FinanceDashboardKpiView.as_view(), name='finance_kpis'),
    path('api/v1/finance/statements/<str:statement_type>/', FinancialStatementReportsView.as_view(), name='finance_statements'),
    path('api/v1/public/finance/verify-receipt/<str:receipt_number>/', PublicReceiptVerificationView.as_view(), name='public_receipt_verify'),
    path('public/finance/verify-receipt/<str:receipt_number>/', PublicReceiptVerificationView.as_view(), name='public_receipt_verify_legacy'),

    # Verification endpoint
    path('api/v1/hifz/verify-report/<str:report_id>/', VerifyReportView.as_view(), name='verify_report'),
    path('hifz/verify-report/<str:report_id>/', VerifyReportView.as_view(), name='verify_report_legacy'),

    # Architecture endpoints
    path('api/v1/auth/heartbeat/', HeartbeatView.as_view(), name='heartbeat'),
    path('auth/heartbeat/', HeartbeatView.as_view(), name='heartbeat_legacy'),
    path('api/v1/analytics/user-activity/', UserActivityAnalyticsView.as_view(), name='user_activity_analytics'),
    path('analytics/user-activity/', UserActivityAnalyticsView.as_view(), name='user_activity_analytics_legacy'),

    # IAM & Enterprise Authentication Endpoints
    path('api/v1/auth/google/', GoogleOAuthExchangeView.as_view(), name='auth_google'),
    path('auth/google/', GoogleOAuthExchangeView.as_view(), name='auth_google_legacy'),
    path('api/v1/auth/register/', RegisterView.as_view(), name='auth_register_v1'),
    path('api/v1/auth/verify-email/', VerifyEmailView.as_view(), name='auth_verify_email'),
    path('api/v1/auth/resend-verification/', ResendVerificationView.as_view(), name='auth_resend_verification'),
    path('api/v1/auth/request-email-change/', RequestEmailChangeView.as_view(), name='auth_request_email_change'),
    path('api/v1/auth/confirm-email-change/', ConfirmEmailChangeView.as_view(), name='auth_confirm_email_change'),
    path('api/v1/auth/send-verification-otp/', SendEmailVerificationCodeView.as_view(), name='auth_send_verification_otp'),
    path('api/v1/auth/verify-email-code/', VerifyEmailCodeView.as_view(), name='auth_verify_email_code'),
    path('api/v1/auth/password-reset/', PasswordResetRequestView.as_view(), name='auth_password_reset'),
    path('api/v1/auth/password-reset-confirm/', PasswordResetConfirmView.as_view(), name='auth_password_reset_confirm'),
    path('api/v1/auth/send-password-otp/', SendPasswordResetOtpView.as_view(), name='auth_send_password_otp'),
    path('api/v1/auth/verify-password-otp/', VerifyPasswordResetOtpView.as_view(), name='auth_verify_password_otp'),
    path('api/v1/auth/logout/', LogoutView.as_view(), name='auth_logout'),
    path('api/v1/auth/demo-login/', DemoLoginView.as_view(), name='auth_demo_login'),
    path('api/v1/auth/sessions/', UserSessionsView.as_view(), name='auth_sessions'),
    path('api/v1/auth/device-accounts/', DeviceAccountsView.as_view(), name='auth_device_accounts'),
    path('api/v1/auth/device-switch/', QuickSwitchAccountView.as_view(), name='auth_device_switch'),
    path('api/v1/auth/sessions/revoke/', RevokeSessionView.as_view(), name='auth_revoke_session'),
    path('api/v1/auth/sessions/revoke-all/', LogoutAllOtherSessionsView.as_view(), name='auth_revoke_all_sessions'),
    path('api/v1/auth/security-logs/', SecurityAuditLogView.as_view(), name='auth_security_logs_v1'),
    path('api/v1/auth/profile/', UserProfileView.as_view(), name='auth_profile_v1'),
    path('api/v1/auth/token/refresh/', TokenRefreshView.as_view(), name='token_refresh_v1'),

    # IAM & Security Suite Endpoints
    path('api/v1/invites/verify/', PublicInviteVerificationView.as_view(), name='invite_verify'),
    path('api/v1/invites/claim/', PublicInviteClaimView.as_view(), name='invite_claim'),
    path('api/v1/invites/demo-claim/', PublicGuestDemoClaimView.as_view(), name='invite_demo_claim'),
    path('api/v1/public/admission/verify/', PublicAdmissionVerifyView.as_view(), name='public_admission_verify'),
    path('api/v1/admissions/apply/', AuthenticatedOnlineAdmissionApplyView.as_view(), name='authenticated_admission_apply'),
    path('api/v1/admissions/upload-media/', AuthenticatedOnlineAdmissionMediaView.as_view(), name='authenticated_admission_upload_media'),
    path('api/v1/public/staff-onboard/verify/', PublicStaffOnboardingVerifyView.as_view(), name='public_staff_onboard_verify'),
    path('api/v1/staff-onboarding/apply/', StaffOnboardingApplyView.as_view(), name='staff_onboarding_apply'),
    path('api/v1/public/staff-onboard/apply/', StaffOnboardingApplyView.as_view(), name='public_staff_onboarding_apply'),
    path('api/v1/auth/accounts/verify-session/', VerifySessionView.as_view(), name='auth_verify_session'),
    path('api/v1/auth/qr/generate/', QRGenerateView.as_view(), name='auth_qr_generate'),
    path('api/v1/auth/qr/status/<uuid:ticket_id>/', QRStatusView.as_view(), name='auth_qr_status'),
    path('api/v1/auth/qr/authorize/', QRAuthorizeView.as_view(), name='auth_qr_authorize'),
    path('api/v1/auth/passkeys/', PasskeysListView.as_view(), name='auth_passkeys_list'),
    path('api/v1/auth/passkeys/<int:pk>/', PasskeyDeleteView.as_view(), name='auth_passkey_delete'),
    path('api/v1/auth/passkeys/register-options/', PasskeyRegisterOptionsView.as_view(), name='auth_passkey_register_options'),
    path('api/v1/auth/passkeys/register-verify/', PasskeyRegisterVerifyView.as_view(), name='auth_passkey_register_verify'),
    path('api/v1/auth/google/link/', GoogleLinkView.as_view(), name='auth_google_link'),
    path('api/v1/auth/google/unlink/', GoogleUnlinkView.as_view(), name='auth_google_unlink'),
    path('api/v1/auth/2fa/setup/', Setup2FAView.as_view(), name='auth_2fa_setup'),
    path('api/v1/auth/2fa/enable/', Enable2FAView.as_view(), name='auth_2fa_enable'),
    path('api/v1/auth/2fa/disable/', Disable2FAView.as_view(), name='auth_2fa_disable'),
    path('api/v1/auth/2fa/verify/', Verify2FAView.as_view(), name='auth_2fa_verify'),
    path('api/v1/auth/2fa/regenerate-backup-codes/', RegenerateBackupCodesView.as_view(), name='auth_2fa_regenerate_backup_codes'),
    path('api/v1/auth/2fa/backup-codes-status/', RegenerateBackupCodesView.as_view(), name='auth_2fa_backup_codes_status'),

    # Existing auth & activity endpoints
    path('token/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair_legacy'),
    path('api/v1/auth/token/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair_v1'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh_legacy'),
    path('register/', RegisterView.as_view(), name='auth_register'),
    path('api/register/', RegisterView.as_view(), name='auth_register_legacy'),
    path('change-password/', ChangePasswordView.as_view(), name='change_password'),
    path('api/change-password/', ChangePasswordView.as_view(), name='change_password_legacy'),
    path('api/v1/auth/change-password/', ChangePasswordView.as_view(), name='auth_change_password_v1'),
    path('activity/log-login/', LogLoginView.as_view(), name='activity_log_login'),
    path('api/activity/log-login/', LogLoginView.as_view(), name='activity_log_login_legacy'),
    path('activity/log-status/', LogActivityView.as_view(), name='activity_log_status'),
    path('api/activity/log-status/', LogActivityView.as_view(), name='activity_log_status_legacy'),
    path('activity/user-summary/', UserActivitySummaryView.as_view(), name='user_activity_summary'),

    # Universal Document Export Suite
    path('api/v1/export/vector-pdf/', VectorPDFExportAPIView.as_view(), name='export_vector_pdf_v1'),
    path('api/export/vector-pdf/', VectorPDFExportAPIView.as_view(), name='export_vector_pdf_legacy'),

    # Enterprise 3-Tier Full-System Backup & Disaster Recovery Endpoints
    path('api/v1/system/backup/status/', BackupStatusView.as_view(), name='backup_status'),
    path('api/v1/system/backup/history/', BackupHistoryListView.as_view(), name='backup_history'),
    path('api/v1/system/backup/download-full/', DownloadFullBackupView.as_view(), name='backup_download_full'),
    path('api/v1/system/backup/create/', CreateBackupArchiveView.as_view(), name='backup_create_archive'),
    path('api/v1/system/backup/download/<str:archive_name>/', DownloadNamedBackupView.as_view(), name='backup_download_named'),
    path('api/v1/system/backup/delete/', DeleteBackupArchiveView.as_view(), name='backup_delete_archive'),
    path('api/v1/system/backup/restore-named/', RestoreNamedBackupView.as_view(), name='backup_restore_named'),
    path('api/v1/system/backup/restore-full/', RestoreFullBackupView.as_view(), name='backup_restore_full'),
    path('api/v1/system/backup/feature-analytics/', FeatureAnalyticsView.as_view(), name='backup_feature_analytics'),
    path('api/v1/system/backup/archive-logs/', ArchiveActivityLogsView.as_view(), name='backup_archive_logs'),
    path('api/v1/system/backup/schedule-settings/', BackupScheduleSettingsView.as_view(), name='backup_schedule_settings'),
    path('api/v1/system/backup/test-cloud/', TestCloudStorageView.as_view(), name='backup_test_cloud'),
    path('api/v1/system/backup/institutions/', TenantInstitutionListView.as_view(), name='backup_institutions'),
    path('api/v1/system/backup/tenant-export/', TenantBackupExportView.as_view(), name='backup_tenant_export'),
    path('api/v1/system/backup/tenant-restore/', TenantBackupRestoreView.as_view(), name='backup_tenant_restore'),
    path('api/v1/system/replication/status/', ReplicationStatusView.as_view(), name='replication_status'),
    path('api/v1/system/replication/sync-now/', ReplicationSyncNowView.as_view(), name='replication_sync_now'),

    # Developer Tools Email Template Catalog, Preview & Test Mailer Endpoints
    path('api/v1/system/email-templates/', EmailTemplateCatalogView.as_view(), name='email_templates_catalog'),
    path('api/v1/system/email-templates/render/', EmailTemplateRenderView.as_view(), name='email_templates_render'),
    path('api/v1/system/email-templates/send-test/', EmailTemplateTestSendView.as_view(), name='email_templates_send_test'),

    # Enterprise Version Handshake & Release Gating Endpoints
    path('api/v1/system/version/', AppVersionCheckView.as_view(), name='system_version_check'),
    path('api/system/version/', AppVersionCheckView.as_view(), name='system_version_check_alias'),

    # Dashboard Widget Governance & Institutional Role Layout Config
    path('api/v1/dashboard/config/', DashboardWorkspaceConfigView.as_view(), name='dashboard_workspace_config_v1'),
    path('api/dashboard/config/', DashboardWorkspaceConfigView.as_view(), name='dashboard_workspace_config_alias'),

    path('api/v1/', include(router.urls)),
    path('api/', include(router.urls)),
    path('', include(router.urls)),
]