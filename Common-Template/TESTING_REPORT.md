# WorkshopCare — Testing & Verification Report

## Backend Automated Tests (`pytest`)
Executed with `C:\Users\acer\AppData\Local\Python\pythoncore-3.14-64\python.exe -m pytest -v Common-Template/backend/tests/test_api.py`:

| Test Case | Status | Verified Behavior |
| :--- | :---: | :--- |
| `test_health_endpoint` | PASS | `/health` returns `200`, `success: true`, `status: healthy` |
| `test_auth_login_me_logout_and_unauthorized` | PASS | Rejects unauthenticated `401`, registers, verifies `/me`, revokes token on logout, logs back in |
| `test_rbac_and_workshop_isolation` | PASS | Workshop 2 receives `404` on Workshop 1 machine; technician gets `403` on delete; owner gets `200` |
| `test_machine_crud_and_service_history_updates_next_date` | PASS | Auto-calculates `next_service_date`, updates machine dates after service, deduplicates `client_id` retries |
| `test_breakdowns_lifecycle` | PASS | Creates breakdown (`open`), updates to `resolved` with notes and resolution date |
| `test_reminders_upcoming_due_overdue_and_deduplication` | PASS | Classifies `overdue`, `due_today`, `upcoming`, skips duplicates (`created_count: 0`, `duplicate_skipped_count: 3`), verifies dashboard & `read-all` |

**Result**: `6 passed, 1 warning` (Starlette `httpx` deprecation warning).

## Frontend / Mobile Checks
| Check | Status | Notes |
| :--- | :---: | :--- |
| Expo TS project & navigation scaffolded | PASS | All screens, services, SQLite offline sync & notification scheduler created |
| `npm install` (`Common-Template/Source-Code/`) | PASS | Added 934 packages (audited 935 packages) |
| `npx tsc --noEmit` | PASS | Exit code `0`, 0 errors (fixed literal union typing in `src/components/UI.tsx`) |
| Mobile screenshots | NOT CAPTURED | Requires live Expo device/emulator/web server |
| Android APK build (local Gradle) | PASS | `BUILD SUCCESSFUL in 2m 36s` — `Common-Template/apk/workshopcare-1.0.0.apk` (70.38 MB / 73,803,095 bytes), built with JDK 17 + NDK 26.1.10909125 (`-x lintVitalAnalyzeRelease -x lintVitalRelease`) |
| Android AAB build | NOT RUN | Use `eas build --platform android --profile production` after `eas login` |

## Security & Release Hygiene
| Check | Status |
| :--- | :---: |
| `.gitignore` blocks `.env`, `node_modules/`, `.expo/`, `.venv/`, `__pycache__/`, `*.log` | PASS |
| Commit-Agent updated to require explicit approval before `git push` | PASS |
| No secrets or API keys committed | PASS |
| No unapproved `git push` performed | PASS |
