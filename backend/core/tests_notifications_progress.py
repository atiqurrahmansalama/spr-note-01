"""
Tests verifying automatic multi-recipient notifications (Student, Class Teacher, Guardian)
when a StudentDailyReport is saved ("Add to Record").
"""

from django.test import TestCase
from django.utils import timezone

from core.models import (
    AcademicDepartment,
    AcademicInstitution,
    ClassSection,
    GuardianProfile,
    InAppNotification,
    NotificationTemplate,
    NotificationTriggerRule,
    StaffProfile,
    Student,
    StudentClass,
    StudentDailyReport,
    User,
)
from core.notifications import notify_new_admission, notify_report_saved


class DailyReportNotificationTests(TestCase):
    def setUp(self):
        self.inst = AcademicInstitution.objects.create(
            name="Notification Test Academy",
            slug="notif-test-academy",
        )
        self.dept = AcademicDepartment.objects.create(
            institution=self.inst,
            name="Hifz Department",
            code="HIFZ",
        )
        self.class_teacher_user = User.objects.create_user(
            phone_number="+8801711000001",
            password="pass1234",
            name="Ustadh Ahmad",
            user_type="TEACHER",
            institution=self.inst,
        )
        self.section_teacher_user = User.objects.create_user(
            phone_number="+8801711000002",
            password="pass1234",
            name="Ustadh Bilal",
            user_type="TEACHER",
            institution=self.inst,
        )
        self.section_staff = StaffProfile.objects.create(
            user=self.section_teacher_user,
            institution=self.inst,
            employee_id="EMP-N-002",
            designation="Section In-Charge",
        )
        self.student_user = User.objects.create_user(
            phone_number="+8801711000003",
            password="pass1234",
            name="Tariq Student",
            user_type="STUDENT",
            institution=self.inst,
        )
        self.guardian_user = User.objects.create_user(
            phone_number="+8801711000004",
            password="pass1234",
            name="Karim Guardian",
            user_type="GUARDIAN",
            institution=self.inst,
        )

        self.cls = StudentClass.objects.create(
            department=self.dept,
            name="Hifz Class A",
            class_teacher=self.class_teacher_user,
        )
        self.section = ClassSection.objects.create(
            student_class=self.cls,
            section_name="Halqa 1",
            class_teacher=self.section_staff,
        )
        self.student = Student.objects.create(
            institution=self.inst,
            uniq_id="STD-N-0001",
            name="Tariq Student",
            name_en="Tariq Student",
            student_class=self.cls,
            section=self.section,
            user=self.student_user,
        )
        self.guardian = GuardianProfile.objects.create(
            user=self.guardian_user,
            institution=self.inst,
            name_en="Karim Guardian",
        )
        self.guardian.students.add(self.student)

    def test_add_to_record_notifies_student_class_teacher_and_guardian_ids(self):
        # Super Admin Global Default template enables automated DAILY_REPORT_SAVED dispatch
        NotificationTemplate.objects.create(
            institution=None,
            is_global_default=True,
            is_system_default=True,
            event_type="DAILY_REPORT_SAVED",
            scope_id="daily_report",
            name="Global Daily Report Template",
            subject="Daily Report for {{student_name}}",
            body="Report submitted for {{student_name}} at {{institution_name}}.",
            default_channels=["IN_APP"],
        )
        report = StudentDailyReport.objects.create(
            student=self.student,
            student_name=self.student.name,
            student_class=self.cls,
            section=self.section,
            department=self.dept,
            date=timezone.now(),
            session_name="Sabaq",
            status="Present",
            total_page=3,
            total_mistake=1,
            total_stuck=0,
        )

        notify_report_saved(report, action="CREATED")

        recipient_ids = set(
            InAppNotification.objects.filter(institution=self.inst).values_list(
                "recipient_id", flat=True
            )
        )
        self.assertIn(self.student_user.id, recipient_ids)
        self.assertIn(self.class_teacher_user.id, recipient_ids)
        self.assertIn(self.section_teacher_user.id, recipient_ids)
        self.assertIn(self.guardian_user.id, recipient_ids)


