"""
Student Domain Mutations & Business Workflows
"""

import re
from typing import Dict, Any, Optional
from django.db import transaction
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
