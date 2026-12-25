
from core.serializers.students import StudentSerializer
import json
import uuid
from datetime import datetime, date, timedelta
from decimal import Decimal
from django.utils import timezone
from django.db import IntegrityError, connection, transaction
from django.db.models import Max, Q, Count, Avg, Sum
from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes

from core.models import (
    User, UserRole, RoleActionPermission, AcademicInstitution, InstitutionCategory,
    AcademicBranch, AcademicDepartment, Address, StudentClass, ClassSection,
    ClassPeriodSlot, StudentGroup, Session, SavedMessage, Student, StudentDetail,
    StudentAcademicHistory, StudentDailyReport, ReportPortion, ReportErrorDetail,
    ReportStatus, UserNotificationPreference, UserSecurity, AppSectionCategory,
    AppSection, RoleSectionPermission, GroupSectionPermission, UserSectionOverride,
    FeatureFlagAuditLog, UserPasskey, QRSessionTicket, SystemSetting,
    StudentAcademicDetail, StudentGuardian, StudentDocument, RoleInviteToken,
    StaffProfile, TeacherDetail, GeneralStaffDetail, TeacherAssignment,
    GeneralStaffDuty, StaffAttendance, StaffLeaveRequest, AcademicCalendarEvent,
    InstitutionalTask, AttendanceSessionSlot, StudentAttendance, DynamicPeriodSlot,
    TeacherRoutineSchedule, TeacherPeriodAttendanceRecord, GateEntryExitLog,
    AdHocHeadcountSession, BiometricDevice, RawAttendancePunchLog,
    AttendancePolicySetting, DocumentTemplateConfig, NotificationGatewayConfig,
    NotificationTemplate, NotificationTriggerRule, InAppNotification,
    NotificationDispatchLog, UserSession, UserDevice, UserLoginLog, UserActivityLog,
    ActivityLog, TeacherProfile, GuardianProfile,
    AcademicGoal, DailyLessonPlan, LessonEvaluation, HomeworkAssignment, HomeworkSubmission
)
from core.services import get_scoped_tenant_id

User = get_user_model()

class ReportPortionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReportPortion
        fields = [
            'id',
            'start_juz', 'start_page', 'start_surah_number', 'start_ayah',
            'end_juz',   'end_page',   'end_surah_number',   'end_ayah',
        ]
        extra_kwargs = {
            'start_juz':          {'required': False, 'allow_null': True},
            'end_juz':            {'required': False, 'allow_null': True},
            'start_page':         {'required': False},
            'end_page':           {'required': False},
            'start_surah_number': {'required': False, 'allow_null': True},
            'end_surah_number':   {'required': False, 'allow_null': True},
            'start_ayah':         {'required': False},
            'end_ayah':           {'required': False},
        }


class ReportErrorDetailSerializer(serializers.ModelSerializer):
    ayah = serializers.IntegerField(required=False, default=1)

    class Meta:
        model = ReportErrorDetail
        fields = ['id', 'type', 'juz', 'page', 'surah_number', 'ayah']
        extra_kwargs = {
            'juz':          {'required': False, 'allow_null': True},
            'page':         {'required': False},
            'surah_number': {'required': False, 'allow_null': True},
            'ayah':         {'required': False},
        }

    def to_internal_value(self, data):
        # Defensive copy to allow mutation
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        raw_ayah = data.get('ayah')
        if raw_ayah is not None:
            if isinstance(raw_ayah, str):
                import re
                nums = re.findall(r'\d+', raw_ayah)
                data['ayah'] = int(nums[0]) if nums else 1
            elif isinstance(raw_ayah, (int, float)):
                data['ayah'] = int(raw_ayah)
            else:
                data['ayah'] = 1
        else:
            data['ayah'] = 1
        return super().to_internal_value(data)


class ReportStatusSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReportStatus
        fields = [
            'id',
            'is_edited', 'edit_time',
            'is_locked', 'lock_time',
            'is_deleted', 'delete_time',
            'created_at', 'updated_at',
        ]


