"""
Enterprise Demo Sandbox Service & Idempotent Showcase Seeder
==============================================================
Maintains an isolated, multi-tenant Demo / Showcase Academy (`slug="demo-academy"`)
with curated sample data and read-only guest accounts across Admin, Teacher, and Guardian personas.
"""

from datetime import timedelta
import logging
import uuid
from typing import Any, Dict, Optional

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from core.models import (
    AcademicBranch,
    AcademicDepartment,
    AcademicInstitution,
    ClassSection,
    GuardianProfile,
    ReportErrorDetail,
    ReportPortion,
    ReportStatus,
    Session,
    StaffProfile,
    Student,
    StudentAttendance,
    StudentClass,
    StudentDailyReport,
    TeacherProfile,
    UserRole,
    UserSession,
)

logger = logging.getLogger('core')
User = get_user_model()

DEMO_ACADEMY_SLUG = 'demo-academy'
DEMO_ACADEMY_NAME = 'Al-Noor Showcase Academy (Demo)'

DEMO_PERSONAS = {
    'ADMIN': {
        'phone_number': '9990001001',
        'email': 'demo.admin@taleemos.demo',
        'name': 'Demo Principal',
        'user_type': 'ADMIN',
        'is_staff': True,
        'staff_type': 'ADMIN',
        'designation': 'Academy Principal (Demo)',
    },
    'TEACHER': {
        'phone_number': '9990001002',
        'email': 'demo.teacher@taleemos.demo',
        'name': 'Demo Ustadh Tariq',
        'user_type': 'TEACHER',
        'is_staff': True,
        'staff_type': 'TEACHING',
        'designation': 'Senior Hifz Instructor (Demo)',
    },
    'GUARDIAN': {
        'phone_number': '9990001003',
        'email': 'demo.guardian@taleemos.demo',
        'name': 'Demo Guardian',
        'user_type': 'GUARDIAN',
        'is_staff': False,
        'staff_type': None,
        'designation': None,
    },
}


@transaction.atomic
def get_or_create_demo_academy() -> AcademicInstitution:
    """Returns or creates the isolated Demo / Showcase Academy tenant."""
    inst, created = AcademicInstitution.objects.get_or_create(
        slug=DEMO_ACADEMY_SLUG,
        defaults={
            'name': DEMO_ACADEMY_NAME,
            'bangla_name': 'আল-নূর শোকেস একাডেমি (ডেমো)',
            'institution_type': 'MADRASA',
            'phone': '+8801700999000',
            'email': 'showcase@taleemos.demo',
            'address': 'Sector 4, Uttara Model Town, Dhaka 1230',
            'division': 'Dhaka',
            'district': 'Dhaka',
            'upazila_thana': 'Uttara',
            'postal_code': '1230',
            'post_code': '1230',
            'is_verified': True,
            'is_demo_sandbox': True,
            'is_active': True,
            'is_deleted': False,
        },
    )
    if not inst.is_demo_sandbox or inst.is_deleted or not inst.is_active:
        inst.is_demo_sandbox = True
        inst.is_deleted = False
        inst.is_active = True
        inst.save(update_fields=['is_demo_sandbox', 'is_deleted', 'is_active'])

    if created or not inst.branches.exists():
        AcademicBranch.objects.get_or_create(
            institution=inst,
            branch_code='MAIN',
            defaults={
                'branch_name': 'Main Showcase Campus',
                'branch_type': 'MAIN_CAMPUS',
                'contact_phone': inst.phone,
                'contact_email': inst.email,
                'address': inst.address,
            },
        )
    return inst


