import json
import uuid
from datetime import datetime, date, timedelta
from decimal import Decimal
from django.utils import timezone
from django.db import transaction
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
    ResidentialBuilding, DormitoryRoom, BedAllocation
)
from core.services import get_scoped_tenant_id
from core.i18n_utils import normalize_serializer_i18n_pair

User = get_user_model()

class ClassSectionSerializer(serializers.ModelSerializer):
    student_class_name = serializers.CharField(source='student_class.name', read_only=True, default='')
    student_class_code = serializers.CharField(source='student_class.code', read_only=True, default='')
    department = serializers.CharField(source='student_class.department_id', read_only=True, default=None)
    department_name = serializers.CharField(source='student_class.department.name', read_only=True, default='')
    branch_name = serializers.CharField(source='branch.branch_name', read_only=True, default='')
    branch_code = serializers.CharField(source='branch.branch_code', read_only=True, default='')
    class_teacher_name = serializers.CharField(source='class_teacher.user.name', read_only=True, default='')
    class_teacher_phone = serializers.CharField(source='class_teacher.user.phone_number', read_only=True, default='')
    class_teacher_avatar = serializers.CharField(source='class_teacher.user.avatar_url', read_only=True, default='')
    enrolled_students = serializers.SerializerMethodField()
    capacity_percentage = serializers.SerializerMethodField()
    group_count = serializers.SerializerMethodField()

    class Meta:
        model = ClassSection
        fields = [
            'id', 'student_class', 'student_class_name', 'student_class_code',
            'department', 'department_name',
            'branch', 'branch_name', 'branch_code',
            'section_name', 'section_name_i18n', 'code', 'code_i18n', 'section_type', 'room_number', 'max_capacity',
            'class_teacher', 'class_teacher_name', 'class_teacher_phone', 'class_teacher_avatar',
            'has_groups', 'is_active', 'is_deleted',
            'enrolled_students', 'capacity_percentage', 'group_count',
            'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'created_at', 'updated_at',
            'student_class_name', 'student_class_code',
            'department', 'department_name',
            'branch_name', 'branch_code',
            'class_teacher_name', 'class_teacher_phone', 'class_teacher_avatar',
            'enrolled_students', 'capacity_percentage', 'group_count'
        ]

    def to_internal_value(self, data):
        mutable_data = data.copy() if hasattr(data, 'copy') else dict(data)
        normalize_serializer_i18n_pair(mutable_data, 'section_name', 'section_name_i18n', max_length=100)
        normalize_serializer_i18n_pair(mutable_data, 'code', 'code_i18n', max_length=50, empty_scalar='')
        return super().to_internal_value(mutable_data)

    def validate(self, attrs):
        if self.instance and attrs.get('has_groups') is False:
            active_groups_count = self.instance.groups.filter(is_deleted=False).count()
            if active_groups_count > 0:
                raise serializers.ValidationError({
                    "has_groups": f"Cannot disable group divisions because this section has {active_groups_count} active group(s). Please delete or migrate all groups under this section first."
                })
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        active_grp_count = instance.groups.filter(is_deleted=False).count()
        if active_grp_count > 0:
            data['has_groups'] = True
        return data

    @extend_schema_field(OpenApiTypes.INT)
    def get_enrolled_students(self, obj):
        from core.models import Student
        return Student.objects.filter(section=obj, is_deleted=False).count()

    @extend_schema_field(OpenApiTypes.FLOAT)
    def get_capacity_percentage(self, obj):
        if not obj.max_capacity or obj.max_capacity <= 0:
            return 0.0
        enrolled = self.get_enrolled_students(obj)
        return round(min(100.0, (enrolled / obj.max_capacity) * 100), 1)

    @extend_schema_field(OpenApiTypes.INT)
    def get_group_count(self, obj):
        return obj.groups.filter(is_deleted=False).count()


