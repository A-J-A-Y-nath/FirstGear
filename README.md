# FirstGear — Driving School Management System

Build the digital backbone of a driving school that has outgrown WhatsApp and a whiteboard timetable.

FirstGear is a unified, modular SaaS Driving School Management System that takes a learner from the first phone call to the day they drive away with a licence. It is engineered for parallel development by four independent developers.

> **Current Stage**: Foundation + Public Learner/Parent Signup + Student & Enrollment Management Completed.  
> Authentication (including public Learner/Parent signup), RBAC, role-specific layouts/guards, health checks, and the full **Student & Enrollment Management** module (Enquiries/CRM, Learner Registration, Courses, Enrollments, and Private Documents) are implemented with PostgreSQL migrations, seed data, and tests. See **Implementation Status** below for what is done vs. upcoming.

---

## Implementation Status

### Completed
- **Core Platform Foundation**
  - FastAPI + SQLAlchemy 2.0 + Alembic + PostgreSQL backend with UUID primary keys and timezone-aware UTC timestamps
  - React 19 + Vite + TypeScript + Tailwind CSS v4 + Axios frontend with role-based navigation and protected routes
  - JWT authentication (`POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` with server-side `revoked_tokens` table)
  - First-run Admin/Owner setup (`GET /api/v1/auth/setup-status`, `POST /api/v1/auth/setup-admin`, CLI `seed_admin`) and Admin user directory (`GET/POST /api/v1/admin/users`)
  - API & PostgreSQL health checks (`GET /api/v1/health`, `GET /api/v1/health/db`)
- **Public Learner / Parent Self-Registration**
  - `POST /api/v1/auth/register` strictly assigns `role = learner_parent` server-side (Admin/Owner, Office Staff, and Instructor accounts remain Admin-provisioned)
  - Sign-up toggle on `/login` with confirm-password validation and automatic sign-in to `/learner-parent/dashboard`
- **Student & Enrollment Management Module** (`backend/app/modules/student_enrollment/` & `frontend/src/modules/student_enrollment/`)
  - **Enquiry & CRM**: Creation, editing, search/filters, sources (`call`, `whatsapp`, `walk_in`, `other`), statuses (`new`, `contacted`, `trial_scheduled`, `trial_completed`, `converted`, `lost`), follow-up history, overdue follow-up indicators, trial lesson scheduling/outcomes, and duplicate-safe **Convert to Enrollment** workflow
  - **Learner Registration**: Unique `FG-YYYY-NNNN` IDs, personal/contact/emergency/licence/pickup/preference fields, linked 1:1 to a unified `learner_parent` account, with restricted read-only access for assigned Instructors only
  - **Course Management**: Database-driven configurable courses with Admin add/edit/activate/deactivate; idempotently seeded with **Two-Wheeler** (₹3,500), **Car Learner** (₹7,500), **Car + Licence** (₹10,500), and **Refresher** (₹700/lesson)
  - **Course Enrollment**: Enrollment history, course assignment, locked fee snapshot, separate government fee estimate, initial payment metadata, and documented `Protocol` integration interfaces for **Finance** (`FIN-PENDING-...`) and **Lesson Credit Service** (`CRD-PENDING-...`)
  - **Learner Document Management**: Configurable document types, metadata stored in PostgreSQL, private filesystem storage via `DOCUMENT_STORAGE_DIR` (UUID filenames, path-traversal protection, MIME/size checks, SHA-256 checksums), review statuses (`pending`, `uploaded`, `verified`, `rejected`), and protected downloads (denied to Instructors)
  - Alembic migration `79e6c74001a4_add_student_enrollment_tables` verified across `upgrade` → `downgrade` → `upgrade`

### Upcoming (Deferred to Other Modules)
- Lesson scheduling, shifts (6 AM–8 PM), self-service rescheduling, `<3 hr` late cancellation rules, and double-booking prevention
- Mobile instructor post-lesson notes, progress tracking, and practice tests *(in progress on `feature/learning-finance`)*
- Full RTO lifecycle automation (30-day wait after LL, 6-month LL expiry alerts, test-day vehicle assignment, fail/pass workflows)
- Fleet management, service/insurance reminders, breakdowns, and traffic fine driver attribution
- GST invoicing, payment gateway integration, split payments/dues, instructor payouts, and owner analytics dashboards

