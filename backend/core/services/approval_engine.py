"""
Enterprise Unified Approval Workflow Engine
===========================================
Provides a pluggable, tenant-isolated, transactional engine for submitting,
reviewing, overriding, and provisioning requests across domains:
- STAFF_ONBOARDING
- STUDENT_ADMISSION
- STAFF_LEAVE
- FINANCE_REQUEST
"""

import json
import os
import secrets
import uuid
from abc import ABC, abstractmethod
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional, Type

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.db.models import Count, F, Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from core.models import (
    AcademicDepartment,
    AcademicInstitution,
    ApprovalActionLog,
    ApprovalRequest,
    GeneralStaffDetail,
    InAppNotification,
    StaffOnboardingToken,
    StaffProfile,
    TeacherDetail,
    TenantTaxonomySetting,
    UserRole,
)

User = get_user_model()


def normalize_approval_stages(raw_stages: Optional[Any]) -> List[Dict[str, Any]]:
    """
    Normalizes configured approval stages into an ordered 1-based list of stage definitions
    for storage on ApprovalRequest.approval_chain.
    """
    if not isinstance(raw_stages, list) or len(raw_stages) == 0:
        return [
            {
                "stage_order": 1,
                "title": "Administrative Review",
                "approver_type": "ROLE",
                "approver_role_id": "",
                "approver_role_name": "Administrator",
                "approver_user_id": None,
                "approver_user_name": "",
                "status": "PENDING",
                "reviewed_by_id": None,
                "reviewed_by_name": "",
                "reviewed_at": None,
                "remarks": "",
            }
        ]

    normalized: List[Dict[str, Any]] = []
    for idx, item in enumerate(raw_stages, start=1):
        if not isinstance(item, dict):
            continue
        has_staff = bool(item.get("approver_user_id"))
        raw_type = str(item.get("approver_type") or ("USER" if has_staff else "ROLE")).upper()
        approver_type = raw_type if raw_type in ("ROLE", "USER") else "USER"
        normalized.append(
            {
                "stage_order": idx,
                "title": str(item.get("title") or f"Stage {idx}").strip(),
                "approver_type": approver_type,
                "approver_role_id": str(item.get("approver_role_id") or "").strip(),
                "approver_role_name": str(item.get("approver_role_name") or "").strip(),
                "approver_user_id": item.get("approver_user_id") or None,
                "approver_user_name": str(item.get("approver_user_name") or "").strip(),
                "status": "PENDING",
                "reviewed_by_id": None,
                "reviewed_by_name": "",
                "reviewed_at": None,
                "remarks": "",
            }
        )
    return normalized or normalize_approval_stages(None)


def get_workflow_approval_config(
    institution: Optional[AcademicInstitution],
    taxonomy_key: str = "admission_settings",
) -> Dict[str, Any]:
    """
    Reads an institution's synchronized TenantTaxonomySetting record (e.g.
    admission_settings or staff_onboarding_settings) to determine whether
    multi-stage approval is active and which approver stages are configured.
    """
    if not institution:
        return {
            "approval_enabled": False,
            "require_quick_approval": False,
            "approval_stages": [],
        }

    setting = TenantTaxonomySetting.objects.filter(
        institution=institution,
        taxonomy_key=taxonomy_key,
    ).first()

    data = setting.data if setting and isinstance(setting.data, dict) else {}
    approval_enabled = bool(
        data.get("approval_enabled")
        or data.get("require_admission_approval")
        or data.get("require_staff_approval")
    )
    require_quick_approval = bool(data.get("require_quick_approval", False))
    raw_stages = data.get("approval_stages")
    stages = normalize_approval_stages(raw_stages) if approval_enabled else []
    return {
        "approval_enabled": approval_enabled,
        "require_quick_approval": require_quick_approval,
        "approval_stages": stages,
    }


def get_admission_approval_config(institution: Optional[AcademicInstitution]) -> Dict[str, Any]:
    """Reads student admission approval workflow settings for the institution."""
    return get_workflow_approval_config(institution, "admission_settings")


def get_staff_approval_config(institution: Optional[AcademicInstitution]) -> Dict[str, Any]:
    """Reads staff onboarding approval workflow settings for the institution."""
    return get_workflow_approval_config(institution, "staff_onboarding_settings")


def resolve_stage_approver_users(
    institution: AcademicInstitution,
    stage: Optional[Dict[str, Any]],
) -> List[Any]:
    """Resolves active institutional User recipients matching a stage's target approver."""
    if not stage:
        return []

    approver_type = str(stage.get("approver_type") or "ROLE").upper()
    if approver_type == "USER" and stage.get("approver_user_id"):
        return list(
            User.objects.filter(
                id=stage["approver_user_id"],
                is_active=True,
            )
        )

    role_id = str(stage.get("approver_role_id") or "").strip()
    role_name = str(stage.get("approver_role_name") or "").strip()
    base_qs = User.objects.filter(institution=institution, is_active=True)

    if role_id:
        matched = list(
            base_qs.filter(
                Q(role_id=role_id)
                | Q(user_type__iexact=role_id)
                | Q(role__code__iexact=role_id)
            ).distinct()
        )
        if matched:
            return matched

    if role_name:
        matched = list(
            base_qs.filter(
                Q(role__name__iexact=role_name) | Q(user_type__iexact=role_name)
            ).distinct()
        )
        if matched:
            return matched

    # Fallback: notify active admins in this institution
    return list(
        base_qs.filter(Q(is_superuser=True) | Q(is_staff=True)).distinct()[:10]
    )


