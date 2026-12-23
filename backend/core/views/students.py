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
    notify_new_admission,
)
from core.middleware import detect_device_type, detect_device_info, get_client_ip
from core.authentication import FlexibleJWTAuthentication
from core.cache_utils import get_or_set_cached_data, invalidate_tenant_cache

logger = logging.getLogger(__name__)
User = get_user_model()


def _build_admission_approval_payload(
    data,
    inst=None,
    token_obj=None,
    source_mode='ADMIN_WIZARD',
    student_data=None,
    extra_user=None,
):
    """Build canonical STUDENT_ADMISSION payload shared across admin wizard and online portal."""
    from core.i18n_utils import clean_i18n_dict, extract_primary_i18n_text

    src = student_data if isinstance(student_data, dict) else data
    name_i18n = clean_i18n_dict(src.get('name_i18n') or data.get('name_i18n'))
    resolved_name = (
        str(src.get('name') or src.get('name_en') or data.get('name') or data.get('name_en') or '').strip()
        or extract_primary_i18n_text(name_i18n)
    )
    resolved_bn = str(src.get('bangla_name') or data.get('bangla_name') or '').strip() or name_i18n.get('bn', '')
    guardian_data = data.get('guardian_data') or data.get('guardian') or {}
    academic_data = data.get('academic_data') or {}

    target_class_name = (
        src.get('education_status')
        or data.get('education_status')
        or (token_obj.target_class.name if token_obj and token_obj.target_class else '')
        or 'General'
    )
    primary_guardian_name = (
        guardian_data.get('primary_guardian_name')
        or extract_primary_i18n_text(guardian_data.get('primary_guardian_name_i18n'))
        or guardian_data.get('father_name', '')
        or extract_primary_i18n_text(guardian_data.get('father_name_i18n'))
    )
    fallback_phone = getattr(extra_user, 'phone_number', '') if extra_user else ''
    primary_guardian_phone = (
        guardian_data.get('primary_guardian_phone')
        or guardian_data.get('guardian_phone')
        or guardian_data.get('father_phone')
        or fallback_phone
        or ''
    )

    reg_no = str(src.get('student_id_card_number') or data.get('student_id_card_number') or '').strip()
    resolved_session = academic_data.get('session_year') or (token_obj.session_year if token_obj else '')
    resolved_adm_date = academic_data.get('admission_date') or src.get('admission_date') or data.get('admission_date') or None
    if not reg_no and inst:
        from core.services.student_service import generate_next_registration_number
        reg_no = generate_next_registration_number(
            inst.id,
            session_year=resolved_session,
            admission_date=resolved_adm_date,
        )

    payload = {
        'name': resolved_name,
        'name_en': resolved_name,
        'bangla_name': resolved_bn,
        'name_i18n': name_i18n,
        'email': str(src.get('email') or src.get('student_email') or data.get('email') or data.get('student_email') or '').strip().lower() or None,
        'gender': src.get('gender') or data.get('gender') or 'MALE',
        'dob': src.get('dob') or data.get('dob') or None,
        'blood_group': src.get('blood_group') or data.get('blood_group') or '',
        'birth_certificate_no': src.get('birth_certificate_no') or data.get('birth_certificate_no') or '',
        'nid_no': src.get('nid_no') or data.get('nid_no') or '',
        'branch_id': src.get('branch') or src.get('branch_id') or data.get('branch') or data.get('branch_id'),
        'target_status': src.get('target_status') or data.get('target_status') or 'NON_RESIDENTIAL',
        'student_class_id': (
            (token_obj.target_class_id if token_obj else None)
            or src.get('student_class')
            or data.get('student_class')
        ),
        'class_name': target_class_name,
        'target_class_name': target_class_name,
        'education_status': src.get('education_status') or data.get('education_status') or target_class_name,
        'student_group_id': (
            (token_obj.target_group_id if token_obj else None)
            or src.get('student_group')
            or data.get('student_group')
        ),
        'section_id': src.get('section') or src.get('student_section') or data.get('section') or data.get('student_section'),
        'target_group_name': token_obj.target_group.name if token_obj and token_obj.target_group else '',
        'session_year': academic_data.get('session_year') or (token_obj.session_year if token_obj else ''),
        'present_address': data.get('present_address_data') or data.get('present_address') or {},
        'permanent_address': data.get('permanent_address_data') or data.get('permanent_address') or {},
        'academic_data': academic_data,
        'guardian': guardian_data,
        'primary_guardian_name': primary_guardian_name,
        'primary_guardian_phone': primary_guardian_phone,
        'primary_guardian_email': str(
            guardian_data.get('primary_guardian_email')
            or guardian_data.get('guardian_email')
            or src.get('primary_guardian_email')
            or data.get('primary_guardian_email')
            or ''
        ).strip().lower() or None,
        'roll_number': src.get('roll_number') or data.get('roll_number') or '',
        'student_id_card_number': reg_no,
        'monthly_fee': src.get('monthly_fee') if src.get('monthly_fee') is not None else data.get('monthly_fee'),
        'admission_date': resolved_adm_date,
        'admission_mode': (
            'QUICK'
            if str(src.get('admission_mode') or data.get('admission_mode') or '').upper().strip() == 'QUICK'
            else ('ONLINE_PORTAL' if source_mode == 'PUBLIC_PORTAL' else 'FULL')
        ),
    }
    if extra_user:
        payload['user_id'] = extra_user.id
    return payload


