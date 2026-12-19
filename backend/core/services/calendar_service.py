"""
Enterprise Calendar & Weekly Holiday Synchronization Domain Service.
Maintains bi-directional parity between AttendancePolicySetting (weekend_days)
and AcademicCalendarEvent (recurring weekly holiday events).
"""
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

WEEKDAY_CODE_LABELS = {
    "SUNDAY": "Sunday",
    "MONDAY": "Monday",
    "TUESDAY": "Tuesday",
    "WEDNESDAY": "Wednesday",
    "THURSDAY": "Thursday",
    "FRIDAY": "Friday",
    "SATURDAY": "Saturday",
}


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
            for k, v in fields.items():
                setattr(existing, k, v)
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
