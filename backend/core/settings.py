import os
import sys
import importlib
import importlib.util
import dj_database_url
from pathlib import Path
from datetime import timedelta
from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from root .env.local (managed by `neon deploy`) and backend/.env
# Real OS environment variables retain highest precedence (override=False).
load_dotenv(BASE_DIR.parent / ".env.local")
load_dotenv(BASE_DIR / ".env")

# Logs Directory Creation
LOGS_DIR = BASE_DIR / "logs"
LOGS_DIR.mkdir(parents=True, exist_ok=True)


# Security Headers & Env Configuration
SECRET_KEY = os.getenv("SECRET_KEY", os.getenv("DJANGO_SECRET_KEY", "insecure-dev-key-change-in-production-min-50-characters-long"))
DEBUG = os.getenv("DEBUG", os.getenv("DJANGO_DEBUG", "False")).lower() in ("true", "1", "t")

# Dynamic Allowed Hosts (Safe environment extraction)
_raw_allowed_hosts = os.getenv("ALLOWED_HOSTS", "*")
if _raw_allowed_hosts.strip() == "*":
    ALLOWED_HOSTS = ["*"]
else:
    ALLOWED_HOSTS = [h.strip() for h in _raw_allowed_hosts.split(",") if h.strip()]

for default_host in ["localhost", "127.0.0.1", "[::1]", ".vercel.app", ".pages.dev", ".onrender.com", "spr-note-01.pages.dev", "spr-note-01.onrender.com"]:
    if default_host not in ALLOWED_HOSTS and "*" not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(default_host)

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
AUTH_USER_MODEL = "core.User"

INSTALLED_APPS = []

# Optional ASGI Daphne & Channels (if installed in environment)
if importlib.util.find_spec("daphne") is not None:
    INSTALLED_APPS.append("daphne")

if importlib.util.find_spec("channels") is not None:
    INSTALLED_APPS.append("channels")

INSTALLED_APPS += [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    # Third-party packages
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "drf_spectacular",
    "storages",

    # Internal apps
    "core",
    "apps.our_little_universe",
]

MIDDLEWARE = [
    "core.middleware.RequestCorrelationMiddleware",  # Correlation ID (Must be 1st)
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",  # Static files (must be 2nd)
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "core.middleware.UserActivityMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

ROOT_URLCONF = "urls"
WSGI_APPLICATION = "core.wsgi.application"
ASGI_APPLICATION = "core.asgi.application"



# Database Configuration
# Primary: PostgreSQL (via DATABASE_URL or individual POSTGRES_* environment variables)
# Fallback: Local Developer SQLite only if USE_SQLITE=True is explicitly specified

USE_SQLITE = os.getenv("USE_SQLITE", "False").lower() in ("true", "1", "t")
_is_migration_cmd = any(
    cmd in sys.argv for cmd in ("migrate", "makemigrations", "showmigrations", "sqlmigrate")
)
_pooled_database_url = os.getenv("DATABASE_URL")
_unpooled_database_url = os.getenv("DATABASE_URL_UNPOOLED")
# Neon Postgres best practice: Direct (unpooled) connection for migrations/DDL, pooled (-pooler) for runtime traffic.
DATABASE_URL = (_unpooled_database_url or _pooled_database_url) if _is_migration_cmd else _pooled_database_url

# Auto-heal Supabase connection string: enforce port 6543 (Transaction Mode) for runtime traffic only.
# Keep port 5432 (Session Mode) for migrations/DDL because Transaction Mode does not support advisory locks/DDL reliably.
if DATABASE_URL and "pooler.supabase.com" in DATABASE_URL and not _is_migration_cmd:
    if ":5432" in DATABASE_URL:
        DATABASE_URL = DATABASE_URL.replace(":5432", ":6543")

_default_ssl = "True" if (DATABASE_URL and ("neon.tech" in DATABASE_URL or "sslmode=require" in DATABASE_URL)) else "False"
DB_SSL_REQUIRE = os.getenv("DB_SSL_REQUIRE", _default_ssl).lower() in ("true", "1", "t")
# Connection pooler optimization (Neon -pooler / Supavisor / PgBouncer):
is_pooler = bool(DATABASE_URL and ("pooler" in DATABASE_URL or ":6543" in DATABASE_URL))
# Transaction poolers require conn_max_age=0 so connections release back to pool instantly
default_conn_max_age = "0" if is_pooler else "600"
DB_CONN_MAX_AGE = int(os.getenv("DB_CONN_MAX_AGE", default_conn_max_age))

if DATABASE_URL and not USE_SQLITE:
    DATABASES = {
        "default": dj_database_url.parse(
            DATABASE_URL,
            conn_max_age=DB_CONN_MAX_AGE,
            conn_health_checks=True,
            ssl_require=DB_SSL_REQUIRE,
        )
    }
    if is_pooler:
        DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
            "OPTIONS": {
                "timeout": 60,
                "transaction_mode": "IMMEDIATE",
            },
        }
    }

