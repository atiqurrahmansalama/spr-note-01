"""
Academy Announcements Domain API
================================
Provides full CRUD, pinning, archiving, publishing, summary telemetry,
audience-scoped visibility, and optional in-app notification dispatch
for InstitutionalCommunication records.
"""
import logging
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated, SAFE_METHODS
from rest_framework.response import Response

from core.models import (
    AcademicInstitution,
    InstitutionalCommunication,
    StaffProfile,
    Student,
)
from core.permissions import HasSectionAccess
from core.services import get_scoped_tenant_id, resolve_request_institution

logger = logging.getLogger(__name__)

MANAGEMENT_USER_TYPES = {'SUPER_ADMIN', 'ADMIN', 'DIRECTOR', 'HEADMASTER', 'PRINCIPAL'}


def _is_announcement_manager(user) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    user_type = (getattr(user, 'user_type', None) or '').upper()
    role_code = (getattr(getattr(user, 'role', None), 'code', None) or '').upper()
    if user_type in MANAGEMENT_USER_TYPES or role_code in MANAGEMENT_USER_TYPES:
        return True
    return getattr(user, 'is_staff', False) and user_type in {'TEACHER', 'STAFF'}


def _dispatch_announcement_notifications(instance: InstitutionalCommunication, actor) -> int:
    """Dispatches in-app notifications for a published announcement to matching recipients."""
    if not instance.is_published or instance.is_archived:
        return 0

    try:
        from core.notifications import dispatch_notification, get_student_guardian_info
    except Exception as err:
        logger.warning(f"[AcademyAnnouncement] Notification engine unavailable: {err}")
        return 0

    inst = instance.institution
    audience = instance.audience
    recipient_users = {}

    if audience in ('ALL', 'STUDENTS'):
        student_qs = Student.objects.filter(institution=inst, is_deleted=False).select_related('student_class')
        if instance.target_class_id:
            student_qs = student_qs.filter(student_class_id=instance.target_class_id)
        for stu in student_qs[:400]:
            try:
                _, _, g_user = get_student_guardian_info(stu)
                if g_user and g_user.id not in recipient_users:
                    recipient_users[g_user.id] = g_user
            except Exception:
                continue

    if audience in ('ALL', 'TEACHERS', 'STAFF', 'ADMINS'):
        staff_qs = StaffProfile.objects.filter(institution=inst, is_active=True, is_deleted=False).select_related('user')
        if audience == 'TEACHERS':
            staff_qs = staff_qs.filter(staff_type='TEACHING')
        elif audience == 'ADMINS':
            staff_qs = staff_qs.filter(user__user_type__in=list(MANAGEMENT_USER_TYPES))

        for stf in staff_qs[:400]:
            if stf.user and stf.user.id not in recipient_users:
                recipient_users[stf.user.id] = stf.user

    if actor and getattr(actor, 'is_authenticated', False) and actor.id not in recipient_users:
        recipient_users[actor.id] = actor

    notif_type = 'WARNING' if instance.priority == 'URGENT' else 'INFO'
    sent_count = 0
    for u in recipient_users.values():
        try:
            dispatch_notification(
                institution=inst,
                event_type='GENERAL_BROADCAST',
                recipient_user=u,
                recipient_identifier=getattr(u, 'phone_number', None),
                dynamic_context={
                    'institution_name': inst.name,
                    'message': instance.body,
                    'sender_name': getattr(actor, 'name', None) or getattr(actor, 'phone_number', ''),
                },
                forced_channels=['IN_APP'],
                custom_message=instance.body,
                custom_title=instance.title,
                action_url='/announcements',
                notification_type=notif_type,
            )
            sent_count += 1
        except Exception as err:
            logger.warning(f"[AcademyAnnouncement] Dispatch failed for user {getattr(u, 'id', None)}: {err}")
    return sent_count


class AcademyAnnouncementSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_role = serializers.SerializerMethodField()
    target_class_name = serializers.SerializerMethodField()
    audience_label = serializers.CharField(source='get_audience_display', read_only=True)
    category_label = serializers.CharField(source='get_category_display', read_only=True)
    priority_label = serializers.CharField(source='get_priority_display', read_only=True)
    is_expired = serializers.SerializerMethodField()

    class Meta:
        model = InstitutionalCommunication
        fields = [
            'id',
            'institution',
            'title',
            'body',
            'category',
            'category_label',
            'priority',
            'priority_label',
            'audience',
            'audience_label',
            'target_class',
            'target_class_name',
            'is_pinned',
            'is_published',
            'is_archived',
            'notify_in_app',
            'expires_at',
            'is_expired',
            'sender',
            'sender_name',
            'sender_role',
            'attachments',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'institution', 'sender', 'created_at', 'updated_at']

    def get_sender_name(self, obj):
        if not obj.sender:
            return 'Academy Administration'
        return obj.sender.name or f"{obj.sender.first_name or ''} {obj.sender.last_name or ''}".strip() or obj.sender.phone_number or 'Staff Member'

    def get_sender_role(self, obj):
        if not obj.sender:
            return ''
        role = getattr(obj.sender, 'role', None)
        if role and getattr(role, 'name', None):
            return role.name
        return getattr(obj.sender, 'user_type', '') or ''

    def get_target_class_name(self, obj):
        return obj.target_class.name if obj.target_class else ''

    def get_is_expired(self, obj):
        if not obj.expires_at:
            return False
        return obj.expires_at < timezone.now()


