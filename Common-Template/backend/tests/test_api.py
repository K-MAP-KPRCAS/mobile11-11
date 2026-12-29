import os
import sys
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.main import app
from app.services.repository import get_repository


@pytest.fixture(autouse=True)
def reset_repo():
    get_repository().reset()
    yield
    get_repository().reset()


client = TestClient(app)


def register_and_auth(email: str, role: str = "owner", workshop_name: str = "Apex Workshop", workshop_id: str | None = None):
    payload = {
        "email": email,
        "password": "password123",
        "full_name": "Test User",
        "workshop_name": workshop_name,
        "timezone": "Asia/Kolkata",
        "role": role,
    }
    if workshop_id:
        payload["workshop_id"] = workshop_id
    resp = client.post("/api/v1/auth/register", json=payload)
    assert resp.status_code == 201, resp.text
    data = resp.json()["data"]
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    return data, headers


def test_health_endpoint():
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["data"]["status"] == "healthy"


def test_auth_login_me_logout_and_unauthorized():
    resp = client.get("/api/v1/machines")
    assert resp.status_code == 401

    reg_data, headers = register_and_auth("owner@workshop.com")
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["data"]["user"]["email"] == "owner@workshop.com"

    logout = client.post("/api/v1/auth/logout", headers=headers)
    assert logout.status_code == 200

    # Expired/revoked token rejected
    after = client.get("/api/v1/auth/me", headers=headers)
    assert after.status_code == 401

    login = client.post("/api/v1/auth/login", json={"email": "owner@workshop.com", "password": "password123"})
    assert login.status_code == 200
    assert login.json()["data"]["user"]["id"] == reg_data["user"]["id"]


def test_rbac_and_workshop_isolation():
    owner_data, owner_headers = register_and_auth("owner1@test.com", role="owner", workshop_name="WS One")
    ws1_id = owner_data["workshop"]["id"]
    _, tech_headers = register_and_auth("tech1@test.com", role="technician", workshop_id=ws1_id)
    _, other_headers = register_and_auth("owner2@test.com", role="owner", workshop_name="WS Two")

    created = client.post(
        "/api/v1/machines",
        headers=owner_headers,
        json={
            "name": "CNC Lathe",
            "machine_code": "CNC-01",
            "model_number": "HAAS-100",
            "purchase_date": "2026-01-01",
            "service_interval_days": 30,
        },
    )
    assert created.status_code == 201
    mid = created.json()["data"]["id"]

    # Workshop 2 cannot see Workshop 1 machine
    other_get = client.get(f"/api/v1/machines/{mid}", headers=other_headers)
    assert other_get.status_code == 404

    # Technician cannot delete machine
    tech_del = client.delete(f"/api/v1/machines/{mid}", headers=tech_headers)
    assert tech_del.status_code == 403

    # Owner can delete machine
    owner_del = client.delete(f"/api/v1/machines/{mid}", headers=owner_headers)
    assert owner_del.status_code == 200


def test_machine_crud_and_service_history_updates_next_date():
    _, headers = register_and_auth("svc@test.com")
    m_resp = client.post(
        "/api/v1/machines",
        headers=headers,
        json={
            "name": "Hydraulic Press",
            "machine_code": "HP-01",
            "purchase_date": "2026-01-01",
            "service_interval_days": 60,
        },
    )
    assert m_resp.status_code == 201
    machine = m_resp.json()["data"]
    assert machine["next_service_date"] == "2026-03-02"

    # Add service record
    s_resp = client.post(
        "/api/v1/services",
        headers=headers,
        json={
            "machine_id": machine["id"],
            "service_date": "2026-03-10",
            "technician_name": "Arun",
            "description": "Oil change and seal check",
            "parts_replaced": "O-ring kit",
            "cost": 1500.50,
            "client_id": "sync-svc-001",
        },
    )
    assert s_resp.status_code == 201
    updated_machine = s_resp.json()["data"]["machine"]
    assert updated_machine["last_service_date"] == "2026-03-10"
    assert updated_machine["next_service_date"] == "2026-05-09"

    # Idempotent client_id prevents duplicate on retry
    s_dup = client.post(
        "/api/v1/services",
        headers=headers,
        json={
            "machine_id": machine["id"],
            "service_date": "2026-03-10",
            "technician_name": "Arun",
            "description": "Oil change and seal check",
            "client_id": "sync-svc-001",
        },
    )
    assert s_dup.status_code == 201
    assert len(client.get("/api/v1/services", headers=headers).json()["data"]) == 1


