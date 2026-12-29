# WorkshopCare — Application Architecture

## 1. Overview
**WorkshopCare** helps small workshops prevent unexpected machine breakdowns by tracking machines, servicing history, next service dates, breakdown reports, and maintenance reminders with offline-first mobile support.

- **Mobile Frontend**: React Native, Expo, TypeScript, Expo Router / React Navigation, SQLite (`expo-sqlite`), `expo-notifications`, Supabase JS Auth
- **Backend API**: Python, FastAPI, Pydantic v2, Supabase PostgreSQL / Auth REST client (`httpx` / `supabase-py`)
- **Database & Auth**: Supabase PostgreSQL with Row Level Security (RLS) + Supabase Auth (JWT)
- **Offline Storage**: Local SQLite cache + pending-sync action queue

---

## 2. Application Modules
1. **Authentication & Profiles (`auth`)**: Registration, login, logout, forgot password, JWT verification, workshop membership, role management (`owner`, `technician`).
2. **Workshops (`workshops`)**: Workshop profile, timezone configuration (`Asia/Kolkata` default), reminder intervals.
3. **Machines (`machines`)**: Machine CRUD, status tracking (`operational`, `due_soon`, `overdue`, `under_repair`, `retired`), automatic `next_service_date` computation.
4. **Service History (`services`)**: Record maintenance, parts replaced, cost, technician notes; automatically updates the parent machine's `last_service_date` and `next_service_date`.
5. **Breakdown Reports (`breakdowns`)**: Report breakdowns, severity (`low`, `medium`, `high`, `critical`), repair status (`open`, `in_progress`, `resolved`), repair notes, resolution date.
6. **Maintenance Reminders & Notifications (`notifications`)**: Identify upcoming/due/overdue machines using workshop timezone, deduplicated reminder generation, read/unread tracking, Expo local notification scheduling.
7. **Offline Sync (`offline`)**: SQLite caching for machines, service records, and breakdown reports; idempotent pending-sync queue with retry and conflict resolution (`server_wins` with user notice on version mismatch).
8. **Dashboard (`dashboard`)**: Live aggregated metrics from FastAPI (total machines, due soon, overdue, active breakdowns, upcoming maintenance).

---

## 3. User Roles & Permissions
| Capability | Owner | Technician |
| :--- | :---: | :---: |
| Manage workshop settings & timezone | Yes | No |
| View dashboard, machines, history, breakdowns, notifications | Yes | Yes |
| Create / update machines | Yes | Yes |
| Delete machines | Yes | No |
| Add / update service records | Yes | Yes |
| Delete service records | Yes | No |
| Create / update breakdown reports & repair status | Yes | Yes |
| Delete breakdown reports | Yes | No |
| Generate / view / mark notifications read | Yes | Yes |

All data is strictly isolated per `workshop_id` at both the **Supabase RLS layer** and the **FastAPI service layer**.

---

## 4. High-Level Architecture
```mermaid
flowchart LR
    Mobile["Expo React Native App (TS)"] --> LocalDB["SQLite Cache & Sync Queue"]
    Mobile --> SupaAuth["Supabase Auth (JWT)"]
    Mobile --> API["FastAPI Backend (Python)"]
    API --> Verify["JWT + Workshop/Role Guard"]
    Verify --> PG["Supabase PostgreSQL (RLS)"]
    API --> Reminders["Reminder Scheduler / Generator"]
```

---

## 5. Database Relationships (Supabase PostgreSQL)
```mermaid
erDiagram
    workshops ||--o{ profiles : "has members"
    workshops ||--o{ machines : "owns"
    machines ||--o{ service_records : "has history"
    machines ||--o{ breakdown_reports : "has breakdowns"
    workshops ||--o{ notifications : "receives"
    machines ||--o{ notifications : "triggers"
    profiles ||--o{ service_records : "performed by"
    profiles ||--o{ breakdown_reports : "reported by"
```

Core tables (defined in `supabase/migrations/001_initial_schema.sql`):
- `workshops`: `id`, `name`, `timezone`, `reminder_days_before`, `created_at`, `updated_at`
- `profiles`: `id` (FK `auth.users`), `workshop_id`, `full_name`, `email`, `role` (`owner` | `technician`), `created_at`, `updated_at`
- `machines`: `id`, `workshop_id`, `name`, `machine_code`, `model_number`, `purchase_date`, `service_interval_days`, `last_service_date`, `next_service_date`, `status`, `notes`, `version`, `created_at`, `updated_at`
- `service_records`: `id`, `workshop_id`, `machine_id`, `technician_id`, `technician_name`, `service_date`, `description`, `parts_replaced`, `cost`, `notes`, `client_id`, `created_at`, `updated_at`
- `breakdown_reports`: `id`, `workshop_id`, `machine_id`, `reported_by`, `breakdown_date`, `issue_description`, `severity`, `repair_status`, `repair_notes`, `resolution_date`, `client_id`, `created_at`, `updated_at`
- `notifications`: `id`, `workshop_id`, `machine_id`, `type` (`upcoming` | `due_today` | `overdue` | `breakdown`), `title`, `message`, `due_date`, `dedup_key`, `is_read`, `created_at`

