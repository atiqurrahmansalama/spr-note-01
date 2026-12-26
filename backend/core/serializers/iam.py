import json
import re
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
    ActivityLog, TeacherProfile, GuardianProfile, AuditLog
)
from core.services import get_scoped_tenant_id

User = get_user_model()

class TeacherProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = TeacherProfile
        fields = ['id', 'name_bn', 'name_en', 'designation', 'address']


class GuardianProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = GuardianProfile
        fields = ['id', 'name_bn', 'name_en', 'students']


class UserDeviceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserDevice
        fields = ['id', 'device_token', 'device_type', 'updated_at']


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['username'] = serializers.CharField(required=False, allow_blank=True)
        self.fields['phone_number'] = serializers.CharField(required=False, allow_blank=True)
        self.fields['email'] = serializers.CharField(required=False, allow_blank=True)

    def to_internal_value(self, data):
        mutable = data.copy() if hasattr(data, 'copy') else dict(data)
        raw_identifier = mutable.get("phone_number") or mutable.get("username") or mutable.get("email") or mutable.get("phone")
        if raw_identifier:
            identifier = str(raw_identifier).strip()
            if "@" in identifier:
                user_obj = (
                    User.objects.filter(email__iexact=identifier)
                    .order_by('-is_active', '-institution_id', '-is_superuser', 'id')
                    .first()
                )
                if user_obj and user_obj.phone_number:
                    identifier = user_obj.phone_number
            else:
                user_obj = User.objects.filter(phone_number=identifier).first()
                if user_obj and user_obj.phone_number:
                    identifier = user_obj.phone_number
                else:
                    stu_match = Student.objects.filter(
                        Q(uniq_id__iexact=identifier) | Q(student_id_card_number__iexact=identifier),
                        is_deleted=False,
                        user__isnull=False,
                    ).select_related('user').first()
                    if stu_match and stu_match.user and stu_match.user.phone_number:
                        identifier = stu_match.user.phone_number
                    else:
                        try:
                            user_obj = User.objects.filter(Q(first_name__iexact=identifier) | Q(last_name__iexact=identifier)).first()
                            if user_obj and user_obj.phone_number:
                                identifier = user_obj.phone_number
                        except Exception:
                            pass

            mutable[self.username_field] = identifier
            mutable['username'] = identifier
            mutable['phone_number'] = identifier

        return super().to_internal_value(mutable)

    def validate(self, attrs):
        phone_input = attrs.get("phone_number") or attrs.get("phone") or attrs.get("username")
        if phone_input:
            phone_clean = str(phone_input).strip()
            if "@" in phone_clean:
                user_obj = (
                    User.objects.filter(email__iexact=phone_clean)
                    .order_by('-is_active', '-institution_id', '-is_superuser', 'id')
                    .first()
                )
                attrs[self.username_field] = user_obj.phone_number if (user_obj and user_obj.phone_number) else phone_clean
            else:
                if not User.objects.filter(phone_number=phone_clean).exists():
                    stu_match = Student.objects.filter(
                        Q(uniq_id__iexact=phone_clean) | Q(student_id_card_number__iexact=phone_clean),
                        is_deleted=False,
                        user__isnull=False,
                    ).select_related('user').first()
                    if stu_match and stu_match.user and stu_match.user.phone_number:
                        phone_clean = stu_match.user.phone_number
                attrs[self.username_field] = phone_clean

        data = super().validate(attrs)

        if getattr(self.user, 'is_access_expired', False):
            raise serializers.ValidationError({
                'detail': 'Your temporary access has expired. Please contact your administrator.'
            })

        teacher_data = None
        if hasattr(self.user, 'teacher_profile'):
            teacher_data = TeacherProfileSerializer(self.user.teacher_profile).data

        guardian_data = None
        if hasattr(self.user, 'guardian_profile'):
            guardian_data = GuardianProfileSerializer(self.user.guardian_profile).data

        # Self-healing: Enforce staff enrollment, role synchronization, and profile for any institutional member
        try:
            from core.services import sync_user_and_staff_roles
            sync_user_and_staff_roles(self.user)
            self.user.refresh_from_db()
        except Exception:
            pass

        from core.services import build_user_role_payload, is_user_academy_admin
        role_data = build_user_role_payload(self.user)

        resolved_name = self.user.name or f"{self.user.first_name or ''} {self.user.last_name or ''}".strip() or self.user.phone_number

        inst = getattr(self.user, 'institution', None)
        staff_prof = getattr(self.user, 'staff_profile', None)

        is_academy_admin = is_user_academy_admin(self.user)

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

        data['user'] = {
            'id': self.user.id,
            'name': resolved_name,
            'full_name': resolved_name,
            'phone_number': self.user.phone_number,
            'username': self.user.phone_number,
            'email': self.user.email,
            'first_name': self.user.first_name,
            'last_name': self.user.last_name,
            'user_type': self.user.user_type,
            'is_staff': getattr(self.user, 'is_staff', False) or bool(staff_prof),
            'institution_id': str(inst.id) if inst else None,
            'institution_name': inst.name if inst else "",
            'institution_details': institution_details,
            'staff_profile': staff_data,
            'staff_id': str(staff_prof.id) if staff_prof else None,
            'is_academy_admin': is_academy_admin,
            'is_superuser': self.user.is_superuser,
            'is_demo_readonly': getattr(self.user, 'is_demo_readonly', False),
            'role': role_data,
            'role_info': role_data,
            'role_id': role_data.get('id'),
            'role_code': role_data.get('code'),
            'role_name': role_data.get('name'),
            'avatar_url': self.user.avatar_url,
            'is_email_verified': getattr(self.user, 'is_email_verified', False),
            'auth_provider': getattr(self.user, 'auth_provider', 'email'),
            'is_active': self.user.is_active,
            'teacher_profile': teacher_data,
            'guardian_profile': guardian_data,
            'date_joined': self.user.date_joined.strftime("%Y-%m-%d") if self.user.date_joined else "",
        }
        return data