class StudentViewSet(viewsets.ModelViewSet):
    queryset = Student.objects.filter(is_deleted=False).select_related('details', 'student_class', 'section', 'student_group').distinct().order_by('roll_number', 'name_en')
    serializer_class = StudentSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin, HasSectionAccess]
    required_section_key = 'student_roster'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        show_trash = self.request.query_params.get('trash') == 'true'
        base_qs = Student.objects.filter(is_deleted=True) if show_trash else Student.objects.filter(is_deleted=False)
        base_qs = base_qs.select_related('user', 'details', 'student_class', 'section', 'student_group', 'institution').distinct()

        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id:
            base_qs = base_qs.filter(institution_id=tenant_id)
        elif not (getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser):
            if getattr(self, 'action', None) in ('retrieve', 'full_profile'):
                from core.services import resolve_user_linked_students
                linked_ids = [s.id for s in resolve_user_linked_students(user)]
                base_qs = base_qs.filter(id__in=linked_ids) if linked_ids else base_qs.none()
            else:
                base_qs = base_qs.none()

        # Optional class or group filter
        class_param = self.request.query_params.get('student_class') or self.request.query_params.get('class')
        if class_param and class_param != 'ALL':
            from django.db.models import Q
            try:
                base_qs = base_qs.filter(Q(student_class_id=class_param) | Q(student_class__name__iexact=class_param))
            except Exception:
                base_qs = base_qs.filter(student_class__name__iexact=class_param)

        group_param = self.request.query_params.get('student_group') or self.request.query_params.get('group')
        if group_param and group_param != 'ALL':
            from django.db.models import Q
            if str(group_param).isdigit():
                base_qs = base_qs.filter(
                    Q(student_group_id=int(group_param)) | 
                    Q(group_name__iexact=group_param) | 
                    Q(student_group__name__iexact=group_param)
                )
            else:
                base_qs = base_qs.filter(
                    Q(group_name__iexact=group_param) | 
                    Q(student_group__name__iexact=group_param)
                )

        # Search filter
        search_query = self.request.query_params.get('search') or self.request.query_params.get('q')
        if search_query:
            sq = search_query.strip()
            from django.db.models import Q
            base_qs = base_qs.filter(
                Q(name_en__icontains=sq) |
                Q(name__icontains=sq) |
                Q(bangla_name__icontains=sq) |
                Q(uniq_id__icontains=sq) |
                Q(student_id_card_number__icontains=sq) |
                Q(nid_no__icontains=sq) |
                Q(birth_certificate_no__icontains=sq)
            )

        return base_qs.order_by('roll_number', 'name_en')

    def get_permissions(self):
        if self.action == 'destroy':
            return [IsAuthenticated(), IsSuperAdmin()]
        return super().get_permissions()

    def destroy(self, request, *args, **kwargs):
        student = self.get_object()
        student_id = student.id
        inst_id = getattr(student, 'institution_id', None)
        uniq_id = getattr(student, 'uniq_id', '')
        student_name = student.name_en or student.name or ''
        with transaction.atomic():
            student.delete()
        if inst_id:
            invalidate_tenant_cache(str(inst_id))
        return Response(
            {
                "status": "success",
                "message": f"Student {student_name} ({uniq_id or student_id}) permanently deleted.",
            },
            status=status.HTTP_200_OK,
        )

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id:
            serializer.save(created_by=self.request.user, institution_id=tenant_id)
        else:
            serializer.save(created_by=self.request.user)

    @action(detail=False, methods=['get'], url_path='next-registration-number')
    def next_registration_number(self, request):
        """Return next sequential `<YEAR><4-DIGIT-SERIAL>` registration number preview."""
        from core.services.student_service import generate_next_registration_number

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        session_year = request.query_params.get('session_year')
        admission_date = request.query_params.get('admission_date')
        reg_no = generate_next_registration_number(
            tenant_id,
            session_year=session_year,
            admission_date=admission_date,
        )
        return Response({'registration_number': reg_no, 'year': reg_no[:4]}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='admission-submissions')
    def admission_submissions(self, request):
        """
        Unified list of all submitted student admission forms (both ApprovalRequest queue items
        across all statuses and directly enrolled Student records without duplicate rows).
        """
        from core.models import ApprovalRequest
        from core.i18n_utils import clean_i18n_dict, extract_primary_i18n_text

        user = request.user
        tenant_id = get_scoped_tenant_id(request) or getattr(user, 'institution_id', None)
        is_super = bool(user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN')
        if not tenant_id and not is_super:
            return Response([], status=status.HTTP_200_OK)

        status_filter = str(request.query_params.get('status') or 'ALL').strip().upper()
        mode_filter = str(request.query_params.get('mode') or 'ALL').strip().upper()
        search_q = str(request.query_params.get('search') or '').strip().lower()

        appr_qs = ApprovalRequest.objects.filter(domain='STUDENT_ADMISSION').select_related(
            'institution', 'submitted_by', 'reviewed_by'
        ).prefetch_related('attachments')
        if tenant_id:
            appr_qs = appr_qs.filter(institution_id=tenant_id)

        approvals = list(appr_qs.order_by('-created_at'))
        linked_student_ids = {
            str(a.target_object_id)
            for a in approvals
            if a.target_model == 'Student' and a.target_object_id
        }

        stu_qs = (
            Student.objects.filter(is_deleted=False)
            .select_related('student_class', 'section', 'student_group', 'branch', 'academic_detail', 'guardian_detail', 'details')
            .order_by('-created_at')
        )
        if tenant_id:
            stu_qs = stu_qs.filter(institution_id=tenant_id)
        if linked_student_ids:
            numeric_ids = [int(sid) for sid in linked_student_ids if str(sid).isdigit()]
            if numeric_ids:
                stu_qs = stu_qs.exclude(id__in=numeric_ids)

        students_by_id = {}
        if linked_student_ids:
            numeric_ids = [int(sid) for sid in linked_student_ids if str(sid).isdigit()]
            if numeric_ids:
                for linked_stu in Student.objects.filter(id__in=numeric_ids).select_related(
                    'student_class', 'section', 'branch', 'academic_detail', 'guardian_detail'
                ):
                    students_by_id[str(linked_stu.id)] = linked_stu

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
            linked_stu = students_by_id.get(str(req.target_object_id)) if req.target_object_id else None
            photo_att = next((att for att in req.attachments.all() if att.attachment_kind == 'PHOTO'), None)
            photo_url = (
                (_abs_url(linked_stu.photo) if linked_stu else '')
                or (_abs_url(photo_att.file) if photo_att else '')
                or str(meta.get('photo_url') or '')
            )
            name_i18n = clean_i18n_dict(payload.get('name_i18n') or meta.get('name_i18n'))
            display_name = (
                req.applicant_name
                or payload.get('name_en')
                or payload.get('name')
                or extract_primary_i18n_text(name_i18n)
                or 'Unnamed Applicant'
            )
            form_code = (
                (linked_stu.student_id_card_number if linked_stu else '')
                or str(payload.get('student_id_card_number') or meta.get('student_id_card_number') or '').strip()
            )
            records.append({
                'submission_id': f'appr_{req.id}',
                'record_kind': 'APPROVAL_REQUEST',
                'approval_request_id': str(req.id),
                'student_id': linked_stu.id if linked_stu else None,
                'tracking_code': req.tracking_code,
                'student_id_card_number': form_code,
                'uniq_id': linked_stu.uniq_id if linked_stu else '',
                'roll_number': (linked_stu.roll_number if linked_stu else None) or payload.get('roll_number') or None,
                'name': display_name,
                'bangla_name': payload.get('bangla_name') or meta.get('bangla_name') or '',
                'name_i18n': name_i18n,
                'class_name': (
                    (linked_stu.student_class.name if linked_stu and linked_stu.student_class else '')
                    or payload.get('class_name')
                    or meta.get('target_class')
                    or payload.get('education_status')
                    or ''
                ),
                'section_name': (
                    (linked_stu.section.section_name if linked_stu and linked_stu.section else '')
                    or payload.get('group_name')
                    or meta.get('target_group')
                    or ''
                ),
                'session_year': (
                    (linked_stu.academic_detail.session_year if linked_stu and hasattr(linked_stu, 'academic_detail') and linked_stu.academic_detail else '')
                    or payload.get('session_year')
                    or (payload.get('academic_data') or {}).get('session_year')
                    or meta.get('session_year')
                    or ''
                ),
                'branch_name': linked_stu.branch.name if linked_stu and linked_stu.branch else '',
                'guardian_name': payload.get('primary_guardian_name') or meta.get('guardian_name') or '',
                'guardian_phone': req.phone_number or payload.get('primary_guardian_phone') or meta.get('guardian_phone') or '',
                'guardian_email': payload.get('primary_guardian_email') or (payload.get('guardian') or {}).get('primary_guardian_email') or '',
                'student_email': payload.get('email') or '',
                'photo_url': photo_url,
                'form_mode': req.form_mode or payload.get('admission_mode') or 'FULL',
                'source_mode': req.source_mode or 'ADMIN_WIZARD',
                'status': req.status,
                'current_stage': req.current_stage,
                'total_stages': req.total_stages,
                'rejection_reason': req.rejection_reason or '',
                'submitted_at': req.created_at.isoformat() if req.created_at else '',
            })

        for stu in stu_qs:
            acad = getattr(stu, 'academic_detail', None)
            guard = getattr(stu, 'guardian_detail', None)
            det = getattr(stu, 'details', None)
            display_name = stu.name_en or stu.name or 'Unnamed Student'
            form_code = stu.student_id_card_number or stu.uniq_id or ''
            records.append({
                'submission_id': f'stu_{stu.id}',
                'record_kind': 'DIRECT_STUDENT',
                'approval_request_id': None,
                'student_id': stu.id,
                'tracking_code': stu.uniq_id or form_code,
                'student_id_card_number': form_code,
                'uniq_id': stu.uniq_id or '',
                'roll_number': stu.roll_number,
                'name': display_name,
                'bangla_name': stu.bangla_name or (det.name_bn if det else '') or '',
                'name_i18n': stu.name_i18n or {},
                'class_name': (stu.student_class.name if stu.student_class else '') or stu.education_status or '',
                'section_name': (stu.section.section_name if stu.section else '') or stu.group_name or '',
                'session_year': (acad.session_year if acad else '') or '',
                'branch_name': stu.branch.name if stu.branch else '',
                'guardian_name': (guard.primary_guardian_name if guard else '') or (guard.father_name if guard else '') or (det.guardian_name if det else '') or '',
                'guardian_phone': (guard.primary_guardian_phone if guard else '') or (guard.father_phone if guard else '') or (det.guardian_phone if det else '') or '',
                'guardian_email': (guard.primary_guardian_email if guard else '') or '',
                'student_email': stu.email or '',
                'photo_url': _abs_url(stu.photo) or ((det.photo if det else '') or ''),
                'form_mode': stu.admission_mode or 'FULL',
                'source_mode': 'ADMIN_QUICK' if stu.admission_mode == 'QUICK' else 'ADMIN_WIZARD',
                'status': 'DIRECT',
                'current_stage': 1,
                'total_stages': 1,
                'rejection_reason': '',
                'submitted_at': stu.created_at.isoformat() if stu.created_at else '',
            })

        if status_filter and status_filter != 'ALL':
            allowed_statuses = {s.strip() for s in status_filter.split(',') if s.strip()}
            records = [r for r in records if str(r.get('status', '')).upper() in allowed_statuses]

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
                    for k in ('name', 'bangla_name', 'tracking_code', 'student_id_card_number', 'uniq_id', 'guardian_phone', 'guardian_name', 'class_name')
                )
            ]

        records.sort(key=lambda item: item.get('submitted_at') or '', reverse=True)
        return Response(records, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='admission')
    def admission(self, request):
        from core.models import AdmissionInviteToken, AcademicInstitution
        from core.serializers import StudentAdmissionSerializer, StudentFullProfileSerializer
        from core.services.approval_engine import ApprovalService, get_admission_approval_config

        token_str = str(request.data.get('admission_token') or request.data.get('token') or '').strip()
        if token_str:
            token_obj = (
                AdmissionInviteToken.objects.filter(token__iexact=token_str)
                .select_related('institution', 'target_class', 'target_group')
                .first()
            )
            if not token_obj:
                return Response({'error': 'Invalid admission token.'}, status=status.HTTP_404_NOT_FOUND)
            if not token_obj.is_valid():
                return Response({'error': 'This admission link has expired or reached capacity.'}, status=status.HTTP_400_BAD_REQUEST)
            approval_cfg = get_admission_approval_config(token_obj.institution)
            if (not getattr(token_obj, 'auto_enroll', True)) or approval_cfg.get('approval_enabled', False):
                admission_payload = _build_admission_approval_payload(
                    request.data,
                    inst=token_obj.institution,
                    token_obj=token_obj,
                    source_mode='PUBLIC_PORTAL',
                )
                appr_res = ApprovalService.submit_request(
                    institution=token_obj.institution,
                    domain='STUDENT_ADMISSION',
                    source_mode='PUBLIC_PORTAL',
                    form_mode='FULL',
                    payload=admission_payload,
                    token_obj=token_obj,
                    submitted_by=request.user,
                    auto_approve=False,
                    approval_stages=approval_cfg.get('approval_stages'),
                )
                token_obj.applied_count = F('applied_count') + 1
                token_obj.save(update_fields=['applied_count'])
                return Response({
                    'success': True,
                    'message': 'Student admission application submitted successfully for review and approval.',
                    'approval_status': 'PENDING',
                    'approval_request_id': appr_res['approval_request_id'],
                    'tracking_code': appr_res['tracking_code'],
                    'current_stage': appr_res.get('current_stage', 1),
                    'total_stages': appr_res.get('total_stages', 1),
                    'approval_chain': appr_res.get('approval_chain', []),
                    'receipt': {
                        'tracking_code': appr_res['tracking_code'],
                        'approval_status': 'PENDING',
                        'name': admission_payload['name'],
                        'bangla_name': admission_payload['bangla_name'],
                        'name_i18n': admission_payload['name_i18n'],
                        'class_name': admission_payload['target_class_name'],
                        'education_status': admission_payload['target_class_name'],
                        'institution_name': token_obj.institution.name,
                        'submission_date': timezone.now().strftime('%Y-%m-%d'),
                        'session_year': admission_payload['session_year'],
                        'status': 'Pending Approval',
                        'current_stage': appr_res.get('current_stage', 1),
                        'total_stages': appr_res.get('total_stages', 1),
                    },
                }, status=status.HTTP_201_CREATED)

        serializer = StudentAdmissionSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            tenant_id = get_scoped_tenant_id(request)
            inst = (
                AcademicInstitution.objects.filter(id=tenant_id).first()
                if tenant_id
                else getattr(request.user, 'institution', None)
            )
            approval_cfg = get_admission_approval_config(inst)
            req_form_mode = (
                'QUICK'
                if str(request.data.get('admission_mode') or '').upper().strip() == 'QUICK'
                else 'FULL'
            )
            requires_approval_for_mode = bool(approval_cfg.get('approval_enabled', False)) and (
                req_form_mode != 'QUICK' or bool(approval_cfg.get('require_quick_approval', False))
            )
            if inst and requires_approval_for_mode:
                req_source_mode = 'ADMIN_WIZARD'
                admission_payload = _build_admission_approval_payload(
                    request.data,
                    inst=inst,
                    source_mode=req_source_mode,
                )
                appr_res = ApprovalService.submit_request(
                    institution=inst,
                    domain='STUDENT_ADMISSION',
                    source_mode=req_source_mode,
                    form_mode=req_form_mode,
                    payload=admission_payload,
                    submitted_by=request.user,
                    auto_approve=False,
                    approval_stages=approval_cfg.get('approval_stages'),
                )
                return Response({
                    'success': True,
                    'message': 'Student admission submitted for configured multi-stage approval.',
                    'approval_status': 'PENDING',
                    'approval_request_id': appr_res['approval_request_id'],
                    'tracking_code': appr_res['tracking_code'],
                    'current_stage': appr_res.get('current_stage', 1),
                    'total_stages': appr_res.get('total_stages', 1),
                    'approval_chain': appr_res.get('approval_chain', []),
                    'receipt': {
                        'tracking_code': appr_res['tracking_code'],
                        'approval_status': 'PENDING',
                        'name': admission_payload['name'],
                        'bangla_name': admission_payload['bangla_name'],
                        'name_i18n': admission_payload['name_i18n'],
                        'class_name': admission_payload['target_class_name'],
                        'education_status': admission_payload['target_class_name'],
                        'institution_name': inst.name,
                        'submission_date': timezone.now().strftime('%Y-%m-%d'),
                        'session_year': admission_payload['session_year'],
                        'status': 'Pending Approval',
                        'current_stage': appr_res.get('current_stage', 1),
                        'total_stages': appr_res.get('total_stages', 1),
                    },
                }, status=status.HTTP_201_CREATED)

            student = serializer.save()
            try:
                notify_new_admission(student)
            except Exception as notif_err:
                logger.error(f"[Admission Notification Error] {str(notif_err)}")
            res_serializer = StudentFullProfileSerializer(student, context={'request': request})
            return Response(res_serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['get', 'patch'], url_path='full-profile')
    def full_profile(self, request, pk=None):
        from core.serializers import StudentFullProfileSerializer
        student = self.get_object()
        if request.method == 'GET':
            serializer = StudentFullProfileSerializer(student, context={'request': request})
            return Response(serializer.data)
        elif request.method == 'PATCH':
            serializer = StudentFullProfileSerializer(student, data=request.data, partial=True, context={'request': request})
            if serializer.is_valid():
                student = serializer.save()
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='transfer-academic')
    def transfer_academic(self, request, pk=None):
        from core.services import transfer_student_academic
        from core.serializers import StudentTransferAcademicSerializer
        serializer = StudentTransferAcademicSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        result = transfer_student_academic(
            student_id=pk,
            target_department_id=serializer.validated_data.get('target_department_id'),
            target_class_id=serializer.validated_data.get('target_class_id'),
            target_section_id=serializer.validated_data.get('target_section_id'),
            target_group_id=serializer.validated_data.get('target_group_id'),
            target_room_id=serializer.validated_data.get('target_room_id'),
            transition_date=serializer.validated_data.get('transition_date'),
            transition_reason=serializer.validated_data.get('transition_reason', ''),
            performed_by=request.user
        )
        return Response(result, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='reset-password', permission_classes=[IsAuthenticated, IsInstitutionAdmin])
    @transaction.atomic
    def reset_password(self, request, pk=None):
        from core.services.password_service import reset_user_account_password
        from core.services.student_service import provision_admission_user_accounts

        student = self.get_object()
        if not student.user:
            provision_admission_user_accounts(
                student=student,
                institution=student.institution,
                student_email=student.email,
                performed_by=request.user,
                include_guardian_account=False,
            )
            student.refresh_from_db()

        new_password = request.data.get('new_password') or request.data.get('password')
        auto_generate = bool(request.data.get('auto_generate', False)) or not str(new_password or '').strip()
        payload = reset_user_account_password(
            student.user,
            new_password=new_password,
            auto_generate=auto_generate,
            performed_by=request.user,
            account_code=student.student_id_card_number or student.uniq_id or '',
            display_name=student.name_en or student.name or '',
            role_label='STUDENT',
        )
        payload['student_id'] = student.id
        return Response(payload, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='academic-history')
    def academic_history(self, request, pk=None):
        student = self.get_object()
        from core.serializers import StudentAcademicHistorySerializer
        history_records = student.academic_history.all().order_by('-start_date', '-created_at')
        serializer = StudentAcademicHistorySerializer(history_records, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='upload-document')
    def upload_document(self, request, pk=None):
        from core.serializers import StudentDocumentSerializer
        from django.contrib.auth import get_user_model
        User = get_user_model()
        student = self.get_object()
        serializer = StudentDocumentSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            creator = request.user if request.user and request.user.is_authenticated else User.objects.filter(is_superuser=True).first()
            if not creator:
                creator = User.objects.first()
            serializer.save(student=student, created_by=creator)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['patch', 'delete'], url_path=r'documents/(?P<doc_id>[^/.]+)')
    def manage_document(self, request, pk=None, doc_id=None):
        student = self.get_object()
        from core.models import StudentDocument
        try:
            doc = StudentDocument.objects.get(id=doc_id, student=student)
        except StudentDocument.DoesNotExist:
            return Response({"error": "Document not found"}, status=status.HTTP_404_NOT_FOUND)

        if request.method.lower() == 'delete':
            doc.delete()
            return Response({"status": "success", "message": "Document deleted successfully"}, status=status.HTTP_200_OK)

        elif request.method.lower() == 'patch':
            new_title = request.data.get('title')
            if new_title:
                doc.title = new_title.strip()
                doc.save(update_fields=['title'])
            return Response({"status": "success", "title": doc.title, "id": doc.id}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='metrics')
    def metrics(self, request):
        queryset = self.get_queryset()
        total_students = queryset.count()
        active_students = queryset.filter(status__iexact='active').count()

        from django.utils import timezone
        start_of_month = timezone.now().date().replace(day=1)
        new_admissions = queryset.filter(admission_date__gte=start_of_month).count()

        total_juz = 0
        hifz_count = 0
        students = list(queryset.prefetch_related('details'))
        for s in students:
            group = str(s.group_name or '').upper()
            is_hifz = any(w in group for w in ['HIFZ', 'NAZERA', 'SABAQ', 'QURAN', 'HALQA']) or not group
            if is_hifz:
                hifz_count += 1
                initial = getattr(s, 'details', None).initial_completed_juz if getattr(s, 'details', None) else 0
                total_juz += (initial or 0)
        
        avg_juz = round(total_juz / hifz_count, 1) if hifz_count > 0 else 0.0

        return Response({
            "total_students": total_students,
            "active_students": active_students,
            "new_admissions_this_month": new_admissions,
            "avg_juz_completed": avg_juz
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='bulk-action')
    def bulk_action(self, request):
        action_type = request.data.get('action')
        student_ids = request.data.get('student_ids', [])

        if not student_ids:
            return Response({"error": "No students selected"}, status=status.HTTP_400_BAD_REQUEST)

        queryset = self.get_queryset().filter(id__in=student_ids)

        from django.db import transaction
        try:
            with transaction.atomic():
                if action_type == 'transfer':
                    target_department_id = request.data.get('target_department_id')
                    target_class_id = request.data.get('target_class_id')
                    target_section_id = request.data.get('target_section_id')
                    target_group_id = request.data.get('target_group_id')
                    target_room_id = request.data.get('target_room_id')
                    transition_date = request.data.get('transition_date')
                    transition_reason = request.data.get('transition_reason', 'Bulk Academic Transfer')
                    from core.services import transfer_student_academic
                    success_count = 0
                    history_map = {}
                    errors = []
                    for s_id in student_ids:
                        try:
                            transfer_res = transfer_student_academic(
                                student_id=s_id,
                                target_department_id=target_department_id,
                                target_class_id=target_class_id,
                                target_section_id=target_section_id,
                                target_group_id=target_group_id,
                                target_room_id=target_room_id,
                                transition_date=transition_date,
                                transition_reason=transition_reason,
                                performed_by=request.user
                            )
                            if isinstance(transfer_res, dict) and transfer_res.get('history_id'):
                                history_map[str(s_id)] = transfer_res['history_id']
                            success_count += 1
                        except Exception as ex:
                            logger.warning(f"Error transferring student {s_id}: {ex}")
                            errors.append(f"Student #{s_id}: {str(ex)}")

                    if success_count == 0 and errors:
                        return Response({"error": f"Failed to transfer students: {errors[0]}"}, status=status.HTTP_400_BAD_REQUEST)
                    return Response(
                        {
                            "status": "success",
                            "message": f"Successfully transferred {success_count} student(s).",
                            "history_map": history_map,
                        },
                        status=status.HTTP_200_OK,
                    )
                elif action_type == 'assign_class':
                    target_class_id = request.data.get('target_class_id') or request.data.get('class_id')
                    if not target_class_id:
                        return Response({"error": "Class ID is required"}, status=status.HTTP_400_BAD_REQUEST)
                    from core.models import StudentClass
                    target_cls = StudentClass.objects.get(id=target_class_id, is_deleted=False)
                    for st in queryset:
                        st.student_class = target_cls
                        if st.section and st.section.student_class_id != target_cls.id:
                            st.section = None
                        st.save()
                elif action_type in ('assign_section', 'assign_group'):
                    target_section_id = request.data.get('target_section_id') or request.data.get('section_id') or request.data.get('target_group_id') or request.data.get('group_id')
                    target_section_name = request.data.get('section_name') or request.data.get('group_name')
                    from core.models import ClassSection
                    sec_obj = None
                    if target_section_id:
                        sec_obj = ClassSection.objects.filter(id=target_section_id, is_deleted=False).first()
                    elif target_section_name:
                        sec_obj = ClassSection.objects.filter(section_name__iexact=str(target_section_name).strip(), is_deleted=False).first()

                    if not sec_obj:
                        return Response({"error": "Valid section could not be resolved"}, status=status.HTTP_400_BAD_REQUEST)

                    for st in queryset:
                        st.section = sec_obj
                        st.group_name = sec_obj.section_name
                        if sec_obj.student_class_id and not st.student_class_id:
                            st.student_class = sec_obj.student_class
                        st.save()
                elif action_type == 'change_status':
                    status_val = request.data.get('status')
                    if not status_val:
                        return Response({"error": "Status is required"}, status=status.HTTP_400_BAD_REQUEST)
                    for st in queryset:
                        st.status = status_val.strip().title()
                        st.save()
                elif action_type == 'bulk_delete':
                    for st in queryset:
                        st.is_deleted = True
                        st.status = 'INACTIVE'
                        st.save()
                else:
                    return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)

            return Response({"status": "success", "message": f"Successfully performed bulk action: {action_type}"}, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=False, methods=['get'], url_path='guardian-lookup')
    def guardian_lookup(self, request):
        phone = request.query_params.get('phone')
        if not phone:
            return Response({"error": "Phone parameter is required"}, status=status.HTTP_400_BAD_REQUEST)
        
        import re
        cleaned_phone = re.sub(r'[^\d]', '', phone)
        if len(cleaned_phone) < 10:
            return Response({"siblings": [], "guardian": None})
            
        from django.db.models import Q
        from core.models import StudentGuardian, Student

        inst = getattr(request.user, 'institution', None)
        guardians = StudentGuardian.objects.filter(
            Q(primary_guardian_phone__contains=cleaned_phone) |
            Q(father_phone__contains=cleaned_phone) |
            Q(mother_phone__contains=cleaned_phone)
        ).select_related('student')
        if inst:
            guardians = guardians.filter(student__institution=inst)

        if not guardians.exists():
            return Response({"siblings": [], "guardian": None})

        first_guardian = guardians.first()

        sibling_students = Student.objects.filter(
            Q(guardian_detail__primary_guardian_phone__contains=cleaned_phone) |
            Q(guardian_detail__father_phone__contains=cleaned_phone) |
            Q(guardian_detail__mother_phone__contains=cleaned_phone),
            is_deleted=False
        )
        if inst:
            sibling_students = sibling_students.filter(institution=inst)
        sibling_students = sibling_students.distinct()
        
        siblings_data = []
        for s in sibling_students:
            siblings_data.append({
                "id": s.id,
                "name": s.name_en or s.name or "Unnamed",
                "name_i18n": s.name_i18n or {},
                "roll": s.roll_number or "",
                "group_name": s.group_name or ""
            })
            
        guardian_data = {
            "father_name": first_guardian.father_name or "",
            "father_name_i18n": first_guardian.father_name_i18n or {},
            "father_phone": first_guardian.father_phone or "",
            "father_occupation": first_guardian.father_occupation or "",
            "father_occupation_i18n": first_guardian.father_occupation_i18n or {},
            "mother_name": first_guardian.mother_name or "",
            "mother_name_i18n": first_guardian.mother_name_i18n or {},
            "mother_phone": first_guardian.mother_phone or "",
            "mother_occupation": first_guardian.mother_occupation or "",
            "mother_occupation_i18n": first_guardian.mother_occupation_i18n or {},
            "primary_guardian_name": first_guardian.primary_guardian_name or "",
            "primary_guardian_name_i18n": first_guardian.primary_guardian_name_i18n or {},
            "primary_guardian_phone": first_guardian.primary_guardian_phone or "",
            "primary_guardian_email": first_guardian.primary_guardian_email or "",
            "guardian_relation": first_guardian.guardian_relation or "",
            "guardian_relation_i18n": first_guardian.guardian_relation_i18n or {},
            "guardian_nid": first_guardian.guardian_nid or "",
            "emergency_contact_phone": first_guardian.emergency_contact_phone or ""
        }
        
        return Response({
            "siblings": siblings_data,
            "guardian": guardian_data
        })

    @action(detail=False, methods=['get'], url_path=r'verify-admission/(?P<student_id>[^/]+)', permission_classes=[AllowAny], authentication_classes=[])
    def verify_admission(self, request, student_id=None):
        from core.models import Student
        from django.db.models import Q
        
        try:
            student = Student.objects.filter(
                Q(uniq_id=student_id) | 
                Q(id=student_id if student_id.isdigit() else -1) |
                Q(student_id_card_number=student_id)
            ).first()
        except Exception:
            student = None
            
        if not student:
            return Response({"error": "Student not found"}, status=status.HTTP_404_NOT_FOUND)
            
        return Response({
            "name": student.name_en or student.name or "Unnamed",
            "bangla_name": student.bangla_name or "",
            "uniq_id": student.uniq_id or "",
            "enrollment_date": student.admission_date or student.created_at.strftime('%Y-%m-%d') if student.created_at else "",
            "department": student.group_name or "",
            "status": student.status or "Active"
        }, status=status.HTTP_200_OK)


