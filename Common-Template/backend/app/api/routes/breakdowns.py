from fastapi import APIRouter, Depends, Query, status
from typing import Optional

from app.core.responses import AppError, api_response
from app.core.security import get_current_user, require_owner
from app.models.schemas import BreakdownCreate, BreakdownUpdate, CurrentUser
from app.services.repository import get_repository

router = APIRouter(prefix="/breakdowns", tags=["Breakdowns"])


@router.get("")
def list_breakdowns(
    machine_id: Optional[str] = Query(default=None),
    repair_status: Optional[str] = Query(default=None, alias="status"),
    user: CurrentUser = Depends(get_current_user),
):
    repo = get_repository()
    return api_response(
        data=repo.list_breakdowns(user.workshop_id, machine_id=machine_id, status_filter=repair_status)
    )


@router.post("")
def create_breakdown(payload: BreakdownCreate, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    machine = repo.get_machine(user.workshop_id, payload.machine_id)
    if not machine:
        raise AppError(404, "Machine not found")

    record = repo.create_breakdown(
        user.workshop_id,
        {
            "machine_id": payload.machine_id,
            "reported_by": user.id,
            "breakdown_date": payload.breakdown_date.isoformat(),
            "issue_description": payload.issue_description.strip(),
            "severity": payload.severity,
            "repair_status": "open",
            "repair_notes": payload.repair_notes,
            "resolution_date": None,
            "client_id": payload.client_id,
        },
    )
    return api_response(data=record, message="Breakdown report created", status_code=status.HTTP_201_CREATED)


@router.get("/{breakdown_id}")
def get_breakdown(breakdown_id: str, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    record = repo.get_breakdown(user.workshop_id, breakdown_id)
    if not record:
        raise AppError(404, "Breakdown report not found")
    return api_response(data=record)


@router.put("/{breakdown_id}")
def update_breakdown(breakdown_id: str, payload: BreakdownUpdate, user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    raw = payload.model_dump(exclude_unset=True)
    if "resolution_date" in raw and raw["resolution_date"] is not None:
        raw["resolution_date"] = raw["resolution_date"].isoformat()
    updated = repo.update_breakdown(user.workshop_id, breakdown_id, raw)
    return api_response(data=updated, message="Breakdown report updated")


@router.delete("/{breakdown_id}")
def delete_breakdown(breakdown_id: str, user: CurrentUser = Depends(require_owner)):
    repo = get_repository()
    repo.delete_breakdown(user.workshop_id, breakdown_id)
    return api_response(data={"deleted": True, "id": breakdown_id}, message="Breakdown report deleted")