class ClassPeriodSlotSerializer(serializers.ModelSerializer):
    institution = serializers.PrimaryKeyRelatedField(queryset=AcademicInstitution.objects.all(), required=False, allow_null=True)
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    branch_name = serializers.CharField(source='branch.branch_name', read_only=True, default='')
    department_name = serializers.SerializerMethodField()
    student_class_name = serializers.CharField(source='student_class.name', read_only=True, default='')
    section = serializers.PrimaryKeyRelatedField(queryset=ClassSection.objects.all(), required=False, allow_null=True)
    section_name = serializers.CharField(source='section.section_name', read_only=True, default='')
    teacher = serializers.PrimaryKeyRelatedField(queryset=StaffProfile.objects.all(), required=False, allow_null=True)
    teacher_name = serializers.SerializerMethodField()
    teacher_designation = serializers.CharField(source='teacher.designation', read_only=True, default='')

    class Meta:
        model = ClassPeriodSlot
        fields = [
            'id', 'institution', 'institution_name',
            'branch', 'branch_name',
            'department', 'department_name',
            'student_class', 'student_class_name',
            'section', 'section_name',
            'teacher', 'teacher_name', 'teacher_designation',
            'period_name', 'period_name_i18n', 'slot_type', 'period_order',
            'start_time', 'end_time', 'duration_minutes',
            'effective_from', 'effective_to', 'deleted_at', 'history_log',
            'is_active', 'is_deleted',
            'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'created_at', 'updated_at', 'deleted_at',
            'institution_name', 'branch_name', 'department_name', 'student_class_name',
            'section_name',
            'teacher_name', 'teacher_designation'
        ]

    def get_department_name(self, obj):
        if obj.department:
            return obj.department.name
        if obj.student_class and obj.student_class.department:
            return obj.student_class.department.name
        return ''

    def get_teacher_name(self, obj):
        if obj.teacher:
            if obj.teacher.user:
                return obj.teacher.user.name or obj.teacher.user.name_en or f"{obj.teacher.user.first_name} {obj.teacher.user.last_name}".strip()
            return obj.teacher.employee_id or f"Teacher #{obj.teacher.id}"
        return ""

    def validate(self, attrs):
        section = attrs.get('section')
        student_class = attrs.get('student_class') or (self.instance.student_class if self.instance else None)

        if section:
            if not student_class:
                attrs['student_class'] = section.student_class
                student_class = section.student_class
            elif section.student_class_id != student_class.id:
                raise serializers.ValidationError({
                    "section": f"The selected section '{section.section_name}' does not belong to the class '{student_class.name}'."
                })
            if not attrs.get('branch') and section.branch:
                attrs['branch'] = section.branch
            if not attrs.get('institution') and getattr(section.student_class, 'institution', None):
                attrs['institution'] = section.student_class.institution

        if student_class and not attrs.get('department'):
            if getattr(student_class, 'department', None):
                attrs['department'] = student_class.department

        start_time = attrs.get('start_time') or (self.instance.start_time if self.instance else None)
        end_time = attrs.get('end_time') or (self.instance.end_time if self.instance else None)
        if start_time and end_time:
            import datetime
            t1 = datetime.datetime.combine(datetime.date.today(), start_time)
            t2 = datetime.datetime.combine(datetime.date.today(), end_time)
            if t2 < t1:
                t2 += datetime.timedelta(days=1)
            diff = (t2 - t1).total_seconds() / 60
            attrs['duration_minutes'] = max(1, int(diff))
        return attrs


