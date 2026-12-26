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
)
from core.middleware import detect_device_type, detect_device_info, get_client_ip
from core.authentication import FlexibleJWTAuthentication
from core.cache_utils import get_or_set_cached_data, invalidate_tenant_cache

logger = logging.getLogger(__name__)
User = get_user_model()


def _enforce_academy_entity_quota(request, target_inst, current_count, quota_field, entity_label):
    if not target_inst:
        return
    is_super = request.user.is_superuser or getattr(request.user, 'user_type', '').upper() == 'SUPER_ADMIN'
    limit = getattr(target_inst, quota_field, None)
    if limit is None:
        return
    if current_count >= limit:
        if not is_super:
            raise serializers.ValidationError({
                "non_field_errors": [
                    f"{entity_label} quota limit reached for {target_inst.name}. Maximum allowed is {limit}."
                ]
            })
        setattr(target_inst, quota_field, current_count + 1)
        target_inst.save(update_fields=[quota_field])

class ClassSectionViewSet(viewsets.ModelViewSet):
    queryset = ClassSection.objects.filter(is_deleted=False).select_related('student_class', 'branch', 'class_teacher__user').order_by('student_class__order_rank', 'section_name')
    serializer_class = ClassSectionSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin]
    required_section_key = 'class_sections'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        show_trash = self.request.query_params.get('trash') == 'true'
        qs = ClassSection.objects.filter(is_deleted=True) if show_trash else ClassSection.objects.filter(is_deleted=False)

        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            qs = qs.filter(Q(student_class__institution_id=tenant_id) | Q(branch__institution_id=tenant_id))
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            qs = qs.none()

        dept_id = self.request.query_params.get('department')
        if dept_id and str(dept_id).upper() != 'ALL':
            qs = qs.filter(student_class__department_id=dept_id)

        class_id = self.request.query_params.get('class') or self.request.query_params.get('student_class')
        if class_id and str(class_id).upper() != 'ALL':
            qs = qs.filter(student_class_id=class_id)

        branch_id = self.request.query_params.get('branch')
        if branch_id and str(branch_id).upper() != 'ALL':
            qs = qs.filter(branch_id=branch_id)

        section_type = self.request.query_params.get('section_type')
        if section_type and str(section_type).upper() != 'ALL':
            qs = qs.filter(section_type=section_type)

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(section_name__icontains=search) |
                Q(room_number__icontains=search) |
                Q(student_class__name__icontains=search)
            )

        return qs.select_related('student_class', 'branch', 'class_teacher__user').order_by('student_class__order_rank', 'section_name')

    def perform_create(self, serializer):
        user = self.request.user
        is_super = user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'
        student_class = serializer.validated_data.get('student_class')
        branch = serializer.validated_data.get('branch')
        scoped_tid = get_scoped_tenant_id(self.request)
        if not is_super and scoped_tid:
            if student_class and str(getattr(student_class, 'institution_id', '')) != str(scoped_tid):
                raise serializers.ValidationError({"student_class": "Selected class does not belong to your institution."})
            if branch and str(getattr(branch, 'institution_id', '')) != str(scoped_tid):
                raise serializers.ValidationError({"branch": "Selected branch does not belong to your institution."})
        tenant_id = (
            getattr(student_class, 'institution_id', None)
            or getattr(branch, 'institution_id', None)
            or (scoped_tid if scoped_tid and str(scoped_tid).upper() != 'ALL' else None)
            or getattr(user, 'institution_id', None)
        )
        target_inst = AcademicInstitution.objects.filter(id=tenant_id, is_deleted=False).first() if tenant_id else None
        if target_inst:
            current_count = ClassSection.objects.filter(
                student_class__institution=target_inst,
                is_deleted=False,
            ).count()
            _enforce_academy_entity_quota(self.request, target_inst, current_count, 'max_sections', 'Section')
        serializer.save()

    @action(detail=False, methods=['get'], url_path='metrics')
    def metrics(self, request):
        is_super = request.user.is_superuser or getattr(request.user, 'user_type', '').upper() == 'SUPER_ADMIN'
        tenant_id = get_scoped_tenant_id(request)
        if not tenant_id and not is_super:
            tenant_id = getattr(request.user, 'institution_id', None)

        sec_qs = ClassSection.objects.filter(is_deleted=False)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            sec_qs = sec_qs.filter(Q(student_class__institution_id=tenant_id) | Q(branch__institution_id=tenant_id))
        elif not is_super:
            sec_qs = sec_qs.none()

        total_sections = sec_qs.count()
        from django.db.models import Sum
        total_capacity = sec_qs.aggregate(total=Sum('max_capacity'))['total'] or 0
        total_enrolled = Student.objects.filter(section__in=sec_qs, is_deleted=False).count()
        occupancy_rate = round((total_enrolled / total_capacity * 100), 1) if total_capacity > 0 else 0.0

        return Response({
            "total_sections": total_sections,
            "total_capacity": total_capacity,
            "total_enrolled": total_enrolled,
            "occupancy_rate": occupancy_rate
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='delete-with-migration')
    def delete_with_migration(self, request, pk=None):
        from core.services import delete_section_with_migration
        target_section_id = request.data.get('target_section_id')
        result = delete_section_with_migration(
            source_section_id=pk,
            target_section_id=target_section_id,
            performed_by=request.user
        )
        return Response(result, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        has_students = Student.objects.filter(section=instance, is_deleted=False).exists()
        if has_students:
            return Response({
                "error": f"Section '{instance.section_name}' has active students assigned. Please use 'delete-with-migration' to safely migrate them."
            }, status=status.HTTP_400_BAD_REQUEST)
        instance.is_deleted = True
        instance.is_active = False
        instance.save(update_fields=['is_deleted', 'is_active', 'updated_at'])
        return Response({"status": "success", "message": f"Section '{instance.section_name}' has been soft-deleted."}, status=status.HTTP_200_OK)


class ClassPeriodSlotViewSet(viewsets.ModelViewSet):
    queryset = ClassPeriodSlot.objects.filter(is_deleted=False).select_related('institution', 'branch', 'department', 'student_class', 'section').order_by('period_order', 'start_time')
    serializer_class = ClassPeriodSlotSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin]
    required_section_key = 'class_period_slots'

    @staticmethod
    def _is_valid_uuid(raw_val):
        if not raw_val:
            return False
        try:
            uuid.UUID(str(raw_val))
            return True
        except (ValueError, TypeError, AttributeError):
            return False

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        show_trash = self.request.query_params.get('trash') == 'true'
        qs = ClassPeriodSlot.objects.filter(is_deleted=True) if show_trash else ClassPeriodSlot.objects.filter(is_deleted=False)

        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            if not self._is_valid_uuid(tenant_id):
                return self.queryset.none()
            qs = qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            qs = qs.none()

        dept_id = self.request.query_params.get('department')
        if dept_id and dept_id != 'ALL' and self._is_valid_uuid(dept_id):
            qs = qs.filter(Q(department_id=dept_id) | Q(student_class__department_id=dept_id))

        class_id = self.request.query_params.get('class') or self.request.query_params.get('student_class')
        if class_id and class_id != 'ALL' and self._is_valid_uuid(class_id):
            qs = qs.filter(student_class_id=class_id)

        section_id = self.request.query_params.get('section')
        if section_id and section_id != 'ALL' and self._is_valid_uuid(section_id):
            qs = qs.filter(section_id=section_id)

        branch_id = self.request.query_params.get('branch')
        if branch_id and branch_id != 'ALL' and self._is_valid_uuid(branch_id):
            qs = qs.filter(branch_id=branch_id)

        teacher_id = self.request.query_params.get('teacher')
        if teacher_id and teacher_id != 'ALL' and self._is_valid_uuid(teacher_id):
            qs = qs.filter(teacher_id=teacher_id)

        slot_type = self.request.query_params.get('slot_type')
        if slot_type and slot_type != 'ALL':
            qs = qs.filter(slot_type=slot_type)

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(period_name__icontains=search) |
                Q(department__name__icontains=search) |
                Q(student_class__name__icontains=search) |
                Q(section__section_name__icontains=search) |
                Q(teacher__user__first_name__icontains=search) |
                Q(teacher__user__last_name__icontains=search) |
                Q(teacher__user__name__icontains=search) |
                Q(teacher__user__name_en__icontains=search)
            )

        return qs.select_related('institution', 'branch', 'department', 'student_class', 'section', 'teacher', 'teacher__user').order_by('period_order', 'start_time')

    def perform_create(self, serializer):
        user = self.request.user
        is_super = user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() == 'ALL':
            tenant_id = None
        if not tenant_id:
            tenant_id = getattr(user, 'institution_id', None)
        if not is_super and tenant_id:
            for fk_field in ('student_class', 'section', 'department', 'branch'):
                fk_obj = serializer.validated_data.get(fk_field)
                fk_inst = getattr(fk_obj, 'institution_id', None) if fk_obj else None
                if fk_inst and str(fk_inst) != str(tenant_id):
                    raise serializers.ValidationError({fk_field: f"Selected {fk_field} does not belong to your institution."})
        if tenant_id:
            serializer.save(institution_id=tenant_id)
        elif is_super:
            first_inst = AcademicInstitution.objects.filter(is_deleted=False).first()
            if not first_inst:
                raise serializers.ValidationError({"institution": "Active institution scope is required."})
            serializer.save(institution=first_inst)
        else:
            raise serializers.ValidationError({"institution": "Active institution scope is required."})

    @action(detail=False, methods=['post'], url_path='reorder')
    def reorder(self, request):
        """
        Bulk update period slot ordering (strictly scoped to active tenant queryset).
        Payload: [{'id': uuid, 'period_order': int}, ...] or {'slots': [...]}
        """
        slots_data = request.data.get('slots', request.data) if isinstance(request.data, dict) else request.data
        if not isinstance(slots_data, list):
            return Response({"error": "Expected a list of slots with id and period_order"}, status=status.HTTP_400_BAD_REQUEST)

        scoped_qs = self.get_queryset()
        with transaction.atomic():
            for item in slots_data:
                slot_id = item.get('id')
                order = item.get('period_order')
                if slot_id and order is not None:
                    scoped_qs.filter(id=slot_id).update(period_order=order, updated_at=timezone.now())

        return Response({"status": "success", "message": "Period slots re-ordered successfully."}, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_deleted = True
        instance.is_active = False
        instance.save(update_fields=['is_deleted', 'is_active', 'updated_at'])
        return Response({"status": "success", "message": f"Period Slot '{instance.period_name}' has been soft-deleted."}, status=status.HTTP_200_OK)


class StudentClassViewSet(viewsets.ModelViewSet):
    queryset = StudentClass.objects.filter(is_deleted=False).select_related('department', 'class_teacher', 'institution').order_by('order_rank', 'name')
    serializer_class = StudentClassSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin, HasSectionAccess]
    required_section_key = 'student_classes'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        show_trash = self.request.query_params.get('trash') == 'true'
        qs = StudentClass.objects.filter(is_deleted=True) if show_trash else StudentClass.objects.filter(is_deleted=False)
        
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            qs = qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            if user.institution_id:
                qs = qs.filter(institution_id=user.institution_id)
            else:
                qs = qs.none()

        dept_id = self.request.query_params.get('department')
        if dept_id and dept_id != 'ALL':
            qs = qs.filter(department_id=dept_id)

        dept_type = self.request.query_params.get('department_type')
        if dept_type and dept_type != 'ALL':
            qs = qs.filter(department_type=dept_type.upper())
            
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
            
        return qs.select_related('department', 'class_teacher', 'institution').order_by('order_rank', 'name')

    def perform_create(self, serializer):
        user = self.request.user
        is_super = user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() == 'ALL':
            tenant_id = None
        department = serializer.validated_data.get('department')
        if not is_super and tenant_id and department and str(getattr(department, 'institution_id', '')) != str(tenant_id):
            raise serializers.ValidationError({"department": "Selected department does not belong to your institution."})
        explicit_inst = serializer.validated_data.get('institution')
        target_inst = (explicit_inst if is_super else None) or (getattr(department, 'institution', None) if department else None)
        if not target_inst and tenant_id:
            target_inst = AcademicInstitution.objects.filter(id=tenant_id, is_deleted=False).first()
        if not target_inst and getattr(user, 'institution_id', None):
            target_inst = AcademicInstitution.objects.filter(id=user.institution_id, is_deleted=False).first()

        if target_inst:
            current_count = StudentClass.objects.filter(institution=target_inst, is_deleted=False).count()
            _enforce_academy_entity_quota(self.request, target_inst, current_count, 'max_classes', 'Class')
            serializer.save(institution=target_inst)
        elif tenant_id:
            serializer.save(institution_id=tenant_id)
        else:
            serializer.save()

    @action(detail=False, methods=['get'], url_path='metrics')
    def metrics(self, request):
        is_super = request.user.is_superuser or getattr(request.user, 'user_type', '').upper() == 'SUPER_ADMIN'
        tenant_id = get_scoped_tenant_id(request)
        if not tenant_id and not is_super:
            tenant_id = getattr(request.user, 'institution_id', None)

        filter_kwargs = {'is_deleted': False}
        if tenant_id and str(tenant_id).upper() != 'ALL':
            filter_kwargs['institution_id'] = tenant_id
        elif not is_super:
            filter_kwargs['institution_id'] = None

        active_classes = StudentClass.objects.filter(**filter_kwargs)
        total_classes = active_classes.count()
        total_enrolled = Student.objects.filter(student_class__in=active_classes, is_deleted=False).count()
        avg_students = round(total_enrolled / total_classes, 1) if total_classes > 0 else 0.0

        from core.models.academy import AcademicDepartment
        total_departments = AcademicDepartment.objects.filter(**filter_kwargs).count()

        return Response({
            "total_classes": total_classes,
            "total_enrolled_students": total_enrolled,
            "avg_students_per_class": avg_students,
            "total_departments": total_departments
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='delete-with-migration')
    def delete_with_migration(self, request, pk=None):
        from core.services import delete_class_with_migration
        target_class_id = request.data.get('target_class_id')
        result = delete_class_with_migration(
            source_class_id=pk,
            target_class_id=target_class_id,
            performed_by=request.user
        )
        return Response(result, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        has_students = instance.students.filter(is_deleted=False).exists()
        has_groups = instance.groups.filter(is_deleted=False).exists()
        if has_students or has_groups:
            return Response({
                "error": f"Class '{instance.name}' has active students ({instance.students.filter(is_deleted=False).count()}) or groups ({instance.groups.filter(is_deleted=False).count()}). Please use 'delete-with-migration' to safely migrate them."
            }, status=status.HTTP_400_BAD_REQUEST)
        
        instance.is_deleted = True
        instance.is_active = False
        instance.save(update_fields=['is_deleted', 'is_active', 'updated_at'])
        return Response({"status": "success", "message": f"Class '{instance.name}' has been soft-deleted."}, status=status.HTTP_200_OK)


class StudentGroupViewSet(viewsets.ModelViewSet):
    queryset = StudentGroup.objects.filter(is_deleted=False).select_related('student_class', 'section', 'mentor_teacher', 'institution').order_by('name')
    serializer_class = StudentGroupSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin, HasSectionAccess]
    required_section_key = 'student_groups'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        show_trash = self.request.query_params.get('trash') == 'true'
        qs = StudentGroup.objects.filter(is_deleted=True) if show_trash else StudentGroup.objects.filter(is_deleted=False)

        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            qs = qs.filter(institution_id=tenant_id)
        elif not (getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser):
            qs = qs.none()

        class_id = self.request.query_params.get('student_class') or self.request.query_params.get('class')
        if class_id and class_id != 'ALL':
            qs = qs.filter(student_class_id=class_id)

        section_id = self.request.query_params.get('section') or self.request.query_params.get('section_id')
        if section_id and section_id != 'ALL':
            qs = qs.filter(section_id=section_id)

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(name__icontains=search) |
                Q(student_class__name__icontains=search) |
                Q(section__section_name__icontains=search)
            )

        return qs.select_related('student_class', 'section', 'mentor_teacher', 'institution').order_by('name')

    def perform_create(self, serializer):
        user = self.request.user
        is_super = user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() == 'ALL':
            tenant_id = None
        student_class = serializer.validated_data.get('student_class')
        section = serializer.validated_data.get('section')
        if not is_super and tenant_id:
            if student_class and str(getattr(student_class, 'institution_id', '')) != str(tenant_id):
                raise serializers.ValidationError({"student_class": "Selected class does not belong to your institution."})
            if section and getattr(section, 'student_class', None) and str(getattr(section.student_class, 'institution_id', '')) != str(tenant_id):
                raise serializers.ValidationError({"section": "Selected section does not belong to your institution."})
        explicit_inst = serializer.validated_data.get('institution')
        target_inst = (
            (explicit_inst if is_super else None)
            or (getattr(student_class, 'institution', None) if student_class else None)
            or (getattr(section.student_class, 'institution', None) if section and section.student_class else None)
        )
        if not target_inst and tenant_id:
            target_inst = AcademicInstitution.objects.filter(id=tenant_id, is_deleted=False).first()
        if not target_inst and getattr(user, 'institution_id', None):
            target_inst = AcademicInstitution.objects.filter(id=user.institution_id, is_deleted=False).first()

        if target_inst:
            current_count = StudentGroup.objects.filter(institution=target_inst, is_deleted=False).count()
            _enforce_academy_entity_quota(self.request, target_inst, current_count, 'max_groups', 'Group')
            serializer.save(created_by=self.request.user, institution=target_inst)
        elif tenant_id:
            serializer.save(created_by=self.request.user, institution_id=tenant_id)
        else:
            serializer.save(created_by=self.request.user)

    @action(detail=False, methods=['get'], url_path='metrics')
    def metrics(self, request):
        is_super = request.user.is_superuser or getattr(request.user, 'user_type', '').upper() == 'SUPER_ADMIN'
        tenant_id = get_scoped_tenant_id(request)
        if not tenant_id and not is_super:
            tenant_id = getattr(request.user, 'institution_id', None)

        filter_kwargs = {'is_deleted': False}
        if tenant_id and str(tenant_id).upper() != 'ALL':
            filter_kwargs['institution_id'] = tenant_id
        elif not is_super:
            filter_kwargs['institution_id'] = None

        active_groups = StudentGroup.objects.filter(**filter_kwargs)
        total_groups = active_groups.count()
        total_assigned = Student.objects.filter(student_group__in=active_groups, is_deleted=False).count()
        total_capacity = sum(g.capacity for g in active_groups if g.capacity > 0)
        available_seats = max(0, total_capacity - total_assigned)
        total_classes = active_groups.filter(student_class__isnull=False).values('student_class').distinct().count()
        active_mentors = active_groups.filter(mentor_teacher__isnull=False).values('mentor_teacher').distinct().count()
        return Response({
            "total_groups": total_groups,
            "total_assigned_students": total_assigned,
            "total_capacity": total_capacity,
            "available_seats": available_seats,
            "total_classes": total_classes,
            "active_mentors": active_mentors
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='delete-with-migration')
    def delete_with_migration(self, request, pk=None):
        from core.services import delete_group_with_migration
        target_group_id = request.data.get('target_group_id')
        result = delete_group_with_migration(
            source_group_id=pk,
            target_group_id=target_group_id,
            performed_by=request.user
        )
        return Response(result, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        has_students = Student.objects.filter(
            Q(student_group=instance) | Q(group_name__iexact=instance.name),
            is_deleted=False
        ).exists()
        if has_students:
            return Response({
                "error": f"Group '{instance.name}' has active students assigned. Please use 'delete-with-migration' to safely migrate them."
            }, status=status.HTTP_400_BAD_REQUEST)
            
        instance.is_deleted = True
        instance.is_active = False
        instance.save(update_fields=['is_deleted', 'is_active', 'updated_at'])
        return Response({"status": "success", "message": f"Group '{instance.name}' has been soft-deleted."}, status=status.HTTP_200_OK)

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)


class SessionViewSet(viewsets.ModelViewSet):
    """
    Tenant-isolated CRUD for study/report sessions.
    Enforces strict AcademicInstitution scoping across list, create, update, and destroy.
    """
    queryset = Session.objects.select_related('institution', 'created_by').all().order_by('order_rank', 'name', 'id')
    serializer_class = SessionSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin]

    def _resolve_target_institution_id(self):
        user = self.request.user
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            return str(tenant_id).strip()
        if not (getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser):
            inst_id = getattr(user, 'institution_id', None)
            if inst_id:
                return str(inst_id)
            profile = user.staff_profiles.select_related('institution').first() if hasattr(user, 'staff_profiles') else None
            if profile and profile.institution_id:
                return str(profile.institution_id)
        return None

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        is_super = getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser
        tenant_id = self._resolve_target_institution_id()
        if tenant_id:
            return self.queryset.filter(institution_id=tenant_id)

        if is_super:
            return self.queryset.all()

        return self.queryset.filter(created_by=user, institution__isnull=True)

    def create(self, request, *args, **kwargs):
        raw_name = str(request.data.get('name', '')).strip()
        if not raw_name:
            raise ValidationError({'name': ['Session name is required.']})

        tenant_id = self._resolve_target_institution_id()
        if tenant_id:
            existing = Session.objects.filter(institution_id=tenant_id, name__iexact=raw_name).first()
            if existing:
                return Response(self.get_serializer(existing).data, status=status.HTTP_200_OK)
        else:
            existing = self.get_queryset().filter(name__iexact=raw_name).first()
            if existing:
                return Response(self.get_serializer(existing).data, status=status.HTTP_200_OK)

        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        tenant_id = self._resolve_target_institution_id()
        inst = AcademicInstitution.objects.filter(id=tenant_id).first() if tenant_id else None
        serializer.save(
            institution=inst,
            created_by=self.request.user,
            name=str(serializer.validated_data.get('name', '')).strip(),
        )

    def check_object_permissions(self, request, obj):
        user = request.user
        if user and user.is_authenticated:
            if getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser:
                return
            scoped_id = self._resolve_target_institution_id()
            if scoped_id and obj.institution_id and str(obj.institution_id) == str(scoped_id):
                return
        super().check_object_permissions(request, obj)


class CalendarEventViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = AcademicCalendarEventSerializer
    queryset = AcademicCalendarEvent.objects.filter(is_deleted=False)

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        base_qs = AcademicCalendarEvent.objects.filter(is_deleted=False).select_related('institution', 'created_by')
        tenant_id = get_scoped_tenant_id(self.request)
        effective_tenant_id = tenant_id
        if tenant_id:
            base_qs = base_qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            if user.institution_id:
                effective_tenant_id = user.institution_id
                base_qs = base_qs.filter(institution_id=user.institution_id)
            else:
                return base_qs.none()

        if effective_tenant_id:
            from core.services import sync_weekly_holiday_calendar_event
            sync_weekly_holiday_calendar_event(effective_tenant_id, ensure_only=True)

        year = self.request.query_params.get('year')
        month = self.request.query_params.get('month')
        if year:
            try:
                y_int = int(year)
                base_qs = base_qs.filter(
                    Q(start_date__year=y_int) | Q(end_date__year=y_int) | Q(repeats=True, until_mode='ONGOING')
                )
            except ValueError:
                pass
        if month:
            try:
                m_int = int(month)
                base_qs = base_qs.filter(
                    Q(start_date__month=m_int) | Q(end_date__month=m_int) | Q(repeats=True, until_mode='ONGOING')
                )
            except ValueError:
                pass

        event_type = self.request.query_params.get('event_type')
        if event_type and event_type != 'ALL':
            base_qs = base_qs.filter(event_type=event_type.upper())

        return base_qs.order_by('start_date', 'title')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise serializers.ValidationError({"institution": "Active institution scope is required."})
        client_uid = (serializer.validated_data.get('client_uid') or '').strip()
        if client_uid:
            existing = AcademicCalendarEvent.objects.filter(
                institution_id=tenant_id,
                client_uid=client_uid,
                is_deleted=False,
            ).first()
            if existing:
                for attr, val in serializer.validated_data.items():
                    setattr(existing, attr, val)
                existing.save()
                serializer.instance = existing
                if existing.is_weekly_holiday_event:
                    from core.services import sync_policy_from_weekly_holiday_event
                    sync_policy_from_weekly_holiday_event(existing)
                return
        instance = serializer.save(institution_id=tenant_id, created_by=self.request.user)
        if instance.is_weekly_holiday_event:
            from core.services import sync_policy_from_weekly_holiday_event
            sync_policy_from_weekly_holiday_event(instance)

    def perform_update(self, serializer):
        instance = serializer.save()
        if instance.is_weekly_holiday_event:
            from core.services import sync_policy_from_weekly_holiday_event
            sync_policy_from_weekly_holiday_event(instance)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_deleted = True
        instance.save()
        return Response({"status": "Calendar event deleted."}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='check-holiday')
    def check_holiday(self, request):
        date_str = request.query_params.get('date')
        if not date_str:
            target_date = timezone.localdate()
        else:
            try:
                target_date = date.fromisoformat(date_str)
            except ValueError:
                return Response({"error": "Invalid date format. Use YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"is_holiday": False, "reason": ""}, status=status.HTTP_200_OK)

        holiday_types = ['PUBLIC_HOLIDAY', 'INSTITUTIONAL_HOLIDAY', 'VACATION']
        target_iso = target_date.isoformat()
        js_weekday = (target_date.weekday() + 1) % 7

        # 1. Check custom dated calendar events (excluding overridden exceptions)
        dated_candidates = AcademicCalendarEvent.objects.filter(
            institution_id=tenant_id,
            is_deleted=False,
            start_date__lte=target_date,
            end_date__gte=target_date,
            event_type__in=holiday_types,
        ).order_by('priority_rank', 'start_date')
        event = next(
            (ev for ev in dated_candidates if target_iso not in (ev.exceptions or [])),
            None,
        )

        # 2. Check recurring weekly holiday events (e.g. Ongoing Sunday holiday)
        if not event:
            recurring_candidates = AcademicCalendarEvent.objects.filter(
                institution_id=tenant_id,
                is_deleted=False,
                repeats=True,
                start_date__lte=target_date,
                event_type__in=holiday_types,
            ).order_by('priority_rank', 'start_date')
            for ev in recurring_candidates:
                if target_iso in (ev.exceptions or []):
                    continue
                if ev.until_mode == 'DATE' and ev.until_date and target_date > ev.until_date:
                    continue
                if js_weekday in (ev.repeat_days or []):
                    event = ev
                    break

        if event:
            return Response({
                "is_holiday": True,
                "is_weekend": bool(event.is_weekly_holiday_event),
                "reason": event.title,
                "event_type": event.event_type,
                "event_id": event.id,
                "color_code": event.color_code,
                "affects_students": event.affects_students,
                "affects_staff": event.affects_staff,
            }, status=status.HTTP_200_OK)

        # 2. Check institutional weekend policy
        policy = AttendancePolicySetting.objects.filter(institution_id=tenant_id).first()
        weekday_name = target_date.strftime('%A').upper()
        weekend_days = policy.weekend_days if (policy and policy.weekend_days is not None) else ['FRIDAY']

        if weekday_name in weekend_days:
            return Response({
                "is_holiday": True,
                "is_weekend": True,
                "reason": f"Weekend ({target_date.strftime('%A')})",
                "event_type": "WEEKEND",
                "event_id": None,
                "color_code": "#f59e0b",
                "affects_students": True,
                "affects_staff": True,
            }, status=status.HTTP_200_OK)

        return Response({
            "is_holiday": False,
            "is_weekend": False,
            "reason": "",
            "event_type": None,
            "event_id": None,
            "color_code": None,
            "affects_students": False,
            "affects_staff": False,
        }, status=status.HTTP_200_OK)


class InstitutionalTaskViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = InstitutionalTaskSerializer
    queryset = InstitutionalTask.objects.filter(is_deleted=False)

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        base_qs = InstitutionalTask.objects.filter(is_deleted=False).select_related('institution', 'assigned_to', 'created_by')
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id:
            base_qs = base_qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            if user.institution_id:
                base_qs = base_qs.filter(institution_id=user.institution_id)
            else:
                return base_qs.none()

        priority = self.request.query_params.get('priority')
        if priority and priority != 'ALL':
            base_qs = base_qs.filter(priority=priority.upper())

        status_val = self.request.query_params.get('status')
        if status_val and status_val != 'ALL':
            base_qs = base_qs.filter(status=status_val.upper())

        is_completed = self.request.query_params.get('is_completed')
        if is_completed is not None and is_completed != 'ALL':
            base_qs = base_qs.filter(is_completed=(is_completed.lower() == 'true'))

        category = self.request.query_params.get('category')
        if category and category != 'ALL':
            base_qs = base_qs.filter(category=category.upper())

        assigned_to = self.request.query_params.get('assigned_to')
        role_code = (getattr(getattr(user, 'role', None), 'code', '') or '').strip().upper()
        user_type_upper = (getattr(user, 'user_type', '') or '').strip().upper()
        is_admin_user = (
            user.is_superuser
            or user_type_upper in ['SUPER_ADMIN', 'ADMIN', 'DIRECTOR', 'HEADMASTER', 'PRINCIPAL']
            or role_code in ['SUPER_ADMIN', 'ADMIN', 'DIRECTOR', 'HEADMASTER', 'PRINCIPAL', 'MANAGER', 'REGISTRAR']
        )
        if not is_admin_user:
            from core.permissions import HasSectionAccess
            checker = HasSectionAccess()
            prev_key = getattr(self, 'required_section_key', None)
            try:
                self.required_section_key = 'calendar_manage_official_duties'
                is_admin_user = bool(checker.has_permission(self.request, self))
                if not is_admin_user:
                    self.required_section_key = 'staff_official_duties'
                    is_admin_user = bool(checker.has_permission(self.request, self))
            finally:
                self.required_section_key = prev_key

        if assigned_to:
            if assigned_to == 'me':
                base_qs = base_qs.filter(assigned_to=user)
            elif assigned_to != 'ALL':
                base_qs = base_qs.filter(assigned_to_id=assigned_to)
        elif not is_admin_user:
            base_qs = base_qs.filter(Q(assigned_to=user) | Q(created_by=user) | Q(assigned_to__isnull=True))

        return base_qs.order_by('is_completed', 'due_date', '-created_at')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise serializers.ValidationError({"institution": "Active institution scope is required."})
        serializer.save(institution_id=tenant_id, created_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_deleted = True
        instance.save()
        return Response({"status": "Task deleted."}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['patch'], url_path='toggle-complete')
    def toggle_complete(self, request, pk=None):
        task = self.get_object()
        task.is_completed = not task.is_completed
        if task.is_completed:
            task.status = 'COMPLETED'
            task.completed_at = timezone.now()
        else:
            task.status = 'PENDING'
            task.completed_at = None
        task.save()
        return Response(InstitutionalTaskSerializer(task).data, status=status.HTTP_200_OK)


class DynamicPeriodSlotViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin]
    serializer_class = DynamicPeriodSlotSerializer
    queryset = DynamicPeriodSlot.objects.filter(is_deleted=False)

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        is_super = user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'
        qs = DynamicPeriodSlot.objects.filter(is_deleted=False).select_related('institution', 'department', 'student_class', 'section')
        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            qs = qs.filter(institution_id=tenant_id)
        elif not is_super:
            return self.queryset.none()
        class_id = self.request.query_params.get('class_id')
        if class_id and class_id != 'ALL':
            qs = qs.filter(student_class_id=class_id)
        section_id = self.request.query_params.get('section_id')
        if section_id and section_id != 'ALL':
            qs = qs.filter(section_id=section_id)
        return qs.order_by('period_order', 'start_time')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() == 'ALL':
            tenant_id = None
        tenant_id = tenant_id or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise serializers.ValidationError({"institution": "Active institution scope is required."})
        serializer.save(institution_id=tenant_id)

    def perform_destroy(self, instance):
        instance.is_deleted = True
        instance.save(update_fields=['is_deleted'])


class TeacherRoutineScheduleViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin]
    serializer_class = TeacherRoutineScheduleSerializer
    queryset = TeacherRoutineSchedule.objects.all()

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        is_super = user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'
        qs = TeacherRoutineSchedule.objects.select_related(
            'institution', 'teacher', 'period_slot', 'student_class', 'student_group'
        )
        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            qs = qs.filter(institution_id=tenant_id)
        elif not is_super:
            return self.queryset.none()
        teacher_id = self.request.query_params.get('teacher_id')
        if teacher_id and teacher_id != 'ALL':
            qs = qs.filter(teacher_id=teacher_id)
        class_id = self.request.query_params.get('class_id')
        if class_id and class_id != 'ALL':
            qs = qs.filter(student_class_id=class_id)
        return qs.order_by('teacher__name_en', 'period_slot__period_order', 'student_class__name')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() == 'ALL':
            tenant_id = None
        tenant_id = tenant_id or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise serializers.ValidationError({"institution": "Active institution scope is required."})
        serializer.save(institution_id=tenant_id)


class ResidentialBuildingViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = ResidentialBuildingSerializer
    queryset = ResidentialBuilding.objects.filter(is_deleted=False)

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        show_trash = self.request.query_params.get('trash') == 'true'
        qs = ResidentialBuilding.objects.filter(is_deleted=show_trash).select_related('institution', 'branch', 'warden__user')
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            qs = qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            if user.institution_id:
                qs = qs.filter(institution_id=user.institution_id)
            else:
                return qs.none()

        branch_id = self.request.query_params.get('branch_id')
        if branch_id and branch_id != 'ALL':
            qs = qs.filter(branch_id=branch_id)

        search = (self.request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search) |
                Q(code__icontains=search) |
                Q(description__icontains=search) |
                Q(warden__user__first_name__icontains=search) |
                Q(warden__user__last_name__icontains=search)
            )
        return qs.order_by('name')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise serializers.ValidationError({"institution": "Active institution scope is required."})
        serializer.save(institution_id=tenant_id)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_deleted = True
        instance.save()
        return Response({"status": "Residential building deleted."}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='restore')
    def restore(self, request, pk=None):
        instance = self.get_object()
        instance.is_deleted = False
        instance.save()
        return Response({"status": "Residential building restored."}, status=status.HTTP_200_OK)


class DormitoryRoomViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = DormitoryRoomSerializer
    queryset = DormitoryRoom.objects.filter(is_deleted=False)

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        show_trash = self.request.query_params.get('trash') == 'true'
        qs = DormitoryRoom.objects.filter(is_deleted=show_trash).select_related(
            'institution', 'branch', 'building', 'supervisor__user', 'prefect'
        ).prefetch_related('beds')
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            qs = qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            if user.institution_id:
                qs = qs.filter(institution_id=user.institution_id)
            else:
                return qs.none()

        branch_id = self.request.query_params.get('branch_id')
        if branch_id and branch_id != 'ALL':
            qs = qs.filter(branch_id=branch_id)

        building_id = self.request.query_params.get('building_id')
        if building_id and building_id != 'ALL':
            qs = qs.filter(building_id=building_id)

        floor_number = self.request.query_params.get('floor_number')
        if floor_number and floor_number != 'ALL':
            try:
                qs = qs.filter(floor_number=int(floor_number))
            except ValueError:
                pass

        room_type = self.request.query_params.get('room_type')
        if room_type and room_type != 'ALL':
            qs = qs.filter(room_type=room_type)

        search = (self.request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(room_number__icontains=search) |
                Q(room_name__icontains=search) |
                Q(building__name__icontains=search) |
                Q(supervisor__user__first_name__icontains=search) |
                Q(supervisor__user__last_name__icontains=search) |
                Q(prefect__name_en__icontains=search)
            )

        return qs.order_by('building__name', 'floor_number', 'room_number')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise serializers.ValidationError({"institution": "Active institution scope is required."})
        room = serializer.save(institution_id=tenant_id)
        self._sync_room_beds(room)

    def perform_update(self, serializer):
        room = serializer.save()
        self._sync_room_beds(room)

    def _sync_room_beds(self, room):
        existing_numbers = set(room.beds.values_list('bed_number', flat=True))
        to_create = []
        for i in range(1, max(0, int(room.max_capacity or 0)) + 1):
            label = f"Bed-{str(i).zfill(2)}"
            if label not in existing_numbers:
                to_create.append(BedAllocation(room=room, bed_number=label, status='VACANT'))
        if to_create:
            BedAllocation.objects.bulk_create(to_create, ignore_conflicts=True)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_deleted = True
        instance.save()
        return Response({"status": "Dormitory room deleted."}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='restore')
    def restore(self, request, pk=None):
        instance = self.get_object()
        instance.is_deleted = False
        instance.save()
        return Response({"status": "Dormitory room restored."}, status=status.HTTP_200_OK)


class BedAllocationViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = BedAllocationSerializer
    queryset = BedAllocation.objects.all()

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        qs = BedAllocation.objects.select_related(
            'room', 'room__building', 'room__branch', 'student', 'student__student_class', 'staff__user'
        )
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            qs = qs.filter(room__institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            if user.institution_id:
                qs = qs.filter(room__institution_id=user.institution_id)
            else:
                return qs.none()

        room_id = self.request.query_params.get('room_id')
        if room_id and room_id != 'ALL':
            qs = qs.filter(room_id=room_id)

        building_id = self.request.query_params.get('building_id')
        if building_id and building_id != 'ALL':
            qs = qs.filter(room__building_id=building_id)

        branch_id = self.request.query_params.get('branch_id')
        if branch_id and branch_id != 'ALL':
            qs = qs.filter(room__branch_id=branch_id)

        status_param = self.request.query_params.get('status')
        if status_param and status_param != 'ALL':
            qs = qs.filter(status=status_param.upper())

        search = (self.request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(bed_number__icontains=search) |
                Q(room__room_number__icontains=search) |
                Q(room__building__name__icontains=search) |
                Q(student__name_en__icontains=search) |
                Q(student__uniq_id__icontains=search) |
                Q(staff__user__first_name__icontains=search) |
                Q(staff__user__last_name__icontains=search)
            )

        return qs.order_by('room__room_number', 'bed_number')

    @action(detail=True, methods=['post'], url_path='assign')
    def assign_student(self, request, pk=None):
        bed = self.get_object()
        tenant_id = bed.room.institution_id
        student_id = request.data.get('student_id')
        staff_id = request.data.get('staff_id')
        remarks = request.data.get('remarks', '')

        if not student_id and not staff_id:
            return Response({"error": "Either student_id or staff_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        if student_id:
            from core.models import Student
            student_obj = Student.objects.filter(id=student_id, institution_id=tenant_id).first()
            if not student_obj:
                return Response({"error": "Student not found in active institution."}, status=status.HTTP_404_NOT_FOUND)
            BedAllocation.objects.filter(
                room__institution_id=tenant_id,
                student_id=student_obj.id,
                is_active=True
            ).exclude(id=bed.id).update(student=None, status='VACANT')
            bed.student = student_obj
            bed.staff = None
        elif staff_id:
            from core.models import StaffProfile
            staff_obj = StaffProfile.objects.filter(id=staff_id, institution_id=tenant_id).first()
            if not staff_obj:
                return Response({"error": "Staff member not found in active institution."}, status=status.HTTP_404_NOT_FOUND)
            bed.staff = staff_obj
            bed.student = None

        bed.status = 'OCCUPIED'
        bed.assigned_date = timezone.localdate()
        bed.remarks = remarks
        bed.save()

        return Response(BedAllocationSerializer(bed).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='unassign')
    def unassign_student(self, request, pk=None):
        bed = self.get_object()
        bed.student = None
        bed.staff = None
        bed.status = 'VACANT'
        bed.remarks = request.data.get('remarks', '')
        bed.save()

        return Response(BedAllocationSerializer(bed).data, status=status.HTTP_200_OK)


