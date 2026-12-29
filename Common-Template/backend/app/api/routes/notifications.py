from datetime import date
from fastapi import APIRouter, Depends, Query

from app.core.responses import api_response
from app.core.security import get_current_user
from app.models.schemas import CurrentUser, ReminderGenerateRequest
from app.services.maintenance import classify_reminder, evaluate_machine_status, today_in_timezone
from app.services.repository import get_repository

router = APIRouter(prefix="/notifications", tags=["Notifications & Reminders"])


@router.get("")
def list_notifications(
    unread_only: bool = Query(default=False),
    user: CurrentUser = Depends(get_current_user),
):
    repo = get_repository()
    return api_response(data=repo.list_notifications(user.workshop_id, unread_only=unread_only))


@router.post("/generate")
def generate_reminders(
    payload: ReminderGenerateRequest = ReminderGenerateRequest(),
    user: CurrentUser = Depends(get_current_user),
):
    repo = get_repository()
    workshop = repo.get_workshop(user.workshop_id) or {"timezone": "Asia/Kolkata", "reminder_days_before": 7}
    tz_name = workshop["timezone"]
    ref_date = payload.reference_date or today_in_timezone(tz_name)
    window = payload.reminder_days_before or workshop["reminder_days_before"]

    machines = repo.list_machines(user.workshop_id)
    created = []
    skipped = 0

    for machine in machines:
        if machine["status"] == "retired":
            continue
        next_date = date.fromisoformat(machine["next_service_date"])
        new_status = evaluate_machine_status(
            next_service_date=next_date,
            reference_date=ref_date,
            reminder_days_before=window,
            current_status=machine["status"],
        )
        if new_status != machine["status"]:
            repo.update_machine(user.workshop_id, machine["id"], {"status": new_status})

        classified = classify_reminder(next_date, ref_date, reminder_days_before=window)
        if not classified:
            continue
        r_type, title, suffix = classified
        dedup_key = f"{user.workshop_id}:{machine['id']}:{r_type}:{next_date.isoformat()}"
        notif = repo.create_notification_if_absent(
            user.workshop_id,
            {
                "machine_id": machine["id"],
                "type": r_type,
                "title": f"{title}: {machine['name']}",
                "message": f"{machine['name']} ({machine['machine_code']}) {suffix}",
                "due_date": next_date.isoformat(),
                "dedup_key": dedup_key,
            },
        )
        if notif:
            created.append(notif)
        else:
            skipped += 1

    return api_response(
        data={
            "timezone": tz_name,
            "reference_date": ref_date.isoformat(),
            "reminder_days_before": window,
            "created_count": len(created),
            "duplicate_skipped_count": skipped,
            "created": created,
        },
        message="Reminders evaluated",
    )


@router.patch("/{notification_id}/read")
def mark_read(notification_id: str, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    updated = repo.mark_notification_read(user.workshop_id, notification_id)
    return api_response(data=updated, message="Notification marked as read")


@router.post("/read-all")
def mark_all_read(user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    count = repo.mark_all_notifications_read(user.workshop_id)
    return api_response(data={"updated_count": count}, message="All notifications marked as read")
