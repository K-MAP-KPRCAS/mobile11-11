from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


UserRole = Literal["owner", "technician"]
MachineStatus = Literal["operational", "due_soon", "overdue", "under_repair", "retired"]
BreakdownSeverity = Literal["low", "medium", "high", "critical"]
RepairStatus = Literal["open", "in_progress", "resolved"]
NotificationType = Literal["upcoming", "due_today", "overdue", "breakdown"]


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    workshop_name: Optional[str] = Field(default="My Workshop", min_length=2, max_length=120)
    timezone: str = Field(default="Asia/Kolkata", min_length=2, max_length=64)
    role: UserRole = "owner"
    workshop_id: Optional[str] = None

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Enter a valid email address")
        return v


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Enter a valid email address")
        return v


class MachineCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    machine_code: str = Field(..., min_length=1, max_length=60)
    model_number: Optional[str] = Field(default=None, max_length=100)
    purchase_date: date
    service_interval_days: int = Field(..., ge=1, le=3650)
    last_service_date: Optional[date] = None
    notes: Optional[str] = Field(default=None, max_length=1000)
    client_id: Optional[str] = Field(default=None, max_length=100)


class MachineUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    machine_code: Optional[str] = Field(default=None, min_length=1, max_length=60)
    model_number: Optional[str] = Field(default=None, max_length=100)
    purchase_date: Optional[date] = None
    service_interval_days: Optional[int] = Field(default=None, ge=1, le=3650)
    last_service_date: Optional[date] = None
    next_service_date: Optional[date] = None
    status: Optional[MachineStatus] = None
    notes: Optional[str] = Field(default=None, max_length=1000)
    version: Optional[int] = Field(default=None, ge=1)


class ServiceRecordCreate(BaseModel):
    machine_id: str = Field(..., min_length=1)
    service_date: date
    technician_name: str = Field(..., min_length=2, max_length=120)
    description: str = Field(..., min_length=2, max_length=1000)
    parts_replaced: Optional[str] = Field(default=None, max_length=500)
    cost: float = Field(default=0.0, ge=0.0)
    notes: Optional[str] = Field(default=None, max_length=1000)
    client_id: Optional[str] = Field(default=None, max_length=100)


class ServiceRecordUpdate(BaseModel):
    service_date: Optional[date] = None
    technician_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, min_length=2, max_length=1000)
    parts_replaced: Optional[str] = Field(default=None, max_length=500)
    cost: Optional[float] = Field(default=None, ge=0.0)
    notes: Optional[str] = Field(default=None, max_length=1000)


class BreakdownCreate(BaseModel):
    machine_id: str = Field(..., min_length=1)
    breakdown_date: date
    issue_description: str = Field(..., min_length=3, max_length=1500)
    severity: BreakdownSeverity = "medium"
    repair_notes: Optional[str] = Field(default=None, max_length=1500)
    client_id: Optional[str] = Field(default=None, max_length=100)


class BreakdownUpdate(BaseModel):
    issue_description: Optional[str] = Field(default=None, min_length=3, max_length=1500)
    severity: Optional[BreakdownSeverity] = None
    repair_status: Optional[RepairStatus] = None
    repair_notes: Optional[str] = Field(default=None, max_length=1500)
    resolution_date: Optional[date] = None


class ReminderGenerateRequest(BaseModel):
    reminder_days_before: Optional[int] = Field(default=None, ge=1, le=90)
    reference_date: Optional[date] = None


class CurrentUser(BaseModel):
    id: str
    email: str
    full_name: str
    workshop_id: str
    role: UserRole
    token_exp: Optional[datetime] = None
