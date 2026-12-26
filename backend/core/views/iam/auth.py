from .base import *
import webauthn
import pyotp
import qrcode


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            phone_input = request.data.get("phone_number") or request.data.get("phone") or request.data.get("username", "")
            try:
                if "@" in str(phone_input):
                    user_obj = User.objects.get(email__iexact=phone_input)
                else:
                    user_obj = User.objects.get(phone_number=phone_input)
                
                ip = get_client_ip(request)
                user_agent = request.META.get('HTTP_USER_AGENT', '')[:500]
                country = request.data.get('country', '--')
                city = request.data.get('city', '--')

                UserLoginLog.objects.create(
                    user=user_obj,
                    status="LOGIN",
                    ip_address=ip,
                    country=country or "--",
                    city=city or "--"
                )
                UserActivityLog.objects.create(user=user_obj, status="ACTIVE")

                # Track Active UserSession with Refresh Token JTI
                try:
                    refresh_str = response.data.get('refresh')
                    if refresh_str:
                        token = RefreshToken(refresh_str)
                        jti = token.payload.get('jti', f"jti_{uuid.uuid4().hex}")
                        dev_type = request.data.get('device_type') or detect_device_type(request)
                        dev_info = detect_device_info(request)
                        dev_id = str(request.headers.get('X-Device-ID') or request.data.get('device_id') or '').strip()[:128]
                        # Deactivate previous active sessions for the same device signature
                        UserSession.objects.filter(
                            user=user_obj,
                            ip_address=ip,
                            user_agent=user_agent,
                            is_active=True
                        ).update(is_active=False, logout_at=timezone.now())

                        if dev_id:
                            UserSession.objects.filter(
                                user=user_obj,
                                device_id=dev_id,
                                dismissed_in_switcher=True,
                            ).update(dismissed_in_switcher=False)

                        UserSession.objects.create(
                            user=user_obj,
                            refresh_token_jti=jti,
                            device_id=dev_id,
                            ip_address=ip,
                            device_type=dev_type,
                            device_info=dev_info,
                            user_agent=user_agent,
                            is_active=True,
                            dismissed_in_switcher=False,
                        )
                except Exception as ex:
                    import logging
                    logging.getLogger('core').warning(f"Failed creating UserSession on login: {ex}")

            except User.DoesNotExist:
                pass
        return response


