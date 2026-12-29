from datetime import date
from fastapi import APIRouter, Depends, Query, status
from typing import Optional

from app.core.responses import AppError, api_response
from app.core.security import get_current_user, require_owner
from app.models.schemas import CurrentUser, ServiceRecordCreate, ServiceRecordUpdate
from app.services.maintenance import (
    calculate_next_service_date,
    evaluate_machine_status,
    today_in_timezone,
)
from app.services.repository import get_repository

router = APIRouter(prefix="/services", tags=["Service History"])


def _sync_machine_dates(repo, workshop_id: str, machine_id: str) -> None:
    machine = repo.get_machine(workshop_id, machine_id)
    if not machine:
        return
    records = repo.list_services(workshop_id, machine_id=machine_id)
    workshop = repo.get_workshop(workshop_id) or {"timezone": "Asia/Kolkata", "reminder_days_before": 7}
    ref_date = today_in_timezone(workshop["timezone"])
    purchase_date = date.fromisoformat(machine["purchase_date"])

    if records:
        latest_service = max(date.fromisoformat(r["service_date"]) for r in records)
        next_date = calculate_next_service_date(purchase_date, machine["service_interval_days"], latest_service)
        last_iso = latest_service.isoformat()
    else:
        next_date = calculate_next_service_date(purchase_date, machine["service_interval_days"], None)
        last_iso = None

    new_status = evaluate_machine_status(
        next_service_date=next_date,
        reference_date=ref_date,
        reminder_days_before=workshop["reminder_days_before"],
        current_status=machine["status"],
    )
    repo.update_machine(
        workshop_id,
        machine_id,
        {
            "last_service_date": last_iso,
            "next_service_date": next_date.isoformat(),
            "status": new_status,
        },
    )


@router.get("")
def list_services(
    machine_id: Optional[str] = Query(default=None),
    user: CurrentUser = Depends(get_current_user),
):
    repo = get_repository()
    return api_response(data=repo.list_services(user.workshop_id, machine_id=machine_id))


@router.post("")
def create_service(payload: ServiceRecordCreate, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    machine = repo.get_machine(user.workshop_id, payload.machine_id)
    if not machine:
        raise AppError(404, "Machine not found")

    record = repo.create_service(
        user.workshop_id,
        {
            "machine_id": payload.machine_id,
            "technician_id": user.id,
            "technician_name": payload.technician_name.strip(),
            "service_date": payload.service_date.isoformat(),
            "description": payload.description.strip(),
            "parts_replaced": payload.parts_replaced,
            "cost": float(payload.cost),
            "notes": payload.notes,
            "client_id": payload.client_id,
        },
    )
    _sync_machine_dates(repo, user.workshop_id, payload.machine_id)
    updated_machine = repo.get_machine(user.workshop_id, payload.machine_id)
    return api_response(
        data={"service_record": record, "machine": updated_machine},
        message="Service record added and machine schedule updated",
        status_code=status.HTTP_201_CREATED,
    )


@router.get("/{record_id}")
def get_service(record_id: str, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    record = repo.get_service(user.workshop_id, record_id)
    if not record:
        raise AppError(404, "Service record not found")
    return api_response(data=record)


@router.put("/{record_id}")
def update_service(record_id: str, payload: ServiceRecordUpdate, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    raw = payload.model_dump(exclude_unset=True)
    if "service_date" in raw and raw["service_date"] is not None:
        raw["service_date"] = raw["service_date"].isoformat()
    updated = repo.update_service(user.workshop_id, record_id, raw)
    _sync_machine_dates(repo, user.workshop_id, updated["machine_id"])
    return api_response(data=updated, message="Service record updated")


@router.delete("/{record_id}")
def delete_service(record_id: str, user: CurrentUser = Depends(require_owner)):
    repo = get_repository()
    existing = repo.get_service(user.workshop_id, record_id)
    if not existing:
        raise AppError(404, "Service record not found")
    repo.delete_service(user.workshop_id, record_id)
    _sync_machine_dates(repo, user.workshop_id, existing["machine_id"])
    return api_response(data={"deleted": True, "id": record_id}, message="Service record deleted")