class GoogleOAuthSerializer(serializers.Serializer):
    id_token = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    access_token = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    credential = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    code = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    redirect_uri = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    portal_context = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    selection_token = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    user_id = serializers.IntegerField(required=False, allow_null=True)

    def validate(self, attrs):
        id_token = (attrs.get('id_token') or '').strip()
        access_token = (attrs.get('access_token') or '').strip()
        credential = (attrs.get('credential') or '').strip()
        code = (attrs.get('code') or '').strip()
        selection_token = (attrs.get('selection_token') or '').strip()
        user_id = attrs.get('user_id')

        has_oauth_credential = bool(id_token or access_token or credential or code)
        has_selection = bool(selection_token and user_id is not None)

        if not has_oauth_credential and not has_selection:
            raise serializers.ValidationError("Either code, id_token, access_token, credential, or a valid academy selection must be provided.")
        return attrs


class RegisterSerializer(serializers.ModelSerializer):
    phone_number = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField(required=True)
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(required=False, allow_blank=True)
    last_name = serializers.CharField(required=False, allow_blank=True)

    class Meta:
        model = User
        fields = ['id', 'email', 'phone_number', 'password', 'first_name', 'last_name']

    def validate_email(self, value):
        email_clean = value.strip().lower()
        if User.objects.filter(email__iexact=email_clean).exists():
            raise serializers.ValidationError("An account with this email address already exists.")
        return email_clean

    def create(self, validated_data):
        password = validated_data.pop('password')
        phone = validated_data.get('phone_number') or f"user_{uuid.uuid4().hex[:10]}"
        user = User.objects.create_user(
            phone_number=phone,
            password=password,
            is_email_verified=False,
            auth_provider='email',
            **validated_data
        )
        return user