class AdmissionInviteTokenViewSet(viewsets.ModelViewSet):
    queryset = AdmissionInviteToken.objects.all().select_related('institution', 'target_class', 'target_group', 'created_by')
    serializer_class = AdmissionInviteTokenSerializer
    permission_classes = [IsAuthenticated, HasSectionAccess]
    required_section_key = 'student_admission'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        tenant_id = get_scoped_tenant_id(self.request)
        qs = self.queryset
        if tenant_id:
            qs = qs.filter(institution_id=tenant_id)
        elif not (getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser):
            if user.institution_id:
                qs = qs.filter(institution_id=user.institution_id)
            else:
                qs = qs.filter(created_by=user)
        return qs

    def get_permissions(self):
        if self.action == 'destroy':
            return [IsAuthenticated(), IsSuperAdmin()]
        return super().get_permissions()

    def destroy(self, request, *args, **kwargs):
        student = self.get_object()
        student_id = student.id
        inst_id = getattr(student, 'institution_id', None)
        uniq_id = getattr(student, 'uniq_id', '')
        student_name = student.name_en or student.name or ''
        with transaction.atomic():
            student.delete()
        if inst_id:
            invalidate_tenant_cache(str(inst_id))
        return Response(
            {
                "status": "success",
                "message": f"Student {student_name} ({uniq_id or student_id}) permanently deleted.",
            },
            status=status.HTTP_200_OK,
        )

    def perform_create(self, serializer):
        user = self.request.user
        tenant_id = get_scoped_tenant_id(self.request) or user.institution_id
        if not tenant_id:
            from core.models import AcademicInstitution
            inst = AcademicInstitution.objects.first()
            tenant_id = inst.id if inst else None

        # Generate unique token
        generated_token = f"ADM-{uuid.uuid4().hex[:8].upper()}"
        while AdmissionInviteToken.objects.filter(token=generated_token).exists():
            generated_token = f"ADM-{uuid.uuid4().hex[:8].upper()}"

        serializer.save(
            token=generated_token,
            institution_id=tenant_id,
            created_by=user
        )

    @action(detail=True, methods=['post'], url_path='toggle-active')
    def toggle_active(self, request, pk=None):
        token_obj = self.get_object()
        token_obj.is_active = not token_obj.is_active
        token_obj.save(update_fields=['is_active'])
        return Response({
            'status': 'success',
            'is_active': token_obj.is_active,
            'message': f"Token {'activated' if token_obj.is_active else 'paused'} successfully."
        })


