"""
Guardian Management Views & ViewSets.
Enterprise CRUD, family ward linking/merging, portal credentials issuance & reset,
PTM communication logs, and Super/Institution Admin admission backfill triggers.
"""
import re
from django.db import transaction
from django.db.models import Q, Count
from django.contrib.auth import get_user_model
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.models import GuardianProfile, GuardianCommunicationLog, Student, StudentGuardian, UserRole
from core.permissions import HasSectionAccess, IsAdminUserRole
from core.services import get_scoped_tenant_id, resolve_request_institution
from core.services.student_service import (
    _generate_initial_login_password,
    _next_unique_user_phone_handle,
    backfill_all_admission_accounts,
)
from .serializers import GuardianProfileSerializer, GuardianCommunicationLogSerializer

User = get_user_model()


class GuardianProfileViewSet(viewsets.ModelViewSet):
    """
    Unified ViewSet for Guardian Directory, Profile Hub, Portal Credentials,
    Family Merging, and Communication Logs.
    """
    serializer_class = GuardianProfileSerializer
    permission_classes = [IsAuthenticated, HasSectionAccess]
    required_section_key = 'guardian_management'

    def _is_staff_or_admin(self, user) -> bool:
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN':
            return True
        if getattr(user, 'is_staff', False):
            return True
        return getattr(user, 'user_type', '').upper() in {
            'ADMIN', 'DIRECTOR', 'HEADMASTER', 'PRINCIPAL', 'TEACHER', 'STAFF'
        }

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return GuardianProfile.objects.none()

        show_trash = self.request.query_params.get('trash') == 'true'
        qs = (
            GuardianProfile.objects
            .filter(is_deleted=show_trash)
            .select_related('user', 'institution')
            .prefetch_related(
                'students',
                'students__student_class',
                'students__section',
                'students__branch',
                'students__guardian_detail',
                'communications',
            )
            .annotate(linked_wards_count=Count('students', distinct=True))
            .order_by('-created_at', '-id')
        )

        # Restrict non-staff guardians to their own record
        if not self._is_staff_or_admin(user):
            return qs.filter(user=user)

        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id:
            qs = qs.filter(Q(institution_id=tenant_id) | Q(students__institution_id=tenant_id)).distinct()

        # Filters
        search = (self.request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(name_en__icontains=search)
                | Q(name_bn__icontains=search)
                | Q(guardian_code__icontains=search)
                | Q(nid_no__icontains=search)
                | Q(user__phone_number__icontains=search)
                | Q(user__email__icontains=search)
                | Q(alternate_phone__icontains=search)
                | Q(students__name_en__icontains=search)
                | Q(students__uniq_id__icontains=search)
            ).distinct()

        portal_status = (self.request.query_params.get('portal_status') or '').strip().lower()
        if portal_status == 'active':
            qs = qs.filter(portal_enabled=True, user__is_active=True)
        elif portal_status == 'disabled':
            qs = qs.filter(Q(portal_enabled=False) | Q(user__is_active=False))

        branch_id = (self.request.query_params.get('branch_id') or '').strip()
        if branch_id:
            qs = qs.filter(students__branch_id=branch_id).distinct()

        class_id = (self.request.query_params.get('class_id') or '').strip()
        if class_id:
            qs = qs.filter(students__student_class_id=class_id).distinct()

        ward_filter = (self.request.query_params.get('ward_filter') or '').strip().lower()
        if ward_filter == 'multi':
            qs = qs.filter(linked_wards_count__gt=1)
        elif ward_filter == 'single':
            qs = qs.filter(linked_wards_count=1)
        elif ward_filter == 'unlinked':
            qs = qs.filter(linked_wards_count=0)

        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        if self.action in ('retrieve',):
            ctx['include_finance'] = True
        return ctx

    def _require_admin_mutation(self):
        user = self.request.user
        if user.is_superuser or getattr(user, 'user_type', '').upper() in {'SUPER_ADMIN', 'ADMIN', 'DIRECTOR', 'PRINCIPAL', 'HEADMASTER'} or getattr(user, 'is_staff', False):
            return
        raise PermissionDenied("Administrator permissions are required to modify guardian records.")

    @action(detail=False, methods=['get'], url_path='kpis')
    def kpis(self, request):
        qs = self.get_queryset()
        total = qs.count()
        active_portal = qs.filter(portal_enabled=True, user__is_active=True).count()
        multi_wards = qs.filter(linked_wards_count__gt=1).count()
        total_wards = Student.objects.filter(guardians__in=qs).distinct().count()
        tenant_id = get_scoped_tenant_id(request)
        comm_qs = GuardianCommunicationLog.objects.all()
        if tenant_id:
            comm_qs = comm_qs.filter(institution_id=tenant_id)
        return Response({
            'total_guardians': total,
            'active_portal': active_portal,
            'disabled_portal': max(0, total - active_portal),
            'multi_ward_guardians': multi_wards,
            'total_linked_students': total_wards,
            'total_communications': comm_qs.count(),
        })

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        self._require_admin_mutation()
        data = request.data or {}
        inst = resolve_request_institution(request)
        if not inst:
            raise ValidationError({'institution': 'Active academy institution is required.'})

        name_i18n = data.get('name_i18n') if isinstance(data.get('name_i18n'), dict) else {}
        name_en = (data.get('name_en') or name_i18n.get('en') or data.get('name') or '').strip()
        if not name_en:
            raise ValidationError({'name_en': 'Guardian English name is required.'})

        raw_phone = (data.get('phone_number') or '').strip()
        raw_email = (data.get('email') or '').strip().lower()

        guardian_role, _ = UserRole.objects.get_or_create(
            code='GUARDIAN',
            defaults={
                'name': 'Guardian',
                'description': 'Parent or legal guardian portal account',
                'hierarchy_level': 60,
                'color_theme': 'purple',
                'is_system_role': False,
            },
        )

        # Match existing non-protected User if email/phone provided, else create User
        user = None
        if raw_email:
            user = User.objects.filter(email__iexact=raw_email).first()
        if not user and raw_phone:
            digits = re.sub(r'[^\d]', '', raw_phone)
            if len(digits) >= 10:
                user = User.objects.filter(
                    Q(phone_number=raw_phone) | Q(phone_number__endswith=digits[-10:])
                ).first()
            else:
                user = User.objects.filter(phone_number=raw_phone).first()

        if user and hasattr(user, 'guardian_profile') and not user.guardian_profile.is_deleted:
            raise ValidationError({'phone_number': 'A guardian profile already exists for this phone or email.'})

        initial_password = None
        if not user:
            handle = raw_phone[:20] if raw_phone and not User.objects.filter(phone_number=raw_phone[:20]).exists() else _next_unique_user_phone_handle('grd')
            safe_email = raw_email if raw_email and not User.objects.filter(email__iexact=raw_email).exists() else None
            initial_password = _generate_initial_login_password()
            user = User.objects.create_user(
                phone_number=handle,
                password=initial_password,
                email=safe_email,
                name=name_en,
                institution=inst,
                user_type='GUARDIAN',
                role=guardian_role,
                is_staff=False,
                is_active=bool(data.get('portal_enabled', True)),
                parent=request.user,
            )

        gp, _ = GuardianProfile.objects.update_or_create(
            user=user,
            defaults={
                'institution': inst,
                'name_en': name_en,
                'name_bn': (data.get('name_bn') or name_i18n.get('bn') or '').strip() or None,
                'name_i18n': name_i18n or {'en': name_en},
                'occupation': (data.get('occupation') or '').strip() or None,
                'occupation_i18n': data.get('occupation_i18n') if isinstance(data.get('occupation_i18n'), dict) else {},
                'nid_no': (data.get('nid_no') or '').strip() or None,
                'relation_default': (data.get('relation_default') or 'Father').strip(),
                'alternate_phone': (data.get('alternate_phone') or '').strip() or None,
                'emergency_contact_phone': (data.get('emergency_contact_phone') or raw_phone or '').strip() or None,
                'address': (data.get('address') or '').strip() or None,
                'address_i18n': data.get('address_i18n') if isinstance(data.get('address_i18n'), dict) else {},
                'notes': (data.get('notes') or '').strip() or None,
                'portal_enabled': bool(data.get('portal_enabled', True)),
                'is_active': True,
                'is_deleted': False,
            },
        )

        student_ids = data.get('student_ids') or []
        if isinstance(student_ids, list) and student_ids:
            students = Student.objects.filter(id__in=student_ids, institution=inst)
            for s in students:
                gp.students.add(s)
                gd = getattr(s, 'guardian_detail', None)
                if gd and not gd.user_id:
                    gd.user = user
                    gd.save(update_fields=['user'])

        payload = self.get_serializer(gp).data
        payload['initial_credentials'] = {
            'login_id': user.email or user.phone_number,
            'phone_number': user.phone_number,
            'email': user.email or '',
            'initial_password': initial_password,
        }
        return Response(payload, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def partial_update(self, request, *args, **kwargs):
        self._require_admin_mutation()
        gp = self.get_object()
        data = request.data or {}

        for field in (
            'name_en', 'name_bn', 'occupation', 'nid_no',
            'relation_default', 'alternate_phone', 'emergency_contact_phone',
            'address', 'notes',
        ):
            if field in data:
                setattr(gp, field, data.get(field))

        for json_field in ('name_i18n', 'occupation_i18n', 'address_i18n'):
            if json_field in data and isinstance(data.get(json_field), dict):
                setattr(gp, json_field, data.get(json_field))

        if 'portal_enabled' in data:
            gp.portal_enabled = bool(data.get('portal_enabled'))
        if 'is_active' in data:
            gp.is_active = bool(data.get('is_active'))

        gp.save()

        # Safely synchronize linked User contact details
        user = gp.user
        if user:
            u_fields = []
            if 'phone_number' in data:
                new_phone = str(data.get('phone_number') or '').strip()[:20]
                if new_phone and new_phone != user.phone_number:
                    if User.objects.filter(phone_number=new_phone).exclude(pk=user.pk).exists():
                        raise ValidationError({'phone_number': 'This phone number is already registered to another user.'})
                    user.phone_number = new_phone
                    u_fields.append('phone_number')
            if 'email' in data:
                new_email = str(data.get('email') or '').strip().lower() or None
                if new_email != (user.email or None):
                    if new_email and User.objects.filter(email__iexact=new_email).exclude(pk=user.pk).exists():
                        raise ValidationError({'email': 'This email address is already registered to another user.'})
                    user.email = new_email
                    u_fields.append('email')
            if gp.name_en and user.name != gp.name_en:
                user.name = gp.name_en
                u_fields.extend(['name', 'first_name', 'last_name'])
            if 'portal_enabled' in data:
                user.is_active = gp.portal_enabled
                u_fields.append('is_active')
            if u_fields:
                user.save()

        return Response(self.get_serializer(gp).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        self._require_admin_mutation()
        gp = self.get_object()
        hard = request.query_params.get('hard') == 'true'
        if hard:
            gp.delete()
        else:
            gp.is_deleted = True
            gp.portal_enabled = False
            gp.save(update_fields=['is_deleted', 'portal_enabled'])
            if gp.user:
                gp.user.is_active = False
                gp.user.save(update_fields=['is_active'])
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'], url_path='link-ward')
    @transaction.atomic
    def link_ward(self, request, pk=None):
        self._require_admin_mutation()
        gp = self.get_object()
        student_id = request.data.get('student_id')
        relation = (request.data.get('relation') or gp.relation_default or 'Father').strip()
        if not student_id:
            raise ValidationError({'student_id': 'Student ID is required.'})
        stu_qs = Student.objects.filter(id=student_id)
        if gp.institution_id:
            stu_qs = stu_qs.filter(institution_id=gp.institution_id)
        student = stu_qs.first()
        if not student:
            raise ValidationError({'student_id': 'Student not found within this academy.'})

        gp.students.add(student)
        gd, _ = StudentGuardian.objects.get_or_create(
            student=student,
            defaults={
                'primary_guardian_name': gp.name_en or 'Guardian',
                'primary_guardian_phone': gp.user.phone_number if gp.user else '',
                'primary_guardian_email': gp.user.email if gp.user else None,
                'guardian_relation': relation,
                'user': gp.user,
                'created_by': request.user,
            },
        )
        if gd.user_id != gp.user_id:
            gd.user = gp.user
            gd.guardian_relation = relation
            gd.save(update_fields=['user', 'guardian_relation'])
        return Response(self.get_serializer(gp).data)

    @action(detail=True, methods=['post'], url_path='unlink-ward')
    @transaction.atomic
    def unlink_ward(self, request, pk=None):
        self._require_admin_mutation()
        gp = self.get_object()
        student_id = request.data.get('student_id')
        if not student_id:
            raise ValidationError({'student_id': 'Student ID is required.'})
        student = Student.objects.filter(id=student_id).first()
        if student:
            gp.students.remove(student)
            StudentGuardian.objects.filter(student=student, user=gp.user).update(user=None)
        return Response(self.get_serializer(gp).data)

    @action(detail=False, methods=['post'], url_path='merge-families')
    @transaction.atomic
    def merge_families(self, request):
        self._require_admin_mutation()
        primary_id = request.data.get('primary_guardian_id')
        duplicate_ids = request.data.get('duplicate_guardian_ids') or []
        if not primary_id or not isinstance(duplicate_ids, list) or not duplicate_ids:
            raise ValidationError({'detail': 'Both primary_guardian_id and duplicate_guardian_ids are required.'})

        qs = self.get_queryset()
        primary = qs.filter(id=primary_id).first()
        if not primary:
            raise ValidationError({'primary_guardian_id': 'Primary guardian not found.'})

        duplicates = qs.filter(id__in=duplicate_ids).exclude(id=primary.id)
        merged_count = 0
        moved_wards = 0
        for dup in duplicates:
            for stu in dup.students.all():
                primary.students.add(stu)
                StudentGuardian.objects.filter(student=stu, user=dup.user).update(user=primary.user)
                moved_wards += 1
            GuardianCommunicationLog.objects.filter(guardian=dup).update(guardian=primary)
            dup.is_deleted = True
            dup.portal_enabled = False
            dup.save(update_fields=['is_deleted', 'portal_enabled'])
            if dup.user:
                dup.user.is_active = False
                dup.user.save(update_fields=['is_active'])
            merged_count += 1

        return Response({
            'merged_profiles': merged_count,
            'moved_wards': moved_wards,
            'primary_guardian': self.get_serializer(primary).data,
        })

    @action(detail=True, methods=['post'], url_path='toggle-portal')
    @transaction.atomic
    def toggle_portal(self, request, pk=None):
        self._require_admin_mutation()
        gp = self.get_object()
        next_state = bool(request.data.get('enabled', not gp.portal_enabled))
        gp.portal_enabled = next_state
        gp.save(update_fields=['portal_enabled'])
        if gp.user:
            gp.user.is_active = next_state
            gp.user.save(update_fields=['is_active'])
        return Response(self.get_serializer(gp).data)

    @action(detail=True, methods=['post'], url_path='reset-credentials')
    @transaction.atomic
    def reset_credentials(self, request, pk=None):
        from core.services.password_service import reset_user_account_password

        self._require_admin_mutation()
        gp = self.get_object()
        if not gp.user:
            raise ValidationError({'detail': 'No login user attached to this guardian.'})

        new_password = request.data.get('new_password') or request.data.get('password')
        auto_generate = bool(request.data.get('auto_generate', False)) or not str(new_password or '').strip()
        payload = reset_user_account_password(
            gp.user,
            new_password=new_password,
            auto_generate=auto_generate,
            performed_by=request.user,
            account_code=gp.guardian_code or '',
            display_name=gp.name_en or gp.name_bn or gp.user.name or '',
            role_label='GUARDIAN',
        )
        if not gp.portal_enabled:
            gp.portal_enabled = True
            gp.save(update_fields=['portal_enabled'])
        return Response({
            **payload,
            'guardian_id': gp.id,
            'guardian_code': gp.guardian_code,
        })

    @action(detail=False, methods=['post'], url_path='backfill-accounts', permission_classes=[IsAuthenticated, IsAdminUserRole])
    def backfill_accounts(self, request):
        tenant_id = get_scoped_tenant_id(request)
        summary = backfill_all_admission_accounts(
            institution_id=tenant_id,
            dry_run=bool(request.data.get('dry_run', False)),
            performed_by=request.user,
        )
        return Response(summary)

    @action(detail=True, methods=['get', 'post'], url_path='communications')
    def communications(self, request, pk=None):
        gp = self.get_object()
        if request.method == 'GET':
            logs = GuardianCommunicationLog.objects.filter(guardian=gp).select_related('guardian', 'student', 'logged_by')
            return Response(GuardianCommunicationLogSerializer(logs, many=True).data)

        self._require_admin_mutation()
        inst = gp.institution or resolve_request_institution(request)
        if not inst:
            raise ValidationError({'institution': 'Institution context is required.'})
        serializer = GuardianCommunicationLogSerializer(data={
            **request.data,
            'guardian': gp.id,
        })
        serializer.is_valid(raise_exception=True)
        serializer.save(institution=inst, guardian=gp, logged_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get', 'post'], url_path='communications-feed')
    def communications_feed(self, request):
        tenant_id = get_scoped_tenant_id(request)
        if request.method == 'GET':
            qs = GuardianCommunicationLog.objects.select_related('guardian', 'guardian__user', 'student', 'logged_by')
            if tenant_id:
                qs = qs.filter(institution_id=tenant_id)
            if not self._is_staff_or_admin(request.user):
                qs = qs.filter(guardian__user=request.user)
            channel = (request.query_params.get('channel') or '').strip().upper()
            if channel and channel != 'ALL':
                qs = qs.filter(channel=channel)
            search = (request.query_params.get('search') or '').strip()
            if search:
                qs = qs.filter(
                    Q(subject__icontains=search)
                    | Q(notes__icontains=search)
                    | Q(guardian__name_en__icontains=search)
                    | Q(student__name_en__icontains=search)
                )
            return Response(GuardianCommunicationLogSerializer(qs[:200], many=True).data)

        self._require_admin_mutation()
        inst = resolve_request_institution(request)
        if not inst:
            raise ValidationError({'institution': 'Institution context is required.'})
        serializer = GuardianCommunicationLogSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(institution=inst, logged_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)
