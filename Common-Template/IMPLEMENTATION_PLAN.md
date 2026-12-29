# WorkshopCare — 6-Hour MVP Implementation Plan

## Goal
Build a working, tested, offline-first **WorkshopCare** MVP across Supabase PostgreSQL, FastAPI, and Expo React Native TypeScript, reusing the `Common-Template/` layout and dedicated Commit-Agent.

## Six-Hour Schedule
| Time | Phase | Deliverable | Verification |
| :--- | :--- | :--- | :--- |
| 0:00 – 0:30 | Setup & Architecture | `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `.gitignore`, `.env.example`, Commit-Agent rules | Directory & config verified |
| 0:30 – 1:15 | Supabase Database | `supabase/migrations/001_initial_schema.sql` & `002_rls_policies.sql` | SQL syntax & policy review |
| 1:15 – 2:45 | FastAPI Backend | Modular FastAPI app, Auth/JWT, Machines, Services, Breakdowns, Reminders, Dashboard | `pytest` unit/integration tests |
| 2:45 – 4:15 | Expo Mobile App | Theme, Navigation, Auth, Dashboard, Machines, Servicing, Breakdowns, Notifications, Profile | `npx tsc --noEmit` |
| 4:15 – 5:15 | Offline Sync & Notifications | SQLite cache + pending sync queue + Expo local notification scheduler | Typecheck + logic verification |
| 5:15 – 6:00 | Testing, EAS & Release Docs | `eas.json`, `app.json`, `README.md`, test report, local commit checkpoint | Final report (push gated on approval) |

## Milestones & Acceptance Criteria
- **M1 — Foundation & Setup**: Clean Expo TS project in `Source-Code/`, FastAPI project in `backend/`, SQL migrations in `supabase/migrations/`.
- **M2 — Database & Security**: All 6 tables (`workshops`, `profiles`, `machines`, `service_records`, `breakdown_reports`, `notifications`), indexes, constraints, and RLS policies.
- **M3 — Backend API**: Health check, Auth, Dashboard, Machines, Services (auto-updating machine dates), Breakdowns, Timezone-aware deduplicated Reminders, Swagger docs at `/docs`.
- **M4 — Mobile UI**: 5-tab navigation (`Dashboard`, `Machines`, `Servicing`, `Notifications`, `Profile`) + Auth stack (`Login`, `Register`, `Forgot Password`) + Breakdown screens.
- **M5 — Offline & Reminders**: SQLite local tables, sync queue with conflict detection, Expo notification permission & rescheduling.
- **M6 — QA & Release**: Passing backend tests, clean TypeScript check, EAS APK/AAB build config, complete README, and final report.

## Risks & Mitigations
- **Live Supabase credentials not yet provided**: Backend supports a clean repository abstraction (`SupabaseRepository` when configured, plus in-memory/mock repository for automated `pytest` tests and local smoke testing).
- **Android JDK mismatch (`java` on PATH is JDK 8 while `JAVA_HOME` is JDK 17)**: Document explicit `JAVA_HOME` usage and prefer `eas build` for reproducible APK/AAB artifacts.
- **Push safety**: No `git push` runs without explicit user approval.