class PublicAdmissionVerifyView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        token_str = request.query_params.get('token', '').strip()
        if not token_str:
            return Response({'error': 'Admission token is required.'}, status=status.HTTP_400_BAD_REQUEST)

        token_obj = AdmissionInviteToken.objects.filter(token__iexact=token_str).select_related('institution', 'target_class').first()
        if not token_obj:
            return Response({'error': 'Invalid or expired admission link/QR code.'}, status=status.HTTP_404_NOT_FOUND)

        if not token_obj.is_valid():
            return Response({
                'error': 'This admission campaign is currently inactive, expired, or has reached max applications limit.',
                'is_valid': False,
                'token': token_str,
                'title': token_obj.title
            }, status=status.HTTP_400_BAD_REQUEST)

        serializer = PublicAdmissionVerifySerializer(token_obj)
        return Response(serializer.data, status=status.HTTP_200_OK)


class AuthenticatedOnlineAdmissionApplyView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        user = request.user
        token_str = request.data.get('token', '').strip()
        if not token_str:
            return Response({'error': 'Admission token is required.'}, status=status.HTTP_400_BAD_REQUEST)

        token_obj = AdmissionInviteToken.objects.filter(token__iexact=token_str).select_related('institution', 'target_class', 'target_group').first()
        if not token_obj:
            return Response({'error': 'Invalid admission token.'}, status=status.HTTP_404_NOT_FOUND)

        if not token_obj.is_valid():
            return Response({'error': 'This admission link has expired or reached capacity.'}, status=status.HTTP_400_BAD_REQUEST)

        # Prepare Student Data (supports both nested online portal keys and flat wizard keys)
        from core.i18n_utils import clean_i18n_dict, extract_primary_i18n_text

        inst = token_obj.institution
        student_data = request.data.get('student') if isinstance(request.data.get('student'), dict) else request.data
        guardian_data = (
            request.data.get('guardian')
            if isinstance(request.data.get('guardian'), dict)
            else (request.data.get('guardian_data') if isinstance(request.data.get('guardian_data'), dict) else {})
        )
        academic_data = (
            request.data.get('academic_data')
            if isinstance(request.data.get('academic_data'), dict)
            else (request.data.get('academic') if isinstance(request.data.get('academic'), dict) else {})
        )
        present_address_data = (
            request.data.get('present_address')
            if isinstance(request.data.get('present_address'), dict)
            else (request.data.get('present_address_data') if isinstance(request.data.get('present_address_data'), dict) else {})
        )
        permanent_address_data = (
            request.data.get('permanent_address')
            if isinstance(request.data.get('permanent_address'), dict)
            else (request.data.get('permanent_address_data') if isinstance(request.data.get('permanent_address_data'), dict) else {})
        )

        student_name_i18n = clean_i18n_dict(student_data.get('name_i18n'))
        raw_student_name = student_data.get('name', '').strip() if isinstance(student_data.get('name'), str) else ''
        raw_student_name_en = student_data.get('name_en', '').strip() if isinstance(student_data.get('name_en'), str) else ''
        resolved_student_name = raw_student_name or raw_student_name_en or extract_primary_i18n_text(student_name_i18n)
        resolved_bangla_name = (student_data.get('bangla_name') or '').strip() or student_name_i18n.get('bn', '')

        present_street_i18n = clean_i18n_dict(present_address_data.get('street_address_i18n'))
        perm_street_i18n = clean_i18n_dict(permanent_address_data.get('street_address_i18n'))

        # Resolve target placement
        student_class_id = token_obj.target_class_id or student_data.get('student_class') or request.data.get('student_class')
        student_group_id = token_obj.target_group_id or student_data.get('student_group') or request.data.get('student_group')
        section_id = student_data.get('section') or student_data.get('student_section') or request.data.get('section')
        branch_id = student_data.get('branch') or student_data.get('branch_id') or request.data.get('branch')
        target_class_label = (
            student_data.get('education_status')
            or request.data.get('education_status')
            or (token_obj.target_class.name if token_obj.target_class else 'General')
        )

        # Route through Unified Approval Workflow Engine when token disables auto_enroll OR policy requires approval
        from core.services.approval_engine import ApprovalService, get_admission_approval_config

        approval_cfg = get_admission_approval_config(inst)
        if (not getattr(token_obj, 'auto_enroll', True)) or approval_cfg.get('approval_enabled', False):
            admission_payload = _build_admission_approval_payload(
                request.data,
                inst=inst,
                token_obj=token_obj,
                source_mode='PUBLIC_PORTAL',
                student_data=student_data,
                extra_user=user,
            )
            # Preserve pre-resolved IDs from the authenticated portal flow
            admission_payload.update({
                'branch_id': branch_id,
                'student_class_id': student_class_id,
                'class_name': target_class_label,
                'target_class_name': target_class_label,
                'education_status': target_class_label,
                'student_group_id': student_group_id,
                'section_id': section_id,
            })

            appr_res = ApprovalService.submit_request(
                institution=inst,
                domain='STUDENT_ADMISSION',
                source_mode='PUBLIC_PORTAL',
                form_mode='FULL',
                payload=admission_payload,
                token_obj=token_obj,
                submitted_by=user,
                auto_approve=False,
                approval_stages=approval_cfg.get('approval_stages'),
            )

            token_obj.applied_count = F('applied_count') + 1
            token_obj.save(update_fields=['applied_count'])
            token_obj.refresh_from_db()

            return Response({
                'success': True,
                'message': 'Student admission application submitted successfully for review and approval.',
                'approval_status': 'PENDING',
                'approval_request_id': appr_res['approval_request_id'],
                'tracking_code': appr_res['tracking_code'],
                'current_stage': appr_res.get('current_stage', 1),
                'total_stages': appr_res.get('total_stages', 1),
                'approval_chain': appr_res.get('approval_chain', []),
                'receipt': {
                    'approval_status': 'PENDING',
                    'approval_request_id': appr_res['approval_request_id'],
                    'tracking_code': appr_res['tracking_code'],
                    'name': admission_payload['name'],
                    'bangla_name': admission_payload['bangla_name'],
                    'name_i18n': admission_payload['name_i18n'],
                    'class_name': target_class_label,
                    'education_status': target_class_label,
                    'institution_name': inst.name,
                    'submission_date': timezone.now().strftime('%Y-%m-%d'),
                    'session_year': admission_payload['session_year'],
                    'applicant_email': user.email or user.phone_number,
                    'status': 'Pending Approval',
                    'current_stage': appr_res.get('current_stage', 1),
                    'total_stages': appr_res.get('total_stages', 1),
                }
            }, status=status.HTTP_201_CREATED)

        # Create Addresses (Auto-Enroll Flow)
        present_addr = None
        if present_address_data and any(present_address_data.values()):
            present_addr = Address.objects.create(
                address_type='PRESENT',
                street_address=present_address_data.get('street_address', '') or extract_primary_i18n_text(present_street_i18n),
                street_address_i18n=present_street_i18n,
                post_office=present_address_data.get('post_office', ''),
                post_code=present_address_data.get('post_code') or present_address_data.get('postal_code', ''),
                thana_or_upazila=present_address_data.get('thana_or_upazila', ''),
                district=present_address_data.get('district', ''),
                division=present_address_data.get('division', ''),
                latitude=present_address_data.get('latitude'),
                longitude=present_address_data.get('longitude'),
                map_place_id=present_address_data.get('map_place_id', ''),
                created_by=user
            )

        perm_addr = None
        if permanent_address_data and any(permanent_address_data.values()):
            perm_addr = Address.objects.create(
                address_type='PERMANENT',
                street_address=(
                    permanent_address_data.get('perm_street')
                    or permanent_address_data.get('street_address', '')
                    or extract_primary_i18n_text(perm_street_i18n)
                ),
                street_address_i18n=perm_street_i18n,
                post_office=permanent_address_data.get('perm_post_office') or permanent_address_data.get('post_office', ''),
                post_code=permanent_address_data.get('perm_post_code') or permanent_address_data.get('post_code') or permanent_address_data.get('postal_code', ''),
                thana_or_upazila=permanent_address_data.get('perm_thana') or permanent_address_data.get('thana_or_upazila', ''),
                district=permanent_address_data.get('perm_district') or permanent_address_data.get('district', ''),
                division=permanent_address_data.get('perm_division') or permanent_address_data.get('division', ''),
                latitude=permanent_address_data.get('latitude'),
                longitude=permanent_address_data.get('longitude'),
                map_place_id=permanent_address_data.get('map_place_id', ''),
                created_by=user
            )

        student_email_val = str(
            student_data.get('email') or student_data.get('student_email') or request.data.get('email') or ''
        ).strip().lower() or None
        guardian_email_val = str(
            guardian_data.get('primary_guardian_email')
            or guardian_data.get('guardian_email')
            or request.data.get('primary_guardian_email')
            or ''
        ).strip().lower() or None

        # Create Student
        student = Student.objects.create(
            institution=inst,
            name=resolved_student_name,
            name_en=resolved_student_name,
            bangla_name=resolved_bangla_name,
            name_i18n=student_name_i18n,
            email=student_email_val,
            gender=student_data.get('gender', 'MALE'),
            dob=student_data.get('dob') or None,
            blood_group=student_data.get('blood_group') or None,
            birth_certificate_no=student_data.get('birth_certificate_no', ''),
            nid_no=student_data.get('nid_no', ''),
            branch_id=branch_id or None,
            target_status=student_data.get('target_status') or request.data.get('target_status', 'NON_RESIDENTIAL'),
            student_class_id=student_class_id or None,
            student_group_id=student_group_id or None,
            section_id=section_id or None,
            education_status=target_class_label,
            present_address=present_addr,
            permanent_address=perm_addr,
            admission_date=timezone.now().date(),
            admission_mode='FULL',
            status='Active',
            created_by=user
        )

        # Create StudentAcademicDetail
        if academic_data:
            StudentAcademicDetail.objects.create(
                student=student,
                session_year=academic_data.get('session_year') or token_obj.session_year or '',
                previous_school_name=academic_data.get('previous_school_name', ''),
                previous_school_name_i18n=clean_i18n_dict(academic_data.get('previous_school_name_i18n')),
                previous_school_address=academic_data.get('previous_school_address', ''),
                previous_school_address_i18n=clean_i18n_dict(academic_data.get('previous_school_address_i18n')),
                previous_class=academic_data.get('previous_class', ''),
                previous_class_i18n=clean_i18n_dict(academic_data.get('previous_class_i18n')),
                previous_roll_number=academic_data.get('previous_roll_number', ''),
                previous_passing_year=academic_data.get('previous_passing_year', ''),
                previous_grade=academic_data.get('previous_grade', ''),
                previous_average=academic_data.get('previous_average', ''),
                previous_study_details=academic_data.get('previous_study_details', ''),
                previous_study_details_i18n=clean_i18n_dict(academic_data.get('previous_study_details_i18n')),
                tc_number=academic_data.get('tc_number', ''),
                created_by=user
            )

        # Create StudentGuardian
        StudentGuardian.objects.create(
            student=student,
            father_name=guardian_data.get('father_name', ''),
            father_name_i18n=clean_i18n_dict(guardian_data.get('father_name_i18n')),
            father_phone=guardian_data.get('father_phone', ''),
            father_occupation=guardian_data.get('father_occupation', ''),
            father_occupation_i18n=clean_i18n_dict(guardian_data.get('father_occupation_i18n')),
            mother_name=guardian_data.get('mother_name', ''),
            mother_name_i18n=clean_i18n_dict(guardian_data.get('mother_name_i18n')),
            mother_phone=guardian_data.get('mother_phone', ''),
            mother_occupation=guardian_data.get('mother_occupation', ''),
            mother_occupation_i18n=clean_i18n_dict(guardian_data.get('mother_occupation_i18n')),
            primary_guardian_name=guardian_data.get('primary_guardian_name', '') or guardian_data.get('father_name', ''),
            primary_guardian_name_i18n=clean_i18n_dict(guardian_data.get('primary_guardian_name_i18n')) or clean_i18n_dict(guardian_data.get('father_name_i18n')),
            primary_guardian_phone=guardian_data.get('primary_guardian_phone', '') or guardian_data.get('guardian_phone', '') or guardian_data.get('father_phone', '') or (user.phone_number or ''),
            primary_guardian_email=guardian_email_val,
            guardian_relation=guardian_data.get('guardian_relation', 'Father') or 'Father',
            guardian_relation_i18n=clean_i18n_dict(guardian_data.get('guardian_relation_i18n')),
            guardian_nid=guardian_data.get('guardian_nid', ''),
            emergency_contact_phone=guardian_data.get('emergency_contact_phone', '') or guardian_data.get('guardian_phone', ''),
            created_by=user
        )

        # Link GuardianProfile to applicant User if guardian role & provision both Student + Guardian accounts
        if hasattr(user, 'guardian_profile'):
            user.guardian_profile.students.add(student)
        elif not getattr(user, 'is_staff', False):
            gp, _ = GuardianProfile.objects.get_or_create(user=user, defaults={'name_en': guardian_data.get('primary_guardian_name') or user.name or user.phone_number})
            gp.students.add(student)

        provisioned_accounts = None
        try:
            from core.services.student_service import provision_admission_user_accounts
            provisioned_accounts = provision_admission_user_accounts(
                student=student,
                institution=inst,
                student_email=student.email,
                guardian_email=guardian_email_val or (getattr(user, 'email', '') if not getattr(user, 'is_staff', False) else ''),
                guardian_name=guardian_data.get('primary_guardian_name') or guardian_data.get('father_name') or getattr(user, 'name', ''),
                guardian_phone=guardian_data.get('primary_guardian_phone') or guardian_data.get('guardian_phone') or guardian_data.get('father_phone') or getattr(user, 'phone_number', ''),
                performed_by=user,
            )
        except Exception as acc_err:
            logger.warning(f"[Online Admission Account Provisioning] {acc_err}")

        # Increment token applied count
        token_obj.applied_count = F('applied_count') + 1
        token_obj.save(update_fields=['applied_count'])
        token_obj.refresh_from_db()

        try:
            notify_new_admission(student)
        except Exception as notif_err:
            logger.error(f"[Full Online Admission Notification Error] {str(notif_err)}")

        return Response({
            'success': True,
            'id': student.id,
            'student_id': student.id,
            'uniq_id': student.uniq_id,
            'provisioned_accounts': provisioned_accounts,
            'message': 'Student online admission completed successfully.',
            'receipt': {
                'student_id': student.id,
                'uniq_id': student.uniq_id,
                'name': student.name_en or student.name,
                'bangla_name': student.bangla_name,
                'name_i18n': student.name_i18n,
                'email': student.email or '',
                'roll_number': student.roll_number,
                'class_name': student.student_class.name if student.student_class else "General",
                'education_status': student.education_status or (student.student_class.name if student.student_class else "General"),
                'institution_name': inst.name,
                'admission_date': student.admission_date.strftime('%Y-%m-%d'),
                'session_year': token_obj.session_year,
                'applicant_email': user.email or user.phone_number,
                'provisioned_accounts': provisioned_accounts,
                'status': student.status
            }
        }, status=status.HTTP_201_CREATED)


