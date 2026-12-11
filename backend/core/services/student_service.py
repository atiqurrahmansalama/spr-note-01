"""
Student Domain Mutations & Business Workflows
"""

import re
import secrets
import uuid
from typing import Dict, Any, Optional
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from core.models.students import Student
from core.validators.tenant_validator import validate_tenant_match


def resolve_admission_year_prefix(session_year: Optional[Any] = None, admission_date: Optional[Any] = None) -> str:
    """Resolve 4-digit admission year prefix from session_year, admission_date, or current year."""
    for candidate in (session_year, admission_date):
        if candidate:
            match = re.search(r'(19|20)\d{2}', str(candidate).strip())
            if match:
                return match.group(0)
    return str(timezone.now().year)


def generate_next_registration_number(
    institution_id: Optional[Any],
    session_year: Optional[Any] = None,
    admission_date: Optional[Any] = None,
) -> str:
    """
    Generate sequential admission Registration Number in `<YEAR><4-DIGIT-SERIAL>` format
    (e.g. `20260001`), scanning both enrolled Student records and submitted ApprovalRequests
    so numbers stay globally sequential and collision-free per institution.
    """
    year_prefix = resolve_admission_year_prefix(session_year=session_year, admission_date=admission_date)
    pattern = re.compile(rf'^{re.escape(year_prefix)}(\d+)$')
    max_seq = 0

    stu_qs = Student.objects.filter(student_id_card_number__startswith=year_prefix)
    if institution_id:
        stu_qs = stu_qs.filter(institution_id=institution_id)
    for code in stu_qs.values_list('student_id_card_number', flat=True):
        if not code:
            continue
        m = pattern.match(str(code).strip())
        if m:
            seq = int(m.group(1))
            if seq > max_seq:
                max_seq = seq

    from core.models import ApprovalRequest
    appr_qs = ApprovalRequest.objects.filter(domain='STUDENT_ADMISSION')
    if institution_id:
        appr_qs = appr_qs.filter(institution_id=institution_id)
    for payload, meta in appr_qs.values_list('payload', 'summary_meta'):
        for src in (payload, meta):
            if not isinstance(src, dict):
                continue
            code = src.get('student_id_card_number')
            if not code:
                continue
            m = pattern.match(str(code).strip())
            if m:
                seq = int(m.group(1))
                if seq > max_seq:
                    max_seq = seq

    return f"{year_prefix}{max_seq + 1:04d}"


def generate_next_student_uniq_id(
    institution_id: Optional[Any] = None,
    session_year: Optional[Any] = None,
    admission_date: Optional[Any] = None,
) -> str:
    """
    Generate sequential Student ID in strictly numeric `STD-<YEAR>-<4-DIGIT>` format
    (e.g. `STD-2026-0001`), scanning institution-scoped records first and advancing past
    any global `Student.uniq_id` collisions so uniqueness is always guaranteed without letters.
    """
    year_prefix = resolve_admission_year_prefix(session_year=session_year, admission_date=admission_date)
    prefix = f"STD-{year_prefix}-"
    pattern = re.compile(rf'^{re.escape(prefix)}(\d+)$', re.IGNORECASE)
    max_seq = 0

    stu_qs = Student.objects.filter(uniq_id__istartswith=prefix)
    if institution_id:
        scoped_qs = stu_qs.filter(institution_id=institution_id)
        qs_to_scan = scoped_qs if scoped_qs.exists() else stu_qs
    else:
        qs_to_scan = stu_qs

    for code in qs_to_scan.values_list('uniq_id', flat=True):
        if not code:
            continue
        m = pattern.match(str(code).strip())
        if m:
            seq = int(m.group(1))
            if seq > max_seq:
                max_seq = seq

    next_seq = max_seq + 1
    while True:
        candidate = f"{prefix}{next_seq:04d}"
        if not Student.objects.filter(uniq_id=candidate).exists():
            return candidate
        next_seq += 1


@transaction.atomic
def register_student(institution_id: str, data: Dict[str, Any]) -> Student:
    """
    Registers a new student strictly within the active institution scope.
    """
    if data.get('institution_id'):
        validate_tenant_match(data['institution_id'], institution_id, "Student Registration")

    # Generate sequential unique ID if not provided
    student = Student.objects.create(
        institution_id=institution_id,
        full_name=data.get('full_name'),
        roll_number=data.get('roll_number'),
        gender=data.get('gender', 'MALE'),
        date_of_birth=data.get('date_of_birth'),
        blood_group=data.get('blood_group', 'UNKNOWN'),
        student_class_id=data.get('student_class_id') or data.get('class_id'),
        section_id=data.get('section_id'),
        department_id=data.get('department_id'),
        group_id=data.get('group_id'),
        residential_status=data.get('residential_status', 'NON_RESIDENTIAL'),
        phone=data.get('phone', ''),
        emergency_contact=data.get('emergency_contact', ''),
        status='ACTIVE'
    )
    return student


