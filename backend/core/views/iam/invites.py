from .base import *
import webauthn
import pyotp
import qrcode


class RoleInviteTokenViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsAdminUserRole, HasSectionAccess]
    required_section_key = 'app_role_invites'
    serializer_class = RoleInviteTokenSerializer
    queryset = RoleInviteToken.objects.all().order_by('-created_at')

    def perform_create(self, serializer):
        token_str = secrets.token_urlsafe(32)
        is_demo_guest = bool(serializer.validated_data.get('is_demo_guest'))
        extra_kwargs = {
            'token': token_str,
            'created_by': self.request.user,
        }
        if is_demo_guest:
            from core.services.demo_service import get_or_create_demo_academy
            extra_kwargs['institution'] = get_or_create_demo_academy()
        elif not serializer.validated_data.get('institution') and getattr(self.request.user, 'institution_id', None):
            extra_kwargs['institution_id'] = self.request.user.institution_id
        serializer.save(**extra_kwargs)

    @action(detail=True, methods=['post'])
    def revoke(self, request, pk=None):
        invite = self.get_object()
        invite.is_active = False
        invite.save()
        return Response({"status": "success", "message": "Invitation revoked successfully"}, status=status.HTTP_200_OK)


class PublicInviteVerificationView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = [] # Allow unauthenticated guest lookups

    def get(self, request):
        token_str = request.query_params.get('token')
        if not token_str:
            return Response({"valid": False, "error": "Invalid or expired token"}, status=status.HTTP_400_BAD_REQUEST)
        
        invite = RoleInviteToken.objects.filter(token=token_str).first()
        if not invite or not invite.is_valid():
            return Response({"valid": False, "error": "Invalid or expired token"}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "valid": True,
            "title": invite.title,
            "target_role_name": invite.target_role.name,
            "target_role_code": invite.target_role.code,
            "inviter_name": invite.created_by.name or invite.created_by.phone_number,
            "expires_at": invite.expires_at,
            "is_demo_guest": bool(invite.is_demo_guest),
            "institution_name": invite.institution.name if invite.institution else "",
        }, status=status.HTTP_200_OK)


class PublicGuestDemoClaimView(APIView):
    """
    Allows unauthenticated prospective clients / guests with a valid Time-Bound Guest Invite Link
    to launch a scoped Read-Only Demo Sandbox session in one click without registration.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        token_str = request.data.get('token')
        if not token_str:
            return Response({"error": "Token is required"}, status=status.HTTP_400_BAD_REQUEST)

        from django.db import transaction
        from core.services.demo_service import login_demo_persona

        with transaction.atomic():
            invite = RoleInviteToken.objects.select_for_update().select_related('target_role').filter(token=token_str).first()
            if not invite or not invite.is_valid():
                return Response({"error": "Invalid, expired, or revoked invitation"}, status=status.HTTP_400_BAD_REQUEST)
            if not invite.is_demo_guest:
                return Response(
                    {"error": "This invitation requires user authentication before claiming."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            raw_code = (invite.target_role.code or '').strip().upper()
            if raw_code in ('GUARDIAN', 'PARENT'):
                persona = 'GUARDIAN'
            elif raw_code in ('TEACHER', 'USTADH'):
                persona = 'TEACHER'
            else:
                persona = 'ADMIN'

            invite.used_count += 1
            invite.save(update_fields=['used_count'])

        payload = login_demo_persona(role_code=persona, request=request)
        payload['status'] = 'success'
        payload['message'] = f"Entered Read-Only Demo Sandbox as {invite.target_role.name}"
        return Response(payload, status=status.HTTP_200_OK)


class PublicInviteClaimView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        token_str = request.data.get('token')
        if not token_str:
            return Response({"error": "Token is required"}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        is_super_admin = getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN' or user.is_superuser

        from django.db import transaction
        with transaction.atomic():
            # Concurrency race conditions lock
            invite = RoleInviteToken.objects.select_for_update().filter(token=token_str).first()
            if not invite or not invite.is_valid():
                return Response({"error": "Invalid, expired, or revoked invitation"}, status=status.HTTP_400_BAD_REQUEST)

            if is_super_admin:
                invite.used_count += 1
                invite.save()
                return Response({
                    "status": "success",
                    "message": "You are a Super Admin. Your high privilege role is preserved, but invitation token has been counted.",
                    "role": "SUPER_ADMIN"
                }, status=status.HTTP_200_OK)

            user.role = invite.target_role
            role_code = invite.target_role.code.upper()
            user.user_type = role_code
            if role_code in ['ADMIN', 'SUPER_ADMIN', 'DIRECTOR', 'HEADMASTER', 'PRINCIPAL']:
                user.is_staff = True
            if not user.institution_id and getattr(invite.created_by, 'institution_id', None):
                user.institution_id = invite.created_by.institution_id
            user.save()

            try:
                from core.services import sync_user_and_staff_roles
                sync_user_and_staff_roles(user)
            except Exception:
                pass

            invite.used_count += 1
            invite.save()

        return Response({
            "status": "success",
            "message": f"Successfully joined as {invite.target_role.name}",
            "role": invite.target_role.code
        }, status=status.HTTP_200_OK)


