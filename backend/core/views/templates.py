import uuid
from django.db.models import F, Q
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from core.models.templates import SavedMessage, CustomDocxTemplate
from core.serializers.templates import SavedMessageSerializer, CustomDocxTemplateSerializer
from core.permissions import IsOwnerOrSuperAdmin
from core.services import get_scoped_tenant_id
from core.models.institutions import AcademicInstitution


def resolve_template_module_key(raw_module_key=None, category=None):
    """
    Normalizes module_key consistently or derives the canonical module domain
    from the template category so every template belongs to an isolated module.
    """
    clean_mod = str(raw_module_key or '').strip().lower()
    if clean_mod and clean_mod != 'general':
        return clean_mod[:100]

    cat = str(category or '').strip().lower()
    if cat.startswith('report_builder') or cat.startswith('daily_progress') or 'recitation' in cat:
        return 'daily_classroom'
    if cat.startswith('exam_') or 'mark_entry' in cat:
        return 'examinations'
    if cat.startswith('student_'):
        return 'student_management'
    if cat.startswith('staff_'):
        return 'staff_management'
    if cat.startswith('notification_') or 'broadcast' in cat:
        return 'notifications'
    if cat.startswith('checkpoint_') or 'attendance' in cat:
        return 'attendance'
    if 'timeline' in cat:
        return 'timeline'
    return 'general'


