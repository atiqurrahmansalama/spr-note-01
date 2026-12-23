import os
import hmac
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
import threading
from datetime import datetime, date, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.utils import timezone
from django.utils.dateparse import parse_datetime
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
    notify_student_attendance,
)
from core.middleware import detect_device_type, detect_device_info, get_client_ip
from core.authentication import FlexibleJWTAuthentication
from core.cache_utils import get_or_set_cached_data, invalidate_tenant_cache

logger = logging.getLogger(__name__)
User = get_user_model()

class AttendanceSlotViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = AttendanceSessionSlotSerializer
    queryset = AttendanceSessionSlot.objects.filter(is_deleted=False)

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        base_qs = AttendanceSessionSlot.objects.filter(is_deleted=False).select_related('institution', 'department', 'student_class')
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id:
            base_qs = base_qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            if user.institution_id:
                base_qs = base_qs.filter(institution_id=user.institution_id)
            else:
                return base_qs.none()

        slot_type = self.request.query_params.get('slot_type')
        if slot_type and slot_type != 'ALL':
            base_qs = base_qs.filter(slot_type=slot_type.upper())

        dept = self.request.query_params.get('department')
        if dept and dept != 'ALL':
            base_qs = base_qs.filter(Q(department_id=dept) | Q(department__isnull=True))

        class_id = self.request.query_params.get('student_class')
        if class_id and class_id != 'ALL':
            base_qs = base_qs.filter(Q(student_class_id=class_id) | Q(student_class__isnull=True))

        return base_qs.order_by('order_rank', 'start_time', 'name')

    def get_permissions(self):
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsAuthenticated(), IsInstitutionAdmin()]
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        if not tenant_id:
            raise serializers.ValidationError({"institution": "Active institution scope is required."})
        serializer.save(institution_id=tenant_id)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_deleted = True
        instance.deleted_at = timezone.now()
        instance.save(update_fields=['is_deleted', 'deleted_at', 'updated_at'])
        return Response({"status": "Attendance slot deactivated."}, status=status.HTTP_200_OK)


def _parse_multi_filter_values(raw_val, as_uuid=False, as_int=False):
    if not raw_val:
        return []
    values = []
    for item in str(raw_val).split(','):
        cleaned = item.strip()
        if not cleaned or cleaned.upper() in ('ALL', 'NONE', 'NULL', 'UNDEFINED'):
            continue
        if as_uuid:
            try:
                values.append(uuid.UUID(cleaned))
            except (ValueError, TypeError):
                continue
        elif as_int:
            try:
                values.append(int(cleaned))
            except (ValueError, TypeError):
                continue
        else:
            values.append(cleaned)
    return values