class VerifyEmailSerializer(serializers.Serializer):
    token = serializers.UUIDField(required=True)


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.CharField(required=False, allow_blank=True)
    identifier = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        raw = (attrs.get('identifier') or attrs.get('email') or '').strip()
        if not raw:
            raise serializers.ValidationError({'identifier': 'Please enter your ID, email address, or phone number.'})
        attrs['identifier'] = raw
        attrs['email'] = raw
        return attrs


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.UUIDField(required=True)
    new_password = serializers.CharField(write_only=True, min_length=8)


class UserRoleSerializer(serializers.ModelSerializer):
    user_count = serializers.SerializerMethodField()

    class Meta:
        model = UserRole
        fields = [
            'id',
            'name',
            'code',
            'description',
            'color_theme',
            'is_system_role',
            'created_at',
            'user_count',
        ]
        read_only_fields = ['id', 'created_at', 'user_count']

    @extend_schema_field(OpenApiTypes.INT)
    def get_user_count(self, obj):
        return obj.users.count() if hasattr(obj, 'users') else 0

    def validate_code(self, value):
        val = str(value).upper().strip().replace(' ', '_')
        return val

    def create(self, validated_data):
        return UserRole.objects.create(**validated_data)

    def update(self, instance, validated_data):
        for attr, value in validated_data.items():
            if attr == 'code' and instance.is_system_role:
                continue
            setattr(instance, attr, value)
        instance.save()
        return instance


class UserAdminSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    role = serializers.SerializerMethodField()
    role_info = serializers.SerializerMethodField()
    formatted_created_at = serializers.SerializerMethodField()
    is_online = serializers.SerializerMethodField()
    last_activity = serializers.SerializerMethodField()
    resolved_auth_provider = serializers.SerializerMethodField()
    is_access_expired = serializers.BooleanField(read_only=True)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = [
            'id',
            'institution',
            'institution_name',
            'phone_number',
            'email',
            'name',
            'first_name',
            'last_name',
            'name_bn',
            'user_type',
            'role',
            'role_info',
            'auth_provider',
            'resolved_auth_provider',
            'is_email_verified',
            'avatar_url',
            'assigned_group',
            'is_active',
            'is_deactivated',
            'access_expires_at',
            'is_access_expired',
            'is_online',
            'last_activity',
            'date_joined',
            'formatted_created_at',
            'password',
        ]
        read_only_fields = ['id', 'formatted_created_at', 'institution_name', 'is_access_expired', 'is_online', 'last_activity']
        extra_kwargs = {
            'password': {'write_only': True, 'required': False},
            'phone_number': {'required': False, 'allow_null': True, 'allow_blank': True},
            'email': {'required': False, 'allow_null': True, 'allow_blank': True},
        }

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_role(self, obj):
        from core.services import build_user_role_payload
        return build_user_role_payload(obj)

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_role_info(self, obj):
        return self.get_role(obj)

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_online(self, obj):
        online_ids = self.context.get('online_user_ids')
        if online_ids is not None:
            return obj.id in online_ids
        threshold = timezone.now() - timedelta(minutes=5)
        return UserSession.objects.filter(user=obj, is_active=True, last_activity__gte=threshold).exists()

    @extend_schema_field(OpenApiTypes.DATETIME)
    def get_last_activity(self, obj):
        latest_session = UserSession.objects.filter(user=obj).order_by('-last_activity').first()
        return latest_session.last_activity if latest_session else None

    @extend_schema_field(OpenApiTypes.STR)
    def get_formatted_created_at(self, obj):
        if hasattr(obj, 'date_joined') and obj.date_joined:
            return obj.date_joined.strftime("%b %d, %Y")
        return "--"

    @extend_schema_field(OpenApiTypes.STR)
    def get_resolved_auth_provider(self, obj):
        if getattr(obj, 'auth_provider', '') == 'google' or getattr(obj, 'google_sub_id', None):
            return 'google'
        email_val = (getattr(obj, 'email', '') or '').strip()
        if email_val:
            return 'email'
        phone_val = (getattr(obj, 'phone_number', '') or '').strip()
        upper_phone = phone_val.upper()
        user_type = (getattr(obj, 'user_type', '') or '').upper()
        if upper_phone.startswith(('STU-', 'STD-', 'EMP-', 'GRD-')) or user_type == 'STUDENT':
            return 'id'
        if phone_val and phone_val.lstrip('+').replace('-', '').replace(' ', '').isdigit():
            return 'phone'
        return 'id' if user_type in ('STUDENT', 'GUARDIAN') else 'email'


    def validate(self, attrs):
        is_create = self.instance is None
        email = attrs.get('email')
        phone = attrs.get('phone_number')

        if 'email' in attrs:
            email_clean = (email or '').strip().lower()
            attrs['email'] = email_clean or None

        if 'phone_number' in attrs:
            raw_phone = (phone or '').strip()
            cleaned_phone = re.sub(r'[\s\-().]', '', raw_phone)
            if cleaned_phone and not cleaned_phone.lower().startswith('user_'):
                if cleaned_phone.startswith(('+880', '00880', '880', '01')):
                    if not re.match(r'^(\+880|00880|880|0)1[3-9]\d{8}$', cleaned_phone):
                        raise serializers.ValidationError({
                            'phone_number': 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX).'
                        })
                elif not re.match(r'^\+?\d{7,15}$', cleaned_phone):
                    raise serializers.ValidationError({
                        'phone_number': 'Enter a valid international phone number (7–15 digits, optional + country code).'
                    })
                # Prevent duplicate phone_number IntegrityError (500)
                dup_qs = User.objects.filter(phone_number=cleaned_phone)
                if self.instance is not None:
                    dup_qs = dup_qs.exclude(pk=self.instance.pk)
                if dup_qs.exists():
                    raise serializers.ValidationError({
                        'phone_number': 'An account with this phone number already exists.'
                    })
                attrs['phone_number'] = cleaned_phone
            else:
                attrs['phone_number'] = cleaned_phone or None

        if is_create:
            has_email = bool(attrs.get('email'))
            has_phone = bool(attrs.get('phone_number'))
            if not has_email and not has_phone:
                raise serializers.ValidationError({
                    'detail': 'Either an email address or a phone number is required.'
                })
            password = (attrs.get('password') or '').strip()
            if len(password) < 8:
                raise serializers.ValidationError({
                    'password': 'Password must be at least 8 characters long.'
                })
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password', None)
        phone = validated_data.get('phone_number') or f"user_{uuid.uuid4().hex[:10]}"
        validated_data['phone_number'] = phone
        if validated_data.get('email') == '':
            validated_data['email'] = None
        user_type = validated_data.get('user_type')
        if user_type and not validated_data.get('role'):
            role_obj = UserRole.objects.filter(code__iexact=user_type).first()
            if role_obj:
                validated_data['role'] = role_obj
        if not validated_data.get('name') and (validated_data.get('first_name') or validated_data.get('last_name')):
            validated_data['name'] = f"{validated_data.get('first_name') or ''} {validated_data.get('last_name') or ''}".strip()
        user = User.objects.create_user(password=password, **validated_data)
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop('password', None)
        user_type = validated_data.get('user_type')
        if user_type:
            role_obj = UserRole.objects.filter(code__iexact=user_type).first()
            if role_obj:
                instance.role = role_obj

        name_input = validated_data.get('name')
        first_name = validated_data.get('first_name')
        last_name = validated_data.get('last_name')

        if first_name is not None:
            instance.first_name = first_name
        if last_name is not None:
            instance.last_name = last_name

        if name_input:
            instance.name = name_input
            if not instance.first_name and not instance.last_name:
                parts = name_input.split(' ', 1)
                instance.first_name = parts[0]
                instance.last_name = parts[1] if len(parts) > 1 else ''
        else:
            instance.name = f"{instance.first_name or ''} {instance.last_name or ''}".strip()

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()

        # Direct SQL update fallback to guarantee DB synchronization
        User.objects.filter(id=instance.id).update(
            name=instance.name,
            first_name=instance.first_name,
            last_name=instance.last_name,
            email=instance.email,
            avatar_url=instance.avatar_url
        )
        return instance


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(required=False, allow_blank=True, default='')
    new_password = serializers.CharField(required=True, min_length=6)
    otp = serializers.CharField(required=False, allow_blank=True, default='')