class SavedMessageViewSet(viewsets.ModelViewSet):
    """
    Unified Project Text Template ViewSet (`core_savedmessage`).
    Enforces strict multi-dimensional isolation across:
    - `tenant_key` / `institution`
    - `module_key`
    - `category`
    - `user_key` / `scope_type` (`USER` vs `TENANT` vs `GLOBAL`)
    """
    queryset = SavedMessage.objects.all().order_by('-usage_count', '-last_used_at', '-created_at')
    serializer_class = SavedMessageSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrSuperAdmin]

    def _resolve_tenant_context(self, request):
        user = request.user
        tenant_id = get_scoped_tenant_id(request) or getattr(user, 'institution_id', None)
        if tenant_id and str(tenant_id).upper() != 'ALL':
            inst = AcademicInstitution.objects.filter(id=tenant_id).first()
            if inst:
                return inst, str(inst.id)
            return None, str(tenant_id)
        return None, 'GLOBAL'

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        is_super = getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser
        inst, tenant_key = self._resolve_tenant_context(self.request)
        user_key = str(user.id)
        qs = self.queryset.all()

        # 1. Multi-Tenant Isolation
        if tenant_key != 'GLOBAL':
            qs = qs.filter(
                Q(tenant_key=tenant_key)
                | (Q(institution_id=inst.id) if inst else Q(pk__isnull=True))
                | Q(scope_type='GLOBAL', tenant_key='GLOBAL')
            )
        elif not is_super:
            user_inst_id = getattr(user, 'institution_id', None)
            if user_inst_id:
                qs = qs.filter(
                    Q(tenant_key=str(user_inst_id))
                    | Q(institution_id=user_inst_id)
                    | Q(scope_type='GLOBAL', tenant_key='GLOBAL')
                )
            else:
                qs = qs.filter(
                    Q(user_key=user_key)
                    | Q(created_by=user, tenant_key='GLOBAL')
                    | Q(scope_type='GLOBAL', tenant_key='GLOBAL')
                )

        # 2. User Isolation (Private USER scope vs TENANT/GLOBAL shared templates)
        scope_param = (self.request.query_params.get('scope') or 'auto').strip().lower()
        if scope_param == 'user':
            qs = qs.filter(Q(user_key=user_key) | Q(created_by=user, user_key=''))
        elif scope_param == 'tenant':
            qs = qs.filter(Q(scope_type__in=['TENANT', 'GLOBAL']) & Q(user_key=''))
        elif scope_param != 'all' or not is_super:
            qs = qs.filter(
                Q(user_key=user_key)
                | Q(created_by=user, user_key='')
                | Q(scope_type__in=['TENANT', 'GLOBAL'], user_key='')
            )

        # 3. Module Key Isolation
        module_key = self.request.query_params.get('module_key') or self.request.query_params.get('module')
        if module_key:
            qs = qs.filter(module_key=str(module_key).strip().lower())

        # 4. Field / Widget Category Isolation
        category = self.request.query_params.get('category')
        if category:
            qs = qs.filter(category=str(category).strip().lower())

        # 5. Optional text/title search
        search = (self.request.query_params.get('search') or self.request.query_params.get('q') or '').strip()
        if search:
            qs = qs.filter(Q(text__icontains=search) | Q(title__icontains=search))

        return qs

    def perform_create(self, serializer):
        user = self.request.user
        is_super = getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser
        inst, resolved_tenant_key = self._resolve_tenant_context(self.request)

        raw_scope = str(
            self.request.data.get('scope_type')
            or self.request.query_params.get('scope')
            or 'USER'
        ).strip().upper()
        if raw_scope not in ('USER', 'TENANT', 'GLOBAL'):
            raw_scope = 'USER'
        if raw_scope == 'GLOBAL' and not is_super:
            raw_scope = 'TENANT' if inst else 'USER'

        category = str(
            self.request.data.get('category')
            or self.request.query_params.get('category')
            or 'general'
        ).strip().lower() or 'general'

        module_key = resolve_template_module_key(
            self.request.data.get('module_key') or self.request.query_params.get('module_key'),
            category,
        )

        if raw_scope == 'GLOBAL':
            tenant_key = 'GLOBAL'
            inst_obj = None
            user_key = ''
        elif raw_scope == 'TENANT':
            tenant_key = resolved_tenant_key
            inst_obj = inst
            user_key = ''
        else:
            tenant_key = resolved_tenant_key
            inst_obj = inst
            user_key = str(user.id)

        title = str(self.request.data.get('title') or '').strip()[:160]
        serializer.save(
            created_by=user,
            title=title,
            category=category,
            module_key=module_key,
            institution=inst_obj,
            tenant_key=tenant_key,
            user_key=user_key,
            scope_type=raw_scope,
        )

    def perform_update(self, serializer):
        instance = self.get_object()
        user = self.request.user
        is_super = getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser
        if instance.scope_type == 'USER' and not is_super:
            owner_key = str(instance.user_key or (instance.created_by_id or ''))
            if owner_key and owner_key != str(user.id):
                raise PermissionDenied('You can only modify your own personal templates.')

        next_category = str(
            self.request.data.get('category') or instance.category or 'general'
        ).strip().lower() or 'general'
        next_module = resolve_template_module_key(
            self.request.data.get('module_key') or instance.module_key,
            next_category,
        )
        serializer.save(category=next_category, module_key=next_module)

    def perform_destroy(self, instance):
        user = self.request.user
        is_super = getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser
        if instance.scope_type == 'USER' and not is_super:
            owner_key = str(instance.user_key or (instance.created_by_id or ''))
            if owner_key and owner_key != str(user.id):
                raise PermissionDenied('You can only delete your own personal templates.')
        instance.delete()

    @action(detail=True, methods=['post'], url_path='mark-used')
    def mark_used(self, request, pk=None):
        """Increments usage_count and updates last_used_at when a template is inserted."""
        template = self.get_object()
        now = timezone.now()
        SavedMessage.objects.filter(pk=template.pk).update(
            usage_count=F('usage_count') + 1,
            last_used_at=now,
        )
        template.refresh_from_db()
        serializer = self.get_serializer(template)
        return Response(serializer.data, status=status.HTTP_200_OK)

# Alias for semantic clean code in modern endpoints
UniversalTemplateViewSet = SavedMessageViewSet