class StudentDailyReportSerializer(serializers.ModelSerializer):
    # â”€â”€ Normalized nested (writable) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    portions = ReportPortionSerializer(many=True, required=False, default=list)
    error_details = ReportErrorDetailSerializer(many=True, required=False, default=list)

    mistake_details = serializers.SerializerMethodField()
    stuck_details   = serializers.SerializerMethodField()
    mistakes        = serializers.SerializerMethodField()
    stucks          = serializers.SerializerMethodField()

    # â”€â”€ Report Status (Nested & Flattened) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    status_info = ReportStatusSerializer(read_only=True)
    report_status = ReportStatusSerializer(source='status_info', read_only=True)
    is_edited = serializers.SerializerMethodField()
    edit_time = serializers.SerializerMethodField()
    edited_at = serializers.SerializerMethodField()
    is_locked = serializers.SerializerMethodField()
    lock_time = serializers.SerializerMethodField()
    is_deleted = serializers.SerializerMethodField()
    delete_time = serializers.SerializerMethodField()

    # ── Related info ──────────────────────────────────────────
    student_details = StudentSerializer(source='student', read_only=True)
    student_name = serializers.CharField(required=False, allow_blank=True)
    student_group = serializers.CharField(source='student.group_name', read_only=True)
    section_id = serializers.SerializerMethodField()
    section_name = serializers.SerializerMethodField()
    student_section = serializers.SerializerMethodField()
    student_section_name = serializers.SerializerMethodField()
    class_id = serializers.SerializerMethodField()
    student_class_id = serializers.SerializerMethodField()
    class_name = serializers.SerializerMethodField()
    student_class_name = serializers.SerializerMethodField()
    department_id = serializers.SerializerMethodField()
    department_name = serializers.SerializerMethodField()
    department_code = serializers.SerializerMethodField()
    date = serializers.DateTimeField(format="%Y-%m-%d %H:%M:%S", required=False)
    student = serializers.PrimaryKeyRelatedField(
        queryset=Student.objects.all(), required=False, allow_null=True
    )
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)

    # â”€â”€ Lesson & Book progress metadata â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    lesson_title = serializers.CharField(required=False, allow_blank=True, default='')
    book_title = serializers.CharField(required=False, allow_blank=True, default='')
    progress_mode = serializers.CharField(required=False, allow_blank=True, default='QURAN')
    lesson_covered = serializers.CharField(source='lesson_title', read_only=True)
    curriculum_book_name = serializers.CharField(source='book_title', read_only=True)
    book_name = serializers.CharField(source='book_title', read_only=True)

    # â”€â”€ Display helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    date_time     = serializers.SerializerMethodField()
    report_date   = serializers.SerializerMethodField()
    generate_date = serializers.SerializerMethodField()
    formattedDate = serializers.SerializerMethodField()
    formattedTime = serializers.SerializerMethodField()
    teacher_name  = serializers.SerializerMethodField()
    teacher       = serializers.SerializerMethodField()
    total_mistake = serializers.SerializerMethodField()
    total_stuck   = serializers.SerializerMethodField()

    class Meta:
        model = StudentDailyReport
        fields = [
            'id', 'report_unique_id', 'date', 'date_time', 'report_date', 'generate_date',
            'formattedDate', 'formattedTime',
            'student', 'student_name', 'student_group',
            'section_id', 'section_name', 'student_section', 'student_section_name',
            'class_id', 'student_class_id', 'class_name', 'student_class_name',
            'department_id', 'department_name', 'department_code',
            'student_details',
            'session_name',
            'total_page',
            'total_mistake', 'total_stuck',
            'score', 'status', 'teacher_id', 'teacher_name', 'teacher',
            'is_edited', 'edit_time', 'edited_at',
            'is_locked', 'lock_time',
            'is_deleted', 'delete_time',
            'status_info',
            'report_status',
            'comment',
            'lesson_title', 'book_title', 'progress_mode',
            'lesson_covered', 'curriculum_book_name', 'book_name',
            'juz_and_pages',
            'portions',
            'error_details',
            'mistake_details',
            'stuck_details',
            'mistakes',
            'stucks',
            'created_by',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['created_by', 'report_unique_id']

    # â”€â”€ Computed status fields â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_edited(self, obj):
        st = getattr(obj, 'status_info', None)
        return st.is_edited if st else False

    @extend_schema_field(OpenApiTypes.STR)
    def get_edit_time(self, obj):
        st = getattr(obj, 'status_info', None)
        return st.edit_time.isoformat() if (st and st.edit_time) else None

    @extend_schema_field(OpenApiTypes.STR)
    def get_edited_at(self, obj):
        return self.get_edit_time(obj)

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_locked(self, obj):
        st = getattr(obj, 'status_info', None)
        return st.is_locked if st else False

    @extend_schema_field(OpenApiTypes.STR)
    def get_lock_time(self, obj):
        st = getattr(obj, 'status_info', None)
        return st.lock_time.isoformat() if (st and st.lock_time) else None

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_deleted(self, obj):
        st = getattr(obj, 'status_info', None)
        return st.is_deleted if st else False

    @extend_schema_field(OpenApiTypes.STR)
    def get_delete_time(self, obj):
        st = getattr(obj, 'status_info', None)
        return st.delete_time.isoformat() if (st and st.delete_time) else None

    # â”€â”€ Computed compat fields â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_mistake_details(self, obj):
        items = [
            ed for ed in obj.error_details.all()
            if ed.type == 'Mistake'
        ]
        return [
            {
                'id': ed.id,
                'juz': str(ed.juz) if ed.juz is not None else '',
                'page': str(ed.page),
                'ayah': str(ed.ayah) if ed.ayah else '',
                'ayahs': [{'id': f"a_{ed.id}", 'value': str(ed.ayah)}] if ed.ayah else []
            }
            for ed in items
        ]

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_stuck_details(self, obj):
        items = [
            ed for ed in obj.error_details.all()
            if ed.type == 'Stuck'
        ]
        return [
            {
                'id': ed.id,
                'juz': str(ed.juz) if ed.juz is not None else '',
                'page': str(ed.page),
                'ayah': str(ed.ayah) if ed.ayah else '',
                'ayahs': [{'id': f"a_{ed.id}", 'value': str(ed.ayah)}] if ed.ayah else []
            }
            for ed in items
        ]

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_mistakes(self, obj):
        return self.get_mistake_details(obj)

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_stucks(self, obj):
        return self.get_stuck_details(obj)

    @extend_schema_field(OpenApiTypes.INT)
    def get_total_mistake(self, obj):
        if hasattr(obj, 'error_details'):
            items = [ed for ed in obj.error_details.all() if ed.type == 'Mistake']
            if items:
                return len(items)
        return obj.total_mistake or 0

    @extend_schema_field(OpenApiTypes.INT)
    def get_total_stuck(self, obj):
        if hasattr(obj, 'error_details'):
            items = [ed for ed in obj.error_details.all() if ed.type == 'Stuck']
            if items:
                return len(items)
        return obj.total_stuck or 0

    @extend_schema_field(OpenApiTypes.STR)
    def get_date_time(self, obj):
        dt = obj.created_at or obj.date
        if dt:
            local_dt = timezone.localtime(dt) if timezone.is_aware(dt) else dt
            return local_dt.strftime("%Y-%m-%d %I:%M:%S %p")
        return ""

    @extend_schema_field(OpenApiTypes.STR)
    def get_report_date(self, obj):
        dt = obj.date or obj.created_at
        if dt:
            local_dt = timezone.localtime(dt) if timezone.is_aware(dt) else dt
            return local_dt.strftime("%Y-%m-%d")
        return ""

    @extend_schema_field(OpenApiTypes.STR)
    def get_generate_date(self, obj):
        dt = obj.created_at or obj.date
        if dt:
            local_dt = timezone.localtime(dt) if timezone.is_aware(dt) else dt
            return local_dt.strftime("%Y-%m-%d %I:%M:%S %p")
        return ""

    @extend_schema_field(OpenApiTypes.STR)
    def get_formattedDate(self, obj):
        dt = obj.date or obj.created_at
        if dt:
            local_dt = timezone.localtime(dt) if timezone.is_aware(dt) else dt
            return local_dt.strftime("%b %d, %Y")
        return ""

    @extend_schema_field(OpenApiTypes.STR)
    def get_formattedTime(self, obj):
        # Time comes from actual creation timestamp, not date-only recitation date
        dt = obj.created_at or obj.date
        if dt:
            local_dt = timezone.localtime(dt) if timezone.is_aware(dt) else dt
            return local_dt.strftime("%I:%M %p")
        return ""

    @extend_schema_field(OpenApiTypes.STR)
    def get_teacher_name(self, obj):
        # 1. Direct lookup by created_by (zero DB query, pre-loaded in select_related)
        if obj.created_by:
            name = getattr(obj.created_by, 'name', '') or obj.created_by.get_full_name() or getattr(obj.created_by, 'phone_number', '')
            if name:
                return name

        # 2. Direct lookup by teacher_id
        if obj.teacher_id:
            try:
                from core.models import StaffProfile, User
                staff = StaffProfile.objects.filter(
                    Q(user_id=obj.teacher_id) | Q(employee_id=str(obj.teacher_id))
                ).select_related('user').first()
                if staff and staff.user and staff.user.name:
                    return staff.user.name
                user = User.objects.filter(id=obj.teacher_id).first()
                if user:
                    return user.name or user.get_full_name() or getattr(user, 'phone_number', '') or "Staff Teacher"
            except Exception:
                pass

        # 3. Lookup by student's section / class teacher or institution admin
        if obj.student_id:
            try:
                stu = obj.student
                if stu:
                    sec = getattr(stu, 'section', None)
                    if sec and getattr(sec, 'class_teacher', None):
                        ct = sec.class_teacher
                        if hasattr(ct, 'user') and ct.user and ct.user.name:
                            return ct.user.name
                    cls = getattr(stu, 'student_class', None)
                    if cls and getattr(cls, 'class_teacher', None):
                        ct = cls.class_teacher
                        if hasattr(ct, 'user') and ct.user and ct.user.name:
                            return ct.user.name
                    inst = getattr(stu, 'institution', None)
                    if inst:
                        adm = inst.staff_members.filter(staff_type='ADMIN', is_active=True).select_related('user').first()
                        if adm and adm.user and adm.user.name:
                            return adm.user.name
            except Exception:
                pass

        # 4. Fallback to current authenticated user if in request context
        req = self.context.get('request')
        if req and getattr(req, 'user', None) and req.user.is_authenticated:
            return req.user.name or req.user.get_full_name() or "Staff Teacher"

        return "Staff Teacher"

    @extend_schema_field(OpenApiTypes.STR)
    def get_teacher(self, obj):
        return self.get_teacher_name(obj)

    def _resolve_snapshot_dept(self, obj):
        if getattr(obj, 'department_id', None) and getattr(obj, 'department', None):
            return obj.department
        if getattr(obj, 'student_class_id', None) and getattr(obj, 'student_class', None) and getattr(obj.student_class, 'department', None):
            return obj.student_class.department
        stu = getattr(obj, 'student', None)
        if stu and getattr(stu, 'student_class', None) and getattr(stu.student_class, 'department', None):
            return stu.student_class.department
        return None

    @extend_schema_field(OpenApiTypes.STR)
    def get_section_id(self, obj):
        if getattr(obj, 'section_id', None):
            return str(obj.section_id)
        stu = getattr(obj, 'student', None)
        return str(stu.section_id) if (stu and getattr(stu, 'section_id', None)) else ''

    @extend_schema_field(OpenApiTypes.STR)
    def get_section_name(self, obj):
        if getattr(obj, 'section_id', None) and getattr(obj, 'section', None):
            return obj.section.section_name or ''
        if getattr(obj, 'section_name', ''):
            return obj.section_name
        stu = getattr(obj, 'student', None)
        if stu and getattr(stu, 'section', None):
            return stu.section.section_name or ''
        return ''

    @extend_schema_field(OpenApiTypes.STR)
    def get_student_section(self, obj):
        return self.get_section_name(obj)

    @extend_schema_field(OpenApiTypes.STR)
    def get_student_section_name(self, obj):
        return self.get_section_name(obj)

    @extend_schema_field(OpenApiTypes.STR)
    def get_class_id(self, obj):
        if getattr(obj, 'student_class_id', None):
            return str(obj.student_class_id)
        stu = getattr(obj, 'student', None)
        return str(stu.student_class_id) if (stu and getattr(stu, 'student_class_id', None)) else ''

    @extend_schema_field(OpenApiTypes.STR)
    def get_student_class_id(self, obj):
        return self.get_class_id(obj)

    @extend_schema_field(OpenApiTypes.STR)
    def get_class_name(self, obj):
        if getattr(obj, 'student_class_id', None) and getattr(obj, 'student_class', None):
            return obj.student_class.name or ''
        if getattr(obj, 'class_name', ''):
            return obj.class_name
        stu = getattr(obj, 'student', None)
        if stu and getattr(stu, 'student_class', None):
            return stu.student_class.name or ''
        return ''

    @extend_schema_field(OpenApiTypes.STR)
    def get_student_class_name(self, obj):
        return self.get_class_name(obj)

    @extend_schema_field(OpenApiTypes.STR)
    def get_department_id(self, obj):
        if getattr(obj, 'department_id', None):
            return str(obj.department_id)
        dept = self._resolve_snapshot_dept(obj)
        return str(dept.id) if dept else ''

    @extend_schema_field(OpenApiTypes.STR)
    def get_department_name(self, obj):
        if getattr(obj, 'department_id', None) and getattr(obj, 'department', None):
            return obj.department.name or ''
        if getattr(obj, 'department_name', ''):
            return obj.department_name
        dept = self._resolve_snapshot_dept(obj)
        return dept.name if dept else ''

    @extend_schema_field(OpenApiTypes.STR)
    def get_department_code(self, obj):
        dept = self._resolve_snapshot_dept(obj)
        return getattr(dept, 'code', '') or '' if dept else ''

    # â”€â”€ Input pre-processing â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    def to_internal_value(self, data):
        mutable_data = data.copy() if hasattr(data, 'copy') else dict(data)

        date_val = mutable_data.get('report_date') or mutable_data.get('date')
        if date_val:
            if isinstance(date_val, datetime):
                mutable_data['date'] = date_val
            elif isinstance(date_val, date):
                local_now_time = timezone.localtime(timezone.now()).time()
                mutable_data['date'] = timezone.make_aware(datetime.combine(date_val, local_now_time))
            elif isinstance(date_val, str) and date_val.strip():
                clean_str = date_val.strip()
                parsed_dt = None
                try:
                    from dateutil import parser
                    parsed_dt = parser.parse(clean_str)
                except Exception:
                    for fmt in ["%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d %b %Y", "%d %B %Y", "%Y/%m/%d", "%d.%m.%Y"]:
                        try:
                            parsed_dt = datetime.strptime(clean_str, fmt)
                            break
                        except ValueError:
                            pass
                if parsed_dt:
                    if parsed_dt.time() == datetime.min.time():
                        local_now_time = timezone.localtime(timezone.now()).time()
                        parsed_dt = datetime.combine(parsed_dt.date(), local_now_time)
                    mutable_data['date'] = timezone.make_aware(parsed_dt) if timezone.is_naive(parsed_dt) else parsed_dt
                elif not self.instance:
                    mutable_data['date'] = timezone.now()
        elif not self.instance:
            mutable_data['date'] = timezone.now()

        if 'session_name' not in mutable_data and 'session' in mutable_data:
            mutable_data['session_name'] = mutable_data['session']

        # Normalize teacher / teacher_id
        raw_teacher = mutable_data.get('teacher_id') or mutable_data.get('teacher')
        if raw_teacher:
            if isinstance(raw_teacher, int):
                mutable_data['teacher_id'] = raw_teacher
            elif isinstance(raw_teacher, str) and raw_teacher.isdigit():
                mutable_data['teacher_id'] = int(raw_teacher)
            elif isinstance(raw_teacher, dict):
                mutable_data['teacher_id'] = raw_teacher.get('id') or raw_teacher.get('pk')
        if not mutable_data.get('teacher_id'):
            req = self.context.get('request')
            if req and getattr(req, 'user', None) and req.user.is_authenticated:
                mutable_data['teacher_id'] = req.user.id

        # â”€â”€ Normalize Lesson Title, Book Title & Progress Mode â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        raw_lesson = (
            mutable_data.get('lesson_title')
            or mutable_data.get('lesson_covered')
            or mutable_data.get('lessonTitle')
            or mutable_data.get('lesson')
            or ''
        )
        mutable_data['lesson_title'] = str(raw_lesson).strip()

        raw_book = (
            mutable_data.get('book_title')
            or mutable_data.get('curriculum_book_name')
            or mutable_data.get('book_name')
            or mutable_data.get('bookTitle')
            or mutable_data.get('book')
            or ''
        )
        mutable_data['book_title'] = str(raw_book).strip()

        raw_mode = str(
            mutable_data.get('progress_mode')
            or mutable_data.get('mode')
            or ('BOOK' if mutable_data['book_title'] or mutable_data['lesson_title'] else 'QURAN')
        ).upper().strip()
        mutable_data['progress_mode'] = 'BOOK' if 'BOOK' in raw_mode else 'QURAN'

        student_input = mutable_data.get('student') or mutable_data.get('student_name')
        if student_input:
            if isinstance(student_input, int):
                pass
            elif isinstance(student_input, str) and student_input.isdigit():
                mutable_data['student'] = int(student_input)
            elif isinstance(student_input, str):
                name_clean = student_input.strip()
                group_val = (
                    mutable_data.get('subject_course')
                    or mutable_data.get('group_name')
                    or ''
                )
                try:
                    student_obj = Student.objects.filter(name_en__iexact=name_clean).first()
                    if not student_obj:
                        max_roll = Student.objects.aggregate(Max('roll_number'))['roll_number__max'] or 0
                        req = self.context.get('request')
                        user = getattr(req, 'user', None) if req else None
                        student_obj = Student.objects.create(
                            name_en=name_clean,
                            name=name_clean,
                            group_name=group_val,
                            roll_number=max_roll + 1,
                            created_by=user if (user and user.is_authenticated) else None,
                        )
                    mutable_data['student'] = student_obj.pk
                    mutable_data['student_name'] = student_obj.name_en or name_clean
                except Exception as e:
                    import logging
                    logger = logging.getLogger(__name__)
                    logger.warning(
                        f"[ReportSerializer] Auto-student lookup/create failed for '{name_clean}': {e}."
                    )
                    try:
                        fallback = Student.objects.filter(name_en__icontains=name_clean).first()
                        if fallback:
                            mutable_data['student'] = fallback.pk
                            mutable_data['student_name'] = fallback.name_en or name_clean
                        else:
                            from rest_framework.exceptions import ValidationError
                            raise ValidationError(
                                {'student': f"Could not find or create student '{name_clean}'. Please add the student first."}
                            )
                    except Exception:
                        from rest_framework.exceptions import ValidationError
                        raise ValidationError(
                            {'student': f"Could not find or create student '{name_clean}'. Please add the student first."}
                        )

        # Expand any multi-ayah or comma-separated error_details items into separate normalized entries
        raw_errors = mutable_data.get('error_details')
        if isinstance(raw_errors, list):
            import re
            expanded_errors = []
            for item in raw_errors:
                if not isinstance(item, dict):
                    continue
                item_copy = dict(item)
                raw_ayah = item.get('ayah')
                raw_ayahs = item.get('ayahs')
                if isinstance(raw_ayahs, list) and raw_ayahs:
                    for a in raw_ayahs:
                        val = a.get('value') or a.get('ayah') if isinstance(a, dict) else a
                        nums = re.findall(r'\d+', str(val or ''))
                        if nums:
                            child = dict(item_copy)
                            child['ayah'] = int(nums[0])
                            expanded_errors.append(child)
                elif isinstance(raw_ayah, str) and (',' in raw_ayah or ' ' in raw_ayah.strip()):
                    nums = re.findall(r'\d+', raw_ayah)
                    if nums:
                        for n in nums:
                            child = dict(item_copy)
                            child['ayah'] = int(n)
                            expanded_errors.append(child)
                    else:
                        item_copy['ayah'] = 1
                        expanded_errors.append(item_copy)
                else:
                    expanded_errors.append(item_copy)
            mutable_data['error_details'] = expanded_errors

        return super().to_internal_value(mutable_data)

    # â”€â”€ Internal helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    def _safe_int(self, val, default=0):
        try:
            return int(val)
        except (TypeError, ValueError):
            return default

    def _parse_safe_client_timestamp(self, raw_value):
        """
        Parse and validate an incoming timezone-aware client timestamp (e.g. offline
        creation or edit time). Rejects naive strings and timestamps more than 5 minutes
        in the future so cross-timezone synchronization remains accurate and safe.
        """
        if not raw_value:
            return None
        parsed_dt = None
        if isinstance(raw_value, datetime):
            parsed_dt = raw_value
        elif isinstance(raw_value, str) and raw_value.strip():
            clean_str = raw_value.strip()
            from django.utils.dateparse import parse_datetime
            parsed_dt = parse_datetime(clean_str)
            if parsed_dt is None:
                try:
                    from dateutil import parser
                    parsed_dt = parser.parse(clean_str)
                except Exception:
                    parsed_dt = None
        if parsed_dt is None or timezone.is_naive(parsed_dt):
            return None
        if parsed_dt > timezone.now() + timedelta(minutes=5):
            return None
        return parsed_dt

    def _parse_legacy_errors(self, report, mistakes_input, stucks_input):
        """Parse old frontend format (mistake_details/stuck_details arrays) into ReportErrorDetail."""
        def _process(items, error_type):
            count = 0
            for item in items:
                if not isinstance(item, dict):
                    continue
                juz  = str(item.get('juz', '')).strip()
                page = str(item.get('page', '')).strip()
                ayahs = item.get('ayahs', [])

                valid_ayahs = [
                    ((a.get('value') or a.get('ayah') or '') if isinstance(a, dict) else str(a)).strip()
                    for a in (ayahs if isinstance(ayahs, list) else [])
                ]
                valid_ayahs = [a for a in valid_ayahs if a]

                juz_val = self._safe_int(juz)
                if not juz_val and report.progress_mode != 'BOOK':
                    portion = report.portions.first()
                    juz_val = portion.start_juz if (portion and portion.start_juz) else 1

                if valid_ayahs:
                    for a_val in valid_ayahs:
                        ReportErrorDetail.objects.create(
                            report=report,
                            type=error_type,
                            juz=juz_val,
                            page=self._safe_int(page),
                            ayah=self._safe_int(a_val),
                        )
                        count += 1
                elif page:
                    line_val = str(item.get('line') or item.get('ayah') or '').strip()
                    ReportErrorDetail.objects.create(
                        report=report,
                        type=error_type,
                        juz=juz_val,
                        page=self._safe_int(page),
                        ayah=self._safe_int(line_val),
                    )
                    count += 1
            return count

        tot_mistakes = _process(mistakes_input, 'Mistake')
        tot_stucks   = _process(stucks_input,   'Stuck')
        return tot_mistakes, tot_stucks

    def validate(self, attrs):
        initial = self.initial_data or {}
        progress_mode = str(attrs.get('progress_mode') or initial.get('progress_mode') or 'QURAN').upper()
        portions = attrs.get('portions', [])

        if progress_mode != 'BOOK' and portions:
            for idx, p in enumerate(portions):
                if p.get('start_juz') is None and p.get('juz') is not None:
                    p['start_juz'] = p.get('juz')
                if p.get('end_juz') is None and p.get('start_juz') is not None:
                    p['end_juz'] = p.get('start_juz')
                if p.get('start_juz') is None:
                    p['start_juz'] = 1
                if p.get('end_juz') is None:
                    p['end_juz'] = p.get('start_juz') or 1

        error_details = attrs.get('error_details', [])
        if progress_mode != 'BOOK' and error_details:
            default_juz = portions[0].get('start_juz') if portions and portions[0].get('start_juz') else 1
            for idx, err in enumerate(error_details):
                if err.get('juz') is None:
                    err['juz'] = default_juz

        return super().validate(attrs)

    def _create_normalized_errors(self, report, error_details_data):
        """Create ReportErrorDetail rows from new v2 payload with strictly sanitized fields."""
        mistakes, stucks = 0, 0
        for raw_item in error_details_data:
            if not isinstance(raw_item, dict):
                continue
            err_type = raw_item.get('type') or 'Mistake'
            if err_type not in ('Mistake', 'Stuck'):
                err_type = 'Mistake'
            page_val = self._safe_int(raw_item.get('page'), 1)
            ayah_val = self._safe_int(raw_item.get('ayah'), 1)
            juz_val = self._safe_int(raw_item.get('juz')) if raw_item.get('juz') is not None else None
            surah_val = self._safe_int(raw_item.get('surah_number')) if raw_item.get('surah_number') is not None else None

            valid_kwargs = {
                'report': report,
                'type': err_type,
                'page': page_val,
                'ayah': ayah_val,
                'juz': juz_val,
            }
            if surah_val is not None:
                valid_kwargs['surah_number'] = surah_val

            ed = ReportErrorDetail.objects.create(**valid_kwargs)
            if ed.type == 'Mistake':
                mistakes += 1
            else:
                stucks += 1
        return mistakes, stucks

    def _create_portions(self, report, portions_data):
        """Create ReportPortion rows with strictly sanitized fields."""
        for raw_item in portions_data:
            if not isinstance(raw_item, dict):
                continue
            start_p = self._safe_int(raw_item.get('start_page'), 1)
            end_p = self._safe_int(raw_item.get('end_page'), start_p)
            start_a = self._safe_int(raw_item.get('start_ayah'), 1)
            end_a = self._safe_int(raw_item.get('end_ayah'), 30)

            start_j = None
            if raw_item.get('start_juz') is not None:
                start_j = self._safe_int(raw_item.get('start_juz'), 1)
            elif raw_item.get('juz') is not None:
                start_j = self._safe_int(raw_item.get('juz'), 1)

            end_j = None
            if raw_item.get('end_juz') is not None:
                end_j = self._safe_int(raw_item.get('end_juz'), start_j or 1)
            elif start_j is not None:
                end_j = start_j

            valid_kwargs = {
                'report': report,
                'start_page': start_p,
                'end_page': end_p,
                'start_ayah': start_a,
                'end_ayah': end_a,
                'start_juz': start_j,
                'end_juz': end_j,
            }
            if raw_item.get('start_surah_number') is not None:
                valid_kwargs['start_surah_number'] = self._safe_int(raw_item.get('start_surah_number'), 1)
            if raw_item.get('end_surah_number') is not None:
                valid_kwargs['end_surah_number'] = self._safe_int(raw_item.get('end_surah_number'), 1)

            ReportPortion.objects.create(**valid_kwargs)

    # â”€â”€ CREATE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @transaction.atomic
    def create(self, validated_data):
        portions_data = validated_data.pop('portions', [])
        error_details_data = validated_data.pop('error_details', [])

        initial = self.initial_data or {}
        raw_client_uid = initial.get('report_unique_id') or validated_data.get('report_unique_id')
        client_uid = str(raw_client_uid).strip() if raw_client_uid else ""
        if client_uid:
            # Serialize concurrent sync retries/double-submits per report_unique_id on PostgreSQL
            # so a second request waits cleanly for the first transaction's commit instead of hitting 23505.
            if connection.vendor == 'postgresql':
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", [client_uid.upper()])

            existing = StudentDailyReport.objects.filter(report_unique_id__iexact=client_uid).first()
            if existing:
                validated_data['portions'] = portions_data
                validated_data['error_details'] = error_details_data
                # Preserve existing report status when doing idempotent ingestion
                if 'is_edited' not in initial:
                    status_obj = getattr(existing, 'status_info', None)
                    initial['is_edited'] = status_obj.is_edited if status_obj else False
                return self.update(existing, validated_data)
            validated_data['report_unique_id'] = client_uid

        mistakes_input = initial.get('mistake_details') or initial.get('mistakes') or []
        stucks_input   = initial.get('stuck_details')   or initial.get('stucks')   or []

        student_obj = validated_data.get('student')
        if not student_obj:
            student_name_input = validated_data.get('student_name') or initial.get('student_name') or initial.get('student')
            if student_name_input and isinstance(student_name_input, str):
                name_clean = student_name_input.strip()
                student_obj = Student.objects.filter(name_en__iexact=name_clean).first()
                if not student_obj:
                    student_obj = Student.objects.filter(name_en__icontains=name_clean).first()
                if not student_obj:
                    req = self.context.get('request')
                    user = getattr(req, 'user', None) if req else None
                    institution = getattr(user, 'institution', None) if user else None
                    max_roll = (Student.objects.filter(institution=institution).aggregate(Max('roll_number'))['roll_number__max'] or 0) if institution else (Student.objects.aggregate(Max('roll_number'))['roll_number__max'] or 0)
                    student_obj = Student.objects.create(
                        name_en=name_clean,
                        name=name_clean,
                        institution=institution,
                        roll_number=max_roll + 1,
                        created_by=user if (user and user.is_authenticated) else None,
                    )
            if student_obj:
                validated_data['student'] = student_obj
                if not validated_data.get('student_name'):
                    validated_data['student_name'] = student_obj.name_en or student_obj.name or 'Student'
            else:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({'student': "A valid student is required to create a daily progress report."})

        if student_obj and not validated_data.get('student_name'):
            validated_data['student_name'] = student_obj.name_en or student_obj.name or 'Student'

        # Preserve authentic offline client creation timestamp when syncing delayed records
        if 'created_at' not in validated_data:
            raw_client_created = initial.get('client_created_at') or initial.get('created_at')
            parsed_created_at = self._parse_safe_client_timestamp(raw_client_created)
            if parsed_created_at is not None:
                validated_data['created_at'] = parsed_created_at

        # Preserve historical placement if supplied by an offline-created report; otherwise save() snapshots from student
        raw_sec_id = initial.get('section_id') or initial.get('student_section_id') or initial.get('sectionId')
        if raw_sec_id and not validated_data.get('section'):
            sec_obj = ClassSection.objects.filter(id=str(raw_sec_id).strip()).first()
            if sec_obj:
                validated_data['section'] = sec_obj
                validated_data['section_name'] = sec_obj.section_name or ''
        raw_cls_id = initial.get('class_id') or initial.get('student_class_id') or initial.get('classId')
        if raw_cls_id and not validated_data.get('student_class'):
            cls_obj = StudentClass.objects.filter(id=str(raw_cls_id).strip()).first()
            if cls_obj:
                validated_data['student_class'] = cls_obj
                validated_data['class_name'] = cls_obj.name or ''
        raw_dept_id = initial.get('department_id') or initial.get('departmentId')
        if raw_dept_id and not validated_data.get('department'):
            dept_obj = AcademicDepartment.objects.filter(id=str(raw_dept_id).strip()).first()
            if dept_obj:
                validated_data['department'] = dept_obj
                validated_data['department_name'] = dept_obj.name or ''

        try:
            with transaction.atomic():
                report = StudentDailyReport.objects.create(**validated_data)
        except IntegrityError:
            if client_uid:
                existing = StudentDailyReport.objects.filter(report_unique_id__iexact=client_uid).first()
                if existing:
                    validated_data['portions'] = portions_data
                    validated_data['error_details'] = error_details_data
                    return self.update(existing, validated_data)
            raise
        ReportStatus.objects.get_or_create(report=report)

        if portions_data:
            self._create_portions(report, portions_data)
            tot_p = sum(
                max(0, (p.get('end_page') or p.get('start_page') or 1) - (p.get('start_page') or 1) + 1)
                for p in portions_data
            )
            if tot_p > 0:
                report.total_page = tot_p
                report.save(update_fields=['total_page'])

        if error_details_data:
            tot_mistakes, tot_stucks = self._create_normalized_errors(report, error_details_data)
        elif mistakes_input or stucks_input:
            tot_mistakes, tot_stucks = self._parse_legacy_errors(report, mistakes_input, stucks_input)
        else:
            tot_mistakes = initial.get('total_mistake', validated_data.get('total_mistake', 0))
            tot_stucks   = initial.get('total_stuck', validated_data.get('total_stuck', 0))

        report.total_mistake = tot_mistakes
        report.total_stuck   = tot_stucks
        report.save(update_fields=['total_mistake', 'total_stuck'])

        report.refresh_from_db()
        return report

    # â”€â”€ UPDATE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @transaction.atomic
    def update(self, instance, validated_data):
        # Auto-Lock Enforcement
        status_obj = getattr(instance, 'status_info', None) or getattr(instance, 'report_status', None)
        if status_obj and status_obj.is_locked:
            request = self.context.get('request')
            user = getattr(request, 'user', None) if request else None
            is_admin = user and (
                user.is_superuser or
                user.is_staff or
                getattr(user, 'user_type', None) in ['SUPER_ADMIN', 'ADMIN']
            )
            if not is_admin:
                raise PermissionDenied("This report is locked and cannot be modified by non-admin users.")

        portions_data      = validated_data.pop('portions', None)
        error_details_data = validated_data.pop('error_details', None)

        initial = self.initial_data or {}
        mistakes_input = initial.get('mistake_details') or initial.get('mistakes') or None
        stucks_input   = initial.get('stuck_details')   or initial.get('stucks')   or None

        # Determine if this update is an intentional edit
        client_is_edited = None
        if 'is_edited' in initial:
            client_is_edited = bool(initial.get('is_edited'))
        elif 'is_local_edited' in initial:
            client_is_edited = bool(initial.get('is_local_edited'))

        # Pop status fields if passed directly
        validated_data.pop('is_edited', None)
        validated_data.pop('edited_at', None)

        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        # Update ReportStatus
        status_obj, _ = ReportStatus.objects.get_or_create(report=instance)
        parsed_edit_at = self._parse_safe_client_timestamp(
            initial.get('edited_at') or initial.get('edit_time')
        )
        if client_is_edited is not None:
            status_obj.is_edited = client_is_edited
            if client_is_edited:
                if parsed_edit_at is not None:
                    status_obj.edit_time = parsed_edit_at
                elif not status_obj.edit_time:
                    status_obj.edit_time = timezone.now()
            else:
                status_obj.edit_time = None
        else:
            # When is_edited is omitted:
            # Check if this record is brand new (e.g. within 30 seconds of creation).
            # If newly created, do not set is_edited=True during routine cloud sync.
            time_diff = (timezone.now() - instance.created_at).total_seconds() if instance.created_at else 0
            if time_diff > 30 and (portions_data is not None or error_details_data is not None or len(validated_data) > 0):
                status_obj.is_edited = True
                if parsed_edit_at is not None:
                    status_obj.edit_time = parsed_edit_at
                elif not status_obj.edit_time:
                    status_obj.edit_time = timezone.now()

        if status_obj.is_deleted:
            status_obj.is_deleted = False
            status_obj.delete_time = None
        status_obj.save()

        if portions_data is not None:
            instance.portions.all().delete()
            if portions_data:
                self._create_portions(instance, portions_data)
                if 'total_page' not in validated_data:
                    tot_p = sum(
                        max(0, (p.get('end_page') or p.get('start_page') or 1) - (p.get('start_page') or 1) + 1)
                        for p in portions_data
                    )
                    if tot_p > 0:
                        instance.total_page = tot_p
                        instance.save(update_fields=['total_page'])

        if error_details_data is not None:
            instance.error_details.all().delete()
            if error_details_data:
                tot_mistakes, tot_stucks = self._create_normalized_errors(instance, error_details_data)
                instance.total_mistake = tot_mistakes
                instance.total_stuck   = tot_stucks
            else:
                instance.total_mistake = 0
                instance.total_stuck   = 0
            instance.save(update_fields=['total_mistake', 'total_stuck'])

        elif mistakes_input is not None or stucks_input is not None:
            instance.error_details.all().delete()
            tot_mistakes, tot_stucks = self._parse_legacy_errors(
                instance, mistakes_input or [], stucks_input or []
            )
            instance.total_mistake = tot_mistakes
            instance.total_stuck   = tot_stucks
            instance.save(update_fields=['total_mistake', 'total_stuck'])

        elif 'error_details' in initial and initial['error_details'] == []:
            instance.error_details.all().delete()
            instance.total_mistake = 0
            instance.total_stuck   = 0
            instance.save(update_fields=['total_mistake', 'total_stuck'])
        else:
            current_errs = list(instance.error_details.all())
            if current_errs:
                tot_m = sum(1 for e in current_errs if e.type == 'Mistake')
                tot_s = sum(1 for e in current_errs if e.type == 'Stuck')
                if instance.total_mistake != tot_m or instance.total_stuck != tot_s:
                    instance.total_mistake = tot_m
                    instance.total_stuck = tot_s
                    instance.save(update_fields=['total_mistake', 'total_stuck'])

        if 'juz_and_pages' in initial and initial['juz_and_pages'] is not None:
            instance.juz_and_pages = initial['juz_and_pages']
            instance.save(update_fields=['juz_and_pages'])

        if 'student_name' in initial and initial['student_name']:
            instance.student_name = initial['student_name']
            instance.save(update_fields=['student_name'])
        elif getattr(instance, 'student', None):
            instance.student_name = instance.student.name_en or getattr(instance.student, 'name', '') or 'Student'
            instance.save(update_fields=['student_name'])

        instance.refresh_from_db()
        return instance


