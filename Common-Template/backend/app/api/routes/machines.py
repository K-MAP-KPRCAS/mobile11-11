from fastapi import APIRouter, Depends, Query, status
from typing import Optional

from app.core.responses import AppError, api_response
from app.core.security import get_current_user, require_owner
from app.models.schemas import CurrentUser, MachineCreate, MachineUpdate
from app.services.maintenance import (
    calculate_next_service_date,
    evaluate_machine_status,
    today_in_timezone,
)
from app.services.repository import get_repository

router = APIRouter(prefix="/machines", tags=["Machines"])


@router.get("")
def list_machines(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    user: CurrentUser = Depends(get_current_user),
):
    repo = get_repository()
    items = repo.list_machines(user.workshop_id, search=search, status_filter=status_filter)
    return api_response(data=items)


@router.post("")
def create_machine(payload: MachineCreate, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    workshop = repo.get_workshop(user.workshop_id) or {"timezone": "Asia/Kolkata", "reminder_days_before": 7}
    next_date = calculate_next_service_date(
        purchase_date=payload.purchase_date,
        service_interval_days=payload.service_interval_days,
        last_service_date=payload.last_service_date,
    )
    ref_date = today_in_timezone(workshop["timezone"])
    computed_status = evaluate_machine_status(
        next_service_date=next_date,
        reference_date=ref_date,
        reminder_days_before=workshop["reminder_days_before"],
    )
    record = repo.create_machine(
        user.workshop_id,
        {
            "name": payload.name.strip(),
            "machine_code": payload.machine_code.strip(),
            "model_number": payload.model_number,
            "purchase_date": payload.purchase_date.isoformat(),
            "service_interval_days": payload.service_interval_days,
            "last_service_date": payload.last_service_date.isoformat() if payload.last_service_date else None,
            "next_service_date": next_date.isoformat(),
            "status": computed_status,
            "notes": payload.notes,
            "client_id": payload.client_id,
        },
    )
    return api_response(data=record, message="Machine created", status_code=status.HTTP_201_CREATED)


@router.get("/{machine_id}")
def get_machine(machine_id: str, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    machine = repo.get_machine(user.workshop_id, machine_id)
    if not machine:
        raise AppError(404, "Machine not found")
    return api_response(data=machine)


@router.put("/{machine_id}")
def update_machine(machine_id: str, payload: MachineUpdate, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    existing = repo.get_machine(user.workshop_id, machine_id)
    if not existing:
        raise AppError(404, "Machine not found")

    raw = payload.model_dump(exclude_unset=True)
    expected_version = raw.pop("version", None)

    for date_field in ("purchase_date", "last_service_date", "next_service_date"):
        if date_field in raw and raw[date_field] is not None:
            raw[date_field] = raw[date_field].isoformat()

    if ("service_interval_days" in raw or "last_service_date" in raw or "purchase_date" in raw) and (
        "next_service_date" not in raw
    ):
        from datetime import date

        p_date = date.fromisoformat(raw.get("purchase_date", existing["purchase_date"]))
        last_str = raw.get("last_service_date", existing.get("last_service_date"))
        l_date = date.fromisoformat(last_str) if last_str else None
        interval = raw.get("service_interval_days", existing["service_interval_days"])
        raw["next_service_date"] = calculate_next_service_date(p_date, interval, l_date).isoformat()

    updated = repo.update_machine(user.workshop_id, machine_id, raw, expected_version=expected_version)
    return api_response(data=updated, message="Machine updated")


@router.delete("/{machine_id}")
def delete_machine(machine_id: str, user: CurrentUser = Depends(require_owner)):
    repo = get_repository()
    repo.delete_machine(user.workshop_id, machine_id)
    return api_response(data={"deleted": True, "id": machine_id}, message="Machine deleted")
