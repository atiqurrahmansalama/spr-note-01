"""
Enterprise QR Attendance Signing, Tenant Isolation & Cooldown Unit Tests
"""

import time
from datetime import timedelta
from django.test import TestCase
from django.utils import timezone

from core.models import (
    AcademicInstitution,
    AttendancePolicySetting,
    GateEntryExitLog,
    RawAttendancePunchLog,
    StaffAttendance,
    StaffProfile,
    Student,
    StudentAttendance,
    User,
)
from core.services.qr_attendance_service import (
    generate_entity_qr_payload,
    parse_and_verify_qr_payload,
    process_qr_attendance_scan,
)


class QrAttendanceEnterpriseTests(TestCase):
    def setUp(self):
        self.inst_a = AcademicInstitution.objects.create(name="Alpha Madrasa", slug="alpha-madrasa")
        self.inst_b = AcademicInstitution.objects.create(name="Beta Madrasa", slug="beta-madrasa")

        self.student_a = Student.objects.create(
            institution=self.inst_a,
            uniq_id="STD-2026-0001",
            name="Abdullah Al Mamun",
            name_en="Abdullah Al Mamun",
            roll_number=1,
            qr_token_version=1,
        )

        self.staff_user = User.objects.create_user(
            phone_number="+8801700001122",
            password="pass1234",
            name="Ustadh Tariq",
        )
        self.staff_a = StaffProfile.objects.create(
            user=self.staff_user,
            institution=self.inst_a,
            employee_id="EMP-2026-0001",
            designation="Senior Teacher",
            qr_token_version=1,
        )

    def test_signed_static_and_dynamic_tokens_enforce_hmac_and_tenant_isolation(self):
        signed = generate_entity_qr_payload(
            institution_id=self.inst_a.id,
            entity_kind="STUDENT",
            identifier=self.student_a.uniq_id,
            token_version=1,
            dynamic=False,
        )
        ok = parse_and_verify_qr_payload(signed["payload"], expected_institution_id=self.inst_a.id)
        self.assertTrue(ok["valid"])
        self.assertEqual(ok["verification_method"], "SIGNED_STATIC")
        self.assertEqual(ok["identifier"], self.student_a.uniq_id)

        # Tampered signature must fail
        tampered = signed["payload"][:-4] + "ZZZZ"
        bad = parse_and_verify_qr_payload(tampered, expected_institution_id=self.inst_a.id)
        self.assertFalse(bad["valid"])

        # Cross-tenant scan must fail explicitly
        cross = parse_and_verify_qr_payload(signed["payload"], expected_institution_id=self.inst_b.id)
        self.assertFalse(cross["valid"])
        self.assertTrue(cross["cross_tenant_rejected"])

        # Expired dynamic TOTP token must fail
        expired_payload = f"SPRQRD1:S:{self.inst_a.id}:{self.student_a.uniq_id}:1:{int(time.time()) - 120}:BAD"
        exp_check = parse_and_verify_qr_payload(expired_payload, expected_institution_id=self.inst_a.id)
        self.assertFalse(exp_check["valid"])

    def test_gate_auto_toggle_cooldown_and_idempotency(self):
        AttendancePolicySetting.objects.create(
            institution=self.inst_a,
            qr_cooldown_seconds=60,
            qr_gate_auto_toggle_direction=True,
        )
        badge = generate_entity_qr_payload(
            institution_id=self.inst_a.id,
            entity_kind="STUDENT",
            identifier=self.student_a.uniq_id,
            token_version=1,
        )["payload"]

        t0 = timezone.now() - timedelta(minutes=5)
        first = process_qr_attendance_scan(
            institution_id=self.inst_a.id,
            raw_payload=badge,
            mode="GATE",
            scan_channel="CAMERA",
            direction="AUTO",
            client_scan_id="scan-uuid-1",
            scanned_at=t0,
        )
        self.assertTrue(first["success"])
        self.assertEqual(first["status"], "MARKED")
        self.assertEqual(first["direction"], "ENTRY")

        # Duplicate client_scan_id must replay idempotently without creating second log
        replay = process_qr_attendance_scan(
            institution_id=self.inst_a.id,
            raw_payload=badge,
            mode="GATE",
            scan_channel="CAMERA",
            direction="AUTO",
            client_scan_id="scan-uuid-1",
            scanned_at=t0,
        )
        self.assertEqual(replay["status"], "IDEMPOTENT_REPLAY")
        self.assertEqual(GateEntryExitLog.objects.filter(institution=self.inst_a).count(), 1)

        # Second scan within 60s cooldown must be suppressed
        within_cooldown = process_qr_attendance_scan(
            institution_id=self.inst_a.id,
            raw_payload=badge,
            mode="GATE",
            scan_channel="USB_HID",
            direction="AUTO",
            client_scan_id="scan-uuid-2",
            scanned_at=t0 + timedelta(seconds=20),
        )
        self.assertEqual(within_cooldown["status"], "COOLDOWN_SKIPPED")
        self.assertEqual(GateEntryExitLog.objects.filter(institution=self.inst_a).count(), 1)

        # Third scan after cooldown automatically toggles EXIT
        after_cooldown = process_qr_attendance_scan(
            institution_id=self.inst_a.id,
            raw_payload=badge,
            mode="GATE",
            scan_channel="USB_HID",
            direction="AUTO",
            client_scan_id="scan-uuid-3",
            scanned_at=t0 + timedelta(seconds=120),
        )
        self.assertTrue(after_cooldown["success"])
        self.assertEqual(after_cooldown["direction"], "EXIT")
        self.assertEqual(GateEntryExitLog.objects.filter(institution=self.inst_a).count(), 2)

    def test_class_and_staff_qr_attendance_and_revocation(self):
        student_badge = generate_entity_qr_payload(
            institution_id=self.inst_a.id,
            entity_kind="STUDENT",
            identifier=self.student_a.uniq_id,
            token_version=1,
        )["payload"]
        res_stu = process_qr_attendance_scan(
            institution_id=self.inst_a.id,
            raw_payload=student_badge,
            mode="CLASS",
            scan_channel="CAMERA",
            client_scan_id="class-scan-1",
        )
        self.assertTrue(res_stu["success"])
        self.assertEqual(StudentAttendance.objects.filter(student=self.student_a).count(), 1)

        # Rotating token version must immediately revoke older card
        self.student_a.qr_token_version = 2
        self.student_a.save(update_fields=["qr_token_version"])
        revoked = process_qr_attendance_scan(
            institution_id=self.inst_a.id,
            raw_payload=student_badge,
            mode="CLASS",
            scan_channel="CAMERA",
            client_scan_id="class-scan-2",
        )
        self.assertFalse(revoked["success"])
        self.assertEqual(revoked["status"], "REVOKED")

        # Staff daily attendance scan
        staff_badge = generate_entity_qr_payload(
            institution_id=self.inst_a.id,
            entity_kind="STAFF",
            identifier=self.staff_a.employee_id,
            token_version=1,
        )["payload"]
        res_stf = process_qr_attendance_scan(
            institution_id=self.inst_a.id,
            raw_payload=staff_badge,
            mode="STAFF",
            scan_channel="USB_HID",
            client_scan_id="staff-scan-1",
        )
        self.assertTrue(res_stf["success"])
        self.assertEqual(StaffAttendance.objects.filter(staff=self.staff_a).count(), 1)
        self.assertEqual(RawAttendancePunchLog.objects.filter(institution=self.inst_a).count(), 2)
