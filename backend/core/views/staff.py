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
from core.services import get_scoped_tenant_id, resolve_request_institution
from core.notifications import (
    dispatch_notification,
    ping_gateway,
    fetch_gateway_balance,
    seed_default_templates,
)
from core.middleware import detect_device_type, detect_device_info, get_client_ip
from core.authentication import FlexibleJWTAuthentication
from core.cache_utils import get_or_set_cached_data, invalidate_tenant_cache

logger = logging.getLogger(__name__)
User = get_user_model()

class StaffProfileViewSet(viewsets.ModelViewSet):
    queryset = StaffProfile.objects.filter(is_deleted=False).select_related(
        'user', 'institution', 'department', 'teacher_detail', 'general_detail'
    ).prefetch_related('assignments', 'duties').order_by('-created_at')
    serializer_class = StaffProfileSerializer
    permission_classes = [IsAuthenticated, IsStaffSelfOrAdmin, HasSectionAccess]
    required_section_key = 'staff_management'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        show_trash = self.request.query_params.get('trash') == 'true'
        base_qs = StaffProfile.objects.filter(is_deleted=True) if show_trash else StaffProfile.objects.filter(is_deleted=False)
        base_qs = base_qs.select_related(
            'user', 'institution', 'department', 'teacher_detail', 'general_detail'
        ).prefetch_related('assignments', 'duties')

        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id:
            base_qs = base_qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            target_inst_id = user.institution_id
            if not target_inst_id and hasattr(user, 'staff_profile') and user.staff_profile:
                target_inst_id = user.staff_profile.institution_id
            if not target_inst_id:
                sp = StaffProfile.objects.filter(user=user).first()
                if sp and sp.institution_id:
                    target_inst_id = sp.institution_id
            if target_inst_id:
                base_qs = base_qs.filter(institution_id=target_inst_id)
            elif getattr(user, 'user_type', '').upper() in ['ADMIN', 'DIRECTOR', 'HEADMASTER', 'PRINCIPAL']:
                from core.models import AcademicInstitution
                primary = AcademicInstitution.objects.filter(is_deleted=False).first()
                if primary:
                    base_qs = base_qs.filter(institution_id=primary.id)
            else:
                base_qs = base_qs.filter(user=user)

        # Filters
        staff_type = self.request.query_params.get('staff_type') or self.request.query_params.get('type')
        if staff_type and staff_type != 'ALL':
            base_qs = base_qs.filter(staff_type=staff_type.upper())

        dept_id = self.request.query_params.get('department')
        if dept_id and dept_id != 'ALL':
            base_qs = base_qs.filter(department_id=dept_id)

        status_param = self.request.query_params.get('employment_status') or self.request.query_params.get('status')
        if status_param and status_param != 'ALL':
            base_qs = base_qs.filter(employment_status=status_param.upper())

        is_active_param = self.request.query_params.get('is_active')
        if is_active_param in ['true', 'True', '1']:
            base_qs = base_qs.filter(is_active=True)
        elif is_active_param in ['false', 'False', '0']:
            base_qs = base_qs.filter(is_active=False)

        search = self.request.query_params.get('search')
        if search:
            s = search.strip()
            base_qs = base_qs.filter(
                Q(employee_id__icontains=s) |
                Q(designation__icontains=s) |
                Q(user__name__icontains=s) |
                Q(user__phone_number__icontains=s) |
                Q(user__email__icontains=s) |
                Q(nid_no__icontains=s)
            )

        ordering = self.request.query_params.get('ordering')
        if ordering:
            return base_qs.order_by(ordering)
        return base_qs.order_by('rank_order', 'employee_id')

    def perform_create(self, serializer):
        inst = resolve_request_institution(self.request, self.request.user)
        serializer.save(institution=inst)

    def get_object(self):
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        lookup_value = self.kwargs.get(lookup_url_kwarg)

        queryset = self.filter_queryset(self.get_queryset())

        if str(lookup_value).lower() == 'me':
            staff_profile = getattr(self.request.user, 'staff_profile', None)
            if staff_profile:
                return queryset.get(pk=staff_profile.id)
            raise NotFound("No staff profile is linked to your account.")

        # 1. Attempt lookup by UUID (primary key)
        try:
            uuid.UUID(str(lookup_value))
            return queryset.get(**{self.lookup_field: lookup_value})
        except (ValueError, AttributeError):
            pass

        # 2. Attempt lookup by human-readable employee_id (e.g. STF-0012, EMP-1001)
        try:
            return queryset.get(employee_id__iexact=str(lookup_value).strip())
        except StaffProfile.DoesNotExist:
            pass

        # 3. Attempt lookup by linked user username
        try:
            return queryset.get(user__username__iexact=str(lookup_value).strip())
        except StaffProfile.DoesNotExist:
            pass

        raise NotFound(f"Staff profile '{lookup_value}' not found.")

    def destroy(self, request, *args, **kwargs):
        from core.services import delete_staff_profile_with_cascading
        instance = self.get_object()
        result = delete_staff_profile_with_cascading(instance, performed_by=request.user)
        return Response({
            "status": "success",
            "message": f"Staff member '{instance.employee_id}' has been soft-deleted and all active duties deactivated.",
            "details": result
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='reset-password', permission_classes=[IsAuthenticated, IsInstitutionAdmin])
    def reset_password(self, request, pk=None):
        from core.services.password_service import reset_user_account_password

        staff = self.get_object()
        new_password = request.data.get('new_password') or request.data.get('password')
        auto_generate = bool(request.data.get('auto_generate', False)) or not str(new_password or '').strip()
        payload = reset_user_account_password(
            staff.user,
            new_password=new_password,
            auto_generate=auto_generate,
            performed_by=request.user,
            account_code=staff.employee_id or '',
            display_name=(
                getattr(staff.user, 'name', '')
                or f"{getattr(staff.user, 'first_name', '') or ''} {getattr(staff.user, 'last_name', '') or ''}".strip()
                or staff.employee_id
                or 'Staff Member'
            ),
            role_label=staff.designation or staff.staff_type or 'STAFF',
        )
        payload['staff_id'] = str(staff.id)
        return Response(payload, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='invite', permission_classes=[IsAuthenticated, IsInstitutionAdmin])
    def invite(self, request):
        from core.services import StaffOnboardingService
        serializer = StaffInviteSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        institution = resolve_request_institution(request, request.user)

        if not institution:
            return Response({"error": "An academic institution context is required to invite staff."}, status=status.HTTP_400_BAD_REQUEST)

        result = StaffOnboardingService.invite_staff(institution, request.user, serializer.validated_data)
        return Response(result, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='metrics')
    def metrics(self, request):
        queryset = self.get_queryset()
        total_staff = queryset.count()
        teaching_staff = queryset.filter(staff_type='TEACHING').count()
        general_staff = queryset.exclude(staff_type='TEACHING').count()
        active_staff = queryset.filter(is_active=True).count()
        permanent_staff = queryset.filter(employment_status='PERMANENT').count()

        from core.models import StaffAttendance
        today = timezone.now().date()
        on_leave_today = StaffAttendance.objects.filter(
            staff__in=queryset,
            date=today,
            status='ON_LEAVE'
        ).count()

        return Response({
            "total_staff": total_staff,
            "teaching_staff": teaching_staff,
            "general_staff": general_staff,
            "active_staff": active_staff,
            "permanent_staff": permanent_staff,
            "on_leave_today": on_leave_today
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='next-employee-id')
    def next_employee_id(self, request):
        """Return next generated employee ID preview for a given staff_type."""
        from core.services import StaffOnboardingService

        institution = resolve_request_institution(request, request.user)
        staff_type = str(request.query_params.get('staff_type') or 'TEACHING').strip().upper()
        if staff_type not in ('TEACHING', 'ADMIN', 'SUPPORT', 'FINANCE'):
            staff_type = 'TEACHING'
        emp_id = StaffOnboardingService.generate_employee_id(institution, staff_type)
        return Response({'employee_id': emp_id, 'staff_type': staff_type}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='onboarding-submissions')
    def onboarding_submissions(self, request):
        """
        Unified list of all submitted staff onboarding forms (both ApprovalRequest queue items
        across all statuses and directly onboarded StaffProfile records without duplicate rows).
        """
        from core.models import ApprovalRequest, AcademicDepartment

        user = request.user
        tenant_id = get_scoped_tenant_id(request) or getattr(user, 'institution_id', None)
        is_super = bool(user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN')
        if not tenant_id and not is_super:
            return Response([], status=status.HTTP_200_OK)

        status_filter = str(request.query_params.get('status') or 'ALL').strip().upper()
        staff_type_filter = str(request.query_params.get('staff_type') or 'ALL').strip().upper()
        mode_filter = str(request.query_params.get('mode') or 'ALL').strip().upper()
        search_q = str(request.query_params.get('search') or '').strip().lower()

        appr_qs = ApprovalRequest.objects.filter(domain='STAFF_ONBOARDING').select_related(
            'institution', 'submitted_by', 'reviewed_by'
        ).prefetch_related('attachments')
        if tenant_id:
            appr_qs = appr_qs.filter(institution_id=tenant_id)

        approvals = list(appr_qs.order_by('-created_at'))
        linked_staff_ids = [
            str(a.target_object_id)
            for a in approvals
            if a.target_model == 'StaffProfile' and a.target_object_id
        ]

        staff_qs = (
            StaffProfile.objects.filter(is_deleted=False)
            .select_related('user', 'department', 'teacher_detail', 'general_detail')
            .order_by('-created_at')
        )
        if tenant_id:
            staff_qs = staff_qs.filter(institution_id=tenant_id)
        if linked_staff_ids:
            staff_qs = staff_qs.exclude(id__in=linked_staff_ids)

        staff_by_id = {}
        if linked_staff_ids:
            for linked_sp in StaffProfile.objects.filter(id__in=linked_staff_ids).select_related(
                'user', 'department', 'teacher_detail', 'general_detail'
            ):
                staff_by_id[str(linked_sp.id)] = linked_sp

        dept_name_by_id = {}
        dept_qs = AcademicDepartment.objects.all()
        if tenant_id:
            dept_qs = dept_qs.filter(institution_id=tenant_id)
        for dept in dept_qs.only('id', 'name'):
            dept_name_by_id[str(dept.id)] = dept.name

        def _abs_url(file_field):
            if not file_field:
                return ''
            try:
                url = file_field.url
            except Exception:
                return ''
            if url and not str(url).startswith('http'):
                return request.build_absolute_uri(url)
            return url or ''

        records = []
        for req in approvals:
            payload = req.payload or {}
            meta = req.summary_meta or {}
            linked_sp = staff_by_id.get(str(req.target_object_id)) if req.target_object_id else None
            photo_att = next((att for att in req.attachments.all() if att.attachment_kind == 'PHOTO'), None)
            photo_url = (
                (linked_sp.user.avatar_url if linked_sp and linked_sp.user else '')
                or (_abs_url(photo_att.file) if photo_att else '')
                or str(meta.get('photo_url') or payload.get('photo_url') or '')
            )
            display_name = (
                (linked_sp.user.name if linked_sp and linked_sp.user and linked_sp.user.name else '')
                or req.applicant_name
                or payload.get('name')
                or payload.get('name_en')
                or 'Unnamed Staff'
            )
            dept_id = str(payload.get('department') or meta.get('department_id') or '').strip()
            dept_name = (
                (linked_sp.department.name if linked_sp and linked_sp.department else '')
                or dept_name_by_id.get(dept_id, '')
            )
            records.append({
                'submission_id': f'appr_{req.id}',
                'record_kind': 'APPROVAL_REQUEST',
                'approval_request_id': str(req.id),
                'staff_id': str(linked_sp.id) if linked_sp else None,
                'tracking_code': req.tracking_code,
                'employee_id': (linked_sp.employee_id if linked_sp else '') or str(payload.get('employee_id') or '').strip(),
                'name': display_name,
                'bangla_name': (
                    (linked_sp.user.name_bn if linked_sp and linked_sp.user else '')
                    or payload.get('bangla_name')
                    or ''
                ),
                'phone_number': (
                    (linked_sp.user.phone_number if linked_sp and linked_sp.user else '')
                    or req.phone_number
                    or payload.get('phone_number')
                    or ''
                ),
                'email': (
                    (linked_sp.user.email if linked_sp and linked_sp.user else '')
                    or req.email
                    or payload.get('email')
                    or ''
                ),
                'staff_type': (linked_sp.staff_type if linked_sp else '') or payload.get('staff_type') or meta.get('staff_type') or 'TEACHING',
                'designation': (linked_sp.designation if linked_sp else '') or payload.get('designation') or meta.get('designation') or '',
                'department_name': dept_name,
                'employment_status': (linked_sp.employment_status if linked_sp else '') or payload.get('employment_status') or 'PERMANENT',
                'joining_date': (
                    linked_sp.joining_date.isoformat()
                    if linked_sp and linked_sp.joining_date
                    else str(payload.get('joining_date') or meta.get('joining_date') or '')
                ),
                'photo_url': photo_url,
                'form_mode': req.form_mode or 'FULL',
                'source_mode': req.source_mode or 'ADMIN_WIZARD',
                'status': req.status,
                'current_stage': req.current_stage,
                'total_stages': req.total_stages,
                'rejection_reason': req.rejection_reason or '',
                'submitted_at': req.created_at.isoformat() if req.created_at else '',
            })

        for sp in staff_qs:
            display_name = (sp.user.name if sp.user and sp.user.name else '') or sp.employee_id or 'Unnamed Staff'
            records.append({
                'submission_id': f'staff_{sp.id}',
                'record_kind': 'DIRECT_STAFF',
                'approval_request_id': None,
                'staff_id': str(sp.id),
                'tracking_code': sp.employee_id or '',
                'employee_id': sp.employee_id or '',
                'name': display_name,
                'bangla_name': (sp.user.name_bn if sp.user else '') or '',
                'phone_number': (sp.user.phone_number if sp.user else '') or '',
                'email': (sp.user.email if sp.user else '') or '',
                'staff_type': sp.staff_type or 'TEACHING',
                'designation': sp.designation or '',
                'department_name': sp.department.name if sp.department else '',
                'employment_status': sp.employment_status or 'PERMANENT',
                'joining_date': sp.joining_date.isoformat() if sp.joining_date else '',
                'photo_url': (sp.user.avatar_url if sp.user else '') or '',
                'form_mode': 'FULL',
                'source_mode': 'ADMIN_DIRECT',
                'status': 'DIRECT',
                'current_stage': 1,
                'total_stages': 1,
                'rejection_reason': '',
                'submitted_at': sp.created_at.isoformat() if sp.created_at else '',
            })

        if status_filter and status_filter != 'ALL':
            allowed_statuses = {s.strip() for s in status_filter.split(',') if s.strip()}
            records = [r for r in records if str(r.get('status', '')).upper() in allowed_statuses]

        if staff_type_filter and staff_type_filter != 'ALL':
            records = [r for r in records if str(r.get('staff_type', '')).upper() == staff_type_filter]

        if mode_filter and mode_filter != 'ALL':
            records = [
                r for r in records
                if str(r.get('form_mode', '')).upper() == mode_filter
                or str(r.get('source_mode', '')).upper() == mode_filter
            ]

        if search_q:
            records = [
                r for r in records
                if any(
                    search_q in str(r.get(k) or '').lower()
                    for k in ('name', 'bangla_name', 'tracking_code', 'employee_id', 'phone_number', 'email', 'designation', 'department_name')
                )
            ]

        records.sort(key=lambda r: r.get('submitted_at') or '', reverse=True)
        return Response(records, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='upload-document')
    def upload_document(self, request, pk=None):
        staff = self.get_object()
        file = request.FILES.get('file')
        if not file:
            return Response({'error': 'No file was provided for upload.'}, status=status.HTTP_400_BAD_REQUEST)

        doc_type = request.data.get('doc_type', 'OTHER')
        title = request.data.get('title') or file.name

        from core.models.staff import StaffDocument
        from core.serializers.staff import StaffDocumentSerializer
        doc = StaffDocument.objects.create(
            staff=staff,
            file=file,
            title=title,
            doc_type=doc_type,
            created_by=request.user
        )
        return Response(StaffDocumentSerializer(doc).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['patch', 'delete'], url_path=r'documents/(?P<doc_id>[^/.]+)')
    def manage_document(self, request, pk=None, doc_id=None):
        staff = self.get_object()
        from core.models.staff import StaffDocument
        from core.serializers.staff import StaffDocumentSerializer
        try:
            doc = StaffDocument.objects.get(staff=staff, id=doc_id)
        except StaffDocument.DoesNotExist:
            return Response({'error': 'Document not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.method == 'DELETE':
            doc.delete()
            return Response({'status': 'deleted', 'message': 'Document deleted successfully.'}, status=status.HTTP_200_OK)

        new_title = request.data.get('title')
        if new_title:
            doc.title = new_title.strip()
            doc.save(update_fields=['title'])
        return Response(StaffDocumentSerializer(doc).data, status=status.HTTP_200_OK)


class TeacherAssignmentViewSet(viewsets.ModelViewSet):
    queryset = TeacherAssignment.objects.filter(is_active=True).select_related(
        'teacher__user', 'teacher__institution', 'assigned_class', 'assigned_group', 'session'
    ).order_by('-created_at')
    serializer_class = TeacherAssignmentSerializer
    permission_classes = [IsAuthenticated, IsStaffSelfOrAdmin]

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        base_qs = TeacherAssignment.objects.select_related(
            'teacher__user', 'teacher__institution', 'assigned_class', 'assigned_group', 'session'
        )

        tenant_id = get_scoped_tenant_id(self.request)
        target_inst_id = tenant_id or user.institution_id or getattr(getattr(user, 'staff_profile', None), 'institution_id', None)
        if target_inst_id:
            base_qs = base_qs.filter(teacher__institution_id=target_inst_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            base_qs = base_qs.filter(teacher__user=user)

        teacher_id = self.request.query_params.get('teacher')
        if teacher_id:
            base_qs = base_qs.filter(teacher_id=teacher_id)

        class_id = self.request.query_params.get('assigned_class') or self.request.query_params.get('class')
        if class_id:
            base_qs = base_qs.filter(assigned_class_id=class_id)

        group_id = self.request.query_params.get('assigned_group') or self.request.query_params.get('group')
        if group_id:
            base_qs = base_qs.filter(assigned_group_id=group_id)

        session_id = self.request.query_params.get('session')
        if session_id:
            base_qs = base_qs.filter(session_id=session_id)

        is_active_param = self.request.query_params.get('is_active')
        if is_active_param in ['false', '0']:
            base_qs = base_qs.filter(is_active=False)
        else:
            base_qs = base_qs.filter(is_active=True)

        return base_qs.order_by('-created_at')

    @action(detail=False, methods=['post'], url_path='assign-class', permission_classes=[IsAuthenticated, IsInstitutionAdmin])
    def assign_class(self, request):
        serializer = TeacherAssignmentSerializer(data=request.data)
        if serializer.is_valid():
            assignment = serializer.save()
            return Response(TeacherAssignmentSerializer(assignment).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['get'], url_path='my-classes')
    def my_classes(self, request):
        user = request.user
        assignments = TeacherAssignment.objects.filter(
            teacher__user=user,
            is_active=True
        ).select_related('assigned_class', 'assigned_group', 'session')
        serializer = TeacherAssignmentSerializer(assignments, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class GeneralStaffDutyViewSet(viewsets.ModelViewSet):
    queryset = GeneralStaffDuty.objects.filter(is_active=True).select_related(
        'staff__user', 'staff__institution'
    ).order_by('-effective_from', '-created_at')
    serializer_class = GeneralStaffDutySerializer
    permission_classes = [IsAuthenticated, IsStaffSelfOrAdmin]

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        base_qs = GeneralStaffDuty.objects.select_related('staff__user', 'staff__institution')

        tenant_id = get_scoped_tenant_id(self.request)
        target_inst_id = tenant_id or user.institution_id or getattr(getattr(user, 'staff_profile', None), 'institution_id', None)
        if target_inst_id:
            base_qs = base_qs.filter(staff__institution_id=target_inst_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            base_qs = base_qs.filter(staff__user=user)

        staff_id = self.request.query_params.get('staff')
        if staff_id:
            base_qs = base_qs.filter(staff_id=staff_id)

        priority = self.request.query_params.get('priority')
        if priority and priority != 'ALL':
            base_qs = base_qs.filter(priority=priority.upper())

        is_active_param = self.request.query_params.get('is_active')
        if is_active_param in ['false', '0']:
            base_qs = base_qs.filter(is_active=False)
        else:
            base_qs = base_qs.filter(is_active=True)

        return base_qs.order_by('-effective_from', '-created_at')

    @action(detail=False, methods=['post'], url_path='assign-duty', permission_classes=[IsAuthenticated, IsInstitutionAdmin])
    def assign_duty(self, request):
        serializer = GeneralStaffDutySerializer(data=request.data)
        if serializer.is_valid():
            duty = serializer.save()
            return Response(GeneralStaffDutySerializer(duty).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class StaffAttendanceViewSet(viewsets.ModelViewSet):
    queryset = StaffAttendance.objects.all().select_related(
        'staff__user', 'staff__institution', 'staff__department'
    ).order_by('-date', 'staff__employee_id')
    serializer_class = StaffAttendanceSerializer
    permission_classes = [IsAuthenticated, IsStaffSelfOrAdmin, HasSectionAccess]
    required_section_key = 'staff_attendance'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        base_qs = StaffAttendance.objects.select_related(
            'staff__user', 'staff__institution', 'staff__department'
        )

        tenant_id = get_scoped_tenant_id(self.request)
        target_inst_id = tenant_id or user.institution_id or getattr(getattr(user, 'staff_profile', None), 'institution_id', None)
        if target_inst_id:
            base_qs = base_qs.filter(staff__institution_id=target_inst_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            base_qs = base_qs.filter(staff__user=user)

        date_val = self.request.query_params.get('date')
        if date_val:
            base_qs = base_qs.filter(date=date_val)

        start_date = self.request.query_params.get('start_date')
        end_date = self.request.query_params.get('end_date')
        if start_date and end_date:
            base_qs = base_qs.filter(date__range=[start_date, end_date])
        elif start_date:
            base_qs = base_qs.filter(date__gte=start_date)
        elif end_date:
            base_qs = base_qs.filter(date__lte=end_date)

        staff_id = self.request.query_params.get('staff')
        if staff_id and staff_id != 'ALL':
            staff_ids = [s.strip() for s in str(staff_id).split(',') if s.strip() and s.strip().upper() != 'ALL']
            if staff_ids:
                base_qs = base_qs.filter(staff_id__in=staff_ids)

        status_val = self.request.query_params.get('status')
        if status_val and status_val != 'ALL':
            base_qs = base_qs.filter(status=status_val.upper())

        dept_id = self.request.query_params.get('department')
        if dept_id and dept_id != 'ALL':
            dept_ids = [d.strip() for d in str(dept_id).split(',') if d.strip() and d.strip().upper() != 'ALL']
            if dept_ids:
                base_qs = base_qs.filter(staff__department_id__in=dept_ids)

        return base_qs.order_by('-date', 'staff__employee_id')

    @action(detail=False, methods=['post'], url_path='bulk-punch', permission_classes=[IsAuthenticated, IsInstitutionAdmin])
    def bulk_punch(self, request):
        from core.services import StaffAttendanceService
        serializer = StaffBulkPunchSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        institution = resolve_request_institution(request, request.user)
        if not institution:
            return Response(
                {"error": "Active institution scope is required to record staff attendance."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        date_val = serializer.validated_data.get('date', timezone.now().date())
        records = serializer.validated_data.get('records', [])

        result = StaffAttendanceService.bulk_punch_attendance(
            institution=institution,
            date_val=date_val,
            records=records,
            recorded_by=request.user,
            source='WEB_PORTAL'
        )
        return Response(result, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='monthly-summary')
    def monthly_summary(self, request):
        from core.services import StaffAttendanceService
        now = timezone.now()
        year = int(request.query_params.get('year', now.year))
        month = int(request.query_params.get('month', now.month))
        staff_id = request.query_params.get('staff')
        department_id = request.query_params.get('department')

        institution = resolve_request_institution(request, request.user)

        summary = StaffAttendanceService.get_monthly_analytics_summary(
            institution=institution,
            year=year,
            month=month,
            staff_id=staff_id,
            department_id=department_id
        )
        return Response(summary, status=status.HTTP_200_OK)


class StaffLeaveRequestViewSet(viewsets.ModelViewSet):
    queryset = StaffLeaveRequest.objects.all().select_related(
        'staff__user', 'staff__institution', 'approved_by'
    ).order_by('-created_at')
    serializer_class = StaffLeaveRequestSerializer
    permission_classes = [IsAuthenticated, IsStaffSelfOrAdmin, HasSectionAccess]
    required_section_key = 'staff_leaves'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        base_qs = StaffLeaveRequest.objects.select_related('staff__user', 'staff__institution', 'approved_by')

        tenant_id = get_scoped_tenant_id(self.request)
        target_inst_id = tenant_id or user.institution_id or getattr(getattr(user, 'staff_profile', None), 'institution_id', None)
        if target_inst_id:
            base_qs = base_qs.filter(staff__institution_id=target_inst_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            base_qs = base_qs.filter(staff__user=user)

        staff_id = self.request.query_params.get('staff')
        if staff_id:
            base_qs = base_qs.filter(staff_id=staff_id)

        status_val = self.request.query_params.get('status')
        if status_val and status_val != 'ALL':
            base_qs = base_qs.filter(status=status_val.upper())

        leave_type = self.request.query_params.get('leave_type')
        if leave_type and leave_type != 'ALL':
            base_qs = base_qs.filter(leave_type=leave_type.upper())

        return base_qs.order_by('-created_at')

    @action(detail=False, methods=['post'], url_path='apply')
    def apply(self, request):
        from core.services import StaffLeaveService
        serializer = StaffLeaveRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        staff = serializer.validated_data.get('staff')
        # Check permissions: regular staff can only apply for themselves
        is_admin = request.user.is_superuser or getattr(request.user, 'user_type', '').upper() in ['SUPER_ADMIN', 'ADMIN']
        if not is_admin:
            if not staff or staff.user != request.user:
                # If staff not specified, default to user's profile
                staff = getattr(request.user, 'staff_profile', None)
                if not staff:
                    return Response({"error": "No staff profile linked to your user account."}, status=status.HTTP_400_BAD_REQUEST)

        leave_req = StaffLeaveService.apply_leave(staff, serializer.validated_data)
        return Response(StaffLeaveRequestSerializer(leave_req).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['patch'], url_path='action', permission_classes=[IsAuthenticated, IsInstitutionAdmin])
    def action(self, request, pk=None):
        from core.services import StaffLeaveService
        leave_request = self.get_object()
        serializer = StaffLeaveActionSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        status_val = serializer.validated_data.get('status')
        remarks = serializer.validated_data.get('admin_remarks', '')

        updated_leave = StaffLeaveService.action_leave(
            leave_request=leave_request,
            action_status=status_val,
            admin_user=request.user,
            admin_remarks=remarks
        )
        return Response(StaffLeaveRequestSerializer(updated_leave).data, status=status.HTTP_200_OK)


class StaffOnboardingTokenViewSet(viewsets.ModelViewSet):
    queryset = StaffOnboardingToken.objects.all().select_related('institution', 'department', 'created_by')
    serializer_class = StaffOnboardingTokenSerializer
    permission_classes = [IsAuthenticated, IsInstitutionAdmin]

    def get_queryset(self):
        user = self.request.user
        tenant_id = get_scoped_tenant_id(self.request)
        base_qs = super().get_queryset()
        if tenant_id and AcademicInstitution.objects.filter(id=tenant_id).exists():
            base_qs = base_qs.filter(institution_id=tenant_id)
        elif getattr(user, 'institution_id', None):
            base_qs = base_qs.filter(institution_id=user.institution_id)
        return base_qs.order_by('-created_at')

    def perform_create(self, serializer):
        inst = resolve_request_institution(self.request, self.request.user)
        if not inst:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"institution": "No active institution could be resolved. Please configure an institution first."})

        import secrets
        generated_token = f"stf_{secrets.token_urlsafe(12)}"
        while StaffOnboardingToken.objects.filter(token=generated_token).exists():
            generated_token = f"stf_{secrets.token_urlsafe(12)}"

        serializer.save(
            institution=inst,
            token=generated_token,
            created_by=self.request.user
        )

    @action(detail=True, methods=['post'], url_path='toggle-active')
    def toggle_active(self, request, pk=None):
        token_obj = self.get_object()
        token_obj.is_active = not token_obj.is_active
        token_obj.save(update_fields=['is_active', 'updated_at'])
        return Response({
            "status": "success",
            "is_active": token_obj.is_active,
            "message": f"Token '{token_obj.title}' is now {'active' if token_obj.is_active else 'inactive'}."
        }, status=status.HTTP_200_OK)


def resolve_candidate_onboarding_status(user, token_obj, institution_address=""):
    inst = token_obj.institution

    # Step 1: Check active StaffProfile in this institution (Level 3: Approved)
    active_profile_filter = Q(user=user)
    if getattr(user, 'phone_number', None):
        active_profile_filter |= Q(user__phone_number=user.phone_number)
    if getattr(user, 'email', None):
        active_profile_filter |= Q(user__email__iexact=user.email)

    active_profile = StaffProfile.objects.filter(
        active_profile_filter,
        institution=inst,
        is_deleted=False
    ).select_related('department', 'user').first()

    if active_profile:
        if not active_profile.user or active_profile.user_id != user.id:
            try:
                active_profile.user = user
                active_profile.save(update_fields=['user'])
            except Exception:
                pass

        profile_user = active_profile.user or user
        candidate_name = (
            getattr(profile_user, 'name', None)
            or (f"{getattr(profile_user, 'first_name', '')} {getattr(profile_user, 'last_name', '')}".strip() if profile_user else "")
            or "Staff Member"
        )
        candidate_bn_name = (
            getattr(profile_user, 'name_bn', '')
            or getattr(user, 'name_bn', '')
            or ''
        )
        return {
            "status": "APPROVED",
            "lifecycle_level": 3,
            "tracking_code": active_profile.employee_id,
            "employee_id": active_profile.employee_id,
            "staff": {
                "id": str(active_profile.id),
                "employee_id": active_profile.employee_id,
                "tracking_code": active_profile.employee_id,
                "name": candidate_name,
                "bangla_name": candidate_bn_name,
                "designation": active_profile.designation,
                "rank_order": active_profile.rank_order,
                "department_name": active_profile.department.name if active_profile.department else None,
                "staff_type": active_profile.staff_type,
                "joining_date": str(active_profile.joining_date),
                "institution_name": inst.name,
                "institution_address": institution_address,
                "is_pending_review": False,
            }
        }

    # Step 2: Existing Approval Request for this institution (Level 2 or 4)
    from core.models.approvals import ApprovalRequest

    filters = Q(submitted_by=user)
    if getattr(user, 'phone_number', None):
        filters |= Q(phone_number=user.phone_number)
    if getattr(user, 'email', None):
        filters |= Q(email__iexact=user.email)

    existing_request = ApprovalRequest.objects.filter(
        institution=inst,
        domain="STAFF_ONBOARDING",
    ).filter(filters).order_by('-created_at').first()

    if existing_request:
        payload = existing_request.payload or {}
        candidate_name = (
            existing_request.applicant_name
            or payload.get("name")
            or payload.get("name_en")
            or getattr(user, 'name', None)
            or (f"{getattr(user, 'first_name', '')} {getattr(user, 'last_name', '')}".strip() if user else "")
            or "Applicant"
        )
        candidate_bn_name = (
            payload.get("bangla_name", "")
            or getattr(user, 'name_bn', '')
            or ""
        )
        dept_name = payload.get("department_name")
        if not dept_name and payload.get("department"):
            d_obj = AcademicDepartment.objects.filter(id=payload.get("department"), institution=inst).first()
            if d_obj:
                dept_name = d_obj.name
        if not dept_name and token_obj.department:
            dept_name = token_obj.department.name

        if existing_request.status in ("PENDING", "IN_REVIEW", "SCHEDULED"):
            return {
                "status": existing_request.status,
                "lifecycle_level": 2,
                "tracking_code": existing_request.tracking_code,
                "employee_id": existing_request.tracking_code,
                "submitted_at": existing_request.created_at.isoformat(),
                "staff": {
                    "id": str(existing_request.id),
                    "employee_id": existing_request.tracking_code,
                    "tracking_code": existing_request.tracking_code,
                    "name": candidate_name,
                    "bangla_name": candidate_bn_name,
                    "designation": payload.get("designation") or token_obj.designation or "Faculty Member",
                    "rank_order": payload.get("rank_order") or token_obj.rank_order or 99,
                    "department_name": dept_name,
                    "staff_type": payload.get("staff_type") or token_obj.staff_type or "TEACHING",
                    "joining_date": str(payload.get("joining_date") or timezone.localdate()),
                    "institution_name": inst.name,
                    "institution_address": institution_address,
                    "is_pending_review": True,
                }
            }
        elif existing_request.status == "REJECTED":
            return {
                "status": "REJECTED",
                "lifecycle_level": 4,
                "tracking_code": existing_request.tracking_code,
                "rejection_reason": existing_request.rejection_reason or "",
                "submitted_at": existing_request.created_at.isoformat(),
            }
        elif existing_request.status == "APPROVED":
            return {
                "status": "APPROVED",
                "lifecycle_level": 3,
                "tracking_code": existing_request.tracking_code,
                "employee_id": existing_request.tracking_code,
                "staff": {
                    "id": str(existing_request.id),
                    "employee_id": existing_request.tracking_code,
                    "tracking_code": existing_request.tracking_code,
                    "name": candidate_name,
                    "bangla_name": candidate_bn_name,
                    "designation": payload.get("designation") or token_obj.designation or "Faculty Member",
                    "rank_order": payload.get("rank_order") or token_obj.rank_order or 99,
                    "department_name": dept_name,
                    "staff_type": payload.get("staff_type") or token_obj.staff_type or "TEACHING",
                    "joining_date": str(payload.get("joining_date") or timezone.localdate()),
                    "institution_name": inst.name,
                    "institution_address": institution_address,
                    "is_pending_review": False,
                }
            }

    return {
        "status": "NOT_APPLIED",
        "lifecycle_level": 1,
    }


class PublicStaffOnboardingVerifyView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        token_str = request.query_params.get('token', '').strip()
        if not token_str:
            return Response({"error": "No onboarding token provided."}, status=status.HTTP_400_BAD_REQUEST)

        token_obj = StaffOnboardingToken.objects.filter(token__iexact=token_str).select_related('institution', 'department').first()
        if not token_obj:
            return Response({"error": "Invalid onboarding token. Please check your invitation link or QR code."}, status=status.HTTP_404_NOT_FOUND)

        if not token_obj.is_valid():
            msg = "This staff recruitment/onboarding link has been deactivated or expired."
            if token_obj.expires_at and token_obj.expires_at < timezone.now():
                msg = "This staff recruitment link has expired."
            elif token_obj.max_applications > 0 and token_obj.applied_count >= token_obj.max_applications:
                msg = "This staff onboarding quota limit has been reached."
            return Response({"error": msg, "is_valid": False}, status=status.HTTP_400_BAD_REQUEST)

        permitted_designations = [
            str(d).strip() for d in (token_obj.allowed_designations or []) if str(d).strip()
        ]
        if not permitted_designations and token_obj.designation:
            permitted_designations = [token_obj.designation]

        permitted_staff_types = [
            str(st).strip() for st in (token_obj.allowed_staff_types or []) if str(st).strip()
        ]
        if not permitted_staff_types and token_obj.staff_type:
            permitted_staff_types = [token_obj.staff_type]

        permitted_departments = [
            str(dep).strip() for dep in (token_obj.allowed_departments or []) if str(dep).strip()
        ]
        if not permitted_departments and token_obj.department_id:
            permitted_departments = [str(token_obj.department_id)]

        dept_qs = token_obj.institution.departments.filter(is_active=True)
        if permitted_departments:
            dept_qs = dept_qs.filter(id__in=permitted_departments)
        else:
            dept_qs = dept_qs.none()
        departments_data = [
            {"id": str(d.id), "name": d.name, "code": getattr(d, 'code', '') or ''} for d in dept_qs
        ]

        inst = token_obj.institution
        inst_addr_parts = [
            getattr(inst, 'street_address', '') or getattr(inst, 'address', '') or '',
            getattr(inst, 'upazila_thana', '') or '',
            getattr(inst, 'district', '') or '',
            getattr(inst, 'division', '') or '',
        ]
        institution_address = ", ".join([p.strip() for p in inst_addr_parts if p and p.strip()])

        candidate_app = None
        if request.user and request.user.is_authenticated:
            candidate_app = resolve_candidate_onboarding_status(
                request.user, token_obj, institution_address=institution_address
            )
        else:
            candidate_app = {
                "status": "NOT_APPLIED",
                "lifecycle_level": 1,
            }

        return Response({
            "valid": True,
            "token": token_obj.token,
            "title": token_obj.title,
            "subtitle": getattr(token_obj, 'subtitle', '') or '',
            "onboarding_mode": token_obj.onboarding_mode,
            "staff_type": token_obj.staff_type,
            "allowed_staff_types": permitted_staff_types,
            "designation": token_obj.designation,
            "allowed_designations": permitted_designations,
            "rank_order": token_obj.rank_order,
            "department_id": str(token_obj.department.id) if token_obj.department else None,
            "department_name": token_obj.department.name if token_obj.department else None,
            "allowed_departments": permitted_departments,
            "departments": departments_data,
            "institution_id": str(inst.id),
            "institution_name": inst.name,
            "institution_address": institution_address,
            "institution_code": getattr(inst, 'code', ''),
            "institution_logo": getattr(inst, 'logo_url', '') or '',
            "expires_at": token_obj.expires_at.isoformat() if token_obj.expires_at else None,
            "applied_count": token_obj.applied_count,
            "max_applications": token_obj.max_applications,
            "include_payroll": token_obj.include_payroll,
            "auto_approve": token_obj.auto_approve,
            "candidate_application": candidate_app,
        }, status=status.HTTP_200_OK)


class StaffOnboardingApplyView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = StaffOnboardingApplicationSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        token_str = data.get('token', '').strip()

        token_obj = None
        institution = None

        if token_str:
            token_obj = StaffOnboardingToken.objects.filter(token__iexact=token_str).select_related('institution', 'department').first()
            if not token_obj or not token_obj.is_valid():
                return Response({"error": "Invalid or expired onboarding invitation link."}, status=status.HTTP_400_BAD_REQUEST)
            institution = token_obj.institution

            permitted_designations = [
                str(d).strip() for d in (token_obj.allowed_designations or []) if str(d).strip()
            ]
            if not permitted_designations and token_obj.designation:
                permitted_designations = [token_obj.designation]

            submitted_designation = str(data.get('designation') or '').strip()
            if permitted_designations:
                permitted_lower = {d.lower() for d in permitted_designations}
                if not submitted_designation or submitted_designation in ('Faculty Member', 'Staff'):
                    data['designation'] = permitted_designations[0]
                elif submitted_designation.lower() not in permitted_lower:
                    return Response(
                        {"designation": "Selected designation is not permitted for this onboarding link."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            elif not submitted_designation:
                data['designation'] = token_obj.designation or 'Faculty Member'

            permitted_staff_types = [
                str(st).strip() for st in (token_obj.allowed_staff_types or []) if str(st).strip()
            ]
            if not permitted_staff_types and token_obj.staff_type:
                permitted_staff_types = [token_obj.staff_type]

            submitted_staff_type = str(data.get('staff_type') or '').strip()
            if permitted_staff_types and submitted_staff_type:
                permitted_st_upper = {st.upper() for st in permitted_staff_types}
                if submitted_staff_type.upper() not in permitted_st_upper:
                    return Response(
                        {"staff_type": "Selected staff category is not permitted for this onboarding link."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            permitted_departments = [
                str(dep).strip() for dep in (token_obj.allowed_departments or []) if str(dep).strip()
            ]
            if not permitted_departments and token_obj.department_id:
                permitted_departments = [str(token_obj.department_id)]

            submitted_dept = str(data.get('department') or '').strip()
            if permitted_departments and submitted_dept:
                if submitted_dept not in permitted_departments:
                    return Response(
                        {"department": "Selected department is not permitted for this onboarding link."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
        else:
            institution = resolve_request_institution(request, request.user)

        if not institution:
            return Response({"error": "An academic institution context is required."}, status=status.HTTP_400_BAD_REQUEST)

        source_mode = "PUBLIC_PORTAL" if token_obj else ("ADMIN_QUICK" if data.get('onboarding_mode') == 'QUICK' else "ADMIN_WIZARD")
        form_mode = data.get('onboarding_mode') or (token_obj.onboarding_mode if token_obj else "QUICK")

        from core.services.approval_engine import ApprovalService, get_staff_approval_config

        staff_approval_cfg = get_staff_approval_config(institution)
        token_requires_approval = (not getattr(token_obj, 'auto_approve', True)) if token_obj else False
        is_quick_mode = str(form_mode).upper().strip() == "QUICK"
        policy_requires_approval = bool(staff_approval_cfg.get('approval_enabled', False)) and (
            (not is_quick_mode) or bool(staff_approval_cfg.get('require_quick_approval', False))
        )
        requires_approval = token_requires_approval or policy_requires_approval
        auto_approve = not requires_approval

        result = ApprovalService.submit_request(
            institution=institution,
            domain="STAFF_ONBOARDING",
            payload=data,
            submitted_by=request.user if request.user.is_authenticated else None,
            source_mode=source_mode,
            form_mode=form_mode,
            source_token_type="StaffOnboardingToken" if token_obj else None,
            source_token_id=str(token_obj.id) if token_obj else None,
            token_obj=token_obj,
            auto_approve=auto_approve,
            approval_stages=staff_approval_cfg.get('approval_stages'),
        )
        return Response(result, status=status.HTTP_201_CREATED)


