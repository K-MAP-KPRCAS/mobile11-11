from datetime import date
from fastapi import APIRouter, Depends

from app.core.responses import api_response
from app.core.security import get_current_user
from app.models.schemas import CurrentUser
from app.services.maintenance import today_in_timezone
from app.services.repository import get_repository

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("")
def get_dashboard(user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    workshop = repo.get_workshop(user.workshop_id) or {"timezone": "Asia/Kolkata", "reminder_days_before": 7}
    ref_date = today_in_timezone(workshop["timezone"])
    window = workshop["reminder_days_before"]

    machines = repo.list_machines(user.workshop_id)
    breakdowns = repo.list_breakdowns(user.workshop_id)
    unread_notifications = repo.list_notifications(user.workshop_id, unread_only=True)

    due_soon = []
    overdue = []
    upcoming = []

    for m in machines:
        if m["status"] == "retired":
            continue
        nd = date.fromisoformat(m["next_service_date"])
        delta = (nd - ref_date).days
        if delta < 0:
            overdue.append(m)
        elif delta <= window:
            due_soon.append(m)
            upcoming.append(m)
        elif delta <= 30:
            upcoming.append(m)

    active_breakdowns = [b for b in breakdowns if b["repair_status"] in ("open", "in_progress")]

    return api_response(
        data={
            "total_machines": len(machines),
            "due_for_service": len(due_soon),
            "overdue_machines": len(overdue),
            "active_breakdowns": len(active_breakdowns),
            "unread_notifications": len(unread_notifications),
            "upcoming_maintenance": sorted(upcoming, key=lambda x: x["next_service_date"])[:10],
            "overdue_list": sorted(overdue, key=lambda x: x["next_service_date"])[:10],
            "reference_date": ref_date.isoformat(),
            "timezone": workshop["timezone"],
        }
    )