class StudentClassSerializer(serializers.ModelSerializer):
    institution = serializers.PrimaryKeyRelatedField(queryset=AcademicInstitution.objects.all(), required=False, allow_null=True)
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    department = serializers.PrimaryKeyRelatedField(queryset=AcademicDepartment.objects.all(), required=True, allow_null=False)
    department_name = serializers.CharField(source='department.name', read_only=True, default='')
    department_code = serializers.CharField(source='department.code', read_only=True, default='')
    has_quran_tracker = serializers.BooleanField(source='department.has_quran_tracker', read_only=True, default=False)
    class_teacher_name = serializers.CharField(source='class_teacher.name', read_only=True, default='')
    class_teacher_phone = serializers.CharField(source='class_teacher.phone_number', read_only=True, default='')
    student_count = serializers.SerializerMethodField()
    section_count = serializers.SerializerMethodField()
    group_count = serializers.SerializerMethodField()

    class Meta:
        model = StudentClass
        fields = [
            'id', 'institution', 'institution_name', 'department', 'department_name', 'department_code', 'has_quran_tracker',
            'name', 'name_i18n', 'code', 'code_i18n', 'department_type',
            'class_teacher', 'class_teacher_name', 'class_teacher_phone',
            'order_rank', 'has_sections', 'has_groups', 'is_active', 'is_deleted',
            'student_count', 'section_count', 'group_count',
            'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'created_at', 'updated_at', 'student_count', 'section_count', 'group_count',
            'institution_name', 'department_name', 'department_code', 'has_quran_tracker'
        ]
        validators = []  # Uniqueness handled in validate() and database UniqueConstraint to support auto-resolved institution

    def to_internal_value(self, data):
        mutable_data = data.copy() if hasattr(data, 'copy') else dict(data)
        normalize_serializer_i18n_pair(mutable_data, 'name', 'name_i18n', max_length=150)
        normalize_serializer_i18n_pair(mutable_data, 'code', 'code_i18n', max_length=50, empty_scalar='')
        return super().to_internal_value(mutable_data)

    def validate(self, attrs):
        dept = attrs.get('department') or getattr(self.instance, 'department', None)
        if not dept:
            raise serializers.ValidationError({"department": "An Academic Department is strictly required for every class."})
        inst = attrs.get('institution') or getattr(self.instance, 'institution', None)
        if not inst and dept and dept.institution:
            inst = dept.institution
            attrs['institution'] = inst

        if inst and dept.institution_id and inst.id != dept.institution_id:
            raise serializers.ValidationError({
                "department": f"Selected department '{dept.name}' does not belong to institution '{inst.name}'."
            })

        name = attrs.get('name') or (self.instance.name if self.instance else None)
        if inst and name:
            existing_qs = StudentClass.objects.filter(institution=inst, name__iexact=name.strip())
            if self.instance:
                existing_qs = existing_qs.exclude(pk=self.instance.pk)
            if existing_qs.exists():
                raise serializers.ValidationError({"name": f"A class named '{name}' already exists in this institution."})
        
        # Enforce data integrity: Cannot disable sections if class already contains active sections
        if self.instance and attrs.get('has_sections') is False:
            active_sections_count = self.instance.sections.filter(is_deleted=False).count()
            if active_sections_count > 0:
                raise serializers.ValidationError({
                    "has_sections": f"Cannot disable section divisions because this class has {active_sections_count} active section(s). Please delete or migrate all sections under this class first."
                })

        # Enforce data integrity: Cannot disable groups if class already contains active groups
        if self.instance and attrs.get('has_groups') is False:
            active_groups_count = self.instance.groups.filter(is_deleted=False).count()
            if active_groups_count > 0:
                raise serializers.ValidationError({
                    "has_groups": f"Cannot disable group divisions because this class has {active_groups_count} active group(s). Please delete or migrate all groups under this class first."
                })
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Ensure has_sections is always dynamically true if active sections exist
        active_sec_count = instance.sections.filter(is_deleted=False).count()
        if active_sec_count > 0:
            data['has_sections'] = True
        
        # Ensure has_groups is always dynamically true if active groups exist
        active_grp_count = instance.groups.filter(is_deleted=False).count()
        if active_grp_count > 0:
            data['has_groups'] = True
        return data

    def create(self, validated_data):
        dept = validated_data.get('department')
        if dept and dept.institution and not validated_data.get('institution'):
            validated_data['institution'] = dept.institution
        return super().create(validated_data)

    @extend_schema_field(OpenApiTypes.INT)
    def get_student_count(self, obj):
        return obj.students.filter(is_deleted=False).count()

    @extend_schema_field(OpenApiTypes.INT)
    def get_section_count(self, obj):
        return obj.sections.filter(is_deleted=False).count()

    @extend_schema_field(OpenApiTypes.INT)
    def get_group_count(self, obj):
        return obj.groups.filter(is_deleted=False).count()


