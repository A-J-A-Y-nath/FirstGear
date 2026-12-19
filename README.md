# FirstGear — Driving School Management System

FirstGear is a modular SaaS Driving School Management System foundation engineered for parallel development by four independent developers.

> **Current Stage**: Initial Architecture & Foundation Only.  
> Business modules (registration workflows, course management, lesson booking, instructor allocation, payments, attendance, and full reporting) are intentionally deferred so all four developers start from one stable, documented base.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, Vite, TypeScript, Tailwind CSS v4, Axios, React Router v7, Lucide Icons |
| **Backend** | Python 3.11+, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, PyJWT, bcrypt |
| **Database** | PostgreSQL (UUID primary keys, timezone-aware UTC timestamps) |
| **Live Preview Adapter** | Root `server.ts` (Express + Vite middleware implementing the identical `/api/v1` contract when PostgreSQL / Python pip are unavailable) |

---

## Roles & Unified Learner/Parent Design

FirstGear enforces **four** primary roles across both frontend navigation and backend authorization:

1. **`admin_owner`** (Developer 1) — Admin / Owner
2. **`office_staff`** (Developer 2) — Office Staff
3. **`instructor`** (Developer 3) — Instructor
4. **`learner_parent`** (Developer 4) — Learner / Parent

> **Design Rule**: Learner and Parent share **one** role (`learner_parent`), **one** account, **one** login flow, **one** permission set, and **one** dashboard. Do not add separate parent registration, authentication, roles, or progress-sharing links.

---

## Prerequisites

For full-stack local development with PostgreSQL:
- **Node.js** 20+ and npm (or Bun)
- **Python** 3.11+ with `pip` and `venv`
- **PostgreSQL** 15+ running locally (or reachable via `DATABASE_URL`)

---

## Quick Start (Full-Stack: FastAPI + PostgreSQL + React)

### 1. Create PostgreSQL Database

```sql
CREATE DATABASE firstgear_db;
CREATE USER firstgear_user WITH PASSWORD 'your_strong_local_password';
GRANT ALL PRIVILEGES ON DATABASE firstgear_db TO firstgear_user;
```

### 2. Backend Setup (`backend/`)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env with your real DATABASE_URL, JWT_SECRET_KEY, and INITIAL_ADMIN_* values
```

Generate a strong JWT signing secret:
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Apply Alembic database migrations:
```bash
alembic upgrade head
```

Initialize the first Admin/Owner account from `.env` (no hardcoded credentials):
```bash
python -m app.scripts.seed_admin
```

Start the FastAPI backend:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Interactive OpenAPI docs: `http://localhost:8000/docs`

### 3. Frontend Setup (`frontend/`)

In a second terminal:
```bash
cd frontend
npm install
cp .env.example .env
# Ensure VITE_API_BASE_URL=http://localhost:8000/api/v1
npm run dev
```

Frontend runs at `http://localhost:5173`.

---

## AI Studio / Root Preview Mode

This repository also includes a root Express + Vite middleware preview server (`server.ts`) so the frontend can be run on port `3000` inside environments without PostgreSQL or Python `pip`.

- Start: `npm run dev` (root)
- Build: `npm run build` (root)
- Type-check: `npm run lint` (root)

In preview mode:
- `/api/v1/auth/*` uses real `scrypt` password hashing, HS256 JWT signing, server-side logout revocation, and a one-time first-run Admin/Owner setup claim form when no admin exists yet.
- `/api/v1/health/db` **honestly reports `503 unavailable`** (`mode: "preview_memory_adapter"`) because PostgreSQL is not provisioned inside this container. Run `backend/` with PostgreSQL locally for persistent database storage.

---

## Authentication Strategy & Limitations

- Passwords are hashed using **bcrypt** (FastAPI) / **scrypt** (preview adapter) with per-user random salts.
- Access tokens are signed **HS256 JWTs** carrying `sub`, `role`, `jti`, `iat`, `exp`, and `type`.
- **Server-side logout invalidation**: `POST /api/v1/auth/logout` stores the token `jti` in PostgreSQL (`revoked_tokens`), immediately rejecting further requests with that token.
- **Token storage limitation**: The frontend stores the access token strictly in **JavaScript/React memory** (`frontend/src/utils/storage.ts`) rather than `localStorage` to protect against XSS token theft. A full browser refresh clears the session until an HttpOnly refresh-cookie flow is added in a future phase.

---

## Running Tests & Checks

### Backend Tests (requires Python venv + deps)
```bash
cd backend
pytest
```
Tests run against an isolated in-memory SQLite database via the cross-dialect `GUID` column type and verify health checks, invalid/valid login, `/auth/me`, logout token revocation, and RBAC boundaries for all four roles.

### Frontend Build & Type Check
```bash
npm run lint
npm run build
```

---

## Troubleshooting

- **`/api/v1/health/db` returns 503**: Confirm PostgreSQL is running, credentials in `backend/.env` match `DATABASE_URL`, and `psycopg[binary]` is installed.
- **CORS error in browser**: Add your exact frontend origin (e.g., `http://localhost:5173`) to `CORS_ALLOWED_ORIGINS` in `backend/.env` and restart FastAPI.
- **401 `TOKEN_EXPIRED` or `TOKEN_REVOKED`**: Sign in again to obtain a fresh access token.
- **403 `FORBIDDEN`**: Verify your authenticated user role matches the route’s `require_roles(...)` guard.
- **Alembic migration conflict**: Never edit a merged migration. Pull `main` / `develop`, run `alembic heads`, and coordinate `down_revision` before merging.

---

## Related Documentation

- [`PROJECT_STRUCTURE.md`](./PROJECT_STRUCTURE.md) — Monorepo layout, ownership, naming conventions, Alembic workflow, and Git branching strategy.
- [`API_CONTRACTS.md`](./API_CONTRACTS.md) — Versioned `/api/v1` endpoints, envelopes, pagination, errors, and frontend Axios integration rules.