---

## 6. REST API Endpoints (FastAPI `/api/v1`)
- `GET /health` — Service health check (public)
- `GET /api/v1/auth/me` — Current user profile + workshop info
- `POST /api/v1/auth/register` — Register user & workshop (or join workshop)
- `POST /api/v1/auth/login` — Exchange credentials via Supabase Auth
- `POST /api/v1/auth/logout` — Logout current session
- `GET /api/v1/dashboard` — Aggregated counts & upcoming maintenance list
- `GET /api/v1/machines` — List machines (search, status filter)
- `POST /api/v1/machines` — Create machine (computes `next_service_date`)
- `GET /api/v1/machines/{id}` — Machine details
- `PUT /api/v1/machines/{id}` — Update machine
- `DELETE /api/v1/machines/{id}` — Delete machine (`owner` only)
- `GET /api/v1/services` — List service records (filter by `machine_id`)
- `POST /api/v1/services` — Add service record + auto-update machine service dates
- `GET /api/v1/services/{id}` — Service record details
- `PUT /api/v1/services/{id}` — Update service record + recalculate dates
- `DELETE /api/v1/services/{id}` — Delete service record (`owner` only)
- `GET /api/v1/breakdowns` — List breakdowns (filter by `machine_id`, `status`)
- `POST /api/v1/breakdowns` — Create breakdown report
- `GET /api/v1/breakdowns/{id}` — Breakdown details
- `PUT /api/v1/breakdowns/{id}` — Update repair status/notes/resolution date
- `DELETE /api/v1/breakdowns/{id}` — Delete breakdown report (`owner` only)
- `GET /api/v1/notifications` — List notifications (`unread_only` filter)
- `POST /api/v1/notifications/generate` — Evaluate upcoming/due/overdue machines (deduplicated, timezone-aware)
- `PATCH /api/v1/notifications/{id}/read` — Mark notification as read
- `POST /api/v1/notifications/read-all` — Mark all workshop notifications as read

Standard response envelope:
```json
{
  "success": true,
  "message": "OK",
  "data": {},
  "errors": null
}
```

---

## 7. Offline-First Synchronization
1. Reads load immediately from SQLite when offline, then refresh from FastAPI when online.
2. Offline mutations (`create_machine`, `update_machine`, `create_service`, `create_breakdown`, `update_breakdown`) write optimistically to local SQLite and append to `sync_queue` with a unique `client_id` (UUID).
3. Connectivity changes trigger `syncPendingQueue()` sequentially:
   - Each item sends `client_id` so the backend avoids duplicate inserts.
   - HTTP `2xx` removes the queue item and updates the cached server record.
   - HTTP `409` / version mismatch logs the conflict, keeps the server copy, and marks the queue item `conflict` for user review.
   - Network failures leave the item `pending` with incremented `attempts`.
4. Never silently discard user data.

---

## 8. Notification Architecture
- **Server-side**: `POST /api/v1/notifications/generate` inspects machines in the workshop's configured timezone (`zoneinfo.ZoneInfo(workshop.timezone)`). Generates `upcoming` (within `reminder_days_before`), `due_today`, and `overdue` records keyed by `dedup_key = "{workshop_id}:{machine_id}:{type}:{due_date}"` with a PostgreSQL `UNIQUE` constraint to guarantee zero duplicates.
- **Client-side**: `expo-notifications` requests permission cleanly, schedules local reminders for upcoming/due/overdue machines, stores notification identifiers per `machine_id`, and cancels/reschedules them whenever a service record is added.

---

## 9. Security Requirements
- Zero secrets committed; `.env` files are gitignored; `.env.example` documents required keys.
- FastAPI verifies Supabase JWT signatures/sessions on every private route.
- Role-based guards enforce `owner`-only destructive operations.
- PostgreSQL RLS policies enforce `workshop_id` isolation on all tenant tables.
- Strict Pydantic v2 validation, CORS allow-list from environment, centralized exception handler that never leaks stack traces or secrets.
- Commit-Agent requires explicit approval before every `git push`.
