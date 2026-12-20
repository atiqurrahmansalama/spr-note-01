"""
Enterprise QR Code Attendance Signing, Verification & Resolution Service
========================================================================
Handles cryptographic QR token generation/verification (`SPRQR1` static ID badges
and `SPRQRD1` dynamic rotating tokens), strict multi-tenant isolation, duplicate
punch cooldown suppression, idempotent offline synchronization, and unified routing
across Gate, Class, Residential, Staff, and Ad-Hoc Headcount attendance records.
"""

from __future__ import annotations

import hashlib
import hmac
import time
import uuid
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from core.models import (
    AcademicInstitution,
    AdHocHeadcountSession,
    AttendancePolicySetting,
    AttendanceSessionSlot,
    BiometricDevice,
    ClassPeriodSlot,
    DynamicPeriodSlot,
    GateEntryExitLog,
    RawAttendancePunchLog,
    StaffAttendance,
    StaffProfile,
    Student,
    StudentAttendance,
)

STATIC_QR_PREFIX = "SPRQR1"
DYNAMIC_QR_PREFIX = "SPRQRD1"


def _compute_hmac_sig(payload: str) -> str:
    """Compute a 12-character uppercase HMAC-SHA256 signature for QR payloads."""
    secret = str(getattr(settings, "SECRET_KEY", "spr-note-qr-secret")).encode("utf-8")
    digest = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return digest[:12].upper()


def generate_entity_qr_payload(
    institution_id: Any,
    entity_kind: str,
    identifier: str,
    token_version: int = 1,
    dynamic: bool = False,
    ttl_seconds: int = 60,
) -> Dict[str, Any]:
    """
    Generate either a static ID-card QR payload (`SPRQR1`) or a short-lived rotating
    TOTP QR payload (`SPRQRD1`) for a student or staff member.
    """
    normalized_kind = str(entity_kind or "").strip().upper()
    entity_code = "E" if normalized_kind in {"STAFF", "EMPLOYEE", "E", "TEACHER"} else "S"
    inst_str = str(institution_id or "").strip()
    clean_id = str(identifier or "").strip()
    ver = max(1, int(token_version or 1))

    if dynamic:
        exp_epoch = int(time.time()) + max(15, int(ttl_seconds or 60))
        base = f"{DYNAMIC_QR_PREFIX}:{entity_code}:{inst_str}:{clean_id}:{ver}:{exp_epoch}"
        sig = _compute_hmac_sig(base)
        return {
            "payload": f"{base}:{sig}",
            "verification_method": "DYNAMIC_TOTP",
            "expires_at_epoch": exp_epoch,
            "ttl_seconds": max(15, int(ttl_seconds or 60)),
        }

    base = f"{STATIC_QR_PREFIX}:{entity_code}:{inst_str}:{clean_id}:{ver}"
    sig = _compute_hmac_sig(base)
    return {
        "payload": f"{base}:{sig}",
        "verification_method": "SIGNED_STATIC",
        "expires_at_epoch": None,
        "ttl_seconds": None,
    }


