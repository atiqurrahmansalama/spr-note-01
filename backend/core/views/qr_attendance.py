"""
Enterprise QR Attendance ViewSet
================================
Handles real-time camera & USB HID scans, idempotent offline batch synchronization,
tenant-scoped offline roster caching, dynamic/static ID badge QR issuance, and
revocation version rotation.
"""

from datetime import datetime
from django.db import transaction
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.models import (
    AttendancePolicySetting,
    BiometricDevice,
    RawAttendancePunchLog,
    StaffProfile,
    Student,
)
from core.permissions import IsInstitutionAdmin
from core.serializers.attendance import RawAttendancePunchLogSerializer
from core.services import get_scoped_tenant_id
from core.services.qr_attendance_service import (
    generate_entity_qr_payload,
    process_qr_attendance_scan,
)


def _parse_iso_datetime(raw_value):
    if not raw_value:
        return None
    try:
        cleaned = str(raw_value).strip().replace("Z", "+00:00")
        return datetime.fromisoformat(cleaned)
    except Exception:
        return None


class QrAttendanceViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def _resolve_tenant(self, request):
        return (
            get_scoped_tenant_id(request)
            or request.query_params.get("institution_id")
            or request.data.get("institution_id")
            or getattr(request.user, "institution_id", None)
        )

    @action(detail=False, methods=["post"], url_path="scan")
    def scan(self, request):
        """Process a single real-time QR or barcode attendance scan."""
        tenant_id = self._resolve_tenant(request)
        if not tenant_id:
            return Response(
                {"error": "No active institution scope."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payload_str = (
            request.data.get("payload")
            or request.data.get("qr_payload")
            or request.data.get("barcode")
            or ""
        )
        device = None
        device_id = request.data.get("device_id")
        if device_id:
            device = BiometricDevice.objects.filter(
                id=device_id, institution_id=tenant_id, is_active=True
            ).first()

        result = process_qr_attendance_scan(
            institution_id=tenant_id,
            raw_payload=str(payload_str),
            mode=request.data.get("mode", "GATE"),
            scan_channel=request.data.get("scan_channel", "CAMERA"),
            direction=request.data.get("direction", "AUTO"),
            device_name=request.data.get("device_name", "QR Terminal"),
            device=device,
            period_slot_id=request.data.get("period_slot_id"),
            session_slot_id=request.data.get("session_slot_id"),
            headcount_session_id=request.data.get("headcount_session_id"),
            class_id=request.data.get("class_id"),
            entity_scope=request.data.get("entity_scope"),
            allowed_entity_ids=request.data.get("allowed_entity_ids"),
            client_scan_id=str(request.data.get("client_scan_id") or "").strip(),
            scanned_at=_parse_iso_datetime(request.data.get("scanned_at")),
            recorded_by=request.user,
        )
        return Response(result, status=status.HTTP_200_OK)

    @action(detail=False, methods=["post"], url_path="batch-sync")
    def batch_sync(self, request):
        """Idempotently flush offline-queued QR attendance scans in order."""
        tenant_id = self._resolve_tenant(request)
        if not tenant_id:
            return Response(
                {"error": "No active institution scope."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        scans = request.data.get("scans") or []
        if not isinstance(scans, list):
            return Response(
                {"error": "Field 'scans' must be a list."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        results = []
        succeeded = 0
        for item in scans:
            if not isinstance(item, dict):
                continue
            payload_str = (
                item.get("payload")
                or item.get("qr_payload")
                or item.get("barcode")
                or ""
            )
            outcome = process_qr_attendance_scan(
                institution_id=tenant_id,
                raw_payload=str(payload_str),
                mode=item.get("mode", "GATE"),
                scan_channel=item.get("scan_channel", "CAMERA"),
                direction=item.get("direction", "AUTO"),
                device_name=item.get("device_name", "Offline Sync"),
                period_slot_id=item.get("period_slot_id"),
                session_slot_id=item.get("session_slot_id"),
                headcount_session_id=item.get("headcount_session_id"),
                class_id=item.get("class_id"),
                entity_scope=item.get("entity_scope"),
                allowed_entity_ids=item.get("allowed_entity_ids"),
                client_scan_id=str(item.get("client_scan_id") or "").strip(),
                scanned_at=_parse_iso_datetime(item.get("scanned_at")),
                recorded_by=request.user,
            )
            results.append(outcome)
            if outcome.get("success"):
                succeeded += 1

        return Response(
            {
                "total": len(scans),
                "processed": succeeded,
                "results": results,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["get"], url_path="roster")
    def roster(self, request):
        """
        Return tenant-scoped student and staff roster items paired with HMAC-signed
        static QR badge payloads for instant offline lookup & ID card printing.
        """
        tenant_id = self._resolve_tenant(request)
        if not tenant_id:
            return Response(
                {"error": "No active institution scope."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        policy, _ = AttendancePolicySetting.objects.get_or_create(
            institution_id=tenant_id,
            defaults={"weekend_days": ["FRIDAY"], "default_mode": "DAILY_SINGLE"},
        )

        students_qs = (
            Student.objects.select_related("student_class", "section")
            .filter(institution_id=tenant_id, is_deleted=False)
            .order_by("student_class__name", "roll_number", "name_en")
        )
        staff_qs = (
            StaffProfile.objects.select_related("user", "department")
            .filter(institution_id=tenant_id, is_deleted=False, is_active=True)
            .order_by("rank_order", "employee_id")
        )

        students_data = []
        for s in students_qs:
            identifier = s.uniq_id or s.student_id_card_number or str(s.id)
            qr_info = generate_entity_qr_payload(
                institution_id=tenant_id,
                entity_kind="STUDENT",
                identifier=identifier,
                token_version=s.qr_token_version,
                dynamic=False,
            )
            photo_url = ""
            try:
                if s.photo:
                    photo_url = s.photo.url
            except Exception:
                photo_url = ""
            students_data.append(
                {
                    "entity_type": "STUDENT",
                    "id": s.id,
                    "identifier": identifier,
                    "student_id_card_number": s.student_id_card_number or "",
                    "roll_number": s.roll_number,
                    "class_id": str(s.student_class_id) if s.student_class_id else None,
                    "class_name": s.student_class.name if s.student_class else "",
                    "section_name": getattr(s.section, "section_name", "") if s.section else "",
                    "name": getattr(s, "name_en", "") or getattr(s, "name", "") or identifier,
                    "name_i18n": getattr(s, "name_i18n", None) or {},
                    "photo_url": photo_url,
                    "qr_token_version": s.qr_token_version,
                    "signed_qr": qr_info["payload"],
                }
            )

        staff_data = []
        for st in staff_qs:
            u = st.user
            full_name = (
                getattr(u, "name", "")
                or (f"{u.first_name or ''} {u.last_name or ''}".strip() if u else "")
                or (u.phone_number if u else "")
                or st.employee_id
            )
            qr_info = generate_entity_qr_payload(
                institution_id=tenant_id,
                entity_kind="STAFF",
                identifier=st.employee_id,
                token_version=st.qr_token_version,
                dynamic=False,
            )
            staff_data.append(
                {
                    "entity_type": "STAFF",
                    "id": str(st.id),
                    "identifier": st.employee_id,
                    "phone_number": u.phone_number if u else "",
                    "designation": st.designation or st.get_staff_type_display(),
                    "name": full_name,
                    "name_i18n": {"en": full_name, "bn": getattr(u, "name_bn", "") or ""} if u else {},
                    "photo_url": getattr(u, "avatar_url", "") or "",
                    "qr_token_version": st.qr_token_version,
                    "signed_qr": qr_info["payload"],
                }
            )

        return Response(
            {
                "institution_id": str(tenant_id),
                "policy": {
                    "qr_cooldown_seconds": policy.qr_cooldown_seconds,
                    "qr_allow_plain_id_fallback": policy.qr_allow_plain_id_fallback,
                    "qr_dynamic_ttl_seconds": policy.qr_dynamic_ttl_seconds,
                    "qr_gate_auto_toggle_direction": policy.qr_gate_auto_toggle_direction,
                },
                "students": students_data,
                "staff": staff_data,
                "generated_at": timezone.now().isoformat(),
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="issue-token")
    def issue_token(self, request):
        """
        Issue a static/dynamic QR payload or rotate `qr_token_version` to revoke
        lost/compromised printed badges.
        """
        tenant_id = self._resolve_tenant(request)
        if not tenant_id:
            return Response(
                {"error": "No active institution scope."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        entity_type = str(request.data.get("entity_type", "STUDENT")).upper()
        entity_id = request.data.get("entity_id")
        rotate = bool(request.data.get("rotate", False))
        dynamic = bool(request.data.get("dynamic", False))

        if rotate and not IsInstitutionAdmin().has_permission(request, self):
            return Response(
                {"error": "Only institution administrators can revoke and rotate ID badges."},
                status=status.HTTP_403_FORBIDDEN,
            )

        policy, _ = AttendancePolicySetting.objects.get_or_create(
            institution_id=tenant_id,
            defaults={"weekend_days": ["FRIDAY"], "default_mode": "DAILY_SINGLE"},
        )

        if entity_type == "STAFF":
            staff = StaffProfile.objects.filter(
                id=entity_id, institution_id=tenant_id, is_deleted=False
            ).first()
            if not staff:
                return Response({"error": "Staff record not found."}, status=status.HTTP_404_NOT_FOUND)
            if rotate:
                with transaction.atomic():
                    staff.qr_token_version = int(staff.qr_token_version or 1) + 1
                    staff.save(update_fields=["qr_token_version"])
            token_data = generate_entity_qr_payload(
                institution_id=tenant_id,
                entity_kind="STAFF",
                identifier=staff.employee_id,
                token_version=staff.qr_token_version,
                dynamic=dynamic,
                ttl_seconds=policy.qr_dynamic_ttl_seconds,
            )
            return Response(
                {**token_data, "entity_type": "STAFF", "identifier": staff.employee_id, "qr_token_version": staff.qr_token_version},
                status=status.HTTP_200_OK,
            )

        student = Student.objects.filter(
            id=entity_id, institution_id=tenant_id, is_deleted=False
        ).first()
        if not student:
            return Response({"error": "Student record not found."}, status=status.HTTP_404_NOT_FOUND)
        if rotate:
            with transaction.atomic():
                student.qr_token_version = int(student.qr_token_version or 1) + 1
                student.save(update_fields=["qr_token_version"])
        identifier = student.uniq_id or student.student_id_card_number or str(student.id)
        token_data = generate_entity_qr_payload(
            institution_id=tenant_id,
            entity_kind="STUDENT",
            identifier=identifier,
            token_version=student.qr_token_version,
            dynamic=dynamic,
            ttl_seconds=policy.qr_dynamic_ttl_seconds,
        )
        return Response(
            {**token_data, "entity_type": "STUDENT", "identifier": identifier, "qr_token_version": student.qr_token_version},
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["get"], url_path="logs")
    def logs(self, request):
        """Return recent tenant-scoped QR and hardware scanner audit logs."""
        tenant_id = self._resolve_tenant(request)
        if not tenant_id:
            return Response(
                {"error": "No active institution scope."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        limit = min(100, max(10, int(request.query_params.get("limit", 40) or 40)))
        qs = (
            RawAttendancePunchLog.objects.select_related(
                "device", "matched_student", "matched_teacher", "matched_staff", "matched_staff__user"
            )
            .filter(institution_id=tenant_id)
            .order_by("-punch_timestamp")[:limit]
        )
        return Response(RawAttendancePunchLogSerializer(qs, many=True).data, status=status.HTTP_200_OK)
