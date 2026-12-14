from .base import *
import webauthn
import pyotp
import qrcode


class GoogleLinkView(APIView):
    """
    Verifies a live Google OAuth token/code and binds the Google identity to the
    authenticated institutional user (Method 3: Profile Settings linking).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user

        id_token_input = (request.data.get('id_token') or '').strip()
        access_token_input = (request.data.get('access_token') or '').strip()
        credential_input = (request.data.get('credential') or '').strip()
        code_input = (request.data.get('code') or '').strip()
        redirect_uri_input = (request.data.get('redirect_uri') or '').strip()

        if not (id_token_input or access_token_input or credential_input or code_input):
            return Response(
                {'error': 'Valid Google OAuth credentials (id_token, access_token, credential, or code) are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            from core.services import verify_google_token_or_code
            profile_data = verify_google_token_or_code(
                id_token_input=id_token_input or credential_input,
                access_token_input=access_token_input,
                code_input=code_input,
                redirect_uri_input=redirect_uri_input or request.META.get('HTTP_ORIGIN') or getattr(settings, 'FRONTEND_URL', 'http://localhost:5174'),
            )
        except ValueError as ve:
            return Response({'error': str(ve)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return Response(
                {'error': 'Unable to verify Google identity right now. Please try again.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        google_sub = (profile_data.get('sub') or '').strip()
        verified_email = (profile_data.get('email') or '').strip()
        picture = (profile_data.get('picture') or '').strip()

        if not google_sub and not verified_email:
            return Response(
                {'error': 'Google verification did not return a valid identity.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        lookup_sub = google_sub or verified_email

        # Reject if linked to another person OR another user within the exact same academy
        existing_sub_users = User.objects.filter(google_sub_id=lookup_sub).exclude(id=user.id)
        for other in existing_sub_users:
            same_institution = (other.institution_id == user.institution_id)
            different_verified_email = (
                verified_email
                and other.email
                and other.email.strip().lower() != verified_email.lower()
            )
            if same_institution or different_verified_email:
                return Response(
                    {'error': 'This Google account is already linked to another user profile.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        if verified_email and user.institution_id:
            email_conflict_same_inst = User.objects.filter(
                institution_id=user.institution_id,
                email__iexact=verified_email,
            ).exclude(id=user.id).exists()
            if not user.email and email_conflict_same_inst:
                return Response(
                    {'error': 'This Google email address is already used by another account in your academy.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        with transaction.atomic():
            if google_sub:
                User.objects.filter(google_sub_id=lookup_sub).exclude(id=user.id).update(google_sub_id=None)
            user.google_sub_id = lookup_sub
            if verified_email:
                if not user.email:
                    user.email = verified_email
                    user.is_email_verified = True
                elif user.email.strip().lower() == verified_email.lower():
                    user.is_email_verified = True
            if picture and not user.avatar_url:
                user.avatar_url = picture
            user.save()

        return Response({
            'status': 'success',
            'message': 'Google account linked successfully!',
            'google_sub_id': user.google_sub_id,
            'has_google_linked': True,
            'google_email': verified_email,
            'email': user.email,
            'is_email_verified': user.is_email_verified,
            'avatar_url': user.avatar_url,
        }, status=status.HTTP_200_OK)


class GoogleUnlinkView(APIView):
    """
    Unbinds Google account with guardrail check for password existence and password confirmation.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user

        # Guardrail: Check if user has usable password
        if not user.has_usable_password():
            return Response({
                'error': 'Cannot disconnect Google account: You do not have a password set. Set a password first to prevent account lockout.'
            }, status=status.HTTP_400_BAD_REQUEST)

        password = request.data.get('password') or request.data.get('current_password')
        if not password or not user.check_password(str(password)):
            return Response({'error': 'Incorrect account password. Please enter your valid password to disconnect.'}, status=status.HTTP_400_BAD_REQUEST)

        user.google_sub_id = None
        user.save()

        try:
            AuditLog.objects.create(
                institution=getattr(user, 'institution', None),
                actor=user,
                action='UPDATE',
                resource_type='UserSecurity',
                resource_id=str(user.id),
                changes={'google_unlinked': True},
                ip_address=get_client_ip(request),
            )
        except Exception:
            pass

        return Response({
            'status': 'success',
            'message': 'Google account disconnected successfully!',
            'has_google_linked': False,
            'google_sub_id': '',
        }, status=status.HTTP_200_OK)