# Dedicated Isolated Database for Our Little Universe (`modules.our_little_universe`)
UNIVERSE_USE_SQLITE = os.getenv("UNIVERSE_USE_SQLITE", os.getenv("USE_SQLITE", "False")).lower() in ("true", "1", "t")
UNIVERSE_DATABASE_URL = os.getenv("UNIVERSE_DATABASE_URL", "").strip()
if UNIVERSE_DATABASE_URL and "pooler.supabase.com" in UNIVERSE_DATABASE_URL and not _is_migration_cmd and ":5432" in UNIVERSE_DATABASE_URL:
    UNIVERSE_DATABASE_URL = UNIVERSE_DATABASE_URL.replace(":5432", ":6543")

_effective_universe_pg_url = UNIVERSE_DATABASE_URL or (DATABASE_URL if not UNIVERSE_USE_SQLITE else "")
if _effective_universe_pg_url and not UNIVERSE_USE_SQLITE:
    _universe_is_pooler = "pooler" in _effective_universe_pg_url or ":6543" in _effective_universe_pg_url
    DATABASES["universe"] = dj_database_url.parse(
        _effective_universe_pg_url,
        conn_max_age=0 if _universe_is_pooler else DB_CONN_MAX_AGE,
        conn_health_checks=True,
        ssl_require=DB_SSL_REQUIRE,
    )
    if _universe_is_pooler:
        DATABASES["universe"]["DISABLE_SERVER_SIDE_CURSORS"] = True
else:
    DATABASES["universe"] = {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "universe_db.sqlite3",
        "OPTIONS": {
            "timeout": 60,
            "transaction_mode": "IMMEDIATE",
        },
    }

DATABASE_ROUTERS = [
    "apps.our_little_universe.core.db_router.UniverseDatabaseRouter",
]


# REST Framework Configurations
REST_FRAMEWORK = {
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "core.authentication.FlexibleJWTAuthentication",
        "core.authentication.SandboxAwareSessionAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.AllowAny",
    ),
    "EXCEPTION_HANDLER": "core.exceptions.custom_exception_handler",
    "DEFAULT_THROTTLING_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLING_RATES": {
        "anon": "10/minute",
        "user": "200/minute",
        "sms_scope": "3/minute",
    }
}

# OpenAPI / Swagger Settings (drf-spectacular)
SPECTACULAR_SETTINGS = {
    'TITLE': 'TaleemOS ERP & LMS API',
    'DESCRIPTION': 'Comprehensive REST API documentation for Web, Android, and iOS clients.',
    'VERSION': '1.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
    'SWAGGER_UI_SETTINGS': {
        'deepLinking': True,
        'persistAuthorization': True,
        'displayOperationId': True,
    },
    'COMPONENT_SPLIT_PATCH': True,
    'COMPONENT_SPLIT_REQUEST': True,
}

# SimpleJWT Settings (Hardened Lifetimes & Multi-Tab Resilient Session)
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(days=int(os.getenv("JWT_ACCESS_TOKEN_LIFETIME_DAYS", "1"))),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=int(os.getenv("JWT_REFRESH_TOKEN_LIFETIME_DAYS", "30"))),
    'ROTATE_REFRESH_TOKENS': False,
    'BLACKLIST_AFTER_ROTATION': False,
    'UPDATE_LAST_LOGIN': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
}

# Static & Media files
STATIC_URL = '/static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles_build', 'static')
STATICFILES_STORAGE = "whitenoise.storage.CompressedStaticFilesStorage"
WHITENOISE_MANIFEST_STRICT = False

MEDIA_URL = '/media/'
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')

# Production Cloud Object Storage (Neon Object Storage / AWS S3 / Cloudflare R2)
_s3_endpoint = os.getenv("AWS_S3_ENDPOINT_URL") or os.getenv("AWS_ENDPOINT_URL_S3")
_s3_access_key = os.getenv("AWS_ACCESS_KEY_ID", "")
_s3_secret_key = os.getenv("AWS_SECRET_ACCESS_KEY", "")
_use_s3_env = os.getenv("USE_S3")
if _use_s3_env is not None:
    USE_S3 = _use_s3_env.lower() in ("true", "1", "t")
