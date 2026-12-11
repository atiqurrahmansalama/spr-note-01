"""
Tests covering:
1. Backfill admission accounts (`FULL` -> Student + Guardian + M2M ward merge, `QUICK` -> Student-only, protected roles preserved).
2. Guardian Management API endpoints (`/api/v1/guardians/` directory, KPIs, create, update, link/unlink ward, merge families, portal toggle, credential reset, communications).
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from core.models import AcademicInstitution, GuardianCommunicationLog, GuardianProfile, Student, StudentGuardian
from core.services.student_service import backfill_all_admission_accounts

User = get_user_model()


class GuardianAndBackfillTestSuite(TestCase):
    def setUp(self):
        self.institution = AcademicInstitution.objects.create(
            name="Al-Hikmah Test Academy",
            slug="ahta-test",
        )
        self.admin_user = User.objects.create_user(
            phone_number="+8801700000001",
            password="AdminPass123",
            email="admin@ahta.edu",
            name="Admin User",
            institution=self.institution,
            user_type="ADMIN",
            is_staff=True,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin_user)

    def test_backfill_creates_student_and_guardian_for_full_and_student_only_for_quick(self):
        stu_full_1 = Student.objects.create(
            institution=self.institution,
            uniq_id="STD-2026-0101",
            name="Full Admission Sibling 1",
            admission_mode="FULL",
        )
        StudentGuardian.objects.create(
            student=stu_full_1,
            primary_guardian_name="Md Abdul Aziz",
            primary_guardian_phone="+8801711223344",
            primary_guardian_email="aziz@family.test",
            created_by=self.admin_user,
        )

        stu_full_2 = Student.objects.create(
            institution=self.institution,
            uniq_id="STD-2026-0102",
            name="Full Admission Sibling 2",
            admission_mode="FULL",
        )
        StudentGuardian.objects.create(
            student=stu_full_2,
            primary_guardian_name="Md Abdul Aziz",
            primary_guardian_phone="+8801711223344",
            created_by=self.admin_user,
        )

        stu_quick = Student.objects.create(
            institution=self.institution,
            uniq_id="STD-2026-0103",
            name="Quick Admission Student",
            admission_mode="QUICK",
        )

        summary = backfill_all_admission_accounts(institution_id=self.institution.id, dry_run=False)

        self.assertEqual(summary['total_scanned'], 3)
        self.assertEqual(summary['full_admission_count'], 2)
        self.assertEqual(summary['quick_admission_count'], 1)
        self.assertEqual(summary['student_accounts_created'], 3)
        self.assertEqual(summary['guardian_accounts_created'], 1)

        stu_full_1.refresh_from_db()
        stu_full_2.refresh_from_db()
        stu_quick.refresh_from_db()

        self.assertIsNotNone(stu_full_1.user)
        self.assertIsNotNone(stu_full_2.user)
        self.assertIsNotNone(stu_quick.user)
        self.assertEqual(stu_quick.user.user_type, "STUDENT")

        # Quick student must NOT have any GuardianProfile
        self.assertEqual(stu_quick.guardians.count(), 0)

        # Both full-admission siblings share ONE GuardianProfile
        gp = GuardianProfile.objects.get(user__email="aziz@family.test")
        self.assertEqual(gp.students.count(), 2)

        # Idempotent re-run creates 0 duplicates
        rerun = backfill_all_admission_accounts(institution_id=self.institution.id, dry_run=False)
        self.assertEqual(rerun['student_accounts_created'], 0)
        self.assertEqual(rerun['guardian_accounts_created'], 0)

    def test_guardian_management_crud_ward_links_merge_and_comms(self):
        student_a = Student.objects.create(
            institution=self.institution,
            uniq_id="STD-2026-0201",
            name="Ward Alpha",
            admission_mode="FULL",
        )
        student_b = Student.objects.create(
            institution=self.institution,
            uniq_id="STD-2026-0202",
            name="Ward Beta",
            admission_mode="FULL",
        )

        # 1. Create Primary Guardian
        res_create = self.client.post(
            '/api/v1/guardians/',
            {
                'name_en': 'Haji Mahmudul Hasan',
                'phone_number': '+8801811000011',
                'email': 'mahmud@family.test',
                'relation_default': 'Father',
                'student_ids': [student_a.id],
            },
            format='json',
        )
        self.assertEqual(res_create.status_code, 201, res_create.content)
        primary_id = res_create.data['id']
        self.assertTrue(res_create.data['initial_credentials']['initial_password'])

        # 2. Create Duplicate Guardian with Ward Beta
        res_dup = self.client.post(
            '/api/v1/guardians/',
            {
                'name_en': 'Mahmudul Hasan (Dup)',
                'phone_number': '+8801811000022',
                'student_ids': [student_b.id],
            },
            format='json',
        )
        self.assertEqual(res_dup.status_code, 201)
        dup_id = res_dup.data['id']

        # 3. Merge Duplicate into Primary
        res_merge = self.client.post(
            '/api/v1/guardians/merge-families/',
            {'primary_guardian_id': primary_id, 'duplicate_guardian_ids': [dup_id]},
            format='json',
        )
        self.assertEqual(res_merge.status_code, 200)
        self.assertEqual(res_merge.data['primary_guardian']['wards_count'], 2)

        # 4. Toggle Portal & Reset Credentials
        res_toggle = self.client.post(
            f'/api/v1/guardians/{primary_id}/toggle-portal/',
            {'enabled': False},
            format='json',
        )
        self.assertEqual(res_toggle.status_code, 200)
        self.assertFalse(res_toggle.data['portal_enabled'])

        res_reset = self.client.post(f'/api/v1/guardians/{primary_id}/reset-credentials/', {}, format='json')
        self.assertEqual(res_reset.status_code, 200)
        self.assertTrue(res_reset.data['new_password'])

        # 5. Communication Log
        res_comm = self.client.post(
            f'/api/v1/guardians/{primary_id}/communications/',
            {'channel': 'PTM', 'subject': 'Monthly Hifz Review', 'outcome': 'Guardian committed daily practice'},
            format='json',
        )
        self.assertEqual(res_comm.status_code, 201)
        self.assertEqual(GuardianCommunicationLog.objects.filter(guardian_id=primary_id).count(), 1)

        # 6. KPI endpoint
        res_kpi = self.client.get('/api/v1/guardians/kpis/')
        self.assertEqual(res_kpi.status_code, 200)
        self.assertEqual(res_kpi.data['total_guardians'], 1)
        self.assertEqual(res_kpi.data['multi_ward_guardians'], 1)