def is_user_authorized_for_stage(
    user: Any,
    institution: AcademicInstitution,
    stage: Optional[Dict[str, Any]],
) -> bool:
    """Checks whether a reviewer is permitted to act on the active approval stage."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if getattr(user, "is_superuser", False) or str(getattr(user, "user_type", "")).upper() == "SUPER_ADMIN":
        return True
    if not stage:
        return True

    approver_type = str(stage.get("approver_type") or "ROLE").upper()
    if approver_type == "USER" and stage.get("approver_user_id"):
        return str(user.id) == str(stage["approver_user_id"])

    role_id = str(stage.get("approver_role_id") or "").strip()
    role_name = str(stage.get("approver_role_name") or "").strip()
    if not role_id and not role_name:
        return True

    user_role_id = str(getattr(user, "role_id", "") or "")
    user_type = str(getattr(user, "user_type", "") or "").lower()
    user_role_code = str(getattr(getattr(user, "role", None), "code", "") or "").lower()
    user_role_name = str(getattr(getattr(user, "role", None), "name", "") or "").lower()

    if role_id and (
        user_role_id == role_id
        or user_type == role_id.lower()
        or user_role_code == role_id.lower()
    ):
        return True
    if role_name and (user_role_name == role_name.lower() or user_type == role_name.lower()):
        return True
    return False


def notify_stage_approvers(req: ApprovalRequest, stage: Optional[Dict[str, Any]]) -> None:
    """Dispatches In-App notifications to reviewers assigned to the current active stage."""
    if not stage:
        return
    try:
        recipients = resolve_stage_approver_users(req.institution, stage)
        if not recipients:
            return
        stage_order = stage.get("stage_order") or req.current_stage
        stage_title = stage.get("title") or f"Stage {stage_order}"
        title = f"Approval Needed ({stage_title}): {req.applicant_name or req.tracking_code}"
        message = (
            f"{req.get_domain_display()} request {req.tracking_code} for "
            f"{req.applicant_name or 'Applicant'} is awaiting your review at Stage "
            f"{stage_order} of {req.total_stages}."
        )
        action_url = f"/approvals?drawer=approval-review&id={req.id}"
        notifications = [
            InAppNotification(
                institution=req.institution,
                recipient=recipient,
                title=title[:200],
                message=message,
                notification_type="INFO",
                action_url=action_url[:255],
            )
            for recipient in recipients
        ]
        InAppNotification.objects.bulk_create(notifications)
    except Exception:
        pass


class BaseApprovalHandler(ABC):
    """Abstract domain adapter interface registered with ApprovalService."""

    domain: str = ""
    target_model: str = ""

    @abstractmethod
    def validate_submission(
        self,
        institution: AcademicInstitution,
        payload: Dict[str, Any],
        token_obj: Optional[Any] = None,
        exclude_request_id: Optional[Any] = None,
    ) -> None:
        """Raise ValidationError if payload violates domain rules or creates duplicates."""

    @abstractmethod
    def build_summary_meta(self, payload: Dict[str, Any], token_obj: Optional[Any] = None) -> Dict[str, Any]:
        """Return lightweight display dictionary for table rows and review cards."""

    @abstractmethod
    def on_approve(
        self,
        approval_request: ApprovalRequest,
        reviewer: Any,
        overrides: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Atomically provision or mutate domain records upon approval."""

    def on_reject(
        self,
        approval_request: ApprovalRequest,
        reviewer: Any,
        reason: str = "",
    ) -> None:
        """Optional hook for cleanup or notifications when a request is rejected."""
        return None