else:
    USE_S3 = bool(_s3_endpoint and _s3_access_key and _s3_secret_key)

if USE_S3:
    AWS_ACCESS_KEY_ID = _s3_access_key
    AWS_SECRET_ACCESS_KEY = _s3_secret_key
    AWS_STORAGE_BUCKET_NAME = os.getenv("AWS_STORAGE_BUCKET_NAME") or "uploads"
    AWS_S3_ENDPOINT_URL = _s3_endpoint
    AWS_S3_REGION_NAME = os.getenv("AWS_S3_REGION_NAME") or os.getenv("AWS_REGION") or "auto"
    AWS_S3_CUSTOM_DOMAIN = os.getenv("AWS_S3_CUSTOM_DOMAIN", None)
    # Neon Object Storage requires path-style addressing + SigV4 signing
    AWS_S3_ADDRESSING_STYLE = os.getenv("AWS_S3_ADDRESSING_STYLE", "path")
    AWS_S3_SIGNATURE_VERSION = os.getenv("AWS_S3_SIGNATURE_VERSION", "s3v4")
    AWS_DEFAULT_ACL = None
    AWS_S3_FILE_OVERWRITE = False
    STORAGES = {
        "default": {
            "BACKEND": "storages.backends.s3boto3.S3Boto3Storage",
        },
        "staticfiles": {
            "BACKEND": "whitenoise.storage.CompressedStaticFilesStorage",
        },
    }
else:
    STORAGES = {
        "default": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
        },
        "staticfiles": {
            "BACKEND": "whitenoise.storage.CompressedStaticFilesStorage",
        },
    }

# Celery & Asynchronous Background Task Queue
CELERY_BROKER_URL = os.getenv("CELERY_BROKER_URL", os.getenv("REDIS_URL", "redis://localhost:6379/0"))
CELERY_RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND", os.getenv("REDIS_URL", "redis://localhost:6379/0"))
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_TIMEZONE = 'Asia/Dhaka'
TIME_ZONE = os.getenv("TIME_ZONE", "Asia/Dhaka")
USE_TZ = True
# When CELERY_ALWAYS_EAGER is True (or in local dev/tests without Redis), tasks run synchronously in-process
CELERY_TASK_ALWAYS_EAGER = os.getenv("CELERY_ALWAYS_EAGER", "False").lower() in ("true", "1", "t") or DEBUG

# Redis & In-Memory High Performance Caching Layer
REDIS_URL = os.getenv("REDIS_URL", os.getenv("CACHE_URL", ""))
if REDIS_URL:
    CACHES = {
        "default": {
            "BACKEND": "django_redis.cache.RedisCache",
            "LOCATION": REDIS_URL,
            "OPTIONS": {
                "CLIENT_CLASS": "django_redis.client.DefaultClient",
                "IGNORE_EXCEPTIONS": True,
            },
            "KEY_PREFIX": "spr_note",
            "TIMEOUT": 300,
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "spr_note_local_cache",
            "TIMEOUT": 300,
        }
    }

# Django Channels Real-Time WebSocket Layer
if "channels" in INSTALLED_APPS:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer" if (REDIS_URL and not DEBUG) else "channels.layers.InMemoryChannelLayer",
            "CONFIG": {
                "hosts": [REDIS_URL] if (REDIS_URL and not DEBUG) else [],
            },
        },
    }

# Sentry & System APM Observability (Production Ready)
SENTRY_DSN = os.getenv("SENTRY_DSN", "")
if SENTRY_DSN and not DEBUG and importlib.util.find_spec("sentry_sdk") is not None:
    try:
        sentry_sdk = importlib.import_module("sentry_sdk")
        django_integ = importlib.import_module("sentry_sdk.integrations.django").DjangoIntegration
        celery_integ = importlib.import_module("sentry_sdk.integrations.celery").CeleryIntegration
        redis_integ = importlib.import_module("sentry_sdk.integrations.redis").RedisIntegration

        sentry_sdk.init(
            dsn=SENTRY_DSN,
            integrations=[
                django_integ(),
                celery_integ(),
                redis_integ(),
            ],
            traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0.2")),
            send_default_pii=False,
            environment=os.getenv("ENVIRONMENT", "production"),
        )
    except Exception as _sentry_err:
        pass