class AuthenticatedOnlineAdmissionMediaView(APIView):
    """
    Allows an authenticated online applicant / guardian to upload profile photo or
    supporting documents immediately after online submission (for auto_enroll tokens).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from core.models import Student, StudentDocument
        student_id = request.data.get('student_id')
        if not student_id:
            return Response({'error': 'student_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        student = Student.objects.filter(id=student_id, is_deleted=False).first()
        if not student:
            return Response({'error': 'Student record not found.'}, status=status.HTTP_404_NOT_FOUND)

        user = request.user
        is_creator = bool(student.created_by_id and student.created_by_id == user.id)
        is_linked_guardian = bool(
            hasattr(user, 'guardian_profile')
            and user.guardian_profile.students.filter(id=student.id).exists()
        )
        is_admin = bool(user.is_superuser or getattr(user, 'is_staff', False))

        if not (is_creator or is_linked_guardian or is_admin):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        if 'photo' in request.FILES:
            student.photo = request.FILES['photo']
            student.save(update_fields=['photo'])
            photo_url = student.photo.url if student.photo else ''
            if photo_url and not str(photo_url).startswith('http'):
                photo_url = request.build_absolute_uri(photo_url)
            return Response({'success': True, 'photo_url': photo_url}, status=status.HTTP_200_OK)

        uploaded_doc = request.FILES.get('file')
        if not uploaded_doc:
            return Response({'error': 'No photo or file provided.'}, status=status.HTTP_400_BAD_REQUEST)

        doc_type = str(request.data.get('doc_type') or 'OTHER')[:30]
        title = str(request.data.get('title') or uploaded_doc.name or 'Document')[:255]
        doc = StudentDocument.objects.create(
            student=student,
            doc_type=doc_type,
            title=title,
            file=uploaded_doc,
            created_by=user,
        )
        return Response({'success': True, 'document_id': doc.id}, status=status.HTTP_201_CREATED)



