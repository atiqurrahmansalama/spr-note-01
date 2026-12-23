"""
Notification Template Localization Resolver (Single Source of Truth)
====================================================================
Centralized resolver for multi-language notification templates (en, bn, ar, ur).
Guarantees identical fallback behavior across dispatch, preview, and self-test.
"""

from typing import Any, Dict, List

SUPPORTED_TEMPLATE_LOCALES = ("en", "bn", "ar", "ur")


def normalize_template_locale(language: Any, default: str = "en") -> str:
    """Normalizes arbitrary locale tags (e.g. 'bn-BD', 'AR') into a supported code."""
    if not language:
        return default
    raw = str(language).strip().lower().split("-")[0].split("_")[0]
    return raw if raw in SUPPORTED_TEMPLATE_LOCALES else default


def _first_non_empty(mapping: Dict[str, Any]) -> str:
    if not isinstance(mapping, dict):
        return ""
    for code in SUPPORTED_TEMPLATE_LOCALES:
        val = mapping.get(code)
        if isinstance(val, str) and val.strip():
            return val.strip()
    for val in mapping.values():
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


def get_template_available_locales(template: Any) -> List[str]:
    """Returns ordered list of locale codes that have authored body content."""
    if not template:
        return []
    body_map = getattr(template, "body_i18n", None) or {}
    available: List[str] = []
    if isinstance(body_map, dict):
        for code in SUPPORTED_TEMPLATE_LOCALES:
            val = body_map.get(code)
            if isinstance(val, str) and val.strip():
                available.append(code)
    if not available and getattr(template, "body", ""):
        available.append("en")
    return available


def resolve_template_localized_content(
    template: Any,
    language: str = "en",
) -> Dict[str, Any]:
    """
    Resolves localized template fields with deterministic fallback chaining:
      requested locale -> English ('en') -> legacy master field -> first non-empty locale.
    """
    lang = normalize_template_locale(language)
    if not template:
        return {
            "language": lang,
            "name": "",
            "subject": "",
            "body": "",
            "channel_overrides": {},
            "available_locales": [],
        }

    name_i18n = getattr(template, "name_i18n", None) or {}
    subject_i18n = getattr(template, "subject_i18n", None) or {}
    body_i18n = getattr(template, "body_i18n", None) or {}
    overrides_i18n = getattr(template, "channel_overrides_i18n", None) or {}

    def pick_text(i18n_map: Dict[str, Any], legacy_val: str) -> str:
        if isinstance(i18n_map, dict):
            req = i18n_map.get(lang)
            if isinstance(req, str) and req.strip():
                return req
            en_val = i18n_map.get("en")
            if isinstance(en_val, str) and en_val.strip():
                return en_val
        if isinstance(legacy_val, str) and legacy_val.strip():
            return legacy_val
        return _first_non_empty(i18n_map)

    effective_overrides: Dict[str, str] = {}
    base_overrides = getattr(template, "channel_overrides", None)
    if isinstance(base_overrides, dict):
        for k, v in base_overrides.items():
            if isinstance(v, str) and v.strip():
                effective_overrides[str(k)] = v

    if isinstance(overrides_i18n, dict):
        en_overrides = overrides_i18n.get("en")
        if isinstance(en_overrides, dict):
            for k, v in en_overrides.items():
                if isinstance(v, str) and v.strip():
                    effective_overrides[str(k)] = v
        lang_overrides = overrides_i18n.get(lang)
        if isinstance(lang_overrides, dict):
            for k, v in lang_overrides.items():
                if isinstance(v, str) and v.strip():
                    effective_overrides[str(k)] = v

    return {
        "language": lang,
        "name": pick_text(name_i18n, getattr(template, "name", "")),
        "subject": pick_text(subject_i18n, getattr(template, "subject", "")),
        "body": pick_text(body_i18n, getattr(template, "body", "")),
        "channel_overrides": effective_overrides,
        "available_locales": get_template_available_locales(template),
    }
