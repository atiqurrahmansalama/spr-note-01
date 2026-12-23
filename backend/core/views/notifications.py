import os
import io
import re
import csv
import json
import uuid
import base64
import pyotp
import qrcode
import calendar
import logging
from datetime import datetime, date, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.utils import timezone
from django.db import transaction, models
from django.db.models import Max, Q, Count, Avg, Sum, F, Prefetch
from django.contrib.auth import get_user_model, authenticate
from django.http import HttpResponse, JsonResponse
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.core.cache import cache
from django.views.decorators.cache import never_cache
from django.utils.decorators import method_decorator

from google.oauth2 import id_token as google_id_token
from google.auth.transport import requests as google_requests

from rest_framework import status, viewsets, permissions, generics, serializers
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.exceptions import PermissionDenied, ValidationError, NotFound
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.authentication import SessionAuthentication

from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.tokens import RefreshToken, UntypedToken
from rest_framework_simplejwt.authentication import JWTAuthentication

from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiResponse, OpenApiExample, extend_schema_view
from drf_spectacular.types import OpenApiTypes

from core.models import *
from core.serializers import *
from core.permissions import (
    IsAdminUserRole,
    IsOwnerOrSuperAdmin,
    IsAdminOrSelf,
    HasSectionAccess,
    IsSuperAdmin,
    IsInstitutionAdmin,
    IsTeacher,
    IsStaffSelfOrAdmin,
)
from core.services import get_scoped_tenant_id
from core.notifications import (
    dispatch_notification,
    ping_gateway,
    fetch_gateway_balance,
    seed_default_templates,
    get_student_guardian_info,
)
from core.notifications_engine import (
    render_template_text,
    build_branded_email_html,
    build_erp_notification_context,
    build_sample_context_for_scope,
    normalize_template_locale,
    resolve_template_localized_content,
    NOTIFICATION_KEY_CATALOG,
)
from core.middleware import detect_device_type, detect_device_info, get_client_ip
from core.authentication import FlexibleJWTAuthentication
from core.cache_utils import get_or_set_cached_data, invalidate_tenant_cache

logger = logging.getLogger(__name__)
User = get_user_model()

# Re-export SavedMessageViewSet from templates module for backward compatibility
from .templates import SavedMessageViewSet


class NotificationPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = 'page_size'
    max_page_size = 100