class GoogleOAuthExchangeView(APIView):
    """
    Production-ready Google OAuth2 Token/Code Verification & Exchange Endpoint.
    Supports two secure flows:
    1. Scoped staff onboarding portal (`portal_context='staff_onboarding'`).
    2. Pre-registered institutional portal sign-in (`portal_context='portal_login'` / default):
       - Rejects unknown external visitors with `NO_ACADEMY_MEMBERSHIP` (never creates orphan users).
       - Signs in directly when 1 active institutional/admin account matches `google_sub_id` or `email`.
       - Returns a multi-academy selection list + short-lived `selection_token` when 2+ accounts match.
    """
    permission_classes = [AllowAny]

    @staticmethod
    def _bind_google_identity_safely(user, sub, email, picture=''):
        """Safely bind google_sub_id to the chosen user inside a transaction."""
        with transaction.atomic():
            if sub and user.google_sub_id != sub:
                User.objects.filter(google_sub_id=sub).exclude(id=user.id).update(google_sub_id=None)
                user.google_sub_id = sub
            if email and not user.email:
                same_inst_conflict = User.objects.filter(
                    institution=user.institution,
                    email__iexact=email,
                ).exclude(id=user.id).exists()
                if not same_inst_conflict:
                    user.email = email
            if email and user.email and user.email.lower() == email.lower():
                user.is_email_verified = True
            if picture and not user.avatar_url:
                user.avatar_url = picture
            user.save()

    @staticmethod
    def _build_academy_selection_item(user):
        """Serialize concise institutional membership metadata for the academy picker."""
        inst = getattr(user, 'institution', None)
        from core.services import build_user_role_payload
        role_data = build_user_role_payload(user)
        resolved_name = user.name or f"{user.first_name or ''} {user.last_name or ''}".strip() or user.phone_number
        return {
            'user_id': user.id,
            'full_name': resolved_name,
            'login_id': user.phone_number or user.email or '',
            'user_type': user.user_type,
            'role_name': role_data.get('name') or user.user_type,
            'role_code': role_data.get('code') or user.user_type,
            'is_superuser': bool(user.is_superuser),
            'institution_id': str(inst.id) if inst else None,
            'institution_name': inst.name if inst else 'System Governance',
            'institution_code': getattr(inst, 'code', '') or '' if inst else 'GLOBAL',
            'institution_logo': getattr(inst, 'logo_url', '') or '' if inst else '',
        }

    def _issue_google_login_response(self, request, user):
        """Issue JWT tokens, track session, sync roles, and return authenticated user payload."""
        refresh = RefreshToken.for_user(user)
        access_token = str(refresh.access_token)
        refresh_token = str(refresh)
        jti = refresh.payload.get('jti', f"jti_{uuid.uuid4().hex}")

        ip = get_client_ip(request)
        user_agent = request.META.get('HTTP_USER_AGENT', '')
        dev_type = detect_device_type(request)

        try:
            dev_info = detect_device_info(request)
            dev_id = str(request.headers.get('X-Device-ID') or request.data.get('device_id') or '').strip()[:128]
            UserSession.objects.filter(
                user=user,
                ip_address=ip,
                user_agent=user_agent,
                is_active=True
            ).update(is_active=False, logout_at=timezone.now())

            if dev_id:
                UserSession.objects.filter(
                    user=user,
                    device_id=dev_id,
                    dismissed_in_switcher=True,
                ).update(dismissed_in_switcher=False)

            UserSession.objects.create(
                user=user,
                refresh_token_jti=jti,
                device_id=dev_id,
                ip_address=ip,
                device_type=dev_type,
                device_info=dev_info,
                user_agent=user_agent,
                is_active=True,
                dismissed_in_switcher=False,
            )
        except Exception as sess_ex:
            import logging
            logging.getLogger('core').warning(f"UserSession creation warning: {sess_ex}")

        try:
            from core.services import sync_user_and_staff_roles
            sync_user_and_staff_roles(user)
            user.refresh_from_db()
        except Exception as sync_ex:
            import logging
            logging.getLogger('core').warning(f"Google auth role sync warning: {sync_ex}")

        from core.services import build_user_role_payload, is_user_academy_admin
        role_data = build_user_role_payload(user)

        resolved_name = user.name or f"{user.first_name or ''} {user.last_name or ''}".strip() or user.phone_number

        inst = getattr(user, 'institution', None)
        staff_prof = getattr(user, 'staff_profile', None)

        is_academy_admin = is_user_academy_admin(user)

        institution_details = None
        if inst:
            institution_details = {
                'id': str(inst.id),
                'name': inst.name,
                'bangla_name': getattr(inst, 'bangla_name', '') or '',
                'code': getattr(inst, 'code', '') or '',
                'slug': getattr(inst, 'slug', '') or '',
                'logo_url': getattr(inst, 'logo_url', '') or '',
                'institution_type': getattr(inst, 'institution_type', '') or '',
                'address': getattr(inst, 'address', '') or '',
                'district': getattr(inst, 'district', '') or '',
                'is_verified': getattr(inst, 'is_verified', True),
            }

        staff_data = None
        if staff_prof:
            staff_data = {
                'id': str(staff_prof.id),
                'employee_id': staff_prof.employee_id,
                'staff_type': staff_prof.staff_type,
                'designation': staff_prof.designation,
                'rank_order': staff_prof.rank_order,
                'employment_status': staff_prof.employment_status,
                'institution_id': str(staff_prof.institution_id) if staff_prof.institution_id else None,
                'department_id': staff_prof.department_id,
            }

        user_data = {
            'id': user.id,
            'name': resolved_name,
            'full_name': resolved_name,
            'phone_number': user.phone_number,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'user_type': user.user_type,
            'is_staff': getattr(user, 'is_staff', False) or bool(staff_prof),
            'institution_id': str(inst.id) if inst else None,
            'institution_name': inst.name if inst else "",
            'institution_details': institution_details,
            'staff_profile': staff_data,
            'staff_id': str(staff_prof.id) if staff_prof else None,
            'is_academy_admin': is_academy_admin,
            'is_superuser': user.is_superuser,
            'role': role_data,
            'role_info': role_data,
            'role_id': role_data.get('id'),
            'role_code': role_data.get('code'),
            'role_name': role_data.get('name'),
            'avatar_url': user.avatar_url,
            'is_email_verified': user.is_email_verified,
            'has_google_linked': bool(user.google_sub_id),
            'has_usable_password': user.has_usable_password(),
            'auth_provider': user.auth_provider,
            'is_active': user.is_active,
        }

        return Response({
            'access': access_token,
            'refresh': refresh_token,
            'user': user_data
        }, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Google OAuth2 Token Exchange",
        request=GoogleOAuthSerializer,
        responses={200: OpenApiResponse(description="Token exchange or multi-academy selection successful")}
    )
    def post(self, request):
        try:
            serializer = GoogleOAuthSerializer(data=request.data)
            if not serializer.is_valid():
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

            portal_context = (
                serializer.validated_data.get('portal_context')
                or request.data.get('portal_context')
                or ''
            ).strip().lower()

            selection_token = (serializer.validated_data.get('selection_token') or '').strip()
            selected_user_id = serializer.validated_data.get('user_id')

            from core.services import verify_google_token_or_code, get_or_create_google_user

            # Phase B: Complete multi-academy selection after Google verification
            if selection_token and selected_user_id is not None:
                if portal_context == 'staff_onboarding':
                    return Response({
                        'error': 'Invalid Selection Context',
                        'detail': 'Academy selection is only available for portal login.'
                    }, status=status.HTTP_400_BAD_REQUEST)

                cache_key = f'google_login_pick_{selection_token}'
                cached_pick = cache.get(cache_key)
                if not cached_pick:
                    return Response({
                        'error': 'Selection Expired',
                        'code': 'SELECTION_EXPIRED',
                        'detail': 'Your academy selection session expired. Please sign in with Google again.'
                    }, status=status.HTTP_400_BAD_REQUEST)

                allowed_ids = set(cached_pick.get('allowed_user_ids') or [])
                if int(selected_user_id) not in allowed_ids:
                    return Response({
                        'error': 'Invalid Academy Selection',
                        'detail': 'The selected academy account does not match your verified Google identity.'
                    }, status=status.HTTP_403_FORBIDDEN)

                chosen_user = (
                    User.objects.select_related('institution', 'role')
                    .filter(id=int(selected_user_id))
                    .first()
                )
                if not chosen_user or not chosen_user.is_active or getattr(chosen_user, 'is_deactivated', False):
                    raise PermissionError("Your account has been deactivated. Please contact support.")
                if getattr(chosen_user, 'is_access_expired', False):
                    raise PermissionError("Your temporary access has expired. Please contact your administrator.")

                self._bind_google_identity_safely(
                    chosen_user,
                    cached_pick.get('sub'),
                    cached_pick.get('email'),
                    cached_pick.get('picture', ''),
                )
                cache.delete(cache_key)
                return self._issue_google_login_response(request, chosen_user)

            id_token_input = serializer.validated_data.get('id_token') or serializer.validated_data.get('credential')
            access_token_input = serializer.validated_data.get('access_token')
            code_input = serializer.validated_data.get('code')
            redirect_uri_input = serializer.validated_data.get('redirect_uri') or request.META.get('HTTP_ORIGIN') or getattr(settings, 'FRONTEND_URL', 'http://localhost:5174')

            profile_data = verify_google_token_or_code(
                id_token_input=id_token_input,
                access_token_input=access_token_input,
                code_input=code_input,
                redirect_uri_input=redirect_uri_input
            )

            # Scoped candidate self-onboarding keeps isolated candidate user provisioning
            if portal_context == 'staff_onboarding':
                user, _created = get_or_create_google_user(profile_data)
                return self._issue_google_login_response(request, user)

            # Method 1: Institutional Pre-Registered Identity + Multi-Academy Picker
            sub = (profile_data.get('sub') or '').strip()
            email = (profile_data.get('email') or '').strip()
            picture = (profile_data.get('picture') or '').strip()

            identity_filter = Q()
            if sub:
                identity_filter |= Q(google_sub_id=sub)
            if email:
                identity_filter |= Q(email__iexact=email)

            if not identity_filter:
                return Response({
                    'error': 'Google Authentication Failed',
                    'detail': 'No verified identity or email was returned by Google.'
                }, status=status.HTTP_400_BAD_REQUEST)

            institutional_scope = (
                Q(institution__isnull=False)
                | Q(is_superuser=True)
                | Q(user_type='SUPER_ADMIN')
                | Q(role__code='SUPER_ADMIN')
            )

            matched_users = list(
                User.objects.select_related('institution', 'role')
                .filter(identity_filter)
                .filter(institutional_scope)
                .distinct()
                .order_by('-is_superuser', 'institution__name', 'id')
            )

            # Preserve deactivated account signal if user exists but is disabled
            if not matched_users:
                deactivated_orphan = User.objects.filter(identity_filter).filter(
                    Q(is_active=False) | Q(is_deactivated=True)
                ).exists()
                if deactivated_orphan:
                    raise PermissionError("Your account has been deactivated. Please contact support.")

                return Response({
                    'error': 'No Academy Membership Found',
                    'code': 'NO_ACADEMY_MEMBERSHIP',
                    'redirect_to': '/no-academy',
                    'detail': 'No academic information was found for your account. Please contact your administrator or onboard your academy.',
                }, status=status.HTTP_403_FORBIDDEN)

            active_matches = [
                u for u in matched_users
                if u.is_active and not getattr(u, 'is_deactivated', False) and not getattr(u, 'is_access_expired', False)
            ]

            if not active_matches:
                if any(getattr(u, 'is_access_expired', False) for u in matched_users):
                    raise PermissionError("Your temporary access has expired. Please contact your administrator.")
                raise PermissionError("Your account has been deactivated. Please contact support.")

            if len(active_matches) == 1:
                chosen_user = active_matches[0]
                self._bind_google_identity_safely(chosen_user, sub, email, picture)
                return self._issue_google_login_response(request, chosen_user)

            # Multiple academies / institutional accounts linked to the same email
            selection_token = f"gpick_{secrets.token_urlsafe(24)}"
            cache.set(
                f'google_login_pick_{selection_token}',
                {
                    'sub': sub,
                    'email': email,
                    'picture': picture,
                    'allowed_user_ids': [u.id for u in active_matches],
                },
                timeout=300,
            )

            return Response({
                'status': 'select_academy',
                'selection_token': selection_token,
                'email': email,
                'accounts': [self._build_academy_selection_item(u) for u in active_matches],
            }, status=status.HTTP_200_OK)

        except PermissionError as pe:
            return Response({
                "error": "Account Deactivated",
                "detail": str(pe)
            }, status=status.HTTP_403_FORBIDDEN)
        except ValueError as ve:
            return Response({
                "error": "Google Authentication Failed",
                "detail": str(ve)
            }, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            import logging
            logging.getLogger('core').error("Google OAuth Error: %s", str(e), exc_info=True)
            return Response({
                'error': 'Google Sign-In Failed',
                'detail': 'Unable to complete Google authentication at this time. Please try again or sign in with your credentials.',
                'exception': str(e)
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [AllowAny]
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        verify_token = EmailVerificationToken.objects.create(user=user)
        verification_url = f"{settings.FRONTEND_URL}/verify-email/{verify_token.token}"

        inst_name = getattr(user, 'institution', None) and user.institution.name or 'TaleemOS'
        context = {
            'user_name': f"{user.first_name} {user.last_name}".strip() or user.email,
            'verification_url': verification_url,
            'institution_name': inst_name,
        }
        send_smtp_email(
            'emails/email_verification.html',
            context,
            f'Verify Your Email - {inst_name}',
            [user.email]
        )

        return Response({
            'message': 'Registration successful! Please check your email to verify your account.',
            'user': {
                'id': user.id,
                'email': user.email,
                'is_email_verified': user.is_email_verified
            }
        }, status=status.HTTP_201_CREATED)


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        token_uuid = serializer.validated_data['token']
        try:
            token_obj = EmailVerificationToken.objects.get(token=token_uuid)
            if not token_obj.is_valid:
                return Response({'error': 'Verification token has expired. Please request a new link.'}, status=status.HTTP_400_BAD_REQUEST)

            user = token_obj.user
            user.is_email_verified = True
            user.save()
            token_obj.delete()

            return Response({'message': 'Email verified successfully! You can now log in and access all portal features.'}, status=status.HTTP_200_OK)
        except EmailVerificationToken.DoesNotExist:
            return Response({'error': 'Invalid or expired verification token.'}, status=status.HTTP_400_BAD_REQUEST)


class ResendVerificationView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        email = serializer.validated_data['email']
        user = User.objects.filter(email__iexact=email).first()
        if user and not user.is_email_verified:
            EmailVerificationToken.objects.filter(user=user).delete()
            verify_token = EmailVerificationToken.objects.create(user=user)
            verification_url = f"{settings.FRONTEND_URL}/verify-email/{verify_token.token}"

            inst_name = getattr(user, 'institution', None) and user.institution.name or 'TaleemOS'
            context = {
                'user_name': f"{user.first_name} {user.last_name}".strip() or user.email,
                'verification_url': verification_url,
                'institution_name': inst_name,
            }
            send_smtp_email(
                'emails/email_verification.html',
                context,
                f'Verify Your Email - {inst_name}',
                [user.email]
            )

        return Response({'message': 'If an unverified account exists for this email, a new verification link has been sent.'}, status=status.HTTP_200_OK)


class RequestEmailChangeView(APIView):
    """
    Initiates changing account email address.
    Sends a 6-digit verification code to the proposed new email address.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        new_email = (request.data.get('new_email') or '').strip().lower()
        if not new_email or '@' not in new_email:
            return Response({'error': 'Please provide a valid new email address.'}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        if user.email and user.email.lower() == new_email:
            return Response({'error': 'The new email address cannot be the same as your current email.'}, status=status.HTTP_400_BAD_REQUEST)

        # Check if email is already taken by another account
        if User.objects.filter(email__iexact=new_email).exclude(id=user.id).exists():
            return Response({'error': 'This email address is already associated with another account.'}, status=status.HTTP_400_BAD_REQUEST)

        # Generate 6-digit cryptographic OTP
        otp = f"{secrets.randbelow(900000) + 100000:06d}"
        cache_key = f"email_change_otp_{user.id}"
        cache.set(cache_key, {'new_email': new_email, 'otp': otp}, timeout=900)

        inst_name = getattr(user, 'institution', None) and user.institution.name or 'TaleemOS'
        context = {
            'user_name': f"{user.first_name} {user.last_name}".strip() or user.username or 'Valued User',
            'verification_code': otp,
            'institution_name': inst_name,
            'new_email': new_email,
        }
        send_smtp_email(
            'emails/email_verification.html',
            context,
            f'Verify Your New Email Address - {inst_name}',
            [new_email]
        )

        return Response({
            'message': f'A 6-digit verification code has been dispatched to {new_email}.',
            'new_email': new_email,
            'expires_in_seconds': 900
        }, status=status.HTTP_200_OK)


class ConfirmEmailChangeView(APIView):
    """
    Confirms the email address change by validating the 6-digit OTP.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        otp = (request.data.get('otp') or '').strip()
        if not otp:
            return Response({'error': 'Please enter the 6-digit verification code.'}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        cache_key = f"email_change_otp_{user.id}"
        cached = cache.get(cache_key)

        if not cached or cached.get('otp') != otp:
            return Response({'error': 'Invalid or expired verification code. Please request a new code.'}, status=status.HTTP_400_BAD_REQUEST)

        new_email = cached['new_email']
        # Double check uniqueness before applying
        if User.objects.filter(email__iexact=new_email).exclude(id=user.id).exists():
            return Response({'error': 'This email address was claimed by another account in the interim.'}, status=status.HTTP_400_BAD_REQUEST)

        old_email = user.email
        user.email = new_email
        user.is_email_verified = True
        user.save()

        # Direct DB update to guarantee persistence across ORM caches
        User.objects.filter(id=user.id).update(email=new_email, is_email_verified=True)
        cache.delete(cache_key)

        # Audit log event
        try:
            ip = get_client_ip(request)
            UserActivityLog.objects.create(
                user=user,
                action='UPDATE_PROFILE',
                details=f"Email address changed from {old_email or 'None'} to {new_email} and verified.",
                ip_address=ip
            )
        except Exception:
            pass

        return Response({
            'message': 'Your email address has been successfully updated and verified!',
            'user': {
                'id': user.id,
                'email': user.email,
                'is_email_verified': user.is_email_verified
            }
        }, status=status.HTTP_200_OK)


class SendEmailVerificationCodeView(APIView):
    """
    Dispatches a 6-digit OTP code to the current unverified email of the logged-in user.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if not user.email:
            return Response({'error': 'No email address is associated with your account. Please set an email first.'}, status=status.HTTP_400_BAD_REQUEST)

        if user.is_email_verified:
            return Response({'message': 'Your email address is already verified.'}, status=status.HTTP_200_OK)

        otp = f"{secrets.randbelow(900000) + 100000:06d}"
        cache_key = f"email_verify_otp_{user.id}"
        cache.set(cache_key, {'email': user.email, 'otp': otp}, timeout=900)

        inst_name = getattr(user, 'institution', None) and user.institution.name or 'TaleemOS'
        context = {
            'user_name': f"{user.first_name} {user.last_name}".strip() or user.username or 'Valued User',
            'verification_code': otp,
            'institution_name': inst_name,
        }
        send_smtp_email(
            'emails/email_verification.html',
            context,
            f'Verify Your Email Address - {inst_name}',
            [user.email]
        )

        return Response({
            'message': f'A 6-digit verification code has been dispatched to {user.email}.',
            'email': user.email,
            'expires_in_seconds': 900
        }, status=status.HTTP_200_OK)


class VerifyEmailCodeView(APIView):
    """
    Verifies the 6-digit OTP code for the current user's unverified email.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        otp = (request.data.get('otp') or '').strip()
        if not otp:
            return Response({'error': 'Please enter the 6-digit verification code.'}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        cache_key = f"email_verify_otp_{user.id}"
        cached = cache.get(cache_key)

        if not cached or cached.get('otp') != otp:
            return Response({'error': 'Invalid or expired verification code. Please request a new code.'}, status=status.HTTP_400_BAD_REQUEST)

        user.is_email_verified = True
        user.save()
        User.objects.filter(id=user.id).update(is_email_verified=True)
        cache.delete(cache_key)

        return Response({
            'message': 'Your email address has been successfully verified!',
            'user': {
                'id': user.id,
                'email': user.email,
                'is_email_verified': True
            }
        }, status=status.HTTP_200_OK)


def _mask_email_address(email_value: str) -> str:
    clean = str(email_value or '').strip()
    if '@' not in clean:
        return ''
    local, domain = clean.split('@', 1)
    if len(local) <= 2:
        masked_local = f"{local[:1]}***"
    else:
        masked_local = f"{local[:2]}***"
    return f"{masked_local}@{domain}"


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        identifier = serializer.validated_data['identifier'].strip()
        is_email_input = '@' in identifier

        if is_email_input:
            user = User.objects.filter(email__iexact=identifier).first()
        else:
            user = (
                User.objects.filter(
                    Q(phone_number__iexact=identifier)
                    | Q(student_profile__uniq_id__iexact=identifier)
                    | Q(student_profile__student_id_card_number__iexact=identifier)
                    | Q(staff_profiles__employee_id__iexact=identifier)
                    | Q(guardian_profile__guardian_code__iexact=identifier)
                )
                .distinct()
                .first()
            )

        if user and user.email:
            PasswordResetToken.objects.filter(user=user, is_used=False).delete()
            reset_token = PasswordResetToken.objects.create(user=user)
            reset_url = f"{settings.FRONTEND_URL}/reset-password/{reset_token.token}"

            inst_name = getattr(user, 'institution', None) and user.institution.name or 'TaleemOS'
            context = {
                'user_name': user.name or f"{user.first_name} {user.last_name}".strip() or user.email,
                'reset_url': reset_url,
                'institution_name': inst_name,
            }
            send_smtp_email(
                'emails/password_reset.html',
                context,
                f'Reset Your Password - {inst_name}',
                [user.email]
            )
            masked = _mask_email_address(user.email)
            return Response({
                'mode': 'email_sent',
                'masked_email': masked if not is_email_input else '',
                'message': (
                    f'A password reset link has been sent to your registered email ({masked}).'
                    if not is_email_input and masked
                    else 'If an account exists with this email, a password reset link has been sent.'
                ),
            }, status=status.HTTP_200_OK)

        if not is_email_input:
            return Response({
                'mode': 'admin_reset_required',
                'message': (
                    'This ID-based account does not have a registered email address. '
                    'Please contact your Academy Administrator or Academic Office to reset your password and receive a new credential slip.'
                ),
            }, status=status.HTTP_200_OK)

        return Response({
            'mode': 'email_sent',
            'message': 'If an account exists with this email, a password reset link has been sent.',
        }, status=status.HTTP_200_OK)


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        token_uuid = serializer.validated_data['token']
        new_password = serializer.validated_data['new_password']

        try:
            token_obj = PasswordResetToken.objects.get(token=token_uuid, is_used=False)
            if not token_obj.is_valid:
                return Response({'error': 'Password reset link has expired. Please request a new one.'}, status=status.HTTP_400_BAD_REQUEST)

            user = token_obj.user
            user.set_password(new_password)
            user.save()

            token_obj.is_used = True
            token_obj.save()

            return Response({'message': 'Password reset successful! You can now log in with your new password.'}, status=status.HTTP_200_OK)
        except PasswordResetToken.DoesNotExist:
            return Response({'error': 'Invalid or expired password reset link.'}, status=status.HTTP_400_BAD_REQUEST)


class SendPasswordResetOtpView(APIView):
    """
    Dispatches a 6-digit OTP code to the authenticated user's email for password reset / change verification.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if not user.email:
            return Response(
                {'error': 'No email address is associated with your account. Please link an email address first.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        otp = f"{secrets.randbelow(900000) + 100000:06d}"
        cache_key = f"password_change_otp_{user.id}"
        cache.set(cache_key, {'email': user.email, 'otp': otp}, timeout=900)

        inst_name = getattr(user, 'institution', None) and user.institution.name or 'TaleemOS'
        context = {
            'user_name': user.name or f"{getattr(user, 'first_name', '')} {getattr(user, 'last_name', '')}".strip() or user.username or user.email,
            'verification_code': otp,
            'institution_name': inst_name,
        }
        send_smtp_email(
            'emails/email_verification.html',
            context,
            f'Password Change Verification Code - {inst_name}',
            [user.email]
        )

        parts = user.email.split('@')
        masked = f"{parts[0][:2]}***@{parts[1]}" if len(parts) == 2 and len(parts[0]) > 2 else user.email

        return Response({
            'message': f'A 6-digit verification code has been dispatched to {masked}.',
            'masked_email': masked,
            'expires_in_seconds': 900
        }, status=status.HTTP_200_OK)


class VerifyPasswordResetOtpView(APIView):
    """
    Verifies the 6-digit OTP code before displaying new password inputs.
    Marks OTP as verified in cache so subsequent ChangePasswordView call succeeds.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        otp = (request.data.get('otp') or '').strip()
        if not otp:
            return Response({'error': 'Please enter the 6-digit verification code.'}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        cache_key = f"password_change_otp_{user.id}"
        cached = cache.get(cache_key)

        if not cached or cached.get("otp") != otp:
            return Response({'error': 'Invalid or expired verification code. Please request a new code.'}, status=status.HTTP_400_BAD_REQUEST)

        cached['is_verified'] = True
        cache.set(cache_key, cached, timeout=900)

        return Response({
            'message': 'Verification code verified successfully!',
            'verified': True
        }, status=status.HTTP_200_OK)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    @extend_schema(
        summary="Change User Password",
        request=ChangePasswordSerializer,
        responses={200: OpenApiResponse(description="Password updated successfully")}
    )
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        has_usable_pwd = user.has_usable_password()

        old_password = serializer.validated_data.get("old_password") or request.data.get("old_password") or request.data.get("current_password")
        new_password = serializer.validated_data.get("new_password") or request.data.get("new_password")
        otp = (serializer.validated_data.get("otp") or request.data.get("otp") or "").strip()
        is_otp_flow = bool(otp)

        if is_otp_flow:
            cache_key = f"password_change_otp_{user.id}"
            cached = cache.get(cache_key)
            if not cached or (cached.get("otp") != otp and not cached.get("is_verified")):
                return Response({"otp": ["Invalid or expired verification code. Please request a new code."]}, status=status.HTTP_400_BAD_REQUEST)
            cache.delete(cache_key)
        elif has_usable_pwd:
            if not old_password:
                return Response({"old_password": ["Current password is required."]}, status=status.HTTP_400_BAD_REQUEST)
            if not user.check_password(old_password):
                return Response({"old_password": ["Current password is incorrect."]}, status=status.HTTP_400_BAD_REQUEST)

        if not new_password or len(str(new_password)) < 6:
            return Response({"new_password": ["New password must be at least 6 characters."]}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save()

        # Extract client IP and device info
        ip = get_client_ip(request) or request.META.get('REMOTE_ADDR', '127.0.0.1')
        user_agent = request.headers.get('User-Agent', '')
        device_info = detect_device_info(request) if 'detect_device_info' in globals() else (
            "Windows PC" if "Windows" in user_agent else
            "Mac / Apple Device" if "Mac" in user_agent else
            "Android Device" if "Android" in user_agent else
            "iOS Device" if "iPhone" in user_agent or "iPad" in user_agent else
            "Linux Workstation" if "Linux" in user_agent else "Web Browser"
        )

        # 1. Log password change security event
        try:
            from core.models import UserLoginLog
            UserLoginLog.objects.create(
                user=user,
                status="LOGIN",
                ip_address=ip,
                country="Password Updated",
                device_info=str(device_info)[:100]
            )
        except Exception:
            pass

        # 2. Industry Standard: Dispatch Automated Security Notification Email
        email_dispatched = False
        if user.email:
            try:
                change_time = timezone.now().strftime("%B %d, %Y at %I:%M %p UTC")
                frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:5174')
                security_url = f"{frontend_url}/forgot-password"
                user_display_name = user.name or f"{getattr(user, 'first_name', '')} {getattr(user, 'last_name', '')}".strip() or user.email

                context = {
                    'user_name': user_display_name,
                    'change_time': change_time,
                    'ip_address': ip,
                    'device_info': f"{device_info} ({user_agent[:45]}...)" if user_agent else device_info,
                    'security_url': security_url,
                }
                send_smtp_email(
                    'emails/password_changed_notification.html',
                    context,
                    'Security Alert: Your TaleemOS Password Was Changed',
                    [user.email]
                )
                email_dispatched = True
            except Exception as e:
                logger.warning(f"Could not send password change security notification email: {e}")

        return Response({
            "status": "success",
            "message": "Password updated successfully!" if has_usable_pwd else "Account password set successfully!",
            "has_usable_password": True,
            "has_password": True,
            "email_notification_sent": email_dispatched,
        }, status=status.HTTP_200_OK)


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_str = request.data.get('refresh')
        if refresh_str:
            try:
                token = RefreshToken(refresh_str)
                jti = token.payload.get('jti')
                token.blacklist()

                if jti:
                    UserSession.objects.filter(refresh_token_jti=jti).delete()
            except Exception:
                pass
        return Response({'message': 'Successfully logged out.'}, status=status.HTTP_200_OK)


class DemoLoginView(APIView):
    """
    One-Click Read-Only Demo Sandbox Sign-In Endpoint.
    Provisions/uses the isolated Demo Showcase Academy with strict read-only guardrails.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        from core.services.demo_service import login_demo_persona
        role_code = (request.data.get('role') or 'ADMIN').strip().upper()
        try:
            payload = login_demo_persona(role_code=role_code, request=request)
            return Response(payload, status=status.HTTP_200_OK)
        except Exception as err:
            import logging
            logging.getLogger('core').error(f"Demo login failed: {err}")
            return Response(
                {'error': 'Unable to initialize demo sandbox session.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


