"""
Unified ERP Notification Context Builder
========================================
Builds DocLab-compatible dictionary payloads from real Student, Guardian,
Staff, Attendance, Hifz Daily Report, and Institution database models.
"""

from django.utils import timezone


def get_student_guardian_info(student):
    """
    Extracts primary guardian name, phone number, and linked User model for a Student.
    Checks guardian_detail (primary/father/mother), student.details, and linked GuardianProfile.
    """
    if not student:
        return ("Guardian", None, None)

    guardian_name = getattr(student, "guardian_name", None)
    guardian_phone = getattr(student, "guardian_phone", None)
    guardian_user = None

    g_detail = getattr(student, "guardian_detail", None)
    if g_detail:
        guardian_phone = (
            getattr(g_detail, "primary_guardian_phone", None)
            or getattr(g_detail, "father_phone", None)
            or getattr(g_detail, "mother_phone", None)
            or getattr(g_detail, "emergency_contact_phone", None)
            or guardian_phone
        )
        guardian_name = (
            getattr(g_detail, "primary_guardian_name", None)
            or getattr(g_detail, "father_name", None)
            or getattr(g_detail, "mother_name", None)
            or guardian_name
        )

    s_detail = getattr(student, "details", None)
    if s_detail:
        guardian_phone = (
            guardian_phone
            or getattr(s_detail, "guardian_phone", None)
            or getattr(s_detail, "emergency_phone", None)
        )
        guardian_name = (
            guardian_name
            or getattr(s_detail, "guardian_name", None)
            or getattr(s_detail, "father_name", None)
        )

    if hasattr(student, "guardians") and student.guardians.exists():
        g_profile = student.guardians.select_related("user").first()
        if g_profile:
            guardian_name = guardian_name or getattr(g_profile, "name_en", None)
            if g_profile.user:
                guardian_user = g_profile.user
                guardian_phone = guardian_phone or getattr(g_profile.user, "phone_number", None)
                guardian_name = guardian_name or g_profile.user.get_full_name()

    return (guardian_name or "Guardian", guardian_phone, guardian_user)


def build_erp_notification_context(
    institution=None,
    student=None,
    staff=None,
    report=None,
    extra_context=None,
):
    """
    Builds a single canonical dictionary containing DocLab-compatible keys
    across Student, Academic, Guardian, Hifz, Staff, and Institution scopes.
    """
    now = timezone.localtime(timezone.now()) if timezone.is_aware(timezone.now()) else timezone.now()

    ctx = {
        "date": now.strftime("%Y-%m-%d"),
        "time": now.strftime("%I:%M %p"),
        "issue_date": now.strftime("%d %b %Y"),
    }

    if institution:
        ctx.update({
            "institution_name": getattr(institution, "name", "") or "SPR Note",
            "institution_phone": getattr(institution, "phone", "") or getattr(institution, "contact_number", "") or "",
            "institution_email": getattr(institution, "email", "") or "",
            "institution_address": getattr(institution, "address", "") or "",
        })

    if student:
        guardian_name, guardian_phone, guardian_user = get_student_guardian_info(student)
        stu_name = (
            getattr(student, "name_en", None)
            or getattr(student, "name", None)
            or getattr(student, "bangla_name", None)
            or "Student"
        )
        cls_obj = getattr(student, "student_class", None)
        sec_obj = getattr(student, "section", None)
        dept_obj = getattr(cls_obj, "department", None) if cls_obj else None
        s_detail = getattr(student, "details", None)
        g_detail = getattr(student, "guardian_detail", None)

        ctx.update({
            "student_name": stu_name,
            "student-name": stu_name,
            "student_name_bn": getattr(student, "bangla_name", "") or (getattr(s_detail, "name_bn", "") if s_detail else ""),
            "student_id": getattr(student, "uniq_id", "") or str(getattr(student, "id", "")),
            "roll_number": str(getattr(student, "roll_number", None) or "--"),
            "class_name": cls_obj.name if cls_obj else "",
            "class": cls_obj.name if cls_obj else "",
            "section_name": getattr(sec_obj, "section_name", "") if sec_obj else "",
            "section": getattr(sec_obj, "section_name", "") if sec_obj else "",
            "department_name": dept_obj.name if dept_obj else "",
            "dept": dept_obj.name if dept_obj else "",
            "guardian_name": guardian_name,
            "guardian_phone": guardian_phone or "",
            "guardian_email": getattr(guardian_user, "email", "") if guardian_user else "",
            "father_name": (
                (getattr(g_detail, "father_name", "") if g_detail else "")
                or (getattr(s_detail, "father_name", "") if s_detail else "")
                or guardian_name
            ),
            "blood_group": (getattr(s_detail, "blood_group", "") if s_detail else "") or getattr(student, "blood_group", "") or "",
            "action_url": f"/students?id={student.id}",
        })

    if staff:
        staff_user = getattr(staff, "user", None)
        staff_name = (
            getattr(staff, "name_en", None)
            or getattr(staff, "name_bn", None)
            or (staff_user.get_full_name() if staff_user else "Staff Member")
        )
        desig = getattr(staff, "designation", None)
        ctx.update({
            "staff_name": staff_name,
            "teacher_name": staff_name,
            "designation": str(desig) if desig else "",
            "employee_id": getattr(staff, "employee_id", "") or str(getattr(staff, "id", "")),
            "staff_phone": (getattr(staff_user, "phone_number", "") if staff_user else "") or getattr(staff, "emergency_contact", "") or "",
        })

    if report:
        score_val = getattr(report, "score", None)
        ctx.update({
            "date": str(getattr(report, "date", ctx["date"]))[:10],
            "session_name": getattr(report, "session_name", "") or "",
            "session": getattr(report, "session_name", "") or "",
            "status": str(getattr(report, "status", "") or ""),
            "score": str(score_val if score_val is not None else "--"),
            "total_mistake": str(getattr(report, "total_mistake", 0) or 0),
            "total-mis": str(getattr(report, "total_mistake", 0) or 0),
            "total_stuck": str(getattr(report, "total_stuck", 0) or 0),
            "total-stuck": str(getattr(report, "total_stuck", 0) or 0),
            "total_page": str(getattr(report, "total_page", 0) or 0),
            "remarks": getattr(report, "comment", "") or "",
            "student_name": getattr(report, "student_name", None) or ctx.get("student_name", ""),
        })

    if isinstance(extra_context, dict):
        for k, v in extra_context.items():
            if v is not None:
                ctx[k] = v

    return ctx