class NewAdmissionTriggerNotificationTests(TestCase):
    def setUp(self):
        self.inst = AcademicInstitution.objects.create(
            name="Admission Test Academy",
            slug="admission-test-academy",
        )
        self.dept = AcademicDepartment.objects.create(
            institution=self.inst,
            name="Hifz Department",
            code="HIFZ",
        )
        self.cls = StudentClass.objects.create(
            department=self.dept,
            name="Nazira Class",
        )
        self.guardian_user = User.objects.create_user(
            phone_number="+8801722000001",
            password="pass1234",
            name="Rahim Guardian",
            user_type="GUARDIAN",
            institution=self.inst,
        )
        self.student = Student.objects.create(
            institution=self.inst,
            uniq_id="STD-ADM-0001",
            name="Yusuf Ali",
            name_en="Yusuf Ali",
            student_class=self.cls,
        )
        self.guardian = GuardianProfile.objects.create(
            user=self.guardian_user,
            institution=self.inst,
            name_en="Rahim Guardian",
        )
        self.guardian.students.add(self.student)

    def test_new_admission_respects_trigger_template_and_enabled_state(self):
        tpl = NotificationTemplate.objects.create(
            institution=self.inst,
            event_type="NEW_ADMISSION",
            scope_id="new_admission",
            name="Custom Welcome Template",
            subject="Confirmed: {{student_name}}",
            body="Welcome {{student_name}} ({{student_id}}) to {{class_name}}!",
            default_channels=["IN_APP"],
        )
        rule = NotificationTriggerRule.objects.create(
            institution=self.inst,
            event_type="NEW_ADMISSION",
            target_recipient_role="GUARDIAN",
            channels=["IN_APP"],
            is_enabled=True,
            template=tpl,
        )

        notify_new_admission(self.student)
        notifs = InAppNotification.objects.filter(
            institution=self.inst, recipient=self.guardian_user
        )
        self.assertEqual(notifs.count(), 1)
        self.assertIn("Yusuf Ali", notifs.first().message)
        self.assertIn("Nazira Class", notifs.first().message)

        # Disabled trigger rule must suppress dispatch cleanly
        rule.is_enabled = False
        rule.save(update_fields=["is_enabled"])
        notify_new_admission(self.student)
        self.assertEqual(
            InAppNotification.objects.filter(
                institution=self.inst, recipient=self.guardian_user
            ).count(),
            1,
        )