def parse_and_verify_qr_payload(
    raw_value: str,
    expected_institution_id: Any,
    allow_plain_id_fallback: bool = True,
) -> Dict[str, Any]:
    """
    Verify scanned QR content or scanner barcode input against cryptographic signatures
    and tenant boundaries. Rejects forged, expired, or cross-institution tokens cleanly.
    """
    token = str(raw_value or "").strip()
    expected_inst = str(expected_institution_id or "").strip()

    if not token:
        return {
            "valid": False,
            "verification_method": "INVALID",
            "entity_kind": "UNKNOWN",
            "identifier": "",
            "token_version": None,
            "cross_tenant_rejected": False,
            "is_expired": False,
            "reason": "Empty QR or barcode payload.",
        }

    # Allow verification URL payloads that end with /verify-id/<TOKEN> or ?qr=<TOKEN>
    if "://" in token or token.startswith("/"):
        if "qr=" in token:
            token = token.split("qr=")[-1].split("&")[0].strip()
        elif f"{STATIC_QR_PREFIX}:" in token:
            token = token[token.index(f"{STATIC_QR_PREFIX}:"):].split("&")[0].strip()
        elif f"{DYNAMIC_QR_PREFIX}:" in token:
            token = token[token.index(f"{DYNAMIC_QR_PREFIX}:"):].split("&")[0].strip()

    parts = token.split(":")
    prefix = parts[0].upper() if parts else ""

    if prefix == STATIC_QR_PREFIX and len(parts) == 6:
        _, entity_code, inst_str, identifier, ver_str, provided_sig = parts
        base = f"{STATIC_QR_PREFIX}:{entity_code}:{inst_str}:{identifier}:{ver_str}"
        expected_sig = _compute_hmac_sig(base)
        if not hmac.compare_digest(expected_sig, str(provided_sig).upper()):
            return {
                "valid": False,
                "verification_method": "SIGNED_STATIC",
                "entity_kind": "STUDENT" if entity_code == "S" else "STAFF",
                "identifier": identifier,
                "token_version": None,
                "cross_tenant_rejected": False,
                "is_expired": False,
                "reason": "QR cryptographic signature verification failed.",
            }
        if expected_inst and inst_str != expected_inst:
            return {
                "valid": False,
                "verification_method": "SIGNED_STATIC",
                "entity_kind": "STUDENT" if entity_code == "S" else "STAFF",
                "identifier": identifier,
                "token_version": None,
                "cross_tenant_rejected": True,
                "is_expired": False,
                "reason": "Cross-institution QR badge rejected.",
            }
        return {
            "valid": True,
            "verification_method": "SIGNED_STATIC",
            "entity_kind": "STUDENT" if entity_code == "S" else "STAFF",
            "identifier": identifier,
            "token_version": int(ver_str) if ver_str.isdigit() else 1,
            "cross_tenant_rejected": False,
            "is_expired": False,
            "reason": "",
        }

    if prefix == DYNAMIC_QR_PREFIX and len(parts) == 7:
        _, entity_code, inst_str, identifier, ver_str, exp_str, provided_sig = parts
        base = f"{DYNAMIC_QR_PREFIX}:{entity_code}:{inst_str}:{identifier}:{ver_str}:{exp_str}"
        expected_sig = _compute_hmac_sig(base)
        if not hmac.compare_digest(expected_sig, str(provided_sig).upper()):
            return {
                "valid": False,
                "verification_method": "DYNAMIC_TOTP",
                "entity_kind": "STUDENT" if entity_code == "S" else "STAFF",
                "identifier": identifier,
                "token_version": None,
                "cross_tenant_rejected": False,
                "is_expired": False,
                "reason": "Dynamic QR cryptographic signature verification failed.",
            }
        if expected_inst and inst_str != expected_inst:
            return {
                "valid": False,
                "verification_method": "DYNAMIC_TOTP",
                "entity_kind": "STUDENT" if entity_code == "S" else "STAFF",
                "identifier": identifier,
                "token_version": None,
                "cross_tenant_rejected": True,
                "is_expired": False,
                "reason": "Cross-institution dynamic QR badge rejected.",
            }
        try:
            exp_epoch = int(exp_str)
        except ValueError:
            exp_epoch = 0
        # Allow 15s network/clock skew tolerance on server verification
        if int(time.time()) > exp_epoch + 15:
            return {
                "valid": False,
                "verification_method": "DYNAMIC_TOTP",
                "entity_kind": "STUDENT" if entity_code == "S" else "STAFF",
                "identifier": identifier,
                "token_version": int(ver_str) if ver_str.isdigit() else 1,
                "cross_tenant_rejected": False,
                "is_expired": True,
                "reason": "Dynamic QR code has expired. Please refresh badge.",
            }
        return {
            "valid": True,
            "verification_method": "DYNAMIC_TOTP",
            "entity_kind": "STUDENT" if entity_code == "S" else "STAFF",
            "identifier": identifier,
            "token_version": int(ver_str) if ver_str.isdigit() else 1,
            "cross_tenant_rejected": False,
            "is_expired": False,
            "reason": "",
        }

    # If payload looks like a tampered version of SPRQR1/SPRQRD1, always reject
    if prefix in {STATIC_QR_PREFIX, DYNAMIC_QR_PREFIX}:
        return {
            "valid": False,
            "verification_method": "SIGNED_STATIC",
            "entity_kind": "UNKNOWN",
            "identifier": "",
            "token_version": None,
            "cross_tenant_rejected": False,
            "is_expired": False,
            "reason": "Malformed signed QR payload structure.",
        }

    if not allow_plain_id_fallback:
        return {
            "valid": False,
            "verification_method": "PLAIN_ID",
            "entity_kind": "UNKNOWN",
            "identifier": token,
            "token_version": None,
            "cross_tenant_rejected": False,
            "is_expired": False,
            "reason": "Institutional policy requires cryptographically signed QR badges.",
        }

    return {
        "valid": True,
        "verification_method": "PLAIN_ID",
        "entity_kind": "UNKNOWN",
        "identifier": token,
        "token_version": None,
        "cross_tenant_rejected": False,
        "is_expired": False,
        "reason": "",
    }