def _ensure_demo_persona_user(inst: AcademicInstitution, persona_key: str) -> User:
    """Idempotently creates/updates a read-only demo account for the requested role persona."""
    key = (persona_key or 'ADMIN').strip().upper()
    if key not in DEMO_PERSONAS:
        key = 'ADMIN'
    cfg = DEMO_PERSONAS[key]

    role_obj = UserRole.objects.filter(code__iexact=cfg['user_type']).first()
    user, _ = User.objects.get_or_create(
        phone_number=cfg['phone_number'],
        defaults={
            'email': cfg['email'],
            'name': cfg['name'],
            'first_name': cfg['name'],
            'user_type': cfg['user_type'],
            'role': role_obj,
            'institution': inst,
            'is_staff': cfg['is_staff'],
            'is_active': True,
            'is_demo_readonly': True,
            'is_email_verified': True,
        },
    )

    update_fields = []
    if user.institution_id != inst.id:
        user.institution = inst
        update_fields.append('institution')
    if not user.is_demo_readonly:
        user.is_demo_readonly = True
        update_fields.append('is_demo_readonly')
    if role_obj and user.role_id != role_obj.id:
        user.role = role_obj
        update_fields.append('role')
    if user.user_type != cfg['user_type']:
        user.user_type = cfg['user_type']
        update_fields.append('user_type')
    if not user.has_usable_password():
        user.set_unusable_password()
    if update_fields:
        user.save()

    if cfg['staff_type']:
        staff_prof, _ = StaffProfile.objects.get_or_create(
            user=user,
            defaults={
                'institution': inst,
                'staff_type': cfg['staff_type'],
                'designation': cfg['designation'],
                'employee_id': f"DEMO-{key}",
                'employment_status': 'PERMANENT',
            },
        )
        if staff_prof.institution_id != inst.id:
            staff_prof.institution = inst
            staff_prof.save(update_fields=['institution'])

        if key == 'TEACHER':
            TeacherProfile.objects.get_or_create(
                user=user,
                defaults={
                    'name_en': cfg['name'],
                    'designation': cfg['designation'],
                },
            )

    return user


