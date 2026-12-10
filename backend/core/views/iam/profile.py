from .base import *
import webauthn
import pyotp
import qrcode


class UserProfileView(APIView):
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
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

        # Enterprise Self-Healing: Harmonize User & StaffProfile bi-directionally
        try:
            from core.services import sync_user_and_staff_roles
            sync_user_and_staff_roles(user)
            user.refresh_from_db()
        except Exception as sync_err:
            import logging
            logging.getLogger('core').warning(f"Self-healing role sync warning on profile GET: {sync_err}")

        from core.services import build_user_role_payload, is_user_academy_admin, resolve_user_linked_students
        role_data = build_user_role_payload(user)

        full_name = user.name or f"{user.first_name or ''} {user.last_name or ''}".strip()

        # Institutional Context, Staff Profile & Linked Student Profile Enrichment
        institution = getattr(user, 'institution', None)
        user_type_upper = (getattr(user, 'user_type', '') or '').upper().strip()
        staff_profile = (
            None
            if user_type_upper in ('STUDENT', 'GUARDIAN')
            else getattr(user, 'staff_profile', None)
        )
        linked_students_qs = resolve_user_linked_students(user, institution)
        primary_student = linked_students_qs[0] if linked_students_qs else None

        is_academy_admin = is_user_academy_admin(user)

        institution_details = None
        if institution:
            institution_details = {
                'id': str(institution.id),
                'name': institution.name,
                'bangla_name': getattr(institution, 'bangla_name', '') or '',
                'code': getattr(institution, 'code', '') or '',
                'slug': getattr(institution, 'slug', '') or '',
                'logo_url': getattr(institution, 'logo_url', '') or '',
                'institution_type': getattr(institution, 'institution_type', '') or '',
                'address': getattr(institution, 'address', '') or '',
                'district': getattr(institution, 'district', '') or '',
                'is_verified': getattr(institution, 'is_verified', True),
            }

        staff_data = None
        if staff_profile:
            staff_data = {
                'id': str(staff_profile.id),
                'employee_id': staff_profile.employee_id,
                'staff_type': staff_profile.staff_type,
                'designation': staff_profile.designation,
                'rank_order': staff_profile.rank_order,
                'employment_status': staff_profile.employment_status,
                'institution_id': str(staff_profile.institution_id) if staff_profile.institution_id else None,
                'department_id': staff_profile.department_id,
            }

        def _serialize_linked_student(stu):
            return {
                'id': str(stu.id),
                'uniq_id': stu.uniq_id or '',
                'student_id_card_number': stu.student_id_card_number or stu.uniq_id or '',
                'name': stu.name_en or stu.name or '',
                'roll_number': stu.roll_number,
                'class_name': stu.student_class.name if stu.student_class else '',
                'group_name': stu.student_group.name if stu.student_group else (stu.group_name or ''),
                'institution_id': str(stu.institution_id) if stu.institution_id else None,
            }

        student_data = _serialize_linked_student(primary_student) if primary_student else None
        linked_students_data = [_serialize_linked_student(stu) for stu in linked_students_qs]

        return Response({
            'id': user.id,
            'name': full_name,
            'first_name': user.first_name or "",
            'last_name': user.last_name or "",
            'phone_number': user.phone_number or "",
            'email': user.email or "",
            'user_type': user.user_type,
            'role': role_data,
            'role_info': role_data,
            'role_id': role_data.get('id'),
            'role_code': role_data.get('code'),
            'role_name': role_data.get('name'),
            'institution_id': str(institution.id) if institution else None,
            'institution_name': institution.name if institution else "",
            'institution_details': institution_details,
            'staff_profile': staff_data,
            'staff_id': str(staff_profile.id) if staff_profile else None,
            'student_profile': student_data,
            'student_id': str(primary_student.id) if primary_student else None,
            'linked_students': linked_students_data,
            'is_academy_admin': is_academy_admin,
            'is_staff': (getattr(user, 'is_staff', False) or bool(staff_profile)) if user_type_upper not in ('STUDENT', 'GUARDIAN') else False,
            'is_superuser': user.is_superuser,
            'avatar_url': user.avatar_url or "",
            'avatar': user.avatar_url or "",
            'photo': user.avatar_url or "",
            'assigned_group': user.assigned_group or "",
            'is_email_verified': user.is_email_verified,
            'is_2fa_enabled': getattr(user, 'is_2fa_enabled', False),
            'has_google_linked': bool(getattr(user, 'google_sub_id', None)),
            'google_sub_id': getattr(user, 'google_sub_id', "") or "",
            'has_password': user.has_usable_password(),
            'has_usable_password': user.has_usable_password(),
            'auth_provider': 'GOOGLE' if bool(getattr(user, 'google_sub_id', None)) else 'LOCAL',
            'passkeys_count': user.passkeys.count() if hasattr(user, 'passkeys') else 0,
            'date_joined': user.date_joined.strftime("%Y-%m-%d %I:%M %p") if user.date_joined else "--",
        }, status=status.HTTP_200_OK)

    def patch(self, request):
        user = self.get_target_user(request)
        if not user:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

        data = request.data

        if 'first_name' in data:
            user.first_name = str(data['first_name']).strip()
        if 'last_name' in data:
            user.last_name = str(data['last_name']).strip()
        if 'email' in data:
            incoming_email = str(data['email']).strip().lower()
            if incoming_email != (user.email or '').lower():
                is_admin = request.user.is_staff or request.user.is_superuser or getattr(request.user, 'user_type', '').upper() in ['SUPER_ADMIN', 'ADMIN']
                if is_admin and user != request.user:
                    user.email = incoming_email
                    user.is_email_verified = True
                # For self-service profile edits, email change is handled securely through the verified OTP flow.
        if 'avatar_url' in data:
            user.avatar_url = data['avatar_url']

        computed_name = f"{user.first_name or ''} {user.last_name or ''}".strip()
        if 'name' in data and data['name']:
            user.name = str(data['name']).strip()
        else:
            user.name = computed_name

        user.save()

        # Direct DB update to guarantee persistence across all ORM layers
        User.objects.filter(id=user.id).update(
            name=user.name,
            first_name=user.first_name,
            last_name=user.last_name,
            email=user.email,
            avatar_url=user.avatar_url
        )

        # Sync linked profiles
        try:
            if hasattr(user, 'teacher_profile') and user.teacher_profile:
                user.teacher_profile.name_en = user.name
                user.teacher_profile.save()
            if hasattr(user, 'guardian_profile') and user.guardian_profile:
                user.guardian_profile.name_en = user.name
                user.guardian_profile.save()
        except Exception:
            pass

        return self.get(request)

    def put(self, request):
        return self.patch(request)


class DeactivateAccountView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        user.is_deactivated = True
        user.deactivated_at = timezone.now()
        user.is_active = False
        user.save()
        return Response({"status": "success", "message": "Account deactivated successfully."}, status=status.HTTP_200_OK)


class DeleteAccountView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request):
        user = request.user
        password = request.data.get("password") or request.query_params.get("password")
        if user.has_usable_password():
            if not password or not user.check_password(password):
                return Response({"error": "Invalid or missing password confirmation."}, status=status.HTTP_400_BAD_REQUEST)
        
        user.is_active = False
        user.is_deactivated = True
        user.deactivated_at = timezone.now()
        user.save()
        return Response({"status": "success", "message": "Account has been soft-deleted/deactivated."}, status=status.HTTP_200_OK)


class UserNotificationPreferenceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        pref, _ = UserNotificationPreference.objects.get_or_create(user=user)
        serializer = UserNotificationPreferenceSerializer(pref)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request):
        user = request.user
        pref, _ = UserNotificationPreference.objects.get_or_create(user=user)
        serializer = UserNotificationPreferenceSerializer(pref, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