---

## The Challenge & About FirstGear

FirstGear is a busy driving school in **Pune** training approximately **120 new learners per month**, from college students learning scooters to office workers learning their first car.

- **Fleet**: 12 dual-control cars (with an extra brake for the instructor) and 6 scooters
- **Team**: 10 instructors (morning and evening shifts) plus an office team handling enquiries, fees, and RTO paperwork
- **Goal**: Replace fragmented manual workflows with one unified platform for owners, office staff, instructors, and learners & parents

### Courses

| Course | Fee | Included |
| --- | --- | --- |
| **Two-Wheeler** | ₹3,500 | 10 riding lessons (30 min each) on a scooter + road signs class |
| **Car Learner** | ₹7,500 | 20 driving lessons (45 min each) in a dual-control car, home pick-up, theory classes + 4 simulator sessions |
| **Car + Licence** | ₹10,500 | Everything in Car Learner, plus licence form assistance, RTO test booking, and the school car on test day |
| **Refresher** | ₹700 / lesson | 1-hour lesson for licence holders rebuilding driving confidence |

### How Things Run Today (Problems to Solve)

- **Learner enquiries**: Arrive via phone calls, walk-ins, and WhatsApp — and get forgotten
- **Lesson timetable**: Written on a whiteboard and rearranged by phone every morning
- **Learner progress**: Kept in the instructor's head and lost when instructors change
- **Licence paperwork**: Photocopies in plastic folders, with RTO waiting periods and expiry dates easily missed
- **Revenue & car costs**: Scattered across notebooks and messages with no clear financial picture

---

## Operational Scenarios & Target Product Scope

These six real-world scenes define the functional requirements for the platform:

### 1. A Nervous Beginner Calls — *Enquiries, Trials & Enrollment*
A college student calls about scooter lessons, a nervous office worker asks for a car trial lesson first, and a father walks in to enroll his 18-year-old son.
- Capture lead details once: contact info, vehicle type, existing learner's licence status, and preferred pick-up time/location
- Convert trial learners directly into a full course without re-entering details
- Collect ID, address proof, and photos once, with a mobile-signed enrollment form
- Let any staff member search learners quickly and view their complete school history

### 2. The 7 AM Rush — *Scheduling, Shifts & Attendance*
At 7 AM Monday, 15 learners want a lesson before office or college, one instructor calls in sick, and one car is in the garage.
- Support operating hours from **6:00 AM to 8:00 PM** across morning and evening instructor shifts
- Handle **45-minute car lessons**, **30-minute scooter lessons**, home pick-up flags, and woman-instructor preferences
- Allow learners to view open slots, book or reschedule lessons, and receive day-before reminders
- Automatically count down course lessons (e.g., 20-lesson pack); cancellations **under 3 hours before** still consume a lesson
- Charge extra lessons after course completion at a configured rate (e.g., ₹450/lesson)
- **Strictly prevent double-booking** of the same instructor or the same vehicle at the same time

### 3. Clutch, Brake & the Hill Start — *Progress, Practice Tests & Handoffs*
A learner on lesson 12 of 20 struggles with reverse parking and hill starts while their instructor goes on leave; ten learners take their online learner's licence test next week.
- Fast mobile post-lesson notes recording what was practised and skill ratings
- Instant visibility into learner progress for any covering instructor — and for the parent paying for the course (unified account)
- Mobile practice tests on road signs and traffic rules with readiness tracking ahead of the real learner's licence test

### 4. From Learner's Licence to Test Day — *RTO Lifecycle Tracking*
Most learners join without a licence. After receiving a learner's licence, they must wait **at least 30 days** before the RTO driving test, and the learner's licence **expires after 6 months**.
- Track every learner end-to-end from documents collected through driving test passed
- Proactive reminders so waiting periods and 6-month learner's licence expiries are never missed
- Assign the learner the same car they practised in on test day
- Automate follow-ups: failed test → extra lessons + retest booking; passed test → review request + next course offer

