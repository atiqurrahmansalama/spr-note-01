import sys
import threading
import uuid
from django.core.cache import cache
from django.utils import timezone
from django.db import close_old_connections
from core.authentication import FlexibleJWTAuthentication
from core.logging_formatters import set_request_context, clear_request_context


def get_client_ip(request):
    """Extracts client IP address handling proxies/load balancers."""
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0].strip()
    else:
        ip = request.META.get('REMOTE_ADDR')
    return ip


def detect_device_type(request):
    """
    Detects device type from custom header or User-Agent.
    Supported choices: 'android', 'ios', 'web'.
    """
    header_device = request.headers.get('X-Device-Type') or request.META.get('HTTP_X_DEVICE_TYPE')
    if header_device:
        dev_lower = header_device.lower().strip()
        if dev_lower in ['android', 'ios', 'web']:
            return dev_lower

    user_agent = request.META.get('HTTP_USER_AGENT', '').lower()
    if 'android' in user_agent:
        return 'android'
    elif any(k in user_agent for k in ['iphone', 'ipad', 'ipod', 'ios', 'darwin']):
        return 'ios'
    return 'web'


def detect_device_info(request):
    """Extracts human-readable device name & OS details from User-Agent or custom headers."""
    header_info = request.headers.get('X-Device-Info') or request.META.get('HTTP_X_DEVICE_INFO')
    if header_info and header_info.strip() and header_info != 'Unknown Device':
        return header_info[:255]

    ua = str(request.META.get('HTTP_USER_AGENT', '') or '').strip()
    if not ua:
        return 'Web Client'

    ua_lower = ua.lower()

    # Detect OS
    os_name = "Desktop"
    if "windows nt 10.0" in ua_lower or "windows nt 11.0" in ua_lower:
        os_name = "Windows 10/11"
    elif "windows" in ua_lower:
        os_name = "Windows PC"
    elif "macintosh" in ua_lower or "mac os x" in ua_lower:
        os_name = "macOS"
    elif "iphone" in ua_lower:
        os_name = "iPhone"
    elif "ipad" in ua_lower:
        os_name = "iPad"
    elif "android" in ua_lower:
        os_name = "Android Mobile"
    elif "linux" in ua_lower:
        os_name = "Linux PC"

    # Detect Browser
    browser_name = "Browser"
    if "edg" in ua_lower:
        browser_name = "Microsoft Edge"
    elif "chrome" in ua_lower and "chromium" not in ua_lower and "edg" not in ua_lower:
        browser_name = "Google Chrome"
    elif "firefox" in ua_lower:
        browser_name = "Mozilla Firefox"
    elif "safari" in ua_lower and "chrome" not in ua_lower:
        browser_name = "Apple Safari"
    elif "opera" in ua_lower or "opr" in ua_lower:
        browser_name = "Opera"

    return f"{browser_name} on {os_name}"


def _log_activity_async(user_id, action_name, endpoint, http_method, ip_address):
    """
    Asynchronously creates an ActivityLog entry in a background thread
    without slowing down API response execution.
    """
    try:
        close_old_connections()
        from core.models import ActivityLog, User
        from django.db import OperationalError
        import time
        user_obj = User.objects.filter(id=user_id).first() if user_id else None
        for attempt in range(3):
            try:
                ActivityLog.objects.create(
                    user=user_obj,
                    action_name=action_name[:100],
                    endpoint=endpoint[:255],
                    http_method=http_method[:10],
                    ip_address=ip_address
                )
                break
            except OperationalError as oe:
                if 'locked' in str(oe).lower() and attempt < 2:
                    time.sleep(0.05 * (attempt + 1))
                    continue
                break
    except Exception:
        pass
    finally:
        close_old_connections()


def _update_user_session_async(user_id, device_type, device_info, ip_address):
    """
    Asynchronously updates or creates UserSession in a background thread
    so API responses are never delayed by session tracking.
    """
    try:
        close_old_connections()
        from core.models import UserSession, User
        user = User.objects.filter(id=user_id).first()
        if not user:
            return
        now = timezone.now()
        session = UserSession.objects.filter(
            user=user,
            device_type=device_type,
            is_active=True
        ).order_by('-last_activity').first()

        if session:
            delta_sec = (now - session.last_activity).total_seconds()
            if delta_sec > 1800:  # 30 minutes of inactivity closes session
                session.is_active = False
                session.logout_at = session.last_activity
                session.save(update_fields=['is_active', 'logout_at'])

                UserSession.objects.create(
                    user=user,
                    device_type=device_type,
                    device_info=device_info,
                    ip_address=ip_address,
                    is_active=True
                )
            elif delta_sec > 120:  # Throttle updates to at most once per 2 minutes
                session.device_info = device_info
                session.ip_address = ip_address
                session.last_activity = now
                session.save(update_fields=['device_info', 'ip_address', 'last_activity'])
        else:
            UserSession.objects.create(
                user=user,
                device_type=device_type,
                device_info=device_info,
                ip_address=ip_address,
                is_active=True
            )
    except Exception:
        pass
    finally:
        close_old_connections()


