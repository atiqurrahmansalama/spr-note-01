"""
DocLab-Parity Template Merge & HTML Email Engine
================================================
Supports {single_brace} and {{double_brace}} tokens, dot-notation paths,
key synonyms, formatting filters, conditional blocks ({{#if ...}}),
and responsive branded HTML email rendering.
"""

import html
import re
from datetime import datetime, date
from django.utils import timezone

BENGALI_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
ARABIC_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")

SYNONYM_MAP = {
    "studentname": ["student_name", "student-name", "name_en", "name"],
    "studentid": ["student_id", "uniq_id", "id_card", "student_id_card_number"],
    "rollnumber": ["roll_number", "roll", "roll_no"],
    "classname": ["class_name", "class", "student_class"],
    "sectionname": ["section_name", "section"],
    "departmentname": ["department_name", "dept", "department"],
    "guardianname": ["guardian_name", "father_name", "primary_guardian_name"],
    "guardianphone": ["guardian_phone", "primary_guardian_phone", "father_phone"],
    "fathername": ["father_name", "guardian_name"],
    "institutionname": ["institution_name", "institution", "school_name", "academy_name"],
    "staffname": ["staff_name", "teacher_name", "mention-teacher-name"],
    "dueamount": ["due_amount", "balance_due"],
    "feeamount": ["fee_amount", "total_amount", "amount"],
    "paidamount": ["paid_amount"],
    "totalmis": ["total-mis", "total_mistake", "mistakes"],
    "totalstuck": ["total-stuck", "total_stuck", "stucks"],
    "totalpage": ["total_page", "pages"],
    "juznumber": ["juz-number", "juz_number", "current_juz"],
    "sessionname": ["session", "session_name"],
}


def to_bengali_digits(val):
    return str(val).translate(BENGALI_DIGITS)


def to_arabic_digits(val):
    return str(val).translate(ARABIC_DIGITS)


def _normalize_key(key: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(key or "").lower())


def build_lookup_context(data: dict) -> dict:
    """
    Flattens nested dicts and generates snake_case, hyphen-case, dot-notation,
    and stripped lowercase aliases mirroring DocLab's ErpDataProvider.
    """
    lookup = {}
    if not isinstance(data, dict):
        return lookup

    def insert_variants(prefix: str, value):
        if value is None:
            return
        raw = str(prefix).strip()
        lower = raw.lower()
        norm = _normalize_key(raw)
        lookup[raw] = value
        lookup[lower] = value
        if norm:
            lookup[norm] = value

    def traverse(obj: dict, path: str = ""):
        for k, v in obj.items():
            full_path = f"{path}.{k}" if path else str(k)
            under_path = f"{path}_{k}" if path else str(k)
            insert_variants(full_path, v)
            insert_variants(under_path, v)
            insert_variants(str(k), v)
            if isinstance(v, dict):
                traverse(v, full_path)

    traverse(data)
    return lookup


def _resolve_value(key: str, context: dict, lookup: dict):
    clean = str(key or "").strip()
    if not clean:
        return None
    if clean in context and context[clean] is not None:
        return context[clean]
    lower = clean.lower()
    if lower in lookup and lookup[lower] is not None:
        return lookup[lower]
    norm = _normalize_key(clean)
    if norm in lookup and lookup[norm] is not None:
        return lookup[norm]

    # Try synonym expansion
    for alias_key in SYNONYM_MAP.get(norm, []):
        a_norm = _normalize_key(alias_key)
        if alias_key in lookup and lookup[alias_key] is not None:
            return lookup[alias_key]
        if a_norm in lookup and lookup[a_norm] is not None:
            return lookup[a_norm]
    return None


def _apply_filters(val, filter_specs: list[str]) -> str:
    result = "" if val is None else str(val)
    for spec in filter_specs:
        raw_spec = spec.strip()
        if not raw_spec:
            continue
        if ":" in raw_spec:
            fname, farg = raw_spec.split(":", 1)
            fname = fname.strip().lower()
            farg = farg.strip().strip('"').strip("'")
        else:
            fname, farg = raw_spec.lower(), ""

        if fname == "default":
            if not result.strip():
                result = farg
        elif fname == "upper":
            result = result.upper()
        elif fname == "lower":
            result = result.lower()
        elif fname == "capitalize":
            result = result.title()
        elif fname in ("bengali_digits", "bn_digits"):
            result = to_bengali_digits(result)
        elif fname in ("arabic_digits", "ar_digits"):
            result = to_arabic_digits(result)
        elif fname == "currency":
            try:
                num = float(str(result).replace(",", ""))
                prefix = farg + " " if farg else ""
                result = f"{prefix}{num:,.2f}".rstrip("0").rstrip(".")
            except Exception:
                pass
        elif fname == "date":
            try:
                dt = datetime.fromisoformat(str(result).replace("Z", "+00:00"))
                result = dt.strftime(farg or "%d %b %Y")
            except Exception:
                pass
    return result


