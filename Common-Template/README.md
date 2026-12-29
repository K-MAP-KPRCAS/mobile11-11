# WorkshopCare

**WorkshopCare** helps small workshops prevent unexpected machine breakdowns by tracking machines, servicing history, next service dates, breakdown reports, and maintenance reminders with offline-first mobile support.

## Project Structure
```text
Common-Template/
├── ARCHITECTURE.md            # System architecture, ER diagram, API & sync design
├── IMPLEMENTATION_PLAN.md     # 6-hour MVP roadmap
├── TESTING_REPORT.md          # Actual test execution results (PASS / FAIL / NOT RUN)
├── supabase/
│   ├── README.md              # Migration & RLS verification queries
│   └── migrations/
│       ├── 001_initial_schema.sql
│       └── 002_rls_policies.sql
├── backend/                   # Python FastAPI REST API
│   ├── .env.example
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py
│   │   ├── core/              # config, responses, security
│   │   ├── models/            # Pydantic schemas
│   │   ├── services/          # repository & maintenance logic
│   │   └── api/routes/        # health, auth, dashboard, machines, services, breakdowns, notifications
│   └── tests/test_api.py
├── Source-Code/               # Expo React Native TypeScript mobile app
│   ├── .env.example
│   ├── app.json
│   ├── eas.json
│   ├── package.json
│   ├── tsconfig.json
│   ├── App.tsx
│   └── src/                   # components, context, screens, services, theme, types
└── setup/                     # Dedicated Commit-Agent (explicit approval before push)
```

## 1. Supabase Setup
1. Create a Supabase project.
2. Run [001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) and [002_rls_policies.sql](supabase/migrations/002_rls_policies.sql) in the SQL Editor.
3. Run the verification queries in [supabase/README.md](supabase/README.md).

## 2. Backend Setup (FastAPI)
```powershell
cd Common-Template/backend
Copy-Item .env.example .env
# Fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_JWT_SECRET
# (Or set STORAGE_BACKEND=memory for local testing without Supabase)
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```
- Health check: `GET http://localhost:8000/health`
- Swagger docs: `http://localhost:8000/docs`
- Tests: `python -m pytest -v tests/test_api.py`

## 3. Mobile App Setup (Expo React Native TypeScript)
```powershell
cd Common-Template/Source-Code
Copy-Item .env.example .env
npm install
npx tsc --noEmit
npx expo start
```

## 4. Android Builds (EAS)
```powershell
cd Common-Template/Source-Code
# Preview APK
npm run build:apk     # eas build --platform android --profile preview
# Production AAB (Play Store)
npm run build:aab     # eas build --platform android --profile production
```
> Note: Ensure `JAVA_HOME` points to JDK 17 (`C:\src\jdk17`) for any local Android Gradle commands.

## 5. Git & Commit-Agent Safety
- The dedicated Commit-Agent lives in `Common-Template/setup/`.
- **Explicit user approval is required before every `git push` to GitHub.**