@method_decorator(never_cache, name='dispatch')
class StudentAttendanceViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = StudentAttendanceSerializer
    queryset = StudentAttendance.objects.all()

    def destroy(self, request, *args, **kwargs):
        user = request.user
        is_admin = (
            user.is_superuser or 
            getattr(user, 'user_type', '').upper() in ['SUPER_ADMIN', 'ADMIN'] or 
            user.is_staff
        )
        if not is_admin:
            raise PermissionDenied("Deleting attendance records is restricted to Institution Administrators.")
        
        instance = self.get_object()
        before_state = {
            "id": str(instance.id),
            "student_id": instance.student_id,
            "student_name": instance.student.name_en or getattr(instance.student, 'name', 'Student') if instance.student else "Student",
            "date": str(instance.date),
            "status": instance.status,
            "remarks": instance.remarks,
        }
        response = super().destroy(request, *args, **kwargs)
        try:
            from core.services.audit_service import record_audit_log
            record_audit_log(
                action="DELETE",
                resource_type="StudentAttendance",
                resource_id=before_state["id"],
                resource_name=f"Attendance for {before_state['student_name']} on {before_state['date']}",
                before_state=before_state,
                after_state=None,
                changes_summary=f"Deleted attendance record for student '{before_state['student_name']}' on {before_state['date']} (Status was {before_state['status']})",
                request=request,
                institution=instance.student.institution if instance.student else None
            )
        except Exception:
            pass
        return response

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        base_qs = StudentAttendance.objects.select_related(
            'student__student_class', 'student__student_group', 'student__institution', 'session_slot', 'marked_by'
        )
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id:
            base_qs = base_qs.filter(student__institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'):
            if user.institution_id:
                base_qs = base_qs.filter(student__institution_id=user.institution_id)
            else:
                return base_qs.none()

        date_str = self.request.query_params.get('date')
        if date_str:
            base_qs = base_qs.filter(date=date_str)

        student_id = self.request.query_params.get('student')
        if student_id:
            base_qs = base_qs.filter(student_id=student_id)

        class_id = self.request.query_params.get('class_id')
        if class_id and class_id != 'ALL':
            base_qs = base_qs.filter(student__student_class_id=class_id)

        group_id = self.request.query_params.get('group_id')
        if group_id and group_id != 'ALL':
            base_qs = base_qs.filter(student__student_group_id=group_id)

        slot_id = self.request.query_params.get('session_slot')
        if slot_id and slot_id != 'ALL':
            base_qs = base_qs.filter(session_slot_id=slot_id)

        status_val = self.request.query_params.get('status')
        if status_val and status_val != 'ALL':
            base_qs = base_qs.filter(status=status_val.upper())

        return base_qs.order_by('student__roll_number', 'student__name')

    @action(detail=False, methods=['post'], url_path='bulk-mark')
    def bulk_mark(self, request):
        serializer = BulkStudentAttendancePunchSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        date_val = serializer.validated_data['date']
        top_slot_id = serializer.validated_data.get('period_slot_id') or serializer.validated_data.get('session_slot_id')
        override_holiday = serializer.validated_data.get('override_holiday', False)
        records = serializer.validated_data['records']

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)

        # Check holiday / weekend if not overriding
        is_holiday = False
        if not override_holiday and tenant_id:
            holiday_event = AcademicCalendarEvent.objects.filter(
                institution_id=tenant_id,
                is_deleted=False,
                start_date__lte=date_val,
                end_date__gte=date_val,
                event_type__in=['PUBLIC_HOLIDAY', 'INSTITUTIONAL_HOLIDAY', 'VACATION'],
                affects_students=True
            ).first()
            if holiday_event:
                is_holiday = True

        created_or_updated = 0
        rejected_pre_start = 0
        pre_start_dates_seen = []
        pending_notifications = []
        with transaction.atomic():
            for item in records:
                student_id = item['student_id']
                target_status = 'HOLIDAY_EXCUSED' if (is_holiday and not override_holiday) else item.get('status', 'PRESENT')
                in_time = item.get('in_time')
                remarks = item.get('remarks', '')
                slot_id_val = item.get('period_slot_id') or item.get('session_slot_id') or top_slot_id

                student = Student.objects.filter(id=student_id, is_deleted=False).select_related('institution', 'student_class').first()
                if not student:
                    continue

                if tenant_id and student.institution_id and str(student.institution_id) != str(tenant_id):
                    # Tenant isolation check
                    continue

                slot_uuid = None
                session_slot_uuid = None
                explicit_period_slot_id = item.get('period_slot_id') or serializer.validated_data.get('period_slot_id')
                explicit_session_slot_id = item.get('session_slot_id') or serializer.validated_data.get('session_slot_id')

                if explicit_session_slot_id and str(explicit_session_slot_id).upper() not in ['ALL', 'DEFAULT', 'NULL', 'NONE', '', 'MAIN']:
                    try:
                        candidate_uuid = uuid.UUID(str(explicit_session_slot_id))
                        if AttendanceSessionSlot.objects.filter(id=candidate_uuid, is_deleted=False).exists():
                            session_slot_uuid = candidate_uuid
                    except (ValueError, TypeError):
                        session_slot_uuid = None

                if not session_slot_uuid and slot_id_val and str(slot_id_val).upper() not in ['ALL', 'DEFAULT', 'NULL', 'NONE', '', 'MAIN']:
                    try:
                        candidate_uuid = uuid.UUID(str(slot_id_val))
                        if explicit_period_slot_id or DynamicPeriodSlot.objects.filter(id=candidate_uuid).exists() or ClassPeriodSlot.objects.filter(id=candidate_uuid).exists():
                            slot_uuid = candidate_uuid
                        elif AttendanceSessionSlot.objects.filter(id=candidate_uuid, is_deleted=False).exists():
                            session_slot_uuid = candidate_uuid
                    except (ValueError, TypeError):
                        slot_uuid = None

                if slot_uuid:
                    if not DynamicPeriodSlot.objects.filter(id=slot_uuid).exists():
                        cps = ClassPeriodSlot.objects.filter(id=slot_uuid).first()
                        if cps:
                            try:
                                DynamicPeriodSlot.objects.create(
                                    id=cps.id,
                                    institution_id=cps.institution_id,
                                    department_id=cps.department_id,
                                    student_class_id=cps.student_class_id,
                                    period_name=cps.period_name,
                                    period_order=cps.period_order,
                                    start_time=cps.start_time,
                                    end_time=cps.end_time,
                                    is_active=cps.is_active,
                                    is_deleted=cps.is_deleted
                                )
                            except Exception:
                                slot_uuid = None
                        else:
                            slot_uuid = None

                slot_eff_from = None
                if session_slot_uuid:
                    ses_obj = AttendanceSessionSlot.objects.filter(id=session_slot_uuid).first()
                    if ses_obj and ses_obj.effective_from:
                        slot_eff_from = ses_obj.effective_from
                elif slot_uuid:
                    dps_obj = DynamicPeriodSlot.objects.filter(id=slot_uuid).first()
                    if dps_obj and getattr(dps_obj, 'effective_from', None):
                        slot_eff_from = dps_obj.effective_from
                    else:
                        cps_eff = ClassPeriodSlot.objects.filter(id=slot_uuid).first()
                        if cps_eff and getattr(cps_eff, 'effective_from', None):
                            slot_eff_from = cps_eff.effective_from

                # Block pre-activation / pre-admission dates cleanly
                activation_date = None
                if student.admission_date and slot_eff_from:
                    activation_date = max(student.admission_date, slot_eff_from)
                elif student.admission_date:
                    activation_date = student.admission_date
                elif slot_eff_from:
                    activation_date = slot_eff_from

                if activation_date and date_val < activation_date:
                    rejected_pre_start += 1
                    pre_start_dates_seen.append(str(activation_date))
                    continue

                # If status is cleared / unmarked
                if not target_status or str(target_status).upper() in ['', 'UNMARKED', 'CLEAR', 'NONE', 'NULL', 'DELETE']:
                    if session_slot_uuid:
                        StudentAttendance.objects.filter(student=student, session_slot_id=session_slot_uuid, date=date_val).delete()
                    elif slot_uuid:
                        StudentAttendance.objects.filter(student=student, period_slot_id=slot_uuid, date=date_val).delete()
                    else:
                        StudentAttendance.objects.filter(student=student, period_slot__isnull=True, session_slot__isnull=True, date=date_val).delete()
                    created_or_updated += 1
                    continue

                # Validate valid choice
                valid_choices = [c[0] for c in StudentAttendance.ATTENDANCE_STATUS_CHOICES]
                clean_status = str(target_status).upper()
                if clean_status not in valid_choices:
                    clean_status = 'PRESENT'

                conductor_teacher = None
                if request.user.is_authenticated and hasattr(request.user, 'teacher_profile'):
                    conductor_teacher = request.user.teacher_profile

                if session_slot_uuid:
                    existing = StudentAttendance.objects.filter(student=student, session_slot_id=session_slot_uuid, date=date_val).first()
                elif slot_uuid:
                    existing = StudentAttendance.objects.filter(student=student, period_slot_id=slot_uuid, date=date_val).first()
                else:
                    existing = StudentAttendance.objects.filter(student=student, period_slot__isnull=True, session_slot__isnull=True, date=date_val).first()

                if existing:
                    existing.status = clean_status
                    existing.student_class = student.student_class
                    existing.in_time = in_time
                    existing.remarks = remarks
                    if conductor_teacher:
                        existing.taken_by_teacher = conductor_teacher
                    if request.user.is_authenticated:
                        existing.marked_by = request.user
                    existing.source = 'WEB_PORTAL'
                    existing.save()
                else:
                    StudentAttendance.objects.create(
                        student=student,
                        period_slot_id=slot_uuid,
                        session_slot_id=session_slot_uuid,
                        date=date_val,
                        status=clean_status,
                        student_class=student.student_class,
                        in_time=in_time,
                        remarks=remarks,
                        taken_by_teacher=conductor_teacher,
                        marked_by=request.user if request.user.is_authenticated else None,
                        source='WEB_PORTAL'
                    )

                # Queue automated guardian notification for ABSENT or LATE after commit so click response stays instant
                if clean_status in ['ABSENT', 'LATE']:
                    pending_notifications.append((student, clean_status, date_val, in_time))

                created_or_updated += 1

            if pending_notifications:
                def _dispatch_async_notifications(batch):
                    from django.db import close_old_connections
                    try:
                        for st_obj, st_status, d_val, t_val in batch:
                            try:
                                notify_student_attendance(st_obj, st_status, d_val, t_val)
                            except Exception as notif_err:
                                logger.error(f"[Attendance Notification Error] {str(notif_err)}")
                    finally:
                        close_old_connections()

                transaction.on_commit(
                    lambda batch=list(pending_notifications): threading.Thread(
                        target=_dispatch_async_notifications,
                        args=(batch,),
                        daemon=True,
                    ).start()
                )

        if created_or_updated == 0 and rejected_pre_start > 0:
            earliest_start = max(pre_start_dates_seen) if pre_start_dates_seen else str(date_val)
            return Response({
                "error": f"Attendance tracking starts on {earliest_start}. Cannot mark attendance for earlier dates.",
                "code": "ATTENDANCE_BEFORE_START_DATE",
                "effective_from": earliest_start,
            }, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "status": "success",
            "message": f"Recorded attendance for {created_or_updated} students.",
            "count": created_or_updated,
            "date": str(date_val),
            "is_holiday_excused": is_holiday and not override_holiday
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='monthly-matrix')
    def monthly_matrix(self, request):
        mode = (request.query_params.get('mode') or '').strip().lower()
        is_residential_mode = mode == 'residential'
        department_id = request.query_params.get('department_id')
        class_id = request.query_params.get('class_id')
        section_id = request.query_params.get('section_id')
        group_id = request.query_params.get('group_id')
        slot_id = request.query_params.get('session_slot_id') or request.query_params.get('period_slot_id')
        teacher_id = request.query_params.get('teacher_id') or request.query_params.get('teacher')
        start_date_param = request.query_params.get('start_date')
        end_date_param = request.query_params.get('end_date')
        academic_year_param = (request.query_params.get('academic_year') or '').strip()
        ay_start_param = (request.query_params.get('ay_start') or '').strip()
        ay_end_param = (request.query_params.get('ay_end') or '').strip()

        department_ids = _parse_multi_filter_values(department_id, as_uuid=True)
        class_ids = _parse_multi_filter_values(class_id, as_uuid=True)
        section_ids = _parse_multi_filter_values(section_id, as_uuid=True)
        group_ids = _parse_multi_filter_values(group_id, as_int=True)
        slot_ids = _parse_multi_filter_values(slot_id, as_uuid=True)
        slot_id_strs = {str(s) for s in slot_ids}
        teacher_id_strs = set(_parse_multi_filter_values(teacher_id))

        try:
            year = int(request.query_params.get('year', timezone.localdate().year))
            month = int(request.query_params.get('month', timezone.localdate().month))
        except ValueError:
            year = timezone.localdate().year
            month = timezone.localdate().month

        if start_date_param and end_date_param:
            try:
                start_date = datetime.strptime(start_date_param, '%Y-%m-%d').date()
                end_date = datetime.strptime(end_date_param, '%Y-%m-%d').date()
                year = start_date.year
                month = start_date.month
            except ValueError:
                num_days = calendar.monthrange(year, month)[1]
                start_date = date(year, month, 1)
                end_date = date(year, month, num_days)
        else:
            num_days = calendar.monthrange(year, month)[1]
            start_date = date(year, month, 1)
            end_date = date(year, month, num_days)

        # Enforce explicit Academic Year date bounds when supplied so sheets never mix years
        if ay_start_param:
            try:
                ay_start_dt = datetime.strptime(ay_start_param, '%Y-%m-%d').date()
                if start_date < ay_start_dt:
                    start_date = ay_start_dt
                if end_date < ay_start_dt:
                    end_date = ay_start_dt
            except ValueError:
                pass
        if ay_end_param:
            try:
                ay_end_dt = datetime.strptime(ay_end_param, '%Y-%m-%d').date()
                if end_date > ay_end_dt:
                    end_date = ay_end_dt
                if start_date > ay_end_dt:
                    start_date = ay_end_dt
            except ValueError:
                pass

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)

        if not tenant_id and class_ids:
            class_obj = StudentClass.objects.filter(id__in=class_ids).first()
            if class_obj and class_obj.institution_id:
                tenant_id = class_obj.institution_id

        students_qs = Student.objects.filter(is_deleted=False).select_related(
            'student_class', 'student_class__department', 'section', 'student_group'
        )
        if tenant_id:
            students_qs = students_qs.filter(institution_id=tenant_id)
        if department_ids:
            students_qs = students_qs.filter(student_class__department_id__in=department_ids)
        if class_ids:
            students_qs = students_qs.filter(student_class_id__in=class_ids)
        if section_ids:
            students_qs = students_qs.filter(section_id__in=section_ids)
        if group_ids:
            students_qs = students_qs.filter(student_group_id__in=group_ids)

        # Exclude students who were not yet admitted during the requested attendance period
        students_qs = students_qs.filter(
            Q(admission_date__isnull=True) |
            Q(admission_date__lte=end_date)
        )

        students = list(students_qs.order_by('roll_number', 'name'))
        student_ids = [s.id for s in students]

        # Auto-infer tenant_id from queried students if still not resolved
        if not tenant_id and students:
            inst_ids = list({s.institution_id for s in students if s.institution_id})
            if len(inst_ids) == 1:
                tenant_id = inst_ids[0]

        # Fetch configured period slots for this class / institution
        # 1. Temporal Resolution Rule:
        # Fetch slots active in [start_date, end_date] OR having recorded student attendance in this date range
        recorded_slot_ids = list(StudentAttendance.objects.filter(
            student_id__in=student_ids,
            date__gte=start_date,
            date__lte=end_date,
            period_slot_id__isnull=False
        ).values_list('period_slot_id', flat=True).distinct()) if student_ids else []

        temporal_active_q = (
            (Q(effective_from__isnull=True) | Q(effective_from__lte=end_date)) &
            (Q(effective_to__isnull=True) | Q(effective_to__gte=start_date)) &
            (Q(is_deleted=False) | Q(deleted_at__date__gte=start_date))
        )

        base_periods_qs = ClassPeriodSlot.objects.all()
        if tenant_id:
            base_periods_qs = base_periods_qs.filter(institution_id=tenant_id)

        # Dynamic slot_types filtering based on admin configuration / attendance tracker
        slot_types_param = request.query_params.get('slot_types')
        excluded_slot_types = request.query_params.get('excluded_slot_types')
        if slot_types_param:
            types_list = [t.strip() for t in slot_types_param.split(',') if t.strip()]
            base_periods_qs = base_periods_qs.filter(slot_type__in=types_list)
        elif excluded_slot_types:
            types_list = [t.strip() for t in excluded_slot_types.split(',') if t.strip()]
            base_periods_qs = base_periods_qs.exclude(slot_type__in=types_list)

        periods_qs = base_periods_qs.filter(
            temporal_active_q | Q(id__in=recorded_slot_ids)
        ).distinct().select_related('teacher', 'teacher__user')

        periods_temporal_fallback = False
        if not periods_qs.exists():
            fallback_periods_qs = base_periods_qs.filter(
                is_deleted=False,
                is_active=True
            ).distinct().select_related('teacher', 'teacher__user')
            if fallback_periods_qs.exists():
                periods_qs = fallback_periods_qs
                periods_temporal_fallback = True

        def deduplicate_slots(slots_list):
            seen = set()
            unique_list = []
            for sl in slots_list:
                if sl is None:
                    if None not in seen:
                        seen.add(None)
                        unique_list.append(None)
                    continue
                # Key by period_order and times and name to guarantee clean unique routine
                key = (
                    sl.period_order,
                    str(sl.start_time)[:5] if sl.start_time else '',
                    str(sl.end_time)[:5] if sl.end_time else '',
                    (sl.period_name or '').strip().lower()
                )
                if key not in seen:
                    seen.add(key)
                    unique_list.append(sl)
            return unique_list

        if class_ids:
            class_periods = list(periods_qs.filter(student_class_id__in=class_ids).order_by('period_order', 'start_time'))
            if class_periods:
                period_slots = deduplicate_slots(class_periods)
            else:
                period_slots = deduplicate_slots(list(periods_qs.filter(student_class__isnull=True).order_by('period_order', 'start_time')))
        else:
            inst_global = list(periods_qs.filter(student_class__isnull=True).order_by('period_order', 'start_time'))
            if inst_global:
                period_slots = deduplicate_slots(inst_global)
            else:
                period_slots = deduplicate_slots(list(periods_qs.order_by('period_order', 'start_time')))

        all_period_slots = list(period_slots)
        selected_slot_objs = list(periods_qs.filter(id__in=slot_ids)) if slot_ids else []
        selected_period_orders = {
            obj.period_order for obj in selected_slot_objs if obj.period_order is not None
        }
        selected_slot_dedupe_keys = {
            (
                obj.period_order,
                str(obj.start_time)[:5] if obj.start_time else '',
                str(obj.end_time)[:5] if obj.end_time else '',
                (obj.period_name or '').strip().lower()
            )
            for obj in selected_slot_objs
        }

        if slot_id_strs:
            period_slots = [
                p for p in period_slots
                if str(p.id) in slot_id_strs
                or (p.period_order is not None and p.period_order in selected_period_orders)
            ]

        if teacher_id_strs:
            period_slots = [
                p for p in period_slots
                if (p.teacher_id and str(p.teacher_id) in teacher_id_strs)
                or (p.teacher and p.teacher.user_id and str(p.teacher.user_id) in teacher_id_strs)
            ]

        att_records = list(StudentAttendance.objects.filter(
            student_id__in=student_ids,
            date__gte=start_date,
            date__lte=end_date
        ).values('student_id', 'period_slot_id', 'session_slot_id', 'date', 'status')) if student_ids else []

        att_map = {}
        res_att_map = {}
        for att in att_records:
            date_str = att['date'].isoformat()
            if att['session_slot_id']:
                res_key = f"{att['student_id']}_{str(att['session_slot_id'])}"
                if res_key not in res_att_map:
                    res_att_map[res_key] = {}
                res_att_map[res_key][date_str] = att['status']
                res_att_map[res_key][att['date'].day] = att['status']

            p_id = str(att['period_slot_id']) if att['period_slot_id'] else (str(att['session_slot_id']) if att['session_slot_id'] else 'DEFAULT')
            key = f"{att['student_id']}_{p_id}"
            if key not in att_map:
                att_map[key] = {}
            att_map[key][date_str] = att['status']
            att_map[key][att['date'].day] = att['status']

            # Only record under DEFAULT if this attendance was not for a specific period
            if p_id == 'DEFAULT':
                s_key = f"{att['student_id']}_DEFAULT"
                if s_key not in att_map:
                    att_map[s_key] = {}
                att_map[s_key][date_str] = att['status']
                att_map[s_key][att['date'].day] = att['status']

        holidays = []
        if tenant_id:
            holidays = list(AcademicCalendarEvent.objects.filter(
                institution_id=tenant_id,
                is_deleted=False,
                start_date__lte=end_date,
                end_date__gte=start_date,
                event_type__in=['PUBLIC_HOLIDAY', 'INSTITUTIONAL_HOLIDAY', 'VACATION']
            ))

        policy = AttendancePolicySetting.objects.filter(institution_id=tenant_id).first() if tenant_id else None
        weekend_days = policy.weekend_days if (policy and policy.weekend_days is not None) else ['FRIDAY']

        days_header = []
        curr_d = start_date
        while curr_d <= end_date:
            weekday_str = curr_d.strftime('%a').upper()
            is_weekend = curr_d.strftime('%A').upper() in weekend_days
            matching_holiday = next((h for h in holidays if h.start_date <= curr_d <= h.end_date), None)

            days_header.append({
                "date": curr_d.isoformat(),
                "day": curr_d.day,
                "month": curr_d.month,
                "year": curr_d.year,
                "weekday": weekday_str,
                "is_weekend": is_weekend,
                "is_holiday": False if is_residential_mode else (is_weekend or bool(matching_holiday)),
                "is_disabled": False if is_residential_mode else (is_weekend or bool(matching_holiday)),
                "holiday_title": matching_holiday.title if matching_holiday else ("Weekend" if is_weekend else "")
            })
            curr_d += timedelta(days=1)

        if is_residential_mode:
            recorded_res_slot_ids = list(StudentAttendance.objects.filter(
                student_id__in=student_ids,
                date__gte=start_date,
                date__lte=end_date,
                session_slot_id__isnull=False
            ).values_list('session_slot_id', flat=True).distinct()) if student_ids else []

            base_res_slots_qs = AttendanceSessionSlot.objects.filter(
                slot_type='RESIDENTIAL_PRAYER'
            )
            if tenant_id:
                base_res_slots_qs = base_res_slots_qs.filter(institution_id=tenant_id)
            if department_ids:
                base_res_slots_qs = base_res_slots_qs.filter(Q(department_id__in=department_ids) | Q(department__isnull=True))
            if class_ids:
                base_res_slots_qs = base_res_slots_qs.filter(Q(student_class_id__in=class_ids) | Q(student_class__isnull=True))

            res_slots_qs = base_res_slots_qs.filter(
                temporal_active_q | Q(id__in=recorded_res_slot_ids)
            ).distinct()
            res_temporal_fallback = False
            if not res_slots_qs.exists():
                fallback_res_qs = base_res_slots_qs.filter(is_deleted=False, is_active=True).distinct()
                if fallback_res_qs.exists():
                    res_slots_qs = fallback_res_qs
                    res_temporal_fallback = True

            res_slots = list(res_slots_qs.order_by('order_rank', 'start_time', 'name'))
            filtered_res_slots = (
                [s for s in res_slots if str(s.id) in slot_id_strs]
                if slot_id_strs
                else res_slots
            )

            matrix_rows = []
            if filtered_res_slots:
                for st_idx, s in enumerate(students):
                    adm_date_str = str(s.admission_date) if s.admission_date else (str(s.created_at.date()) if getattr(s, 'created_at', None) else None)
                    for c_idx, chk in enumerate(filtered_res_slots):
                        chk_id_str = str(chk.id)
                        s_map = res_att_map.get(f"{s.id}_{chk_id_str}") or att_map.get(f"{s.id}_{chk_id_str}", {})
                        p_count = l_count = a_count = hd_count = lv_count = hol_count = 0
                        chk_eff_from = str(chk.effective_from) if chk.effective_from else None
                        chk_eff_to = str(chk.effective_to) if chk.effective_to else None

                        resolved_daily_statuses = {}
                        for d_info in days_header:
                            d_key = d_info["date"]
                            st = s_map.get(d_key) or s_map.get(d_info["day"])
                            is_before_admission = bool(adm_date_str and d_key < adm_date_str)
                            is_inactive_chk = bool(
                                not res_temporal_fallback and (
                                    (chk_eff_from and d_key < chk_eff_from and not st) or
                                    (chk_eff_to and d_key > chk_eff_to and not st)
                                )
                            )
                            if (is_before_admission or is_inactive_chk) and not st:
                                resolved_daily_statuses[d_key] = 'NOT_APPLICABLE'
                            elif st:
                                resolved_daily_statuses[d_key] = st
                                if st == 'PRESENT':
                                    p_count += 1
                                elif st == 'LATE':
                                    l_count += 1
                                elif st == 'ABSENT':
                                    a_count += 1
                                elif st == 'HALF_DAY':
                                    hd_count += 1
                                elif st == 'ON_LEAVE':
                                    lv_count += 1
                                elif st == 'HOLIDAY_EXCUSED':
                                    hol_count += 1
                            else:
                                resolved_daily_statuses[d_key] = ''

                        total_recorded = p_count + l_count + a_count + hd_count + lv_count
                        effective_present = p_count + l_count + (hd_count * 0.5)
                        attendance_rate = round((effective_present / total_recorded * 100), 1) if total_recorded > 0 else 0.0
                        start_t = str(chk.start_time)[:5] if chk.start_time else ''

                        matrix_rows.append({
                            "row_key": f"{s.id}_{chk_id_str}",
                            "serial_number": st_idx + 1,
                            "student_id": s.id,
                            "name": s.name or s.name_en or 'Student',
                            "roll_number": s.roll_number,
                            "admission_date": adm_date_str,
                            "department_id": str(s.student_class.department_id) if (s.student_class and s.student_class.department_id) else None,
                            "department_name": s.student_class.department.name if (s.student_class and s.student_class.department) else '',
                            "class_id": str(s.student_class_id) if s.student_class_id else None,
                            "class_name": s.student_class.name if s.student_class else '',
                            "section_id": str(s.section_id) if s.section_id else None,
                            "section_name": s.section.section_name if s.section else '',
                            "group_id": str(s.student_group_id) if s.student_group_id else None,
                            "group_name": s.student_group.name if s.student_group else '',
                            "checkpoint_id": chk_id_str,
                            "session_slot_id": chk_id_str,
                            "checkpoint_name": chk.name,
                            "period_name": chk.name,
                            "checkpoint_time": start_t,
                            "time": start_t,
                            "effective_from": chk_eff_from,
                            "effective_to": chk_eff_to,
                            "is_active": chk.is_active,
                            "is_deleted": chk.is_deleted,
                            "history_log": chk.history_log or [],
                            "has_history": bool(chk.history_log and len(chk.history_log) > 0),
                            "checkpoint_count": len(filtered_res_slots),
                            "checkpoint_index": c_idx,
                            "daily_statuses": resolved_daily_statuses,
                            "totals": {
                                "present": p_count,
                                "late": l_count,
                                "absent": a_count,
                                "half_day": hd_count,
                                "on_leave": lv_count,
                                "holiday_excused": hol_count,
                                "total_recorded": total_recorded,
                                "attendance_rate": attendance_rate
                            }
                        })

            return Response({
                "year": year,
                "month": month,
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "total_days": len(days_header),
                "days_header": days_header,
                "students_matrix": matrix_rows,
                "total_students": len(students),
                "checkpoint_count": len(res_slots),
                "checkpoints": [
                    {
                        "id": str(c.id),
                        "name": c.name,
                        "time": str(c.start_time)[:5] if c.start_time else "",
                        "start_time": str(c.start_time)[:5] if c.start_time else "",
                        "order_rank": c.order_rank,
                        "effective_from": str(c.effective_from) if c.effective_from else None,
                        "effective_to": str(c.effective_to) if c.effective_to else None,
                        "history_log": c.history_log or [],
                        "is_active": c.is_active,
                        "is_deleted": c.is_deleted,
                    }
                    for c in res_slots
                ],
                "periods": [],
            }, status=status.HTTP_200_OK)

        # Build periods map grouped by student_class_id and deduplicate ONCE per class
        class_slots_map = {}
        for p in periods_qs.order_by('period_order', 'start_time'):
            class_slots_map.setdefault(p.student_class_id, []).append(p)
        deduped_class_slots_map = {
            cid: deduplicate_slots(slot_list)
            for cid, slot_list in class_slots_map.items()
        }
        global_slots = deduped_class_slots_map.get(None, [])

        # Precompute static slot metadata ONCE per slot instead of inside the student loop
        slot_meta_cache = {}
        def get_slot_meta(slot_obj):
            if slot_obj is None:
                return None
            sid_key = slot_obj.id
            cached_meta = slot_meta_cache.get(sid_key)
            if cached_meta is not None:
                return cached_meta
            t_name = ''
            t_desig = ''
            if slot_obj.teacher:
                if slot_obj.teacher.user:
                    t_name = (
                        slot_obj.teacher.user.name
                        or slot_obj.teacher.user.name_en
                        or f"{slot_obj.teacher.user.first_name} {slot_obj.teacher.user.last_name}".strip()
                    )
                t_desig = slot_obj.teacher.designation or ''
            meta = {
                "slot_id_str": str(slot_obj.id),
                "eff_from": str(slot_obj.effective_from) if slot_obj.effective_from else None,
                "eff_to": str(slot_obj.effective_to) if slot_obj.effective_to else None,
                "start_time": str(slot_obj.start_time)[:5] if slot_obj.start_time else None,
                "end_time": str(slot_obj.end_time)[:5] if slot_obj.end_time else None,
                "history_log": slot_obj.history_log or [],
                "has_history": bool(slot_obj.history_log and len(slot_obj.history_log) > 0),
                "period_name": slot_obj.period_name,
                "period_name_i18n": getattr(slot_obj, 'period_name_i18n', {}),
                "period_order": slot_obj.period_order,
                "duration_minutes": slot_obj.duration_minutes,
                "is_active": slot_obj.is_active,
                "is_deleted": slot_obj.is_deleted,
                "teacher_id": str(slot_obj.teacher_id) if slot_obj.teacher_id else None,
                "teacher_name": t_name,
                "teacher_designation": t_desig,
            }
            slot_meta_cache[sid_key] = meta
            return meta

        matrix_rows = []

        for s in students:
            if len(class_ids) == 1:
                if slot_id_strs or teacher_id_strs:
                    s_slots_to_iterate = list(period_slots)
                else:
                    s_slots_to_iterate = period_slots if len(period_slots) > 0 else [None]
            else:
                s_class_slots = deduped_class_slots_map.get(s.student_class_id)
                if s_class_slots:
                    s_slots_to_iterate = s_class_slots
                elif global_slots:
                    s_slots_to_iterate = global_slots
                else:
                    s_slots_to_iterate = [None]

                if slot_id_strs:
                    exact_matches = [p for p in s_slots_to_iterate if p is not None and str(p.id) in slot_id_strs]
                    if exact_matches:
                        s_slots_to_iterate = exact_matches
                    elif selected_slot_dedupe_keys or selected_period_orders:
                        s_slots_to_iterate = [
                            p for p in s_slots_to_iterate
                            if p is not None and (
                                (
                                    p.period_order,
                                    str(p.start_time)[:5] if p.start_time else '',
                                    str(p.end_time)[:5] if p.end_time else '',
                                    (p.period_name or '').strip().lower()
                                ) in selected_slot_dedupe_keys
                                or (p.period_order is not None and p.period_order in selected_period_orders)
                            )
                        ]
                    else:
                        s_slots_to_iterate = []

                if teacher_id_strs:
                    s_slots_to_iterate = [
                        p for p in s_slots_to_iterate
                        if p is not None and (
                            (p.teacher_id and str(p.teacher_id) in teacher_id_strs)
                            or (p.teacher and p.teacher.user_id and str(p.teacher.user_id) in teacher_id_strs)
                        )
                    ]

            if not s_slots_to_iterate:
                continue

            for p_idx, slot in enumerate(s_slots_to_iterate):
                s_meta = get_slot_meta(slot)
                slot_id_str = s_meta["slot_id_str"] if s_meta else 'DEFAULT'
                if slot:
                    s_map = att_map.get(f"{s.id}_{slot_id_str}") or att_map.get(f"{s.id}_DEFAULT", {})
                else:
                    s_map = att_map.get(f"{s.id}_DEFAULT", {})

                # Compute totals across the requested date span
                p_count = 0
                l_count = 0
                a_count = 0
                hd_count = 0
                lv_count = 0
                hol_count = 0

                slot_eff_from = s_meta["eff_from"] if s_meta else None
                slot_eff_to = s_meta["eff_to"] if s_meta else None
                adm_date_str = str(s.admission_date) if s.admission_date else (str(s.created_at.date()) if getattr(s, 'created_at', None) else None)

                resolved_daily_statuses = {}
                for d_info in days_header:
                    d_key = d_info["date"]
                    st = s_map.get(d_key) or s_map.get(d_info["day"])

                    # Day-level validity check:
                    # 1. Date is before student admission date
                    is_before_admission = bool(adm_date_str and d_key < adm_date_str)

                    # 2. Slot did not exist on this day (skip check when falling back across Academic Years)
                    is_inactive_slot = False
                    if slot and not periods_temporal_fallback:
                        if slot_eff_from and d_key < slot_eff_from and not st:
                            is_inactive_slot = True
                        elif slot_eff_to and d_key > slot_eff_to and not st:
                            is_inactive_slot = True

                    if (is_before_admission or is_inactive_slot) and not st:
                        resolved_daily_statuses[d_key] = 'NOT_APPLICABLE'
                    elif st:
                        resolved_daily_statuses[d_key] = st
                        if st == 'PRESENT':
                            p_count += 1
                        elif st == 'LATE':
                            l_count += 1
                        elif st == 'ABSENT':
                            a_count += 1
                        elif st == 'HALF_DAY':
                            hd_count += 1
                        elif st == 'ON_LEAVE':
                            lv_count += 1
                        elif st == 'HOLIDAY_EXCUSED':
                            hol_count += 1
                    else:
                        resolved_daily_statuses[d_key] = ''

                total_recorded = p_count + l_count + a_count + hd_count + lv_count
                effective_present = p_count + l_count + (hd_count * 0.5)
                attendance_rate = round((effective_present / total_recorded * 100), 1) if total_recorded > 0 else 0.0

                matrix_rows.append({
                    "row_key": f"{s.id}_{slot_id_str}",
                    "student_id": s.id,
                    "name": s.name or s.name_en or 'Student',
                    "roll_number": s.roll_number,
                    "admission_date": adm_date_str,
                    "department_id": str(s.student_class.department_id) if (s.student_class and s.student_class.department_id) else None,
                    "department_name": s.student_class.department.name if (s.student_class and s.student_class.department) else '',
                    "class_id": str(s.student_class_id) if s.student_class_id else None,
                    "class_name": s.student_class.name if s.student_class else '',
                    "section_id": str(s.section_id) if s.section_id else None,
                    "section_name": s.section.section_name if s.section else '',
                    "group_id": str(s.student_group_id) if s.student_group_id else None,
                    "group_name": s.student_group.name if s.student_group else '',
                    "period_slot_id": slot_id_str if s_meta else None,
                    "period_name": s_meta["period_name"] if s_meta else '',
                    "period_name_i18n": s_meta["period_name_i18n"] if s_meta else {},
                    "period_order": s_meta["period_order"] if s_meta else (p_idx + 1),
                    "start_time": s_meta["start_time"] if s_meta else None,
                    "end_time": s_meta["end_time"] if s_meta else None,
                    "duration_minutes": s_meta["duration_minutes"] if s_meta else None,
                    "effective_from": slot_eff_from,
                    "effective_to": slot_eff_to,
                    "is_active": s_meta["is_active"] if s_meta else True,
                    "is_deleted": s_meta["is_deleted"] if s_meta else False,
                    "history_log": s_meta["history_log"] if s_meta else [],
                    "has_history": s_meta["has_history"] if s_meta else False,
                    "teacher_id": s_meta["teacher_id"] if s_meta else None,
                    "teacher_name": s_meta["teacher_name"] if s_meta else '',
                    "teacher_designation": s_meta["teacher_designation"] if s_meta else '',
                    "period_count": len(s_slots_to_iterate),
                    "period_index": p_idx,
                    "daily_statuses": resolved_daily_statuses,
                    "totals": {
                        "present": p_count,
                        "late": l_count,
                        "absent": a_count,
                        "half_day": hd_count,
                        "on_leave": lv_count,
                        "holiday_excused": hol_count,
                        "total_recorded": total_recorded,
                        "attendance_rate": attendance_rate
                    }
                })

        return Response({
            "year": year,
            "month": month,
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "total_days": len(days_header),
            "days_header": days_header,
            "students_matrix": matrix_rows,
            "total_students": len({r["student_id"] for r in matrix_rows}) if (slot_id_strs or teacher_id_strs) else len(students),
            "period_count": len(all_period_slots),
            "periods": [
                {
                    "id": str(p.id),
                    "name": p.period_name,
                    "name_i18n": getattr(p, 'period_name_i18n', {}) or {},
                    "order": p.period_order,
                    "start_time": str(p.start_time)[:5] if p.start_time else "",
                    "end_time": str(p.end_time)[:5] if p.end_time else "",
                    "teacher_id": str(p.teacher_id) if p.teacher_id else None,
                    "teacher_name": (p.teacher.user.name or p.teacher.user.name_en or f"{p.teacher.user.first_name} {p.teacher.user.last_name}".strip()) if (p.teacher and p.teacher.user) else "",
                }
                for p in all_period_slots
            ]
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get', 'post'], url_path='teacher-monthly-matrix')
    def teacher_monthly_matrix(self, request):
        params_src = request.data if (request.method == 'POST' and isinstance(request.data, dict)) else request.query_params
        def _param(key, default=None):
            val = params_src.get(key)
            if val in (None, ''):
                val = request.query_params.get(key, default)
            return val if val is not None else default

        dept_id = _param('department_id') or _param('department')
        class_id = _param('class_id')
        section_id = _param('section_id')
        slot_id = _param('period_slot_id') or _param('session_slot_id')
        teacher_id = _param('teacher_id') or _param('teacher')
        start_date_param = _param('start_date')
        end_date_param = _param('end_date')
        academic_year_param = str(_param('academic_year', '') or '').strip()
        ay_start_param = str(_param('ay_start', '') or '').strip()
        ay_end_param = str(_param('ay_end', '') or '').strip()
        routine_assignments = (
            request.data.get('routine_assignments', [])
            if (request.method == 'POST' and isinstance(request.data, dict))
            else []
        )
        if not isinstance(routine_assignments, list):
            routine_assignments = []

        try:
            year = int(_param('year', timezone.localdate().year))
            month = int(_param('month', timezone.localdate().month))
        except (ValueError, TypeError):
            year = timezone.localdate().year
            month = timezone.localdate().month

        if start_date_param and end_date_param:
            try:
                start_date = datetime.strptime(str(start_date_param), '%Y-%m-%d').date()
                end_date = datetime.strptime(str(end_date_param), '%Y-%m-%d').date()
                year = start_date.year
                month = start_date.month
            except ValueError:
                num_days = calendar.monthrange(year, month)[1]
                start_date = date(year, month, 1)
                end_date = date(year, month, num_days)
        else:
            num_days = calendar.monthrange(year, month)[1]
            start_date = date(year, month, 1)
            end_date = date(year, month, num_days)

        # Enforce explicit Academic Year date bounds when supplied so sheets never mix years
        if ay_start_param:
            try:
                ay_start_dt = datetime.strptime(ay_start_param, '%Y-%m-%d').date()
                if start_date < ay_start_dt:
                    start_date = ay_start_dt
                if end_date < ay_start_dt:
                    end_date = ay_start_dt
            except ValueError:
                pass
        if ay_end_param:
            try:
                ay_end_dt = datetime.strptime(ay_end_param, '%Y-%m-%d').date()
                if end_date > ay_end_dt:
                    end_date = ay_end_dt
                if start_date > ay_end_dt:
                    start_date = ay_end_dt
            except ValueError:
                pass

        tenant_id = _param('institution_id') or get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if tenant_id and str(tenant_id).upper() == 'ALL':
            tenant_id = None

        t_dept_ids = _parse_multi_filter_values(dept_id, as_uuid=True)
        t_class_ids = _parse_multi_filter_values(class_id, as_uuid=True)
        t_section_ids = _parse_multi_filter_values(section_id, as_uuid=True)
        t_slot_ids = _parse_multi_filter_values(slot_id, as_uuid=True)
        t_slot_id_strs = {str(sid) for sid in t_slot_ids}
        t_teacher_raw_strs = _parse_multi_filter_values(teacher_id)
        t_teacher_uuids = _parse_multi_filter_values(teacher_id, as_uuid=True)
        t_teacher_ints = _parse_multi_filter_values(teacher_id, as_int=True)

        if not tenant_id and t_class_ids:
            class_obj = StudentClass.objects.filter(id__in=t_class_ids).first()
            if class_obj and class_obj.institution_id:
                tenant_id = class_obj.institution_id

        # 1. Resolve Period Slots first using exact Class Attendance rules (temporal validity + class/global scope)
        temporal_active_q = (
            (Q(effective_from__isnull=True) | Q(effective_from__lte=end_date)) &
            (Q(effective_to__isnull=True) | Q(effective_to__gte=start_date)) &
            (Q(is_deleted=False) | Q(deleted_at__date__gte=start_date))
        )

        conducted_att_base = StudentAttendance.objects.filter(
            date__gte=start_date,
            date__lte=end_date,
            period_slot_id__isnull=False
        )
        if tenant_id:
            conducted_att_base = conducted_att_base.filter(student__institution_id=tenant_id)
        conducted_slot_ids = list(conducted_att_base.values_list('period_slot_id', flat=True).distinct())

        base_slots_qs = ClassPeriodSlot.objects.select_related(
            'student_class', 'section', 'department', 'teacher', 'teacher__user'
        )
        if tenant_id:
            base_slots_qs = base_slots_qs.filter(institution_id=tenant_id)
        if t_dept_ids:
            base_slots_qs = base_slots_qs.filter(
                Q(department_id__in=t_dept_ids) |
                Q(student_class__department_id__in=t_dept_ids) |
                Q(department__isnull=True, student_class__isnull=True)
            )
        if t_class_ids:
            # Mirror Class Attendance: match class-specific slots or institution-wide fallback slots
            has_class_specific = base_slots_qs.filter(student_class_id__in=t_class_ids, is_deleted=False).exists()
            if has_class_specific:
                base_slots_qs = base_slots_qs.filter(student_class_id__in=t_class_ids)
            else:
                base_slots_qs = base_slots_qs.filter(Q(student_class_id__in=t_class_ids) | Q(student_class__isnull=True))
        if t_section_ids:
            base_slots_qs = base_slots_qs.filter(
                Q(section_id__in=t_section_ids) | Q(section__isnull=True)
            )

        # Dynamic slot_types filtering matching Class Attendance 1:1
        slot_types_param = _param('slot_types')
        excluded_slot_types = _param('excluded_slot_types')
        if slot_types_param:
            types_list = [t.strip() for t in str(slot_types_param).split(',') if t.strip()]
            base_slots_qs = base_slots_qs.filter(slot_type__in=types_list)
        elif excluded_slot_types:
            types_list = [t.strip() for t in str(excluded_slot_types).split(',') if t.strip()]
            base_slots_qs = base_slots_qs.exclude(slot_type__in=types_list)
        elif str(_param('include_all_slots', '')).lower() != 'true':
            base_slots_qs = base_slots_qs.exclude(slot_type__in=['BREAK_TIFFIN', 'PRAYER_BREAK'])

        slots_qs = base_slots_qs.filter(
            temporal_active_q | Q(id__in=conducted_slot_ids)
        ).distinct()
        slots_temporal_fallback = False
        if not slots_qs.exists():
            fallback_slots_qs = base_slots_qs.filter(is_deleted=False, is_active=True).distinct()
            if fallback_slots_qs.exists():
                slots_qs = fallback_slots_qs
                slots_temporal_fallback = True

        all_slots_list = list(slots_qs.order_by('period_order', 'start_time'))
        slot_by_id = {str(s.id): s for s in all_slots_list}

        selected_period_orders = set()
        selected_slot_dedupe_keys = set()
        if t_slot_ids:
            for obj in base_slots_qs.filter(id__in=t_slot_ids):
                if obj.period_order is not None:
                    selected_period_orders.add(obj.period_order)
                selected_slot_dedupe_keys.add((
                    obj.period_order,
                    str(obj.start_time)[:5] if obj.start_time else '',
                    str(obj.end_time)[:5] if obj.end_time else '',
                    (obj.period_name or '').strip().lower()
                ))

        # 2. Parse optional Class Routine assignments & resolve all referenced teachers
        routine_teacher_uuids = set()
        routine_teacher_ints = set()
        for ra in routine_assignments:
            if not isinstance(ra, dict):
                continue
            rt_id = str(ra.get('teacher_id') or '').strip()
            if not rt_id:
                continue
            try:
                routine_teacher_uuids.add(uuid.UUID(rt_id))
            except (ValueError, TypeError):
                try:
                    routine_teacher_ints.add(int(rt_id))
                except (ValueError, TypeError):
                    pass

        slot_assigned_teacher_ids = [s.teacher_id for s in all_slots_list if s.teacher_id]

        teachers_qs = StaffProfile.objects.filter(
            is_deleted=False,
            is_active=True
        ).filter(
            Q(staff_type='TEACHING') |
            Q(designation__icontains='Teacher') |
            Q(designation__icontains='Ustadh') |
            Q(designation__icontains='Muallim') |
            Q(designation__icontains='Qari') |
            Q(designation__icontains='Faculty') |
            Q(id__in=slot_assigned_teacher_ids) |
            Q(id__in=routine_teacher_uuids) |
            Q(user_id__in=routine_teacher_ints)
        ).select_related('user', 'department', 'institution')

        if tenant_id:
            teachers_qs = teachers_qs.filter(institution_id=tenant_id)
        if t_dept_ids:
            teachers_qs = teachers_qs.filter(department_id__in=t_dept_ids)
        if t_teacher_raw_strs:
            teachers_qs = teachers_qs.filter(
                Q(id__in=t_teacher_uuids) | Q(user_id__in=t_teacher_ints)
            )

        # Exclude teachers whose joining date is after the requested attendance period
        teachers_qs = teachers_qs.filter(
            Q(joining_date__isnull=True, created_at__date__lte=end_date) |
            Q(joining_date__lte=end_date)
        ).distinct()

        teachers = list(teachers_qs.order_by('rank_order', 'employee_id'))

        # Auto-infer tenant_id from queried teachers if still not resolved
        if not tenant_id and teachers:
            inst_ids = list({t.institution_id for t in teachers if t.institution_id})
            if len(inst_ids) == 1:
                tenant_id = inst_ids[0]

        teacher_by_ref = {}
        for t_obj in teachers:
            teacher_by_ref[str(t_obj.id)] = t_obj
            if t_obj.user_id is not None:
                teacher_by_ref[str(t_obj.user_id)] = t_obj

        def _slot_matches_selected_period(slot_obj):
            if not t_slot_id_strs:
                return True
            slot_sig = (
                slot_obj.period_order,
                str(slot_obj.start_time)[:5] if slot_obj.start_time else '',
                str(slot_obj.end_time)[:5] if slot_obj.end_time else '',
                (slot_obj.period_name or '').strip().lower()
            )
            return (
                str(slot_obj.id) in t_slot_id_strs
                or (slot_obj.period_order is not None and slot_obj.period_order in selected_period_orders)
                or slot_sig in selected_slot_dedupe_keys
            )

        # Map each teacher -> exact assigned ClassPeriodSlots (DB FK + Class Routine + conducted fallback)
        teacher_slots_map = {}
        teacher_slot_seen = set()

        def _assign_slot_to_teacher(t_staff_id_str, slot_obj):
            if not t_staff_id_str or not slot_obj:
                return
            if not _slot_matches_selected_period(slot_obj):
                return
            pair_key = (t_staff_id_str, str(slot_obj.id))
            if pair_key in teacher_slot_seen:
                return
            teacher_slot_seen.add(pair_key)
            teacher_slots_map.setdefault(t_staff_id_str, []).append(slot_obj)

        for slot in all_slots_list:
            if slot.teacher_id and str(slot.teacher_id) in teacher_by_ref:
                _assign_slot_to_teacher(str(slot.teacher_id), slot)

        for ra in routine_assignments:
            if not isinstance(ra, dict):
                continue
            ra_slot_id = str(ra.get('period_slot_id') or '').strip()
            ra_teacher_ref = str(ra.get('teacher_id') or '').strip()
            matched_teacher = teacher_by_ref.get(ra_teacher_ref)
            matched_slot = slot_by_id.get(ra_slot_id)
            if not matched_slot and ra.get('period_order'):
                # Match by period_order + class_id if routine references a shared period slot
                ra_class_id = str(ra.get('class_id') or '').strip()
                matched_slot = next(
                    (
                        s for s in all_slots_list
                        if s.period_order == ra.get('period_order')
                        and (not ra_class_id or not s.student_class_id or str(s.student_class_id) == ra_class_id)
                    ),
                    None
                )
            if matched_teacher and matched_slot:
                if t_class_ids and ra.get('class_id') and str(ra.get('class_id')) not in {str(c) for c in t_class_ids}:
                    continue
                if t_section_ids and ra.get('section_id') and str(ra.get('section_id')) not in {str(sec) for sec in t_section_ids}:
                    continue
                _assign_slot_to_teacher(str(matched_teacher.id), matched_slot)

        # 3. Query student attendances within date range
        att_qs = StudentAttendance.objects.filter(
            date__gte=start_date,
            date__lte=end_date
        ).select_related('taken_by_teacher')
        if tenant_id:
            att_qs = att_qs.filter(student__institution_id=tenant_id)
        if t_class_ids:
            att_qs = att_qs.filter(Q(student_class_id__in=t_class_ids) | Q(student__student_class_id__in=t_class_ids))

        conducted_period_statuses = {}
        conducted_teacher_period_statuses = {}
        conducted_general_class_statuses = {}
        conducted_teacher_direct_statuses = {}
        staff_qr_att_map = {}

        teacher_ids = [t.id for t in teachers]
        if teacher_ids:
            for sa in StaffAttendance.objects.filter(
                staff_id__in=teacher_ids,
                date__gte=start_date,
                date__lte=end_date,
            ).values('staff_id', 'date', 'status'):
                staff_qr_att_map[(str(sa['staff_id']), sa['date'].isoformat())] = sa['status']

        for att in att_qs:
            d_str = att.date.isoformat()
            conductor_refs = set()
            if att.taken_by_teacher_id:
                conductor_refs.add(str(att.taken_by_teacher_id))
                if getattr(att, 'taken_by_teacher', None) and getattr(att.taken_by_teacher, 'user_id', None):
                    conductor_refs.add(str(att.taken_by_teacher.user_id))
            if att.marked_by_id:
                conductor_refs.add(str(att.marked_by_id))

            if att.period_slot_id:
                p_str = str(att.period_slot_id)
                conducted_period_statuses.setdefault((p_str, d_str), []).append(att.status)
                for cref in conductor_refs:
                    conducted_teacher_period_statuses.setdefault((p_str, cref, d_str), []).append(att.status)
                    # Link conducted period slot to teacher only when that slot has no explicit assignee
                    slot_match = slot_by_id.get(p_str)
                    if slot_match and not slot_match.teacher_id and cref in teacher_by_ref:
                        _assign_slot_to_teacher(str(teacher_by_ref[cref].id), slot_match)
            else:
                if att.student_class_id:
                    conducted_general_class_statuses.setdefault((str(att.student_class_id), d_str), []).append(att.status)
                elif att.student and att.student.student_class_id:
                    conducted_general_class_statuses.setdefault((str(att.student.student_class_id), d_str), []).append(att.status)
                for cref in conductor_refs:
                    conducted_teacher_direct_statuses.setdefault((cref, d_str), []).append(att.status)

        # 4. Holidays & Weekends
        holidays = []
        if tenant_id:
            holidays = list(AcademicCalendarEvent.objects.filter(
                institution_id=tenant_id,
                is_deleted=False,
                start_date__lte=end_date,
                end_date__gte=start_date,
                event_type__in=['PUBLIC_HOLIDAY', 'INSTITUTIONAL_HOLIDAY', 'VACATION']
            ))

        policy = AttendancePolicySetting.objects.filter(institution_id=tenant_id).first() if tenant_id else None
        weekend_days = policy.weekend_days if (policy and policy.weekend_days is not None) else ['FRIDAY']

        days_header = []
        curr_d = start_date

        while curr_d <= end_date:
            weekday_str = curr_d.strftime('%a').upper()
            is_weekend = curr_d.strftime('%A').upper() in weekend_days
            matching_holiday = next((h for h in holidays if h.start_date <= curr_d <= h.end_date), None)

            days_header.append({
                "date": curr_d.isoformat(),
                "day": curr_d.day,
                "month": curr_d.month,
                "year": curr_d.year,
                "weekday": weekday_str,
                "is_weekend": is_weekend,
                "is_holiday": is_weekend or bool(matching_holiday),
                "holiday_title": matching_holiday.title if matching_holiday else ("Weekend" if is_weekend else "")
            })
            curr_d += timedelta(days=1)

        # 5. Build Teacher Matrix Rows (Strictly from real configured ClassPeriodSlots — no synthetic General Routine rows)
        matrix_rows = []
        for t_idx, teacher in enumerate(teachers):
            assigned_slots = teacher_slots_map.get(str(teacher.id), [])
            if not assigned_slots:
                continue

            assigned_slots.sort(key=lambda s: (s.period_order or 0, str(s.start_time or '')))
            slots_to_iterate = assigned_slots

            t_name = (
                teacher.user.name
                or teacher.user.name_en
                or f"{teacher.user.first_name} {teacher.user.last_name}".strip()
            ) if teacher.user else teacher.employee_id
            t_desig = teacher.designation or ''
            t_dept = teacher.department.name if teacher.department else ''
            t_joining_date = str(teacher.joining_date) if getattr(teacher, 'joining_date', None) else (str(teacher.created_at.date()) if getattr(teacher, 'created_at', None) else None)

            for p_idx, slot in enumerate(slots_to_iterate):
                slot_id_str = str(slot.id) if slot else 'DEFAULT'
                daily_statuses = {}

                p_count = 0
                l_count = 0
                a_count = 0
                hol_count = 0

                slot_eff_from = str(slot.effective_from) if (slot and slot.effective_from) else None
                slot_eff_to = str(slot.effective_to) if (slot and slot.effective_to) else None

                for d_info in days_header:
                    d_key = d_info["date"]

                    if d_info["is_holiday"]:
                        hol_count += 1
                        daily_statuses[d_key] = 'HOLIDAY_EXCUSED'
                    else:
                        statuses = []
                        teacher_u_id = str(teacher.user_id) if teacher.user_id else None
                        teacher_s_id = str(teacher.id)

                        if slot and slot_id_str != 'DEFAULT':
                            # 1. Strictly match this teacher's specific assigned period slot roll-call first
                            if teacher_u_id and (slot_id_str, teacher_u_id, d_key) in conducted_teacher_period_statuses:
                                statuses = conducted_teacher_period_statuses[(slot_id_str, teacher_u_id, d_key)]
                            elif (slot_id_str, teacher_s_id, d_key) in conducted_teacher_period_statuses:
                                statuses = conducted_teacher_period_statuses[(slot_id_str, teacher_s_id, d_key)]
                            elif (slot_id_str, d_key) in conducted_period_statuses:
                                statuses = conducted_period_statuses[(slot_id_str, d_key)]
                            elif (teacher_s_id, d_key) in conducted_teacher_direct_statuses:
                                statuses = conducted_teacher_direct_statuses[(teacher_s_id, d_key)]
                            elif teacher_u_id and (teacher_u_id, d_key) in conducted_teacher_direct_statuses:
                                statuses = conducted_teacher_direct_statuses[(teacher_u_id, d_key)]
                            elif slot.student_class_id and (str(slot.student_class_id), d_key) in conducted_general_class_statuses:
                                statuses = conducted_general_class_statuses[(str(slot.student_class_id), d_key)]
                        else:
                            # 2. General teaching staff without dedicated period slots
                            if (teacher_s_id, d_key) in conducted_teacher_direct_statuses:
                                statuses = conducted_teacher_direct_statuses[(teacher_s_id, d_key)]
                            elif teacher_u_id and (teacher_u_id, d_key) in conducted_teacher_direct_statuses:
                                statuses = conducted_teacher_direct_statuses[(teacher_u_id, d_key)]
                            elif slot and slot.student_class_id and (str(slot.student_class_id), d_key) in conducted_general_class_statuses:
                                statuses = conducted_general_class_statuses[(str(slot.student_class_id), d_key)]
                            elif (None, d_key) in conducted_general_class_statuses:
                                statuses = conducted_general_class_statuses[(None, d_key)]

                        if not statuses and (teacher_s_id, d_key) in staff_qr_att_map:
                            statuses = [staff_qr_att_map[(teacher_s_id, d_key)]]

                        if statuses:
                            if any(st in ['PRESENT', 'HALF_DAY'] for st in statuses):
                                p_count += 1
                                daily_statuses[d_key] = 'PRESENT'
                            elif any(st == 'LATE' for st in statuses):
                                l_count += 1
                                daily_statuses[d_key] = 'LATE'
                            elif all(st == 'ON_LEAVE' for st in statuses):
                                daily_statuses[d_key] = 'ON_LEAVE'
                            elif all(st == 'ABSENT' for st in statuses):
                                # If all students were marked absent in roll-call, teacher conducted the period
                                p_count += 1
                                daily_statuses[d_key] = 'PRESENT'
                            else:
                                p_count += 1
                                daily_statuses[d_key] = 'PRESENT'
                        else:
                            # Day-level validity check:
                            # 1. Date is before teacher joining date
                            is_before_joining = bool(t_joining_date and d_key < t_joining_date)

                            # 2. Slot did not exist or was ended on this day
                            is_inactive_day = False
                            if slot and not slots_temporal_fallback:
                                if slot_eff_from and d_key < slot_eff_from:
                                    is_inactive_day = True
                                elif slot_eff_to and d_key > slot_eff_to:
                                    is_inactive_day = True

                            if is_before_joining or is_inactive_day:
                                daily_statuses[d_key] = 'NOT_APPLICABLE'
                            else:
                                today_iso = timezone.localdate().isoformat()
                                if d_key < today_iso and not d_info["is_holiday"]:
                                    a_count += 1
                                    daily_statuses[d_key] = 'ABSENT'
                                else:
                                    daily_statuses[d_key] = ''

                total_recorded = p_count + l_count + a_count
                conduction_rate = round((p_count + l_count) / total_recorded * 100, 1) if total_recorded > 0 else 100.0

                desc_parts = []
                if slot:
                    if slot.start_time and slot.end_time:
                        desc_parts.append(f"{str(slot.start_time)[:5]} - {str(slot.end_time)[:5]}")
                    if slot.period_name:
                        desc_parts.append(slot.period_name)
                    if slot.student_class:
                        desc_parts.append(f"({slot.student_class.name})")
                desc_str = " • ".join(desc_parts) if desc_parts else t_dept

                class_label = slot.student_class.name if (slot and slot.student_class) else ''
                section_label = slot.section.section_name if (slot and getattr(slot, 'section', None)) else ''
                sub_title_parts = [p for p in [class_label, section_label] if p]

                matrix_rows.append({
                    "row_key": f"{teacher.id}_{slot_id_str}",
                    "teacher_id": str(teacher.id),
                    "user_id": str(teacher.user_id) if teacher.user_id else None,
                    "id": str(teacher.id),
                    "roll_number": str(t_idx + 1),
                    "name": t_name,
                    "joining_date": t_joining_date,
                    "sub_title": " • ".join(sub_title_parts) if sub_title_parts else (t_desig or t_dept),
                    "department_id": str(slot.department_id) if (slot and slot.department_id) else (str(teacher.department_id) if teacher.department_id else None),
                    "department_name": t_dept,
                    "class_id": str(slot.student_class_id) if (slot and slot.student_class_id) else None,
                    "class_name": class_label,
                    "section_id": str(slot.section_id) if (slot and getattr(slot, 'section_id', None)) else None,
                    "section_name": section_label,
                    "period_name": slot.period_name if slot else '',
                    "period_name_i18n": getattr(slot, 'period_name_i18n', {}) or {},
                    "period_slot_id": slot_id_str if slot else None,
                    "period_order": slot.period_order if slot else (p_idx + 1),
                    "start_time": str(slot.start_time)[:5] if (slot and slot.start_time) else None,
                    "end_time": str(slot.end_time)[:5] if (slot and slot.end_time) else None,
                    "effective_from": str(slot.effective_from) if (slot and slot.effective_from) else None,
                    "effective_to": str(slot.effective_to) if (slot and slot.effective_to) else None,
                    "is_active": slot.is_active if slot else True,
                    "is_deleted": slot.is_deleted if slot else False,
                    "history_log": slot.history_log if slot else [],
                    "has_history": bool(slot and slot.history_log and len(slot.history_log) > 0),
                    "period_count": len(slots_to_iterate),
                    "period_index": p_idx,
                    "daily_statuses": daily_statuses,
                    "totals": {
                        "present": p_count,
                        "late": l_count,
                        "absent": a_count,
                        "holiday_excused": hol_count,
                        "total_recorded": total_recorded,
                        "conduction_rate": conduction_rate,
                        "attendance_rate": conduction_rate,
                    }
                })

        return Response({
            "year": year,
            "month": month,
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "total_days": len(days_header),
            "days_header": days_header,
            "teachers_matrix": matrix_rows,
            "total_teachers": len({r["teacher_id"] for r in matrix_rows}),
            "periods": [
                {
                    "id": str(p.id),
                    "name": p.period_name,
                    "name_i18n": getattr(p, 'period_name_i18n', {}) or {},
                    "order": p.period_order,
                    "period_order": p.period_order,
                    "start_time": str(p.start_time)[:5] if p.start_time else "",
                    "end_time": str(p.end_time)[:5] if p.end_time else "",
                    "student_class": str(p.student_class_id) if p.student_class_id else None,
                    "section": str(p.section_id) if getattr(p, 'section_id', None) else None,
                    "teacher_id": str(p.teacher_id) if p.teacher_id else None,
                }
                for p in all_slots_list
            ],
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='daily-summary')
    def daily_summary(self, request):
        date_str = request.query_params.get('date', str(timezone.localdate()))
        class_id = request.query_params.get('class_id')
        group_id = request.query_params.get('group_id')
        slot_id = request.query_params.get('session_slot_id')

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)

        qs = StudentAttendance.objects.filter(date=date_str)
        if tenant_id:
            qs = qs.filter(student__institution_id=tenant_id)
        if class_id and class_id != 'ALL':
            qs = qs.filter(student__student_class_id=class_id)
        if group_id and group_id != 'ALL':
            qs = qs.filter(student__student_group_id=group_id)
        if slot_id and slot_id != 'ALL':
            qs = qs.filter(session_slot_id=slot_id)

        present = qs.filter(status='PRESENT').count()
        late = qs.filter(status='LATE').count()
        absent = qs.filter(status='ABSENT').count()
        half_day = qs.filter(status='HALF_DAY').count()
        on_leave = qs.filter(status='ON_LEAVE').count()
        holiday = qs.filter(status='HOLIDAY_EXCUSED').count()

        total = present + late + absent + half_day + on_leave
        rate = round(((present + late + (half_day * 0.5)) / total * 100), 1) if total > 0 else 0.0

        return Response({
            "date": date_str,
            "present": present,
            "late": late,
            "absent": absent,
            "half_day": half_day,
            "on_leave": on_leave,
            "holiday_excused": holiday,
            "total_recorded": total,
            "attendance_rate": rate
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='period-roll-call')
    def period_roll_call(self, request):
        serializer = StudentPeriodRollCallSerializer(data=request.data)
        if not serializer.is_valid():
            print("PERIOD_ROLL_CALL VALIDATION ERRORS:", serializer.errors)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        date_val = serializer.validated_data['date']
        period_slot_id = serializer.validated_data['period_slot_id']
        class_id = serializer.validated_data.get('class_id')
        group_id = serializer.validated_data.get('group_id')
        taken_by_teacher_id = serializer.validated_data.get('taken_by_teacher_id')
        substitute_teacher_id = serializer.validated_data.get('substitute_teacher_id')
        records = serializer.validated_data['records']

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)

        period_slot = DynamicPeriodSlot.objects.filter(id=period_slot_id, is_deleted=False).first()
        if not period_slot:
            return Response({"error": "Invalid or missing dynamic period slot."}, status=status.HTTP_400_BAD_REQUEST)

        teacher_obj = TeacherProfile.objects.filter(id=taken_by_teacher_id).first() if taken_by_teacher_id else None
        substitute_obj = TeacherProfile.objects.filter(id=substitute_teacher_id).first() if substitute_teacher_id else None

        created_or_updated = 0
        with transaction.atomic():
            for item in records:
                student_id = item['student_id']
                student = Student.objects.filter(id=student_id, is_deleted=False).first()
                if not student:
                    continue

                if tenant_id and student.institution_id and str(student.institution_id) != str(tenant_id):
                    continue

                StudentAttendance.objects.update_or_create(
                    student=student,
                    period_slot=period_slot,
                    date=date_val,
                    defaults={
                        'student_class': student.student_class,
                        'status': item.get('status', 'PRESENT'),
                        'in_time': item.get('in_time'),
                        'out_time': item.get('out_time'),
                        'taken_by_teacher': teacher_obj,
                        'substitute_teacher': substitute_obj,
                        'remarks': item.get('remarks', ''),
                        'marked_by': request.user if request.user.is_authenticated else None,
                        'source': 'PERIOD_ROLL_CALL'
                    }
                )
                created_or_updated += 1

            # Auto-sync Teacher Period Attendance Record if routine schedule exists
            if teacher_obj or substitute_obj:
                routine_query = TeacherRoutineSchedule.objects.filter(
                    period_slot=period_slot,
                    is_active=True
                )
                if class_id:
                    routine_query = routine_query.filter(student_class_id=class_id)
                if teacher_obj:
                    routine_query = routine_query.filter(teacher=teacher_obj)

                routine = routine_query.first()
                if routine:
                    att_status = 'SUBSTITUTED' if substitute_obj else 'PRESENT'
                    TeacherPeriodAttendanceRecord.objects.update_or_create(
                        schedule=routine,
                        date=date_val,
                        defaults={
                            'institution_id': routine.institution_id,
                            'teacher': routine.teacher,
                            'substitute_teacher': substitute_obj,
                            'status': att_status,
                            'is_conducted': True,
                            'marked_by': request.user if request.user.is_authenticated else None
                        }
                    )

        return Response({
            "status": "success",
            "message": f"Recorded period roll call for {created_or_updated} students.",
            "count": created_or_updated,
            "period_slot": period_slot.period_name,
            "date": str(date_val)
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='bunk-discrepancy')
    def bunk_discrepancy(self, request):
        date_str = request.query_params.get('date', str(timezone.localdate()))
        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)

        try:
            target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
        except Exception:
            target_date = timezone.localdate()

        gate_entries = GateEntryExitLog.objects.filter(
            direction='ENTRY',
            punch_time__date=target_date,
            student__isnull=False
        ).select_related('student', 'student__student_class')

        if tenant_id:
            gate_entries = gate_entries.filter(institution_id=tenant_id)

        entered_student_ids = list(gate_entries.values_list('student_id', flat=True).distinct())

        absent_records = StudentAttendance.objects.filter(
            student_id__in=entered_student_ids,
            date=target_date,
            status='ABSENT'
        ).select_related('student', 'student__student_class', 'period_slot')

        discrepancy_list = []
        for rec in absent_records:
            gate_log = gate_entries.filter(student_id=rec.student_id).first()
            discrepancy_list.append({
                "student_id": rec.student_id,
                "student_name": rec.student.name,
                "roll_number": rec.student.roll_number,
                "class_name": rec.student.student_class.name if rec.student.student_class else '',
                "gate_entry_time": gate_log.punch_time.strftime('%I:%M %p') if gate_log else 'Gate Checked In',
                "missed_period_name": rec.period_slot.period_name if rec.period_slot else 'Class Period',
                "date": str(rec.date),
                "remarks": rec.remarks or "Gate Entry Logged, but marked ABSENT in classroom."
            })

        return Response({
            "date": str(target_date),
            "total_discrepancies": len(discrepancy_list),
            "discrepancies": discrepancy_list
        }, status=status.HTTP_200_OK)


def gregorian_to_hijri(date_obj):
    try:
        y, m, d = date_obj.year, date_obj.month, date_obj.day
        if m < 3:
            y -= 1
            m += 12
        a = int(y / 100)
        b = 2 - a + int(a / 4)
        jd = int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + b - 1524.5
        l = jd - 1948440 + 10632
        n = int((l - 1) / 10631)
        l = l - 10631 * n + 354
        j = (int((10985 - l) / 5316)) * (int((50 * l) / 17719)) + (int(l / 5670)) * (int((43 * l) / 15238))
        l = l - (int((30 - j) / 15)) * (int((17719 * j) / 50)) - (int(j / 16)) * (int((15238 * j) / 43)) + 29
        m_h = int((24 * l) / 709)
        d_h = int(l - int((709 * m_h) / 24))
        y_h = int(30 * n + j - 30)

        HIJRI_MONTHS = [
            "Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani",
            "Jumada al-Awwal", "Jumada al-Thani", "Rajab", "Sha'ban",
            "Ramadan", "Shawwal", "Dhu al-Qi'dah", "Dhu al-Hijjah"
        ]
        month_idx = max(0, min(11, m_h - 1))
        return {
            "day": d_h,
            "month_number": m_h,
            "month_name": HIJRI_MONTHS[month_idx],
            "year": y_h,
            "formatted": f"{d_h} {HIJRI_MONTHS[month_idx]}"
        }
    except Exception:
        return {"day": date_obj.day, "month_number": 1, "month_name": "Hijri", "year": 1448, "formatted": f"{date_obj.day} Hijri"}


class TeacherMatrixViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def list(self, request):
        try:
            year = int(request.query_params.get('year', timezone.localdate().year))
            month = int(request.query_params.get('month', timezone.localdate().month))
        except ValueError:
            year = timezone.localdate().year
            month = timezone.localdate().month

        import calendar
        num_days = calendar.monthrange(year, month)[1]
        start_date = date(year, month, 1)
        end_date = date(year, month, num_days)

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)

        routines_qs = TeacherRoutineSchedule.objects.filter(is_active=True).select_related(
            'teacher', 'period_slot', 'student_class', 'student_group'
        ).order_by('teacher__name_en', 'period_slot__period_order', 'student_class__name')

        if tenant_id:
            routines_qs = routines_qs.filter(institution_id=tenant_id)

        teacher_id_filter = request.query_params.get('teacher_id')
        if teacher_id_filter and teacher_id_filter != 'ALL':
            routines_qs = routines_qs.filter(teacher_id=teacher_id_filter)

        class_id_filter = request.query_params.get('class_id')
        if class_id_filter and class_id_filter != 'ALL':
            routines_qs = routines_qs.filter(student_class_id=class_id_filter)

        routines = list(routines_qs)

        att_qs = TeacherPeriodAttendanceRecord.objects.filter(
            schedule__in=routines,
            date__gte=start_date,
            date__lte=end_date
        ).select_related('teacher', 'substitute_teacher')

        att_map = {}
        for att in att_qs:
            if att.schedule_id not in att_map:
                att_map[att.schedule_id] = {}
            sub_name = att.substitute_teacher.name_en if att.substitute_teacher else ''
            att_map[att.schedule_id][att.date.day] = {
                "id": str(att.id),
                "status": att.status,
                "is_conducted": att.is_conducted,
                "substitute_teacher_id": att.substitute_teacher_id,
                "substitute_teacher_name": sub_name,
                "remarks": att.remarks
            }

        holidays = []
        if tenant_id:
            holidays = list(AcademicCalendarEvent.objects.filter(
                institution_id=tenant_id,
                is_deleted=False,
                start_date__lte=end_date,
                end_date__gte=start_date,
                event_type__in=['PUBLIC_HOLIDAY', 'INSTITUTIONAL_HOLIDAY', 'VACATION']
            ))

        policy = AttendancePolicySetting.objects.filter(institution_id=tenant_id).first() if tenant_id else None
        weekend_days = policy.weekend_days if (policy and policy.weekend_days is not None) else ['FRIDAY']

        days_header = []
        for day in range(1, num_days + 1):
            d = date(year, month, day)
            weekday_str = d.strftime('%a').upper()
            weekday_full = d.strftime('%A').upper()
            is_friday = weekday_full == 'FRIDAY'
            is_weekend = weekday_full in weekend_days
            matching_holiday = next((h for h in holidays if h.start_date <= d <= h.end_date), None)
            hijri_info = gregorian_to_hijri(d)

            days_header.append({
                "day": day,
                "date_str": str(d),
                "weekday": weekday_str,
                "is_friday": is_friday,
                "is_weekend": is_weekend,
                "is_holiday": is_weekend or bool(matching_holiday),
                "holiday_title": matching_holiday.title if matching_holiday else ("Friday / Weekend" if is_weekend else ""),
                "hijri_day": hijri_info["day"],
                "hijri_month": hijri_info["month_name"],
                "hijri_year": hijri_info["year"],
                "hijri_formatted": hijri_info["formatted"]
            })

        teacher_grouped = {}
        for r in routines:
            t_id = r.teacher_id
            if t_id not in teacher_grouped:
                teacher_grouped[t_id] = {
                    "teacher_id": t_id,
                    "teacher_name": r.teacher.name_en or (r.teacher.user.phone_number if r.teacher.user else f"Teacher #{t_id}"),
                    "designation": r.teacher.designation or "Teacher",
                    "rows": []
                }

            s_map = att_map.get(r.id, {})
            present_cnt = 0
            absent_cnt = 0
            for d in range(1, num_days + 1):
                cell = s_map.get(d)
                if cell:
                    if cell['status'] in ['PRESENT', 'SUBSTITUTED'] and cell['is_conducted']:
                        present_cnt += 1
                    elif cell['status'] in ['ABSENT', 'LEAVE']:
                        absent_cnt += 1

            start_t = r.period_slot.start_time.strftime('%I:%M %p') if r.period_slot.start_time else ''
            end_t = r.period_slot.end_time.strftime('%I:%M %p') if r.period_slot.end_time else ''
            time_display = f"{start_t} - {end_t}" if start_t and end_t else ""

            teacher_grouped[t_id]["rows"].append({
                "schedule_id": str(r.id),
                "period_slot_id": str(r.period_slot_id),
                "period_name": r.period_slot.period_name,
                "period_order": r.period_slot.period_order,
                "time_display": time_display,
                "class_id": r.student_class_id,
                "class_name": r.student_class.name,
                "group_name": r.student_group.name if r.student_group else '',
                "subject_or_kitab_name": r.subject_or_kitab_name,
                "room_number": r.room_number,
                "daily_statuses": s_map,
                "present_count": present_cnt,
                "absent_count": absent_cnt,
                "total_scheduled": present_cnt + absent_cnt
            })

        matrix_teachers = list(teacher_grouped.values())

        daily_class_counts = {}
        monthly_grand_total = 0
        for day in range(1, num_days + 1):
            day_classes = 0
            for r in routines:
                cell = att_map.get(r.id, {}).get(day)
                if cell and cell['status'] in ['PRESENT', 'SUBSTITUTED'] and cell['is_conducted']:
                    day_classes += 1
            daily_class_counts[day] = day_classes
            monthly_grand_total += day_classes

        first_hijri = days_header[0]["hijri_month"] if days_header else ""
        last_hijri = days_header[-1]["hijri_month"] if days_header else ""
        hijri_month_span = first_hijri if first_hijri == last_hijri else f"{first_hijri} - {last_hijri}"

        return Response({
            "year": year,
            "month": month,
            "total_days": num_days,
            "hijri_month_span": hijri_month_span,
            "hijri_year": days_header[0]["hijri_year"] if days_header else 1448,
            "days_header": days_header,
            "teachers": matrix_teachers,
            "daily_class_counts": daily_class_counts,
            "monthly_grand_total": monthly_grand_total,
            "total_schedules": len(routines)
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='bulk-update')
    def bulk_update(self, request):
        serializer = TeacherMatrixBulkUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        records = serializer.validated_data['records']

        updated_count = 0
        with transaction.atomic():
            for item in records:
                sched_id = item['schedule_id']
                date_val = item['date']
                stat = item['status']
                sub_id = item.get('substitute_teacher_id')
                remarks = item.get('remarks', '')

                schedule = TeacherRoutineSchedule.objects.filter(id=sched_id).first()
                if not schedule:
                    continue

                sub_teacher = TeacherProfile.objects.filter(id=sub_id).first() if sub_id else None
                is_conducted = stat in ['PRESENT', 'SUBSTITUTED']

                TeacherPeriodAttendanceRecord.objects.update_or_create(
                    schedule=schedule,
                    date=date_val,
                    defaults={
                        'institution_id': schedule.institution_id,
                        'teacher': schedule.teacher,
                        'substitute_teacher': sub_teacher,
                        'status': stat,
                        'is_conducted': is_conducted,
                        'remarks': remarks,
                        'marked_by': request.user if request.user.is_authenticated else None
                    }
                )
                updated_count += 1

        return Response({
            "status": "success",
            "message": f"Updated {updated_count} teacher period attendance records.",
            "count": updated_count
        }, status=status.HTTP_200_OK)


class GateLogViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = GateEntryExitLogSerializer
    queryset = GateEntryExitLog.objects.all()

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        qs = GateEntryExitLog.objects.select_related(
            'institution', 'student', 'student__student_class', 'staff', 'staff__user', 'recorded_by'
        )
        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id:
            qs = qs.filter(institution_id=tenant_id)
        date_str = self.request.query_params.get('date')
        start_date_str = self.request.query_params.get('start_date')
        end_date_str = self.request.query_params.get('end_date')
        if start_date_str and end_date_str:
            qs = qs.filter(punch_time__date__gte=start_date_str, punch_time__date__lte=end_date_str)
        elif date_str:
            qs = qs.filter(punch_time__date=date_str)
        elif start_date_str:
            qs = qs.filter(punch_time__date__gte=start_date_str)
        elif end_date_str:
            qs = qs.filter(punch_time__date__lte=end_date_str)

        direction = self.request.query_params.get('direction')
        if direction and direction != 'ALL':
            qs = qs.filter(direction=direction.upper())

        person_type = (self.request.query_params.get('person_type') or '').upper()
        if person_type == 'STUDENT':
            qs = qs.filter(student__isnull=False)
        elif person_type == 'STAFF':
            staff_emp_ids = StaffProfile.objects.filter(institution_id=tenant_id).values_list('employee_id', flat=True) if tenant_id else []
            qs = qs.filter(Q(staff__isnull=False) | Q(barcode_or_rfid__in=list(staff_emp_ids)))
        elif person_type == 'VISITOR':
            staff_emp_ids = StaffProfile.objects.filter(institution_id=tenant_id).values_list('employee_id', flat=True) if tenant_id else []
            qs = qs.filter(student__isnull=True, staff__isnull=True).exclude(barcode_or_rfid__in=list(staff_emp_ids))

        person_id = (self.request.query_params.get('person_id') or '').strip()
        if person_id:
            person_q = Q(barcode_or_rfid__iexact=person_id)
            try:
                uuid.UUID(person_id)
                person_q |= Q(student_id=person_id) | Q(staff__user__staff_profiles__id=person_id)
            except (ValueError, TypeError):
                try:
                    pid_int = int(person_id)
                    person_q |= Q(staff_id=pid_int) | Q(staff__user_id=pid_int)
                except (ValueError, TypeError):
                    pass
            qs = qs.filter(person_q).distinct()

        device_name = (self.request.query_params.get('device_name') or '').strip()
        if device_name and device_name.upper() != 'ALL':
            qs = qs.filter(device_name__iexact=device_name)

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(person_name__icontains=search) |
                Q(barcode_or_rfid__icontains=search) |
                Q(gate_pass_reason__icontains=search) |
                Q(device_name__icontains=search) |
                Q(student__name__icontains=search) |
                Q(student__name_en__icontains=search) |
                Q(student__roll_number__icontains=search) |
                Q(staff__name_en__icontains=search)
            )
        return qs.order_by('-punch_time')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        serializer.save(institution_id=tenant_id, recorded_by=self.request.user)

    @action(detail=False, methods=['post'], url_path='log-punch')
    def log_punch(self, request):
        barcode = str(request.data.get('barcode_or_rfid') or '').strip()
        raw_direction = str(request.data.get('direction') or 'AUTO').upper()
        reason = str(request.data.get('gate_pass_reason') or request.data.get('remarks') or '').strip()
        device_name = str(request.data.get('device_name') or 'Main Gate').strip() or 'Main Gate'
        student_id = request.data.get('student_id')
        staff_id = request.data.get('staff_id')
        person_name = str(request.data.get('person_name') or '').strip()
        punch_time_raw = request.data.get('punch_time')

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"error": "No active institution scope."}, status=status.HTTP_400_BAD_REQUEST)

        student = None
        staff = None
        staff_profile_obj = None

        if student_id:
            student = Student.objects.filter(id=student_id, institution_id=tenant_id).first()
        elif barcode:
            student = Student.objects.filter(
                Q(roll_number__iexact=barcode) | Q(student_id_card_number__iexact=barcode) | Q(uniq_id__iexact=barcode),
                institution_id=tenant_id
            ).first()

        if staff_id:
            staff_id_str = str(staff_id).strip()
            try:
                uuid.UUID(staff_id_str)
                staff_profile_obj = StaffProfile.objects.filter(
                    id=staff_id_str, institution_id=tenant_id
                ).select_related('user').first()
                if staff_profile_obj and staff_profile_obj.user_id:
                    staff = TeacherProfile.objects.filter(user_id=staff_profile_obj.user_id).first()
            except (ValueError, TypeError):
                staff = TeacherProfile.objects.filter(
                    Q(id=staff_id_str) | Q(user_id=staff_id_str),
                    user__staff_profiles__institution_id=tenant_id,
                ).first()
        elif barcode and not student:
            staff_profile_obj = StaffProfile.objects.filter(
                Q(employee_id__iexact=barcode) | Q(user__phone_number__iexact=barcode),
                institution_id=tenant_id,
            ).select_related('user').first()
            if staff_profile_obj and staff_profile_obj.user_id:
                staff = TeacherProfile.objects.filter(user_id=staff_profile_obj.user_id).first()
            if not staff:
                staff = TeacherProfile.objects.filter(
                    Q(user__phone_number__iexact=barcode) | Q(user__staff_profiles__employee_id__iexact=barcode),
                    user__staff_profiles__institution_id=tenant_id,
                ).first()

        if staff_profile_obj and not staff and staff_profile_obj.user_id:
            staff, _ = TeacherProfile.objects.get_or_create(
                user_id=staff_profile_obj.user_id,
                defaults={
                    "name_en": getattr(staff_profile_obj.user, 'name', '') or staff_profile_obj.employee_id or 'Staff',
                    "designation": staff_profile_obj.designation or 'Staff',
                }
            )

        resolved_punch_dt = timezone.now()
        if punch_time_raw:
            parsed_dt = parse_datetime(str(punch_time_raw))
            if parsed_dt:
                if timezone.is_naive(parsed_dt):
                    parsed_dt = timezone.make_aware(parsed_dt, timezone.get_current_timezone())
                resolved_punch_dt = parsed_dt

        # Auto-toggle direction based on latest punch of that person today
        if raw_direction == 'AUTO':
            prev_qs = GateEntryExitLog.objects.filter(
                institution_id=tenant_id,
                punch_time__date=resolved_punch_dt.date(),
            )
            if student:
                prev_qs = prev_qs.filter(student=student)
            elif staff:
                prev_qs = prev_qs.filter(staff=staff)
            elif barcode:
                prev_qs = prev_qs.filter(barcode_or_rfid__iexact=barcode)
            else:
                prev_qs = prev_qs.none()
            last_punch = prev_qs.order_by('-punch_time').first()
            direction = 'EXIT' if (last_punch and last_punch.direction == 'ENTRY') else 'ENTRY'
        elif raw_direction in ('ENTRY', 'EXIT'):
            direction = raw_direction
        else:
            direction = 'ENTRY'

        resolved_barcode = barcode or (
            getattr(student, 'uniq_id', '') if student
            else (staff_profile_obj.employee_id if staff_profile_obj else '')
        )
        name = (
            (getattr(student, 'name_en', None) or student.name) if student
            else (
                staff.name_en if staff
                else (
                    (getattr(staff_profile_obj.user, 'name', None) if (staff_profile_obj and staff_profile_obj.user) else '')
                    or person_name
                    or resolved_barcode
                    or 'Campus Visitor'
                )
            )
        )

        log = GateEntryExitLog.objects.create(
            institution_id=tenant_id,
            student=student,
            staff=staff,
            person_name=name,
            barcode_or_rfid=resolved_barcode,
            punch_time=resolved_punch_dt,
            direction=direction,
            gate_pass_reason=reason,
            device_name=device_name,
            recorded_by=request.user if request.user.is_authenticated else None
        )
        return Response(GateEntryExitLogSerializer(log).data, status=status.HTTP_201_CREATED)


class AdHocHeadcountViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = AdHocHeadcountSessionSerializer
    queryset = AdHocHeadcountSession.objects.all()

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        qs = AdHocHeadcountSession.objects.select_related('institution', 'student_class', 'student_group', 'conducted_by')
        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id:
            qs = qs.filter(institution_id=tenant_id)
        return qs.order_by('-date_time')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        serializer.save(institution_id=tenant_id, conducted_by=self.request.user)

    @action(detail=True, methods=['post'], url_path='verify-students')
    def verify_students(self, request, pk=None):
        session = self.get_object()
        student_ids = request.data.get('verified_student_ids', [])
        notes = request.data.get('notes', session.notes)
        session.verified_student_ids = student_ids
        session.total_verified = len(student_ids)
        session.notes = notes
        session.save(update_fields=['verified_student_ids', 'total_verified', 'notes'])
        return Response(AdHocHeadcountSessionSerializer(session).data, status=status.HTTP_200_OK)


class BiometricDeviceViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = BiometricDeviceSerializer
    queryset = BiometricDevice.objects.all()

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()
        qs = BiometricDevice.objects.all()
        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)
        if tenant_id:
            qs = qs.filter(institution_id=tenant_id)
        return qs.order_by('device_name')

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        serializer.save(institution_id=tenant_id)

    @action(detail=True, methods=['post'], url_path='ping')
    def ping(self, request, pk=None):
        device = self.get_object()
        device.last_heartbeat = timezone.now()
        device.save(update_fields=['last_heartbeat'])
        return Response({
            "status": "online",
            "device_name": device.device_name,
            "device_serial": device.device_serial,
            "last_heartbeat": device.last_heartbeat
        }, status=status.HTTP_200_OK)


