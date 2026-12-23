
from core.serializers.institutions import AddressSerializer, AcademicBranchSerializer, AcademicDepartmentSerializer
from core.serializers.academy import StudentClassSerializer, ClassSectionSerializer, StudentGroupSerializer
from core.serializers.iam import UserAdminSerializer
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
    ActivityLog, TeacherProfile, GuardianProfile, StaffOnboardingToken
)
from core.services import get_scoped_tenant_id

User = get_user_model()

class TeacherDetailSerializer(serializers.ModelSerializer):
    class Meta:
        model = TeacherDetail
        fields = [
            'highest_degree',
            'specialization',
            'max_daily_periods',
            'can_review_reports'
        ]


class GeneralStaffDetailSerializer(serializers.ModelSerializer):
    reporting_to_name = serializers.CharField(source='reporting_to.user.name', read_only=True, default='')
    reporting_to_employee_id = serializers.CharField(source='reporting_to.employee_id', read_only=True, default='')

    class Meta:
        model = GeneralStaffDetail
        fields = [
            'assigned_zone',
            'reporting_to',
            'reporting_to_name',
            'reporting_to_employee_id',
            'duty_scope',
            'shift_type'
        ]


class StaffDocumentSerializer(serializers.ModelSerializer):
    doc_type_display = serializers.CharField(source='get_doc_type_display', read_only=True)
    created_by_name = serializers.CharField(source='created_by.name', read_only=True, default='')

    class Meta:
        from core.models.staff import StaffDocument
        model = StaffDocument
        fields = [
            'id',
            'doc_type',
            'doc_type_display',
            'file',
            'title',
            'created_by',
            'created_by_name',
            'uploaded_at',
        ]
        read_only_fields = ['id', 'uploaded_at', 'created_by']


class StaffProfileSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.name', read_only=True, default='')
    bangla_name = serializers.CharField(source='user.name_bn', read_only=True, default='')
    user_phone = serializers.CharField(source='user.phone_number', read_only=True, default='')
    user_email = serializers.CharField(source='user.email', read_only=True, default='')
    user_avatar = serializers.CharField(source='user.avatar_url', read_only=True, default='')
    avatar = serializers.CharField(source='user.avatar_url', read_only=True, default='')
    avatar_url = serializers.CharField(source='user.avatar_url', read_only=True, default='')
    photo = serializers.CharField(source='user.avatar_url', read_only=True, default='')
    user_role = serializers.CharField(source='user.role.name', read_only=True, default='')
    user_type = serializers.CharField(source='user.user_type', read_only=True, default='')
    role = serializers.CharField(source='user.role.name', read_only=True, default='')
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    department_name = serializers.CharField(source='department.name', read_only=True, default='')
    employee_id = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    teacher_detail = TeacherDetailSerializer(required=False, allow_null=True)
    general_detail = GeneralStaffDetailSerializer(required=False, allow_null=True)
    documents = StaffDocumentSerializer(many=True, read_only=True)
    timeline = serializers.SerializerMethodField()
    active_assignments_count = serializers.SerializerMethodField()
    active_duties_count = serializers.SerializerMethodField()

    # Writeable identity fields targeting linked user
    name = serializers.CharField(required=False, allow_blank=True, write_only=True)
    name_bn = serializers.CharField(required=False, allow_blank=True, write_only=True)
    phone_number = serializers.CharField(required=False, allow_blank=True, write_only=True)
    email = serializers.CharField(required=False, allow_blank=True, write_only=True)
    photo_url = serializers.CharField(required=False, allow_blank=True, allow_null=True, write_only=True)

    class Meta:
        model = StaffProfile
        fields = [
            'id',
            'user',
            'user_name',
            'bangla_name',
            'user_phone',
            'user_email',
            'user_avatar',
            'avatar',
            'avatar_url',
            'photo',
            'name',
            'name_bn',
            'phone_number',
            'email',
            'photo_url',
            'institution',
            'institution_name',
            'user_role',
            'user_type',
            'role',
            'employee_id',
            'staff_type',
            'designation',
            'rank_order',
            'department',
            'department_name',
            'employment_status',
            'joining_date',
            'nid_no',
            'emergency_contact_name',
            'emergency_contact',
            'emergency_contact_relation',
            'blood_group',
            'marital_status',
            'nationality',
            'address',
            'division',
            'district',
            'upazila_thana',
            'postal_code',
            'latitude',
            'longitude',
            'map_place_id',
            'salary_type',
            'base_salary',
            'bank_account_no',
            'bank_name',
            'mobile_banking_no',
            'is_active',
            'is_deleted',
            'teacher_detail',
            'general_detail',
            'documents',
            'timeline',
            'active_assignments_count',
            'active_duties_count',
            'created_at',
            'updated_at'
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'department_name', 'created_at', 'updated_at', 'active_assignments_count', 'active_duties_count', 'documents', 'timeline']

    @extend_schema_field(OpenApiTypes.INT)
    def get_active_assignments_count(self, obj):
        return obj.assignments.filter(is_active=True).count()

    @extend_schema_field(OpenApiTypes.INT)
    def get_active_duties_count(self, obj):
        return obj.duties.filter(is_active=True).count()

    def get_timeline(self, obj):
        events = []
        # 1. Appointment / Joining Event
        if obj.joining_date:
            events.append({
                'id': f'joining_{obj.id}',
                'title': f'Joined as {obj.designation or "Staff"}',
                'description': f'Officially appointed to {obj.department.name if obj.department else "Institution"} on {obj.joining_date}. Status: {obj.get_employment_status_display()}.',
                'date': obj.joining_date.isoformat(),
                'action': 'APPOINTMENT',
                'category': 'Joining',
            })
        elif obj.created_at:
            events.append({
                'id': f'joining_{obj.id}',
                'title': f'Profile Created: {obj.designation or "Staff"}',
                'description': 'Staff profile registered in institution directory.',
                'date': obj.created_at.isoformat(),
                'action': 'APPOINTMENT',
                'category': 'Joining',
            })

        # 2. Teaching Assignments
        for assign in obj.assignments.filter(is_active=True).select_related('assigned_class', 'assigned_group'):
            class_name = assign.assigned_class.name if assign.assigned_class else 'Class'
            group_name = f" ({assign.assigned_group.name})" if assign.assigned_group else ""
            created_dt = assign.created_at.isoformat() if hasattr(assign, 'created_at') and assign.created_at else (obj.joining_date.isoformat() if obj.joining_date else None)
            events.append({
                'id': f'assign_{assign.id}',
                'title': f'Assigned to {class_name}{group_name}',
                'description': f'Assigned as teacher for {class_name}{group_name} in session {assign.session or "Current"}.',
                'date': created_dt,
                'action': 'ASSIGNMENT',
                'category': 'Class Assignment',
                'class_name': class_name,
                'group_name': assign.assigned_group.name if assign.assigned_group else None,
            })

        # 3. Operational Duties
        for duty in obj.duties.filter(is_active=True):
            eff_dt = duty.effective_from.isoformat() if getattr(duty, 'effective_from', None) else (duty.created_at.isoformat() if hasattr(duty, 'created_at') and duty.created_at else None)
            events.append({
                'id': f'duty_{duty.id}',
                'title': f'Duty: {duty.duty_title}',
                'description': duty.duty_description or f'Assigned operational duty: {duty.get_priority_display() if hasattr(duty, "get_priority_display") else "Normal"} priority.',
                'date': eff_dt,
                'action': 'DUTY',
                'category': 'Operational Duty',
            })

        # 4. Leave Records
        for leave in obj.leave_requests.all()[:10]:
            leave_dt = leave.created_at.isoformat() if hasattr(leave, 'created_at') and leave.created_at else str(leave.start_date)
            events.append({
                'id': f'leave_{leave.id}',
                'title': f'Leave {leave.get_status_display()}: {leave.get_leave_type_display()}',
                'description': f'Leave from {leave.start_date} to {leave.end_date}. Reason: {leave.reason or "No reason specified"}.',
                'date': leave_dt,
                'action': 'LEAVE',
                'category': 'Leave Record',
            })

        # Sort chronological descending (latest first)
        events.sort(key=lambda x: str(x.get('date') or ''), reverse=True)
        return events

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        if 'user_id' in data and 'user' not in data:
            data['user'] = data.pop('user_id')
        if 'bangla_name' in data and 'name_bn' not in data:
            data['name_bn'] = data.get('bangla_name')
        if 'name_en' in data and 'name' not in data:
            data['name'] = data.get('name_en')
        if 'employment_status' in data and data['employment_status']:
            es = str(data['employment_status']).upper().strip()
            if es in ('FULLTIME', 'FULL_TIME'):
                data['employment_status'] = 'FULL_TIME'
            elif es in ('PARTTIME', 'PART_TIME'):
                data['employment_status'] = 'PART_TIME'
        return super().to_internal_value(data)

    def validate_employment_status(self, value):
        if not value:
            return 'PERMANENT'
        val = str(value).upper().strip()
        valid_choices = [c[0] for c in StaffProfile.EMPLOYMENT_STATUS_CHOICES]
        if val in valid_choices:
            return val
        alias_map = {
            'FULLTIME': 'FULL_TIME',
            'FULL_TIME': 'FULL_TIME',
            'PARTTIME': 'PART_TIME',
            'PART_TIME': 'PART_TIME',
            'PROBATIONARY': 'PROBATION',
            'CONTRACTUAL': 'CONTRACT',
        }
        return alias_map.get(val, 'PERMANENT')

    def validate(self, attrs):
        staff_type = attrs.get('staff_type') or (self.instance.staff_type if self.instance else 'TEACHING')
        employee_id = attrs.get('employee_id')
        institution = attrs.get('institution') or (self.instance.institution if self.instance else None)

        if employee_id:
            qs = StaffProfile.objects.filter(employee_id=employee_id, is_deleted=False)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"employee_id": f"Employee ID '{employee_id}' is already assigned."})

        return attrs

    def create(self, validated_data):
        teacher_data = validated_data.pop('teacher_detail', None)
        general_data = validated_data.pop('general_detail', None)
        name = validated_data.pop('name', None)
        name_bn = validated_data.pop('name_bn', None)
        phone_number = validated_data.pop('phone_number', None)
        email = validated_data.pop('email', None)
        photo_url = validated_data.pop('photo_url', None)

        if not validated_data.get('employee_id'):
            from core.services import StaffOnboardingService
            validated_data['employee_id'] = StaffOnboardingService.generate_employee_id(
                validated_data.get('institution'),
                validated_data.get('staff_type', 'TEACHING')
            )

        with transaction.atomic():
            staff = StaffProfile.objects.create(**validated_data)

            # Auto-link user account if missing by matching phone or email
            if not staff.user:
                from core.models.iam import User
                lookup_q = Q()
                if phone_number and phone_number.strip():
                    lookup_q |= Q(phone_number=phone_number.strip())
                if email and email.strip():
                    lookup_q |= Q(email__iexact=email.strip())
                if lookup_q:
                    matched_user = User.objects.filter(lookup_q).first()
                    if matched_user:
                        staff.user = matched_user
                        staff.save(update_fields=['user'])

            if staff.user:
                from core.models.iam import UserRole
                user_updated = False
                if name and staff.user.name != name:
                    staff.user.name = name
                    user_updated = True
                if name_bn and staff.user.name_bn != name_bn:
                    staff.user.name_bn = name_bn
                    user_updated = True
                if phone_number and staff.user.phone_number != phone_number.strip():
                    staff.user.phone_number = phone_number.strip()
                    user_updated = True
                if email and staff.user.email != email.strip():
                    staff.user.email = email.strip()
                    user_updated = True
                if photo_url and str(photo_url).strip() and staff.user.avatar_url != str(photo_url).strip():
                    staff.user.avatar_url = str(photo_url).strip()
                    user_updated = True

                # Align institution affinity
                if staff.institution and staff.user.institution_id != staff.institution_id:
                    staff.user.institution = staff.institution
                    user_updated = True

                # Promote to ADMIN if staff_type is ADMIN
                if staff.staff_type == 'ADMIN':
                    if (getattr(staff.user, 'user_type', '') or '').upper() != 'ADMIN':
                        staff.user.user_type = 'ADMIN'
                        user_updated = True
                    if not staff.user.is_staff:
                        staff.user.is_staff = True
                        user_updated = True
                    admin_role = UserRole.objects.filter(code__iexact='ADMIN').first()
                    if admin_role and staff.user.role_id != admin_role.id:
                        staff.user.role = admin_role
                        user_updated = True

                if user_updated:
                    staff.user.save()

            if staff.staff_type == 'TEACHING':
                td = teacher_data or {}
                TeacherDetail.objects.create(staff=staff, **td)
            else:
                gd = general_data or {}
                GeneralStaffDetail.objects.create(staff=staff, **gd)

            return staff

    def update(self, instance, validated_data):
        teacher_data = validated_data.pop('teacher_detail', None)
        general_data = validated_data.pop('general_detail', None)
        name = validated_data.pop('name', None)
        name_bn = validated_data.pop('name_bn', None)
        phone_number = validated_data.pop('phone_number', None)
        email = validated_data.pop('email', None)
        photo_url = validated_data.pop('photo_url', None)

        with transaction.atomic():
            old_staff_type = instance.staff_type
            for attr, value in validated_data.items():
                setattr(instance, attr, value)
            instance.save()

            # Auto-link unlinked user account by matching phone or email
            if not instance.user:
                from core.models.iam import User
                lookup_q = Q()
                if phone_number and phone_number.strip():
                    lookup_q |= Q(phone_number=phone_number.strip())
                if email and email.strip():
                    lookup_q |= Q(email__iexact=email.strip())
                if lookup_q:
                    matched_user = User.objects.filter(lookup_q).first()
                    if matched_user:
                        instance.user = matched_user
                        instance.save(update_fields=['user'])

            if instance.user:
                from core.models.iam import UserRole
                user_updated = False
                if name is not None and instance.user.name != name:
                    instance.user.name = name
                    user_updated = True
                if name_bn is not None and instance.user.name_bn != name_bn:
                    instance.user.name_bn = name_bn
                    user_updated = True
                if phone_number is not None and phone_number.strip() and instance.user.phone_number != phone_number.strip():
                    instance.user.phone_number = phone_number.strip()
                    user_updated = True
                if email is not None and instance.user.email != email.strip():
                    instance.user.email = email.strip()
                    user_updated = True
                if photo_url is not None:
                    cleaned_photo = str(photo_url or '').strip()
                    if instance.user.avatar_url != cleaned_photo:
                        instance.user.avatar_url = cleaned_photo or None
                        user_updated = True

                # Align institution affinity
                if instance.institution and instance.user.institution_id != instance.institution_id:
                    instance.user.institution = instance.institution
                    user_updated = True

                # Promote to ADMIN if staff_type is ADMIN
                if instance.staff_type == 'ADMIN':
                    if (getattr(instance.user, 'user_type', '') or '').upper() != 'ADMIN':
                        instance.user.user_type = 'ADMIN'
                        user_updated = True
                    if not instance.user.is_staff:
                        instance.user.is_staff = True
                        user_updated = True
                    admin_role = UserRole.objects.filter(code__iexact='ADMIN').first()
                    if admin_role and instance.user.role_id != admin_role.id:
                        instance.user.role = admin_role
                        user_updated = True

                if user_updated:
                    instance.user.save()

            # Handle type migration or detail sync
            if instance.staff_type == 'TEACHING':
                if hasattr(instance, 'general_detail'):
                    instance.general_detail.delete()
                td_obj, _ = TeacherDetail.objects.get_or_create(staff=instance)
                if teacher_data:
                    for k, v in teacher_data.items():
                        setattr(td_obj, k, v)
                    td_obj.save()
            else:
                if hasattr(instance, 'teacher_detail'):
                    instance.teacher_detail.delete()
                gd_obj, _ = GeneralStaffDetail.objects.get_or_create(staff=instance)
                if general_data:
                    for k, v in general_data.items():
                        setattr(gd_obj, k, v)
                    gd_obj.save()

            return instance

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        if instance.user:
            ret['name'] = instance.user.name or ''
            ret['name_en'] = instance.user.name or ''
            ret['user_name'] = instance.user.name or ''
            ret['bangla_name'] = instance.user.name_bn or ''
            ret['phone_number'] = instance.user.phone_number or ''
            ret['user_phone'] = instance.user.phone_number or ''
            ret['email'] = instance.user.email or ''
            ret['user_email'] = instance.user.email or ''
            ret['photo_url'] = instance.user.avatar_url or ''
        return ret