def _eval_condition(expr: str, context: dict, lookup: dict) -> bool:
    expr = str(expr or "").strip()
    if not expr:
        return False

    for op in ("==", "!=", ">=", "<=", ">", "<"):
        if op in expr:
            lhs_raw, rhs_raw = expr.split(op, 1)
            lhs_val = _resolve_value(lhs_raw.strip(), context, lookup)
            rhs_str = rhs_raw.strip().strip('"').strip("'")
            try:
                lhs_num = float(str(lhs_val if lhs_val is not None else 0).replace(",", ""))
                rhs_num = float(rhs_str.replace(",", ""))
                if op == "==":
                    return lhs_num == rhs_num
                if op == "!=":
                    return lhs_num != rhs_num
                if op == ">":
                    return lhs_num > rhs_num
                if op == ">=":
                    return lhs_num >= rhs_num
                if op == "<":
                    return lhs_num < rhs_num
                if op == "<=":
                    return lhs_num <= rhs_num
            except Exception:
                lhs_s = "" if lhs_val is None else str(lhs_val).strip().lower()
                rhs_s = rhs_str.lower()
                return (lhs_s == rhs_s) if op == "==" else (lhs_s != rhs_s)

    val = _resolve_value(expr, context, lookup)
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return val != 0
    s = "" if val is None else str(val).strip()
    return bool(s) and s.lower() not in ("false", "0", "none", "null", "--", "n/a")


def _process_conditionals(text: str, context: dict, lookup: dict) -> str:
    if not text:
        return ""

    # Process innermost {{#if expr}}...{{else}}...{{/if}} iteratively
    if_pattern = re.compile(
        r"\{\{#(if|unless)\s+([^}]+)\}\}((?:(?!\{\{#(?:if|unless)\b).)*?)\{\{/\1\}\}",
        re.DOTALL,
    )
    for _ in range(12):
        match = if_pattern.search(text)
        if not match:
            break
        block_kind = match.group(1)
        cond_expr = match.group(2)
        inner = match.group(3)
        if "{{else}}" in inner:
            true_branch, false_branch = inner.split("{{else}}", 1)
        else:
            true_branch, false_branch = inner, ""

        cond_ok = _eval_condition(cond_expr, context, lookup)
        if block_kind == "unless":
            cond_ok = not cond_ok

        chosen = true_branch if cond_ok else false_branch
        text = text[: match.start()] + chosen + text[match.end() :]
    return text


def render_template_text(text: str, context: dict) -> str:
    """
    Replaces DocLab {{token|filter}} and standard {token} placeholders
    plus {{#if}} conditionals cleanly with live ERP context data.
    """
    if not text:
        return ""
    ctx = context or {}
    lookup = build_lookup_context(ctx)
    processed = _process_conditionals(str(text), ctx, lookup)

    # First replace double-brace tokens: {{ token | filter }}
    def replace_double(match):
        raw_inner = match.group(1).strip()
        parts = [p.strip() for p in raw_inner.split("|")]
        key = parts[0]
        val = _resolve_value(key, ctx, lookup)
        filters = parts[1:]
        if val is None and not any(f.lower().startswith("default") for f in filters):
            return match.group(0)
        return _apply_filters(val, filters)

    processed = re.sub(r"\{\{([^{}]+)\}\}", replace_double, processed)

    # Then replace single-brace tokens: {token} or {token|filter}
    def replace_single(match):
        raw_inner = match.group(1).strip()
        parts = [p.strip() for p in raw_inner.split("|")]
        key = parts[0]
        val = _resolve_value(key, ctx, lookup)
        filters = parts[1:]
        if val is None and not any(f.lower().startswith("default") for f in filters):
            return match.group(0)
        return _apply_filters(val, filters)

    processed = re.sub(r"\{([a-zA-Z0-9_.\-:|\s\"']+)\}", replace_single, processed)
    return processed


def build_branded_email_html(
    institution,
    subject: str,
    body_text: str,
    action_url: str = "",
    notification_type: str = "INFO",
) -> str:
    """
    Renders a clean, modern responsive institutional HTML email wrapper.
    """
    inst_name = html.escape(getattr(institution, "name", "SPR Note") or "SPR Note")
    safe_subject = html.escape(subject or inst_name)
    paragraphs = [
        f"<p style='margin:0 0 12px 0;color:#1f2937;font-size:15px;line-height:1.65;'>{html.escape(line)}</p>"
        if line.strip()
        else "<div style='height:8px;'></div>"
        for line in str(body_text or "").splitlines()
    ]
    body_html = "\n".join(paragraphs)

    action_button = ""
    if action_url and str(action_url).strip():
        safe_url = html.escape(str(action_url).strip())
        action_button = (
            f"<div style='margin-top:20px;'>"
            f"<a href='{safe_url}' style='display:inline-block;padding:10px 20px;background:#2563eb;color:#ffffff;"
            f"text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;'>View Details</a>"
            f"</div>"
        )

    year_now = timezone.now().year
    return (
        "<!DOCTYPE html><html><body style='margin:0;padding:24px;background:#f4f6f8;"
        "font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;'>"
        "<div style='max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;"
        "overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,0.06);'>"
        "<div style='padding:20px 24px;background:#0f172a;color:#ffffff;'>"
        f"<div style='font-size:12px;opacity:0.8;text-transform:uppercase;letter-spacing:0.06em;'>{inst_name}</div>"
        f"<h2 style='margin:6px 0 0 0;font-size:18px;font-weight:700;line-height:1.35;'>{safe_subject}</h2>"
        "</div>"
        f"<div style='padding:24px;'>{body_html}{action_button}</div>"
        "<div style='padding:14px 24px;background:#f8fafc;color:#64748b;font-size:12px;'>"
        f"Automated institutional notice &bull; &copy; {year_now} {inst_name}"
        "</div></div></body></html>"
    )
