"""
Academy Announcements Domain API
================================
Provides full CRUD, pinning, archiving, publishing, summary telemetry,
audience-scoped visibility, and optional in-app notification dispatch
for InstitutionalCommunication records.
"""
import logging
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.models import (
    AcademicDepartment,
    ClassSection,
    InstitutionalCommunication,
    StaffProfile,
    Student,
    StudentClass,
    UserRole,
)
from core.permissions import HasSectionAccess
from core.services import get_scoped_tenant_id, resolve_request_institution

logger = logging.getLogger(__name__)
User = get_user_model()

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


def _collect_student_recipient_users(student_qs, recipient_users, get_student_guardian_info):
    for stu in student_qs[:400]:
        if getattr(stu, 'user', None) and stu.user_id not in recipient_users:
            recipient_users[stu.user_id] = stu.user
        try:
            _, _, g_user = get_student_guardian_info(stu)
            if g_user and g_user.id not in recipient_users:
                recipient_users[g_user.id] = g_user
        except Exception:
            continue


def _build_dynamic_audience_groups(tenant_id):
    """Derives active member audience groups dynamically from the tenant's live roster and roles."""
    groups = []
    seen = set()

    def _add(value, label, i18n_key, badge_class='theme-bg-app theme-text-primary'):
        key = str(value).upper()
        if key in seen:
            return
        seen.add(key)
        groups.append({
            'value': key,
            'label': label,
            'i18n_key': i18n_key,
            'badge_class': badge_class,
        })

    if tenant_id:
        staff_types = {
            str(st or '').upper()
            for st in StaffProfile.objects.filter(
                institution_id=tenant_id, is_deleted=False, is_active=True
            ).values_list('staff_type', flat=True)
            if st
        }
        has_any_staff = StaffProfile.objects.filter(
            institution_id=tenant_id, is_deleted=False, is_active=True
        ).exists()
        user_types = {
            str(ut or '').upper()
            for ut in User.objects.filter(
                Q(institution_id=tenant_id) | Q(staff_profile__institution_id=tenant_id),
                is_active=True,
            ).values_list('user_type', flat=True)
            if ut
        }
        has_students = Student.objects.filter(institution_id=tenant_id, is_deleted=False).exists()

        if 'TEACHING' in staff_types or 'TEACHER' in user_types:
            _add('TEACHERS', 'Teaching Faculty Only', 'audienceTeachers', 'bg-[var(--accent-main)]/10 text-[var(--accent-main)]')
        if has_any_staff or 'STAFF' in user_types:
            _add('STAFF', 'All Staff & Faculty', 'audienceStaff', 'bg-sky-500/10 text-sky-600 dark:text-sky-400')
        if has_students or 'STUDENT' in user_types or 'GUARDIAN' in user_types:
            _add('STUDENTS', 'Students & Guardians', 'audienceStudents', 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400')
        if user_types & MANAGEMENT_USER_TYPES:
            _add('ADMINS', 'Administrative Leadership', 'audienceAdmins', 'bg-purple-500/10 text-purple-600 dark:text-purple-400')

    # Include any active non-superadmin UserRoles dynamically configured in the database
    for role in UserRole.objects.exclude(code__iexact='SUPER_ADMIN').order_by('hierarchy_level', 'name'):
        code_upper = str(role.code or '').upper()
        if code_upper and code_upper not in seen:
            _add(code_upper, role.name, '', 'bg-purple-500/10 text-purple-600 dark:text-purple-400')

    return groups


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
    target_category = (getattr(instance, 'target_category', None) or 'ALL').upper()
    audience = instance.audience
    recipient_users = {}

    if target_category == 'ROLE' and instance.target_role_id:
        role_code = (getattr(instance.target_role, 'code', None) or '').upper()
        user_qs = User.objects.filter(
            Q(institution=inst) | Q(staff_profile__institution=inst),
            is_active=True,
        ).filter(
            Q(role_id=instance.target_role_id)
            | (Q(user_type__iexact=role_code) if role_code else Q(pk__isnull=True))
        ).distinct()
        for u in user_qs[:400]:
            if u.id not in recipient_users:
                recipient_users[u.id] = u

    elif target_category == 'DEPARTMENT' and instance.target_department_id:
        student_qs = Student.objects.filter(
            institution=inst,
            is_deleted=False,
            student_class__department_id=instance.target_department_id,
        ).select_related('student_class', 'user')
        _collect_student_recipient_users(student_qs, recipient_users, get_student_guardian_info)

        staff_qs = StaffProfile.objects.filter(
            institution=inst,
            is_active=True,
            is_deleted=False,
            department_id=instance.target_department_id,
        ).select_related('user')
        for stf in staff_qs[:400]:
            if stf.user and stf.user.id not in recipient_users:
                recipient_users[stf.user.id] = stf.user

    elif target_category == 'SECTION' and instance.target_section_id:
        student_qs = Student.objects.filter(
            institution=inst,
            is_deleted=False,
            section_id=instance.target_section_id,
        ).select_related('student_class', 'user')
        _collect_student_recipient_users(student_qs, recipient_users, get_student_guardian_info)

    elif target_category == 'CLASS' or (target_category == 'ALL' and instance.target_class_id):
        student_qs = Student.objects.filter(
            institution=inst,
            is_deleted=False,
        ).select_related('student_class', 'user')
        if instance.target_class_id:
            student_qs = student_qs.filter(student_class_id=instance.target_class_id)
        _collect_student_recipient_users(student_qs, recipient_users, get_student_guardian_info)

    else:
        if audience in ('ALL', 'STUDENTS'):
            student_qs = Student.objects.filter(institution=inst, is_deleted=False).select_related('student_class', 'user')
            if instance.target_class_id:
                student_qs = student_qs.filter(student_class_id=instance.target_class_id)
            _collect_student_recipient_users(student_qs, recipient_users, get_student_guardian_info)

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


def _auto_publish_due_scheduled(tenant_id=None) -> None:
    """Promotes scheduled announcements whose publish timestamp has elapsed."""
    now = timezone.now()
    due_qs = InstitutionalCommunication.objects.filter(
        is_archived=False,
        is_published=False,
        scheduled_publish_at__isnull=False,
        scheduled_publish_at__lte=now,
    ).select_related('institution', 'sender', 'target_role')
    if tenant_id:
        due_qs = due_qs.filter(institution_id=tenant_id)

    for item in due_qs[:50]:
        item.is_published = True
        item.save(update_fields=['is_published', 'updated_at'])
        if item.notify_in_app:
            _dispatch_announcement_notifications(item, item.sender)


class AcademyAnnouncementSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_role = serializers.SerializerMethodField()
    target_role_name = serializers.SerializerMethodField()
    target_department_name = serializers.SerializerMethodField()
    target_class_name = serializers.SerializerMethodField()
    target_section_name = serializers.SerializerMethodField()
    audience_label = serializers.SerializerMethodField()
    target_category_label = serializers.SerializerMethodField()
    category_label = serializers.CharField(source='get_category_display', read_only=True)
    priority_label = serializers.CharField(source='get_priority_display', read_only=True)
    is_expired = serializers.SerializerMethodField()
    is_scheduled = serializers.SerializerMethodField()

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
            'target_category',
            'target_category_label',
            'audience',
            'audience_label',
            'target_role',
            'target_role_name',
            'target_department',
            'target_department_name',
            'target_class',
            'target_class_name',
            'target_section',
            'target_section_name',
            'is_pinned',
            'is_published',
            'is_archived',
            'notify_in_app',
            'scheduled_publish_at',
            'is_scheduled',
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

    def validate(self, attrs):
        target_cat = (
            attrs.get('target_category')
            or getattr(self.instance, 'target_category', None)
            or 'ALL'
        ).upper()
        attrs['target_category'] = target_cat

        # Clear unrelated target pointers so switching categories never leaves stale targets
        if target_cat == 'ALL':
            attrs['audience'] = 'ALL'
            attrs['target_role'] = None
            attrs['target_department'] = None
            attrs['target_class'] = None
            attrs['target_section'] = None
        elif target_cat == 'AUDIENCE':
            attrs['target_role'] = None
            attrs['target_department'] = None
            attrs['target_class'] = None
            attrs['target_section'] = None
        elif target_cat == 'ROLE':
            attrs['audience'] = 'ALL'
            attrs['target_department'] = None
            attrs['target_class'] = None
            attrs['target_section'] = None
        elif target_cat == 'DEPARTMENT':
            attrs['audience'] = 'ALL'
            attrs['target_role'] = None
            attrs['target_class'] = None
            attrs['target_section'] = None
        elif target_cat == 'CLASS':
            attrs['audience'] = 'STUDENTS'
            attrs['target_role'] = None
            attrs['target_department'] = None
            attrs['target_section'] = None
        elif target_cat == 'SECTION':
            attrs['audience'] = 'STUDENTS'
            attrs['target_role'] = None
            attrs['target_department'] = None
            attrs['target_class'] = None

        is_published = attrs.get(
            'is_published',
            getattr(self.instance, 'is_published', True)
        )
        if is_published:
            attrs['scheduled_publish_at'] = None
        else:
            sched = attrs.get('scheduled_publish_at', getattr(self.instance, 'scheduled_publish_at', None))
            if sched and sched <= timezone.now():
                attrs['is_published'] = True
                attrs['scheduled_publish_at'] = None

        return attrs

    def get_audience_label(self, obj):
        code = (getattr(obj, 'audience', None) or 'ALL').upper()
        defaults = {
            'ALL': 'All Members',
            'TEACHERS': 'Teaching Faculty Only',
            'STAFF': 'All Staff & Faculty',
            'STUDENTS': 'Students & Guardians',
            'ADMINS': 'Administrative Leadership',
        }
        if code in defaults:
            return defaults[code]
        role = UserRole.objects.filter(code__iexact=code).first()
        return role.name if role else code

    def get_target_category_label(self, obj):
        cat = (getattr(obj, 'target_category', None) or 'ALL').upper()
        labels = {
            'ALL': 'All Campus',
            'AUDIENCE': 'Member Group',
            'ROLE': 'Role',
            'DEPARTMENT': 'Department',
            'CLASS': 'Class',
            'SECTION': 'Section',
        }
        return labels.get(cat, cat)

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

    def get_target_role_name(self, obj):
        return obj.target_role.name if obj.target_role else ''

    def get_target_department_name(self, obj):
        return obj.target_department.name if obj.target_department else ''

    def get_target_class_name(self, obj):
        return obj.target_class.name if obj.target_class else ''

    def get_target_section_name(self, obj):
        if not obj.target_section:
            return ''
        cls_name = obj.target_section.student_class.name if obj.target_section.student_class else ''
        return f"{cls_name} — {obj.target_section.section_name}".strip(' —') if cls_name else obj.target_section.section_name

    def get_is_expired(self, obj):
        if not obj.expires_at:
            return False
        return obj.expires_at < timezone.now()

    def get_is_scheduled(self, obj):
        return bool(not obj.is_published and not obj.is_archived and obj.scheduled_publish_at)


class AcademyAnnouncementViewSet(viewsets.ModelViewSet):
    """
    RESTful API for Academy Announcements & Official Circulars.
    Strictly tenant-isolated via active institutional scope.
    """
    queryset = InstitutionalCommunication.objects.select_related(
        'institution',
        'sender',
        'sender__role',
        'target_role',
        'target_department',
        'target_class',
        'target_section',
        'target_section__student_class',
    ).order_by('-is_pinned', '-created_at')
    serializer_class = AcademyAnnouncementSerializer
    permission_classes = [IsAuthenticated, HasSectionAccess]
    required_section_key = 'app_announcements'

    def _get_tenant_id(self):
        user = self.request.user
        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if not tenant_id and hasattr(user, 'staff_profile') and user.staff_profile:
            tenant_id = user.staff_profile.institution_id
        return tenant_id

    def _get_base_tenant_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        qs = InstitutionalCommunication.objects.select_related(
            'institution',
            'sender',
            'sender__role',
            'target_role',
            'target_department',
            'target_class',
            'target_section',
            'target_section__student_class',
        )
        tenant_id = self._get_tenant_id()

        if tenant_id:
            qs = qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or (getattr(user, 'user_type', '') or '').upper() == 'SUPER_ADMIN'):
            return self.queryset.none()

        return qs

    def _apply_member_visibility_scope(self, qs):
        user = self.request.user
        is_admin = (
            user.is_superuser
            or (getattr(user, 'user_type', '') or '').upper() in MANAGEMENT_USER_TYPES
        )
        if is_admin:
            return qs

        user_type = (getattr(user, 'user_type', '') or '').upper()
        allowed_audiences = ['ALL']
        if user_type == 'TEACHER':
            allowed_audiences.extend(['TEACHERS', 'STAFF'])
        elif user_type in ('STAFF', 'ACCOUNTANT'):
            allowed_audiences.append('STAFF')
        elif user_type in ('GUARDIAN', 'STUDENT'):
            allowed_audiences.append('STUDENTS')

        visibility_q = (
            Q(target_category='ALL', audience__in=allowed_audiences)
            | Q(target_category='AUDIENCE', audience__in=allowed_audiences)
        )
        if getattr(user, 'role_id', None):
            visibility_q |= Q(target_category='ROLE', target_role_id=user.role_id)

        if user_type in ('TEACHER', 'STAFF'):
            visibility_q |= Q(target_category__in=['DEPARTMENT', 'CLASS', 'SECTION'])
        elif user_type in ('GUARDIAN', 'STUDENT'):
            student_rows = Student.objects.filter(
                Q(user=user) | Q(guardian_user=user),
                is_deleted=False,
            ).select_related('student_class')
            class_ids = list({s.student_class_id for s in student_rows if s.student_class_id})
            section_ids = list({s.section_id for s in student_rows if s.section_id})
            dept_ids = list({
                s.student_class.department_id
                for s in student_rows
                if s.student_class and s.student_class.department_id
            })
            if class_ids:
                visibility_q |= Q(target_category='CLASS', target_class_id__in=class_ids)
            if section_ids:
                visibility_q |= Q(target_category='SECTION', target_section_id__in=section_ids)
            if dept_ids:
                visibility_q |= Q(target_category='DEPARTMENT', target_department_id__in=dept_ids)

        return qs.filter((Q(is_published=True) & visibility_q) | Q(sender=user))

    def get_queryset(self):
        _auto_publish_due_scheduled(self._get_tenant_id())
        user = self.request.user
        qs = self._get_base_tenant_queryset()
        if not qs.exists() and not (user and user.is_authenticated):
            return qs

        qs = self._apply_member_visibility_scope(qs)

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
            # Default: ACTIVE (non-archived, published)
            qs = qs.filter(is_archived=False, is_published=True)

        # Category, priority, audience filters
        category_param = (self.request.query_params.get('category') or '').upper()
        if category_param and category_param != 'ALL':
            qs = qs.filter(category=category_param)

        priority_param = (self.request.query_params.get('priority') or '').upper()
        if priority_param and priority_param != 'ALL':
            qs = qs.filter(priority=priority_param)

        target_category_param = (self.request.query_params.get('target_category') or '').upper()
        if target_category_param and target_category_param != 'ALL':
            qs = qs.filter(target_category=target_category_param)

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
        if instance.is_published:
            instance.scheduled_publish_at = None
            instance.save(update_fields=['is_published', 'scheduled_publish_at', 'updated_at'])
        else:
            instance.save(update_fields=['is_published', 'updated_at'])
        if instance.is_published and instance.notify_in_app:
            _dispatch_announcement_notifications(instance, request.user)
        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        _auto_publish_due_scheduled(self._get_tenant_id())
        user = request.user
        base_qs = self._apply_member_visibility_scope(self._get_base_tenant_queryset())
        is_admin = (
            user.is_superuser
            or (getattr(user, 'user_type', '') or '').upper() in MANAGEMENT_USER_TYPES
        )

        active_qs = base_qs.filter(is_archived=False, is_published=True)
        draft_qs = (
            base_qs.filter(is_archived=False, is_published=False)
            if is_admin
            else base_qs.filter(sender=user, is_archived=False, is_published=False)
        )
        return Response({
            'active_count': active_qs.count(),
            'pinned_count': active_qs.filter(is_pinned=True).count(),
            'urgent_count': active_qs.filter(priority='URGENT').count(),
            'draft_count': draft_qs.count(),
            'scheduled_count': draft_qs.filter(scheduled_publish_at__isnull=False).count(),
            'archived_count': base_qs.filter(is_archived=True).count(),
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='targeting-metadata')
    def targeting_metadata(self, request):
        """
        Returns live tenant-scoped targeting categories, member groups, roles,
        departments, classes, and sections for the announcement composer & filters.
        """
        tenant_id = self._get_tenant_id()

        roles = [
            {
                'value': str(r.id),
                'label': r.name,
                'code': r.code,
            }
            for r in UserRole.objects.exclude(code__iexact='SUPER_ADMIN').order_by('hierarchy_level', 'name')
        ]

        departments = (
            [
                {'value': str(d.id), 'label': d.name}
                for d in AcademicDepartment.objects.filter(
                    institution_id=tenant_id, is_deleted=False
                ).order_by('name')
            ]
            if tenant_id
            else []
        )

        classes = (
            [
                {'value': str(c.id), 'label': c.name}
                for c in StudentClass.objects.filter(
                    institution_id=tenant_id, is_deleted=False
                ).order_by('name')
            ]
            if tenant_id
            else []
        )

        sections = (
            [
                {
                    'value': str(s.id),
                    'label': f"{s.student_class.name} — {s.section_name}" if s.student_class else s.section_name,
                }
                for s in ClassSection.objects.filter(
                    student_class__institution_id=tenant_id, is_deleted=False
                ).select_related('student_class').order_by('student_class__name', 'section_name')
            ]
            if tenant_id
            else []
        )

        audience_groups = _build_dynamic_audience_groups(tenant_id)

        target_categories = [
            {
                'value': 'ALL',
                'label': 'All Campus (Everyone)',
                'i18n_key': 'targetCatAll',
            }
        ]
        if audience_groups:
            target_categories.append({
                'value': 'AUDIENCE',
                'label': 'Member Group',
                'i18n_key': 'targetCatAudience',
            })
        if roles:
            target_categories.append({
                'value': 'ROLE',
                'label': 'Role',
                'i18n_key': 'targetCatRole',
            })
        if departments:
            target_categories.append({
                'value': 'DEPARTMENT',
                'label': 'Department',
                'i18n_key': 'targetCatDepartment',
            })
        if classes:
            target_categories.append({
                'value': 'CLASS',
                'label': 'Class',
                'i18n_key': 'targetCatClass',
            })
        if sections:
            target_categories.append({
                'value': 'SECTION',
                'label': 'Section',
                'i18n_key': 'targetCatSection',
            })

        return Response({
            'target_categories': target_categories,
            'audience_groups': audience_groups,
            'roles': roles,
            'departments': departments,
            'classes': classes,
            'sections': sections,
        }, status=status.HTTP_200_OK)