def test_breakdowns_lifecycle():
    _, headers = register_and_auth("brk@test.com")
    m = client.post(
        "/api/v1/machines",
        headers=headers,
        json={
            "name": "Air Compressor",
            "machine_code": "AC-01",
            "purchase_date": "2026-01-01",
            "service_interval_days": 90,
        },
    ).json()["data"]

    b = client.post(
        "/api/v1/breakdowns",
        headers=headers,
        json={
            "machine_id": m["id"],
            "breakdown_date": "2026-12-20",
            "issue_description": "Pressure valve leak",
            "severity": "high",
        },
    )
    assert b.status_code == 201
    bid = b.json()["data"]["id"]
    assert b.json()["data"]["repair_status"] == "open"

    upd = client.put(
        f"/api/v1/breakdowns/{bid}",
        headers=headers,
        json={
            "repair_status": "resolved",
            "repair_notes": "Replaced valve assembly",
            "resolution_date": "2026-12-22",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["data"]["repair_status"] == "resolved"
    assert upd.json()["data"]["resolution_date"] == "2026-12-22"


def test_reminders_upcoming_due_overdue_and_deduplication():
    _, headers = register_and_auth("rem@test.com")
    today = date(2026, 12, 29)

    cases = [
        ("Overdue Drill", "DR-01", (today - timedelta(days=33)).isoformat(), 30),   # overdue by 3 days
        ("DueToday Mill", "ML-01", (today - timedelta(days=30)).isoformat(), 30),   # due today
        ("Upcoming Saw", "SW-01", (today - timedelta(days=25)).isoformat(), 30),    # upcoming in 5 days
        ("Healthy Grinder", "GR-01", today.isoformat(), 30),                        # outside window
    ]
    for name, code, purchase, interval in cases:
        resp = client.post(
            "/api/v1/machines",
            headers=headers,
            json={
                "name": name,
                "machine_code": code,
                "purchase_date": purchase,
                "service_interval_days": interval,
            },
        )
        assert resp.status_code == 201

    gen1 = client.post(
        "/api/v1/notifications/generate",
        headers=headers,
        json={"reference_date": today.isoformat(), "reminder_days_before": 7},
    )
    assert gen1.status_code == 200
    data1 = gen1.json()["data"]
    assert data1["created_count"] == 3
    types = {n["type"] for n in data1["created"]}
    assert types == {"overdue", "due_today", "upcoming"}

    # Second run creates zero duplicates
    gen2 = client.post(
        "/api/v1/notifications/generate",
        headers=headers,
        json={"reference_date": today.isoformat(), "reminder_days_before": 7},
    )
    assert gen2.status_code == 200
    assert gen2.json()["data"]["created_count"] == 0
    assert gen2.json()["data"]["duplicate_skipped_count"] == 3

    # Dashboard reflects metrics accurately
    dash = client.get("/api/v1/dashboard", headers=headers)
    assert dash.status_code == 200
    d = dash.json()["data"]
    assert d["total_machines"] == 4
    assert d["unread_notifications"] == 3

    # Mark all read
    read_all = client.post("/api/v1/notifications/read-all", headers=headers)
    assert read_all.status_code == 200
    assert read_all.json()["data"]["updated_count"] == 3