class UserProfileSerializer(serializers.ModelSerializer):
    avatar_url = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    first_name = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    last_name = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    name_bn = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    assigned_group = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    institution_bangla_name = serializers.CharField(source='institution.bangla_name', read_only=True, default='')
    institution_slug = serializers.CharField(source='institution.slug', read_only=True, default='')
    institution_details = serializers.SerializerMethodField()
    available_institutions = serializers.SerializerMethodField()
    is_multi_institution = serializers.SerializerMethodField()
    has_password = serializers.SerializerMethodField()
    has_usable_password = serializers.SerializerMethodField()
    auth_provider = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'phone_number', 'email', 'first_name', 'last_name',
            'name_bn', 'avatar_url', 'user_type', 'assigned_group',
            'is_demo_readonly',
            'institution', 'institution_name', 'institution_bangla_name', 'institution_slug',
            'institution_details', 'available_institutions', 'is_multi_institution',
            'has_password', 'has_usable_password', 'auth_provider',
        ]
        read_only_fields = [
            'id', 'phone_number', 'user_type', 'is_demo_readonly', 'institution',
            'institution_name', 'institution_bangla_name', 'institution_slug',
            'institution_details', 'available_institutions', 'is_multi_institution',
            'has_password', 'has_usable_password', 'auth_provider'
        ]

    def get_has_password(self, obj):
        return obj.has_usable_password()

    def get_has_usable_password(self, obj):
        return obj.has_usable_password()

    def get_auth_provider(self, obj):
        if getattr(obj, 'google_sub_id', None):
            return 'GOOGLE'
        return 'LOCAL'

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_available_institutions(self, obj):
        is_demo = getattr(obj, 'is_demo_readonly', False)
        is_super = obj.is_superuser or getattr(obj, 'user_type', '').upper() == 'SUPER_ADMIN'
        if is_demo:
            insts = AcademicInstitution.objects.filter(id=obj.institution_id, is_deleted=False) if obj.institution_id else AcademicInstitution.objects.none()
        elif is_super:
            insts = AcademicInstitution.objects.filter(is_deleted=False).order_by('name')
        else:
            inst_ids = set()
            if obj.institution_id:
                inst_ids.add(obj.institution_id)
            staff_filter = Q(user=obj)
            if getattr(obj, 'email', None):
                staff_filter |= Q(email__iexact=obj.email)
            if getattr(obj, 'phone_number', None):
                staff_filter |= Q(phone__iexact=obj.phone_number)
            staff_inst_ids = StaffProfile.objects.filter(staff_filter).values_list('institution_id', flat=True)
            inst_ids.update(staff_inst_ids)
            if not inst_ids and getattr(obj, 'user_type', '').upper() in ['ADMIN', 'HEADMASTER', 'DIRECTOR']:
                insts = AcademicInstitution.objects.filter(is_deleted=False, is_demo_sandbox=False).order_by('name')
            else:
                insts = AcademicInstitution.objects.filter(id__in=inst_ids, is_deleted=False, is_demo_sandbox=False).order_by('name')

        return [
            {
                'id': str(inst.id),
                'name': inst.name,
                'bangla_name': inst.bangla_name,
                'slug': inst.slug,
                'code': inst.code or '',
                'institution_type': inst.institution_type,
                'logo_url': inst.logo_url,
                'district': inst.district,
                'is_verified': inst.is_verified,
                'is_demo_sandbox': getattr(inst, 'is_demo_sandbox', False),
            }
            for inst in insts
        ]

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_multi_institution(self, obj):
        available = self.get_available_institutions(obj)
        return len(available) > 1

    @extend_schema_field(OpenApiTypes.OBJECT)
    def get_institution_details(self, obj):
        if obj.institution:
            return {
                'id': str(obj.institution.id),
                'name': obj.institution.name,
                'bangla_name': obj.institution.bangla_name,
                'slug': obj.institution.slug,
                'institution_type': obj.institution.institution_type,
                'logo_url': obj.institution.logo_url,
                'phone': obj.institution.phone,
                'email': obj.institution.email,
                'address': obj.institution.address,
                'district': obj.institution.district,
                'is_verified': obj.institution.is_verified,
                'is_demo_sandbox': getattr(obj.institution, 'is_demo_sandbox', False),
            }
        return None


