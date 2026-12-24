"""
Institutional Helpdesk & Issues REST API
========================================
Multi-tenant, RBAC-scoped API for HelpdeskTicket and TicketMessage records.
Uses existing core.HelpdeskTicket and core.TicketMessage models (zero migrations).
"""
import uuid
import logging
from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.models import HelpdeskTicket, TicketMessage
from core.services import get_scoped_tenant_id, resolve_request_institution

logger = logging.getLogger(__name__)
User = get_user_model()

MANAGER_USER_TYPES = {'SUPER_ADMIN', 'ADMIN', 'DIRECTOR', 'HEADMASTER', 'PRINCIPAL'}


def _is_helpdesk_manager(user) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    user_type = str(getattr(user, 'user_type', '') or '').upper()
    role_code = str(getattr(getattr(user, 'role', None), 'code', '') or '').upper()
    return user_type in MANAGER_USER_TYPES or role_code in MANAGER_USER_TYPES


def _user_display_name(user) -> str:
    if not user:
        return ''
    full_name = getattr(user, 'get_full_name', lambda: '')()
    return (
        (full_name or '').strip()
        or getattr(user, 'name', '')
        or getattr(user, 'username', '')
        or getattr(user, 'email', '')
        or 'User'
    )


def _generate_ticket_number() -> str:
    for _ in range(10):
        candidate = f"TKT-{uuid.uuid4().hex[:6].upper()}"
        if not HelpdeskTicket.objects.filter(ticket_number=candidate).exists():
            return candidate
    return f"TKT-{uuid.uuid4().hex[:10].upper()}"


class TicketMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_role = serializers.SerializerMethodField()

    class Meta:
        model = TicketMessage
        fields = [
            'id',
            'ticket',
            'sender',
            'sender_name',
            'sender_role',
            'message',
            'is_internal_note',
            'attachments',
            'created_at',
        ]
        read_only_fields = ['id', 'ticket', 'sender', 'sender_name', 'sender_role', 'created_at']

    def get_sender_name(self, obj):
        return _user_display_name(obj.sender)

    def get_sender_role(self, obj):
        if not obj.sender:
            return ''
        return str(getattr(obj.sender, 'user_type', '') or getattr(getattr(obj.sender, 'role', None), 'name', '') or '')


class HelpdeskTicketSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()
    assigned_to_name = serializers.SerializerMethodField()
    message_count = serializers.SerializerMethodField()
    messages = serializers.SerializerMethodField()

    class Meta:
        model = HelpdeskTicket
        fields = [
            'id',
            'ticket_number',
            'institution',
            'category',
            'priority',
            'status',
            'subject',
            'description',
            'is_confidential',
            'created_by',
            'created_by_name',
            'assigned_to',
            'assigned_to_name',
            'resolution_notes',
            'resolved_at',
            'metadata',
            'message_count',
            'messages',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'ticket_number',
            'institution',
            'created_by',
            'created_by_name',
            'assigned_to_name',
            'resolved_at',
            'message_count',
            'messages',
            'created_at',
            'updated_at',
        ]

    def get_created_by_name(self, obj):
        return _user_display_name(obj.created_by)

    def get_assigned_to_name(self, obj):
        return _user_display_name(obj.assigned_to)

    def get_message_count(self, obj):
        annotated = getattr(obj, '_message_count', None)
        if annotated is not None:
            return annotated
        return obj.messages.count()

    def get_messages(self, obj):
        # Only include full thread on retrieve / explicit detail serialization
        if not self.context.get('include_messages', False):
            return []
        request = self.context.get('request')
        is_mgr = _is_helpdesk_manager(getattr(request, 'user', None))
        qs = obj.messages.select_related('sender').order_by('created_at')
        if not is_mgr:
            qs = qs.filter(is_internal_note=False)
        return TicketMessageSerializer(qs, many=True).data

    def validate_assigned_to(self, value):
        if value is None:
            return value
        request = self.context.get('request')
        tenant_id = get_scoped_tenant_id(request) if request else None
        if tenant_id and getattr(value, 'institution_id', None) not in (None, tenant_id):
            raise ValidationError("Assignee must belong to the active institution.")
        return value