### 5. "Car 7 Won't Start!" — *Fleet, Maintenance & Breakdowns*
At 6:15 AM Car 7 won't start with a learner waiting at their gate, another car is due for service, a scooter's insurance expires next week, and a red-light fine arrives for an unknown driver.
- Centralize vehicle papers, insurance, service schedules, and fuel costs with advance due-date reminders
- Escalate breakdowns immediately to the right staff, reassign affected lessons to another vehicle, and notify learners in time
- Trace every traffic fine back to whoever was driving at that time using lesson/trip history
- Surface repeat-breakdown vehicles for the owner

### 6. The Owner, at the End of the Month — *Billing, Payouts & Analytics*
Revenue comes from course fees, extra lessons, licence services, and refresher lessons across **cash, card, and UPI**, with many learners paying half upfront and half before their test.
- Clear **GST billing** separating government/RTO licence fees from the school's own service fees
- Track partial payments, pending balances, and instructor payouts calculated by hours taught
- **Today / This Week / This Month** owner dashboards covering income per course, running cost per vehicle, first-try pass rate, and enquiry-to-enrollment conversion — with shareable reports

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

| Role | Owner | Target Operational Responsibilities |
| --- | --- | --- |
| **`admin_owner`** | Developer 1 | User/role management, GST billing & payouts, fleet overview & breakdown costs, owner analytics & shareable reports, course/pricing settings |
| **`office_staff`** | Developer 2 | Enquiries & trial conversions, learner KYC/documents, scheduling & reassignment, RTO pipeline & expiry alerts, payments & dues |
| **`instructor`** | Developer 3 | Daily schedule & shift view, mobile post-lesson skill notes, readiness sign-off, vehicle breakdown/issue reporting |
| **`learner_parent`** | Developer 4 | Self-service booking/rescheduling, day-before reminders, live progress & lesson balance, LL practice tests, invoices, test status & reviews |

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
CREATE USER firstgear_user WITH LOGIN PASSWORD 'your_strong_local_password';
GRANT ALL PRIVILEGES ON DATABASE firstgear_db TO firstgear_user;
```

### 2. Backend Setup (`backend/`)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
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

Seed the default FirstGear courses (4) and document types (6) *(idempotent)*:
```bash
python -m app.modules.student_enrollment.seed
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
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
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
Tests run against an isolated in-memory SQLite database via the cross-dialect `GUID` column type (**8 passing tests**) covering health checks, invalid/valid login, public Learner/Parent signup, `/auth/me`, logout token revocation, RBAC boundaries, course seeding/management, enquiry CRM & duplicate-safe conversion, instructor scoping, and private document upload/download/verification.

### Frontend Build & Type Check
```bash
cd frontend
npm run lint
npm run build
```

---

## Troubleshooting

- **`/api/v1/health/db` returns 503**: Confirm PostgreSQL is running, credentials in `backend/.env` match `DATABASE_URL`, and `psycopg[binary]` is installed.
- **`role "firstgear_user" is not permitted to log in`**: Grant login permission in PostgreSQL as a superuser (`ALTER ROLE firstgear_user WITH LOGIN;`).
- **CORS error in browser**: Add your exact frontend origin (e.g., `http://localhost:5173` or `http://127.0.0.1:5173`) to `CORS_ALLOWED_ORIGINS` in `backend/.env` and restart FastAPI.
- **401 `TOKEN_EXPIRED` or `TOKEN_REVOKED`**: Sign in again to obtain a fresh access token.
- **403 `FORBIDDEN`**: Verify your authenticated user role matches the route's `require_roles(...)` guard.
- **Alembic migration conflict**: Never edit a merged migration. Pull `main` / `develop`, run `alembic heads`, and coordinate `down_revision` before merging.

---

## Related Documentation

- [`PROJECT_STRUCTURE.md`](./PROJECT_STRUCTURE.md) — Monorepo layout, ownership, naming conventions, Alembic workflow, and Git branching strategy.
- [`API_CONTRACTS.md`](./API_CONTRACTS.md) — Versioned `/api/v1` endpoints, envelopes, pagination, errors, and frontend Axios integration rules.
- [`backend/app/modules/student_enrollment/README.md`](./backend/app/modules/student_enrollment/README.md) — Student & Enrollment API matrix, role permissions, storage configuration, and Finance/Credit integration contracts.
