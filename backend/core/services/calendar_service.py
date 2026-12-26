"""
Enterprise Calendar & Weekly Holiday Synchronization Domain Service.
Maintains bi-directional parity between AttendancePolicySetting (weekend_days)
and AcademicCalendarEvent (recurring weekly holiday events).
"""
import re
from datetime import date
from django.db.models import Q
from django.utils import timezone

from core.models import AcademicCalendarEvent, AttendancePolicySetting

WEEKDAY_NAME_TO_JS_INDEX = {
    "SUNDAY": 0,
    "MONDAY": 1,
    "TUESDAY": 2,
    "WEDNESDAY": 3,
    "THURSDAY": 4,
    "FRIDAY": 5,
    "SATURDAY": 6,
}

JS_INDEX_TO_WEEKDAY_NAME = {v: k for k, v in WEEKDAY_NAME_TO_JS_INDEX.items()}

WEEKDAY_CODE_LABELS = {
    "SUNDAY": "Sunday",
    "MONDAY": "Monday",
    "TUESDAY": "Tuesday",
    "WEDNESDAY": "Wednesday",
    "THURSDAY": "Thursday",
    "FRIDAY": "Friday",
    "SATURDAY": "Saturday",
}

_AUTO_TITLE_RE = re.compile(r"^Weekly Holiday\s*\(.*\)$", re.IGNORECASE)
_AUTO_DESC_RE = re.compile(
    r"^Official recurring weekly holiday on .+ with automatic attendance excuse\.?$",
    re.IGNORECASE,
)


def _is_auto_weekly_title(value):
    text = (value or "").strip()
    return not text or bool(_AUTO_TITLE_RE.match(text))


def _is_auto_weekly_desc(value):
    text = (value or "").strip()
    return not text or bool(_AUTO_DESC_RE.match(text))


def sync_policy_from_weekly_holiday_event(event):
    """
    Reverse-syncs edits made to a recurring weekly holiday calendar event
    back into AttendancePolicySetting.weekend_days so both sources stay in parity.
    """
    if not event or not event.institution_id or not getattr(event, "is_weekly_holiday_event", False):
        return None
    if not getattr(event, "repeats", False) or not event.repeat_days:
        return None

    weekend_codes = []
    for day_idx in event.repeat_days:
        try:
            code = JS_INDEX_TO_WEEKDAY_NAME.get(int(day_idx))
        except (TypeError, ValueError):
            code = None
        if code and code not in weekend_codes:
            weekend_codes.append(code)

    if not weekend_codes:
        return None

    policy, _ = AttendancePolicySetting.objects.get_or_create(
        institution_id=event.institution_id,
        defaults={"weekend_days": weekend_codes, "default_mode": "DAILY_SINGLE"},
    )
    if list(policy.weekend_days or []) != weekend_codes:
        policy.weekend_days = weekend_codes
        policy.save(update_fields=["weekend_days"])

    # Keep auto-generated title/description aligned with updated repeat_days without touching custom text
    day_labels = ", ".join(WEEKDAY_CODE_LABELS.get(c, c.title()) for c in weekend_codes)
    update_fields = []
    if _is_auto_weekly_title(event.title):
        next_title = f"Weekly Holiday ({day_labels})"
        if event.title != next_title:
            event.title = next_title
            update_fields.append("title")
    if _is_auto_weekly_desc(event.description):
        next_desc = f"Official recurring weekly holiday on {day_labels} with automatic attendance excuse."
        if event.description != next_desc:
            event.description = next_desc
            update_fields.append("description")
    if update_fields:
        event.save(update_fields=update_fields + ["updated_at"])
    return policy


def sync_weekly_holiday_calendar_event(
    institution_id,
    policy=None,
    created_by=None,
    ensure_only=False,
):
    """
    Synchronizes AttendancePolicySetting.weekend_days & auto_excuse_holidays
    to a canonical recurring AcademicCalendarEvent row for `institution_id`.
    """
    if not institution_id:
        return None

    if policy is None:
        policy = AttendancePolicySetting.objects.filter(institution_id=institution_id).first()
    if policy is None:
        return None

    sync_client_uid = f"weekly_holidays_sync_{institution_id}"
    existing = (
        AcademicCalendarEvent.objects.filter(
            institution_id=institution_id,
            is_deleted=False,
        )
        .filter(Q(is_weekly_holiday_event=True) | Q(client_uid=sync_client_uid))
        .order_by("created_at")
        .first()
    )

    if ensure_only and existing is not None:
        return existing

    weekend_days = list(policy.weekend_days or [])
    auto_excuse = bool(policy.auto_excuse_holidays)

    if auto_excuse and weekend_days:
        normalized_codes = [str(d).upper().strip() for d in weekend_days if str(d).strip()]
        repeat_days = [
            WEEKDAY_NAME_TO_JS_INDEX[c]
            for c in normalized_codes
            if c in WEEKDAY_NAME_TO_JS_INDEX
        ]
        day_labels = ", ".join(WEEKDAY_CODE_LABELS.get(c, c.title()) for c in normalized_codes)
        default_start = date(timezone.localdate().year, 1, 1)

        if not repeat_days:
            return existing

        fields = {
            "client_uid": sync_client_uid,
            "title": f"Weekly Holiday ({day_labels})",
            "description": f"Official recurring weekly holiday on {day_labels} with automatic attendance excuse.",
            "category": "HOLIDAY",
            "event_type": "INSTITUTIONAL_HOLIDAY",
            "raw_type": "INSTITUTIONAL_HOLIDAY",
            "is_full_day": True,
            "start_time": "",
            "end_time": "",
            "repeats": True,
            "frequency": "WEEKLY",
            "repeat_days": repeat_days,
            "until_mode": "ONGOING",
            "until_date": None,
            "priority_rank": 2,
            "audience": ["ALL"],
            "impacts": ["ALL"],
            "is_weekly_holiday_event": True,
            "affects_students": True,
            "affects_staff": True,
            "color_id": "radicchio",
            "color_code": "#A44A3F",
        }

        if existing:
            # Preserve custom user edits on title, description, color, dates, priority, audience, and timing
            existing.client_uid = existing.client_uid or sync_client_uid
            if _is_auto_weekly_title(existing.title):
                existing.title = f"Weekly Holiday ({day_labels})"
            if _is_auto_weekly_desc(existing.description):
                existing.description = (
                    f"Official recurring weekly holiday on {day_labels} with automatic attendance excuse."
                )
            existing.repeats = True
            existing.frequency = existing.frequency or "WEEKLY"
            existing.repeat_days = repeat_days
            existing.is_weekly_holiday_event = True
            existing.save()
            return existing

        return AcademicCalendarEvent.objects.create(
            institution_id=institution_id,
            start_date=default_start,
            end_date=default_start,
            created_by=created_by,
            **fields,
        )

    if existing and not ensure_only:
        existing.is_deleted = True
        existing.save(update_fields=["is_deleted", "updated_at"])
    return None