@transaction.atomic
def ensure_demo_sandbox_seeded(reset: bool = False) -> Dict[str, Any]:
    """
    Provisions Demo Academy, personas, and curated showcase records.
    Idempotent by default; pass reset=True to recreate demo showcase students & reports.
    """
    inst = get_or_create_demo_academy()
    admin_user = _ensure_demo_persona_user(inst, 'ADMIN')
    teacher_user = _ensure_demo_persona_user(inst, 'TEACHER')
    guardian_user = _ensure_demo_persona_user(inst, 'GUARDIAN')

    if reset:
        StudentDailyReport.objects.filter(student__institution=inst).delete()
        StudentAttendance.objects.filter(student__institution=inst).delete()
        Student.objects.filter(institution=inst).delete()

    # Academic Structure
    dept, _ = AcademicDepartment.objects.get_or_create(
        institution=inst,
        code='TAHFIZ',
        defaults={'name': 'Tahfizul Quran', 'has_quran_tracker': True, 'order_rank': 1},
    )
    hifz_class, _ = StudentClass.objects.get_or_create(
        institution=inst,
        name='Hifzul Quran',
        defaults={'department': dept, 'code': 'HIFZ', 'order_rank': 1},
    )
    nazera_class, _ = StudentClass.objects.get_or_create(
        institution=inst,
        name='Nazera & Tajweed',
        defaults={'department': dept, 'code': 'NAZERA', 'order_rank': 2},
    )

    sec_a, _ = ClassSection.objects.get_or_create(
        student_class=hifz_class,
        section_name='Hifz Halqa A',
        defaults={'section_type': 'HIFZ_SECTION', 'is_deleted': False},
    )
    sec_b, _ = ClassSection.objects.get_or_create(
        student_class=hifz_class,
        section_name='Hifz Halqa B',
        defaults={'section_type': 'HIFZ_SECTION', 'is_deleted': False},
    )
    sec_n, _ = ClassSection.objects.get_or_create(
        student_class=nazera_class,
        section_name='Morning Tajweed',
        defaults={'section_type': 'HIFZ_SECTION', 'is_deleted': False},
    )

    for idx, sess_name in enumerate(['Subah Sabaq', 'Zuhur Sabqi', 'Maghrib Manzil'], start=1):
        Session.objects.get_or_create(
            institution=inst,
            name=sess_name,
            defaults={'category': 'QURAN', 'order_rank': idx, 'is_active': True},
        )

    # Curated Showcase Students (skip if already populated)
    created_students = []
    if not Student.objects.filter(institution=inst, is_deleted=False).exists():
        sample_students = [
            ('DEMO-STU-001', 'Abdullah Al Mamun', 1, hifz_class, sec_a, 'Hifz Halqa A'),
            ('DEMO-STU-002', 'Muhammad Yusuf', 2, hifz_class, sec_a, 'Hifz Halqa A'),
            ('DEMO-STU-003', 'Zayd Bin Harith', 3, hifz_class, sec_a, 'Hifz Halqa A'),
            ('DEMO-STU-004', 'Ibrahim Khalil', 4, hifz_class, sec_b, 'Hifz Halqa B'),
            ('DEMO-STU-005', 'Hamza Siddiqui', 5, hifz_class, sec_b, 'Hifz Halqa B'),
            ('DEMO-STU-006', 'Umar Farooq', 1, nazera_class, sec_n, 'Morning Tajweed'),
        ]
        now = timezone.now()
        for idx, (uid, name, roll, s_cls, s_sec, grp) in enumerate(sample_students):
            stu = Student.objects.create(
                institution=inst,
                uniq_id=uid,
                name_en=name,
                name=name,
                roll_number=roll,
                student_class=s_cls,
                section=s_sec,
                group_name=grp,
                status='Active',
                created_by=admin_user,
            )
            created_students.append(stu)

            # Seed sample daily recitation reports & attendance over past 3 days
            for day_offset in range(3):
                rep_dt = now - timedelta(days=day_offset, hours=idx)
                rep = StudentDailyReport.objects.create(
                    report_unique_id=f"DEMO-REP-{idx + 1}{day_offset + 1}",
                    student=stu,
                    student_name=stu.name_en,
                    department=dept,
                    student_class=s_cls,
                    section=s_sec,
                    department_name=dept.name,
                    class_name=s_cls.name,
                    section_name=s_sec.section_name,
                    session_name='Subah Sabaq' if day_offset % 2 == 0 else 'Zuhur Sabqi',
                    date=rep_dt,
                    total_page=2.0 + (day_offset % 2),
                    total_mistake=1 if day_offset == 0 else 0,
                    total_stuck=1 if idx % 2 == 0 else 0,
                    comment='Clear recitation with proper tajweed and fluency.',
                    progress_mode='QURAN',
                    status='Completed',
                    teacher_id=teacher_user.id,
                    created_by=teacher_user,
                )
                ReportStatus.objects.get_or_create(report=rep)
                ReportPortion.objects.create(
                    report=rep,
                    start_juz=28 + (idx % 3),
                    end_juz=28 + (idx % 3),
                    start_page=10 + day_offset * 2,
                    end_page=11 + day_offset * 2,
                    start_ayah=1,
                    end_ayah=12,
                )
                if rep.total_mistake > 0:
                    ReportErrorDetail.objects.create(
                        report=rep,
                        type='Mistake',
                        juz=28 + (idx % 3),
                        page=10 + day_offset * 2,
                        ayah=4,
                    )
                if rep.total_stuck > 0:
                    ReportErrorDetail.objects.create(
                        report=rep,
                        type='Stuck',
                        juz=28 + (idx % 3),
                        page=11 + day_offset * 2,
                        ayah=8,
                    )

                StudentAttendance.objects.get_or_create(
                    student=stu,
                    date=rep_dt.date(),
                    defaults={
                        'student_class': s_cls,
                        'status': 'PRESENT',
                        'marked_by': teacher_user,
                    },
                )

    guardian_profile, _ = GuardianProfile.objects.get_or_create(user=guardian_user)
    if not guardian_profile.students.exists():
        first_two = Student.objects.filter(institution=inst, is_deleted=False)[:2]
        if first_two:
            guardian_profile.students.set(list(first_two))

    return {
        'institution_id': str(inst.id),
        'institution_slug': inst.slug,
        'personas': {
            'ADMIN': admin_user.id,
            'TEACHER': teacher_user.id,
            'GUARDIAN': guardian_user.id,
        },
        'students_count': Student.objects.filter(institution=inst, is_deleted=False).count(),
        'reports_count': StudentDailyReport.objects.filter(student__institution=inst).count(),
    }