# CORS Configuration
from corsheaders.defaults import default_headers

CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = list(default_headers) + [
    'cache-control',
    'pragma',
    'x-tenant-id',
    'x-device-id',
    'x-app-version',
    'x-csrftoken',
    'x-idempotency-key',
]

# Allow global flag override from environment (default False for strict production security)
CORS_ALLOW_ALL_ORIGINS = os.getenv("CORS_ALLOW_ALL_ORIGINS", "False").lower() in ("true", "1", "t")

# Explicit base origins
_default_cors_origins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:5175",
    "http://127.0.0.1:3000",
    "https://spr-note-01.pages.dev",
    "https://spr-note.vercel.app",
]

_raw_cors_env = os.getenv("CORS_ALLOWED_ORIGINS", "")
if _raw_cors_env:
    for origin in _raw_cors_env.split(","):
        clean_origin = origin.strip().rstrip("/")
        if clean_origin and clean_origin not in _default_cors_origins:
            _default_cors_origins.append(clean_origin)

CORS_ALLOWED_ORIGINS = _default_cors_origins

# Dynamic Regexes for preview deployments and local dev servers (any port)
CORS_ALLOWED_ORIGIN_REGEXES = [
    r"^https:\/\/.*\.pages\.dev$",
    r"^https:\/\/.*\.vercel\.app$",
    r"^https:\/\/.*\.onrender\.com$",
    r"^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$",
]

# CSRF Trusted Origins for HTTPS form submissions
CSRF_TRUSTED_ORIGINS = [
    "https://*.pages.dev",
    "https://*.vercel.app",
    "https://*.onrender.com",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:5175",
    "http://127.0.0.1:3000",
]


SECURE_CROSS_ORIGIN_OPENER_POLICY = 'same-origin-allow-popups'


# Baseline & Production Security Headers
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"

_is_test_run = any(arg in sys.argv for arg in ("test", "test_coverage")) or "pytest" in (sys.argv[0] if sys.argv else "")

if not DEBUG and not _is_test_run:
    SECURE_SSL_REDIRECT = os.getenv("SECURE_SSL_REDIRECT", "True").lower() in ("true", "1", "t")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    CSRF_COOKIE_SAMESITE = 'Lax'
    SECURE_HSTS_SECONDS = int(os.getenv("SECURE_HSTS_SECONDS", "31536000"))
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
elif _is_test_run:
    SECURE_SSL_REDIRECT = False
    SESSION_COOKIE_SECURE = False
    CSRF_COOKIE_SECURE = False

# Logging & Observability
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "correlation": {
            "()": "core.logging_formatters.CorrelationLogFilter",
        },
    },
    "formatters": {
        "verbose": {
            "format": "[{asctime}] [{levelname}] [req:{request_id}] [tenant:{tenant_id}] [{name}:{lineno}] - {message}",
            "style": "{",
        },
        "json": {
            "()": "core.logging_formatters.StructuredJsonLogFormatter",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "json" if os.getenv("STRUCTURED_LOGGING", "False").lower() in ("true", "1") or not DEBUG else "verbose",
            "filters": ["correlation"],
        },
    },
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": "INFO",
        },
        "django.request": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "core": {
            "handlers": ["console"],
            "level": "DEBUG",
            "propagate": False,
        },
    },
}

# SMTP Email & IAM System Configuration (Gmail SMTP Active)
EMAIL_BACKEND = os.getenv("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend" if DEBUG else "django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST = os.getenv("EMAIL_HOST", "smtp.gmail.com")
EMAIL_PORT = int(os.getenv("EMAIL_PORT", 587))
EMAIL_USE_TLS = os.getenv("EMAIL_USE_TLS", "True").lower() == "true"
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", f"TaleemOS ERP & LMS <{EMAIL_HOST_USER or 'noreply@taleemos.com'}>")

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5174").rstrip("/")
GOOGLE_OAUTH_CLIENT_ID = os.getenv("GOOGLE_OAUTH_CLIENT_ID", os.getenv("VITE_GOOGLE_CLIENT_ID", "")).strip()
GOOGLE_OAUTH_CLIENT_SECRET = os.getenv("GOOGLE_OAUTH_CLIENT_SECRET", "").strip()

# Reverse proxy SSL termination settings for Render / Vercel
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
USE_X_FORWARDED_HOST = True
USE_X_FORWARDED_PORT = True