class CustomDocxTemplateViewSet(viewsets.ModelViewSet):
    """
    Enterprise Custom DocLab / DOCX Template ViewSet.
    Manages persistent print studio document templates across devices with hybrid local caching.
    Supports user-scoped authoring and institution-wide sharing.
    """
    queryset = CustomDocxTemplate.objects.filter(is_deleted=False).order_by('-updated_at')
    serializer_class = CustomDocxTemplateSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return self.queryset.none()

        tenant_id = get_scoped_tenant_id(self.request) or getattr(user, 'institution_id', None)

        # Users can see:
        # 1. Their own created templates
        # 2. Templates shared within their institution scope
        # 3. Global sticky templates (visible to all users across modules)
        if getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser:
            qs = self.queryset.all()
        elif tenant_id:
            qs = self.queryset.filter(
                Q(user=user) | Q(is_shared=True, institution_id=tenant_id) | Q(is_global_sticky=True)
            )
        else:
            qs = self.queryset.filter(Q(user=user) | Q(is_global_sticky=True))

        scope_id = self.request.query_params.get('scope_id') or self.request.query_params.get('scopeId')
        if scope_id:
            qs = qs.filter(scope_id=scope_id)

        template_type = self.request.query_params.get('template_type') or self.request.query_params.get('templateType')
        if template_type:
            qs = qs.filter(template_type=template_type)

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(description__icontains=search))

        return qs

    def create(self, request, *args, **kwargs):
        """
        Idempotent upsert strictly isolated by tenant/ownership queryset.
        Prevents cross-tenant template overwrites when identical client IDs are sent.
        """
        template_id = request.data.get('id')
        if template_id:
            authorized_instance = self.get_queryset().filter(id=template_id).first()
            if authorized_instance:
                is_super = getattr(request.user, 'user_type', '').upper() == 'SUPER_ADMIN' or request.user.is_superuser
                if authorized_instance.is_global_sticky and not is_super:
                    return Response(
                        {'detail': 'Permission denied. Only Super Admin can modify global sticky templates.'},
                        status=status.HTTP_403_FORBIDDEN,
                    )
                serializer = self.get_serializer(authorized_instance, data=request.data, partial=True)
                serializer.is_valid(raise_exception=True)
                self.perform_update(serializer)
                return Response(serializer.data, status=status.HTTP_200_OK)

            # Reject cross-tenant ID collisions instead of silently overwriting or leaking existence
            if CustomDocxTemplate.objects.filter(id=template_id).exists():
                return Response(
                    {'detail': 'Permission denied. Template ID belongs to another workspace.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        tenant_id = get_scoped_tenant_id(self.request) or getattr(self.request.user, 'institution_id', None)
        inst = AcademicInstitution.objects.filter(id=tenant_id).first() if tenant_id else None
        
        template_id = self.request.data.get('id')
        if not template_id:
            template_id = str(uuid.uuid4())
            
        is_super = getattr(self.request.user, 'user_type', '').upper() == 'SUPER_ADMIN' or self.request.user.is_superuser
        is_sticky = bool(self.request.data.get('is_global_sticky') or self.request.data.get('isGlobalSticky', False)) if is_super else False

        serializer.save(
            id=template_id,
            user=self.request.user,
            institution=inst,
            is_global_sticky=is_sticky,
        )

    def perform_update(self, serializer):
        is_super = getattr(self.request.user, 'user_type', '').upper() == 'SUPER_ADMIN' or self.request.user.is_superuser
        if not is_super:
            # Never allow non-super-admin users to escalate or clear global sticky status
            serializer.save(is_global_sticky=serializer.instance.is_global_sticky)
            return
        if 'is_global_sticky' in self.request.data or 'isGlobalSticky' in self.request.data:
            raw_val = self.request.data.get('is_global_sticky')
            if raw_val is None:
                raw_val = self.request.data.get('isGlobalSticky')
            if raw_val is not None:
                serializer.save(is_global_sticky=bool(raw_val))
                return
        serializer.save()

    @action(detail=True, methods=['post'], url_path='toggle-sticky')
    def toggle_sticky(self, request, pk=None):
        user = request.user
        is_super = getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser
        if not is_super:
            return Response(
                {'detail': 'Permission denied. Only Super Admin can toggle global sticky templates.'},
                status=status.HTTP_403_FORBIDDEN
            )
        template = self.get_object()

        # Support explicit target sticky value from client to prevent out-of-sync flips
        target_state = request.data.get('is_global_sticky')
        if target_state is None:
            target_state = request.data.get('isGlobalSticky')

        if target_state is not None:
            template.is_global_sticky = bool(target_state)
        else:
            template.is_global_sticky = not template.is_global_sticky

        template.save(update_fields=['is_global_sticky', 'updated_at'])
        return Response({
            'id': template.id,
            'is_global_sticky': template.is_global_sticky,
            'isGlobalSticky': template.is_global_sticky,
            'scope_id': template.scope_id,
            'message': f"Template is now {'globally sticky' if template.is_global_sticky else 'unpinned'}"
        })

    def perform_destroy(self, instance):
        # Soft delete to prevent catastrophic data loss
        instance.is_deleted = True
        instance.save(update_fields=['is_deleted'])

