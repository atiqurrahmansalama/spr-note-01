"""
Services Layer Package
Encapsulates transactional business mutations, multi-tenant workflows, domain operations,
and backward-compatible legacy service functions.
"""

# 1. Modular Enterprise Domain Services
from .auth_service import (
    seed_system_roles_11_tier,
    create_security_session,
    build_user_role_payload,
    is_user_academy_admin,
    resolve_user_linked_students,
)
from .tenant_service import provision_new_institution, update_tenant_taxonomy, resolve_request_institution
from .student_service import register_student, promote_student_class
from .staff_service import onboard_staff_member, assign_teacher_periods, ensure_institution_staff_profile, sync_user_and_staff_roles
from .exam_service import calculate_exam_tabulation_stats
from .attendance_service import record_bulk_classroom_attendance
from .calendar_service import sync_weekly_holiday_calendar_event, sync_policy_from_weekly_holiday_event
from .qr_attendance_service import (
    generate_entity_qr_payload,
    parse_and_verify_qr_payload,
    process_qr_attendance_scan,
)
from .approval_engine import ApprovalService, BaseApprovalHandler, StaffOnboardingApprovalHandler

# 2. Re-export legacy core business services for 100% backward compatibility
from core.legacy_services import *  # noqa: F401, F403