class StaffOnboardingApprovalHandler(BaseApprovalHandler):
    """
    Domain handler for Staff & Faculty Onboarding.
    Provisions User, Employee ID, StaffProfile, and role-specific Teacher/General detail.
    """

    domain = "STAFF_ONBOARDING"
    target_model = "StaffProfile"

    def validate_submission(
        self,
        institution: AcademicInstitution,
        payload: Dict[str, Any],
        token_obj: Optional[StaffOnboardingToken] = None,
        exclude_request_id: Optional[Any] = None,
    ) -> None:
        email = str(payload.get("email") or "").strip()
        phone = str(payload.get("phone_number") or "").strip()

        if not email and not phone and not payload.get("user_id"):
            raise ValidationError({"error": "Either email, phone number, or user account is required."})

        validation_errors: Dict[str, str] = {}

        # 1. Check duplicate against existing active StaffProfile records strictly within THIS institution
        # Duplicate check is strictly driven by phone_number and email (never leaks employee IDs or other institutions)
        if phone:
            phone_user = User.objects.filter(phone_number=phone).first()
            if phone_user:
                sp_phone = (
                    StaffProfile.objects.filter(user=phone_user, institution=institution, is_deleted=False)
                    .first()
                )
                if sp_phone:
                    validation_errors["phone_number"] = (
                        "This mobile number is already registered for an active staff member in this institution."
                    )

        if email:
            email_user = User.objects.filter(email__iexact=email).first()
            if email_user:
                sp_email = (
                    StaffProfile.objects.filter(user=email_user, institution=institution, is_deleted=False)
                    .first()
                )
                if sp_email:
                    validation_errors["email"] = (
                        "This email address is already registered for an active staff member in this institution."
                    )

        # 2. Check duplicate against active pending onboarding requests in THIS institution
        if phone and "phone_number" not in validation_errors:
            pending_phone_qs = ApprovalRequest.objects.filter(
                institution=institution,
                domain="STAFF_ONBOARDING",
                status__in=["PENDING", "IN_REVIEW"],
                phone_number=phone,
            )
            if exclude_request_id:
                pending_phone_qs = pending_phone_qs.exclude(pk=exclude_request_id)
            if pending_phone_qs.exists():
                validation_errors["phone_number"] = (
                    "An onboarding application with this mobile number is already pending administrative review."
                )

        if email and "email" not in validation_errors:
            pending_email_qs = ApprovalRequest.objects.filter(
                institution=institution,
                domain="STAFF_ONBOARDING",
                status__in=["PENDING", "IN_REVIEW"],
                email__iexact=email,
            )
            if exclude_request_id:
                pending_email_qs = pending_email_qs.exclude(pk=exclude_request_id)
            if pending_email_qs.exists():
                validation_errors["email"] = (
                    "An onboarding application with this email address is already pending administrative review."
                )

        if validation_errors:
            raise ValidationError(validation_errors)

        if token_obj:
            permitted_designations = list(token_obj.allowed_designations or [])
            if not permitted_designations and token_obj.designation:
                permitted_designations = [token_obj.designation]

            submitted_designation = str(payload.get("designation") or "").strip()
            if permitted_designations:
                permitted_lower = {str(d).strip().lower() for d in permitted_designations if d}
                if not submitted_designation or submitted_designation in ('Faculty Member', 'Staff'):
                    payload["designation"] = permitted_designations[0]
                elif submitted_designation.lower() not in permitted_lower:
                    raise ValidationError(
                        {"designation": "Selected designation is not permitted for this onboarding link."}
                    )
            elif not submitted_designation:
                payload["designation"] = token_obj.designation or "Faculty Member"

    def build_summary_meta(self, payload: Dict[str, Any], token_obj: Optional[Any] = None) -> Dict[str, Any]:
        return {
            "designation": payload.get("designation") or (token_obj.designation if token_obj else ""),
            "staff_type": payload.get("staff_type") or (token_obj.staff_type if token_obj else "TEACHING"),
            "joining_date": payload.get("joining_date") or "",
            "department_id": payload.get("department") or "",
            "photo_url": payload.get("photo_url") or "",
            "name_i18n": payload.get("name_i18n") or {},
        }

    def on_approve(
        self,
        approval_request: ApprovalRequest,
        reviewer: Any,
        overrides: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        from core.services import StaffOnboardingService

        data = {**(approval_request.payload or {}), **(overrides or {})}
        institution = approval_request.institution

        token_obj = None
        if approval_request.source_token_type == "StaffOnboardingToken" and approval_request.source_token_id:
            token_obj = StaffOnboardingToken.objects.filter(id=approval_request.source_token_id).first()

        dept = None
        dept_id = data.get("department") or (
            str(token_obj.department.id) if token_obj and token_obj.department else None
        )
        if dept_id:
            dept = AcademicDepartment.objects.filter(id=dept_id, institution=institution).first()

        # 1. Resolve or Create User
        user = None
        email = str(data.get("email") or "").strip()
        phone = str(data.get("phone_number") or "").strip() or f"staff_{uuid.uuid4().hex[:8]}"

        if data.get("user_id"):
            matched_user = User.objects.filter(id=data["user_id"]).first()
            if matched_user:
                u_phone = (matched_user.phone_number or "").strip()
                u_email = (matched_user.email or "").strip().lower()
                submitted_raw_phone = str(data.get("phone_number") or "").strip()
                phone_matches = bool(submitted_raw_phone and u_phone == submitted_raw_phone)
                email_matches = bool(email and u_email == email.lower())
                if phone_matches or email_matches or (not submitted_raw_phone and not email):
                    user = matched_user
        elif approval_request.submitted_by and approval_request.source_mode == "PUBLIC_PORTAL":
            # Only bind submitted_by if it wasn't an admin submitting on behalf of someone else
            candidate_email = str(data.get("email") or "").strip().lower()
            submitter_email = str(getattr(approval_request.submitted_by, "email", "") or "").strip().lower()
            if candidate_email and submitter_email and candidate_email == submitter_email:
                user = approval_request.submitted_by

        if not user:
            user = User.objects.filter(
                Q(phone_number=phone) | (Q(email__iexact=email) & ~Q(email=""))
            ).first()

        if not user:
            temp_pwd = secrets.token_urlsafe(8)
            full_name = str(data.get("name", "") or "").strip()
            name_parts = full_name.split(None, 1) if full_name else []
            user = User.objects.create_user(
                phone_number=phone,
                password=temp_pwd,
                name=full_name,
                first_name=name_parts[0] if len(name_parts) > 0 else "",
                last_name=name_parts[1] if len(name_parts) > 1 else "",
                name_bn=data.get("bangla_name", "") or None,
                email=email,
                institution=institution,
                user_type="TEACHER" if data.get("staff_type") == "TEACHING" else "STAFF",
                is_staff=True,
            )

        existing_sp = (
            StaffProfile.objects.filter(user=user, institution=institution, is_deleted=False)
            .first()
        )
        if existing_sp:
            err_map: Dict[str, str] = {}
            if str(data.get("phone_number") or "").strip():
                err_map["phone_number"] = (
                    "This mobile number is already registered for an active staff member in this institution."
                )
            if email:
                err_map["email"] = (
                    "This email address is already registered for an active staff member in this institution."
                )
            if not err_map:
                err_map["error"] = "An active staff profile already exists for this user in this institution."
            raise ValidationError(err_map)

        staff_type = data.get("staff_type") or (token_obj.staff_type if token_obj else "TEACHING")

        # Sync user attributes safely (updated name always takes precedence)
        user_update_fields = []
        submitted_name = str(data.get("name") or "").strip()
        submitted_name_bn = str(data.get("bangla_name") or "").strip()
        submitted_phone = str(data.get("phone_number") or "").strip()
        submitted_email = str(data.get("email") or "").strip()
        submitted_photo = str(data.get("photo_url") or "").strip()

        if not user.institution_id and institution:
            user.institution = institution
            user_update_fields.append("institution")

        if submitted_name and user.name != submitted_name:
            user.name = submitted_name
            user_update_fields.append("name")
            parts = submitted_name.split(None, 1)
            user.first_name = parts[0]
            user_update_fields.append("first_name")
            user.last_name = parts[1] if len(parts) > 1 else ""
            user_update_fields.append("last_name")

        if submitted_name_bn and user.name_bn != submitted_name_bn:
            user.name_bn = submitted_name_bn
            user_update_fields.append("name_bn")

        current_phone = (user.phone_number or "").strip()
        if submitted_phone and (
            not current_phone or current_phone.startswith("g_") or current_phone.startswith("user_")
        ):
            if not User.objects.filter(phone_number=submitted_phone).exclude(pk=user.pk).exists():
                user.phone_number = submitted_phone
                user_update_fields.append("phone_number")

        if submitted_email and not (user.email or "").strip():
            if not User.objects.filter(email__iexact=submitted_email).exclude(pk=user.pk).exists():
                user.email = submitted_email
                user_update_fields.append("email")

        if submitted_photo and (
            submitted_photo.startswith(("http://", "https://", "data:image/"))
        ) and not (user.avatar_url or "").strip():
            user.avatar_url = submitted_photo
            user_update_fields.append("avatar_url")

        protected_roles = {"SUPER_ADMIN", "ADMIN", "PRINCIPAL", "DIRECTOR", "HEADMASTER"}
        current_role_code = (getattr(getattr(user, "role", None), "code", "") or "").strip().upper()
        current_user_type = (user.user_type or "").strip().upper()
        if (
            not user.is_superuser
            and current_role_code not in protected_roles
            and current_user_type not in protected_roles
            and current_user_type in ("", "GUARDIAN", "USER", "STUDENT")
        ):
            target_role_code = "TEACHER" if staff_type == "TEACHING" else "STAFF"
            target_role_name = "Teacher" if staff_type == "TEACHING" else "Staff"
            target_role, _ = UserRole.objects.get_or_create(
                code=target_role_code,
                defaults={"name": target_role_name, "is_system_role": False},
            )
            user.user_type = target_role_code
            user.role = target_role
            user.is_staff = True
            user_update_fields.extend(["user_type", "role", "is_staff"])

        if user_update_fields:
            user.save(update_fields=list(dict.fromkeys(user_update_fields)))

        emp_id = StaffOnboardingService.generate_employee_id(institution, staff_type)

        base_salary_raw = data.get("base_salary")
        try:
            base_salary = Decimal(str(base_salary_raw)) if base_salary_raw not in (None, "") else Decimal("0.00")
        except Exception:
            base_salary = Decimal("0.00")

        staff_profile = StaffProfile.objects.create(
            user=user,
            institution=institution,
            employee_id=emp_id,
            staff_type=staff_type,
            designation=data.get("designation") or (token_obj.designation if token_obj else "Faculty Member"),
            rank_order=(
                data.get("rank_order", 99)
                if data.get("rank_order") is not None
                else (token_obj.rank_order if token_obj else 99)
            ),
            department=dept,
            employment_status=data.get("employment_status", "PERMANENT"),
            joining_date=data.get("joining_date") or timezone.localdate(),
            nid_no=data.get("nid_no", ""),
            blood_group=data.get("blood_group", ""),
            marital_status=data.get("marital_status", ""),
            nationality=data.get("nationality", ""),
            emergency_contact_name=str(data.get("emergency_contact_name") or "").strip()[:150],
            emergency_contact=data.get("emergency_contact", ""),
            emergency_contact_relation=str(data.get("emergency_contact_relation") or "").strip()[:64],
            address=data.get("address", ""),
            division=data.get("division", ""),
            district=data.get("district", ""),
            upazila_thana=data.get("upazila_thana", ""),
            postal_code=data.get("postal_code", ""),
            salary_type=data.get("salary_type", "MONTHLY_FIXED"),
            base_salary=base_salary,
            bank_name=data.get("bank_name", ""),
            bank_account_no=data.get("bank_account_no", ""),
            mobile_banking_no=data.get("mobile_banking_no", ""),
            is_active=True,
        )

        salary_items = data.get("salary_structure_items") or []
        if salary_items:
            try:
                from core.services.finance_service import FinancePayrollService
                FinancePayrollService.sync_staff_salary_structure(
                    staff=staff_profile,
                    institution=institution,
                    salary_structure_items=salary_items,
                )
            except Exception:
                pass

        if staff_type == "TEACHING":
            TeacherDetail.objects.create(
                staff=staff_profile,
                highest_degree=data.get("highest_degree", ""),
                specialization=data.get("specialization", ""),
                max_daily_periods=data.get("max_daily_periods", 4),
            )
        else:
            raw_shift = str(data.get("shift_type") or "MORNING").strip().upper()
            valid_shifts = {"MORNING", "EVENING", "NIGHT", "ROTATIONAL"}
            GeneralStaffDetail.objects.create(
                staff=staff_profile,
                assigned_zone=data.get("division", "") or "Campus Main",
                shift_type=raw_shift if raw_shift in valid_shifts else "MORNING",
            )

        if token_obj:
            token_obj.applied_count = F("applied_count") + 1
            token_obj.save(update_fields=["applied_count", "updated_at"])

        submitted_name = (
            str(data.get("name") or "").strip()
            or str(data.get("name_en") or "").strip()
            or str(getattr(user, "name", "") or "").strip()
        )
        submitted_name_bn = (
            str(data.get("bangla_name") or "").strip()
            or str(getattr(user, "name_bn", "") or "").strip()
        )

        return {
            "target_model": "StaffProfile",
            "target_object_id": str(staff_profile.id),
            "employee_id": emp_id,
            "staff": {
                "id": str(staff_profile.id),
                "employee_id": emp_id,
                "tracking_code": approval_request.tracking_code,
                "name": submitted_name,
                "bangla_name": submitted_name_bn,
                "name_i18n": data.get("name_i18n", {}),
                "designation": staff_profile.designation,
                "rank_order": staff_profile.rank_order,
                "staff_type": staff_profile.staff_type,
                "institution_name": institution.name,
                "department_name": dept.name if dept else None,
                "joining_date": str(staff_profile.joining_date),
                "user_id": str(user.id) if user else None,
                "is_pending_review": False,
            },
        }


class StudentAdmissionApprovalHandler(BaseApprovalHandler):
    """
    Domain adapter for Student Admission & Enrollment.
    Validates admission submission, creates summary meta, and upon approval provisions
    Student, Address, and StudentGuardian records.
    """

    domain = "STUDENT_ADMISSION"
    target_model = "Student"

    def validate_submission(
        self,
        institution: AcademicInstitution,
        payload: Dict[str, Any],
        token_obj: Optional[Any] = None,
        exclude_request_id: Optional[Any] = None,
    ) -> None:
        from core.i18n_utils import extract_primary_i18n_text

        name = str(
            payload.get("name")
            or payload.get("name_en")
            or extract_primary_i18n_text(payload.get("name_i18n"))
            or ""
        ).strip()
        if not name:
            raise ValidationError({"name": "Student name is required for admission."})

    def build_summary_meta(self, payload: Dict[str, Any], token_obj: Optional[Any] = None) -> Dict[str, Any]:
        from core.i18n_utils import clean_i18n_dict, extract_primary_i18n_text

        name_i18n = clean_i18n_dict(payload.get("name_i18n"))
        return {
            "applicant_name": payload.get("name") or payload.get("name_en") or extract_primary_i18n_text(name_i18n) or "Unnamed Student",
            "name_i18n": name_i18n,
            "bangla_name": payload.get("bangla_name", "") or name_i18n.get("bn", ""),
            "student_id_card_number": str(payload.get("student_id_card_number") or "").strip(),
            "gender": payload.get("gender", "MALE"),
            "blood_group": payload.get("blood_group", ""),
            "target_class": payload.get("class_name") or payload.get("target_class_name") or "General",
            "target_group": payload.get("group_name") or payload.get("target_group_name") or "",
            "session_year": payload.get("session_year") or (token_obj.session_year if token_obj else ""),
            "guardian_name": payload.get("primary_guardian_name") or payload.get("father_name") or "",
            "guardian_phone": payload.get("primary_guardian_phone") or payload.get("guardian_phone") or payload.get("father_phone") or "",
            "guardian_email": payload.get("primary_guardian_email") or "",
            "student_email": payload.get("email") or "",
            "admission_mode": payload.get("admission_mode", "ONLINE"),
        }

    def on_approve(
        self,
        approval_request: ApprovalRequest,
        reviewer: Any,
        overrides: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        from core.models import (
            Student,
            Address,
            StudentGuardian,
            StudentAcademicDetail,
            StudentDocument,
            GuardianProfile,
        )
        from core.i18n_utils import clean_i18n_dict, extract_primary_i18n_text

        data = {**approval_request.payload, **(overrides or {})}
        inst = approval_request.institution

        # Address handling (supports both flat *_data and nested portal keys)
        present_address_data = data.get("present_address_data") or data.get("present_address") or {}
        permanent_address_data = data.get("permanent_address_data") or data.get("permanent_address") or {}
        present_street_i18n = clean_i18n_dict(present_address_data.get("street_address_i18n"))
        perm_street_i18n = clean_i18n_dict(permanent_address_data.get("street_address_i18n"))

        present_addr = None
        if present_address_data and any(present_address_data.values()):
            present_addr = Address.objects.create(
                address_type="PRESENT",
                street_address=present_address_data.get("street_address", "") or extract_primary_i18n_text(present_street_i18n),
                street_address_i18n=present_street_i18n,
                post_office=present_address_data.get("post_office", ""),
                post_code=present_address_data.get("post_code") or present_address_data.get("postal_code", ""),
                thana_or_upazila=present_address_data.get("thana_or_upazila", ""),
                district=present_address_data.get("district", ""),
                division=present_address_data.get("division", ""),
                latitude=present_address_data.get("latitude"),
                longitude=present_address_data.get("longitude"),
                map_place_id=present_address_data.get("map_place_id", ""),
                created_by=reviewer or approval_request.submitted_by,
            )

        perm_addr = None
        if permanent_address_data and any(permanent_address_data.values()):
            perm_addr = Address.objects.create(
                address_type="PERMANENT",
                street_address=(
                    permanent_address_data.get("perm_street")
                    or permanent_address_data.get("street_address", "")
                    or extract_primary_i18n_text(perm_street_i18n)
                ),
                street_address_i18n=perm_street_i18n,
                post_office=permanent_address_data.get("perm_post_office") or permanent_address_data.get("post_office", ""),
                post_code=permanent_address_data.get("perm_post_code") or permanent_address_data.get("post_code") or permanent_address_data.get("postal_code", ""),
                thana_or_upazila=permanent_address_data.get("perm_thana") or permanent_address_data.get("thana_or_upazila", ""),
                district=permanent_address_data.get("perm_district") or permanent_address_data.get("district", ""),
                division=permanent_address_data.get("perm_division") or permanent_address_data.get("division", ""),
                latitude=permanent_address_data.get("latitude"),
                longitude=permanent_address_data.get("longitude"),
                map_place_id=permanent_address_data.get("map_place_id", ""),
                created_by=reviewer or approval_request.submitted_by,
            )

        student_name_i18n = clean_i18n_dict(data.get("name_i18n"))
        student_name = (
            data.get("name")
            or data.get("name_en")
            or extract_primary_i18n_text(student_name_i18n)
            or ""
        ).strip()
        bangla_name = (data.get("bangla_name", "") or student_name_i18n.get("bn", "")).strip()
        student_class_id = data.get("student_class_id") or data.get("target_class_id") or data.get("student_class")
        student_group_id = data.get("student_group_id") or data.get("target_group_id") or data.get("student_group")
        section_id = data.get("section_id") or data.get("student_section_id") or data.get("section") or data.get("student_section")
        branch_id = data.get("branch_id") or data.get("branch")

        student_kwargs: Dict[str, Any] = {
            "institution": inst,
            "name": student_name,
            "name_en": student_name,
            "bangla_name": bangla_name,
            "name_i18n": student_name_i18n,
            "email": str(data.get("email") or data.get("student_email") or "").strip().lower() or None,
            "student_id_card_number": str(data.get("student_id_card_number") or "").strip() or None,
            "gender": data.get("gender", "MALE"),
            "dob": data.get("dob") or None,
            "blood_group": data.get("blood_group") or None,
            "birth_certificate_no": data.get("birth_certificate_no", ""),
            "nid_no": data.get("nid_no", ""),
            "student_class_id": student_class_id or None,
            "student_group_id": student_group_id or None,
            "section_id": section_id or None,
            "branch_id": branch_id or None,
            "target_status": data.get("target_status", "NON_RESIDENTIAL"),
            "education_status": data.get("education_status") or data.get("class_name") or data.get("target_class_name") or "",
            "group_name": data.get("group_name") or data.get("target_group_name") or "",
            "present_address": present_addr,
            "permanent_address": perm_addr,
            "admission_date": approval_request.effective_date or timezone.now().date(),
            "admission_mode": data.get("admission_mode", "FULL"),
            "status": "Active",
            "created_by": reviewer or approval_request.submitted_by,
        }
        if data.get("roll_number"):
            try:
                student_kwargs["roll_number"] = int(data["roll_number"])
            except (TypeError, ValueError):
                pass

        student = Student.objects.create(**student_kwargs)

        # Sync per-student monthly fee plan committed during admission
        fee_plan_items = data.get("fee_plan_items") or (data.get("fee_plan_data") or {}).get("items") or []
        if fee_plan_items:
            try:
                from core.services.finance_service import FinanceBillingService
                FinanceBillingService.sync_student_fee_plan(
                    student=student,
                    institution=inst,
                    fee_plan_items=fee_plan_items,
                    session_year=(data.get("academic_data") or {}).get("session_year") or data.get("session_year") or "",
                    effective_from=student.admission_date,
                    notes=data.get("fee_plan_notes") or (data.get("fee_plan_data") or {}).get("notes") or "",
                    created_by=reviewer or approval_request.submitted_by,
                )
            except Exception:
                pass

        # Create Academic Detail if provided
        academic_data = data.get("academic_data") or data.get("academic") or {}
        if academic_data or data.get("session_year"):
            StudentAcademicDetail.objects.create(
                student=student,
                session_year=academic_data.get("session_year") or data.get("session_year") or "",
                previous_school_name=academic_data.get("previous_school_name", ""),
                previous_school_name_i18n=clean_i18n_dict(academic_data.get("previous_school_name_i18n")),
                previous_school_address=academic_data.get("previous_school_address", ""),
                previous_school_address_i18n=clean_i18n_dict(academic_data.get("previous_school_address_i18n")),
                previous_class=academic_data.get("previous_class", ""),
                previous_class_i18n=clean_i18n_dict(academic_data.get("previous_class_i18n")),
                previous_roll_number=academic_data.get("previous_roll_number", ""),
                previous_passing_year=academic_data.get("previous_passing_year", ""),
                previous_grade=academic_data.get("previous_grade", ""),
                previous_average=academic_data.get("previous_average", ""),
                previous_study_details=academic_data.get("previous_study_details", ""),
                previous_study_details_i18n=clean_i18n_dict(academic_data.get("previous_study_details_i18n")),
                tc_number=academic_data.get("tc_number", ""),
                created_by=reviewer or approval_request.submitted_by,
            )

        # Create Guardian
        guardian_data = data.get("guardian_data") or data.get("guardian") or data
        StudentGuardian.objects.create(
            student=student,
            father_name=guardian_data.get("father_name", ""),
            father_name_i18n=clean_i18n_dict(guardian_data.get("father_name_i18n")),
            father_phone=guardian_data.get("father_phone", ""),
            father_occupation=guardian_data.get("father_occupation", ""),
            father_occupation_i18n=clean_i18n_dict(guardian_data.get("father_occupation_i18n")),
            mother_name=guardian_data.get("mother_name", ""),
            mother_name_i18n=clean_i18n_dict(guardian_data.get("mother_name_i18n")),
            mother_phone=guardian_data.get("mother_phone", ""),
            mother_occupation=guardian_data.get("mother_occupation", ""),
            mother_occupation_i18n=clean_i18n_dict(guardian_data.get("mother_occupation_i18n")),
            primary_guardian_name=guardian_data.get("primary_guardian_name", "") or guardian_data.get("father_name", ""),
            primary_guardian_name_i18n=clean_i18n_dict(guardian_data.get("primary_guardian_name_i18n")) or clean_i18n_dict(guardian_data.get("father_name_i18n")),
            primary_guardian_phone=guardian_data.get("primary_guardian_phone") or guardian_data.get("guardian_phone", "") or guardian_data.get("father_phone", ""),
            primary_guardian_email=str(
                guardian_data.get("primary_guardian_email")
                or guardian_data.get("guardian_email")
                or data.get("primary_guardian_email")
                or ""
            ).strip().lower() or None,
            guardian_relation=guardian_data.get("guardian_relation", "Father") or "Father",
            guardian_relation_i18n=clean_i18n_dict(guardian_data.get("guardian_relation_i18n")),
            guardian_nid=guardian_data.get("guardian_nid", ""),
            emergency_contact_phone=guardian_data.get("emergency_contact_phone", "") or guardian_data.get("guardian_phone", ""),
            created_by=reviewer or approval_request.submitted_by,
        )

        # Provision pre-approval attachments (student photo & credentials)
        doc_creator = reviewer or approval_request.submitted_by
        for att in approval_request.attachments.all():
            if not att.file:
                continue
            try:
                att.file.open("rb")
                file_bytes = att.file.read()
                att.file.close()
                filename = os.path.basename(att.file.name) or f"attachment-{att.id}"
                if att.attachment_kind == "PHOTO":
                    student.photo.save(filename, ContentFile(file_bytes), save=True)
                else:
                    doc_obj = StudentDocument(
                        student=student,
                        doc_type=(att.doc_type or "OTHER")[:30],
                        title=att.title or att.doc_type or filename,
                        created_by=doc_creator,
                    )
                    doc_obj.file.save(filename, ContentFile(file_bytes), save=True)
            except Exception:
                pass

        # Link submitting guardian user if non-staff AND auto-provision Student + Guardian accounts
        submitter = approval_request.submitted_by
        if submitter and not getattr(submitter, "is_staff", False):
            try:
                if hasattr(submitter, "guardian_profile"):
                    submitter.guardian_profile.students.add(student)
                else:
                    gp, _ = GuardianProfile.objects.get_or_create(
                        user=submitter,
                        defaults={"name_en": guardian_data.get("primary_guardian_name") or submitter.name or submitter.phone_number or "Guardian"},
                    )
                    gp.students.add(student)
            except Exception:
                pass

        provisioned_accounts = None
        try:
            from core.services.student_service import provision_admission_user_accounts
            provisioned_accounts = provision_admission_user_accounts(
                student=student,
                institution=inst,
                student_email=student.email,
                guardian_email=(
                    guardian_data.get("primary_guardian_email")
                    or guardian_data.get("guardian_email")
                    or data.get("primary_guardian_email")
                ),
                guardian_name=guardian_data.get("primary_guardian_name") or guardian_data.get("father_name"),
                guardian_phone=guardian_data.get("primary_guardian_phone") or guardian_data.get("guardian_phone") or guardian_data.get("father_phone"),
                performed_by=reviewer or approval_request.submitted_by,
                include_guardian_account=(
                    str(student.admission_mode or "").upper() != "QUICK"
                    and str(approval_request.form_mode or "").upper() != "QUICK"
                ),
            )
        except Exception:
            pass

        try:
            from core.notifications import notify_new_admission
            notify_new_admission(student)
        except Exception:
            pass

        return {
            "target_model": "Student",
            "target_object_id": str(student.id),
            "summary": {
                "student_id": student.id,
                "uniq_id": student.uniq_id,
                "name": student.name_en or student.name,
                "bangla_name": student.bangla_name,
                "status": student.status,
                "admission_date": str(student.admission_date),
                "provisioned_accounts": provisioned_accounts,
            },
        }


class ApprovalService:
    """Central Orchestrator for Domain-Agnostic Approval Workflows."""

    _handlers: Dict[str, Type[BaseApprovalHandler]] = {
        "STAFF_ONBOARDING": StaffOnboardingApprovalHandler,
        "STUDENT_ADMISSION": StudentAdmissionApprovalHandler,
    }

    @classmethod
    def register_handler(cls, domain: str, handler_cls: Type[BaseApprovalHandler]) -> None:
        cls._handlers[domain] = handler_cls

    @classmethod
    def get_handler(cls, domain: str) -> BaseApprovalHandler:
        handler_cls = cls._handlers.get(domain)
        if not handler_cls:
            raise ValidationError({"domain": f"No approval handler registered for domain '{domain}'."})
        return handler_cls()

    @classmethod
    def _generate_tracking_code(cls, domain: str) -> str:
        year = timezone.now().year
        prefix_map = {
            "STAFF_ONBOARDING": "STF",
            "STUDENT_ADMISSION": "STD",
            "STAFF_LEAVE": "LVE",
            "FINANCE_REQUEST": "FIN",
        }
        code_prefix = prefix_map.get(domain, "APR")
        random_hex = uuid.uuid4().hex[:6].upper()
        return f"APR-{code_prefix}-{year}-{random_hex}"

    @classmethod
    def _sanitize_json(cls, data: Any) -> Any:
        """Converts date, datetime, Decimal, and UUID objects into pure JSON-safe primitives."""
        if data is None:
            return None
        return json.loads(json.dumps(data, cls=DjangoJSONEncoder))

    @classmethod
    @transaction.atomic
    def submit_request(
        cls,
        *,
        institution: AcademicInstitution,
        domain: str,
        payload: Dict[str, Any],
        submitted_by: Optional[Any] = None,
        source_mode: str = "ADMIN_QUICK",
        form_mode: str = "QUICK",
        source_token_type: Optional[str] = None,
        source_token_id: Optional[str] = None,
        token_obj: Optional[Any] = None,
        auto_approve: bool = False,
        effective_date: Optional[Any] = None,
        approval_stages: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        handler = cls.get_handler(domain)
        clean_payload = cls._sanitize_json(payload)
        handler.validate_submission(institution, clean_payload, token_obj=token_obj)

        summary_meta = cls._sanitize_json(handler.build_summary_meta(clean_payload, token_obj=token_obj))
        tracking_code = cls._generate_tracking_code(domain)

        resolved_stages = approval_stages
        if resolved_stages is None:
            if domain == "STUDENT_ADMISSION":
                cfg = get_admission_approval_config(institution)
                if cfg.get("approval_stages"):
                    resolved_stages = cfg["approval_stages"]
            elif domain == "STAFF_ONBOARDING":
                cfg = get_staff_approval_config(institution)
                if cfg.get("approval_stages"):
                    resolved_stages = cfg["approval_stages"]
        normalized_chain = normalize_approval_stages(resolved_stages)
        total_stages = len(normalized_chain)

        req = ApprovalRequest.objects.create(
            tracking_code=tracking_code,
            institution=institution,
            domain=domain,
            source_mode=source_mode,
            form_mode=form_mode,
            status="PENDING",
            applicant_name=str(clean_payload.get("name") or clean_payload.get("name_en") or "").strip()[:255],
            email=str(clean_payload.get("email") or "").strip()[:255],
            phone_number=str(clean_payload.get("phone_number") or clean_payload.get("primary_guardian_phone") or "").strip()[:64],
            summary_meta=summary_meta,
            payload=clean_payload,
            current_stage=1,
            total_stages=total_stages,
            approval_chain=normalized_chain,
            source_token_type=source_token_type,
            source_token_id=str(source_token_id) if source_token_id else None,
            submitted_by=submitted_by if getattr(submitted_by, "is_authenticated", False) else None,
            effective_date=effective_date,
        )

        ApprovalActionLog.objects.create(
            request=req,
            actor=req.submitted_by,
            action="SUBMITTED",
            from_status="",
            to_status="PENDING",
            notes=f"Submitted via {source_mode} ({form_mode})",
            metadata={"current_stage": 1, "total_stages": total_stages},
        )

        if auto_approve:
            return cls.approve_request(
                approval_request_id=req.id,
                reviewer=None,
                admin_remarks="Auto-approved by system policy",
                bypass_stage_auth=True,
                complete_all_stages=True,
            )

        notify_stage_approvers(req, normalized_chain[0] if normalized_chain else None)

        dept_name = None
        dept_id = clean_payload.get("department") or (
            str(token_obj.department.id) if token_obj and token_obj.department else None
        )
        if dept_id:
            dept_obj = AcademicDepartment.objects.filter(id=dept_id, institution=institution).first()
            if dept_obj:
                dept_name = dept_obj.name

        submitted_name = (
            str(clean_payload.get("name") or "").strip()
            or str(clean_payload.get("name_en") or "").strip()
            or req.applicant_name
        )

        return {
            "status": "pending",
            "approval_status": req.status,
            "approval_request_id": str(req.id),
            "tracking_code": req.tracking_code,
            "current_stage": req.current_stage,
            "total_stages": req.total_stages,
            "approval_chain": req.approval_chain,
            "employee_id": req.tracking_code,
            "message": "Your application has been submitted and is pending administrative review.",
            "staff": {
                "id": str(req.id),
                "employee_id": req.tracking_code,
                "tracking_code": req.tracking_code,
                "name": submitted_name,
                "bangla_name": clean_payload.get("bangla_name", ""),
                "name_i18n": clean_payload.get("name_i18n", {}),
                "designation": clean_payload.get("designation") or (token_obj.designation if token_obj else "Faculty Member"),
                "rank_order": clean_payload.get("rank_order") or (token_obj.rank_order if token_obj else 99),
                "staff_type": clean_payload.get("staff_type") or (token_obj.staff_type if token_obj else "TEACHING"),
                "institution_name": institution.name,
                "department_name": dept_name,
                "joining_date": str(clean_payload.get("joining_date") or timezone.localdate()),
                "is_pending_review": True,
            },
        }

    @classmethod
    @transaction.atomic
    def update_application_payload(
        cls,
        *,
        approval_request_id: Any,
        editor: Any,
        payload: Dict[str, Any],
        resubmit: bool = False,
    ) -> Dict[str, Any]:
        """Update an unprovisioned ApprovalRequest payload cleanly from an admin edit form."""
        req = (
            ApprovalRequest.objects.select_for_update()
            .select_related("institution")
            .filter(pk=approval_request_id)
            .first()
        )
        if not req:
            raise ValidationError({"detail": "Approval request not found."})

        if req.target_object_id and str(req.target_object_id).strip():
            raise ValidationError({
                "detail": "This application has already been processed into an active profile. Please edit the profile directly."
            })

        handler = cls.get_handler(req.domain)
        clean_payload = cls._sanitize_json(payload)
        handler.validate_submission(req.institution, clean_payload, exclude_request_id=req.id)

        prev_status = req.status
        existing_meta = dict(req.summary_meta or {})
        new_meta = cls._sanitize_json(handler.build_summary_meta(clean_payload))
        if existing_meta.get("photo_url") and not new_meta.get("photo_url"):
            new_meta["photo_url"] = existing_meta["photo_url"]
        if existing_meta.get("attachments_count") is not None:
            new_meta["attachments_count"] = existing_meta["attachments_count"]

        req.payload = clean_payload
        req.summary_meta = new_meta
        req.applicant_name = str(clean_payload.get("name") or clean_payload.get("name_en") or "").strip()[:255]
        req.phone_number = str(
            clean_payload.get("phone_number") or clean_payload.get("primary_guardian_phone") or ""
        ).strip()[:64]
        if clean_payload.get("email") is not None:
            req.email = str(clean_payload.get("email") or "").strip()[:255]

        update_fields = ["payload", "summary_meta", "applicant_name", "phone_number", "email", "updated_at"]
        if req.status == "CHANGES_REQUESTED" or (req.status == "REJECTED" and resubmit):
            req.status = "PENDING"
            req.current_stage = 1
            req.rejection_reason = ""
            update_fields.extend(["status", "current_stage", "rejection_reason"])

        req.save(update_fields=update_fields)

        ApprovalActionLog.objects.create(
            request=req,
            actor=editor if getattr(editor, "is_authenticated", False) else None,
            action="UPDATED",
            from_status=prev_status,
            to_status=req.status,
            notes="Application form details updated by administrator.",
            metadata={"resubmitted": bool(resubmit and prev_status != req.status)},
        )

        return {
            "status": "updated",
            "approval_status": req.status,
            "approval_request_id": str(req.id),
            "tracking_code": req.tracking_code,
            "student_id_card_number": str(clean_payload.get("student_id_card_number") or "").strip(),
            "name": req.applicant_name,
            "name_i18n": clean_payload.get("name_i18n") or {},
            "bangla_name": clean_payload.get("bangla_name", ""),
            "class_name": clean_payload.get("class_name") or clean_payload.get("education_status") or "",
            "education_status": clean_payload.get("education_status") or clean_payload.get("class_name") or "",
            "session_year": clean_payload.get("session_year") or (clean_payload.get("academic_data") or {}).get("session_year") or "",
            "designation": clean_payload.get("designation") or "",
            "staff_type": clean_payload.get("staff_type") or "",
            "joining_date": clean_payload.get("joining_date") or "",
            "employee_id": clean_payload.get("employee_id") or "",
        }

    @classmethod
    @transaction.atomic
    def approve_request(
        cls,
        *,
        approval_request_id: Any,
        reviewer: Optional[Any] = None,
        overrides: Optional[Dict[str, Any]] = None,
        admin_remarks: str = "",
        effective_date: Optional[Any] = None,
        bypass_stage_auth: bool = False,
        complete_all_stages: bool = False,
    ) -> Dict[str, Any]:
        req = ApprovalRequest.objects.select_for_update().filter(id=approval_request_id).first()
        if not req:
            raise ValidationError({"error": "Approval request not found."})

        if req.status not in ("PENDING", "IN_REVIEW", "CHANGES_REQUESTED"):
            raise ValidationError({"error": f"Request is already '{req.status}' and cannot be approved again."})

        prev_status = req.status
        handler = cls.get_handler(req.domain)

        chain = list(req.approval_chain) if isinstance(req.approval_chain, list) and req.approval_chain else normalize_approval_stages(None)
        total_stages = max(len(chain), int(req.total_stages or 1))
        current_stage = max(1, min(int(req.current_stage or 1), total_stages))
        stage_idx = current_stage - 1
        active_stage = chain[stage_idx] if stage_idx < len(chain) else None

        if reviewer and not bypass_stage_auth and not is_user_authorized_for_stage(reviewer, req.institution, active_stage):
            target_label = (
                (active_stage.get("approver_user_name") or active_stage.get("approver_role_name") or "Assigned Reviewer")
                if active_stage else "Assigned Reviewer"
            )
            raise PermissionDenied(
                f"Stage {current_stage} ({active_stage.get('title') if active_stage else 'Review'}) requires approval from {target_label}."
            )

        reviewer_obj = reviewer if getattr(reviewer, "is_authenticated", False) else None
        reviewer_name = (
            getattr(reviewer_obj, "name", "")
            or getattr(reviewer_obj, "username", "")
            or getattr(reviewer_obj, "phone_number", "")
            or "Administrator"
        ) if reviewer_obj else "System"

        if complete_all_stages:
            for idx in range(stage_idx, len(chain)):
                stage_entry = dict(chain[idx]) if isinstance(chain[idx], dict) else {}
                stage_entry["status"] = "APPROVED"
                stage_entry["reviewed_by_id"] = str(reviewer_obj.id) if reviewer_obj else None
                stage_entry["reviewed_by_name"] = reviewer_name
                stage_entry["reviewed_at"] = timezone.now().isoformat()
                stage_entry["remarks"] = admin_remarks or "Auto-approved by system policy"
                chain[idx] = stage_entry
            current_stage = total_stages
        elif active_stage is not None:
            active_stage["status"] = "APPROVED"
            active_stage["reviewed_by_id"] = str(reviewer_obj.id) if reviewer_obj else None
            active_stage["reviewed_by_name"] = reviewer_name
            active_stage["reviewed_at"] = timezone.now().isoformat()
            active_stage["remarks"] = admin_remarks
            chain[stage_idx] = active_stage

        merged_overrides = {**(req.reviewer_overrides or {}), **(overrides or {})}

        # Intermediate stage completion -> advance sequentially to next approver stage
        if current_stage < total_stages:
            next_stage_num = current_stage + 1
            req.status = "IN_REVIEW"
            req.current_stage = next_stage_num
            req.total_stages = total_stages
            req.approval_chain = chain
            req.reviewer_overrides = merged_overrides
            req.reviewed_by = reviewer_obj
            req.reviewed_at = timezone.now()
            if admin_remarks:
                req.admin_remarks = admin_remarks
            req.save()

            next_stage_obj = chain[next_stage_num - 1] if (next_stage_num - 1) < len(chain) else None
            stage_title = active_stage.get("title") if active_stage else f"Stage {current_stage}"
            next_title = next_stage_obj.get("title") if next_stage_obj else f"Stage {next_stage_num}"

            ApprovalActionLog.objects.create(
                request=req,
                actor=reviewer_obj,
                action="STAGE_APPROVED",
                from_status=prev_status,
                to_status="IN_REVIEW",
                notes=admin_remarks or f"Completed {stage_title}; forwarded to {next_title}.",
                metadata={
                    "completed_stage": current_stage,
                    "next_stage": next_stage_num,
                    "total_stages": total_stages,
                    "overrides": overrides or {},
                },
            )

            notify_stage_approvers(req, next_stage_obj)

            return {
                "status": "stage_approved",
                "approval_status": req.status,
                "approval_request_id": str(req.id),
                "tracking_code": req.tracking_code,
                "current_stage": req.current_stage,
                "total_stages": req.total_stages,
                "approval_chain": req.approval_chain,
                "message": f"Stage {current_stage} approved. Forwarded to Stage {next_stage_num} ({next_title}).",
            }

        # Check if final implementation is deferred to a future date
        today = timezone.localdate()
        parsed_eff_date = effective_date or req.effective_date
        if isinstance(parsed_eff_date, str) and parsed_eff_date.strip():
            parsed_eff_date = datetime.strptime(parsed_eff_date.strip(), "%Y-%m-%d").date()

        if parsed_eff_date and parsed_eff_date > today:
            req.status = "SCHEDULED"
            req.effective_date = parsed_eff_date
            req.current_stage = total_stages
            req.total_stages = total_stages
            req.approval_chain = chain
            req.reviewer_overrides = merged_overrides
            req.reviewed_by = reviewer_obj
            req.reviewed_at = timezone.now()
            req.admin_remarks = admin_remarks
            req.save()

            ApprovalActionLog.objects.create(
                request=req,
                actor=req.reviewed_by,
                action="SCHEDULED",
                from_status=prev_status,
                to_status="SCHEDULED",
                notes=admin_remarks or f"Scheduled for implementation on {parsed_eff_date}",
                metadata={"overrides": merged_overrides, "effective_date": str(parsed_eff_date)},
            )
            return {
                "status": "scheduled",
                "approval_status": req.status,
                "approval_request_id": str(req.id),
                "tracking_code": req.tracking_code,
                "current_stage": req.current_stage,
                "total_stages": req.total_stages,
                "approval_chain": req.approval_chain,
                "effective_date": str(parsed_eff_date),
                "message": f"Request approved and scheduled for implementation on {parsed_eff_date}.",
            }

        # Immediate Final Execution
        provision_result = handler.on_approve(req, reviewer, overrides=merged_overrides)

        req.status = "APPROVED"
        req.current_stage = total_stages
        req.total_stages = total_stages
        req.approval_chain = chain
        req.reviewer_overrides = merged_overrides
        req.reviewed_by = reviewer_obj
        req.reviewed_at = timezone.now()
        req.admin_remarks = admin_remarks
        req.target_model = provision_result.get("target_model", handler.target_model)
        req.target_object_id = str(provision_result.get("target_object_id", ""))
        req.save()

        ApprovalActionLog.objects.create(
            request=req,
            actor=req.reviewed_by,
            action="APPROVED",
            from_status=prev_status,
            to_status="APPROVED",
            notes=admin_remarks or "Approved and provisioned",
            metadata={
                "overrides": merged_overrides,
                "target_id": req.target_object_id,
                "completed_stage": total_stages,
                "total_stages": total_stages,
            },
        )

        return {
            "status": "success",
            "approval_status": req.status,
            "approval_request_id": str(req.id),
            "tracking_code": req.tracking_code,
            "current_stage": req.current_stage,
            "total_stages": req.total_stages,
            "approval_chain": req.approval_chain,
            **provision_result,
        }

    @classmethod
    @transaction.atomic
    def reject_request(
        cls,
        *,
        approval_request_id: Any,
        reviewer: Optional[Any] = None,
        reason: str = "",
        admin_remarks: str = "",
    ) -> Dict[str, Any]:
        req = ApprovalRequest.objects.select_for_update().filter(id=approval_request_id).first()
        if not req:
            raise ValidationError({"error": "Approval request not found."})

        if req.status in ("APPROVED", "REJECTED", "REVOKED"):
            raise ValidationError({"error": f"Request is already '{req.status}'."})

        prev_status = req.status
        handler = cls.get_handler(req.domain)
        handler.on_reject(req, reviewer, reason=reason)

        reviewer_obj = reviewer if getattr(reviewer, "is_authenticated", False) else None
        reviewer_name = (
            getattr(reviewer_obj, "name", "")
            or getattr(reviewer_obj, "username", "")
            or getattr(reviewer_obj, "phone_number", "")
            or "Administrator"
        ) if reviewer_obj else "System"

        chain = list(req.approval_chain) if isinstance(req.approval_chain, list) else []
        stage_idx = max(0, int(req.current_stage or 1) - 1)
        if stage_idx < len(chain) and isinstance(chain[stage_idx], dict):
            chain[stage_idx]["status"] = "REJECTED"
            chain[stage_idx]["reviewed_by_id"] = str(reviewer_obj.id) if reviewer_obj else None
            chain[stage_idx]["reviewed_by_name"] = reviewer_name
            chain[stage_idx]["reviewed_at"] = timezone.now().isoformat()
            chain[stage_idx]["remarks"] = reason or admin_remarks

        req.status = "REJECTED"
        req.approval_chain = chain
        req.reviewed_by = reviewer_obj
        req.reviewed_at = timezone.now()
        req.rejection_reason = reason
        req.admin_remarks = admin_remarks
        req.save()

        ApprovalActionLog.objects.create(
            request=req,
            actor=req.reviewed_by,
            action="REJECTED",
            from_status=prev_status,
            to_status="REJECTED",
            notes=reason or admin_remarks or "Request rejected",
        )

        return {
            "status": "rejected",
            "approval_status": req.status,
            "approval_request_id": str(req.id),
            "tracking_code": req.tracking_code,
            "message": "Request has been rejected.",
        }

    @classmethod
    def get_summary_counts(cls, institution: AcademicInstitution) -> Dict[str, Any]:
        qs = ApprovalRequest.objects.filter(institution=institution)
        pending_qs = qs.filter(status__in=["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"])
        by_domain = pending_qs.values("domain").annotate(count=Count("id"))
        domain_counts = {item["domain"]: item["count"] for item in by_domain}
        total_pending = sum(domain_counts.values())

        status_counts = qs.values("status").annotate(count=Count("id"))
        status_map = {item["status"]: item["count"] for item in status_counts}

        return {
            "total_pending": total_pending,
            "staff_pending": domain_counts.get("STAFF_ONBOARDING", 0),
            "student_pending": domain_counts.get("STUDENT_ADMISSION", 0),
            "finance_pending": domain_counts.get("FINANCE_REQUEST", 0),
            "leave_pending": domain_counts.get("STAFF_LEAVE", 0),
            "total_approved": status_map.get("APPROVED", 0),
            "total_rejected": status_map.get("REJECTED", 0),
            "total_scheduled": status_map.get("SCHEDULED", 0),
            "by_domain": domain_counts,
        }