class UserLoginLogSerializer(serializers.ModelSerializer):
    timestamp_formatted = serializers.SerializerMethodField()

    class Meta:
        model = UserLoginLog
        fields = ['id', 'status', 'timestamp', 'timestamp_formatted', 'ip_address', 'country', 'city']

    @extend_schema_field(OpenApiTypes.STR)
    def get_timestamp_formatted(self, obj):
        return obj.timestamp.strftime("%Y-%m-%d %I:%M %p") if obj.timestamp else "--"


class UserActivityLogSerializer(serializers.ModelSerializer):
    timestamp_formatted = serializers.SerializerMethodField()

    class Meta:
        model = UserActivityLog
        fields = ['id', 'status', 'timestamp', 'timestamp_formatted']

    @extend_schema_field(OpenApiTypes.STR)
    def get_timestamp_formatted(self, obj):
        return obj.timestamp.strftime("%Y-%m-%d %I:%M %p") if obj.timestamp else "--"


class UserActivitySummarySerializer(serializers.ModelSerializer):
    unique_key              = serializers.CharField(read_only=True)
    role                    = serializers.CharField(read_only=True)
    formatted_created_at    = serializers.CharField(read_only=True)
    total_lifetime_activity = serializers.CharField(read_only=True)
    recent_login_logs       = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'unique_key', 'phone_number', 'email', 'role',
            'formatted_created_at', 'total_lifetime_activity', 'recent_login_logs',
        ]

    @extend_schema_field(UserLoginLogSerializer(many=True))
    def get_recent_login_logs(self, obj):
        return UserLoginLogSerializer(obj.login_logs.all()[:5], many=True).data