class StudentGroupSerializer(serializers.ModelSerializer):
    institution = serializers.PrimaryKeyRelatedField(queryset=AcademicInstitution.objects.all(), required=False, allow_null=True)
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    student_class = serializers.PrimaryKeyRelatedField(queryset=StudentClass.objects.all(), required=True, allow_null=False)
    student_class_name = serializers.CharField(source='student_class.name', read_only=True, default='')
    student_class_code = serializers.CharField(source='student_class.code', read_only=True, default='')
    department = serializers.CharField(source='student_class.department_id', read_only=True, default=None)
    department_name = serializers.CharField(source='student_class.department.name', read_only=True, default='')
    section = serializers.PrimaryKeyRelatedField(queryset=ClassSection.objects.all(), required=False, allow_null=True)
    section_name = serializers.CharField(source='section.section_name', read_only=True, default='')
    section_type = serializers.CharField(source='section.section_type', read_only=True, default='')
    department_type = serializers.CharField(source='student_class.department_type', read_only=True, default='HIFZ')
    mentor_teacher_name = serializers.CharField(source='mentor_teacher.name', read_only=True, default='')
    mentor_teacher_phone = serializers.CharField(source='mentor_teacher.phone_number', read_only=True, default='')
    student_count = serializers.SerializerMethodField()
    available_seats = serializers.SerializerMethodField()
    capacity_percentage = serializers.SerializerMethodField()

    class Meta:
        model = StudentGroup
        fields = [
            'id', 'institution', 'institution_name', 'name', 'name_i18n', 'code', 'code_i18n',
            'student_class', 'student_class_name', 'student_class_code',
            'department', 'department_name',
            'section', 'section_name', 'section_type',
            'department_type', 'mentor_teacher', 'mentor_teacher_name', 'mentor_teacher_phone',
            'capacity', 'is_active', 'is_deleted', 'student_count', 'available_seats',
            'capacity_percentage', 'created_by', 'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'created_at', 'updated_at', 'institution_name',
            'student_class_name', 'student_class_code',
            'department', 'department_name',
            'section_name', 'section_type',
            'student_count', 'available_seats', 'capacity_percentage'
        ]

    def to_internal_value(self, data):
        mutable_data = data.copy() if hasattr(data, 'copy') else dict(data)
        if 'group_name' in mutable_data and 'name' not in mutable_data:
            mutable_data['name'] = mutable_data['group_name']
        normalize_serializer_i18n_pair(mutable_data, 'name', 'name_i18n', max_length=150)
        normalize_serializer_i18n_pair(mutable_data, 'code', 'code_i18n', max_length=50, empty_scalar='')
        return super().to_internal_value(mutable_data)

    def validate(self, attrs):
        sec = attrs.get('section') or getattr(self.instance, 'section', None)
        s_class = attrs.get('student_class') or getattr(self.instance, 'student_class', None)

        if sec and not s_class:
            attrs['student_class'] = sec.student_class
            s_class = sec.student_class
        elif sec and s_class and sec.student_class_id != s_class.id:
            raise serializers.ValidationError({
                "section": f"Selected section '{sec.section_name}' belongs to '{sec.student_class.name}', not '{s_class.name}'."
            })

        if not s_class:
            raise serializers.ValidationError({"student_class": "A Parent Academic Class is strictly required for every group."})

        inst = attrs.get('institution') or getattr(self.instance, 'institution', None)
        if inst and s_class.institution_id and inst.id != s_class.institution_id:
            raise serializers.ValidationError({
                "student_class": f"Selected class '{s_class.name}' does not belong to institution '{inst.name}'."
            })
        return attrs

    def create(self, validated_data):
        s_class = validated_data.get('student_class')
        sec = validated_data.get('section')
        if sec and sec.student_class and not s_class:
            validated_data['student_class'] = sec.student_class
            s_class = sec.student_class
        if s_class and s_class.institution and not validated_data.get('institution'):
            validated_data['institution'] = s_class.institution
        return super().create(validated_data)

    @extend_schema_field(OpenApiTypes.INT)
    def get_student_count(self, obj):
        from core.models import Student
        return Student.objects.filter(
            Q(student_group=obj) | Q(group_name__iexact=obj.name),
            is_deleted=False
        ).count()

    @extend_schema_field(OpenApiTypes.INT)
    def get_available_seats(self, obj):
        if obj.capacity <= 0:
            return 999
        count = self.get_student_count(obj)
        return max(0, obj.capacity - count)

    @extend_schema_field(OpenApiTypes.FLOAT)
    def get_capacity_percentage(self, obj):
        if obj.capacity <= 0:
            return 0.0
        count = self.get_student_count(obj)
        return round(min(100.0, (count / obj.capacity) * 100), 1)


class SessionSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')

    class Meta:
        model = Session
        fields = [
            'id',
            'institution',
            'institution_name',
            'name',
            'category',
            'description',
            'order_rank',
            'is_active',
            'created_by',
            'created_at',
        ]
        read_only_fields = ('institution', 'created_by', 'created_at')


