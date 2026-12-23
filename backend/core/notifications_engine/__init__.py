"""
Modular Notification Engine Package
===================================
Provides DocLab-compatible template merging, ERP context building,
and system notification template catalogs.
"""

from .merge_engine import (
    render_template_text,
    build_lookup_context,
    build_branded_email_html,
    to_bengali_digits,
    to_arabic_digits,
)
from .context_builder import (
    get_student_guardian_info,
    build_erp_notification_context,
    build_sample_context_for_scope,
)
from .catalog import (
    DEFAULT_SYSTEM_TEMPLATES,
    NOTIFICATION_KEY_CATALOG,
)
from .localization import (
    SUPPORTED_TEMPLATE_LOCALES,
    normalize_template_locale,
    get_template_available_locales,
    resolve_template_localized_content,
)

__all__ = [
    "render_template_text",
    "build_lookup_context",
    "build_branded_email_html",
    "to_bengali_digits",
    "to_arabic_digits",
    "get_student_guardian_info",
    "build_erp_notification_context",
    "build_sample_context_for_scope",
    "DEFAULT_SYSTEM_TEMPLATES",
    "NOTIFICATION_KEY_CATALOG",
    "SUPPORTED_TEMPLATE_LOCALES",
    "normalize_template_locale",
    "get_template_available_locales",
    "resolve_template_localized_content",
]