class HelpdeskTicketViewSet(viewsets.ModelViewSet):
    """
    Full enterprise CRUD + threaded messaging + live summary KPIs for institutional tickets.
    """
    serializer_class = HelpdeskTicketSerializer
    permission_classes = [IsAuthenticated]

    def _base_queryset(self):
        user = self.request.user
        tenant_id = get_scoped_tenant_id(self.request)
        if not tenant_id and not user.is_superuser:
            return HelpdeskTicket.objects.none()

        qs = HelpdeskTicket.objects.select_related('created_by', 'assigned_to')
        if tenant_id:
            qs = qs.filter(institution_id=tenant_id)

        # Confidential tickets are visible strictly to managers, reporter, or assignee
        if not _is_helpdesk_manager(user):
            qs = qs.filter(
                Q(is_confidential=False) | Q(created_by=user) | Q(assigned_to=user)
            )
        return qs

    def get_queryset(self):
        qs = self._base_queryset().annotate(_message_count=Count('messages'))
        params = self.request.query_params

        status_val = (params.get('status') or '').strip().upper()
        if status_val and status_val != 'ALL':
            statuses = [s.strip() for s in status_val.split(',') if s.strip()]
            qs = qs.filter(status__in=statuses)

        category_val = (params.get('category') or '').strip().upper()
        if category_val and category_val != 'ALL':
            qs = qs.filter(category=category_val)

        priority_val = (params.get('priority') or '').strip().upper()
        if priority_val and priority_val != 'ALL':
            qs = qs.filter(priority=priority_val)

        assigned_val = (params.get('assigned_to') or '').strip()
        if assigned_val == 'ME':
            qs = qs.filter(assigned_to=self.request.user)
        elif assigned_val == 'UNASSIGNED':
            qs = qs.filter(assigned_to__isnull=True)
        elif assigned_val and assigned_val != 'ALL':
            qs = qs.filter(assigned_to_id=assigned_val)

        search_val = (params.get('search') or '').strip()
        if search_val:
            qs = qs.filter(
                Q(ticket_number__icontains=search_val)
                | Q(subject__icontains=search_val)
                | Q(description__icontains=search_val)
            )

        return qs.order_by('-created_at')

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['include_messages'] = self.action in ('retrieve', 'transition')
        return ctx

    def perform_create(self, serializer):
        institution = resolve_request_institution(self.request)
        if not institution:
            raise ValidationError("No active institution context found.")
        serializer.save(
            institution=institution,
            created_by=self.request.user,
            ticket_number=_generate_ticket_number(),
            status='OPEN',
        )

    def perform_update(self, serializer):
        instance = self.get_object()
        is_mgr = _is_helpdesk_manager(self.request.user)
        if not is_mgr and instance.created_by_id != self.request.user.id:
            raise PermissionDenied("You do not have permission to update this ticket.")

        new_status = serializer.validated_data.get('status', instance.status)
        extra_kwargs = {}
        if new_status in ('RESOLVED', 'CLOSED') and not instance.resolved_at:
            extra_kwargs['resolved_at'] = timezone.now()
        elif new_status not in ('RESOLVED', 'CLOSED') and instance.resolved_at:
            extra_kwargs['resolved_at'] = None

        serializer.save(**extra_kwargs)

    def perform_destroy(self, instance):
        if not _is_helpdesk_manager(self.request.user) and instance.created_by_id != self.request.user.id:
            raise PermissionDenied("You do not have permission to delete this ticket.")
        instance.delete()

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        qs = self._base_queryset()
        agg = qs.aggregate(
            total_count=Count('id'),
            open_count=Count('id', filter=Q(status='OPEN')),
            in_progress_count=Count('id', filter=Q(status='IN_PROGRESS')),
            waiting_count=Count('id', filter=Q(status='WAITING')),
            resolved_count=Count('id', filter=Q(status='RESOLVED')),
            closed_count=Count('id', filter=Q(status='CLOSED')),
            urgent_count=Count(
                'id',
                filter=Q(priority='URGENT') & ~Q(status__in=['RESOLVED', 'CLOSED']),
            ),
        )
        return Response(agg)

    @action(detail=False, methods=['get'], url_path='assignees')
    def assignees(self, request):
        tenant_id = get_scoped_tenant_id(request)
        if not tenant_id:
            return Response([])
        qs = User.objects.filter(
            institution_id=tenant_id,
            is_active=True,
        ).exclude(user_type__in=['STUDENT', 'GUARDIAN', 'PARENT']).order_by('first_name', 'email')[:120]
        return Response([
            {
                'id': str(u.id),
                'name': _user_display_name(u),
                'user_type': str(getattr(u, 'user_type', '') or ''),
            }
            for u in qs
        ])

    @action(detail=True, methods=['post'], url_path='messages')
    def messages(self, request, pk=None):
        ticket = self.get_object()
        text = str(request.data.get('message') or '').strip()
        if not text:
            raise ValidationError({'message': 'Message content is required.'})

        is_mgr = _is_helpdesk_manager(request.user)
        is_internal = bool(request.data.get('is_internal_note')) and is_mgr

        msg = TicketMessage.objects.create(
            ticket=ticket,
            sender=request.user,
            message=text,
            is_internal_note=is_internal,
        )
        # Keep ticket freshness updated on reply
        ticket.save(update_fields=['updated_at'])
        return Response(TicketMessageSerializer(msg).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='transition')
    def transition(self, request, pk=None):
        ticket = self.get_object()
        is_mgr = _is_helpdesk_manager(request.user)
        if not is_mgr and ticket.created_by_id != request.user.id:
            raise PermissionDenied("You do not have permission to update this ticket status.")

        new_status = str(request.data.get('status') or '').strip().upper()
        valid_statuses = {code for code, _ in HelpdeskTicket.STATUS_CHOICES}
        if new_status not in valid_statuses:
            raise ValidationError({'status': 'Invalid ticket status.'})

        ticket.status = new_status
        if 'resolution_notes' in request.data:
            ticket.resolution_notes = str(request.data.get('resolution_notes') or '').strip()
        if new_status in ('RESOLVED', 'CLOSED'):
            ticket.resolved_at = ticket.resolved_at or timezone.now()
        else:
            ticket.resolved_at = None
        ticket.save()

        serializer = self.get_serializer(ticket)
        return Response(serializer.data)
