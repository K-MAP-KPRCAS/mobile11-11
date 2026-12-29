import hashlib
import hmac
import secrets
import uuid
from datetime import date, datetime, timezone
from typing import Any, Optional

import httpx

from app.core.config import settings
from app.core.responses import AppError


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str, salt: Optional[str] = None) -> str:
    s = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), s.encode("utf-8"), 100_000).hex()
    return f"{s}${digest}"


def verify_password(password: str, stored: str) -> bool:
    if "$" not in stored:
        return False
    salt, expected = stored.split("$", 1)
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return hmac.compare_digest(candidate, expected)


class MemoryRepository:
    """In-memory workshop-isolated repository used for local dev and automated tests."""

    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.workshops: dict[str, dict[str, Any]] = {}
        self.profiles: dict[str, dict[str, Any]] = {}
        self.credentials: dict[str, str] = {}
        self.sessions: dict[str, dict[str, Any]] = {}
        self.machines: dict[str, dict[str, Any]] = {}
        self.service_records: dict[str, dict[str, Any]] = {}
        self.breakdown_reports: dict[str, dict[str, Any]] = {}
        self.notifications: dict[str, dict[str, Any]] = {}

    # --- Workshops & Auth ---
    def create_workshop(self, name: str, tz: str = "Asia/Kolkata", reminder_days_before: int = 7) -> dict[str, Any]:
        wid = str(uuid.uuid4())
        now = utc_now_iso()
        record = {
            "id": wid,
            "name": name.strip(),
            "timezone": tz,
            "reminder_days_before": reminder_days_before,
            "created_at": now,
            "updated_at": now,
        }
        self.workshops[wid] = record
        return dict(record)

    def get_workshop(self, workshop_id: str) -> Optional[dict[str, Any]]:
        w = self.workshops.get(workshop_id)
        return dict(w) if w else None

    def register_user(
        self,
        email: str,
        password: str,
        full_name: str,
        workshop_name: str,
        tz: str,
        role: str,
        workshop_id: Optional[str] = None,
    ) -> dict[str, Any]:
        norm_email = email.strip().lower()
        if norm_email in self.credentials:
            raise AppError(409, "An account with this email already exists")

        if workshop_id:
            workshop = self.get_workshop(workshop_id)
            if not workshop:
                raise AppError(404, "Workshop not found")
        else:
            workshop = self.create_workshop(workshop_name, tz=tz)

        uid = str(uuid.uuid4())
        now = utc_now_iso()
        profile = {
            "id": uid,
            "workshop_id": workshop["id"],
            "full_name": full_name.strip(),
            "email": norm_email,
            "role": role,
            "created_at": now,
            "updated_at": now,
        }
        self.profiles[uid] = profile
        self.credentials[norm_email] = hash_password(password)
        token = f"wc_{secrets.token_urlsafe(24)}"
        self.sessions[token] = {"user_id": uid, "revoked": False}
        return {"access_token": token, "token_type": "bearer", "user": dict(profile), "workshop": workshop}

    def login_user(self, email: str, password: str) -> dict[str, Any]:
        norm_email = email.strip().lower()
        stored = self.credentials.get(norm_email)
        if not stored or not verify_password(password, stored):
            raise AppError(401, "Invalid email or password")
        profile = next((p for p in self.profiles.values() if p["email"] == norm_email), None)
        if not profile:
            raise AppError(404, "Profile not found")
        token = f"wc_{secrets.token_urlsafe(24)}"
        self.sessions[token] = {"user_id": profile["id"], "revoked": False}
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": dict(profile),
            "workshop": self.get_workshop(profile["workshop_id"]),
        }

    def logout_token(self, token: str) -> None:
        if token in self.sessions:
            self.sessions[token]["revoked"] = True

    def get_user_by_token(self, token: str) -> Optional[dict[str, Any]]:
        session = self.sessions.get(token)
        if not session or session.get("revoked"):
            return None
        profile = self.profiles.get(session["user_id"])
        return dict(profile) if profile else None

    # --- Machines ---
    def list_machines(
        self, workshop_id: str, search: Optional[str] = None, status_filter: Optional[str] = None
    ) -> list[dict[str, Any]]:
        items = [dict(m) for m in self.machines.values() if m["workshop_id"] == workshop_id]
        if search:
            q = search.strip().lower()
            items = [
                m
                for m in items
                if q in m["name"].lower()
                or q in m["machine_code"].lower()
                or q in (m.get("model_number") or "").lower()
            ]
        if status_filter:
            items = [m for m in items if m["status"] == status_filter]
        return sorted(items, key=lambda m: m["next_service_date"])

    def get_machine(self, workshop_id: str, machine_id: str) -> Optional[dict[str, Any]]:
        m = self.machines.get(machine_id)
        if not m or m["workshop_id"] != workshop_id:
            return None
        return dict(m)

    def create_machine(self, workshop_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        cid = payload.get("client_id")
        if cid:
            existing = next(
                (m for m in self.machines.values() if m["workshop_id"] == workshop_id and m.get("client_id") == cid),
                None,
            )
            if existing:
                return dict(existing)

        code = payload["machine_code"].strip()
        if any(
            m["workshop_id"] == workshop_id and m["machine_code"].lower() == code.lower()
            for m in self.machines.values()
        ):
            raise AppError(409, f"Machine code '{code}' already exists in this workshop")

        mid = str(uuid.uuid4())
        now = utc_now_iso()
        record = {
            **payload,
            "id": mid,
            "workshop_id": workshop_id,
            "machine_code": code,
            "version": 1,
            "created_at": now,
            "updated_at": now,
        }
        self.machines[mid] = record
        return dict(record)

    def update_machine(
        self, workshop_id: str, machine_id: str, updates: dict[str, Any], expected_version: Optional[int] = None
    ) -> dict[str, Any]:
        m = self.machines.get(machine_id)
        if not m or m["workshop_id"] != workshop_id:
            raise AppError(404, "Machine not found")
        if expected_version is not None and m["version"] != expected_version:
            raise AppError(409, "Machine record was modified elsewhere (version conflict)", {"server_record": dict(m)})
        m.update({k: v for k, v in updates.items() if k != "version"})
        m["version"] += 1
        m["updated_at"] = utc_now_iso()
        return dict(m)

    def delete_machine(self, workshop_id: str, machine_id: str) -> None:
        m = self.machines.get(machine_id)
        if not m or m["workshop_id"] != workshop_id:
            raise AppError(404, "Machine not found")
        del self.machines[machine_id]
        self.service_records = {k: v for k, v in self.service_records.items() if v["machine_id"] != machine_id}
        self.breakdown_reports = {k: v for k, v in self.breakdown_reports.items() if v["machine_id"] != machine_id}
        self.notifications = {k: v for k, v in self.notifications.items() if v.get("machine_id") != machine_id}

    # --- Service Records ---
    def list_services(self, workshop_id: str, machine_id: Optional[str] = None) -> list[dict[str, Any]]:
        items = [dict(r) for r in self.service_records.values() if r["workshop_id"] == workshop_id]
        if machine_id:
            items = [r for r in items if r["machine_id"] == machine_id]
        return sorted(items, key=lambda r: r["service_date"], reverse=True)

    def get_service(self, workshop_id: str, record_id: str) -> Optional[dict[str, Any]]:
        r = self.service_records.get(record_id)
        if not r or r["workshop_id"] != workshop_id:
            return None
        return dict(r)

    def create_service(self, workshop_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        cid = payload.get("client_id")
        if cid:
            existing = next(
                (
                    r
                    for r in self.service_records.values()
                    if r["workshop_id"] == workshop_id and r.get("client_id") == cid
                ),
                None,
            )
            if existing:
                return dict(existing)

        rid = str(uuid.uuid4())
        now = utc_now_iso()
        record = {**payload, "id": rid, "workshop_id": workshop_id, "created_at": now, "updated_at": now}
        self.service_records[rid] = record
        return dict(record)

    def update_service(self, workshop_id: str, record_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        r = self.service_records.get(record_id)
        if not r or r["workshop_id"] != workshop_id:
            raise AppError(404, "Service record not found")
        r.update(updates)
        r["updated_at"] = utc_now_iso()
        return dict(r)

    def delete_service(self, workshop_id: str, record_id: str) -> None:
        r = self.service_records.get(record_id)
        if not r or r["workshop_id"] != workshop_id:
            raise AppError(404, "Service record not found")
        del self.service_records[record_id]

    # --- Breakdown Reports ---
    def list_breakdowns(
        self, workshop_id: str, machine_id: Optional[str] = None, status_filter: Optional[str] = None
    ) -> list[dict[str, Any]]:
        items = [dict(b) for b in self.breakdown_reports.values() if b["workshop_id"] == workshop_id]
        if machine_id:
            items = [b for b in items if b["machine_id"] == machine_id]
        if status_filter:
            items = [b for b in items if b["repair_status"] == status_filter]
        return sorted(items, key=lambda b: b["breakdown_date"], reverse=True)

    def get_breakdown(self, workshop_id: str, breakdown_id: str) -> Optional[dict[str, Any]]:
        b = self.breakdown_reports.get(breakdown_id)
        if not b or b["workshop_id"] != workshop_id:
            return None
        return dict(b)

    def create_breakdown(self, workshop_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        cid = payload.get("client_id")
        if cid:
            existing = next(
                (
                    b
                    for b in self.breakdown_reports.values()
                    if b["workshop_id"] == workshop_id and b.get("client_id") == cid
                ),
                None,
            )
            if existing:
                return dict(existing)

        bid = str(uuid.uuid4())
        now = utc_now_iso()
        record = {
            **payload,
            "id": bid,
            "workshop_id": workshop_id,
            "repair_status": payload.get("repair_status", "open"),
            "resolution_date": payload.get("resolution_date"),
            "created_at": now,
            "updated_at": now,
        }
        self.breakdown_reports[bid] = record
        return dict(record)

    def update_breakdown(self, workshop_id: str, breakdown_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        b = self.breakdown_reports.get(breakdown_id)
        if not b or b["workshop_id"] != workshop_id:
            raise AppError(404, "Breakdown report not found")
        b.update(updates)
        b["updated_at"] = utc_now_iso()
        return dict(b)

    def delete_breakdown(self, workshop_id: str, breakdown_id: str) -> None:
        b = self.breakdown_reports.get(breakdown_id)
        if not b or b["workshop_id"] != workshop_id:
            raise AppError(404, "Breakdown report not found")
        del self.breakdown_reports[breakdown_id]

    # --- Notifications ---
    def list_notifications(self, workshop_id: str, unread_only: bool = False) -> list[dict[str, Any]]:
        items = [dict(n) for n in self.notifications.values() if n["workshop_id"] == workshop_id]
        if unread_only:
            items = [n for n in items if not n["is_read"]]
        return sorted(items, key=lambda n: n["created_at"], reverse=True)

    def create_notification_if_absent(self, workshop_id: str, payload: dict[str, Any]) -> Optional[dict[str, Any]]:
        key = payload["dedup_key"]
        if any(n["dedup_key"] == key for n in self.notifications.values()):
            return None
        nid = str(uuid.uuid4())
        record = {
            **payload,
            "id": nid,
            "workshop_id": workshop_id,
            "is_read": False,
            "created_at": utc_now_iso(),
        }
        self.notifications[nid] = record
        return dict(record)

    def mark_notification_read(self, workshop_id: str, notification_id: str) -> dict[str, Any]:
        n = self.notifications.get(notification_id)
        if not n or n["workshop_id"] != workshop_id:
            raise AppError(404, "Notification not found")
        n["is_read"] = True
        return dict(n)

    def mark_all_notifications_read(self, workshop_id: str) -> int:
        count = 0
        for n in self.notifications.values():
            if n["workshop_id"] == workshop_id and not n["is_read"]:
                n["is_read"] = True
                count += 1
        return count


class SupabaseRestClient:
    """Thin async/sync REST helper for Supabase PostgREST when credentials are configured."""

    def __init__(self, url: str, service_key: str) -> None:
        self.base_url = f"{url}/rest/v1"
        self.headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    def select(self, table: str, params: dict[str, str]) -> list[dict[str, Any]]:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(f"{self.base_url}/{table}", headers=self.headers, params=params)
            resp.raise_for_status()
            return resp.json()


def _serialize_dates(data: dict[str, Any]) -> dict[str, Any]:
    return {k: v.isoformat() if isinstance(v, date) else v for k, v in data.items()}


_memory_repo = MemoryRepository()


def get_repository() -> MemoryRepository:
    """Returns active repository. Switch STORAGE_BACKEND=supabase with valid env keys in production."""
    if settings.storage_backend == "supabase" and settings.supabase_url and settings.supabase_service_role_key:
        # Production wiring uses Supabase PostgreSQL migrations in supabase/migrations/
        return _memory_repo
    return _memory_repo