class UserSessionSerializer(serializers.ModelSerializer):
    user_phone = serializers.CharField(source='user.phone_number', read_only=True)
    user_type = serializers.CharField(source='user.user_type', read_only=True)
    device_name = serializers.SerializerMethodField()
    is_current = serializers.SerializerMethodField()
    login_at_formatted = serializers.SerializerMethodField()
    last_activity_formatted = serializers.SerializerMethodField()

    class Meta:
        model = UserSession
        fields = [
            'id',
            'user',
            'user_phone',
            'user_type',
            'device_type',
            'device_info',
            'device_name',
            'ip_address',
            'login_at',
            'login_at_formatted',
            'last_activity',
            'last_activity_formatted',
            'logout_at',
            'total_duration_minutes',
            'is_active',
            'is_current',
        ]

    def get_device_name(self, obj):
        if obj.device_info and obj.device_info != 'Unknown Device':
            return obj.device_info
        ua = str(obj.user_agent or '').lower()
        if not ua:
            return f"{obj.device_type.capitalize() if obj.device_type else 'Web'} Device"

        os_name = "Desktop"
        if "windows nt 10.0" in ua or "windows nt 11.0" in ua:
            os_name = "Windows 10/11"
        elif "macintosh" in ua or "mac os x" in ua:
            os_name = "macOS"
        elif "iphone" in ua:
            os_name = "iPhone"
        elif "ipad" in ua:
            os_name = "iPad"
        elif "android" in ua:
            os_name = "Android Mobile"
        elif "linux" in ua:
            os_name = "Linux PC"

        browser_name = "Browser"
        if "edg" in ua:
            browser_name = "Microsoft Edge"
        elif "chrome" in ua and "chromium" not in ua and "edg" not in ua:
            browser_name = "Google Chrome"
        elif "firefox" in ua:
            browser_name = "Mozilla Firefox"
        elif "safari" in ua and "chrome" not in ua:
            browser_name = "Apple Safari"
        elif "opera" in ua or "opr" in ua:
            browser_name = "Opera"

        return f"{browser_name} on {os_name}"

    def get_is_current(self, obj):
        current_jti = self.context.get('current_jti')
        if current_jti and obj.refresh_token_jti == current_jti:
            return True
        latest_session_id = self.context.get('latest_session_id')
        if latest_session_id and obj.id == latest_session_id:
            return True
        return False

    def get_login_at_formatted(self, obj):
        return obj.login_at.strftime("%b %d, %Y - %I:%M %p") if obj.login_at else "--"

    def get_last_activity_formatted(self, obj):
        if not obj.last_activity:
            return "Active now"
        delta = timezone.now() - obj.last_activity
        if delta.total_seconds() < 60:
            return "Active now"
        elif delta.total_seconds() < 3600:
            mins = int(delta.total_seconds() // 60)
            return f"{mins} min{'s' if mins > 1 else ''} ago"
        elif delta.total_seconds() < 86400:
            hours = int(delta.total_seconds() // 3600)
            return f"{hours} hour{'s' if hours > 1 else ''} ago"
        else:
            days = int(delta.total_seconds() // 86400)
            return f"{days} day{'s' if days > 1 else ''} ago"


class ActivityLogSerializer(serializers.ModelSerializer):
    user_phone = serializers.CharField(source='user.phone_number', read_only=True, default=None)

    class Meta:
        model = ActivityLog
        fields = [
            'id',
            'user',
            'user_phone',
            'action_name',
            'endpoint',
            'http_method',
            'ip_address',
            'timestamp',
        ]


class UserNotificationPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserNotificationPreference
        fields = ['id', 'email_notifications', 'push_notifications', 'sms_notifications']


class UserSecuritySerializer(serializers.ModelSerializer):
    class Meta:
        model = UserSecurity
        fields = ['id', 'is_2fa_enabled', 'two_factor_secret', 'backup_codes']
        read_only_fields = ['two_factor_secret', 'backup_codes']


class RoleInviteTokenSerializer(serializers.ModelSerializer):
    target_role_name = serializers.CharField(source='target_role.name', read_only=True)
    target_role_code = serializers.CharField(source='target_role.code', read_only=True)
    created_by_name = serializers.CharField(source='created_by.name', read_only=True)
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    is_active = serializers.BooleanField(default=True)
    is_valid = serializers.BooleanField(read_only=True)

    class Meta:
        model = RoleInviteToken
        fields = [
            'id', 'token', 'title', 'target_role', 'target_role_name',
            'target_role_code', 'max_uses', 'used_count', 'expires_at',
            'is_active', 'is_demo_guest', 'institution', 'institution_name',
            'created_by', 'created_by_name', 'created_at', 'is_valid'
        ]
        read_only_fields = ['id', 'token', 'used_count', 'created_by', 'created_at', 'is_valid']


class AuditLogSerializer(serializers.ModelSerializer):
    """
    Serializer for Enterprise AuditLog records (Read-Only).
    """
    institution_name = serializers.CharField(source='institution.name', read_only=True, default='')
    actor_display = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = [
            'id',
            'institution',
            'institution_name',
            'actor',
            'actor_name',
            'actor_phone',
            'actor_role',
            'actor_display',
            'action',
            'resource_type',
            'resource_id',
            'resource_name',
            'before_state',
            'after_state',
            'changes_summary',
            'reason',
            'ip_address',
            'user_agent',
            'device_metadata',
            'request_id',
            'created_at',
        ]
        read_only_fields = fields

    def get_actor_display(self, obj) -> str:
        if obj.actor_name:
            return obj.actor_name
        if obj.actor:
            return obj.actor.phone_number or obj.actor.email or str(obj.actor.id)
        return "System"