@transaction.atomic
def promote_student_class(
    student_id: str,
    target_class_id: str,
    target_section_id: str = None,
    institution_id: str = None
) -> Student:
    """Promotes a student to the next class tier."""
    student = Student.objects.filter(id=student_id).first()
    if not student:
        raise ValueError(f"Student #{student_id} not found.")

    if institution_id:
        validate_tenant_match(student.institution_id, institution_id, "Student Promotion")

    student.student_class_id = target_class_id
    if target_section_id:
        student.section_id = target_section_id
    student.save()
    return student


def _next_unique_user_phone_handle(prefix: str, seed: Optional[str] = None) -> str:
    """Generate a unique User.phone_number handle (max 20 chars) for account provisioning."""
    from django.contrib.auth import get_user_model
    User = get_user_model()

    if seed:
        cleaned = re.sub(r'[^a-zA-Z0-9]', '', str(seed)).lower()
        if cleaned:
            candidate = f"{prefix}_{cleaned}"[:20]
            if not User.objects.filter(phone_number=candidate).exists():
                return candidate

    while True:
        candidate = f"{prefix}_{uuid.uuid4().hex[:12]}"[:20]
        if not User.objects.filter(phone_number=candidate).exists():
            return candidate


def _generate_initial_login_password(length: int = 8) -> str:
    """Generates a readable, unambiguous temporary login password for newly admitted accounts."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
    digits = "23456789"
    chars = [secrets.choice(digits), secrets.choice(digits)] + [
        secrets.choice(alphabet) for _ in range(max(4, length - 2))
    ]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars[:length])


@transaction.atomic
def provision_admission_user_accounts(
    student: Student,
    institution=None,
    student_email: Optional[str] = None,
    guardian_email: Optional[str] = None,
    guardian_name: Optional[str] = None,
    guardian_phone: Optional[str] = None,
    performed_by=None,
    include_guardian_account: Optional[bool] = None,
) -> Dict[str, Any]:
    """
    Idempotently creates or links institutional user accounts upon Student Admission
    completion/approval inside the target academy:
      1. Guardian Account (`GUARDIAN`, when `include_guardian_account` is True — skipped for QUICK admission)
      2. Student Account (`STUDENT`) linked via `Student.user`
    Preserves existing staff/admin privileges if a matched parent already holds an elevated role.
    """
    from django.contrib.auth import get_user_model
    from core.models import UserRole, GuardianProfile, StudentGuardian

    User = get_user_model()
    inst = institution or student.institution
    guardian_detail = getattr(student, 'guardian_detail', None)
    if include_guardian_account is None:
        include_guardian_account = str(getattr(student, 'admission_mode', '') or '').upper() != 'QUICK'

    clean_stu_email = str(student_email or getattr(student, 'email', '') or '').strip().lower()
    clean_grd_email = str(
        guardian_email
        or (getattr(guardian_detail, 'primary_guardian_email', '') if guardian_detail else '')
        or ''
    ).strip().lower()
    clean_grd_phone = str(
        guardian_phone
        or (getattr(guardian_detail, 'primary_guardian_phone', '') if guardian_detail else '')
        or (getattr(guardian_detail, 'father_phone', '') if guardian_detail else '')
        or ''
    ).strip()[:20]
    clean_grd_name = str(
        guardian_name
        or (getattr(guardian_detail, 'primary_guardian_name', '') if guardian_detail else '')
        or (getattr(guardian_detail, 'father_name', '') if guardian_detail else '')
        or 'Guardian'
    ).strip()[:150]
    clean_stu_name = str(student.name_en or student.name or 'Student').strip()[:150]

    guardian_role, _ = UserRole.objects.get_or_create(
        code='GUARDIAN',
        defaults={
            'name': 'Guardian',
            'description': 'Parent or legal guardian portal account',
            'hierarchy_level': 60,
            'color_theme': 'purple',
            'is_system_role': False,
        },
    )
    student_role, _ = UserRole.objects.get_or_create(
        code='STUDENT',
        defaults={
            'name': 'Student',
            'description': 'Student learner portal account',
            'hierarchy_level': 70,
            'color_theme': 'cyan',
            'is_system_role': False,
        },
    )

    protected_roles = {'SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STAFF', 'PRINCIPAL', 'DIRECTOR', 'HEADMASTER'}

    # ── 1. Provision or Link Guardian Account (Skipped for Quick Admission) ─────────────
    guardian_user = getattr(guardian_detail, 'user', None) if (include_guardian_account and guardian_detail) else None
    guardian_created = False
    guardian_initial_password: Optional[str] = None

    if include_guardian_account:
        if not guardian_user and clean_grd_email:
            guardian_user = User.objects.filter(email__iexact=clean_grd_email).first()
        if not guardian_user and clean_grd_phone:
            cleaned_digits = re.sub(r'[^\d]', '', clean_grd_phone)
            if len(cleaned_digits) >= 10:
                guardian_user = User.objects.filter(
                    Q(phone_number=clean_grd_phone) | Q(phone_number__endswith=cleaned_digits[-10:])
                ).first()
            else:
                guardian_user = User.objects.filter(phone_number=clean_grd_phone).first()

        if guardian_user:
            update_fields = []
            if inst and not guardian_user.institution_id:
                guardian_user.institution = inst
                update_fields.append('institution')
            if clean_grd_email and not (guardian_user.email or '').strip():
                if not User.objects.filter(email__iexact=clean_grd_email).exclude(pk=guardian_user.pk).exists():
                    guardian_user.email = clean_grd_email
                    update_fields.append('email')
            if clean_grd_name and not (guardian_user.name or '').strip():
                guardian_user.name = clean_grd_name
                update_fields.extend(['name', 'first_name', 'last_name'])
            current_type = str(guardian_user.user_type or '').upper().strip()
            if not guardian_user.is_superuser and current_type not in protected_roles and current_type != 'GUARDIAN':
                guardian_user.user_type = 'GUARDIAN'
                guardian_user.role = guardian_role
                update_fields.extend(['user_type', 'role'])
            if not guardian_user.has_usable_password():
                guardian_initial_password = _generate_initial_login_password()
                guardian_user.set_password(guardian_initial_password)
                update_fields.append('password')
            if update_fields:
                guardian_user.save()
        else:
            phone_for_grd = clean_grd_phone
            if not phone_for_grd or User.objects.filter(phone_number=phone_for_grd).exists():
                phone_for_grd = _next_unique_user_phone_handle('grd')
            safe_grd_email = None
            if clean_grd_email and not User.objects.filter(email__iexact=clean_grd_email).exists():
                safe_grd_email = clean_grd_email

            guardian_initial_password = _generate_initial_login_password()
            guardian_user = User.objects.create_user(
                phone_number=phone_for_grd,
                password=guardian_initial_password,
                email=safe_grd_email,
                name=clean_grd_name,
                institution=inst,
                user_type='GUARDIAN',
                role=guardian_role,
                is_staff=False,
                is_active=True,
                parent=performed_by if getattr(performed_by, 'is_authenticated', False) else None,
            )
            guardian_created = True

        # Sync GuardianProfile & StudentGuardian links
        gp_defaults = {
            'name_en': clean_grd_name,
            'institution': inst,
            'name_i18n': getattr(guardian_detail, 'primary_guardian_name_i18n', None) or {'en': clean_grd_name},
            'occupation': getattr(guardian_detail, 'father_occupation', None) or '',
            'nid_no': getattr(guardian_detail, 'guardian_nid', None) or '',
            'relation_default': getattr(guardian_detail, 'guardian_relation', None) or 'Father',
            'emergency_contact_phone': getattr(guardian_detail, 'emergency_contact_phone', None) or clean_grd_phone,
        }
        gp, _ = GuardianProfile.objects.get_or_create(
            user=guardian_user,
            defaults=gp_defaults,
        )
        gp_fields = []
        if inst and not gp.institution_id:
            gp.institution = inst
            gp_fields.append('institution')
        if clean_grd_name and not (gp.name_en or '').strip():
            gp.name_en = clean_grd_name
            gp_fields.append('name_en')
        if guardian_detail:
            if getattr(guardian_detail, 'guardian_nid', None) and not (gp.nid_no or '').strip():
                gp.nid_no = guardian_detail.guardian_nid
                gp_fields.append('nid_no')
            if getattr(guardian_detail, 'emergency_contact_phone', None) and not (gp.emergency_contact_phone or '').strip():
                gp.emergency_contact_phone = guardian_detail.emergency_contact_phone
                gp_fields.append('emergency_contact_phone')
        if gp_fields:
            gp.save()
        gp.students.add(student)

        if guardian_detail:
            gd_fields = []
            if guardian_detail.user_id != guardian_user.id:
                guardian_detail.user = guardian_user
                gd_fields.append('user')
            if clean_grd_email and guardian_detail.primary_guardian_email != clean_grd_email:
                guardian_detail.primary_guardian_email = clean_grd_email
                gd_fields.append('primary_guardian_email')
            if gd_fields:
                guardian_detail.save(update_fields=gd_fields)
        else:
            StudentGuardian.objects.create(
                student=student,
                primary_guardian_name=clean_grd_name,
                primary_guardian_phone=clean_grd_phone,
                primary_guardian_email=clean_grd_email or None,
                user=guardian_user,
                created_by=performed_by or guardian_user,
            )

    # ── 2. Provision or Link Student Account ────────────────────────────────────────────
    student_user = getattr(student, 'user', None)
    student_created = False
    student_initial_password: Optional[str] = None

    # Prevent student account from colliding with the guardian's email or account
    effective_stu_email = clean_stu_email
    if (
        effective_stu_email
        and guardian_user
        and guardian_user.email
        and effective_stu_email == guardian_user.email.strip().lower()
    ):
        effective_stu_email = ''

    if not student_user and effective_stu_email:
        candidate_stu_user = User.objects.filter(email__iexact=effective_stu_email).first()
        if (
            candidate_stu_user
            and (not guardian_user or candidate_stu_user.pk != guardian_user.pk)
            and not getattr(candidate_stu_user, 'is_staff', False)
            and not candidate_stu_user.is_superuser
            and not hasattr(candidate_stu_user, 'student_profile')
        ):
            student_user = candidate_stu_user

    if student_user:
        stu_u_fields = []
        if inst and not student_user.institution_id:
            student_user.institution = inst
            stu_u_fields.append('institution')
        if effective_stu_email and not (student_user.email or '').strip():
            if not User.objects.filter(email__iexact=effective_stu_email).exclude(pk=student_user.pk).exists():
                student_user.email = effective_stu_email
                stu_u_fields.append('email')
        if clean_stu_name and not (student_user.name or '').strip():
            student_user.name = clean_stu_name
            stu_u_fields.extend(['name', 'first_name', 'last_name'])
        if not student_user.user_type or student_user.user_type == 'STUDENT':
            if not student_user.role_id:
                student_user.role = student_role
                stu_u_fields.append('role')
            if not student_user.user_type:
                student_user.user_type = 'STUDENT'
                stu_u_fields.append('user_type')
        if not student_user.has_usable_password():
            student_initial_password = _generate_initial_login_password()
            student_user.set_password(student_initial_password)
            stu_u_fields.append('password')
        if stu_u_fields:
            student_user.save()
    else:
        preferred_handle = str(student.uniq_id or '').strip()[:20]
        if preferred_handle and not User.objects.filter(phone_number=preferred_handle).exists():
            stu_handle = preferred_handle
        else:
            stu_handle = _next_unique_user_phone_handle(
                'stu',
                student.uniq_id or student.student_id_card_number or str(student.id),
            )
        safe_stu_email = None
        if effective_stu_email and not User.objects.filter(email__iexact=effective_stu_email).exists():
            safe_stu_email = effective_stu_email

        student_initial_password = _generate_initial_login_password()
        student_user = User.objects.create_user(
            phone_number=stu_handle,
            password=student_initial_password,
            email=safe_stu_email,
            name=clean_stu_name,
            name_bn=student.bangla_name or None,
            institution=inst,
            user_type='STUDENT',
            role=student_role,
            is_staff=False,
            is_active=True,
            parent=guardian_user or (performed_by if getattr(performed_by, 'is_authenticated', False) else None),
        )
        student_created = True

    stu_update_fields = []
    if student.user_id != student_user.id:
        student.user = student_user
        stu_update_fields.append('user')
    if clean_stu_email and student.email != clean_stu_email:
        student.email = clean_stu_email
        stu_update_fields.append('email')
    if stu_update_fields:
        student.save(update_fields=stu_update_fields)

    return {
        'student_account': {
            'user_id': student_user.id,
            'name': student_user.name or clean_stu_name,
            'login_id': student.uniq_id or student_user.phone_number,
            'email': student_user.email or '',
            'phone_number': student_user.phone_number,
            'initial_password': student_initial_password,
            'role_code': student_user.user_type,
            'institution_id': str(student_user.institution_id) if student_user.institution_id else '',
            'created': student_created,
        },
        'guardian_account': (
            {
                'user_id': guardian_user.id,
                'name': guardian_user.name or clean_grd_name,
                'login_id': guardian_user.email or guardian_user.phone_number,
                'email': guardian_user.email or '',
                'phone_number': guardian_user.phone_number,
                'initial_password': guardian_initial_password,
                'role_code': guardian_user.user_type,
                'institution_id': str(guardian_user.institution_id) if guardian_user.institution_id else '',
                'created': guardian_created,
            }
            if guardian_user
            else None
        ),
    }


def resolve_student_requires_guardian_account(student: Student) -> bool:
    """
    Determines whether an existing Student belongs to the Full Institutional admission flow
    (explicit `admission_mode == 'FULL'` or legacy full-admission record with guardian & documents)
    vs Quick Admission (student account only).
    """
    if str(getattr(student, 'admission_mode', '') or '').upper() == 'FULL':
        return True
    gd = getattr(student, 'guardian_detail', None)
    if gd is not None and student.documents.exists():
        has_named_guardian = any(
            str(val or '').strip()
            for val in (gd.primary_guardian_name, gd.father_name, gd.mother_name)
        )
        has_guardian_contact = any(
            str(val or '').strip()
            for val in (gd.primary_guardian_phone, gd.father_phone, gd.mother_phone, gd.primary_guardian_email)
        )
        if has_named_guardian and has_guardian_contact:
            return True
    return False


def backfill_all_admission_accounts(
    institution_id: Optional[Any] = None,
    dry_run: bool = False,
    performed_by=None,
) -> Dict[str, Any]:
    """
    Retroactively provisions Student (for ALL prior admissions) and Guardian (ONLY for Full Admissions)
    user accounts + GuardianProfile linkages across existing records cleanly and idempotently.
    """
    qs = (
        Student.objects
        .select_related('user', 'institution', 'guardian_detail', 'guardian_detail__user')
        .prefetch_related('documents')
        .order_by('id')
    )
    if institution_id:
        qs = qs.filter(institution_id=institution_id)

    summary: Dict[str, Any] = {
        'total_scanned': 0,
        'full_admission_count': 0,
        'quick_admission_count': 0,
        'student_accounts_created': 0,
        'student_accounts_existing': 0,
        'guardian_accounts_created': 0,
        'guardian_accounts_existing': 0,
        'upgraded_legacy_full_modes': 0,
        'credentials': [],
    }

    for student in qs:
        summary['total_scanned'] += 1
        is_full = resolve_student_requires_guardian_account(student)
        if is_full:
            summary['full_admission_count'] += 1
            if str(student.admission_mode or '').upper() != 'FULL':
                summary['upgraded_legacy_full_modes'] += 1
                if not dry_run:
                    student.admission_mode = 'FULL'
                    student.save(update_fields=['admission_mode'])
        else:
            summary['quick_admission_count'] += 1

        if dry_run:
            if student.user_id:
                summary['student_accounts_existing'] += 1
            else:
                summary['student_accounts_created'] += 1
            if is_full:
                gd = getattr(student, 'guardian_detail', None)
                if gd and gd.user_id:
                    summary['guardian_accounts_existing'] += 1
                else:
                    summary['guardian_accounts_created'] += 1
            continue

        result = provision_admission_user_accounts(
            student=student,
            institution=student.institution,
            performed_by=performed_by,
            include_guardian_account=is_full,
        )
        stu_acc = result.get('student_account') or {}
        grd_acc = result.get('guardian_account')
        if stu_acc.get('created'):
            summary['student_accounts_created'] += 1
        else:
            summary['student_accounts_existing'] += 1
        if is_full and grd_acc:
            if grd_acc.get('created'):
                summary['guardian_accounts_created'] += 1
            else:
                summary['guardian_accounts_existing'] += 1

        if stu_acc.get('created') or (grd_acc and grd_acc.get('created')):
            summary['credentials'].append({
                'student_id': student.uniq_id or str(student.id),
                'student_name': student.name_en or student.name or '',
                'admission_mode': 'FULL' if is_full else 'QUICK',
                'student_login': stu_acc.get('login_id'),
                'student_initial_password': stu_acc.get('initial_password'),
                'guardian_login': grd_acc.get('login_id') if grd_acc else None,
                'guardian_initial_password': grd_acc.get('initial_password') if grd_acc else None,
            })

    return summary