def build_sample_context_for_scope(institution, scope_id: str = "", student_id=None, staff_id=None):
    """
    Returns real live database context (picking the specified or first active record)
    with clean institutional defaults so template previews show realistic live values.
    """
    from core.models import Student, StaffProfile, StudentDailyReport

    student = None
    staff = None
    report = None

    if institution:
        stu_qs = Student.objects.filter(institution=institution, is_deleted=False).select_related(
            "student_class", "student_class__department", "section", "details", "guardian_detail"
        )
        if student_id:
            student = stu_qs.filter(id=student_id).first()
        if not student:
            student = stu_qs.order_by("roll_number", "id").first()

        stf_qs = StaffProfile.objects.filter(institution=institution, is_active=True).select_related("user")
        if staff_id:
            staff = stf_qs.filter(id=staff_id).first()
        if not staff:
            staff = stf_qs.first()

        if student:
            report = StudentDailyReport.objects.filter(student=student).order_by("-date").first()

    sample_extras = {
        "student_name": "Muhammad Abdullah" if not student else None,
        "roll_number": "101" if not student else None,
        "class_name": "Hifzul Quran" if not student else None,
        "section_name": "Section A" if not student else None,
        "guardian_name": "Abdur Rahman" if not student else None,
        "due_amount": "1500",
        "paid_amount": "1500",
        "fee_amount": "1500",
        "voucher_no": "INV-2026-0412",
        "due_date": "2026-12-10",
        "exam_name": "Second Term Examination",
        "gpa": "5.00",
        "grade": "A+",
        "obtained_marks": "890",
        "total_marks": "1000",
        "merit_position": "1st",
        "checkpoint_name": "Fajr Roll Call",
        "late_minutes": "12",
        "leave_type": "Casual Leave",
        "start_date": "2026-12-03",
        "end_date": "2026-12-05",
        "leave_status": "APPROVED",
        "message": "Institutional notice summary will appear here.",
        "sender_name": "Administration",
    }
    clean_extras = {k: v for k, v in sample_extras.items() if v is not None}

    return build_erp_notification_context(
        institution=institution,
        student=student,
        staff=staff,
        report=report,
        extra_context=clean_extras,
    )
