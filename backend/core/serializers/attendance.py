
from core.serializers.academy import DynamicPeriodSlotSerializer, TeacherRoutineScheduleSerializer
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
    ActivityLog, TeacherProfile, GuardianProfile
)
from core.services import get_scoped_tenant_id

User = get_user_model()

class AttendanceSessionSlotSerializer(serializers.ModelSerializer):
    slot_type_display = serializers.CharField(source='get_slot_type_display', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True, default='')
    class_name = serializers.CharField(source='student_class.name', read_only=True, default='')

    class Meta:
        model = AttendanceSessionSlot
        fields = [
            'id',
            'institution',
            'name',
            'slot_type',
            'slot_type_display',
            'department',
            'department_name',
            'student_class',
            'class_name',
            'start_time',
            'end_time',
            'late_cutoff_time',
            'order_rank',
            'effective_from',
            'effective_to',
            'history_log',
            'is_active',
            'is_deleted',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'slot_type_display', 'department_name', 'class_name', 'is_deleted', 'created_at', 'updated_at']


class StudentAttendanceSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.name', read_only=True, default='')
    student_roll = serializers.IntegerField(source='student.roll_number', read_only=True, default=0)
    student_class_name = serializers.CharField(source='student.student_class.name', read_only=True, default='')
    student_group_name = serializers.CharField(source='student.student_group.name', read_only=True, default='')
    session_slot_name = serializers.CharField(source='session_slot.name', read_only=True, default='')
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    marked_by_name = serializers.CharField(source='marked_by.name', read_only=True, default='')

    class Meta:
        model = StudentAttendance
        fields = [
            'id',
            'student',
            'student_name',
            'student_roll',
            'student_class_name',
            'student_group_name',
            'session_slot',
            'session_slot_name',
            'date',
            'status',
            'status_display',
            'in_time',
            'marked_by',
            'marked_by_name',
            'source',
            'remarks',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'student_name',
            'student_roll',
            'student_class_name',
            'student_group_name',
            'session_slot_name',
            'status_display',
            'marked_by',
            'marked_by_name',
            'created_at',
            'updated_at',
        ]


class BulkStudentAttendanceRecordItemSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    period_slot_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    session_slot_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    status = serializers.CharField(required=False, allow_blank=True, allow_null=True, default='PRESENT')
    in_time = serializers.TimeField(required=False, allow_null=True)
    remarks = serializers.CharField(required=False, allow_blank=True, allow_null=True, default='')

    def to_internal_value(self, data):
        if isinstance(data, dict):
            normalized = dict(data)
            raw_time = normalized.get('in_time')
            if raw_time is None or str(raw_time).strip() == '':
                normalized['in_time'] = None
            else:
                from datetime import datetime as _dt
                t_str = str(raw_time).strip()
                parsed_time = None
                for fmt in ('%H:%M:%S.%f', '%H:%M:%S', '%H:%M', '%I:%M:%S %p', '%I:%M %p', '%I:%M:%S%p', '%I:%M%p'):
                    try:
                        parsed_time = _dt.strptime(t_str.upper(), fmt).time()
                        break
                    except ValueError:
                        continue
                if parsed_time is None and 'T' in t_str:
                    try:
                        iso_clean = t_str.replace('Z', '+00:00')
                        parsed_time = _dt.fromisoformat(iso_clean).time()
                    except ValueError:
                        parsed_time = None
                normalized['in_time'] = parsed_time.strftime('%H:%M:%S') if parsed_time else None
            if normalized.get('remarks') is None:
                normalized['remarks'] = ''
            data = normalized
        return super().to_internal_value(data)


class BulkStudentAttendancePunchSerializer(serializers.Serializer):
    date = serializers.DateField()
    period_slot_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    session_slot_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    class_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    group_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    override_holiday = serializers.BooleanField(default=False)
    records = BulkStudentAttendanceRecordItemSerializer(many=True)


class AttendancePolicySettingSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True)
    default_mode_display = serializers.CharField(source='get_default_mode_display', read_only=True)

    class Meta:
        model = AttendancePolicySetting
        fields = [
            'id',
            'institution',
            'institution_name',
            'weekend_days',
            'default_mode',
            'default_mode_display',
            'default_date_range_view',
            'default_late_cutoff_time',
            'auto_excuse_holidays',
            'auto_notify_absent',
            'class_late_start_minutes',
            'class_late_end_minutes',
            'class_end_buffer_minutes',
            'class_teacher_edit_window_hours',
            'class_auto_absent_on_expiry',
            'residential_late_start_minutes',
            'residential_late_end_minutes',
            'residential_end_buffer_minutes',
            'residential_teacher_edit_window_hours',
            'residential_auto_absent_on_expiry',
            'staff_start_time',
            'staff_late_start_time',
            'staff_late_end_time',
            'staff_end_time',
            'staff_teacher_edit_window_hours',
            'staff_auto_absent_on_expiry',
            'admin_edit_window_days',
            'qr_cooldown_seconds',
            'qr_allow_plain_id_fallback',
            'qr_dynamic_ttl_seconds',
            'qr_gate_auto_toggle_direction',
            'effective_from',
            'history_log',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'default_mode_display', 'created_at', 'updated_at']


class GateEntryExitLogSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    student_name = serializers.SerializerMethodField()
    student_roll = serializers.IntegerField(source='student.roll_number', read_only=True, default=0)
    student_class_name = serializers.CharField(source='student.student_class.name', read_only=True, default='')
    staff_name = serializers.SerializerMethodField()
    staff_user_id = serializers.IntegerField(source='staff.user_id', read_only=True, allow_null=True)
    person_type = serializers.SerializerMethodField()
    direction_display = serializers.CharField(source='get_direction_display', read_only=True)
    recorded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = GateEntryExitLog
        fields = [
            'id',
            'institution',
            'institution_name',
            'person_type',
            'student',
            'student_name',
            'student_roll',
            'student_class_name',
            'staff',
            'staff_user_id',
            'staff_name',
            'person_name',
            'barcode_or_rfid',
            'punch_time',
            'direction',
            'direction_display',
            'gate_pass_reason',
            'device_name',
            'recorded_by',
            'recorded_by_name',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'institution',
            'institution_name',
            'person_type',
            'student_name',
            'student_roll',
            'student_class_name',
            'staff_user_id',
            'staff_name',
            'direction_display',
            'recorded_by_name',
            'created_at',
        ]

    @extend_schema_field(OpenApiTypes.STR)
    def get_person_type(self, obj):
        if obj.student_id:
            return 'STUDENT'
        if obj.staff_id:
            return 'STAFF'
        return 'VISITOR'

    @extend_schema_field(OpenApiTypes.STR)
    def get_student_name(self, obj):
        if not obj.student:
            return ''
        return getattr(obj.student, 'name_en', None) or getattr(obj.student, 'name', '') or ''

    @extend_schema_field(OpenApiTypes.STR)
    def get_staff_name(self, obj):
        if not obj.staff:
            return ''
        u = getattr(obj.staff, 'user', None)
        return getattr(obj.staff, 'name_en', None) or (getattr(u, 'name', None) if u else '') or ''

    @extend_schema_field(OpenApiTypes.STR)
    def get_recorded_by_name(self, obj):
        if not obj.recorded_by:
            return ""
        return (
            getattr(obj.recorded_by, 'name', None)
            or getattr(obj.recorded_by, 'username', None)
            or getattr(obj.recorded_by, 'phone_number', None)
            or f"User #{obj.recorded_by.id}"
        )


class AdHocHeadcountSessionSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    student_class_name = serializers.CharField(source='student_class.name', read_only=True, default='')
    student_group_name = serializers.CharField(source='student_group.name', read_only=True, default='')
    conducted_by_name = serializers.SerializerMethodField()

    class Meta:
        model = AdHocHeadcountSession
        fields = [
            'id',
            'institution',
            'institution_name',
            'title',
            'date_time',
            'student_class',
            'student_class_name',
            'student_group',
            'student_group_name',
            'conducted_by',
            'conducted_by_name',
            'total_expected',
            'total_verified',
            'verified_student_ids',
            'notes',
            'created_at',
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'student_class_name', 'student_group_name', 'conducted_by_name', 'created_at']

    @extend_schema_field(OpenApiTypes.STR)
    def get_conducted_by_name(self, obj):
        if not obj.conducted_by:
            return ""
        return obj.conducted_by.username or obj.conducted_by.phone_number or f"User #{obj.conducted_by.id}"


class BiometricDeviceSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    device_type_display = serializers.CharField(source='get_device_type_display', read_only=True)

    class Meta:
        model = BiometricDevice
        fields = [
            'id',
            'institution',
            'institution_name',
            'device_name',
            'device_serial',
            'device_ip',
            'port',
            'device_type',
            'device_type_display',
            'location',
            'api_key_or_token',
            'last_heartbeat',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'device_type_display', 'created_at', 'updated_at']


class RawAttendancePunchLogSerializer(serializers.ModelSerializer):
    device_name = serializers.CharField(source='device.device_name', read_only=True, default='')
    matched_student_name = serializers.CharField(source='matched_student.name', read_only=True, default='')
    matched_teacher_name = serializers.CharField(source='matched_teacher.name_en', read_only=True, default='')
    matched_staff_name = serializers.SerializerMethodField()
    punch_type_display = serializers.CharField(source='get_punch_type_display', read_only=True)

    class Meta:
        model = RawAttendancePunchLog
        fields = [
            'id',
            'institution',
            'device',
            'device_name',
            'client_scan_id',
            'scan_channel',
            'verification_method',
            'cooldown_suppressed',
            'user_pin_or_card',
            'punch_timestamp',
            'punch_type',
            'punch_type_display',
            'raw_payload',
            'is_processed',
            'matched_student',
            'matched_student_name',
            'matched_teacher',
            'matched_teacher_name',
            'matched_staff',
            'matched_staff_name',
            'processing_notes',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'institution',
            'device_name',
            'matched_student_name',
            'matched_teacher_name',
            'matched_staff_name',
            'punch_type_display',
            'created_at',
        ]

    @extend_schema_field(OpenApiTypes.STR)
    def get_matched_staff_name(self, obj):
        if not obj.matched_staff or not obj.matched_staff.user:
            return ''
        u = obj.matched_staff.user
        return getattr(u, 'name', '') or f"{u.first_name or ''} {u.last_name or ''}".strip() or u.phone_number or obj.matched_staff.employee_id


class StudentPeriodRollCallItemSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    status = serializers.ChoiceField(choices=StudentAttendance.ATTENDANCE_STATUS_CHOICES, default='PRESENT')
    in_time = serializers.TimeField(required=False, allow_null=True)
    out_time = serializers.TimeField(required=False, allow_null=True)
    remarks = serializers.CharField(required=False, allow_blank=True, default='')


class StudentPeriodRollCallSerializer(serializers.Serializer):
    date = serializers.DateField()
    period_slot_id = serializers.UUIDField()
    class_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    group_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    taken_by_teacher_id = serializers.IntegerField(required=False, allow_null=True)
    substitute_teacher_id = serializers.IntegerField(required=False, allow_null=True)
    records = StudentPeriodRollCallItemSerializer(many=True)

