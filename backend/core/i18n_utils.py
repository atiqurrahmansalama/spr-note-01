"""
Shared multi-language (en, bn, ar, ur) field synchronization helpers for models and serializers.
"""
import json

PREFERRED_LANG_ORDER = ('en', 'bn', 'ar', 'ur')


def extract_primary_i18n_text(raw_dict, preferred_keys=PREFERRED_LANG_ORDER):
    """Returns the best non-empty scalar string from a localized dictionary."""
    if not isinstance(raw_dict, dict):
        return ''
    for lang in preferred_keys:
        val = raw_dict.get(lang)
        if isinstance(val, str) and val.strip():
            return val.strip()
    for val in raw_dict.values():
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ''


def _coerce_i18n_dict(raw_val):
    if isinstance(raw_val, dict):
        return raw_val
    if isinstance(raw_val, str):
        trimmed = raw_val.strip()
        if trimmed.startswith('{') and trimmed.endswith('}'):
            try:
                parsed = json.loads(trimmed)
                if isinstance(parsed, dict):
                    return parsed
            except Exception:
                return None
    return None


def clean_i18n_dict(raw_dict):
    """Normalizes a localized dict by stripping values and dropping non-string entries."""
    parsed = _coerce_i18n_dict(raw_dict)
    if not isinstance(parsed, dict):
        return {}
    cleaned = {}
    for k, v in parsed.items():
        if isinstance(v, str):
            stripped = v.strip()
            if stripped:
                cleaned[str(k).strip().lower()] = stripped
    return cleaned


def _apply_scalar_limits(text_str: str, max_length: int | None, empty_scalar: str | None):
    if not text_str and empty_scalar is not None:
        return empty_scalar
    if max_length and len(text_str) > max_length:
        return text_str[:max_length]
    return text_str


def sync_model_i18n_pair(
    instance,
    text_field: str,
    i18n_field: str,
    secondary_text_field: str | None = None,
    max_length: int | None = None,
    empty_scalar: str | None = None,
):
    """
    Synchronizes a model's scalar string field and its companion JSONField (`*_i18n`) before save().
    """
    raw_dict = getattr(instance, i18n_field, None)
    raw_text = getattr(instance, text_field, None)
    text_str = str(raw_text).strip() if isinstance(raw_text, str) else ''

    cleaned = clean_i18n_dict(raw_dict)
    if cleaned:
        if not text_str or text_str == empty_scalar:
            text_str = extract_primary_i18n_text(cleaned)
        elif 'en' not in cleaned:
            cleaned['en'] = text_str
        setattr(instance, text_field, _apply_scalar_limits(text_str, max_length, empty_scalar))
        setattr(instance, i18n_field, cleaned)
        if secondary_text_field and not getattr(instance, secondary_text_field, None) and cleaned.get('bn'):
            setattr(instance, secondary_text_field, cleaned['bn'])
        return

    if text_str and text_str != empty_scalar:
        setattr(instance, text_field, _apply_scalar_limits(text_str, max_length, empty_scalar))
        if not cleaned:
            setattr(instance, i18n_field, {'en': text_str})
    else:
        if empty_scalar is not None:
            setattr(instance, text_field, empty_scalar)
        if not isinstance(raw_dict, dict):
            setattr(instance, i18n_field, {})


def normalize_serializer_i18n_pair(
    mutable_data: dict,
    text_key: str,
    i18n_key: str,
    secondary_key: str | None = None,
    max_length: int | None = None,
    empty_scalar: str | None = None,
):
    """
    Accepts either a scalar string or localized dict (`{en, bn, ar, ur}`) for `text_key` and/or `i18n_key`,
    synchronizing both fields inside serializer `to_internal_value()`.
    """
    raw_text_val = mutable_data.get(text_key)
    raw_i18n_val = mutable_data.get(i18n_key)

    parsed_text_dict = _coerce_i18n_dict(raw_text_val)
    if parsed_text_dict is not None:
        cleaned = clean_i18n_dict(parsed_text_dict)
        mutable_data[i18n_key] = cleaned
        mutable_data[text_key] = _apply_scalar_limits(extract_primary_i18n_text(cleaned), max_length, empty_scalar)
        if secondary_key and not mutable_data.get(secondary_key) and cleaned.get('bn'):
            mutable_data[secondary_key] = cleaned['bn']
        return

    parsed_i18n_dict = _coerce_i18n_dict(raw_i18n_val)
    if parsed_i18n_dict is not None:
        cleaned = clean_i18n_dict(parsed_i18n_dict)
        if (raw_text_val is None or str(raw_text_val).strip() == '') and cleaned:
            mutable_data[text_key] = _apply_scalar_limits(extract_primary_i18n_text(cleaned), max_length, empty_scalar)
        elif isinstance(raw_text_val, str) and raw_text_val.strip():
            trimmed_scalar = raw_text_val.strip()
            if 'en' not in cleaned:
                cleaned['en'] = trimmed_scalar
            mutable_data[text_key] = _apply_scalar_limits(trimmed_scalar, max_length, empty_scalar)
        elif empty_scalar is not None and not cleaned:
            mutable_data[text_key] = empty_scalar
        mutable_data[i18n_key] = cleaned
        if secondary_key and not mutable_data.get(secondary_key) and cleaned.get('bn'):
            mutable_data[secondary_key] = cleaned['bn']
        return

    if isinstance(raw_text_val, str) and raw_text_val.strip():
        trimmed_scalar = raw_text_val.strip()
        mutable_data[text_key] = _apply_scalar_limits(trimmed_scalar, max_length, empty_scalar)
        if i18n_key not in mutable_data or mutable_data[i18n_key] in (None, ''):
            mutable_data[i18n_key] = {'en': trimmed_scalar}
    elif empty_scalar is not None and text_key in mutable_data and (raw_text_val is None or str(raw_text_val).strip() == ''):
        mutable_data[text_key] = empty_scalar