class TeacherAssignmentSerializer(serializers.ModelSerializer):
    teacher_name = serializers.CharField(source='teacher.user.name', read_only=True, default='')
    teacher_phone = serializers.CharField(source='teacher.user.phone_number', read_only=True, default='')
    teacher_employee_id = serializers.CharField(source='teacher.employee_id', read_only=True, default='')
    class_name = serializers.CharField(source='assigned_class.name', read_only=True, default='')
    group_name = serializers.CharField(source='assigned_group.name', read_only=True, default='')
    session_name = serializers.CharField(source='session.name', read_only=True, default='')

    class Meta:
        model = TeacherAssignment
        fields = [
            'id',
            'teacher',
            'teacher_name',
            'teacher_phone',
            'teacher_employee_id',
            'assigned_class',
            'class_name',
            'assigned_group',
            'group_name',
            'session',
            'session_name',
            'role_in_class',
            'is_active',
            'created_at',
            'updated_at'
        ]
        read_only_fields = ['id', 'teacher_name', 'teacher_phone', 'teacher_employee_id', 'class_name', 'group_name', 'session_name', 'created_at', 'updated_at']

    def validate(self, attrs):
        teacher = attrs.get('teacher') or (self.instance.teacher if self.instance else None)
        assigned_class = attrs.get('assigned_class') or (self.instance.assigned_class if self.instance else None)
        assigned_group = attrs.get('assigned_group') or (self.instance.assigned_group if self.instance else None)

        if not teacher:
            raise serializers.ValidationError({"teacher": "Teacher staff profile is required."})

        if teacher.staff_type != 'TEACHING':
            raise serializers.ValidationError({"teacher": "Only staff members with 'TEACHING' staff type can receive academic class assignments."})

        # Cross-tenant security validation
        if assigned_class and teacher.institution_id:
            if assigned_class.institution_id and str(assigned_class.institution_id) != str(teacher.institution_id):
                raise serializers.ValidationError({"assigned_class": "Cross-tenant violation: Assigned class belongs to a different academic institution."})

        if assigned_group and teacher.institution_id:
            if assigned_group.institution_id and str(assigned_group.institution_id) != str(teacher.institution_id):
                raise serializers.ValidationError({"assigned_group": "Cross-tenant violation: Assigned group belongs to a different academic institution."})

        if assigned_class and assigned_group:
            if assigned_group.student_class_id and str(assigned_group.student_class_id) != str(assigned_class.id):
                raise serializers.ValidationError({"assigned_group": "Selected group does not belong to the chosen class."})

        return attrs


class GeneralStaffDutySerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source='staff.user.name', read_only=True, default='')
    staff_phone = serializers.CharField(source='staff.user.phone_number', read_only=True, default='')
    staff_employee_id = serializers.CharField(source='staff.employee_id', read_only=True, default='')
    designation = serializers.CharField(source='staff.designation', read_only=True, default='')

    class Meta:
        model = GeneralStaffDuty
        fields = [
            'id',
            'staff',
            'staff_name',
            'staff_phone',
            'staff_employee_id',
            'designation',
            'duty_title',
            'duty_description',
            'effective_from',
            'effective_to',
            'priority',
            'is_active',
            'created_at',
            'updated_at'
        ]
        read_only_fields = ['id', 'staff_name', 'staff_phone', 'staff_employee_id', 'designation', 'created_at', 'updated_at']

    def validate(self, attrs):
        staff = attrs.get('staff') or (self.instance.staff if self.instance else None)
        effective_from = attrs.get('effective_from') or (self.instance.effective_from if self.instance else None)
        effective_to = attrs.get('effective_to') or (self.instance.effective_to if self.instance else None)

        if effective_from and effective_to and effective_to < effective_from:
            raise serializers.ValidationError({"effective_to": "Duty expiration date cannot be earlier than the start date."})

        return attrs


class StaffAttendanceSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source='staff.user.name', read_only=True, default='')
    staff_employee_id = serializers.CharField(source='staff.employee_id', read_only=True, default='')
    staff_designation = serializers.CharField(source='staff.designation', read_only=True, default='')
    staff_type = serializers.CharField(source='staff.staff_type', read_only=True, default='')

    class Meta:
        model = StaffAttendance
        fields = [
            'id',
            'staff',
            'staff_name',
            'staff_employee_id',
            'staff_designation',
            'staff_type',
            'date',
            'in_time',
            'out_time',
            'status',
            'device_ip',
            'source',
            'remarks',
            'created_at',
            'updated_at'
        ]
        read_only_fields = ['id', 'staff_name', 'staff_employee_id', 'staff_designation', 'staff_type', 'created_at', 'updated_at']


class StaffBulkPunchSerializer(serializers.Serializer):
    date = serializers.DateField(default=timezone.now)
    records = serializers.ListField(
        child=serializers.DictField(),
        allow_empty=False,
        help_text="List of objects: [{'staff_id': '...', 'status': 'PRESENT', 'in_time': '08:30', 'out_time': '16:30', 'remarks': ''}]"
    )


class StaffLeaveRequestSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source='staff.user.name', read_only=True, default='')
    staff_phone = serializers.CharField(source='staff.user.phone_number', read_only=True, default='')
    staff_employee_id = serializers.CharField(source='staff.employee_id', read_only=True, default='')
    staff_designation = serializers.CharField(source='staff.designation', read_only=True, default='')
    approved_by_name = serializers.CharField(source='approved_by.name', read_only=True, default='')
    duration_days = serializers.SerializerMethodField()

    class Meta:
        model = StaffLeaveRequest
        fields = [
            'id',
            'staff',
            'staff_name',
            'staff_phone',
            'staff_employee_id',
            'staff_designation',
            'leave_type',
            'start_date',
            'end_date',
            'reason',
            'status',
            'approved_by',
            'approved_by_name',
            'admin_remarks',
            'action_date',
            'duration_days',
            'created_at',
            'updated_at'
        ]
        read_only_fields = ['id', 'staff_name', 'staff_phone', 'staff_employee_id', 'staff_designation', 'approved_by', 'approved_by_name', 'action_date', 'duration_days', 'created_at', 'updated_at']

    @extend_schema_field(OpenApiTypes.INT)
    def get_duration_days(self, obj):
        if obj.start_date and obj.end_date:
            return max(1, (obj.end_date - obj.start_date).days + 1)
        return 1

    def validate(self, attrs):
        start_date = attrs.get('start_date') or (self.instance.start_date if self.instance else None)
        end_date = attrs.get('end_date') or (self.instance.end_date if self.instance else None)

        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError({"end_date": "Leave end date cannot be earlier than start date."})

        return attrs


class StaffLeaveActionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=['APPROVED', 'REJECTED'])
    admin_remarks = serializers.CharField(required=False, allow_blank=True, default='')


class StaffInviteSerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=20)
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    staff_type = serializers.ChoiceField(choices=StaffProfile.STAFF_TYPE_CHOICES, default='TEACHING')
    designation = serializers.CharField(max_length=100)
    department_id = serializers.UUIDField(required=False, allow_null=True)
    role_id = serializers.IntegerField(required=False, allow_null=True)
    employee_id = serializers.CharField(max_length=64, required=False, allow_blank=True, default='')
    highest_degree = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    specialization = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')


class StaffOnboardingTokenSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.name', read_only=True)
    is_valid = serializers.BooleanField(read_only=True)
    staff_type = serializers.CharField(max_length=50, required=False, default='TEACHING')
    allowed_staff_types = serializers.JSONField(required=False, default=list)
    allowed_departments = serializers.JSONField(required=False, default=list)

    class Meta:
        model = StaffOnboardingToken
        fields = [
            'id',
            'institution',
            'institution_name',
            'token',
            'title',
            'subtitle',
            'onboarding_mode',
            'staff_type',
            'allowed_staff_types',
            'designation',
            'allowed_designations',
            'rank_order',
            'department',
            'department_name',
            'allowed_departments',
            'max_applications',
            'applied_count',
            'expires_at',
            'is_active',
            'auto_approve',
            'include_payroll',
            'created_by',
            'created_by_name',
            'is_valid',
            'created_at',
            'updated_at'
        ]
        read_only_fields = ['id', 'institution', 'token', 'applied_count', 'created_by', 'created_at', 'updated_at']