def resolve_person_by_identifier(
    institution_id: Any,
    identifier: str,
    entity_hint: str = "UNKNOWN",
    class_id: Optional[str] = None,
    allow_roll_without_class: bool = False,
) -> Tuple[Optional[Student], Optional[StaffProfile]]:
    """
    Strictly resolve either a Student or a StaffProfile within the active institution.
    Never queries across tenant boundaries.
    """
    clean_id = str(identifier or "").strip()
    if not clean_id or not institution_id:
        return None, None

    if entity_hint in ("STUDENT", "UNKNOWN"):
        stu_qs = Student.objects.select_related(
            "student_class", "student_class__department", "student_group", "section"
        ).filter(institution_id=institution_id, is_deleted=False)
        student = stu_qs.filter(
            Q(uniq_id__iexact=clean_id) | Q(student_id_card_number__iexact=clean_id)
        ).first()
        if not student and clean_id.isdigit() and class_id and str(class_id).upper() != "ALL":
            student = stu_qs.filter(
                student_class_id=class_id, roll_number=int(clean_id)
            ).first()
        if not student and allow_roll_without_class and clean_id.isdigit():
            roll_matches = list(stu_qs.filter(roll_number=int(clean_id))[:2])
            if len(roll_matches) == 1:
                student = roll_matches[0]
        if student:
            return student, None

    if entity_hint in ("STAFF", "UNKNOWN"):
        staff = StaffProfile.objects.select_related("user", "department").filter(
            institution_id=institution_id,
            is_deleted=False,
        ).filter(
            Q(employee_id__iexact=clean_id)
            | Q(user__phone_number__iexact=clean_id)
            | Q(user__email__iexact=clean_id)
        ).first()
        if staff:
            return None, staff

    return None, None


def _ensure_period_slot_uuid(raw_period_id: Any) -> Optional[uuid.UUID]:
    """Mirror ClassPeriodSlot to DynamicPeriodSlot if needed so StudentAttendance FK holds."""
    if not raw_period_id or str(raw_period_id).upper() in {"ALL", "DEFAULT", "NONE", "NULL", ""}:
        return None
    try:
        candidate = uuid.UUID(str(raw_period_id))
    except (ValueError, TypeError):
        return None

    if DynamicPeriodSlot.objects.filter(id=candidate).exists():
        return candidate

    cps = ClassPeriodSlot.objects.filter(id=candidate).first()
    if cps:
        DynamicPeriodSlot.objects.get_or_create(
            id=cps.id,
            defaults={
                "institution_id": cps.institution_id,
                "department_id": cps.department_id,
                "student_class_id": cps.student_class_id,
                "period_name": cps.period_name,
                "period_order": cps.period_order,
                "start_time": cps.start_time,
                "end_time": cps.end_time,
                "is_active": cps.is_active,
                "is_deleted": cps.is_deleted,
            },
        )
        return candidate
    return None


def _determine_student_qr_status(
    scan_dt: datetime,
    policy: AttendancePolicySetting,
    mode: str,
    period_slot: Optional[DynamicPeriodSlot],
    session_slot: Optional[AttendanceSessionSlot],
) -> str:
    """Determine PRESENT vs LATE automatically using institutional timing policies."""
    local_time = timezone.localtime(scan_dt).time()

    if mode == "RESIDENTIAL" and session_slot:
        cutoff = session_slot.late_cutoff_time
        if not cutoff and session_slot.start_time:
            start_dt = datetime.combine(scan_dt.date(), session_slot.start_time)
            cutoff = (start_dt + timedelta(minutes=policy.residential_late_start_minutes)).time()
        if cutoff and local_time > cutoff:
            return "LATE"
        return "PRESENT"

    if mode == "CLASS" and period_slot and period_slot.start_time:
        start_dt = datetime.combine(scan_dt.date(), period_slot.start_time)
        cutoff = (start_dt + timedelta(minutes=policy.class_late_start_minutes)).time()
        if local_time > cutoff:
            return "LATE"
        return "PRESENT"

    if policy.default_late_cutoff_time and local_time > policy.default_late_cutoff_time:
        return "LATE"

    return "PRESENT"


