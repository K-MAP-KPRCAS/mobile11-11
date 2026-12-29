from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def calculate_next_service_date(
    purchase_date: date,
    service_interval_days: int,
    last_service_date: date | None = None,
) -> date:
    base_date = last_service_date or purchase_date
    return base_date + timedelta(days=service_interval_days)


def today_in_timezone(tz_name: str) -> date:
    try:
        tz = ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        tz = timezone.utc
    return datetime.now(tz).date()


def evaluate_machine_status(
    next_service_date: date,
    reference_date: date,
    reminder_days_before: int = 7,
    current_status: str = "operational",
) -> str:
    if current_status in ("under_repair", "retired"):
        return current_status
    delta = (next_service_date - reference_date).days
    if delta < 0:
        return "overdue"
    if delta <= reminder_days_before:
        return "due_soon"
    return "operational"


def classify_reminder(
    next_service_date: date,
    reference_date: date,
    reminder_days_before: int = 7,
) -> tuple[str, str, str] | None:
    """Returns (type, title, message_suffix) or None if outside reminder window."""
    delta = (next_service_date - reference_date).days
    if delta < 0:
        days_late = abs(delta)
        return (
            "overdue",
            "Overdue Maintenance",
            f"is overdue for servicing by {days_late} day(s) (due {next_service_date.isoformat()}).",
        )
    if delta == 0:
        return (
            "due_today",
            "Service Due Today",
            f"is due for scheduled servicing today ({next_service_date.isoformat()}).",
        )
    if delta <= reminder_days_before:
        return (
            "upcoming",
            "Upcoming Service Reminder",
            f"is due for servicing in {delta} day(s) on {next_service_date.isoformat()}.",
        )
    return None
