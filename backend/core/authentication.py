from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, AuthenticationFailed
from drf_spectacular.extensions import OpenApiAuthenticationExtension


DEMO_ALLOWED_WRITE_PATH_PREFIXES = (
    '/api/v1/auth/logout/',
    '/api/v1/auth/token/refresh/',
    '/api/v1/auth/heartbeat/',
    '/auth/heartbeat/',
    '/api/v1/auth/demo-login/',
    '/api/v1/invites/claim/',
)


def enforce_demo_sandbox_guard(request, user):
    """
    Global defense-in-depth read-only guard for Demo / Guest Sandbox sessions.
    Allows safe read methods (GET, HEAD, OPTIONS) and auth lifecycle routes only;
    blocks every mutating API request with HTTP 403 DEMO_READ_ONLY.
    """
    if not user or not getattr(user, 'is_authenticated', False):
        return
    if not getattr(user, 'is_demo_readonly', False):
        return
    if request.method in SAFE_METHODS:
        return

    req_path = (getattr(request, 'path', '') or '').lower()
    if any(req_path.startswith(prefix) for prefix in DEMO_ALLOWED_WRITE_PATH_PREFIXES):
        return

    raise PermissionDenied({
        'detail': 'Demo sandbox mode is read-only. Modifications are disabled.',
        'code': 'DEMO_READ_ONLY',
    })


class FlexibleJWTAuthentication(JWTAuthentication):
    """
    Custom JWT Authentication that falls back gracefully to Anonymous User
    instead of raising a 401 error when an expired or invalid token is passed
    on public endpoints, while enforcing global Demo Sandbox read-only rules.
    """
    def authenticate(self, request):
        auth_header = request.META.get('HTTP_AUTHORIZATION') if hasattr(request, 'META') else None
        cached_tuple = getattr(request, '_cached_jwt_auth', None)
        if cached_tuple is not None and cached_tuple[0] == auth_header:
            auth_result = cached_tuple[1]
            if auth_result is not None:
                user, _ = auth_result
                enforce_demo_sandbox_guard(request, user)
            return auth_result

        try:
            auth_result = super().authenticate(request)
        except (InvalidToken, AuthenticationFailed):
            return None

        if auth_result is not None:
            user, _ = auth_result
            enforce_demo_sandbox_guard(request, user)
        return auth_result


class SandboxAwareSessionAuthentication(SessionAuthentication):
    """SessionAuthentication wrapper enforcing the same Demo Sandbox read-only guard."""
    def authenticate(self, request):
        auth_result = super().authenticate(request)
        if auth_result is not None:
            user, _ = auth_result
            enforce_demo_sandbox_guard(request, user)
        return auth_result


class FlexibleJWTAuthenticationScheme(OpenApiAuthenticationExtension):
    target_class = 'core.authentication.FlexibleJWTAuthentication'
    name = 'jwtAuth'

    def get_security_definition(self, auto_schema):
        return {
            'type': 'http',
            'scheme': 'bearer',
            'bearerFormat': 'JWT',
        }