class AcademyAnnouncementViewSet(viewsets.ModelViewSet):
    """
    RESTful API for Academy Announcements & Official Circulars.
    Strictly tenant-isolated via active institutional scope.
    """
    queryset = InstitutionalCommunication.objects.select_related(
        'institution', 'sender', 'sender__role', 'target_class'
    ).order_by('-is_pinned', '-created_at')
    serializer_class = AcademyAnnouncementSerializer
    permission_classes = [IsAuthenticated, HasSectionAccess]
    required_section_key = 'app_announcements'

    def _get_base_tenant_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        qs = InstitutionalCommunication.objects.select_related(
            'institution', 'sender', 'sender__role', 'target_class'
        )
        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if not tenant_id and hasattr(user, 'staff_profile') and user.staff_profile:
            tenant_id = user.staff_profile.institution_id

        if tenant_id:
            qs = qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or (getattr(user, 'user_type', '') or '').upper() == 'SUPER_ADMIN'):
            return self.queryset.none()

        return qs

    def get_queryset(self):
        user = self.request.user
        qs = self._get_base_tenant_queryset()
        if not qs.exists() and not (user and user.is_authenticated):
            return qs

        is_admin = (
            user.is_superuser
            or (getattr(user, 'user_type', '') or '').upper() in MANAGEMENT_USER_TYPES
        )

        # Non-admin members only see published notices intended for their role (or notices they authored)
        if not is_admin:
            user_type = (getattr(user, 'user_type', '') or '').upper()
            allowed_audiences = ['ALL']
            if user_type == 'TEACHER':
                allowed_audiences.extend(['TEACHERS', 'STAFF'])
            elif user_type in ('STAFF', 'ACCOUNTANT'):
                allowed_audiences.append('STAFF')
            elif user_type in ('GUARDIAN', 'STUDENT'):
                allowed_audiences.append('STUDENTS')

            qs = qs.filter(Q(is_published=True, audience__in=allowed_audiences) | Q(sender=user))

        # Status filtering
        status_param = (self.request.query_params.get('status') or 'ACTIVE').upper()
        if self.action in ('retrieve', 'toggle_pin', 'toggle_archive', 'toggle_publish', 'partial_update', 'update', 'destroy'):
            pass
        elif status_param == 'ARCHIVED':
            qs = qs.filter(is_archived=True)
        elif status_param == 'DRAFT':
            qs = qs.filter(is_published=False, is_archived=False)
        elif status_param == 'PINNED':
            qs = qs.filter(is_pinned=True, is_archived=False, is_published=True)
        elif status_param == 'ALL':
            pass
        else:
            # Default: ACTIVE (non-archived, published for non-admins or published for active feed)
            qs = qs.filter(is_archived=False, is_published=True)

        # Category, priority, audience filters
        category_param = (self.request.query_params.get('category') or '').upper()
        if category_param and category_param != 'ALL':
            qs = qs.filter(category=category_param)

        priority_param = (self.request.query_params.get('priority') or '').upper()
        if priority_param and priority_param != 'ALL':
            qs = qs.filter(priority=priority_param)

        audience_param = (self.request.query_params.get('audience') or '').upper()
        if audience_param and audience_param != 'ALL':
            qs = qs.filter(audience=audience_param)

        # Search query
        search_param = (self.request.query_params.get('search') or '').strip()
        if search_param:
            qs = qs.filter(
                Q(title__icontains=search_param)
                | Q(body__icontains=search_param)
                | Q(sender__name__icontains=search_param)
            )

        return qs.order_by('-is_pinned', '-created_at')

    def _ensure_can_write(self, obj=None):
        user = self.request.user
        if obj is not None and obj.sender_id == user.id:
            return
        if not _is_announcement_manager(user):
            raise PermissionDenied("Only authorized academy staff or administrators can publish or modify announcements.")

    def perform_create(self, serializer):
        self._ensure_can_write()
        inst = resolve_request_institution(self.request, self.request.user)
        if not inst:
            raise ValidationError({"institution": "Active academy context is required to create an announcement."})
        instance = serializer.save(institution=inst, sender=self.request.user)
        if instance.notify_in_app and instance.is_published:
            _dispatch_announcement_notifications(instance, self.request.user)

    def perform_update(self, serializer):
        instance = self.get_object()
        self._ensure_can_write(instance)
        was_published = instance.is_published
        updated = serializer.save()
        if updated.notify_in_app and updated.is_published and not was_published:
            _dispatch_announcement_notifications(updated, self.request.user)

    def perform_destroy(self, instance):
        self._ensure_can_write(instance)
        instance.delete()

    @action(detail=True, methods=['post'], url_path='toggle-pin')
    def toggle_pin(self, request, pk=None):
        instance = self.get_object()
        self._ensure_can_write(instance)
        instance.is_pinned = not instance.is_pinned
        instance.save(update_fields=['is_pinned', 'updated_at'])
        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='toggle-archive')
    def toggle_archive(self, request, pk=None):
        instance = self.get_object()
        self._ensure_can_write(instance)
        instance.is_archived = not instance.is_archived
        if instance.is_archived and instance.is_pinned:
            instance.is_pinned = False
            instance.save(update_fields=['is_archived', 'is_pinned', 'updated_at'])
        else:
            instance.save(update_fields=['is_archived', 'updated_at'])
        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='toggle-publish')
    def toggle_publish(self, request, pk=None):
        instance = self.get_object()
        self._ensure_can_write(instance)
        instance.is_published = not instance.is_published
        instance.save(update_fields=['is_published', 'updated_at'])
        if instance.is_published and instance.notify_in_app:
            _dispatch_announcement_notifications(instance, request.user)
        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        base_qs = self._get_base_tenant_queryset()
        user = request.user
        is_admin = (
            user.is_superuser
            or (getattr(user, 'user_type', '') or '').upper() in MANAGEMENT_USER_TYPES
        )
        if not is_admin:
            user_type = (getattr(user, 'user_type', '') or '').upper()
            allowed_audiences = ['ALL']
            if user_type == 'TEACHER':
                allowed_audiences.extend(['TEACHERS', 'STAFF'])
            elif user_type in ('STAFF', 'ACCOUNTANT'):
                allowed_audiences.append('STAFF')
            elif user_type in ('GUARDIAN', 'STUDENT'):
                allowed_audiences.append('STUDENTS')
            base_qs = base_qs.filter(Q(is_published=True, audience__in=allowed_audiences) | Q(sender=user))

        active_qs = base_qs.filter(is_archived=False, is_published=True)
        return Response({
            'active_count': active_qs.count(),
            'pinned_count': active_qs.filter(is_pinned=True).count(),
            'urgent_count': active_qs.filter(priority='URGENT').count(),
            'draft_count': base_qs.filter(is_archived=False, is_published=False).count() if is_admin else base_qs.filter(sender=user, is_archived=False, is_published=False).count(),
            'archived_count': base_qs.filter(is_archived=True).count(),
        }, status=status.HTTP_200_OK)
