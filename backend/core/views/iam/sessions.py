from .base import *
import webauthn
import pyotp
import qrcode


class UserSessionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get_target_user(self, request):
        if not request.user or not request.user.is_authenticated:
            return None

        is_admin = request.user.is_staff or getattr(request.user, 'user_type', '').upper() in ['SUPER_ADMIN', 'ADMIN'] or request.user.is_superuser
        if is_admin:
            user_id = request.data.get('user_id') or request.data.get('id') or request.query_params.get('user_id') or request.query_params.get('id')
            if user_id:
                u = User.objects.filter(pk=user_id).first()
                if u:
                    return u
            phone = request.data.get('phone_number') or request.data.get('phone') or request.query_params.get('phone_number')
            if phone:
                u = User.objects.filter(phone_number=str(phone).strip()).first()
                if u:
                    return u
            email = request.data.get('email') or request.query_params.get('email')
            if email:
                u = User.objects.filter(email__iexact=str(email).strip()).first()
                if u:
                    return u
        return request.user

    def get(self, request):
        user = self.get_target_user(request)
        if not user:
            return Response([], status=status.HTTP_200_OK)

        sessions = UserSession.objects.filter(user=user, is_active=True).order_by('-last_activity')

        # Consolidate duplicate active sessions for the exact same device and browser
        seen_keys = set()
        stale_ids = []
        unique_sessions = []
        for s in sessions:
            dev_sig = (s.device_info or s.device_type or '', s.ip_address or '')
            if dev_sig in seen_keys:
                stale_ids.append(s.id)
            else:
                seen_keys.add(dev_sig)
                unique_sessions.append(s)

        if stale_ids:
            UserSession.objects.filter(id__in=stale_ids).update(is_active=False, logout_at=timezone.now())
            sessions = UserSession.objects.filter(id__in=[s.id for s in unique_sessions]).order_by('-last_activity')

        # Auto-create active session if none exists for this user
        if not sessions.exists():
            ip = get_client_ip(request)
            dev_type = detect_device_type(request)
            dev_info = detect_device_info(request)
            ua = request.META.get('HTTP_USER_AGENT', '')
            dev_id = str(request.headers.get('X-Device-ID') or '').strip()[:128]
            UserSession.objects.create(
                user=user,
                device_id=dev_id,
                ip_address=ip,
                device_type=dev_type,
                device_info=dev_info,
                user_agent=ua,
                is_active=True,
                dismissed_in_switcher=False,
            )
            sessions = UserSession.objects.filter(user=user, is_active=True).order_by('-last_activity')

        current_jti = None
        auth_header = request.headers.get('Authorization', '')
        if auth_header.startswith('Bearer '):
            try:
                import jwt
                raw = auth_header.split(' ')[1]
                decoded = jwt.decode(raw, options={"verify_signature": False})
                current_jti = decoded.get('jti')
            except Exception:
                pass

        latest_session = sessions.first()
        latest_session_id = latest_session.id if latest_session else None

        serializer = UserSessionSerializer(
            sessions,
            many=True,
            context={
                'request': request,
                'current_jti': current_jti,
                'latest_session_id': latest_session_id
            }
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class RevokeSessionView(APIView):
    permission_classes = [IsAuthenticated]

    def get_target_user(self, request):
        if not request.user or not request.user.is_authenticated:
            return None

        is_admin = request.user.is_staff or getattr(request.user, 'user_type', '').upper() in ['SUPER_ADMIN', 'ADMIN'] or request.user.is_superuser
        if is_admin:
            user_id = request.data.get('user_id') or request.data.get('id') or request.query_params.get('user_id') or request.query_params.get('id')
            if user_id:
                u = User.objects.filter(pk=user_id).first()
                if u:
                    return u
            phone = request.data.get('phone_number') or request.data.get('phone') or request.query_params.get('phone_number')
            if phone:
                u = User.objects.filter(phone_number=str(phone).strip()).first()
                if u:
                    return u
            email = request.data.get('email') or request.query_params.get('email')
            if email:
                u = User.objects.filter(email__iexact=str(email).strip()).first()
                if u:
                    return u
        return request.user

    def post(self, request):
        user = self.get_target_user(request)
        if not user:
            return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        session_id = request.data.get('session_id')
        revoke_others = request.data.get('revoke_others', False)

        if revoke_others:
            current_jti = None
            auth_header = request.headers.get('Authorization', '')
            if auth_header.startswith('Bearer '):
                try:
                    import jwt
                    raw = auth_header.split(' ')[1]
                    decoded = jwt.decode(raw, options={"verify_signature": False})
                    current_jti = decoded.get('jti')
                except Exception:
                    pass

            qs = UserSession.objects.filter(user=user, is_active=True)
            if current_jti:
                qs = qs.exclude(refresh_token_jti=current_jti)
            else:
                latest = qs.order_by('-last_activity').first()
                if latest:
                    qs = qs.exclude(id=latest.id)

            count = qs.count()
            qs.delete()
            return Response({'message': f'Logged out of {count} other device(s) successfully.', 'count': count}, status=status.HTTP_200_OK)

        if session_id:
            try:
                session = UserSession.objects.get(id=session_id, user=user)
                session.delete()
                return Response({'message': 'Logged out from device session successfully.'}, status=status.HTTP_200_OK)
            except UserSession.DoesNotExist:
                return Response({'error': 'Session not found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response({'error': 'Provide session_id or revoke_others=true.'}, status=status.HTTP_400_BAD_REQUEST)


class UserSessionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        # Auto-close sessions that have been idle for more than 30 days
        stale_cutoff = timezone.now() - timedelta(days=30)
        UserSession.objects.filter(user=user, is_active=True, last_activity__lt=stale_cutoff).update(
            is_active=False, logout_at=timezone.now()
        )

        sessions = UserSession.objects.filter(user=user, is_active=True).order_by('-last_activity')

        # Auto-create active session if none exists
        if not sessions.exists():
            ip = get_client_ip(request)
            dev_type = detect_device_type(request)
            dev_info = detect_device_info(request)
            ua = request.META.get('HTTP_USER_AGENT', '')
            dev_id = str(request.headers.get('X-Device-ID') or '').strip()[:128]
            UserSession.objects.create(
                user=user,
                device_id=dev_id,
                ip_address=ip,
                device_type=dev_type,
                device_info=dev_info,
                user_agent=ua,
                is_active=True,
                dismissed_in_switcher=False,
            )
            sessions = UserSession.objects.filter(user=user, is_active=True).order_by('-last_activity')

        current_jti = None
        auth_header = request.headers.get('Authorization', '')
        if auth_header.startswith('Bearer '):
            try:
                import jwt
                raw = auth_header.split(' ')[1]
                decoded = jwt.decode(raw, options={"verify_signature": False})
                current_jti = decoded.get('jti')
            except Exception:
                pass

        latest_session = sessions.first()
        latest_session_id = latest_session.id if latest_session else None

        serializer = UserSessionSerializer(
            sessions,
            many=True,
            context={
                'request': request,
                'current_jti': current_jti,
                'latest_session_id': latest_session_id,
            }
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, session_id=None):
        user = request.user
        target_id = session_id or request.data.get('session_id') or request.query_params.get('session_id')
        if not target_id:
            session_ids = request.data.get('session_ids')
            if session_ids and isinstance(session_ids, list):
                count = UserSession.objects.filter(id__in=session_ids, user=user).delete()[0]
                return Response({'status': 'success', 'deleted_count': count}, status=status.HTTP_200_OK)
            return Response({'error': 'Session ID is required.'}, status=status.HTTP_400_BAD_REQUEST)

        session = UserSession.objects.filter(id=target_id, user=user).first()
        if not session:
            return Response({'error': 'Session not found.'}, status=status.HTTP_404_NOT_FOUND)

        session.delete()
        return Response({'message': 'Logged out from device session successfully.'}, status=status.HTTP_200_OK)


class LogoutAllOtherSessionsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        current_session_id = request.data.get('current_session_id')

        current_jti = None
        auth_header = request.headers.get('Authorization', '')
        if auth_header.startswith('Bearer '):
            try:
                import jwt
                raw = auth_header.split(' ')[1]
                decoded = jwt.decode(raw, options={"verify_signature": False})
                current_jti = decoded.get('jti')
            except Exception:
                pass

        qs = UserSession.objects.filter(user=user)
        if current_session_id:
            qs = qs.exclude(id=current_session_id)
        elif current_jti:
            qs = qs.exclude(refresh_token_jti=current_jti)
        else:
            latest = qs.filter(is_active=True).order_by('-last_activity').first()
            if latest:
                qs = qs.exclude(id=latest.id)

        count = qs.count()
        qs.delete()
        return Response({"status": "success", "logged_out_count": count}, status=status.HTTP_200_OK)


class SecurityAuditLogView(APIView):
    """
    Returns distinct security login & device activity logs for the authenticated user.
    Deduplicates identical device and browser entries so each unique device/browser is presented cleanly.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        login_logs = UserLoginLog.objects.filter(user=user).order_by('-timestamp')[:30]
        sessions = UserSession.objects.filter(user=user).order_by('-last_activity')[:20]

        results = []
        seen_signatures = set()

        # 1. Distinct active device sessions (latest per unique device and browser)
        for s in sessions:
            dev_name = s.device_info or s.device_type or "Web Browser"
            sig = f"sess_{dev_name}_{s.ip_address}"
            if sig in seen_signatures:
                continue
            seen_signatures.add(sig)

            results.append({
                "id": f"SESS-{s.id}",
                "event_type": f"Session {'Active' if s.is_active else 'Terminated'} ({s.device_type})",
                "status": "Active" if s.is_active else "Terminated",
                "ip_address": s.ip_address or "127.0.0.1",
                "location": dev_name if dev_name != "Unknown Device" else None,
                "timestamp": s.last_activity.strftime("%Y-%m-%d %I:%M %p") if s.last_activity else "",
            })

        # 2. Distinct login history (latest per unique device and IP)
        for log in login_logs:
            location_parts = [p.strip() for p in [log.city, log.country] if p and p.strip() and p.strip() != '--']
            location_str = ", ".join(location_parts) if location_parts else None
            dev_str = getattr(log, 'device_info', None) or location_str or "Web Browser"

            sig = f"login_{dev_str}_{log.ip_address}_{log.status}"
            if sig in seen_signatures:
                continue
            seen_signatures.add(sig)

            results.append({
                "id": f"LOG-{log.id}",
                "event_type": f"Account {log.status.capitalize()}",
                "status": "Success",
                "ip_address": log.ip_address or "127.0.0.1",
                "location": location_str or dev_str,
                "timestamp": log.timestamp.strftime("%Y-%m-%d %I:%M %p"),
            })

        return Response({"status": "success", "results": results}, status=status.HTTP_200_OK)


QUICK_SWITCH_GRACE_HOURS = 168  # 7 days grace period for passwordless device account switching


def _build_device_session_filter(request):
    ip = get_client_ip(request)
    ua = str(request.META.get('HTTP_USER_AGENT', '') or '')[:500]
    dev_id = str(request.headers.get('X-Device-ID') or '').strip()[:128]

    cond = Q(user=request.user)
    if dev_id:
        cond |= Q(device_id=dev_id)
    if ip and ua:
        cond |= Q(ip_address=ip, user_agent=ua)
    return cond, ip, ua, dev_id


class DeviceAccountsView(APIView):
    """
    Returns distinct real user accounts that have previously logged in from the caller's device
    (matched by persistent X-Device-ID header and/or historical (ip_address, user_agent) signature)
    so the Profile Account Switcher automatically surfaces all device accounts.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        cond, _, _, _ = _build_device_session_filter(request)
        grace_cutoff = timezone.now() - timedelta(hours=QUICK_SWITCH_GRACE_HOURS)
        sessions_qs = (
            UserSession.objects.filter(cond, dismissed_in_switcher=False, user__is_active=True)
            .exclude(user__institution__is_demo_sandbox=True)
            .select_related('user', 'user__institution')
            .order_by('-last_activity', '-login_at')
        )

        seen_user_ids = set()
        accounts = []
        for sess in sessions_qs:
            u = sess.user
            if not u or u.id in seen_user_ids:
                continue
            seen_user_ids.add(u.id)
            inst = getattr(u, 'institution', None)
            last_ts = sess.last_activity or sess.login_at
            resolved_name = (
                u.name
                or f"{getattr(u, 'first_name', '') or ''} {getattr(u, 'last_name', '') or ''}".strip()
                or u.phone_number
                or u.email
            )
            accounts.append({
                'id': u.id,
                'name': resolved_name,
                'first_name': u.first_name or '',
                'last_name': u.last_name or '',
                'phone_number': u.phone_number or '',
                'email': u.email or '',
                'avatar_url': u.avatar_url or '',
                'user_type': u.user_type,
                'institution_id': str(inst.id) if inst else None,
                'institution_name': inst.name if inst else '',
                'last_login_at': last_ts.isoformat() if last_ts else None,
                'is_active_session': bool(sess.is_active),
                'quick_switch_eligible': bool(last_ts and last_ts >= grace_cutoff),
                'grace_hours': QUICK_SWITCH_GRACE_HOURS,
            })

        return Response({'accounts': accounts}, status=status.HTTP_200_OK)

    def post(self, request):
        """Dismiss a historical device account from the local Switcher list."""
        target_user_id = request.data.get('user_id')
        if not target_user_id:
            return Response({'error': 'user_id is required'}, status=status.HTTP_400_BAD_REQUEST)
        cond, _, _, _ = _build_device_session_filter(request)
        UserSession.objects.filter(cond, user_id=target_user_id).update(dismissed_in_switcher=True)
        return Response({'status': 'dismissed'}, status=status.HTTP_200_OK)


class QuickSwitchAccountView(APIView):
    """
    Passwordless trusted-device account switcher within QUICK_SWITCH_GRACE_HOURS (7 days).
    Allows an authenticated session to switch between previously logged-in accounts on the
    exact same verified device without forcing re-entry of password, unless grace expired.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        target_user_id = request.data.get('user_id') or request.data.get('target_user_id')
        if not target_user_id:
            return Response({'error': 'user_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        cond, ip, ua, dev_id = _build_device_session_filter(request)
        grace_cutoff = timezone.now() - timedelta(hours=QUICK_SWITCH_GRACE_HOURS)

        matching_session = (
            UserSession.objects.filter(
                cond,
                user_id=target_user_id,
                dismissed_in_switcher=False,
                user__is_active=True,
            )
            .exclude(user__institution__is_demo_sandbox=True)
            .select_related('user', 'user__institution')
            .order_by('-last_activity', '-login_at')
            .first()
        )

        if not matching_session:
            return Response(
                {
                    'code': 'REAUTH_REQUIRED',
                    'error': 'No trusted device session found for this account. Please sign in.',
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )

        last_ts = matching_session.last_activity or matching_session.login_at
        if not last_ts or last_ts < grace_cutoff:
            return Response(
                {
                    'code': 'REAUTH_REQUIRED',
                    'error': 'Quick-switch grace period expired. Please sign in with your password.',
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )

        target_user = matching_session.user
        try:
            from core.services import sync_user_and_staff_roles, build_user_role_payload, is_user_academy_admin
            sync_user_and_staff_roles(target_user)
            target_user.refresh_from_db()
        except Exception:
            pass

        refresh = RefreshToken.for_user(target_user)
        access_token = str(refresh.access_token)
        refresh_token = str(refresh)
        jti = refresh.payload.get('jti', f"jti_{uuid.uuid4().hex}")

        dev_type = detect_device_type(request)
        dev_info = detect_device_info(request)
        UserSession.objects.filter(
            user=target_user,
            ip_address=ip,
            user_agent=ua,
            is_active=True,
        ).update(is_active=False, logout_at=timezone.now())

        UserSession.objects.create(
            user=target_user,
            refresh_token_jti=jti,
            device_id=dev_id,
            ip_address=ip,
            device_type=dev_type,
            device_info=dev_info,
            user_agent=ua,
            is_active=True,
            dismissed_in_switcher=False,
        )
        UserLoginLog.objects.create(
            user=target_user,
            status='LOGIN',
            ip_address=ip,
            country='--',
            city='--',
        )

        from core.services import build_user_role_payload, is_user_academy_admin
        role_data = build_user_role_payload(target_user)
        resolved_name = (
            target_user.name
            or f"{target_user.first_name or ''} {target_user.last_name or ''}".strip()
            or target_user.phone_number
            or target_user.email
        )
        inst = getattr(target_user, 'institution', None)
        staff_prof = target_user.staff_profiles.filter(institution=inst).first() if inst and hasattr(target_user, 'staff_profiles') else None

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

        return Response(
            {
                'access': access_token,
                'refresh': refresh_token,
                'user': {
                    'id': target_user.id,
                    'name': resolved_name,
                    'full_name': resolved_name,
                    'phone_number': target_user.phone_number,
                    'email': target_user.email,
                    'first_name': target_user.first_name,
                    'last_name': target_user.last_name,
                    'user_type': target_user.user_type,
                    'is_staff': getattr(target_user, 'is_staff', False) or bool(staff_prof),
                    'institution_id': str(inst.id) if inst else None,
                    'institution_name': inst.name if inst else '',
                    'institution_details': institution_details,
                    'staff_profile': staff_data,
                    'staff_id': str(staff_prof.id) if staff_prof else None,
                    'is_academy_admin': is_user_academy_admin(target_user),
                    'is_superuser': target_user.is_superuser,
                    'role': role_data,
                    'role_info': role_data,
                    'role_id': role_data.get('id'),
                    'role_code': role_data.get('code'),
                    'role_name': role_data.get('name'),
                    'avatar_url': target_user.avatar_url,
                    'is_email_verified': target_user.is_email_verified,
                    'auth_provider': target_user.auth_provider,
                    'is_active': target_user.is_active,
                },
            },
            status=status.HTTP_200_OK,
        )