def _serialize_person_summary(
    student: Optional[Student], staff: Optional[StaffProfile]
) -> Optional[Dict[str, Any]]:
    if student:
        photo_url = ""
        try:
            if student.photo:
                photo_url = student.photo.url
        except Exception:
            photo_url = ""
        return {
            "entity_type": "STUDENT",
            "id": student.id,
            "identifier": student.uniq_id or student.student_id_card_number or str(student.id),
            "name": student.name_en or student.name or "",
            "name_i18n": student.name_i18n or {},
            "subtitle": student.student_class.name if student.student_class else "",
            "roll_number": student.roll_number,
            "photo_url": photo_url,
            "qr_token_version": student.qr_token_version,
        }
    if staff:
        user = staff.user
        photo_url = getattr(user, "avatar_url", "") or ""
        full_name = ""
        if user:
            full_name = (
                getattr(user, "name", "")
                or f"{user.first_name or ''} {user.last_name or ''}".strip()
                or user.phone_number
                or ""
            )
        return {
            "entity_type": "STAFF",
            "id": str(staff.id),
            "identifier": staff.employee_id,
            "name": full_name or staff.employee_id,
            "name_i18n": {"en": full_name, "bn": getattr(user, "name_bn", "") or ""} if user else {},
            "subtitle": staff.designation or staff.get_staff_type_display(),
            "roll_number": None,
            "photo_url": photo_url,
            "qr_token_version": staff.qr_token_version,
        }
    return None