class TemplateQuickTestSelfTests(TestCase):
    def setUp(self):
        from rest_framework.test import APIClient

        self.inst = AcademicInstitution.objects.create(
            name="Self Test Academy",
            slug="self-test-academy",
        )
        self.admin_user = User.objects.create_user(
            phone_number="+8801733000001",
            password="pass1234",
            name="Campus Admin",
            user_type="ADMIN",
            institution=self.inst,
        )
        self.other_user = User.objects.create_user(
            phone_number="+8801733000002",
            password="pass1234",
            name="Other Guardian",
            user_type="GUARDIAN",
            institution=self.inst,
        )
        self.template = NotificationTemplate.objects.create(
            institution=self.inst,
            event_type="NEW_ADMISSION",
            scope_id="new_admission",
            name="Self Test Welcome",
            subject="Welcome {{student_name}}",
            body="Hello from {{institution_name}}!",
            default_channels=["IN_APP"],
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin_user)

    def test_quick_test_send_self_targets_only_authenticated_admin(self):
        response = self.client.post(
            f"/api/v1/notifications/templates/{self.template.id}/test-send-self/",
            {},
            format="json",
            HTTP_X_INSTITUTION_ID=str(self.inst.id),
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data.get("recipient_id"), str(self.admin_user.id))

        admin_notifs = InAppNotification.objects.filter(
            institution=self.inst, recipient=self.admin_user
        )
        other_notifs = InAppNotification.objects.filter(
            institution=self.inst, recipient=self.other_user
        )
        self.assertEqual(admin_notifs.count(), 1)
        self.assertTrue(admin_notifs.first().title.startswith("[TEST]"))
        self.assertEqual(other_notifs.count(), 0)

    def test_multilingual_template_resolves_requested_locale_and_falls_back(self):
        tpl = NotificationTemplate.objects.create(
            institution=self.inst,
            event_type="NEW_ADMISSION",
            scope_id="new_admission",
            name="Welcome Template",
            name_i18n={"en": "Welcome Template", "bn": "স্বাগতম টেমপ্লেট"},
            subject="Welcome {{student_name}}",
            subject_i18n={"en": "Welcome {{student_name}}", "bn": "স্বাগতম {{student_name}}"},
            body="English body for {{institution_name}}",
            body_i18n={
                "en": "English body for {{institution_name}}",
                "bn": "বাংলা বার্তা {{institution_name}}",
            },
            default_channels=["IN_APP"],
        )

        # Bengali request must deliver Bengali body
        res_bn = self.client.post(
            f"/api/v1/notifications/templates/{tpl.id}/test-send-self/",
            {"language": "bn"},
            format="json",
            HTTP_X_INSTITUTION_ID=str(self.inst.id),
        )
        self.assertEqual(res_bn.status_code, 200)
        self.assertEqual(res_bn.data.get("language"), "bn")
        bn_notif = InAppNotification.objects.filter(
            institution=self.inst, recipient=self.admin_user
        ).order_by("-created_at").first()
        self.assertIn("বাংলা বার্তা", bn_notif.message)

        # Missing locale (Urdu) must fall back cleanly to English
        res_ur = self.client.post(
            f"/api/v1/notifications/templates/{tpl.id}/test-send-self/",
            {"language": "ur"},
            format="json",
            HTTP_X_INSTITUTION_ID=str(self.inst.id),
        )
        self.assertEqual(res_ur.status_code, 200)
        ur_notif = InAppNotification.objects.filter(
            institution=self.inst, recipient=self.admin_user
        ).order_by("-created_at").first()
        self.assertIn("English body", ur_notif.message)

    def test_global_default_template_permissions_and_fallback(self):
        from core.notifications import dispatch_notification

        global_tpl = NotificationTemplate.objects.create(
            institution=None,
            is_global_default=True,
            is_system_default=True,
            event_type="DAILY_REPORT_SAVED",
            scope_id="daily_report",
            name="Global Report Default",
            subject="Global Subject",
            body="Global body for {{institution_name}}",
            default_channels=["IN_APP"],
        )

        # Campus admin must NOT edit or delete a global default template
        patch_res = self.client.patch(
            f"/api/v1/notifications/templates/{global_tpl.id}/",
            {"name": "Tampered"},
            format="json",
            HTTP_X_INSTITUTION_ID=str(self.inst.id),
        )
        self.assertEqual(patch_res.status_code, 403)

        del_res = self.client.delete(
            f"/api/v1/notifications/templates/{global_tpl.id}/",
            HTTP_X_INSTITUTION_ID=str(self.inst.id),
        )
        self.assertEqual(del_res.status_code, 403)

        # Dispatch with no tenant template falls back to global default template
        res = dispatch_notification(
            institution=self.inst,
            event_type="DAILY_REPORT_SAVED",
            recipient_user=self.admin_user,
            forced_channels=["IN_APP"],
        )
        self.assertEqual(res.get("status"), "COMPLETED")
        self.assertIn("Global body", res.get("resolved_body", ""))

        # Dispatch with neither tenant nor global template skips cleanly (zero hardcoded fallback)
        global_tpl.delete()
        skipped = dispatch_notification(
            institution=self.inst,
            event_type="FEE_INVOICE_DUE",
            recipient_user=self.admin_user,
            forced_channels=["IN_APP"],
        )
        self.assertEqual(skipped.get("status"), "skipped")