class BiometricGatewayViewSet(viewsets.ViewSet):
    permission_classes = [AllowAny]

    @action(detail=False, methods=['post'], url_path='push')
    def device_push(self, request):
        serial = request.data.get('serial_number') or request.data.get('SN') or request.query_params.get('SN')
        device_token = request.headers.get('X-Device-Token') or request.headers.get('X-API-Key') or request.data.get('device_token')

        if not serial:
            return Response({"error": "Device serial identifier is required."}, status=status.HTTP_400_BAD_REQUEST)

        device = BiometricDevice.objects.filter(device_serial=serial, is_active=True).first()
        if not device:
            return Response({"error": "Unregistered or inactive biometric device."}, status=status.HTTP_403_FORBIDDEN)

        if device.api_key_or_token:
            if not device_token or not hmac.compare_digest(str(device.api_key_or_token), str(device_token)):
                return Response({"error": "Invalid biometric device authentication token."}, status=status.HTTP_403_FORBIDDEN)

        punches = request.data.get('punches', [])
        if not punches and 'user_pin' in request.data:
            punches = [request.data]

        device.last_heartbeat = timezone.now()
        device.save(update_fields=['last_heartbeat'])

        from core.services.qr_attendance_service import process_qr_attendance_scan

        processed_count = 0
        results = []
        with transaction.atomic():
            for p in punches:
                pin = str(p.get('user_pin') or p.get('PIN') or p.get('card_no') or p.get('qr_payload', '')).strip()
                punch_time_raw = p.get('timestamp') or p.get('time')
                try:
                    punch_dt = datetime.fromisoformat(punch_time_raw) if punch_time_raw else timezone.now()
                except Exception:
                    punch_dt = timezone.now()

                p_type = p.get('punch_type', 'CHECK_IN')
                scan_mode = str(p.get('mode') or ('GATE' if device.device_type in ('QR_KIOSK', 'USB_HID_SCANNER', 'RFID_GATE') else 'GATE')).upper()
                direction = 'EXIT' if p_type in ('CHECK_OUT', 'BREAK_OUT') else ('ENTRY' if p_type in ('CHECK_IN', 'BREAK_IN') else 'AUTO')

                outcome = process_qr_attendance_scan(
                    institution_id=device.institution_id,
                    raw_payload=pin,
                    mode=scan_mode,
                    scan_channel='HARDWARE_GATEWAY',
                    direction=direction,
                    device_name=device.device_name,
                    device=device,
                    period_slot_id=p.get('period_slot_id'),
                    session_slot_id=p.get('session_slot_id'),
                    headcount_session_id=p.get('headcount_session_id'),
                    client_scan_id=str(p.get('client_scan_id') or '').strip(),
                    scanned_at=punch_dt,
                )
                results.append(outcome)
                if outcome.get('success') and outcome.get('status') in ('MARKED', 'IDEMPOTENT_REPLAY'):
                    processed_count += 1

        return Response({
            "status": "success",
            "received_punches": len(punches),
            "auto_processed": processed_count,
            "results": results,
        }, status=status.HTTP_200_OK)


class AttendancePolicyViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsAuthenticated(), IsInstitutionAdmin()]
        return [IsAuthenticated()]

    def list(self, request):
        from core.services import sync_weekly_holiday_calendar_event

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"error": "No active institution scope."}, status=status.HTTP_400_BAD_REQUEST)

        policy, _ = AttendancePolicySetting.objects.get_or_create(
            institution_id=tenant_id,
            defaults={'weekend_days': ['FRIDAY'], 'default_mode': 'DAILY_SINGLE'}
        )
        sync_weekly_holiday_calendar_event(tenant_id, policy=policy, ensure_only=True)
        return Response(AttendancePolicySettingSerializer(policy).data, status=status.HTTP_200_OK)

    def create(self, request):
        from core.services import sync_weekly_holiday_calendar_event

        tenant_id = get_scoped_tenant_id(request) or getattr(request.user, 'institution_id', None)
        if not tenant_id:
            return Response({"error": "No active institution scope."}, status=status.HTTP_400_BAD_REQUEST)

        policy, _ = AttendancePolicySetting.objects.get_or_create(institution_id=tenant_id)
        serializer = AttendancePolicySettingSerializer(policy, data=request.data, partial=True)
        if serializer.is_valid():
            updated_policy = serializer.save()
            sync_weekly_holiday_calendar_event(
                tenant_id,
                policy=updated_policy,
                created_by=request.user,
                ensure_only=False,
            )
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

