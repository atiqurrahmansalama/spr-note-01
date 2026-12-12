"""
Canonical Password Reset Service (Single Source of Truth)
=========================================================
Centralizes secure administrator-initiated and self-service password resets across:
- User Management (`UserViewSet`)
- Student Directory (`StudentViewSet`)
- Guardian Directory (`GuardianProfileViewSet`)
- Staff Directory (`StaffProfileViewSet`)
"""

from typing import Any, Dict, Optional
from django.db import transaction
from rest_framework.exceptions import PermissionDenied, ValidationError

from core.models import UserActivityLog
from core.services.student_service import _generate_initial_login_password


def resolve_user_login_handle(user: Any, fallback_code: str = '') -> str:
    """Resolve the cleanest primary login identifier displayed on credential slips."""
    if not user:
        return (fallback_code or '').strip()

    phone_val = str(getattr(user, 'phone_number', '') or '').strip()
    email_val = str(getattr(user, 'email', '') or '').strip()
    upper_phone = phone_val.upper()

    if upper_phone.startswith(('STU-', 'STD-', 'EMP-', 'GRD-')):
        return phone_val
    if phone_val and not phone_val.startswith(('g_', 'stu_', 'grd_')):
        return phone_val
    return email_val or (fallback_code or '').strip() or phone_val


@transaction.atomic
def reset_user_account_password(
    target_user: Any,
    *,
    new_password: Optional[str] = None,
    auto_generate: bool = False,
    performed_by: Any = None,
    account_code: str = '',
    display_name: str = '',
    role_label: str = '',
    ip_address: str = '',
) -> Dict[str, Any]:
    """
    Sets or auto-generates a new password for `target_user`, re-activates the account,
    records an audit log entry, and returns a normalized credential slip payload.
    """
    if not target_user:
        raise ValidationError({'detail': 'No login user account is attached to this record.'})

    # Protect platform Super Admin accounts from mutation by non-superuser actors
    target_is_super = bool(
        getattr(target_user, 'is_superuser', False)
        or str(getattr(target_user, 'user_type', '') or '').upper() == 'SUPER_ADMIN'
    )
    actor_is_super = bool(
        performed_by
        and (
            getattr(performed_by, 'is_superuser', False)
            or str(getattr(performed_by, 'user_type', '') or '').upper() == 'SUPER_ADMIN'
        )
    )
    if target_is_super and performed_by and not actor_is_super:
        raise PermissionDenied('Only a Super Admin can reset another Super Admin account password.')

    raw_pwd = str(new_password or '').strip()
    if raw_pwd:
        if len(raw_pwd) < 8:
            raise ValidationError({'new_password': 'Password must be at least 8 characters long.'})
        final_password = raw_pwd
    elif auto_generate:
        final_password = _generate_initial_login_password(8)
    else:
        raise ValidationError({'new_password': 'Password must be at least 8 characters long.'})

    target_user.set_password(final_password)
    target_user.is_active = True
    update_fields = ['password', 'is_active']
    if hasattr(target_user, 'is_deactivated'):
        target_user.is_deactivated = False
        update_fields.append('is_deactivated')
    target_user.save(update_fields=update_fields)

    resolved_name = (
        display_name
        or getattr(target_user, 'name', '')
        or f"{getattr(target_user, 'first_name', '') or ''} {getattr(target_user, 'last_name', '') or ''}".strip()
        or getattr(target_user, 'email', '')
        or getattr(target_user, 'phone_number', '')
        or 'User'
    )
    resolved_code = (
        account_code
        or getattr(target_user, 'phone_number', '')
        or getattr(target_user, 'email', '')
        or str(getattr(target_user, 'id', ''))
    )
    login_id = resolve_user_login_handle(target_user, fallback_code=resolved_code)

    try:
        actor_label = getattr(performed_by, 'phone_number', None) or getattr(performed_by, 'email', None) or 'Administrator'
        UserActivityLog.objects.create(
            user=target_user,
            action='RESET_PASSWORD',
            details=f"Password reset by {actor_label} ({'auto-generated' if not raw_pwd else 'manual'}).",
            ip_address=ip_address or None,
        )
    except Exception:
        pass

    return {
        'success': True,
        'message': 'Password has been reset successfully.',
        'user_id': target_user.id,
        'name': resolved_name,
        'account_code': resolved_code,
        'login_id': login_id,
        'phone_number': getattr(target_user, 'phone_number', '') or '',
        'email': getattr(target_user, 'email', '') or '',
        'new_password': final_password,
        'role_label': role_label or getattr(target_user, 'user_type', '') or '',
    }