class InAppNotificationViewSet(viewsets.ModelViewSet):
    serializer_class = InAppNotificationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = NotificationPagination

    def get_queryset(self):
        return InAppNotification.objects.filter(recipient=self.request.user).order_by('-created_at')

    @action(detail=False, methods=['get'], url_path='unread-count')
    def unread_count(self, request):
        qs = self.get_queryset().filter(is_read=False)
        count = qs.count()
        latest = qs.first()
        return Response({
            "unread_count": count,
            "latest_id": latest.id if latest else None,
            "latest_title": latest.title if latest else None,
            "latest_message": latest.message if latest else None,
            "latest_action_url": latest.action_url if latest else None,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='mark-read')
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
            notification.save(update_fields=['is_read', 'read_at'])
        return Response({
            "status": "success",
            "message": "Notification marked as read",
            "notification": InAppNotificationSerializer(notification).data
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        now = timezone.now()
        updated_count = self.get_queryset().filter(is_read=False).update(is_read=True, read_at=now)
        return Response({
            "status": "success",
            "message": f"All {updated_count} notifications marked as read",
            "updated_count": updated_count
        }, status=status.HTTP_200_OK)


class NotificationGatewayViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationGatewayConfigSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            return NotificationGatewayConfig.objects.none()
        return NotificationGatewayConfig.objects.filter(institution_id=tenant_id).order_by('gateway_type', 'provider_name')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise ValidationError({"error": "Institutional context is required to configure gateways."})
        inst = AcademicInstitution.objects.filter(id=tenant_id).first()
        if not inst:
            raise ValidationError({"error": "Institution not found."})
        serializer.save(institution=inst)

    @action(detail=True, methods=['post'], url_path='test-ping')
    def test_ping(self, request, pk=None):
        gateway = self.get_object()
        target = request.data.get('target_recipient') or request.data.get('phone_number') or request.data.get('email')
        result = ping_gateway(gateway, test_target=target)
        return Response(result, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='balance')
    def balance(self, request, pk=None):
        gateway = self.get_object()
        bal_res = fetch_gateway_balance(gateway)
        return Response(bal_res, status=status.HTTP_200_OK)


def _is_super_admin_user(user) -> bool:
    if not user or not getattr(user, 'is_authenticated', False):
        return False
    if getattr(user, 'is_superuser', False):
        return True
    role_code = str(getattr(getattr(user, 'role', None), 'code', '') or '').upper()
    user_type = str(getattr(user, 'user_type', '') or '').upper()
    return role_code == 'SUPER_ADMIN' or user_type == 'SUPER_ADMIN'


class NotificationTemplateViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationTemplateSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        global_q = Q(is_global_default=True) | Q(institution__isnull=True)
        if not tenant_id:
            return NotificationTemplate.objects.filter(global_q).order_by('-is_global_default', '-is_system_default', 'name')
        return NotificationTemplate.objects.filter(
            Q(institution_id=tenant_id) | global_q
        ).order_by('-is_global_default', '-is_system_default', 'name')

    def perform_create(self, serializer):
        is_global = bool(self.request.data.get('is_global_default', False))
        is_super = _is_super_admin_user(self.request.user)

        if is_global:
            if not is_super:
                raise PermissionDenied("Only Super Admins can create global default templates.")
            serializer.save(institution=None, is_global_default=True, is_system_default=True)
            return

        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise ValidationError({"error": "Institutional context is required."})
        inst = AcademicInstitution.objects.filter(id=tenant_id).first()
        if not inst:
            raise ValidationError({"error": "Institution not found."})
        serializer.save(institution=inst, is_global_default=False, is_system_default=False)

    def perform_update(self, serializer):
        instance = self.get_object()
        is_locked = bool(instance.is_global_default or instance.institution_id is None)
        is_super = _is_super_admin_user(self.request.user)
        if is_locked and not is_super:
            raise PermissionDenied("Global default templates are read-only for campus admins. Create your own institution template to customize.")
        requested_global = self.request.data.get('is_global_default', instance.is_global_default)
        if bool(requested_global) and not is_super:
            raise PermissionDenied("Only Super Admins can manage global default templates.")
        if bool(requested_global) and is_super:
            serializer.save(institution=None, is_global_default=True, is_system_default=True)
        else:
            tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
            target_inst = instance.institution or (AcademicInstitution.objects.filter(id=tenant_id).first() if tenant_id else None)
            serializer.save(institution=target_inst, is_global_default=False)

    def perform_destroy(self, instance):
        is_locked = bool(instance.is_global_default or instance.institution_id is None)
        if is_locked and not _is_super_admin_user(self.request.user):
            raise PermissionDenied("Global default templates cannot be deleted by campus admins.")
        instance.delete()

    @action(detail=False, methods=['post'], url_path='seed-defaults')
    def seed_defaults(self, request):
        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"error": "Tenant context required."}, status=status.HTTP_400_BAD_REQUEST)
        inst = AcademicInstitution.objects.filter(id=tenant_id).first()
        if not inst:
            return Response({"error": "Institution not found."}, status=status.HTTP_404_NOT_FOUND)

        count = seed_default_templates(inst)
        return Response({
            "status": "success",
            "message": f"Successfully seeded {count} default templates.",
            "templates": NotificationTemplateSerializer(self.get_queryset(), many=True).data
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='keys')
    def keys(self, request):
        return Response({"keys": NOTIFICATION_KEY_CATALOG}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='preview')
    def preview(self, request):
        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        inst = AcademicInstitution.objects.filter(id=tenant_id).first() if tenant_id else None

        serializer = TemplatePreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        context = build_sample_context_for_scope(
            inst,
            scope_id=data.get('scope_id', ''),
            student_id=data.get('student_id'),
            staff_id=data.get('staff_id'),
        )
        if isinstance(data.get('sample_context'), dict):
            context.update(data['sample_context'])

        raw_subject = data.get('subject', '')
        raw_body = data.get('body', '')
        overrides = data.get('channel_overrides') or {}

        rendered_subject = render_template_text(raw_subject, context)
        rendered_body = render_template_text(raw_body, context)

        channel_previews = {}
        for ch in ['IN_APP', 'SMS', 'WHATSAPP', 'EMAIL', 'TELEGRAM']:
            ov = overrides.get(ch) or overrides.get(ch.lower())
            ch_text = render_template_text(str(ov), context) if (ov and str(ov).strip()) else rendered_body
            preview_obj = {"subject": rendered_subject, "body": ch_text}
            if ch == 'EMAIL':
                preview_obj["html"] = build_branded_email_html(
                    institution=inst,
                    subject=rendered_subject,
                    body_text=ch_text,
                    action_url=context.get("action_url", ""),
                )
            channel_previews[ch] = preview_obj

        return Response({
            "rendered_subject": rendered_subject,
            "rendered_body": rendered_body,
            "channel_previews": channel_previews,
            "context_used": context,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='test-send-self')
    def test_send_self(self, request, pk=None):
        """
        Dispatches a self-test notification rendered from this template STRICTLY
        to the currently authenticated admin user ("To Me"). Never sends to
        students, guardians, or any other user.
        """
        template = self.get_object()
        inst = template.institution
        if not inst:
            tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
            inst = AcademicInstitution.objects.filter(id=tenant_id).first() if tenant_id else AcademicInstitution.objects.first()
        if not inst:
            return Response({"error": "No institution context available to send test notification."}, status=status.HTTP_400_BAD_REQUEST)
        admin_user = request.user
        admin_name = (
            getattr(admin_user, 'name', '') or
            admin_user.get_full_name() or
            getattr(admin_user, 'email', '') or
            getattr(admin_user, 'phone_number', '') or
            'Admin'
        )

        # Build sample preview context enriched with the authenticated admin identity
        context = build_sample_context_for_scope(inst, scope_id=template.scope_id or '')
        context.update({
            "sender_name": admin_name,
            "admin_name": admin_name,
            "recipient_name": admin_name,
            "recipient_email": getattr(admin_user, 'email', '') or '',
        })

        allowed_channels = {'IN_APP', 'SMS', 'WHATSAPP', 'EMAIL', 'TELEGRAM'}
        requested_channels = request.data.get('channels')
        if isinstance(requested_channels, list) and requested_channels:
            channels = [c for c in requested_channels if c in allowed_channels]
        else:
            default_ch = template.default_channels if isinstance(template.default_channels, list) else []
            channels = [c for c in default_ch if c in allowed_channels]
        if 'IN_APP' not in channels:
            channels.insert(0, 'IN_APP')

        admin_identifier = (
            getattr(admin_user, 'phone_number', None) or
            getattr(admin_user, 'email', None) or
            admin_name
        )

        requested_lang = normalize_template_locale(
            request.data.get('language') or request.headers.get('Accept-Language') or 'en'
        )
        localized_tpl = resolve_template_localized_content(template, language=requested_lang)
        base_subject = (localized_tpl["subject"] or localized_tpl["name"] or template.name or 'Template Preview').strip()
        test_subject = base_subject if base_subject.startswith('[TEST]') else f"[TEST] {base_subject}"

        dispatch_result = dispatch_notification(
            institution=inst,
            event_type=f"TEST_{template.event_type or 'TEMPLATE'}",
            recipient_user=admin_user,
            recipient_identifier=admin_identifier,
            dynamic_context=context,
            forced_channels=channels,
            custom_title=test_subject,
            custom_message=localized_tpl["body"] or template.body or '',
            action_url='/app-management/notifications?tab=templates',
            notification_type=template.notification_type or 'INFO',
            template_obj=template,
            channel_overrides=localized_tpl["channel_overrides"],
            language=requested_lang,
        )

        return Response({
            "status": "success",
            "message": f"Test notification sent directly to {admin_name}.",
            "recipient_name": admin_name,
            "recipient_id": str(admin_user.id),
            "language": requested_lang,
            "channels": channels,
            "results": dispatch_result.get("dispatched_channels", {}),
        }, status=status.HTTP_200_OK)


class NotificationTriggerRuleViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationTriggerRuleSerializer
    permission_classes = [IsAuthenticated]
    # Strict Registry of fully implemented, live production triggers exposed in Trigger Rules
    LIVE_TRIGGER_EVENT_TYPES = ("NEW_ADMISSION", "DAILY_REPORT_SAVED")

    def get_queryset(self):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            return NotificationTriggerRule.objects.none()
        return NotificationTriggerRule.objects.filter(
            institution_id=tenant_id,
            event_type__in=self.LIVE_TRIGGER_EVENT_TYPES,
        ).order_by('event_type')

    @action(detail=False, methods=['get'], url_path='matrix')
    def matrix(self, request):
        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"matrix": []}, status=status.HTTP_200_OK)

        inst = AcademicInstitution.objects.filter(id=tenant_id).first()
        if not inst:
            return Response({"matrix": []}, status=status.HTTP_200_OK)

        # Ensure live default templates exist & purge inactive placeholder rules
        seed_default_templates(inst)
        NotificationTriggerRule.objects.filter(institution=inst).exclude(
            event_type__in=self.LIVE_TRIGGER_EVENT_TYPES
        ).delete()

        default_channels_map = {
            "NEW_ADMISSION": ["IN_APP", "SMS", "EMAIL"],
            "DAILY_REPORT_SAVED": ["IN_APP", "WHATSAPP"],
        }

        matrix_list = []
        for event_key in self.LIVE_TRIGGER_EVENT_TYPES:
            default_tpl = NotificationTemplate.objects.filter(
                institution=inst,
                event_type=event_key,
            ).order_by('-is_system_default', 'created_at').first()

            rule, created = NotificationTriggerRule.objects.get_or_create(
                institution=inst,
                event_type=event_key,
                defaults={
                    "target_recipient_role": "GUARDIAN",
                    "channels": default_channels_map.get(event_key, ["IN_APP", "SMS"]),
                    "is_enabled": True,
                    "template": default_tpl,
                }
            )
            if not created and rule.template is None and default_tpl is not None:
                rule.template = default_tpl
                rule.save(update_fields=["template"])
            matrix_list.append(NotificationTriggerRuleSerializer(rule).data)

        return Response({"matrix": matrix_list}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='batch-update')
    def batch_update(self, request):
        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"error": "Tenant context required."}, status=status.HTTP_400_BAD_REQUEST)

        inst = AcademicInstitution.objects.filter(id=tenant_id).first()
        if not inst:
            return Response({"error": "Institution not found."}, status=status.HTTP_404_NOT_FOUND)

        rules_data = request.data.get('rules', [])
        updated_rules = []

        with transaction.atomic():
            for item in rules_data:
                event_type = item.get('event_type')
                if not event_type or event_type not in self.LIVE_TRIGGER_EVENT_TYPES:
                    continue
                channels = item.get('channels', ['IN_APP'])
                is_enabled = item.get('is_enabled', True)
                template_id = item.get('template')
                target_role = item.get('target_recipient_role')

                rule, _ = NotificationTriggerRule.objects.get_or_create(
                    institution=inst,
                    event_type=event_type
                )
                rule.channels = channels
                rule.is_enabled = is_enabled
                if target_role:
                    rule.target_recipient_role = target_role
                if template_id:
                    rule.template_id = template_id
                elif 'template' in item and not template_id:
                    rule.template = None
                rule.save()
                updated_rules.append(rule)

        return Response({
            "status": "success",
            "message": f"Updated {len(updated_rules)} trigger rules successfully.",
            "matrix": NotificationTriggerRuleSerializer(updated_rules, many=True).data
        }, status=status.HTTP_200_OK)


class NotificationDispatchLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationDispatchLogSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = NotificationPagination

    def get_queryset(self):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            return NotificationDispatchLog.objects.none()

        qs = NotificationDispatchLog.objects.filter(institution_id=tenant_id)
        
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(recipient_identifier__icontains=search) |
                Q(message_body__icontains=search) |
                Q(message_title__icontains=search)
            )

        channel = self.request.query_params.get('channel')
        if channel and channel != 'ALL':
            qs = qs.filter(channel=channel)

        status_param = self.request.query_params.get('status')
        if status_param and status_param != 'ALL':
            qs = qs.filter(status=status_param)

        event_type = self.request.query_params.get('event_type')
        if event_type and event_type != 'ALL':
            qs = qs.filter(event_type=event_type)

        return qs.order_by('-dispatched_at')

    @action(detail=False, methods=['get'], url_path='analytics')
    def analytics(self, request):
        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"total_dispatched": 0, "delivered": 0, "failed": 0, "simulated": 0}, status=status.HTTP_200_OK)

        qs = NotificationDispatchLog.objects.filter(institution_id=tenant_id)
        total = qs.count()
        delivered = qs.filter(status='DELIVERED').count()
        failed = qs.filter(status='FAILED').count()
        simulated = qs.filter(status='SIMULATED').count()
        queued = qs.filter(status='QUEUED').count()
        in_app_count = qs.filter(channel='IN_APP').count()
        sms_count = qs.filter(channel='SMS').count()
        wa_count = qs.filter(channel='WHATSAPP').count()
        email_count = qs.filter(channel='EMAIL').count()
        tg_count = qs.filter(channel='TELEGRAM').count()

        return Response({
            "total_dispatched": total,
            "delivered": delivered,
            "failed": failed,
            "simulated": simulated,
            "queued": queued,
            "channel_counts": {
                "IN_APP": in_app_count,
                "SMS": sms_count,
                "WHATSAPP": wa_count,
                "EMAIL": email_count,
                "TELEGRAM": tg_count,
            }
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='retry')
    def retry(self, request, pk=None):
        log_obj = self.get_object()
        institution = log_obj.institution

        res = dispatch_notification(
            institution=institution,
            event_type=log_obj.event_type or "MANUAL_RETRY",
            recipient_user=log_obj.recipient_user,
            recipient_identifier=log_obj.recipient_identifier,
            forced_channels=[log_obj.channel],
            custom_message=log_obj.message_body,
            custom_title=log_obj.message_title,
        )

        return Response({
            "status": "success",
            "message": f"Retry dispatched to {log_obj.recipient_identifier} via {log_obj.channel}",
            "result": res
        }, status=status.HTTP_200_OK)


def _resolve_broadcast_recipients(inst, audience, department_id=None, class_id=None, section_id=None, student_ids=None, staff_ids=None, extra_context=None, fallback_user=None):
    recipients = []
    extra = extra_context or {}

    if student_ids:
        stu_qs = Student.objects.filter(institution=inst, id__in=student_ids, is_deleted=False).select_related(
            'student_class', 'student_class__department', 'section', 'details', 'guardian_detail'
        )
        for stu in stu_qs:
            _, g_phone, g_user = get_student_guardian_info(stu)
            ctx = build_erp_notification_context(institution=inst, student=stu, extra_context=extra)
            recipients.append({"user": g_user, "phone": g_phone, "context": ctx})
    elif audience in ['ALL', 'STUDENTS', 'CLASS', 'SECTION']:
        student_qs = Student.objects.filter(institution=inst, is_deleted=False).select_related(
            'student_class', 'student_class__department', 'section', 'details', 'guardian_detail'
        )
        if department_id and str(department_id) not in ('', 'ALL'):
            student_qs = student_qs.filter(student_class__department_id=department_id)
        if class_id and str(class_id) not in ('', 'ALL'):
            student_qs = student_qs.filter(student_class_id=class_id)
        if section_id and str(section_id) not in ('', 'ALL'):
            student_qs = student_qs.filter(section_id=section_id)

        for stu in student_qs[:500]:
            _, g_phone, g_user = get_student_guardian_info(stu)
            ctx = build_erp_notification_context(institution=inst, student=stu, extra_context=extra)
            recipients.append({"user": g_user, "phone": g_phone, "context": ctx})

    if staff_ids:
        staff_qs = StaffProfile.objects.filter(institution=inst, id__in=staff_ids, is_active=True).select_related('user')
        for stf in staff_qs:
            u = stf.user
            ctx = build_erp_notification_context(institution=inst, staff=stf, extra_context=extra)
            recipients.append({
                "user": u,
                "phone": u.phone_number if u else stf.emergency_contact,
                "context": ctx,
            })
    elif audience in ['ALL', 'TEACHERS', 'STAFF']:
        staff_qs = StaffProfile.objects.filter(institution=inst, is_active=True).select_related('user')
        if audience == 'TEACHERS':
            staff_qs = staff_qs.filter(staff_type='TEACHING')
        elif audience == 'STAFF':
            staff_qs = staff_qs.filter(staff_type='SUPPORT')

        for stf in staff_qs[:500]:
            u = stf.user
            ctx = build_erp_notification_context(institution=inst, staff=stf, extra_context=extra)
            recipients.append({
                "user": u,
                "phone": u.phone_number if u else stf.emergency_contact,
                "context": ctx,
            })

    if (audience == 'ALL' or not recipients) and fallback_user and getattr(fallback_user, 'is_authenticated', False):
        if not any(r.get('user') and r['user'].id == fallback_user.id for r in recipients):
            recipients.append({
                "user": fallback_user,
                "phone": getattr(fallback_user, 'phone_number', None),
                "context": build_erp_notification_context(
                    institution=inst,
                    extra_context={"staff_name": fallback_user.get_full_name() or fallback_user.email or "Admin", **extra},
                ),
            })
    return recipients


class QuickNotificationViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=['post'], url_path='send')
    def send(self, request):
        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"error": "Institutional context is required."}, status=status.HTTP_400_BAD_REQUEST)

        inst = AcademicInstitution.objects.filter(id=tenant_id).first()
        if not inst:
            return Response({"error": "Institution not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = QuickNotificationSendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        tpl = None
        if data.get('template_id'):
            tpl = NotificationTemplate.objects.filter(institution=inst, id=data['template_id']).first()
        elif data.get('scope_id'):
            tpl = NotificationTemplate.objects.filter(institution=inst, scope_id=data['scope_id']).first()

        raw_subject = data.get('subject') or (tpl.subject if tpl else f"Notice from {inst.name}")
        raw_body = data.get('body') or (tpl.body if tpl else "")
        if not raw_body.strip():
            return Response({"error": "Message body or valid template is required."}, status=status.HTTP_400_BAD_REQUEST)

        overrides = data.get('channel_overrides') or (tpl.channel_overrides if tpl else {})
        extra_ctx = {
            "sender_name": request.user.get_full_name() or getattr(request.user, 'name', '') or request.user.email or "Admin",
            **(data.get('extra_context') or {}),
        }

        recipients = _resolve_broadcast_recipients(
            inst,
            audience='CUSTOM',
            student_ids=data.get('student_ids') or [],
            staff_ids=data.get('staff_ids') or [],
            extra_context=extra_ctx,
            fallback_user=None,
        )
        for cr in data.get('custom_recipients') or []:
            ctx = build_erp_notification_context(institution=inst, extra_context={**extra_ctx, **cr})
            recipients.append({
                "user": None,
                "phone": cr.get("phone") or cr.get("guardian_phone") or cr.get("recipient_identifier"),
                "context": ctx,
            })

        # Handle Dry-Run Live Previews for QuickNotificationModal
        if data.get('dry_run'):
            previews = []
            for idx, r in enumerate(recipients[:25]):
                ctx = r["context"]
                previews.append({
                    "index": idx,
                    "recipient_name": ctx.get("student_name") or ctx.get("staff_name") or ctx.get("guardian_name") or "Recipient",
                    "recipient_identifier": r.get("phone") or ctx.get("guardian_email") or "--",
                    "rendered_subject": render_template_text(raw_subject, ctx),
                    "rendered_body": render_template_text(raw_body, ctx),
                })
            return Response({
                "status": "preview",
                "total_recipients": len(recipients),
                "previews": previews,
            }, status=status.HTTP_200_OK)

        # Scheduled future dispatch support
        sched_for = data.get('scheduled_for')
        if sched_for and sched_for > timezone.now():
            job = ScheduledNotificationJob.objects.create(
                institution=inst,
                created_by=request.user,
                template=tpl,
                scope_id=data.get('scope_id', ''),
                event_type=data.get('event_type') or (tpl.event_type if tpl else 'GENERAL_BROADCAST'),
                target_audience='CUSTOM',
                audience_filters={
                    "student_ids": data.get('student_ids') or [],
                    "staff_ids": data.get('staff_ids') or [],
                    "extra_context": extra_ctx,
                    "channel_overrides": overrides,
                },
                channels=data['channels'],
                title=raw_subject,
                message=raw_body,
                action_url=data.get('action_url', ''),
                notification_type=data.get('notification_type', 'INFO'),
                scheduled_for=sched_for,
                status='PENDING',
                total_recipients=len(recipients),
            )
            return Response({
                "status": "scheduled",
                "message": f"Scheduled dispatch for {len(recipients)} recipients at {sched_for.isoformat()}.",
                "job": ScheduledNotificationJobSerializer(job).data,
            }, status=status.HTTP_201_CREATED)

        dispatched_count = 0
        for r in recipients:
            dispatch_notification(
                institution=inst,
                event_type=data.get('event_type') or (tpl.event_type if tpl else 'GENERAL_BROADCAST'),
                recipient_user=r.get('user'),
                recipient_identifier=r.get('phone'),
                dynamic_context=r['context'],
                forced_channels=data['channels'],
                custom_message=raw_body,
                custom_title=raw_subject,
                action_url=data.get('action_url', ''),
                notification_type=data.get('notification_type', 'INFO'),
                template_obj=tpl,
                channel_overrides=overrides,
            )
            dispatched_count += 1

        return Response({
            "status": "success",
            "message": f"Quick notification dispatched to {dispatched_count} recipient{'s' if dispatched_count != 1 else ''}.",
            "dispatched_count": dispatched_count,
            "channels": data['channels'],
        }, status=status.HTTP_200_OK)


class ScheduledNotificationJobViewSet(viewsets.ModelViewSet):
    serializer_class = ScheduledNotificationJobSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            return ScheduledNotificationJob.objects.none()
        return ScheduledNotificationJob.objects.filter(institution_id=tenant_id).order_by('-scheduled_for')

    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel(self, request, pk=None):
        job = self.get_object()
        if job.status != 'PENDING':
            return Response({"error": "Only pending jobs can be cancelled."}, status=status.HTTP_400_BAD_REQUEST)
        job.status = 'CANCELLED'
        job.save(update_fields=['status', 'updated_at'])
        return Response(ScheduledNotificationJobSerializer(job).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='execute-now')
    def execute_now(self, request, pk=None):
        job = self.get_object()
        if job.status != 'PENDING':
            return Response({"error": "Job is not pending execution."}, status=status.HTTP_400_BAD_REQUEST)

        job.status = 'PROCESSING'
        job.save(update_fields=['status'])

        filters = job.audience_filters or {}
        recipients = _resolve_broadcast_recipients(
            job.institution,
            audience=job.target_audience,
            department_id=filters.get('department_id'),
            class_id=filters.get('class_id'),
            section_id=filters.get('section_id'),
            student_ids=filters.get('student_ids'),
            staff_ids=filters.get('staff_ids'),
            extra_context=filters.get('extra_context') or {},
            fallback_user=job.created_by,
        )
        sent = 0
        for r in recipients:
            dispatch_notification(
                institution=job.institution,
                event_type=job.event_type or 'GENERAL_BROADCAST',
                recipient_user=r.get('user'),
                recipient_identifier=r.get('phone'),
                dynamic_context=r['context'],
                forced_channels=job.channels or ['IN_APP'],
                custom_message=job.message,
                custom_title=job.title,
                action_url=job.action_url,
                notification_type=job.notification_type or 'INFO',
                template_obj=job.template,
                channel_overrides=filters.get('channel_overrides'),
            )
            sent += 1

        job.status = 'COMPLETED'
        job.dispatched_count = sent
        job.total_recipients = len(recipients)
        job.executed_at = timezone.now()
        job.save(update_fields=['status', 'dispatched_count', 'total_recipients', 'executed_at', 'updated_at'])
        return Response(ScheduledNotificationJobSerializer(job).data, status=status.HTTP_200_OK)


class ManualBroadcastViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=['post'], url_path='send')
    def send(self, request):
        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"error": "Institutional context is required."}, status=status.HTTP_400_BAD_REQUEST)

        inst = AcademicInstitution.objects.filter(id=tenant_id).first()
        if not inst:
            return Response({"error": "Institution not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = ManualBroadcastSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        tpl = None
        if data.get('template_id'):
            tpl = NotificationTemplate.objects.filter(institution=inst, id=data['template_id']).first()

        extra_ctx = {
            "message": data['message'],
            "sender_name": getattr(request.user, 'name', None) or request.user.get_full_name() or request.user.email or "Admin",
            **(data.get('extra_context') or {}),
        }

        recipients = _resolve_broadcast_recipients(
            inst,
            audience=data['target_audience'],
            department_id=data.get('department_id'),
            class_id=data.get('class_id'),
            section_id=data.get('section_id'),
            student_ids=data.get('student_ids'),
            staff_ids=data.get('staff_ids'),
            extra_context=extra_ctx,
            fallback_user=request.user,
        )

        title = data.get('title') or (tpl.subject if tpl else 'Institutional Announcement')
        message = data['message']
        channels = data['channels']
        notification_type = data.get('notification_type', 'INFO')
        action_url = data.get('action_url', '')
        overrides = data.get('channel_overrides') or (tpl.channel_overrides if tpl else {})

        sched_for = data.get('scheduled_for')
        if sched_for and sched_for > timezone.now():
            job = ScheduledNotificationJob.objects.create(
                institution=inst,
                created_by=request.user,
                template=tpl,
                scope_id=data.get('scope_id', 'general_broadcast'),
                event_type="GENERAL_BROADCAST",
                target_audience=data['target_audience'],
                audience_filters={
                    "department_id": data.get('department_id'),
                    "class_id": data.get('class_id'),
                    "section_id": data.get('section_id'),
                    "student_ids": data.get('student_ids') or [],
                    "staff_ids": data.get('staff_ids') or [],
                    "extra_context": extra_ctx,
                    "channel_overrides": overrides,
                },
                channels=channels,
                title=title,
                message=message,
                action_url=action_url,
                notification_type=notification_type,
                scheduled_for=sched_for,
                status='PENDING',
                total_recipients=len(recipients),
            )
            return Response({
                "status": "scheduled",
                "message": f"Broadcast scheduled for {len(recipients)} recipients.",
                "dispatched_count": 0,
                "scheduled_job": ScheduledNotificationJobSerializer(job).data,
                "channels": channels,
            }, status=status.HTTP_201_CREATED)

        dispatched_count = 0
        for r in recipients:
            dispatch_notification(
                institution=inst,
                event_type="GENERAL_BROADCAST",
                recipient_user=r.get('user'),
                recipient_identifier=r.get('phone'),
                dynamic_context=r.get('context', {}),
                forced_channels=channels,
                custom_message=message,
                custom_title=title,
                action_url=action_url,
                notification_type=notification_type,
                template_obj=tpl,
                channel_overrides=overrides,
            )
            dispatched_count += 1

        return Response({
            "status": "success",
            "message": f"Broadcast dispatched to {dispatched_count} recipient{'s' if dispatched_count != 1 else ''}.",
            "dispatched_count": dispatched_count,
            "channels": channels
        }, status=status.HTTP_200_OK)
