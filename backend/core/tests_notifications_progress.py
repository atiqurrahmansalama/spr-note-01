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
    StaffProfile,
    Student,
    StudentClass,
    StudentDailyReport,
    User,
)
from core.notifications import notify_report_saved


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