class AcademicCalendarEventSerializer(serializers.ModelSerializer):
    event_type_display = serializers.CharField(source='get_event_type_display', read_only=True)
    created_by_name = serializers.CharField(source='created_by.name', read_only=True, default='')
    duration_days = serializers.SerializerMethodField()
    end_date = serializers.DateField(required=False)

    class Meta:
        model = AcademicCalendarEvent
        fields = [
            'id',
            'institution',
            'client_uid',
            'title',
            'description',
            'category',
            'event_type',
            'event_type_display',
            'raw_type',
            'start_date',
            'end_date',
            'duration_days',
            'start_time',
            'end_time',
            'is_full_day',
            'repeats',
            'frequency',
            'repeat_days',
            'until_mode',
            'until_date',
            'exceptions',
            'priority_rank',
            'audience',
            'impacts',
            'timezone_name',
            'is_weekly_holiday_event',
            'affects_students',
            'affects_staff',
            'is_residential_active',
            'color_code',
            'color_id',
            'created_by',
            'created_by_name',
            'is_deleted',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'created_by', 'created_by_name', 'duration_days', 'is_deleted', 'created_at', 'updated_at']

    @extend_schema_field(OpenApiTypes.INT)
    def get_duration_days(self, obj):
        if obj.start_date and obj.end_date:
            return max(1, (obj.end_date - obj.start_date).days + 1)
        return 1

    def validate(self, attrs):
        start_date = attrs.get('start_date') or (self.instance.start_date if self.instance else None)
        end_date = attrs.get('end_date')
        if not end_date:
            if self.instance and self.instance.end_date and (not start_date or self.instance.end_date >= start_date):
                end_date = self.instance.end_date
            elif start_date:
                end_date = start_date
                attrs['end_date'] = start_date

        if start_date and end_date and end_date < start_date:
            if attrs.get('until_mode') == 'ONGOING' or attrs.get('repeats'):
                attrs['end_date'] = start_date
            else:
                raise serializers.ValidationError({"end_date": "End date cannot be earlier than start date."})

        return attrs


