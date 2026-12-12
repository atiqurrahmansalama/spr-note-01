from .base import *
import webauthn
import pyotp
import qrcode


class UserViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrSelf, HasSectionAccess]
    required_section_key = 'app_user_management'

    serializer_class = UserAdminSerializer
    queryset = User.objects.all().select_related('role').order_by('-date_joined')

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return User.objects.none()

        is_super = user.is_superuser or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN'
        is_admin = user.is_staff or getattr(user, 'user_type', '').upper() in ['SUPER_ADMIN', 'ADMIN'] or user.is_superuser
        
        if is_super:
            qs = User.objects.all().select_related('role', 'institution').order_by('-date_joined')
            scope = (self.request.query_params.get('scope') or '').strip().lower()
            raw_tenant = (self.request.query_params.get('tenant_id') or '').strip()

            # Allow Super Admin full global visibility (and detail access across tenants/public Google users)
            if self.action == 'list':
                if scope == 'all' or raw_tenant.upper() == 'ALL':
                    pass
                elif scope in ('unassigned', 'general', 'google_public', 'no_institution'):
                    qs = qs.filter(institution__isnull=True)
                else:
                    tenant_id = get_scoped_tenant_id(self.request)
                    if tenant_id:
                        qs = qs.filter(institution_id=tenant_id)
        elif is_admin:
            if user.institution_id:
                qs = User.objects.filter(institution_id=user.institution_id).select_related('role', 'institution').order_by('-date_joined')
            else:
                qs = User.objects.filter(Q(id=user.id) | Q(created_by=user)).select_related('role', 'institution').order_by('-date_joined')
        else:
            if user.institution_id:
                qs = User.objects.filter(institution_id=user.institution_id).select_related('role', 'institution').order_by('-date_joined')
            else:
                qs = User.objects.filter(id=user.id).select_related('role', 'institution')

        role_code = self.request.query_params.get('role_code') or self.request.query_params.get('user_type') or self.request.query_params.get('role')
        if role_code and role_code.upper() != 'ALL':
            qs = qs.filter(Q(role__code__iexact=role_code) | Q(user_type__iexact=role_code))

        provider_param = (self.request.query_params.get('auth_provider') or '').strip().lower()
        if provider_param and provider_param != 'all':
            if provider_param == 'google':
                qs = qs.filter(Q(auth_provider='google') | (Q(google_sub_id__isnull=False) & ~Q(google_sub_id='')))
            elif provider_param == 'email':
                qs = qs.exclude(auth_provider='google').exclude(email__isnull=True).exclude(email='')

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(name__icontains=search) |
                Q(phone_number__icontains=search) |
                Q(email__icontains=search) |
                Q(institution__name__icontains=search)
            )
        return qs

    def get_serializer_context(self):
        context = super().get_serializer_context()
        threshold = timezone.now() - timedelta(minutes=5)
        context['online_user_ids'] = set(
            UserSession.objects.filter(is_active=True, last_activity__gte=threshold).values_list('user_id', flat=True)
        )
        return context


    def perform_create(self, serializer):
        user_type = self.request.data.get('user_type') or self.request.data.get('role') or self.request.data.get('role_code')
        role_obj = None
        if user_type:
            if isinstance(user_type, int) or (isinstance(user_type, str) and user_type.isdigit()):
                role_obj = UserRole.objects.filter(pk=int(user_type)).first()
            if not role_obj and isinstance(user_type, str):
                role_obj = UserRole.objects.filter(code__iexact=user_type).first()

        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id and not serializer.validated_data.get('institution'):
            serializer.save(role=role_obj, institution_id=tenant_id, created_by=self.request.user)
        elif not serializer.validated_data.get('institution') and self.request.user.institution_id:
            serializer.save(role=role_obj, institution_id=self.request.user.institution_id, created_by=self.request.user)
        else:
            serializer.save(role=role_obj, created_by=self.request.user)

    def perform_update(self, serializer):
        user_type = self.request.data.get('user_type') or self.request.data.get('role') or self.request.data.get('role_code')
        role_obj = None
        if user_type:
            if isinstance(user_type, int) or (isinstance(user_type, str) and user_type.isdigit()):
                role_obj = UserRole.objects.filter(pk=int(user_type)).first()
            if not role_obj and isinstance(user_type, str):
                role_obj = UserRole.objects.filter(code__iexact=user_type).first()
        if role_obj:
            serializer.save(role=role_obj)
        else:
            serializer.save()

    @action(detail=True, methods=['post'], url_path='reset-password')
    def reset_password(self, request, pk=None):
        user = self.get_object()
        requester = request.user
        is_admin_actor = (
            requester.is_superuser
            or requester.is_staff
            or getattr(requester, 'user_type', '').upper() in ['SUPER_ADMIN', 'ADMIN']
        )
        if not is_admin_actor and user.id != requester.id:
            return Response({'error': 'You do not have permission to reset this password.'}, status=status.HTTP_403_FORBIDDEN)

        from core.services.password_service import reset_user_account_password

        new_password = request.data.get('new_password') or request.data.get('password')
        auto_generate = bool(request.data.get('auto_generate', False))
        try:
            payload = reset_user_account_password(
                user,
                new_password=new_password,
                auto_generate=auto_generate,
                performed_by=requester,
                ip_address=get_client_ip(request),
            )
            return Response(payload, status=status.HTTP_200_OK)
        except Exception as exc:
            detail = getattr(exc, 'detail', None) or str(exc)
            if isinstance(detail, dict):
                msg = next((v[0] if isinstance(v, list) else str(v) for v in detail.values()), 'Failed to reset password.')
            else:
                msg = str(detail)
            status_code = status.HTTP_403_FORBIDDEN if exc.__class__.__name__ == 'PermissionDenied' else status.HTTP_400_BAD_REQUEST
            return Response({'error': msg, 'detail': msg}, status=status_code)

    @action(detail=False, methods=['post'], url_path='bulk-actions')
    def bulk_actions(self, request):
        action_name = request.data.get('action')
        user_ids = request.data.get('user_ids', [])
        if not user_ids or not isinstance(user_ids, list):
            return Response({'error': 'No user IDs provided.'}, status=status.HTTP_400_BAD_REQUEST)

        target_users = self.get_queryset().filter(id__in=user_ids)
        count = target_users.count()
        if action_name == 'activate':
            target_users.update(is_active=True, is_deactivated=False)
            return Response({'success': True, 'count': count, 'message': f'{count} users activated successfully.'})
        elif action_name == 'deactivate':
            safe_targets = target_users.exclude(id=request.user.id).exclude(is_superuser=True)
            deactivated_count = safe_targets.update(is_active=False, is_deactivated=True)
            return Response({'success': True, 'count': deactivated_count, 'message': f'{deactivated_count} users deactivated successfully.'})
        elif action_name == 'assign_role':
            role_code = request.data.get('role_code')
            role_obj = UserRole.objects.filter(code__iexact=role_code).first()
            if not role_obj:
                return Response({'error': 'Invalid role specified.'}, status=status.HTTP_400_BAD_REQUEST)
            target_users.update(role=role_obj, user_type=role_obj.code)
            return Response({'success': True, 'count': count, 'message': f'Role updated for {count} users.'})
        return Response({'error': 'Unsupported bulk action.'}, status=status.HTTP_400_BAD_REQUEST)


