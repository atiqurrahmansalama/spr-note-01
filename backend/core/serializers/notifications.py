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
    NotificationDispatchLog, ScheduledNotificationJob, UserSession, UserDevice, UserLoginLog, UserActivityLog,
    ActivityLog, TeacherProfile, GuardianProfile
)
from core.services import get_scoped_tenant_id

# Re-export SavedMessageSerializer from templates module for backward compatibility
from .templates import SavedMessageSerializer


class NotificationGatewayConfigSerializer(serializers.ModelSerializer):
    gateway_type_display = serializers.CharField(source='get_gateway_type_display', read_only=True)
    provider_name_display = serializers.CharField(source='get_provider_name_display', read_only=True)
    institution_name = serializers.CharField(source='institution.name', read_only=True)
    api_secret_or_token = serializers.CharField(write_only=True, required=False, allow_blank=True)
    is_secret_configured = serializers.SerializerMethodField()

    class Meta:
        model = NotificationGatewayConfig
        fields = [
            'id',
            'institution',
            'institution_name',
            'gateway_type',
            'gateway_type_display',
            'provider_name',
            'provider_name_display',
            'api_key',
            'api_secret_or_token',
            'is_secret_configured',
            'sender_id_or_phone',
            'api_url',
            'port',
            'use_tls_ssl',
            'is_active',
            'extra_headers_or_params',
            'balance_cache',
            'last_ping_status',
            'last_ping_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'institution_name', 'last_ping_status', 'last_ping_at', 'created_at', 'updated_at']

    def get_is_secret_configured(self, obj):
        return bool(obj.api_secret_or_token)

    def update(self, instance, validated_data):
        secret = validated_data.pop('api_secret_or_token', None)
        if secret:
            instance.api_secret_or_token = secret
        return super().update(instance, validated_data)


class NotificationTemplateSerializer(serializers.ModelSerializer):
    event_type_display = serializers.CharField(source='get_event_type_display', read_only=True)
    institution_name = serializers.SerializerMethodField()
    available_locales = serializers.SerializerMethodField()
    is_locked = serializers.SerializerMethodField()

    def get_institution_name(self, obj):
        if obj.is_global_default or not obj.institution_id:
            return "Global Default"
        return obj.institution.name if obj.institution else ""

    def get_available_locales(self, obj):
        from core.notifications_engine.localization import get_template_available_locales
        return get_template_available_locales(obj)

    def get_is_locked(self, obj):
        return bool(obj.is_global_default or not obj.institution_id)

    class Meta:
        model = NotificationTemplate
        fields = [
            'id',
            'institution',
            'institution_name',
            'name',
            'name_i18n',
            'event_type',
            'event_type_display',
            'scope_id',
            'subject',
            'subject_i18n',
            'body',
            'body_i18n',
            'available_tags',
            'default_channels',
            'channel_overrides',
            'channel_overrides_i18n',
            'available_locales',
            'notification_type',
            'is_quick_action',
            'is_global_default',
            'is_system_default',
            'is_locked',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id', 'institution', 'institution_name', 'available_locales',
            'is_locked', 'created_at', 'updated_at',
        ]

    def _clean_locale_text_map(self, raw_map):
        from core.notifications_engine.localization import SUPPORTED_TEMPLATE_LOCALES
        cleaned = {}
        if isinstance(raw_map, dict):
            for lang in SUPPORTED_TEMPLATE_LOCALES:
                val = raw_map.get(lang)
                if isinstance(val, str) and val.strip():
                    cleaned[lang] = val.strip()
        return cleaned

    def _clean_locale_overrides_map(self, raw_map):
        from core.notifications_engine.localization import SUPPORTED_TEMPLATE_LOCALES
        cleaned = {}
        if isinstance(raw_map, dict):
            for lang in SUPPORTED_TEMPLATE_LOCALES:
                ch_map = raw_map.get(lang)
                if isinstance(ch_map, dict):
                    valid_ch = {
                        str(k): v.strip()
                        for k, v in ch_map.items()
                        if isinstance(v, str) and v.strip()
                    }
                    if valid_ch:
                        cleaned[lang] = valid_ch
        return cleaned

    def validate_name(self, value):
        if value is None:
            return ''
        return str(value).strip()

    def validate_body(self, value):
        if value is None:
            return ''
        return str(value).strip()

    def validate(self, attrs):
        from core.notifications_engine.localization import SUPPORTED_TEMPLATE_LOCALES

        instance = getattr(self, 'instance', None)
        name_i18n = self._clean_locale_text_map(
            attrs.get('name_i18n', instance.name_i18n if instance else {})
        )
        subject_i18n = self._clean_locale_text_map(
            attrs.get('subject_i18n', instance.subject_i18n if instance else {})
        )
        body_i18n = self._clean_locale_text_map(
            attrs.get('body_i18n', instance.body_i18n if instance else {})
        )
        overrides_i18n = self._clean_locale_overrides_map(
            attrs.get('channel_overrides_i18n', instance.channel_overrides_i18n if instance else {})
        )

        # Backfill legacy master fields from i18n map (preferring 'en', else first non-empty)
        def pick_master(i18n_map, explicit_val):
            if explicit_val and str(explicit_val).strip():
                return str(explicit_val).strip()
            if 'en' in i18n_map:
                return i18n_map['en']
            for lang in SUPPORTED_TEMPLATE_LOCALES:
                if lang in i18n_map:
                    return i18n_map[lang]
            return ''

        raw_name = attrs.get('name', instance.name if instance else '')
        raw_subject = attrs.get('subject', instance.subject if instance else '')
        raw_body = attrs.get('body', instance.body if instance else '')

        master_name = pick_master(name_i18n, raw_name)
        master_subject = pick_master(subject_i18n, raw_subject)
        master_body = pick_master(body_i18n, raw_body)

        if not master_name:
            raise serializers.ValidationError({'name': 'Template title cannot be empty.'})
        if not master_body:
            raise serializers.ValidationError({'body': 'Message template body cannot be empty.'})

        if master_name and 'en' not in name_i18n and not name_i18n:
            name_i18n['en'] = master_name
        if master_subject and 'en' not in subject_i18n and not subject_i18n:
            subject_i18n['en'] = master_subject
        if master_body and 'en' not in body_i18n and not body_i18n:
            body_i18n['en'] = master_body

        attrs['name'] = master_name
        attrs['subject'] = master_subject
        attrs['body'] = master_body
        attrs['name_i18n'] = name_i18n
        attrs['subject_i18n'] = subject_i18n
        attrs['body_i18n'] = body_i18n
        attrs['channel_overrides_i18n'] = overrides_i18n

        if 'channel_overrides' not in attrs and overrides_i18n:
            attrs['channel_overrides'] = overrides_i18n.get('en') or next(iter(overrides_i18n.values()), {})
        elif isinstance(attrs.get('channel_overrides'), dict) and not overrides_i18n:
            clean_ov = {
                str(k): v.strip()
                for k, v in attrs['channel_overrides'].items()
                if isinstance(v, str) and v.strip()
            }
            if clean_ov:
                attrs['channel_overrides_i18n'] = {'en': clean_ov}

        return attrs


class NotificationTriggerRuleSerializer(serializers.ModelSerializer):
    event_type_display = serializers.CharField(source='get_event_type_display', read_only=True)
    template_name = serializers.CharField(source='template.name', read_only=True)

    class Meta:
        model = NotificationTriggerRule
        fields = [
            'id',
            'institution',
            'event_type',
            'event_type_display',
            'target_recipient_role',
            'channels',
            'is_enabled',
            'template',
            'template_name',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'event_type_display', 'template_name', 'created_at', 'updated_at']


class InAppNotificationSerializer(serializers.ModelSerializer):
    notification_type_display = serializers.CharField(source='get_notification_type_display', read_only=True)
    recipient_name = serializers.SerializerMethodField()

    def get_recipient_name(self, obj):
        if not obj.recipient:
            return ""
        return obj.recipient.name or obj.recipient.phone_number or obj.recipient.email or f"User #{obj.recipient.id}"

    class Meta:
        model = InAppNotification
        fields = [
            'id',
            'institution',
            'recipient',
            'recipient_name',
            'title',
            'message',
            'notification_type',
            'notification_type_display',
            'action_url',
            'is_read',
            'read_at',
            'created_at',
        ]
        read_only_fields = ['id', 'institution', 'recipient', 'recipient_name', 'read_at', 'created_at']


class NotificationDispatchLogSerializer(serializers.ModelSerializer):
    channel_display = serializers.CharField(source='get_channel_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    recipient_name = serializers.SerializerMethodField()

    def get_recipient_name(self, obj):
        if obj.recipient_user:
            return obj.recipient_user.name or obj.recipient_user.phone_number or obj.recipient_user.email or obj.recipient_identifier or f"User #{obj.recipient_user.id}"
        return obj.recipient_identifier or ""

    class Meta:
        model = NotificationDispatchLog
        fields = [
            'id',
            'institution',
            'channel',
            'channel_display',
            'event_type',
            'recipient_identifier',
            'recipient_user',
            'recipient_name',
            'message_title',
            'message_body',
            'status',
            'status_display',
            'provider_response',
            'error_reason',
            'dispatched_at',
        ]
        read_only_fields = ['id', 'institution', 'dispatched_at']


class ScheduledNotificationJobSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    template_name = serializers.CharField(source='template.name', read_only=True, default='')

    class Meta:
        model = ScheduledNotificationJob
        fields = [
            'id',
            'institution',
            'created_by',
            'template',
            'template_name',
            'scope_id',
            'event_type',
            'target_audience',
            'audience_filters',
            'channels',
            'title',
            'message',
            'action_url',
            'notification_type',
            'scheduled_for',
            'status',
            'status_display',
            'total_recipients',
            'dispatched_count',
            'error_reason',
            'executed_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id', 'institution', 'created_by', 'status_display', 'template_name',
            'total_recipients', 'dispatched_count', 'error_reason', 'executed_at',
            'created_at', 'updated_at',
        ]


class TemplatePreviewSerializer(serializers.Serializer):
    subject = serializers.CharField(required=False, allow_blank=True, default='')
    body = serializers.CharField(required=True, allow_blank=False)
    language = serializers.CharField(required=False, allow_blank=True, default='en')
    channel_overrides = serializers.DictField(required=False, default=dict)
    scope_id = serializers.CharField(required=False, allow_blank=True, default='')
    student_id = serializers.IntegerField(required=False, allow_null=True)
    staff_id = serializers.IntegerField(required=False, allow_null=True)
    sample_context = serializers.DictField(required=False, default=dict)


class QuickNotificationSendSerializer(serializers.Serializer):
    scope_id = serializers.CharField(required=False, allow_blank=True, default='general_broadcast')
    event_type = serializers.CharField(required=False, allow_blank=True, default='GENERAL_BROADCAST')
    template_id = serializers.UUIDField(required=False, allow_null=True)
    channels = serializers.ListField(
        child=serializers.ChoiceField(choices=['IN_APP', 'SMS', 'WHATSAPP', 'EMAIL', 'TELEGRAM', 'PUSH_FCM']),
        default=['IN_APP']
    )
    student_ids = serializers.ListField(child=serializers.IntegerField(), required=False, default=list)
    staff_ids = serializers.ListField(child=serializers.IntegerField(), required=False, default=list)
    custom_recipients = serializers.ListField(child=serializers.DictField(), required=False, default=list)
    subject = serializers.CharField(required=False, allow_blank=True, default='')
    body = serializers.CharField(required=False, allow_blank=True, default='')
    channel_overrides = serializers.DictField(required=False, default=dict)
    extra_context = serializers.DictField(required=False, default=dict)
    notification_type = serializers.ChoiceField(
        choices=['INFO', 'WARNING', 'SUCCESS', 'ALERT'],
        default='INFO'
    )
    action_url = serializers.CharField(required=False, allow_blank=True, default='')
    scheduled_for = serializers.DateTimeField(required=False, allow_null=True)
    dry_run = serializers.BooleanField(required=False, default=False)


class ManualBroadcastSerializer(serializers.Serializer):
    target_audience = serializers.ChoiceField(
        choices=['ALL', 'STUDENTS', 'CLASS', 'SECTION', 'TEACHERS', 'STAFF', 'CUSTOM'],
        default='ALL'
    )
    department_id = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    class_id = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    section_id = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    student_ids = serializers.ListField(child=serializers.IntegerField(), required=False, default=list)
    staff_ids = serializers.ListField(child=serializers.IntegerField(), required=False, default=list)
    template_id = serializers.UUIDField(required=False, allow_null=True)
    scope_id = serializers.CharField(required=False, allow_blank=True, default='general_broadcast')
    channels = serializers.ListField(
        child=serializers.ChoiceField(choices=['IN_APP', 'SMS', 'WHATSAPP', 'EMAIL', 'TELEGRAM', 'PUSH_FCM']),
        default=['IN_APP']
    )
    title = serializers.CharField(max_length=200, required=False, allow_blank=True, default='Institutional Announcement')
    message = serializers.CharField(required=True)
    channel_overrides = serializers.DictField(required=False, default=dict)
    extra_context = serializers.DictField(required=False, default=dict)
    notification_type = serializers.ChoiceField(
        choices=['INFO', 'WARNING', 'SUCCESS', 'ALERT'],
        default='INFO'
    )
    action_url = serializers.CharField(required=False, allow_blank=True, default='')
    scheduled_for = serializers.DateTimeField(required=False, allow_null=True)

    def validate_message(self, value):
        if not value or not str(value).strip():
            raise serializers.ValidationError("Broadcast message cannot be empty.")
        return str(value).strip()