class InstitutionalTaskSerializer(serializers.ModelSerializer):
    priority_display = serializers.CharField(source='get_priority_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    assigned_to_name = serializers.CharField(source='assigned_to.name', read_only=True, default='')
    created_by_name = serializers.CharField(source='created_by.name', read_only=True, default='')

    class Meta:
        model = InstitutionalTask
        fields = [
            'id',
            'institution',
            'title',
            'description',
            'due_date',
            'due_time',
            'priority',
            'priority_display',
            'status',
            'status_display',
            'category',
            'category_display',
            'assigned_to',
            'assigned_to_name',
            'is_completed',
            'completed_at',
            'created_by',
            'created_by_name',
            'is_deleted',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'assigned_to_name', 'created_by', 'created_by_name', 'is_deleted', 'created_at', 'updated_at']


class DynamicPeriodSlotSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    department_name = serializers.CharField(source='department.name', read_only=True, default='')
    class_name = serializers.CharField(source='student_class.name', read_only=True, default='')
    section_name = serializers.CharField(source='section.section_name', read_only=True, default='')
    slot_type_display = serializers.CharField(source='slot_type', read_only=True, default='')

    class Meta:
        model = DynamicPeriodSlot
        fields = [
            'id',
            'institution',
            'institution_name',
            'department',
            'department_name',
            'student_class',
            'class_name',
            'section',
            'section_name',
            'slot_type',
            'slot_type_display',
            'period_name',
            'period_order',
            'start_time',
            'end_time',
            'late_grace_minutes',
            'is_active',
            'is_deleted',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'department_name', 'class_name', 'section_name', 'slot_type_display', 'created_at', 'updated_at']


class TeacherRoutineScheduleSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    teacher_name = serializers.SerializerMethodField()
    period_slot_name = serializers.CharField(source='period_slot.period_name', read_only=True, default='')
    period_order = serializers.IntegerField(source='period_slot.period_order', read_only=True, default=1)
    period_start_time = serializers.TimeField(source='period_slot.start_time', read_only=True, default=None)
    period_end_time = serializers.TimeField(source='period_slot.end_time', read_only=True, default=None)
    student_class_name = serializers.CharField(source='student_class.name', read_only=True, default='')
    student_group_name = serializers.CharField(source='student_group.name', read_only=True, default='')

    class Meta:
        model = TeacherRoutineSchedule
        fields = [
            'id',
            'institution',
            'institution_name',
            'teacher',
            'teacher_name',
            'period_slot',
            'period_slot_name',
            'period_order',
            'period_start_time',
            'period_end_time',
            'student_class',
            'student_class_name',
            'student_group',
            'student_group_name',
            'subject_or_kitab_name',
            'day_of_week',
            'room_number',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'teacher_name', 'period_slot_name', 'period_order', 'period_start_time', 'period_end_time', 'student_class_name', 'student_group_name', 'created_at', 'updated_at']

    @extend_schema_field(OpenApiTypes.STR)
    def get_teacher_name(self, obj):
        if not obj.teacher:
            return ""
        return obj.teacher.name_en or getattr(obj.teacher, 'name_bn', '') or (obj.teacher.user.phone_number if obj.teacher.user else f"Teacher #{obj.teacher.id}")


class TeacherPeriodAttendanceRecordSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    teacher_name = serializers.SerializerMethodField()
    substitute_teacher_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    schedule_details = TeacherRoutineScheduleSerializer(source='schedule', read_only=True)
    marked_by_name = serializers.SerializerMethodField()

    class Meta:
        model = TeacherPeriodAttendanceRecord
        fields = [
            'id',
            'institution',
            'institution_name',
            'schedule',
            'schedule_details',
            'teacher',
            'teacher_name',
            'substitute_teacher',
            'substitute_teacher_name',
            'date',
            'status',
            'status_display',
            'is_conducted',
            'remarks',
            'marked_by',
            'marked_by_name',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'teacher_name', 'substitute_teacher_name', 'status_display', 'schedule_details', 'marked_by_name', 'created_at', 'updated_at']

    @extend_schema_field(OpenApiTypes.STR)
    def get_teacher_name(self, obj):
        if not obj.teacher:
            return ""
        return obj.teacher.name_en or (obj.teacher.user.phone_number if obj.teacher.user else f"Teacher #{obj.teacher.id}")

    @extend_schema_field(OpenApiTypes.STR)
    def get_substitute_teacher_name(self, obj):
        if not obj.substitute_teacher:
            return ""
        return obj.substitute_teacher.name_en or (obj.substitute_teacher.user.phone_number if obj.substitute_teacher.user else f"Teacher #{obj.substitute_teacher.id}")

    @extend_schema_field(OpenApiTypes.STR)
    def get_marked_by_name(self, obj):
        if not obj.marked_by:
            return ""
        return obj.marked_by.username or obj.marked_by.phone_number or f"User #{obj.marked_by.id}"


class TeacherMatrixBulkUpdateItemSerializer(serializers.Serializer):
    schedule_id = serializers.UUIDField()
    date = serializers.DateField()
    status = serializers.ChoiceField(choices=TeacherPeriodAttendanceRecord.STATUS_CHOICES, default='PRESENT')
    substitute_teacher_id = serializers.IntegerField(required=False, allow_null=True)
    remarks = serializers.CharField(required=False, allow_blank=True, default='')


class TeacherMatrixBulkUpdateSerializer(serializers.Serializer):
    records = TeacherMatrixBulkUpdateItemSerializer(many=True)


class BedAllocationSerializer(serializers.ModelSerializer):
    room_number = serializers.CharField(source='room.room_number', read_only=True, default='')
    room_name = serializers.CharField(source='room.room_name', read_only=True, default='')
    room_type = serializers.CharField(source='room.room_type', read_only=True, default='')
    floor_number = serializers.IntegerField(source='room.floor_number', read_only=True, default=1)
    building = serializers.UUIDField(source='room.building_id', read_only=True, allow_null=True)
    building_name = serializers.CharField(source='room.building.name', read_only=True, default='')
    branch = serializers.UUIDField(source='room.branch_id', read_only=True, allow_null=True)
    branch_name = serializers.CharField(source='room.branch.branch_name', read_only=True, default='')
    student_name = serializers.CharField(source='student.name_en', read_only=True, default='')
    student_uniq_id = serializers.CharField(source='student.uniq_id', read_only=True, default='')
    student_class_name = serializers.CharField(source='student.student_class.name', read_only=True, default='')
    staff_name = serializers.SerializerMethodField()

    class Meta:
        model = BedAllocation
        fields = [
            'id', 'room', 'room_number', 'room_name', 'room_type', 'floor_number',
            'building', 'building_name', 'branch', 'branch_name',
            'bed_number', 'student', 'student_name', 'student_uniq_id',
            'student_class_name', 'staff', 'staff_name', 'status',
            'assigned_date', 'remarks', 'is_active', 'created_at', 'updated_at'
        ]

    @extend_schema_field(OpenApiTypes.STR)
    def get_staff_name(self, obj):
        if not obj.staff or not obj.staff.user:
            return ""
        return obj.staff.user.get_full_name() or obj.staff.user.username or f"Staff #{obj.staff.id}"


class DormitoryRoomSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source='branch.branch_name', read_only=True, default='')
    building_name = serializers.CharField(source='building.name', read_only=True, default='')
    building_code = serializers.CharField(source='building.code', read_only=True, default='')
    supervisor_name = serializers.SerializerMethodField()
    prefect_name = serializers.CharField(source='prefect.name_en', read_only=True, default='')
    occupied_seats_count = serializers.SerializerMethodField()
    vacant_seats_count = serializers.SerializerMethodField()
    beds = BedAllocationSerializer(many=True, read_only=True)

    class Meta:
        model = DormitoryRoom
        fields = [
            'id', 'institution', 'branch', 'branch_name',
            'building', 'building_name', 'building_code',
            'floor_number', 'room_number', 'room_name', 'room_type',
            'max_capacity', 'occupied_seats_count', 'vacant_seats_count',
            'supervisor', 'supervisor_name', 'prefect', 'prefect_name',
            'amenities', 'beds', 'is_active', 'is_deleted',
            'created_at', 'updated_at'
        ]

    @extend_schema_field(OpenApiTypes.STR)
    def get_supervisor_name(self, obj):
        if not obj.supervisor or not obj.supervisor.user:
            return ""
        return obj.supervisor.user.get_full_name() or obj.supervisor.user.username or f"Staff #{obj.supervisor.id}"

    @extend_schema_field(OpenApiTypes.INT)
    def get_occupied_seats_count(self, obj):
        return obj.beds.filter(status='OCCUPIED', is_active=True).count()

    @extend_schema_field(OpenApiTypes.INT)
    def get_vacant_seats_count(self, obj):
        occ = obj.beds.filter(status='OCCUPIED', is_active=True).count()
        return max(0, obj.max_capacity - occ)


class ResidentialBuildingSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source='branch.branch_name', read_only=True, default='')
    warden_name = serializers.SerializerMethodField()
    total_rooms_count = serializers.SerializerMethodField()
    total_capacity = serializers.SerializerMethodField()
    occupied_seats_count = serializers.SerializerMethodField()
    vacant_seats_count = serializers.SerializerMethodField()

    class Meta:
        model = ResidentialBuilding
        fields = [
            'id', 'institution', 'branch', 'branch_name',
            'name', 'code', 'total_floors', 'warden', 'warden_name',
            'description', 'total_rooms_count', 'total_capacity',
            'occupied_seats_count', 'vacant_seats_count',
            'is_active', 'is_deleted', 'created_at', 'updated_at'
        ]

    @extend_schema_field(OpenApiTypes.STR)
    def get_warden_name(self, obj):
        if not obj.warden or not obj.warden.user:
            return ""
        return obj.warden.user.get_full_name() or obj.warden.user.username or f"Staff #{obj.warden.id}"

    @extend_schema_field(OpenApiTypes.INT)
    def get_total_rooms_count(self, obj):
        return obj.rooms.filter(is_deleted=False).count()

    @extend_schema_field(OpenApiTypes.INT)
    def get_total_capacity(self, obj):
        return obj.rooms.filter(is_deleted=False).aggregate(total=Sum('max_capacity'))['total'] or 0

    @extend_schema_field(OpenApiTypes.INT)
    def get_occupied_seats_count(self, obj):
        return BedAllocation.objects.filter(room__building=obj, status='OCCUPIED', is_active=True).count()

    @extend_schema_field(OpenApiTypes.INT)
    def get_vacant_seats_count(self, obj):
        cap = self.get_total_capacity(obj)
        occ = self.get_occupied_seats_count(obj)
        return max(0, cap - occ)


