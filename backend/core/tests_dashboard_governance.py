"""
Dashboard Widget Governance, Cross-Admin Role Sync & Multi-Tenant Config Tests.
Verifies:
1. Second Administrator profile & token payloads expose structured role + role_code/role_id.
2. Authenticated non-superadmin users can read /api/v1/roles/ even when app_role_management is locked.
3. DashboardWorkspaceConfigView persists Widget Role & Academy Scopes and Role Templates in PostgreSQL,
   enforces multi-tenant isolation, and blocks non-admin writes.
"""

from unittest.mock import patch
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework import status

from core.models.iam import User, UserRole
from core.models.institutions import AcademicInstitution
from core.models.staff import StaffOnboardingToken, StaffProfile
from core.models.system import AppSection, AppSectionCategory, RoleSectionPermission


class DashboardGovernanceAndRoleSyncTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

        self.role_super, _ = UserRole.objects.get_or_create(
            code="SUPER_ADMIN",
            defaults={"name": "Super Admin", "hierarchy_level": 1, "is_system_role": True},
        )
        self.role_admin, _ = UserRole.objects.get_or_create(
            code="ADMIN",
            defaults={"name": "Administrator", "hierarchy_level": 2, "is_system_role": False},
        )
        self.role_teacher, _ = UserRole.objects.get_or_create(
            code="TEACHER",
            defaults={"name": "Teacher", "hierarchy_level": 5, "is_system_role": False},
        )

        self.inst_alpha = AcademicInstitution.objects.create(
            name="Darus Salam Islamic School",
            slug="darus-salam-test",
            is_active=True,
        )
        self.inst_beta = AcademicInstitution.objects.create(
            name="Other Academy",
            slug="other-academy-test",
            is_active=True,
        )

        self.super_admin = User.objects.create_superuser(
            phone_number="01700000001",
            password="Password123!",
            user_type="SUPER_ADMIN",
            role=self.role_super,
        )
        self.second_admin = User.objects.create_user(
            phone_number="01700000002",
            password="Password123!",
            user_type="ADMIN",
            role=self.role_admin,
            institution=self.inst_alpha,
            is_staff=True,
        )
        self.teacher = User.objects.create_user(
            phone_number="01700000003",
            password="Password123!",
            user_type="TEACHER",
            role=self.role_teacher,
            institution=self.inst_alpha,
        )

    def test_second_admin_profile_and_token_expose_structured_role_and_flat_code(self):
        self.client.force_authenticate(user=self.second_admin)
        res = self.client.get("/api/v1/user/profile/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsInstance(res.data["role"], dict)
        self.assertEqual(res.data["role"]["code"], "ADMIN")
        self.assertEqual(res.data["role_code"], "ADMIN")
        self.assertEqual(res.data["role_id"], self.role_admin.id)
        self.assertEqual(res.data["role_name"], "Administrator")
        self.assertTrue(res.data["is_academy_admin"])

        token_client = APIClient()
        token_res = token_client.post(
            "/api/v1/auth/token/",
            {"phone_number": "01700000002", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(token_res.status_code, status.HTTP_200_OK)
        user_payload = token_res.data["user"]
        self.assertIsInstance(user_payload["role"], dict)
        self.assertEqual(user_payload["role"]["code"], "ADMIN")
        self.assertEqual(user_payload["role_code"], "ADMIN")
        self.assertEqual(user_payload["role_id"], self.role_admin.id)
        self.assertTrue(user_payload["is_academy_admin"])

    @override_settings(STRICT_FEATURE_FLAGS=True)
    def test_roles_read_allowed_even_when_role_management_section_disabled(self):
        cat, _ = AppSectionCategory.objects.get_or_create(key="APP_MGMT", defaults={"title": "App Management"})
        sec, _ = AppSection.objects.get_or_create(
            section_key="app_role_management",
            defaults={"category": cat, "title": "Role Management", "is_globally_enabled": True},
        )
        user_mgmt_sec, _ = AppSection.objects.get_or_create(
            section_key="app_user_management",
            defaults={"category": cat, "title": "User Management", "is_globally_enabled": True},
        )
        RoleSectionPermission.objects.update_or_create(
            section=sec, role="ADMIN", defaults={"is_enabled": False}
        )
        RoleSectionPermission.objects.update_or_create(
            section=user_mgmt_sec, role="ADMIN", defaults={"is_enabled": False}
        )

        # Authenticated non-superadmin Admin & Teacher can still read role catalog for dashboard headers
        self.client.force_authenticate(user=self.second_admin)
        get_res = self.client.get("/api/v1/roles/")
        self.assertEqual(get_res.status_code, status.HTTP_200_OK)
        codes = [r["code"] for r in get_res.data]
        self.assertIn("ADMIN", codes)

        # Write mutations stay strictly gated by HasSectionAccess & IsAdminUserRole
        post_res = self.client.post("/api/v1/roles/", {"name": "Blocked Role", "code": "BLOCKED"})
        self.assertEqual(post_res.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.teacher)
        teacher_get_res = self.client.get("/api/v1/roles/")
        self.assertEqual(teacher_get_res.status_code, status.HTTP_200_OK)
        teacher_post_res = self.client.post("/api/v1/roles/", {"name": "Teacher Blocked", "code": "TBLOCKED"})
        self.assertEqual(teacher_post_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_cloud_workspace_template_sync_and_tenant_isolation(self):
        # 1. Super Admin configures ADMIN Default Template for Alpha Academy
        self.client.force_authenticate(user=self.super_admin)
        admin_template = [
            {"widgetId": "kpi_metrics", "order": 1, "colSpan": 4, "isVisible": True},
            {"widgetId": "attendance_pulse", "order": 2, "colSpan": 2, "isVisible": True},
        ]
        save_res = self.client.post(
            f"/api/v1/dashboard/config/?tenant_id={self.inst_alpha.id}",
            {
                "role_template": {"role": "ADMIN", "items": admin_template, "scope": "tenant"},
            },
            format="json",
        )
        self.assertEqual(save_res.status_code, status.HTTP_200_OK)
        self.assertNotIn("role_entitlements", save_res.data)
        self.assertNotIn("academy_overrides", save_res.data)

        # Save a separate template on inst_beta to verify tenant isolation
        beta_template = [
            {"widgetId": "kpi_metrics", "order": 1, "colSpan": 4, "isVisible": True},
        ]
        self.client.post(
            f"/api/v1/dashboard/config/?tenant_id={self.inst_beta.id}",
            {"role_template": {"role": "ADMIN", "items": beta_template, "scope": "tenant"}},
            format="json",
        )

        # 2. Second Admin (logged into inst_alpha from another browser/session) queries config
        self.client.force_authenticate(user=self.second_admin)
        # Even if passing inst_beta in query param, non-superadmin is locked to inst_alpha
        fetch_res = self.client.get(f"/api/v1/dashboard/config/?tenant_id={self.inst_beta.id}")
        self.assertEqual(fetch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(fetch_res.data["tenant_id"], str(self.inst_alpha.id))
        self.assertEqual(fetch_res.data["role_templates"]["ADMIN"], admin_template)
        self.assertNotIn("role_entitlements", fetch_res.data)
        self.assertNotIn("academy_overrides", fetch_res.data)
        self.assertNotIn("all_academy_overrides", fetch_res.data)

        # 3. Teacher cannot mutate dashboard templates
        self.client.force_authenticate(user=self.teacher)
        teacher_forbidden = self.client.post(
            "/api/v1/dashboard/config/",
            {"role_template": {"role": "TEACHER", "items": [], "scope": "tenant"}},
            format="json",
        )
        self.assertEqual(teacher_forbidden.status_code, status.HTTP_403_FORBIDDEN)

    def test_role_endpoints_and_profile_exclude_legacy_action_permissions_and_hierarchy(self):
        self.client.force_authenticate(user=self.second_admin)
        profile_res = self.client.get("/api/v1/user/profile/")
        self.assertEqual(profile_res.status_code, status.HTTP_200_OK)
        self.assertNotIn("hierarchy_level", profile_res.data["role"])
        self.assertNotIn("action_permissions", profile_res.data["role"])

        roles_res = self.client.get("/api/v1/roles/")
        self.assertEqual(roles_res.status_code, status.HTTP_200_OK)
        self.assertGreater(len(roles_res.data), 0)
        for role_item in roles_res.data:
            self.assertNotIn("hierarchy_level", role_item)
            self.assertNotIn("action_permissions", role_item)

    @override_settings(STRICT_FEATURE_FLAGS=True)
    def test_dashboard_widgets_governed_by_feature_control_and_parent_cascade(self):
        from core.legacy_services import sync_feature_registry_to_db
        from core.models.system import AcademySectionOverride

        sync_feature_registry_to_db()

        # 1. Section tree exposes nav_dashboard as parent with grouped dashboard_widget_* children
        self.client.force_authenticate(user=self.super_admin)
        tree_res = self.client.get("/api/v1/admin/section-control/tree/")
        self.assertEqual(tree_res.status_code, status.HTTP_200_OK)

        nav_dashboard_node = None
        for cat in tree_res.data.get("categories", []):
            for sec in cat.get("sections", []):
                if sec.get("section_key") == "nav_dashboard":
                    nav_dashboard_node = sec
                    break

        self.assertIsNotNone(nav_dashboard_node)
        self.assertTrue(nav_dashboard_node["is_parent"])
        child_map = {c["section_key"]: c for c in nav_dashboard_node.get("children", [])}
        self.assertIn("dashboard_widget_kpi_metrics", child_map)
        self.assertIn("dashboard_widget_finance_overview", child_map)
        self.assertEqual(child_map["dashboard_widget_finance_overview"].get("widget_group"), "Operations, Finance & Notices")

        # 2. Disable dashboard_widget_finance_overview for ADMIN role & verify evaluation + Super Admin preview
        fin_widget_sec = AppSection.objects.get(section_key="dashboard_widget_finance_overview")
        RoleSectionPermission.objects.update_or_create(
            section=fin_widget_sec, role="ADMIN", defaults={"is_enabled": False}
        )

        # Alpha academy disables attendance_pulse widget via Academy override
        att_widget_sec = AppSection.objects.get(section_key="dashboard_widget_attendance_pulse")
        AcademySectionOverride.objects.update_or_create(
            section=att_widget_sec, institution=self.inst_alpha, defaults={"is_enabled": False}
        )

        self.client.force_authenticate(user=self.second_admin)
        admin_eval = self.client.get("/api/v1/section-control/evaluate/")
        self.assertEqual(admin_eval.status_code, status.HTTP_200_OK)
        self.assertFalse(admin_eval.data["flags"]["dashboard_widget_finance_overview"])
        self.assertFalse(admin_eval.data["flags"]["dashboard_widget_attendance_pulse"])
        self.assertTrue(admin_eval.data["flags"]["dashboard_widget_kpi_metrics"])

        # Non-superadmin cannot spoof preview_role=SUPER_ADMIN
        spoof_eval = self.client.get("/api/v1/section-control/evaluate/?preview_role=SUPER_ADMIN")
        self.assertEqual(spoof_eval.status_code, status.HTTP_200_OK)
        self.assertFalse(spoof_eval.data["flags"]["dashboard_widget_finance_overview"])

        # Super Admin previewing ADMIN in Alpha academy sees identical flags
        self.client.force_authenticate(user=self.super_admin)
        preview_eval = self.client.get(
            f"/api/v1/section-control/evaluate/?preview_role=ADMIN&preview_tenant_id={self.inst_alpha.id}"
        )
        self.assertEqual(preview_eval.status_code, status.HTTP_200_OK)
        self.assertFalse(preview_eval.data["flags"]["dashboard_widget_finance_overview"])
        self.assertFalse(preview_eval.data["flags"]["dashboard_widget_attendance_pulse"])
        self.assertTrue(preview_eval.data["flags"]["dashboard_widget_kpi_metrics"])

        # 3. Parent Cascade: disabling nav_dashboard for ADMIN disables ALL dashboard_widget_* children
        nav_dash_sec = AppSection.objects.get(section_key="nav_dashboard")
        RoleSectionPermission.objects.update_or_create(
            section=nav_dash_sec, role="ADMIN", defaults={"is_enabled": False}
        )
        self.client.force_authenticate(user=self.second_admin)
        cascaded_eval = self.client.get("/api/v1/section-control/evaluate/")
        self.assertEqual(cascaded_eval.status_code, status.HTTP_200_OK)
        self.assertFalse(cascaded_eval.data["flags"]["nav_dashboard"])
        self.assertFalse(cascaded_eval.data["flags"]["dashboard_widget_kpi_metrics"])

    @override_settings(STRICT_FEATURE_FLAGS=True)
    def test_global_default_and_super_admin_dashboard_widget_toggles(self):
        from core.legacy_services import sync_feature_registry_to_db

        sync_feature_registry_to_db()
        self.client.force_authenticate(user=self.super_admin)

        # 1. Turn OFF dashboard_widget_finance_overview in Global Defaults via batch update API
        global_res = self.client.post(
            "/api/v1/admin/section-control/update/",
            {
                "scope_type": "GLOBAL",
                "updates": [
                    {"section_key": "dashboard_widget_finance_overview", "is_enabled": False}
                ],
            },
            format="json",
        )
        self.assertEqual(global_res.status_code, status.HTTP_200_OK)

        # Verify Super Admin bypass keeps dashboard accessible while regular users honor Global Default OFF
        super_eval = self.client.get("/api/v1/section-control/evaluate/")
        self.assertEqual(super_eval.status_code, status.HTTP_200_OK)
        self.assertTrue(super_eval.data["flags"]["dashboard_widget_finance_overview"])
        self.assertTrue(super_eval.data["flags"]["nav_dashboard"])
        self.assertTrue(super_eval.data["flags"]["app_section_control"])

        # Verify Global Default OFF is NOT overwritten by REGISTRY_DEFAULT for regular users (ADMIN / TEACHER)
        self.client.force_authenticate(user=self.second_admin)
        admin_eval = self.client.get("/api/v1/section-control/evaluate/")
        self.assertEqual(admin_eval.status_code, status.HTTP_200_OK)
        self.assertFalse(admin_eval.data["flags"]["dashboard_widget_finance_overview"])
        self.assertEqual(admin_eval.data["origins"]["dashboard_widget_finance_overview"], "GLOBAL")

        # 2. Verify Super Admin can also toggle a widget for SUPER_ADMIN or ADMIN role via Role Scopes
        self.client.force_authenticate(user=self.super_admin)
        role_res = self.client.post(
            "/api/v1/admin/section-control/update/",
            {
                "scope_type": "ROLE",
                "target_identifier": "ADMIN",
                "updates": [
                    {"section_key": "dashboard_widget_recitation_trends", "is_enabled": False}
                ],
            },
            format="json",
        )
        self.assertEqual(role_res.status_code, status.HTTP_200_OK)

        # Super Admin previewing ADMIN immediately sees dashboard_widget_recitation_trends disabled
        preview_admin = self.client.get("/api/v1/section-control/evaluate/?preview_role=ADMIN")
        self.assertEqual(preview_admin.status_code, status.HTTP_200_OK)
        self.assertFalse(preview_admin.data["flags"]["dashboard_widget_recitation_trends"])
        self.assertTrue(preview_admin.data["flags"]["dashboard_widget_kpi_metrics"])

        # 3. Attempting to enable a Globally-Disabled feature in Academy/Role scope returns 400 (no false 200 success)
        blocked_academy_res = self.client.post(
            "/api/v1/admin/section-control/update/",
            {
                "scope_type": "ACADEMY",
                "target_identifier": str(self.inst_alpha.id),
                "updates": [
                    {"section_key": "dashboard_widget_finance_overview", "is_enabled": True}
                ],
            },
            format="json",
        )
        self.assertEqual(blocked_academy_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Re-enabling globally immediately restores visibility in both tree and evaluate
        re_enable_res = self.client.post(
            "/api/v1/admin/section-control/update/",
            {
                "scope_type": "GLOBAL",
                "updates": [
                    {"section_key": "dashboard_widget_finance_overview", "is_enabled": True}
                ],
            },
            format="json",
        )
        self.assertEqual(re_enable_res.status_code, status.HTTP_200_OK)
        self.client.force_authenticate(user=self.second_admin)
        restored_eval = self.client.get("/api/v1/section-control/evaluate/")
        self.assertEqual(restored_eval.status_code, status.HTTP_200_OK)
        self.assertTrue(restored_eval.data["flags"]["dashboard_widget_finance_overview"])

    def test_google_staff_onboarding_upgrades_role_and_replaces_dummy_phone(self):
        role_guardian, _ = UserRole.objects.get_or_create(
            code="GUARDIAN",
            defaults={"name": "Guardian", "hierarchy_level": 8, "is_system_role": False},
        )
        google_user = User.objects.create_user(
            phone_number="g_998877665544",
            password=None,
            email="google.faculty@example.com",
            user_type="GUARDIAN",
            role=role_guardian,
            is_staff=False,
        )
        token_obj = StaffOnboardingToken.objects.create(
            institution=self.inst_alpha,
            token="stf_googletest123",
            title="Hifz Faculty Recruitment 2026",
            staff_type="TEACHING",
            designation="Senior Hifz Ustad",
            created_by=self.super_admin,
        )

        self.client.force_authenticate(user=google_user)
        res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "token": token_obj.token,
                "name": "Mufti Abdur Rahman",
                "email": "google.faculty@example.com",
                "phone_number": "01799998888",
                "staff_type": "TEACHING",
                "designation": "Senior Hifz Ustad",
                "photo_url": "https://lh3.googleusercontent.com/a/faculty-avatar.png",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        google_user.refresh_from_db()
        self.assertEqual(google_user.phone_number, "01799998888")
        self.assertEqual(google_user.name, "Mufti Abdur Rahman")
        self.assertEqual(google_user.first_name, "Mufti")
        self.assertEqual(google_user.last_name, "Abdur Rahman")
        self.assertEqual(google_user.institution_id, self.inst_alpha.id)
        self.assertEqual(google_user.user_type, "TEACHER")
        self.assertIsNotNone(google_user.role)
        self.assertEqual(google_user.role.code, "TEACHER")
        self.assertTrue(google_user.is_staff)
        self.assertEqual(
            google_user.avatar_url,
            "https://lh3.googleusercontent.com/a/faculty-avatar.png",
        )
        self.assertTrue(
            StaffProfile.objects.filter(
                user=google_user, institution=self.inst_alpha
            ).exists()
        )

    def test_staff_onboarding_preserves_existing_admin_role(self):
        token_obj = StaffOnboardingToken.objects.create(
            institution=self.inst_alpha,
            token="stf_admintest456",
            title="Executive Leadership Onboarding",
            staff_type="ADMIN",
            designation="Managing Administrator",
            created_by=self.super_admin,
        )

        self.client.force_authenticate(user=self.second_admin)
        res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "token": token_obj.token,
                "name": "Atiqur Rahman",
                "email": "admin.second@example.com",
                "phone_number": "01755556666",
                "staff_type": "ADMIN",
                "designation": "Managing Administrator",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        self.second_admin.refresh_from_db()
        # Existing ADMIN role and authentic phone must never be downgraded or overwritten
        self.assertEqual(self.second_admin.user_type, "ADMIN")
        self.assertEqual(self.second_admin.role.code, "ADMIN")
        self.assertEqual(self.second_admin.phone_number, "01700000002")

    @override_settings(STRICT_FEATURE_FLAGS=True)
    def test_daily_progress_lookup_endpoints_readable_when_admin_crud_modules_disabled(self):
        from core.models.academy import ClassSection, StudentClass
        from core.models.students import Student
        from core.services import sync_feature_registry_to_db

        sync_feature_registry_to_db()

        cls_alpha = StudentClass.objects.create(
            institution=self.inst_alpha,
            name="Hifzul Quran",
            code="HQ-1",
        )
        cls_beta = StudentClass.objects.create(
            institution=self.inst_beta,
            name="Beta Class",
            code="BC-1",
        )
        sec_alpha = ClassSection.objects.create(
            student_class=cls_alpha,
            section_name="Morning Hifz",
            section_type="HIFZ_SECTION",
        )
        ClassSection.objects.create(
            student_class=cls_beta,
            section_name="Beta Section",
            section_type="GENERAL_SECTION",
        )
        Student.objects.create(
            institution=self.inst_alpha,
            name_en="Yasin Ahmad",
            student_class=cls_alpha,
            section=sec_alpha,
        )
        StaffProfile.objects.create(
            user=self.teacher,
            institution=self.inst_alpha,
            employee_id="EMP-ALPHA-001",
            staff_type="TEACHING",
            designation="Hifz Ustad",
        )

        # Turn OFF admin management pages for TEACHER while keeping Daily Progress active
        for key in (
            "student_classes",
            "classes_tab_groups",
            "student_roster",
            "staff_roster",
            "nav_staff_management",
        ):
            sec = AppSection.objects.get(section_key=key)
            RoleSectionPermission.objects.update_or_create(
                section=sec, role="TEACHER", defaults={"is_enabled": False}
            )
        for key in ("nav_academic_studies", "progress_management", "progress_tab_daily_progress"):
            sec = AppSection.objects.get(section_key=key)
            RoleSectionPermission.objects.update_or_create(
                section=sec, role="TEACHER", defaults={"is_enabled": True}
            )

        self.client.force_authenticate(user=self.teacher)
        cls_res = self.client.get("/api/v1/classes/")
        sec_res = self.client.get("/api/v1/academy/sections/")
        stu_res = self.client.get("/api/v1/students/")
        stf_res = self.client.get("/api/v1/staff/")

        self.assertEqual(cls_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sec_res.status_code, status.HTTP_200_OK)
        self.assertEqual(stu_res.status_code, status.HTTP_200_OK)
        self.assertEqual(stf_res.status_code, status.HTTP_200_OK)

        cls_names = [row["name"] for row in (cls_res.data if isinstance(cls_res.data, list) else cls_res.data["results"])]
        sec_names = [row["section_name"] for row in (sec_res.data if isinstance(sec_res.data, list) else sec_res.data["results"])]
        stu_names = [row["name_en"] for row in (stu_res.data if isinstance(stu_res.data, list) else stu_res.data["results"])]
        stf_ids = [row["employee_id"] for row in (stf_res.data if isinstance(stf_res.data, list) else stf_res.data["results"])]

        self.assertEqual(cls_names, ["Hifzul Quran"])
        self.assertEqual(sec_names, ["Morning Hifz"])
        self.assertEqual(stu_names, ["Yasin Ahmad"])
        self.assertIn("EMP-ALPHA-001", stf_ids)

        # Write mutations stay strictly forbidden when admin CRUD modules are disabled
        write_cls = self.client.post("/api/v1/classes/", {"name": "Blocked Class"})
        write_stu = self.client.post("/api/v1/students/", {"name_en": "Blocked Student"})
        self.assertEqual(write_cls.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(write_stu.status_code, status.HTTP_403_FORBIDDEN)

        # Users with NO classroom consumer modules enabled must still be denied on lookups
        guardian_role, _ = UserRole.objects.get_or_create(
            code="GUARDIAN",
            defaults={"name": "Guardian", "hierarchy_level": 8, "is_system_role": False},
        )
        guardian_user = User.objects.create_user(
            phone_number="01700000099",
            password="Password123!",
            user_type="GUARDIAN",
            role=guardian_role,
            institution=self.inst_alpha,
        )
        for sec in AppSection.objects.filter(
            section_key__in=[
                "student_classes", "student_roster", "student_admission",
                "nav_academic_studies", "monthly_attendance_matrix",
                "lesson_management", "lesson_tab_daily_lessons", "lesson_tab_assessments", "lesson_tab_analytics",
                "progress_management", "progress_tab_daily_progress", "progress_tab_reports",
                "nav_examinations", "exam_schedules", "exam_hall_logistics", "exam_tabulation",
            ]
        ):
            RoleSectionPermission.objects.update_or_create(
                section=sec, role="GUARDIAN", defaults={"is_enabled": False}
            )
        self.client.force_authenticate(user=guardian_user)
        self.assertEqual(self.client.get("/api/v1/classes/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/v1/students/").status_code, status.HTTP_403_FORBIDDEN)

    def test_sessions_are_shared_within_institution_and_platform_without_cross_tenant_leakage(self):
        from core.models.academy import Session

        beta_teacher = User.objects.create_user(
            phone_number="01700000044",
            password="Password123!",
            user_type="TEACHER",
            role=self.role_teacher,
            institution=self.inst_beta,
        )

        Session.objects.create(name="Parah Sabaq", created_by=self.super_admin)
        Session.objects.create(name="Sabqi", institution=self.inst_alpha, created_by=self.second_admin)
        Session.objects.create(name="Beta Only Session", institution=self.inst_beta, created_by=beta_teacher)

        self.client.force_authenticate(user=self.teacher)
        res = self.client.get("/api/v1/sessions/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        rows = res.data if isinstance(res.data, list) else res.data.get("results", [])
        names = [item["name"] for item in rows]

        # Strict tenant isolation: Alpha teacher sees Alpha's session only (no global or Beta leakage)
        self.assertNotIn("Parah Sabaq", names)
        self.assertIn("Sabqi", names)
        self.assertNotIn("Beta Only Session", names)

        # Idempotent create when same accessible session name already exists
        dup_res = self.client.post("/api/v1/sessions/", {"name": "sabqi"}, format="json")
        self.assertEqual(dup_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dup_res.data["name"], "Sabqi")

    def test_quick_staff_onboarding_accepts_blank_dob_requires_email_and_saves_multilingual_name(self):
        self.client.force_authenticate(user=self.second_admin)

        # 1. Missing email must be rejected cleanly with 400
        missing_email_res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "name": "Hafez Tariq",
                "phone_number": "01788887777",
                "email": "",
                "dob": "",
                "staff_type": "TEACHING",
                "designation": "Senior Qari",
                "joining_date": "2026-11-12",
            },
            format="json",
        )
        self.assertEqual(missing_email_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", missing_email_res.data)

        # 2. Quick onboarding with dob="" (blank), multilingual name_i18n, and valid email succeeds cleanly
        quick_res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "name": "Maulana Tareq",
                "name_i18n": {
                    "en": "Maulana Tareq",
                    "bn": "মাওলানা তারেক",
                    "ar": "مولانا طارق",
                    "ur": "مولانا طارق",
                },
                "phone_number": "01788887777",
                "email": "tariq.ustad@example.com",
                "dob": "",
                "staff_type": "TEACHING",
                "designation": "Senior Qari",
                "rank_order": 3,
                "joining_date": "12/11/2026",
            },
            format="json",
        )
        self.assertEqual(quick_res.status_code, status.HTTP_201_CREATED, quick_res.data)
        self.assertEqual(quick_res.data["staff"]["name"], "Maulana Tareq")
        self.assertEqual(quick_res.data["staff"]["bangla_name"], "মাওলানা তারেক")
        self.assertEqual(quick_res.data["staff"]["joining_date"], "2026-11-12")

        created_user = User.objects.get(phone_number="01788887777")
        self.assertEqual(created_user.name, "Maulana Tareq")
        self.assertEqual(created_user.name_bn, "মাওলানা তারেক")
        self.assertNotEqual(created_user.pk, self.second_admin.pk)
        self.assertTrue(
            StaffProfile.objects.filter(
                user=created_user, institution=self.inst_alpha, designation="Senior Qari"
            ).exists()
        )

    def test_staff_onboarding_token_persists_and_exposes_onboarding_mode(self):
        self.client.force_authenticate(user=self.second_admin)

        create_res = self.client.post(
            "/api/v1/staff-onboarding/tokens/",
            {
                "title": "Fast Hifz Faculty Drive",
                "onboarding_mode": "QUICK",
                "staff_type": "TEACHING",
                "designation": "",
                "allowed_designations": ["Senior Qari", "Hifz Teacher"],
                "rank_order": 3,
                "max_applications": 10,
                "auto_approve": True,
                "include_payroll": False,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED, create_res.data)
        self.assertEqual(create_res.data["onboarding_mode"], "QUICK")
        self.assertEqual(create_res.data["allowed_designations"], ["Senior Qari", "Hifz Teacher"])
        token_str = create_res.data["token"]

        # Public verify endpoint exposes onboarding_mode, allowed_designations, and policy flags cleanly
        self.client.force_authenticate(user=None)
        verify_res = self.client.get(f"/api/v1/public/staff-onboard/verify/?token={token_str}")
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK, verify_res.data)
        self.assertEqual(verify_res.data["onboarding_mode"], "QUICK")
        self.assertEqual(verify_res.data["allowed_designations"], ["Senior Qari", "Hifz Teacher"])
        self.assertFalse(verify_res.data["include_payroll"])
        self.assertTrue(verify_res.data["auto_approve"])

        # Public apply rejects unassigned designation
        rejected_apply = self.client.post(
            "/api/v1/public/staff-onboard/apply/",
            {
                "token": token_str,
                "name": "Unlisted Candidate",
                "phone_number": "01799990001",
                "email": "unlisted@example.com",
                "staff_type": "TEACHING",
                "designation": "Accountant",
            },
            format="json",
        )
        self.assertEqual(rejected_apply.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("designation", rejected_apply.data)

        # Management and custom Admin Tools categories must be accepted without 400 validation errors
        self.client.force_authenticate(user=self.second_admin)
        mgmt_res = self.client.post(
            "/api/v1/staff-onboarding/tokens/",
            {
                "title": "Management & Coordinator Drive",
                "onboarding_mode": "FULL",
                "staff_type": "MANAGEMENT",
                "designation": "",
                "allowed_designations": ["Academic Coordinator"],
                "rank_order": 2,
                "max_applications": 0,
                "auto_approve": True,
                "include_payroll": False,
            },
            format="json",
        )
        self.assertEqual(mgmt_res.status_code, status.HTTP_201_CREATED, mgmt_res.data)
        self.assertEqual(mgmt_res.data["staff_type"], "MANAGEMENT")

        custom_cat_res = self.client.post(
            "/api/v1/staff-onboarding/tokens/",
            {
                "title": "Visiting Scholars Fellowship",
                "onboarding_mode": "QUICK",
                "staff_type": "VISITING_SCHOLAR",
                "designation": "",
                "allowed_designations": [],
                "rank_order": 99,
                "max_applications": 5,
                "auto_approve": False,
                "include_payroll": False,
            },
            format="json",
        )
        self.assertEqual(custom_cat_res.status_code, status.HTTP_201_CREATED, custom_cat_res.data)
        self.assertEqual(custom_cat_res.data["staff_type"], "VISITING_SCHOLAR")

    def test_duplicate_staff_profile_identifies_phone_and_email_specifically(self):
        self.client.force_authenticate(user=self.second_admin)

        # 1. First onboarding succeeds
        first_res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "name": "Mufti Harun",
                "phone_number": "01755554444",
                "email": "mufti.harun@example.com",
                "staff_type": "TEACHING",
                "designation": "Senior Teacher",
                "joining_date": "2026-11-13",
            },
            format="json",
        )
        self.assertEqual(first_res.status_code, status.HTTP_201_CREATED)

        # 2. Duplicate Phone Only: error must be placed on 'phone_number', not on 'email'
        dup_phone_res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "name": "Different Name",
                "phone_number": "01755554444",
                "email": "unique.email@example.com",
                "staff_type": "TEACHING",
                "designation": "Senior Teacher",
                "joining_date": "2026-11-13",
            },
            format="json",
        )
        self.assertEqual(dup_phone_res.status_code, status.HTTP_400_BAD_REQUEST)
        dup_phone_data = dup_phone_res.data.get("details", dup_phone_res.data)
        self.assertIn("phone_number", dup_phone_data)
        self.assertNotIn("email", dup_phone_data)
        phone_err_text = str(dup_phone_data["phone_number"])
        self.assertIn("already registered", phone_err_text)

        # 3. Duplicate Email Only: error must be placed on 'email', not on 'phone_number'
        dup_email_res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "name": "Another Person",
                "phone_number": "01766665555",
                "email": "mufti.harun@example.com",
                "staff_type": "TEACHING",
                "designation": "Senior Teacher",
                "joining_date": "2026-11-13",
            },
            format="json",
        )
        self.assertEqual(dup_email_res.status_code, status.HTTP_400_BAD_REQUEST)
        dup_email_data = dup_email_res.data.get("details", dup_email_res.data)
        self.assertIn("email", dup_email_data)
        self.assertNotIn("phone_number", dup_email_data)
        email_err_text = str(dup_email_data["email"])
        self.assertIn("already registered", email_err_text)

        # 4. Both Duplicate: both 'phone_number' and 'email' keys must be present
        dup_both_res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "name": "Another Person",
                "phone_number": "01755554444",
                "email": "mufti.harun@example.com",
                "staff_type": "TEACHING",
                "designation": "Senior Teacher",
                "joining_date": "2026-11-13",
            },
            format="json",
        )
        self.assertEqual(dup_both_res.status_code, status.HTTP_400_BAD_REQUEST)
        dup_both_data = dup_both_res.data.get("details", dup_both_res.data)
        self.assertIn("phone_number", dup_both_data)
        self.assertIn("email", dup_both_data)

        # 5. Changed name takes precedence: submitted name is accurately saved
        name_test_res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "name": "Updated Maulana Abdullah",
                "phone_number": "01711112222",
                "email": "abdullah.new@example.com",
                "staff_type": "TEACHING",
                "designation": "Senior Teacher",
                "joining_date": "2026-11-13",
            },
            format="json",
        )
        self.assertEqual(name_test_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(name_test_res.data["staff"]["name"], "Updated Maulana Abdullah")
        user_rec = User.objects.get(phone_number="01711112222")
        self.assertEqual(user_rec.name, "Updated Maulana Abdullah")

        # 6. Multi-Institution Staff Support: Same person CAN be onboarded at a different institution
        # Switch admin context to inst_beta
        self.second_admin.institution = self.inst_beta
        self.second_admin.save(update_fields=["institution"])

        multi_inst_res = self.client.post(
            "/api/v1/staff-onboarding/apply/",
            {
                "name": "Mufti Harun",
                "phone_number": "01755554444",
                "email": "mufti.harun@example.com",
                "staff_type": "TEACHING",
                "designation": "Visiting Scholar",
                "joining_date": "2026-11-13",
            },
            format="json",
        )
        self.assertEqual(multi_inst_res.status_code, status.HTTP_201_CREATED, multi_inst_res.data)
        harun_user = User.objects.get(phone_number="01755554444")
        self.assertTrue(
            StaffProfile.objects.filter(user=harun_user, institution=self.inst_alpha, is_deleted=False).exists()
        )
        self.assertTrue(
            StaffProfile.objects.filter(user=harun_user, institution=self.inst_beta, is_deleted=False).exists()
        )
        # Restore admin institution
        self.second_admin.institution = self.inst_alpha
        self.second_admin.save(update_fields=["institution"])

    def test_public_staff_onboarding_auto_approve_succeeds_even_when_authenticated_as_non_admin(self):
        from core.models.approvals import ApprovalRequest

        token = StaffOnboardingToken.objects.create(
            institution=self.inst_alpha,
            token="stf_test_auto_approve_non_admin",
            title="Public Faculty Intake",
            onboarding_mode="FULL",
            staff_type="TEACHING",
            designation="Hifz Teacher",
            auto_approve=True,
            is_active=True,
            created_by=self.second_admin,
        )

        # Even if an authenticated non-admin user opens the public onboarding link,
        # auto_approve=True must be evaluated as a system policy (never gated on submitted_by).
        self.client.force_authenticate(user=self.teacher)
        res = self.client.post(
            "/api/v1/public/staff-onboard/apply/",
            {
                "invite_token": token.token,
                "name": "Hafez Mahmud",
                "phone_number": "01799998888",
                "email": "mahmud.hifz@example.com",
                "staff_type": "TEACHING",
                "designation": "Hifz Teacher",
                "joining_date": "2026-12-01",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertTrue(
            ApprovalRequest.objects.filter(
                institution=self.inst_alpha,
                domain="STAFF_ONBOARDING",
                phone_number="01799998888",
                status="APPROVED",
            ).exists()
        )
        self.assertTrue(
            StaffProfile.objects.filter(
                institution=self.inst_alpha,
                user__phone_number="01799998888",
                is_deleted=False,
            ).exists()
        )

    def test_user_management_super_admin_scope_and_resolved_auth_provider(self):
        role_student, _ = UserRole.objects.get_or_create(
            code="STUDENT",
            defaults={"name": "Student", "hierarchy_level": 8, "is_system_role": True},
        )
        google_guest = User.objects.create(
            email="guest.google@example.com",
            phone_number=None,
            name="Google Explorer",
            auth_provider="google",
            institution=None,
            role=None,
            user_type="STAFF",
        )
        student_id_user = User.objects.create_user(
            phone_number="STU-2026-0001",
            password="Password123!",
            email=None,
            name="Student ID Account",
            auth_provider="email",
            institution=self.inst_alpha,
            role=role_student,
            user_type="STUDENT",
        )
        beta_user = User.objects.create_user(
            phone_number="01812345678",
            password="Password123!",
            email=None,
            name="Beta Phone User",
            auth_provider="email",
            institution=self.inst_beta,
            role=self.role_teacher,
            user_type="TEACHER",
        )

        # 1. Super Admin with scope=all sees standalone Google users + cross-tenant users
        self.client.force_authenticate(user=self.super_admin)
        all_res = self.client.get(
            "/api/v1/users/?scope=all",
            HTTP_X_TENANT_ID=str(self.inst_alpha.id),
        )
        self.assertEqual(all_res.status_code, status.HTTP_200_OK)
        all_rows = all_res.data if isinstance(all_res.data, list) else all_res.data.get("results", [])
        providers_by_id = {row["id"]: row.get("resolved_auth_provider") for row in all_rows}
        self.assertIn(google_guest.id, providers_by_id)
        self.assertIn(student_id_user.id, providers_by_id)
        self.assertIn(beta_user.id, providers_by_id)
        self.assertEqual(providers_by_id[google_guest.id], "google")
        self.assertEqual(providers_by_id[student_id_user.id], "id")
        self.assertEqual(providers_by_id[beta_user.id], "phone")

        # 2. Super Admin with scope=unassigned sees ONLY standalone/unassigned users
        unassigned_res = self.client.get("/api/v1/users/?scope=unassigned")
        self.assertEqual(unassigned_res.status_code, status.HTTP_200_OK)
        unassigned_rows = (
            unassigned_res.data if isinstance(unassigned_res.data, list) else unassigned_res.data.get("results", [])
        )
        unassigned_ids = {row["id"] for row in unassigned_rows}
        self.assertIn(google_guest.id, unassigned_ids)
        self.assertNotIn(student_id_user.id, unassigned_ids)
        self.assertNotIn(beta_user.id, unassigned_ids)

        # 3. Non-superadmin attempting ?scope=all stays strictly scoped to their academy
        self.client.force_authenticate(user=self.second_admin)
        admin_res = self.client.get("/api/v1/users/?scope=all")
        self.assertEqual(admin_res.status_code, status.HTTP_200_OK)
        admin_rows = admin_res.data if isinstance(admin_res.data, list) else admin_res.data.get("results", [])
        admin_ids = {row["id"] for row in admin_rows}
        self.assertIn(student_id_user.id, admin_ids)
        self.assertNotIn(google_guest.id, admin_ids)
        self.assertNotIn(beta_user.id, admin_ids)

    @patch("google.oauth2.id_token.verify_oauth2_token")
    def test_google_direct_app_login_disabled_redirects_to_landing(self, mock_verify):
        mock_verify.return_value = {
            "sub": "unregistered-stranger-sub",
            "email": "stranger@example.com",
            "given_name": "Guest",
            "family_name": "Visitor",
        }
        self.client.force_authenticate(user=None)
        res = self.client.post(
            "/api/v1/auth/google/",
            {"id_token": "fake-google-id-token", "portal_context": "portal_login"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res.data.get("code"), "NO_ACADEMY_MEMBERSHIP")
        self.assertEqual(res.data.get("redirect_to"), "/landing")
        self.assertFalse(User.objects.filter(email__iexact="stranger@example.com").exists())

    def test_forgot_password_supports_id_only_account_guidance_and_id_with_email(self):
        from core.models import Student

        id_only_user = User.objects.create_user(
            phone_number="STD-2026-0991",
            password="OldPassword1!",
            email=None,
            name="ID Only Learner",
            institution=self.inst_alpha,
            user_type="STUDENT",
        )
        Student.objects.create(
            institution=self.inst_alpha,
            uniq_id="STD-2026-0991",
            name="ID Only Learner",
            user=id_only_user,
        )

        # 1. ID-only user without email receives admin_reset_required guidance
        self.client.force_authenticate(user=None)
        res_id = self.client.post(
            "/api/v1/auth/password-reset/",
            {"identifier": "STD-2026-0991"},
            format="json",
        )
        self.assertEqual(res_id.status_code, status.HTTP_200_OK)
        self.assertEqual(res_id.data.get("mode"), "admin_reset_required")

        # 2. User with email looked up by ID receives email_sent + masked_email
        id_with_email_user = User.objects.create_user(
            phone_number="STD-2026-0992",
            password="OldPassword1!",
            email="learner.email@example.com",
            name="Email Learner",
            institution=self.inst_alpha,
            user_type="STUDENT",
        )
        res_with_email = self.client.post(
            "/api/v1/auth/password-reset/",
            {"identifier": "STD-2026-0992"},
            format="json",
        )
        self.assertEqual(res_with_email.status_code, status.HTTP_200_OK)
        self.assertEqual(res_with_email.data.get("mode"), "email_sent")
        self.assertTrue(res_with_email.data.get("masked_email"))

    def test_unified_password_reset_across_user_student_staff_and_guardian_directories(self):
        from core.models import GuardianProfile, Student

        # Provision Student, Staff, and Guardian targets under Alpha
        student_user = User.objects.create_user(
            phone_number="STD-2026-0555",
            password="OldPassword1!",
            email=None,
            name="Target Student",
            institution=self.inst_alpha,
            user_type="STUDENT",
        )
        student = Student.objects.create(
            institution=self.inst_alpha,
            uniq_id="STD-2026-0555",
            name="Target Student",
            user=student_user,
        )

        staff_user = User.objects.create_user(
            phone_number="01755550001",
            password="OldPassword1!",
            email="staff.target@example.com",
            name="Target Ustadh",
            institution=self.inst_alpha,
            user_type="TEACHER",
        )
        staff = StaffProfile.objects.create(
            institution=self.inst_alpha,
            user=staff_user,
            staff_type="TEACHING",
            designation="Qari",
        )

        guardian_user = User.objects.create_user(
            phone_number="01755550002",
            password="OldPassword1!",
            email=None,
            name="Target Guardian",
            institution=self.inst_alpha,
            user_type="GUARDIAN",
        )
        guardian = GuardianProfile.objects.create(
            institution=self.inst_alpha,
            user=guardian_user,
            name_en="Target Guardian",
        )

        # 1. Non-admin teacher is blocked from resetting Student or Staff passwords
        self.client.force_authenticate(user=self.teacher)
        denied_stu = self.client.post(
            f"/api/v1/students/{student.id}/reset-password/",
            {"new_password": "NewPassword99!"},
            format="json",
        )
        self.assertEqual(denied_stu.status_code, status.HTTP_403_FORBIDDEN)
        denied_stf = self.client.post(
            f"/api/v1/staff/{staff.id}/reset-password/",
            {"new_password": "NewPassword99!"},
            format="json",
        )
        self.assertEqual(denied_stf.status_code, status.HTTP_403_FORBIDDEN)

        # 2. Academy Admin resets across all 4 endpoints cleanly
        self.client.force_authenticate(user=self.second_admin)

        # 2a. User Management (auto-generate)
        res_user = self.client.post(
            f"/api/v1/users/{student_user.id}/reset-password/",
            {"auto_generate": True},
            format="json",
        )
        self.assertEqual(res_user.status_code, status.HTTP_200_OK, res_user.data)
        self.assertEqual(res_user.data.get("login_id"), "STD-2026-0555")
        student_user.refresh_from_db()
        self.assertTrue(student_user.check_password(res_user.data["new_password"]))

        # 2b. Student Directory (custom password)
        res_stu = self.client.post(
            f"/api/v1/students/{student.id}/reset-password/",
            {"new_password": "StudentPass2026!"},
            format="json",
        )
        self.assertEqual(res_stu.status_code, status.HTTP_200_OK, res_stu.data)
        self.assertEqual(res_stu.data.get("login_id"), "STD-2026-0555")
        student_user.refresh_from_db()
        self.assertTrue(student_user.check_password("StudentPass2026!"))

        # 2c. Staff Directory (custom password)
        res_stf = self.client.post(
            f"/api/v1/staff/{staff.id}/reset-password/",
            {"new_password": "StaffPass2026!"},
            format="json",
        )
        self.assertEqual(res_stf.status_code, status.HTTP_200_OK, res_stf.data)
        staff_user.refresh_from_db()
        self.assertTrue(staff_user.check_password("StaffPass2026!"))

        # 2d. Guardian Directory (custom password + auto fallback)
        res_grd = self.client.post(
            f"/api/v1/guardians/{guardian.id}/reset-credentials/",
            {"new_password": "GuardianPass2026!"},
            format="json",
        )
        self.assertEqual(res_grd.status_code, status.HTTP_200_OK, res_grd.data)
        guardian_user.refresh_from_db()
        self.assertTrue(guardian_user.check_password("GuardianPass2026!"))

        # 3. Non-superuser admin cannot reset Super Admin password
        denied_super = self.client.post(
            f"/api/v1/users/{self.super_admin.id}/reset-password/",
            {"new_password": "AttemptTakeover1!"},
            format="json",
        )
        self.assertIn(denied_super.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])

    @patch("google.oauth2.id_token.verify_oauth2_token")
    def test_google_portal_login_single_academy_and_multi_academy_picker(self, mock_verify):
        inst_beta = self.inst_beta

        # Single academy user logs in directly via pre-registered institutional email
        single_user = User.objects.create_user(
            phone_number="EMP-ALPHA-101",
            password="InitialPassword1!",
            email="ustadh.single@example.com",
            name="Ustadh Single",
            institution=self.inst_alpha,
            user_type="TEACHER",
        )
        mock_verify.return_value = {
            "sub": "google-single-sub-101",
            "email": "ustadh.single@example.com",
            "given_name": "Ustadh",
            "family_name": "Single",
        }
        self.client.force_authenticate(user=None)
        single_res = self.client.post(
            "/api/v1/auth/google/",
            {"id_token": "fake-single-token", "portal_context": "portal_login"},
            format="json",
        )
        self.assertEqual(single_res.status_code, status.HTTP_200_OK, single_res.data)
        self.assertIn("access", single_res.data)
        self.assertEqual(single_res.data["user"]["id"], single_user.id)
        single_user.refresh_from_db()
        self.assertEqual(single_user.google_sub_id, "google-single-sub-101")
        self.assertTrue(single_user.is_email_verified)

        # Multi-academy email returns academy picker, then completes chosen account login
        acc_alpha = User.objects.create_user(
            phone_number="EMP-MULTI-A",
            password="InitialPassword1!",
            email="shared.teacher@example.com",
            name="Shared Teacher Alpha",
            institution=self.inst_alpha,
            user_type="TEACHER",
        )
        acc_beta = User.objects.create_user(
            phone_number="EMP-MULTI-B",
            password="InitialPassword1!",
            email="shared.teacher@example.com",
            name="Shared Teacher Beta",
            institution=inst_beta,
            user_type="INSTITUTION_ADMIN",
        )
        mock_verify.return_value = {
            "sub": "google-multi-sub-202",
            "email": "shared.teacher@example.com",
            "given_name": "Shared",
            "family_name": "Teacher",
        }
        pick_res = self.client.post(
            "/api/v1/auth/google/",
            {"id_token": "fake-multi-token", "portal_context": "portal_login"},
            format="json",
        )
        self.assertEqual(pick_res.status_code, status.HTTP_200_OK, pick_res.data)
        self.assertEqual(pick_res.data.get("status"), "select_academy")
        selection_token = pick_res.data.get("selection_token")
        self.assertTrue(selection_token)
        returned_ids = {item["user_id"] for item in pick_res.data.get("accounts", [])}
        self.assertEqual(returned_ids, {acc_alpha.id, acc_beta.id})

        # Tampered user_id outside allowed set is blocked
        tamper_res = self.client.post(
            "/api/v1/auth/google/",
            {
                "selection_token": selection_token,
                "user_id": single_user.id,
                "portal_context": "portal_login",
            },
            format="json",
        )
        self.assertEqual(tamper_res.status_code, status.HTTP_403_FORBIDDEN)

        # Completing selection for Beta logs into Beta academy cleanly
        complete_res = self.client.post(
            "/api/v1/auth/google/",
            {
                "selection_token": selection_token,
                "user_id": acc_beta.id,
                "portal_context": "portal_login",
            },
            format="json",
        )
        self.assertEqual(complete_res.status_code, status.HTTP_200_OK, complete_res.data)
        self.assertIn("access", complete_res.data)
        self.assertEqual(complete_res.data["user"]["id"], acc_beta.id)
        self.assertEqual(complete_res.data["user"]["institution_id"], str(inst_beta.id))

    @patch("google.oauth2.id_token.verify_oauth2_token")
    def test_google_profile_link_and_unlink_method3(self, mock_verify):
        student_id_user = User.objects.create_user(
            phone_number="STD-2026-8888",
            password="StudentPass88!",
            email=None,
            name="ID Student Linker",
            institution=self.inst_alpha,
            user_type="STUDENT",
        )
        self.client.force_authenticate(user=student_id_user)

        mock_verify.return_value = {
            "sub": "google-linked-student-88",
            "email": "student.personal@example.com",
            "given_name": "ID",
            "family_name": "Student",
        }
        link_res = self.client.post(
            "/api/v1/auth/google/link/",
            {"id_token": "fake-student-link-token"},
            format="json",
        )
        self.assertEqual(link_res.status_code, status.HTTP_200_OK, link_res.data)
        student_id_user.refresh_from_db()
        self.assertEqual(student_id_user.google_sub_id, "google-linked-student-88")
        self.assertEqual(student_id_user.email, "student.personal@example.com")
        self.assertTrue(student_id_user.is_email_verified)

        # Duplicate link onto a different user in same academy is blocked
        other_user = User.objects.create_user(
            phone_number="STD-2026-8889",
            password="OtherPass88!",
            email=None,
            name="Other Student",
            institution=self.inst_alpha,
            user_type="STUDENT",
        )
        self.client.force_authenticate(user=other_user)
        dup_res = self.client.post(
            "/api/v1/auth/google/link/",
            {"id_token": "fake-student-link-token"},
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Unlink with password verification succeeds
        self.client.force_authenticate(user=student_id_user)
        bad_unlink = self.client.post(
            "/api/v1/auth/google/unlink/",
            {"password": "WrongPassword!"},
            format="json",
        )
        self.assertEqual(bad_unlink.status_code, status.HTTP_400_BAD_REQUEST)

        unlink_res = self.client.post(
            "/api/v1/auth/google/unlink/",
            {"password": "StudentPass88!"},
            format="json",
        )
        self.assertEqual(unlink_res.status_code, status.HTTP_200_OK, unlink_res.data)
        student_id_user.refresh_from_db()
        self.assertIsNone(student_id_user.google_sub_id)