def issue_demo_auth_tokens(user: User, request=None) -> Dict[str, Any]:
    """Issues JWT tokens + full user payload for a Demo Sandbox session."""
    from core.services import build_user_role_payload, is_user_academy_admin
    from core.middleware import detect_device_info, detect_device_type, get_client_ip

    refresh = RefreshToken.for_user(user)
    access_token = str(refresh.access_token)
    refresh_token = str(refresh)

    if request is not None:
        try:
            jti = refresh.payload.get('jti', f"jti_{uuid.uuid4().hex}")
            UserSession.objects.create(
                user=user,
                refresh_token_jti=jti,
                ip_address=get_client_ip(request),
                device_type=detect_device_type(request),
                device_info=detect_device_info(request),
                user_agent=(request.META.get('HTTP_USER_AGENT', '') or '')[:500],
                is_active=True,
            )
        except Exception as ex:
            logger.warning(f"Demo UserSession creation warning: {ex}")

    role_data = build_user_role_payload(user)
    resolved_name = user.name or f"{user.first_name or ''} {user.last_name or ''}".strip() or user.phone_number
    inst = getattr(user, 'institution', None)
    staff_prof = getattr(user, 'staff_profile', None)

    institution_details = None
    if inst:
        institution_details = {
            'id': str(inst.id),
            'name': inst.name,
            'bangla_name': getattr(inst, 'bangla_name', '') or '',
            'code': getattr(inst, 'code', '') or '',
            'slug': getattr(inst, 'slug', '') or '',
            'logo_url': getattr(inst, 'logo_url', '') or '',
            'institution_type': getattr(inst, 'institution_type', '') or '',
            'address': getattr(inst, 'address', '') or '',
            'district': getattr(inst, 'district', '') or '',
            'is_verified': getattr(inst, 'is_verified', True),
            'is_demo_sandbox': getattr(inst, 'is_demo_sandbox', False),
        }

    staff_data = None
    if staff_prof:
        staff_data = {
            'id': str(staff_prof.id),
            'employee_id': staff_prof.employee_id,
            'staff_type': staff_prof.staff_type,
            'designation': staff_prof.designation,
            'rank_order': staff_prof.rank_order,
            'employment_status': staff_prof.employment_status,
            'institution_id': str(staff_prof.institution_id) if staff_prof.institution_id else None,
            'department_id': staff_prof.department_id,
        }

    user_payload = {
        'id': user.id,
        'name': resolved_name,
        'full_name': resolved_name,
        'phone_number': user.phone_number,
        'username': user.phone_number,
        'email': user.email,
        'first_name': user.first_name,
        'last_name': user.last_name,
        'user_type': user.user_type,
        'is_staff': getattr(user, 'is_staff', False) or bool(staff_prof),
        'institution_id': str(inst.id) if inst else None,
        'institution_name': inst.name if inst else '',
        'institution_details': institution_details,
        'staff_profile': staff_data,
        'staff_id': str(staff_prof.id) if staff_prof else None,
        'is_academy_admin': is_user_academy_admin(user),
        'is_superuser': False,
        'is_demo_readonly': True,
        'role': role_data,
        'role_info': role_data,
        'role_id': role_data.get('id'),
        'role_code': role_data.get('code'),
        'role_name': role_data.get('name'),
        'avatar_url': user.avatar_url,
        'is_email_verified': getattr(user, 'is_email_verified', True),
        'auth_provider': getattr(user, 'auth_provider', 'email'),
        'is_active': user.is_active,
        'date_joined': user.date_joined.strftime('%Y-%m-%d') if user.date_joined else '',
    }

    return {
        'access': access_token,
        'refresh': refresh_token,
        'user': user_payload,
    }


def login_demo_persona(role_code: Optional[str] = 'ADMIN', request=None) -> Dict[str, Any]:
    """Ensures showcase sandbox exists and returns JWT tokens for the selected persona."""
    normalized_role = (role_code or 'ADMIN').strip().upper()
    if normalized_role not in DEMO_PERSONAS:
        normalized_role = 'ADMIN'

    inst = AcademicInstitution.objects.filter(slug=DEMO_ACADEMY_SLUG, is_deleted=False).first()
    if not inst or not Student.objects.filter(institution=inst, is_deleted=False).exists():
        ensure_demo_sandbox_seeded(reset=False)
        inst = get_or_create_demo_academy()

    user = _ensure_demo_persona_user(inst, normalized_role)
    return issue_demo_auth_tokens(user, request=request)