@transaction.atomic
def process_qr_attendance_scan(
    *,
    institution_id: Any,
    raw_payload: str,
    mode: str = "GATE",
    scan_channel: str = "CAMERA",
    direction: str = "AUTO",
    device_name: str = "QR Terminal",
    device: Optional[BiometricDevice] = None,
    period_slot_id: Any = None,
    session_slot_id: Any = None,
    headcount_session_id: Any = None,
    class_id: Optional[str] = None,
    entity_scope: Optional[str] = None,
    allowed_entity_ids: Optional[List[Any]] = None,
    client_scan_id: str = "",
    scanned_at: Optional[datetime] = None,
    recorded_by: Any = None,
) -> Dict[str, Any]:
    """
    Execute a single idempotent, tenant-isolated QR attendance scan across Gate,
    Class, Residential, Staff, or Ad-Hoc Headcount attendance destinations.
    """
    clean_scan_id = str(client_scan_id or "").strip() or str(uuid.uuid4())
    clean_mode = str(mode or "GATE").upper()
    clean_channel = str(scan_channel or "CAMERA").upper()[:24]
    punch_dt = scanned_at or timezone.now()
    if timezone.is_naive(punch_dt):
        punch_dt = timezone.make_aware(punch_dt, timezone.get_current_timezone())

    # 1. Idempotency short-circuit for safe offline-sync retries
    existing_raw = RawAttendancePunchLog.objects.select_related(
        "matched_student", "matched_student__student_class", "matched_staff", "matched_staff__user"
    ).filter(institution_id=institution_id, client_scan_id=clean_scan_id).first()

    if existing_raw:
        person = _serialize_person_summary(existing_raw.matched_student, existing_raw.matched_staff)
        return {
            "success": bool(person) and existing_raw.is_processed,
            "status": "IDEMPOTENT_REPLAY" if not existing_raw.cooldown_suppressed else "COOLDOWN_SKIPPED",
            "client_scan_id": clean_scan_id,
            "verification_method": existing_raw.verification_method,
            "mode": clean_mode,
            "direction": "ENTRY" if existing_raw.punch_type == "CHECK_IN" else "EXIT",
            "attendance_status": None,
            "message": existing_raw.processing_notes or "Scan already synchronized.",
            "person": person,
            "punch_time": existing_raw.punch_timestamp.isoformat(),
        }

    policy, _ = AttendancePolicySetting.objects.get_or_create(
        institution_id=institution_id,
        defaults={"weekend_days": ["FRIDAY"], "default_mode": "DAILY_SINGLE"},
    )

    # 2. Cryptographic & Tenant Payload Verification
    verified = parse_and_verify_qr_payload(
        raw_payload,
        expected_institution_id=institution_id,
        allow_plain_id_fallback=bool(policy.qr_allow_plain_id_fallback) or clean_channel == "HARDWARE_GATEWAY",
    )

    if not verified["valid"]:
        return {
            "success": False,
            "status": "CROSS_TENANT_REJECTED"
            if verified["cross_tenant_rejected"]
            else ("EXPIRED" if verified["is_expired"] else "INVALID_QR"),
            "client_scan_id": clean_scan_id,
            "verification_method": verified["verification_method"],
            "mode": clean_mode,
            "direction": None,
            "attendance_status": None,
            "message": verified["reason"],
            "person": None,
            "punch_time": punch_dt.isoformat(),
        }

    # 3. Resolve scoped entity (Student or Staff)
    student, staff = resolve_person_by_identifier(
        institution_id=institution_id,
        identifier=verified["identifier"],
        entity_hint=verified["entity_kind"],
        class_id=class_id,
        allow_roll_without_class=(clean_channel == "HARDWARE_GATEWAY"),
    )

    if not student and not staff:
        return {
            "success": False,
            "status": "NOT_FOUND",
            "client_scan_id": clean_scan_id,
            "verification_method": verified["verification_method"],
            "mode": clean_mode,
            "direction": None,
            "attendance_status": None,
            "message": f"No active record found for ID '{verified['identifier']}'.",
            "person": None,
            "punch_time": punch_dt.isoformat(),
        }

    # 4. Revocation / token version check for signed badges
    token_ver = verified.get("token_version")
    if token_ver is not None:
        entity_ver = student.qr_token_version if student else staff.qr_token_version
        if int(token_ver) != int(entity_ver):
            return {
                "success": False,
                "status": "REVOKED",
                "client_scan_id": clean_scan_id,
                "verification_method": verified["verification_method"],
                "mode": clean_mode,
                "direction": None,
                "attendance_status": None,
                "message": "This QR card has been revoked and replaced with a newer version.",
                "person": _serialize_person_summary(student, staff),
                "punch_time": punch_dt.isoformat(),
            }

    # 4.5 Strict active register & FilterBox scope check
    if entity_scope and str(entity_scope).upper() != "ALL":
        expected_scope = str(entity_scope).upper()
        if (expected_scope == "STUDENT" and not student) or (
            expected_scope == "STAFF" and not staff
        ):
            return {
                "success": False,
                "status": "SCOPE_MISMATCH",
                "client_scan_id": clean_scan_id,
                "verification_method": verified["verification_method"],
                "mode": clean_mode,
                "direction": None,
                "attendance_status": None,
                "message": "This QR badge does not match the active attendance register type.",
                "person": _serialize_person_summary(student, staff),
                "punch_time": punch_dt.isoformat(),
            }

    if allowed_entity_ids is not None:
        allowed_str_set = {str(x) for x in allowed_entity_ids}
        matched_entity_id = str(student.id) if student else str(staff.id)
        if matched_entity_id not in allowed_str_set:
            return {
                "success": False,
                "status": "SCOPE_MISMATCH",
                "client_scan_id": clean_scan_id,
                "verification_method": verified["verification_method"],
                "mode": clean_mode,
                "direction": None,
                "attendance_status": None,
                "message": "Outside active FilterBox scope. Switch FilterBox filters to mark this person.",
                "person": _serialize_person_summary(student, staff),
                "punch_time": punch_dt.isoformat(),
            }

    # 5. Anti-Bounce Cooldown Suppression
    cooldown_sec = max(0, int(policy.qr_cooldown_seconds or 0))
    identifier_key = student.uniq_id if student else staff.employee_id
    if cooldown_sec > 0:
        cutoff_dt = punch_dt - timedelta(seconds=cooldown_sec)
        recent_same = RawAttendancePunchLog.objects.filter(
            institution_id=institution_id,
            user_pin_or_card=identifier_key,
            punch_timestamp__gte=cutoff_dt,
            punch_timestamp__lte=punch_dt,
            is_processed=True,
            cooldown_suppressed=False,
            raw_payload__mode=clean_mode,
        ).exists()
        if recent_same:
            RawAttendancePunchLog.objects.create(
                institution_id=institution_id,
                device=device,
                client_scan_id=clean_scan_id,
                scan_channel=clean_channel,
                verification_method=verified["verification_method"],
                cooldown_suppressed=True,
                user_pin_or_card=identifier_key,
                punch_timestamp=punch_dt,
                punch_type="CHECK_IN",
                raw_payload={"mode": clean_mode, "raw": raw_payload},
                is_processed=False,
                matched_student=student,
                matched_staff=staff,
                processing_notes=f"Suppressed duplicate scan within {cooldown_sec}s cooldown.",
            )
            return {
                "success": True,
                "status": "COOLDOWN_SKIPPED",
                "client_scan_id": clean_scan_id,
                "verification_method": verified["verification_method"],
                "mode": clean_mode,
                "direction": None,
                "attendance_status": None,
                "message": f"Already recorded within the last {cooldown_sec}s.",
                "person": _serialize_person_summary(student, staff),
                "punch_time": punch_dt.isoformat(),
            }

    # 6. Mode-Specific Routing
    resolved_direction = str(direction or "AUTO").upper()
    resolved_attendance_status: Optional[str] = None
    p_uuid: Optional[uuid.UUID] = None
    s_uuid: Optional[uuid.UUID] = None
    notes_summary = ""
    local_dt = timezone.localtime(punch_dt)
    local_date = local_dt.date()
    local_time = local_dt.time()

    matched_teacher = None
    if staff and staff.user:
        if hasattr(staff.user, "teacher_profile"):
            matched_teacher = staff.user.teacher_profile
        elif clean_mode == "GATE":
            matched_teacher, _ = TeacherProfile.objects.get_or_create(
                user=staff.user,
                defaults={
                    "name_en": getattr(staff.user, "name", "") or staff.employee_id or "Staff",
                    "designation": staff.designation or "Staff",
                },
            )

    if clean_mode == "GATE":
        if resolved_direction == "AUTO":
            if policy.qr_gate_auto_toggle_direction:
                last_qs = GateEntryExitLog.objects.filter(
                    institution_id=institution_id,
                    punch_time__date=local_date,
                )
                if student:
                    last_qs = last_qs.filter(student=student)
                elif matched_teacher:
                    last_qs = last_qs.filter(staff=matched_teacher)
                else:
                    last_qs = last_qs.filter(barcode_or_rfid__iexact=identifier_key)
                last_gate = last_qs.order_by("-punch_time").first()
                resolved_direction = "EXIT" if (last_gate and last_gate.direction == "ENTRY") else "ENTRY"
            else:
                resolved_direction = "ENTRY"

        resolved_person_name = (
            (getattr(student, "name_en", None) or getattr(student, "name", None) or getattr(student, "uniq_id", "") or "Student")
            if student
            else (_serialize_person_summary(None, staff)["name"] or identifier_key or "Staff")
        )
        GateEntryExitLog.objects.create(
            institution_id=institution_id,
            student=student,
            staff=matched_teacher,
            person_name=resolved_person_name,
            barcode_or_rfid=identifier_key,
            punch_time=punch_dt,
            direction=resolved_direction,
            device_name=device.device_name if device else device_name,
            recorded_by=recorded_by if getattr(recorded_by, "is_authenticated", False) else None,
        )
        notes_summary = f"Gate {resolved_direction} logged"

    elif clean_mode in ("CLASS", "RESIDENTIAL"):
        if not student:
            return {
                "success": False,
                "status": "ENTITY_MISMATCH",
                "client_scan_id": clean_scan_id,
                "verification_method": verified["verification_method"],
                "mode": clean_mode,
                "direction": None,
                "attendance_status": None,
                "message": "Class & Residential registers require a Student QR card.",
                "person": _serialize_person_summary(None, staff),
                "punch_time": punch_dt.isoformat(),
            }

        p_uuid = _ensure_period_slot_uuid(period_slot_id) if clean_mode == "CLASS" else None
        s_uuid = None
        session_slot = None

        # Auto-resolve active period slot when "All Periods" is selected in Class Attendance
        if clean_mode == "CLASS" and p_uuid is None:
            cps_qs = ClassPeriodSlot.objects.filter(
                institution_id=institution_id,
                is_active=True,
                is_deleted=False,
            ).exclude(slot_type__in=["BREAK_TIFFIN", "PRAYER_BREAK"])
            class_scoped = (
                list(cps_qs.filter(student_class_id=student.student_class_id).order_by("period_order", "start_time"))
                if student.student_class_id
                else []
            )
            candidates = class_scoped or list(
                cps_qs.filter(student_class__isnull=True).order_by("period_order", "start_time")
            )
            if candidates:
                active_match = next(
                    (
                        c
                        for c in candidates
                        if c.start_time
                        and (not c.end_time or c.start_time <= local_time <= c.end_time)
                        and c.start_time <= local_time
                    ),
                    None,
                )
                chosen_cps = active_match or candidates[0]
                p_uuid = _ensure_period_slot_uuid(chosen_cps.id)

        period_slot = DynamicPeriodSlot.objects.filter(id=p_uuid).first() if p_uuid else None

        if session_slot_id and str(session_slot_id).upper() not in {"ALL", "DEFAULT", "NONE", "NULL", ""}:
            try:
                candidate_s = uuid.UUID(str(session_slot_id))
                session_slot = AttendanceSessionSlot.objects.filter(
                    id=candidate_s, institution_id=institution_id, is_deleted=False
                ).first()
                if session_slot:
                    s_uuid = session_slot.id
            except (ValueError, TypeError):
                s_uuid = None

        # Auto-resolve active residential checkpoint when "All Checkpoints" is selected
        if clean_mode == "RESIDENTIAL" and session_slot is None:
            res_qs = AttendanceSessionSlot.objects.filter(
                institution_id=institution_id,
                slot_type="RESIDENTIAL_PRAYER",
                is_active=True,
                is_deleted=False,
            )
            if student.student_class_id:
                res_candidates = list(
                    res_qs.filter(
                        Q(student_class_id=student.student_class_id) | Q(student_class__isnull=True)
                    ).order_by("order_rank", "start_time")
                )
            else:
                res_candidates = list(res_qs.order_by("order_rank", "start_time"))
            if res_candidates:
                started = [c for c in res_candidates if c.start_time and c.start_time <= local_time]
                session_slot = started[-1] if started else res_candidates[0]
                s_uuid = session_slot.id

        resolved_attendance_status = _determine_student_qr_status(
            punch_dt, policy, clean_mode, period_slot, session_slot
        )

        lookup_kwargs: Dict[str, Any] = {"student": student, "date": local_date}
        if s_uuid:
            lookup_kwargs["session_slot_id"] = s_uuid
        elif p_uuid:
            lookup_kwargs["period_slot_id"] = p_uuid
        else:
            lookup_kwargs["period_slot__isnull"] = True
            lookup_kwargs["session_slot__isnull"] = True

        existing_att = StudentAttendance.objects.filter(**lookup_kwargs).first()
        source_tag = f"QR_{clean_channel}"[:64]
        conductor_teacher = (
            recorded_by.teacher_profile
            if getattr(recorded_by, "is_authenticated", False) and hasattr(recorded_by, "teacher_profile")
            else None
        )

        if existing_att:
            existing_att.status = resolved_attendance_status
            existing_att.student_class = student.student_class
            if not existing_att.in_time:
                existing_att.in_time = local_time
            existing_att.source = source_tag
            if conductor_teacher:
                existing_att.taken_by_teacher = conductor_teacher
            if getattr(recorded_by, "is_authenticated", False):
                existing_att.marked_by = recorded_by
            existing_att.save()
        else:
            StudentAttendance.objects.create(
                student=student,
                student_class=student.student_class,
                period_slot_id=p_uuid,
                session_slot_id=s_uuid,
                date=local_date,
                status=resolved_attendance_status,
                in_time=local_time,
                taken_by_teacher=conductor_teacher,
                marked_by=recorded_by if getattr(recorded_by, "is_authenticated", False) else None,
                source=source_tag,
            )
        notes_summary = f"{clean_mode.title()} marked {resolved_attendance_status}"

    elif clean_mode == "STAFF":
        if not staff:
            return {
                "success": False,
                "status": "ENTITY_MISMATCH",
                "client_scan_id": clean_scan_id,
                "verification_method": verified["verification_method"],
                "mode": clean_mode,
                "direction": None,
                "attendance_status": None,
                "message": "Staff Daily Attendance mode requires a Staff QR card.",
                "person": _serialize_person_summary(student, None),
                "punch_time": punch_dt.isoformat(),
            }

        existing_staff_att = StaffAttendance.objects.filter(staff=staff, date=local_date).first()
        late_cutoff = policy.staff_late_start_time
        if isinstance(late_cutoff, str) and late_cutoff:
            try:
                late_cutoff = datetime.strptime(late_cutoff[:5], "%H:%M").time()
            except ValueError:
                late_cutoff = None
        is_late = bool(late_cutoff and local_time > late_cutoff)
        source_tag = f"QR_{clean_channel}"[:64]

        if existing_staff_att:
            if resolved_direction == "EXIT" or existing_staff_att.in_time:
                existing_staff_att.out_time = local_time
                resolved_direction = "EXIT"
            else:
                existing_staff_att.in_time = local_time
                existing_staff_att.status = "LATE" if is_late else "PRESENT"
                resolved_direction = "ENTRY"
            existing_staff_att.source = source_tag
            existing_staff_att.save()
            resolved_attendance_status = existing_staff_att.status
        else:
            resolved_attendance_status = "LATE" if is_late else "PRESENT"
            resolved_direction = "ENTRY"
            StaffAttendance.objects.create(
                staff=staff,
                date=local_date,
                in_time=local_time,
                status=resolved_attendance_status,
                source=source_tag,
            )
        notes_summary = f"Staff {resolved_direction} ({resolved_attendance_status})"

    elif clean_mode == "HEADCOUNT":
        if not student or not headcount_session_id:
            return {
                "success": False,
                "status": "INVALID_CONTEXT",
                "client_scan_id": clean_scan_id,
                "verification_method": verified["verification_method"],
                "mode": clean_mode,
                "direction": None,
                "attendance_status": None,
                "message": "Headcount mode requires an active session and a Student QR card.",
                "person": _serialize_person_summary(student, staff),
                "punch_time": punch_dt.isoformat(),
            }

        headcount = AdHocHeadcountSession.objects.select_for_update().filter(
            id=headcount_session_id, institution_id=institution_id
        ).first()
        if not headcount:
            return {
                "success": False,
                "status": "SESSION_NOT_FOUND",
                "client_scan_id": clean_scan_id,
                "verification_method": verified["verification_method"],
                "mode": clean_mode,
                "direction": None,
                "attendance_status": None,
                "message": "Selected Ad-Hoc Headcount session was not found.",
                "person": _serialize_person_summary(student, staff),
                "punch_time": punch_dt.isoformat(),
            }

        verified_list = list(headcount.verified_student_ids or [])
        if student.id not in verified_list:
            verified_list.append(student.id)
            headcount.verified_student_ids = verified_list
            headcount.total_verified = len(verified_list)
            headcount.save(update_fields=["verified_student_ids", "total_verified"])
        resolved_attendance_status = "PRESENT"
        notes_summary = f"Verified in headcount ({headcount.total_verified}/{headcount.total_expected})"

    # 7. Persist immutable punch audit trail
    punch_type = "CHECK_OUT" if resolved_direction == "EXIT" else "CHECK_IN"
    RawAttendancePunchLog.objects.create(
        institution_id=institution_id,
        device=device,
        client_scan_id=clean_scan_id,
        scan_channel=clean_channel,
        verification_method=verified["verification_method"],
        cooldown_suppressed=False,
        user_pin_or_card=identifier_key,
        punch_timestamp=punch_dt,
        punch_type=punch_type,
        raw_payload={"mode": clean_mode, "raw": raw_payload, "device_name": device_name},
        is_processed=True,
        matched_student=student,
        matched_teacher=matched_teacher,
        matched_staff=staff,
        processing_notes=notes_summary[:255],
    )

    return {
        "success": True,
        "status": "MARKED",
        "client_scan_id": clean_scan_id,
        "verification_method": verified["verification_method"],
        "mode": clean_mode,
        "direction": resolved_direction if clean_mode in ("GATE", "STAFF") else None,
        "attendance_status": resolved_attendance_status,
        "period_slot_id": str(p_uuid) if clean_mode == "CLASS" and p_uuid else None,
        "session_slot_id": str(s_uuid) if clean_mode == "RESIDENTIAL" and s_uuid else None,
        "message": notes_summary,
        "person": _serialize_person_summary(student, staff),
        "punch_time": punch_dt.isoformat(),
    }
