# Network Control Center — local development

This Next.js application is the web dashboard for the local-first Personal Network Platform.

## Start the frontend

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

The dashboard expects the FastAPI backend at `http://127.0.0.1:8000` by default.

## Start the backend

In the companion Python repository:

```bash
python -m pip install -r requirements.txt
PLATFORM_DATABASE_PATH=./data/platform.sqlite3 uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Then open http://localhost:3000.

## Current Phase 1 scope

- API health indicator.
- Create and list workspaces.
- Create and list campaign drafts.
- Local API integration.
- Responsive dashboard shell.

LinkedIn account session management, dynamic qualification rules, CRM import/export, conversation history and agent controls are later phases.

## Safety

The application prepares and tracks workflows. External LinkedIn actions remain user-controlled. The UI must not implement automated sending, human-impersonation behaviour or restriction bypass. Never commit local CRM databases, session data, personal workbooks or environment secrets.
