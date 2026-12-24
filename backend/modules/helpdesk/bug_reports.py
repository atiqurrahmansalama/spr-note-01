"""
System Bug Reporting & Technical Feedback REST API
==================================================
Multi-tenant, RBAC-scoped API for core.SystemBugReport (zero migrations).
Automatically captures client diagnostic metadata and supports triage workflows.
"""
import uuid
import logging
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.models import SystemBugReport
from core.services import get_scoped_tenant_id, resolve_request_institution

logger = logging.getLogger(__name__)

ADMIN_USER_TYPES = {'SUPER_ADMIN', 'ADMIN', 'DIRECTOR', 'HEADMASTER', 'PRINCIPAL'}


def _is_bug_admin(user) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    user_type = str(getattr(user, 'user_type', '') or '').upper()
    role_code = str(getattr(getattr(user, 'role', None), 'code', '') or '').upper()
    return user_type in ADMIN_USER_TYPES or role_code in ADMIN_USER_TYPES


def _reporter_name(user) -> str:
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


def _generate_report_code() -> str:
    for _ in range(10):
        candidate = f"BUG-{uuid.uuid4().hex[:6].upper()}"
        if not SystemBugReport.objects.filter(report_code=candidate).exists():
            return candidate
    return f"BUG-{uuid.uuid4().hex[:10].upper()}"


class SystemBugReportSerializer(serializers.ModelSerializer):
    reporter_name = serializers.SerializerMethodField()

    class Meta:
        model = SystemBugReport
        fields = [
            'id',
            'report_code',
            'institution',
            'reporter',
            'reporter_name',
            'title',
            'description',
            'steps_to_reproduce',
            'severity',
            'status',
            'client_metadata',
            'screenshot_url',
            'admin_notes',
            'resolved_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'report_code',
            'institution',
            'reporter',
            'reporter_name',
            'resolved_at',
            'created_at',
            'updated_at',
        ]

    def get_reporter_name(self, obj):
        return _reporter_name(obj.reporter)


class SystemBugReportViewSet(viewsets.ModelViewSet):
    """
    Full enterprise CRUD + triage workflow + KPI summary for SystemBugReport.
    """
    serializer_class = SystemBugReportSerializer
    permission_classes = [IsAuthenticated]

    def _base_queryset(self):
        user = self.request.user
        qs = SystemBugReport.objects.select_related('reporter')
        if user.is_superuser:
            tenant_id = self.request.query_params.get('institution')
            if tenant_id:
                qs = qs.filter(institution_id=tenant_id)
            return qs
        tenant_id = get_scoped_tenant_id(self.request)
        if not tenant_id:
            return qs.filter(reporter=user)
        return qs.filter(institution_id=tenant_id)

    def get_queryset(self):
        qs = self._base_queryset()
        params = self.request.query_params

        status_val = (params.get('status') or '').strip().upper()
        if status_val and status_val != 'ALL':
            qs = qs.filter(status__in=[s.strip() for s in status_val.split(',') if s.strip()])

        severity_val = (params.get('severity') or '').strip().upper()
        if severity_val and severity_val != 'ALL':
            qs = qs.filter(severity=severity_val)

        search_val = (params.get('search') or '').strip()
        if search_val:
            qs = qs.filter(
                Q(report_code__icontains=search_val)
                | Q(title__icontains=search_val)
                | Q(description__icontains=search_val)
            )

        return qs.order_by('-created_at')

    def perform_create(self, serializer):
        institution = resolve_request_institution(self.request)
        serializer.save(
            institution=institution,
            reporter=self.request.user,
            report_code=_generate_report_code(),
            status='NEW',
        )

    def perform_update(self, serializer):
        instance = self.get_object()
        is_admin = _is_bug_admin(self.request.user)
        if not is_admin and instance.reporter_id != self.request.user.id:
            raise PermissionDenied("You do not have permission to update this bug report.")

        # Non-admins cannot alter status or engineering admin_notes directly
        extra_kwargs = {}
        if not is_admin:
            extra_kwargs['status'] = instance.status
            extra_kwargs['admin_notes'] = instance.admin_notes
        else:
            new_status = serializer.validated_data.get('status', instance.status)
            if new_status in ('RESOLVED', 'CLOSED') and not instance.resolved_at:
                extra_kwargs['resolved_at'] = timezone.now()
            elif new_status not in ('RESOLVED', 'CLOSED') and instance.resolved_at:
                extra_kwargs['resolved_at'] = None

        serializer.save(**extra_kwargs)

    def perform_destroy(self, instance):
        if not _is_bug_admin(self.request.user) and instance.reporter_id != self.request.user.id:
            raise PermissionDenied("You do not have permission to delete this bug report.")
        instance.delete()

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        qs = self._base_queryset()
        agg = qs.aggregate(
            total_count=Count('id'),
            new_count=Count('id', filter=Q(status='NEW')),
            investigating_count=Count('id', filter=Q(status__in=['INVESTIGATING', 'IN_PROGRESS'])),
            resolved_count=Count('id', filter=Q(status__in=['RESOLVED', 'CLOSED'])),
            blocker_count=Count(
                'id',
                filter=Q(severity='BLOCKER') & ~Q(status__in=['RESOLVED', 'CLOSED']),
            ),
        )
        return Response(agg)

    @action(detail=True, methods=['post'], url_path='triage')
    def triage(self, request, pk=None):
        if not _is_bug_admin(request.user):
            raise PermissionDenied("Only administrators can triage bug reports.")
        report = self.get_object()
        new_status = str(request.data.get('status') or report.status).strip().upper()
        valid = {code for code, _ in SystemBugReport.STATUS_CHOICES}
        if new_status not in valid:
            raise ValidationError({'status': 'Invalid bug report status.'})
        report.status = new_status
        if 'admin_notes' in request.data:
            report.admin_notes = str(request.data.get('admin_notes') or '').strip()
        if new_status in ('RESOLVED', 'CLOSED'):
            report.resolved_at = report.resolved_at or timezone.now()
        else:
            report.resolved_at = None
        report.save()
        return Response(self.get_serializer(report).data)