class DocumentTemplateConfigSerializer(serializers.ModelSerializer):
    document_type_display = serializers.CharField(source='get_document_type_display', read_only=True)
    orientation_display = serializers.CharField(source='get_orientation_display', read_only=True)
    page_size_display = serializers.CharField(source='get_page_size_display', read_only=True)
    institution_name = serializers.CharField(source='institution.name', read_only=True)

    class Meta:
        model = DocumentTemplateConfig
        fields = [
            'id',
            'institution',
            'institution_name',
            'document_type',
            'document_type_display',
            'template_name',
            'is_default',
            'orientation',
            'orientation_display',
            'page_size',
            'page_size_display',
            'layout_config',
            'is_deleted',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'created_at', 'updated_at']

    def validate_template_name(self, value):
        if not value or not str(value).strip():
            raise serializers.ValidationError("Template name cannot be empty.")
        return str(value).strip()


class AcademicGoalSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.name_en', read_only=True)
    student_uniq_id = serializers.CharField(source='student.uniq_id', read_only=True)

    class Meta:
        model = AcademicGoal
        fields = [
            'id',
            'institution',
            'branch',
            'student',
            'student_name',
            'student_uniq_id',
            'subject_name',
            'target_title',
            'target_type',
            'start_point',
            'target_point',
            'current_progress',
            'progress_percentage',
            'target_daily_pace',
            'start_date',
            'target_end_date',
            'actual_completion_date',
            'status',
            'notes',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class LessonEvaluationSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.name_en', read_only=True, default='')
    student_uniq_id = serializers.CharField(source='student.uniq_id', read_only=True, default='')
    student_class_name = serializers.CharField(source='student.student_class.name', read_only=True, default='')

    class Meta:
        model = LessonEvaluation
        fields = [
            'id',
            'lesson_plan',
            'student',
            'student_name',
            'student_uniq_id',
            'student_class_name',
            'evaluation_date',
            'evaluation_status',
            'score',
            'max_score',
            'total_mistakes',
            'total_stucks',
            'fluency_rating',
            'teacher_remarks',
            'is_synced_to_parent',
            'parent_viewed_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class DailyLessonPlanSerializer(serializers.ModelSerializer):
    class_name = serializers.CharField(source='academic_class.name', read_only=True, default='')
    department_id = serializers.CharField(source='academic_class.department.id', read_only=True, default=None)
    department_name = serializers.CharField(source='academic_class.department.name', read_only=True, default='')
    section_name = serializers.CharField(source='section.section_name', read_only=True, default='')
    group_name = serializers.CharField(source='student_group.group_name', read_only=True, default='')
    evaluations = LessonEvaluationSerializer(many=True, read_only=True)
    total_evaluations = serializers.IntegerField(source='evaluations.count', read_only=True)
    period_order = serializers.IntegerField(source='period_slot.period_order', read_only=True, default=None)
    start_time = serializers.TimeField(source='period_slot.start_time', read_only=True, default=None)
    end_time = serializers.TimeField(source='period_slot.end_time', read_only=True, default=None)

    class Meta:
        model = DailyLessonPlan
        fields = [
            'id',
            'institution',
            'branch',
            'department_id',
            'department_name',
            'academic_class',
            'class_name',
            'section',
            'section_name',
            'student_group',
            'group_name',
            'subject_name',
            'curriculum_book_id',
            'curriculum_book_name',
            'period_slot',
            'period_name',
            'period_order',
            'start_time',
            'end_time',
            'teacher',
            'teacher_name',
            'lesson_date',
            'lesson_title',
            'lesson_topic',
            'start_unit',
            'end_unit',
            'lesson_instructions',
            'assigned_scope',
            'targeted_students',
            'attachment_url',
            'is_active',
            'evaluations',
            'total_evaluations',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
        extra_kwargs = {
            'institution': {'required': False, 'allow_null': True},
        }


class HomeworkSubmissionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.name_en', read_only=True)
    student_uniq_id = serializers.CharField(source='student.uniq_id', read_only=True)
    homework_title = serializers.CharField(source='homework.title', read_only=True)

    class Meta:
        model = HomeworkSubmission
        fields = [
            'id',
            'homework',
            'homework_title',
            'student',
            'student_name',
            'student_uniq_id',
            'submitted_at',
            'submission_content',
            'attachment_url',
            'status',
            'obtained_marks',
            'teacher_feedback',
            'evaluated_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class HomeworkAssignmentSerializer(serializers.ModelSerializer):
    class_name = serializers.CharField(source='academic_class.name', read_only=True)
    section_name = serializers.CharField(source='section.section_name', read_only=True)
    submissions = HomeworkSubmissionSerializer(many=True, read_only=True)
    submission_count = serializers.IntegerField(source='submissions.count', read_only=True)

    class Meta:
        model = HomeworkAssignment
        fields = [
            'id',
            'institution',
            'branch',
            'lesson_plan',
            'academic_class',
            'class_name',
            'section',
            'section_name',
            'subject_name',
            'teacher',
            'teacher_name',
            'title',
            'description',
            'assigned_date',
            'due_date',
            'due_time',
            'max_marks',
            'submission_type',
            'attachment_url',
            'is_active',
            'submissions',
            'submission_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