class StaffOnboardingApplicationSerializer(serializers.Serializer):
    token = serializers.CharField(required=False, allow_blank=True, default='')

    # Core User Identity
    name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    name_i18n = serializers.JSONField(required=False, default=dict)
    bangla_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    email = serializers.EmailField(
        required=False,
        allow_blank=True,
        default='',
    )
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    user_id = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    gender = serializers.CharField(max_length=20, required=False, default='MALE')
    dob = serializers.DateField(
        required=False,
        allow_null=True,
        input_formats=['%Y-%m-%d', '%d/%m/%Y', '%m/%d/%Y', 'iso-8601'],
    )
    nid_no = serializers.CharField(max_length=64, required=False, allow_blank=True, default='')
    blood_group = serializers.CharField(max_length=10, required=False, allow_blank=True, default='')
    marital_status = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    nationality = serializers.CharField(max_length=80, required=False, allow_blank=True, default='')
    emergency_contact_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    emergency_contact_name_i18n = serializers.JSONField(required=False, default=dict)
    emergency_contact = serializers.CharField(max_length=32, required=False, allow_blank=True, default='')
    emergency_contact_relation = serializers.CharField(max_length=64, required=False, allow_blank=True, default='')
    photo_url = serializers.CharField(required=False, allow_blank=True, default='')
    onboarding_mode = serializers.CharField(max_length=20, required=False, allow_blank=True, default='FULL')

    # Staff Role & Hierarchy
    staff_type = serializers.CharField(max_length=50, required=False, default='TEACHING')
    designation = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    rank_order = serializers.IntegerField(default=99, required=False)
    department = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    employment_status = serializers.ChoiceField(choices=StaffProfile.EMPLOYMENT_STATUS_CHOICES, default='PERMANENT')
    joining_date = serializers.DateField(
        required=False,
        allow_null=True,
        default=timezone.localdate,
        input_formats=['%Y-%m-%d', '%d/%m/%Y', '%m/%d/%Y', 'iso-8601'],
    )

    # Academic & Duty
    highest_degree = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    specialization = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    experience_details = serializers.CharField(required=False, allow_blank=True, default='')
    experience_details_i18n = serializers.JSONField(required=False, default=dict)
    shift_type = serializers.CharField(max_length=20, required=False, allow_blank=True, default='MORNING')
    max_daily_periods = serializers.IntegerField(default=4, required=False)

    # Documents Vault
    cv_url = serializers.CharField(required=False, allow_blank=True, default='')
    cv_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')
    cv_size = serializers.CharField(max_length=64, required=False, allow_blank=True, default='')
    documents = serializers.JSONField(required=False, default=list)

    # Address
    address = serializers.CharField(required=False, allow_blank=True, default='')
    division = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    district = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    upazila_thana = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    perm_address = serializers.CharField(required=False, allow_blank=True, default='')
    perm_division = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    perm_district = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    perm_upazila = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    perm_postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    permanent_address = serializers.CharField(required=False, allow_blank=True, default='')
    permanent_division = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    permanent_district = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    permanent_upazila_thana = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')

    # Payroll & Banking
    expected_salary_type = serializers.ChoiceField(choices=StaffProfile.SALARY_TYPE_CHOICES, required=False, default='MONTHLY_FIXED')
    expected_salary = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, default=Decimal('0.00'))
    salary_type = serializers.ChoiceField(choices=StaffProfile.SALARY_TYPE_CHOICES, default='MONTHLY_FIXED')
    base_salary = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, default=Decimal('0.00'))
    bank_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    bank_account_no = serializers.CharField(max_length=64, required=False, allow_blank=True, default='')
    bank_accounts = serializers.JSONField(required=False, default=list)
    mobile_banking_no = serializers.CharField(max_length=32, required=False, allow_blank=True, default='')
    mobile_banking_accounts = serializers.JSONField(required=False, default=list)
    salary_structure_items = serializers.JSONField(required=False, default=list)

    def to_internal_value(self, data):
        # Coerce empty string date/nullable values to None so optional blank fields (e.g. dob="")
        # never trigger DRF "Date has wrong format" errors.
        if hasattr(data, 'dict'):
            mutable = data.dict()
        elif isinstance(data, dict):
            mutable = dict(data)
        else:
            return super().to_internal_value(data)

        for nullable_field in ('dob', 'joining_date', 'department', 'user_id'):
            val = mutable.get(nullable_field)
            if isinstance(val, str) and not val.strip():
                mutable[nullable_field] = None

        if isinstance(mutable.get('email'), str):
            mutable['email'] = mutable['email'].strip()

        return super().to_internal_value(mutable)

    def validate(self, attrs):
        raw_i18n = attrs.get('name_i18n')
        i18n_map = raw_i18n if isinstance(raw_i18n, dict) else {}

        primary_name = str(attrs.get('name') or '').strip()
        if not primary_name and i18n_map:
            primary_name = str(
                i18n_map.get('en')
                or next((v for v in i18n_map.values() if isinstance(v, str) and v.strip()), '')
            ).strip()

        if len(primary_name) < 2:
            raise serializers.ValidationError({'name': 'Candidate full name must be at least 2 characters.'})

        bn_name = str(attrs.get('bangla_name') or i18n_map.get('bn') or '').strip()
        attrs['name'] = primary_name
        attrs['bangla_name'] = bn_name
        attrs['name_i18n'] = {
            **{str(k): str(v).strip() for k, v in i18n_map.items() if isinstance(v, str) and v.strip()},
            **({'en': primary_name} if primary_name and not i18n_map.get('en') else {}),
            **({'bn': bn_name} if bn_name else {}),
        }

        mode = str(attrs.get('onboarding_mode') or 'FULL').strip().upper()
        email = str(attrs.get('email') or '').strip()
        phone_number = str(attrs.get('phone_number') or '').strip()
        department = str(attrs.get('department') or '').strip()

        errors = {}
        if mode == 'QUICK':
            if not department:
                errors['department'] = 'Department is required for quick staff onboarding.'
        else:
            if not email:
                errors['email'] = 'Email address is required.'
            if not phone_number:
                errors['phone_number'] = 'Primary mobile phone number is required.'

        if errors:
            raise serializers.ValidationError(errors)

        return attrs