def derive_action_name(request):
    """Generates human-readable action name from header or endpoint path."""
    header_action = request.headers.get('X-Action-Name') or request.META.get('HTTP_X_ACTION_NAME')
    if header_action:
        return header_action[:100]

    method = request.method.upper()
    path_clean = request.path.strip('/').replace('/', '_').replace('-', '_').upper()
    if not path_clean:
        path_clean = "ROOT"
    
    return f"{method}_{path_clean}"[:100]


class UserActivityMiddleware:
    """
    Middleware that intercepts authenticated requests to update UserSession last_active
    and total_duration_minutes, and asynchronously logs state-changing actions into ActivityLog.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # Skip middleware session writes for Django admin requests
        if request.path.startswith('/admin/'):
            return self.get_response(request)

        # Skip middleware session/activity background DB writes during automated tests
        # to prevent SQLite table locks and keep test runs deterministic.
        is_test_run = any(arg in sys.argv for arg in ("test", "test_coverage")) or "pytest" in (sys.argv[0] if sys.argv else "")

        # 1. Resolve user for JWT or Session authentication (reused by DRF to avoid duplicate User queries)
        user = getattr(request, 'user', None)
        if (not user or not user.is_authenticated) and 'HTTP_AUTHORIZATION' in request.META:
            try:
                auth_res = FlexibleJWTAuthentication().authenticate(request)
                request._cached_jwt_auth = (request.META.get('HTTP_AUTHORIZATION'), auth_res)
                if auth_res:
                    user = auth_res[0]
                    request.user = user
            except Exception:
                pass

        # 2. Asynchronously update active UserSession in background (throttled to 120s via cache
        # before spawning any thread/DB connection so Supavisor & Postgres logs are minimized)
        if not is_test_run and request.user and request.user.is_authenticated:
            polling_skip_paths = ('/health/', '/system/backup/status/', '/notifications/unread-summary/')
            if not any(sp in request.path for sp in polling_skip_paths):
                user_id = request.user.id
                dev_type = detect_device_type(request)
                throttle_key = f"user_sess_touch:{user_id}:{dev_type}"
                if not cache.get(throttle_key):
                    cache.set(throttle_key, 1, timeout=120)
                    dev_info = detect_device_info(request)
                    client_ip = get_client_ip(request)
                    threading.Thread(
                        target=_update_user_session_async,
                        args=(user_id, dev_type, dev_info, client_ip),
                        daemon=True
                    ).start()

        # 3. Asynchronously log state-changing HTTP methods (POST, PUT, DELETE, PATCH)
        if not is_test_run and request.method in ['POST', 'PUT', 'DELETE', 'PATCH']:
            # Ignore heartbeat pings, redundant status pings, token refresh, and backup polling
            bypass_paths = (
                '/auth/heartbeat',
                '/auth/token/refresh',
                '/activity/log-status',
                '/system/backup/status',
                '/notifications/unread-summary',
            )
            if not any(bp in request.path for bp in bypass_paths):
                user_id = request.user.id if (request.user and request.user.is_authenticated) else None
                action_name = derive_action_name(request)
                endpoint = request.path
                http_method = request.method
                ip_address = get_client_ip(request)

                threading.Thread(
                    target=_log_activity_async,
                    args=(user_id, action_name, endpoint, http_method, ip_address),
                    daemon=True
                ).start()

        response = self.get_response(request)
        return response


class RequestCorrelationMiddleware:
    """
    Enterprise Request Correlation & Observability Middleware.
    Assigns or preserves unique correlation Request ID (UUID v4) for every HTTP request,
    stores correlation telemetry in thread-local storage for structured logs,
    and attaches X-Request-ID to all HTTP response headers.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # 1. Extract or generate Correlation Request ID
        request_id = (
            request.headers.get('X-Request-ID')
            or request.META.get('HTTP_X_REQUEST_ID')
            or str(uuid.uuid4())
        )
        request.id = request_id

        # 2. Extract tenant and user telemetry
        tenant_id = request.headers.get('X-Tenant-ID') or request.META.get('HTTP_X_TENANT_ID')
        if not tenant_id and getattr(request, 'user', None) and request.user.is_authenticated:
            tenant_id = str(getattr(request.user, 'institution_id', '') or '')
        
        user_identifier = "Anonymous"
        if getattr(request, 'user', None) and request.user.is_authenticated:
            user_identifier = getattr(request.user, 'phone_number', None) or getattr(request.user, 'email', None) or str(request.user.id)

        ip_address = get_client_ip(request)
        set_request_context(
            request_id=request_id,
            tenant_id=str(tenant_id or "-"),
            user_id=user_identifier,
            endpoint=request.path,
            method=request.method,
            ip_address=ip_address
        )

        try:
            response = self.get_response(request)
        finally:
            clear_request_context()

        # 3. Attach X-Request-ID header to response
        if response is not None:
            response['X-Request-ID'] = request_id

        return response

