# FirstGear – Driving School Management System

Complete web-based driving school operations platform with a public-facing website, role-based portals (**Owner / Super Admin**, **Office Staff**, **Instructor**, **Learner / Parent**), scheduling conflict prevention, lesson progress tracking, theory/simulator sessions, practice tests, RTO coordination, fleet maintenance & breakdowns, itemized billing separating school fees from government/RTO charges, hourly instructor payouts, Owner-only analytics, compliance alerts, support tickets, CSV import/export, and immutable audit logs.

---

## Architecture & Runtime

- **Unified Full-Stack Server (Default)**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 served alongside an Express REST API (`/api/v1/*`) in [`server.ts`](./server.ts), persisting atomically to `data/firstgear_db.json` with protected uploads under `data/uploads/`.
- **Windows PostgreSQL + FastAPI Kit (Optional)**: Provided in [`database/schema.sql`](./database/schema.sql) (normalized PostgreSQL DDL) and [`backend/app/main.py`](./backend/app/main.py) (`backend/requirements.txt`, `backend/.env.example`) for deployments backed by a local PostgreSQL 14+ instance on Windows 10/11.
- **Role Design**: **Learner / Parent** intentionally share one unified role, account, and dashboard.
- **Intentional Scope Rules**:
  - **No Backup Management Module** (no backup dashboards or automated backup schedules).
  - **No SMS/WhatsApp or Fake Government Integration** (notifications are in-app, with optional SMTP email queueing; RTO status is manually tracked).

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Recharts, Lucide Icons |
| **Unified API Server** | Node.js, Express 4, `tsx`, Zod 4, PDFKit (manual PDF generation) |
| **Persistence (Default)** | Atomic JSON store (`data/firstgear_db.json`) + private file uploads (`data/uploads/`) |
| **PostgreSQL / FastAPI Kit** | Python 3.11+, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 14+ (`psycopg`) |

---

## Project Structure

```text
FirstGear/
├── src/                      # React frontend
│   ├── assets/images/        # Driving school course & hero photography
│   ├── auth/                 # AuthContext (in-memory JWT)
│   ├── components/ui/        # Shared UI primitives
│   ├── layouts/              # PublicLayout & DashboardLayout
│   ├── pages/
│   │   ├── public/           # PublicPages & AuthPages (Login / Signup)
│   │   └── app/              # Enquiries, Learners/Courses, Scheduling/Fleet, Learning/RTO,
│   │                         #   Finance/Reports, Admin/Support, Dashboard, User Manual
│   ├── api.ts                # Centralized /api/v1 API client
│   └── types.ts              # Shared frontend TypeScript types
├── server.ts                 # Unified Express + Vite server entry point (0.0.0.0:3000)
├── server/                   # REST API routes, security, middleware, store, PDF generator
│   └── routes/               # authRoutes, coreOpsRoutes, schedulingRoutes, learningFinanceRoutes
├── shared/                   # Shared manual content (manualContent.ts)
├── database/schema.sql       # Normalized PostgreSQL DDL schema
├── backend/                  # Optional FastAPI + PostgreSQL deployment kit
├── scripts/                  # Windows setup/start/stop .bat scripts, DB reset, PDF generator
├── docs/                     # User Manual (MD & PDF), Windows Install, Data Cleanup/Reset
└── tests/workflow_test.mjs   # End-to-end API workflow tests
```

---

## Initial Courses Seeded

1. **Two-Wheeler** — ₹3,500 (10 scooter lessons × 30 min + road-sign class)
2. **Car Learner** — ₹7,500 (20 car lessons × 45 min + home pickup + theory + 4 simulator sessions)
3. **Car + Licence** — ₹10,500 (Car Learner + licence application assistance + RTO test booking assistance + school car for test)
4. **Refresher** — ₹700 per 1-hour lesson

*(Plus editable `Trial Lesson` and `Extra Lesson` templates. Production starts with zero fake learners, payments, or enquiries.)*

---

## Implemented Modules

- **Public Website** — Home, About, Training & Courses, Services, Why Choose Us, How It Works, Contact Us, Login, and Signup with preserved course/service selection across authentication
- **Module 1: Enquiry & CRM** — Manual follow-ups, overdue/pending filters, and direct conversion
- **Module 2: Learner Registration & Admission** — Staff approval/rejection with reason, protected documents, and digital agreement
- **Module 3: Course Management** — Owner-only pricing & package CRUD
- **Module 4: Lesson Scheduling** — 6 AM–8 PM slots, overlap & vehicle safety checks, expiring holds, 3-hour cancellation rule, and day-before reminders
- **Module 5: Lesson Management & Progress** — 10 skills, 4 performance levels, single-time credit deduction, and audited corrections
- **Module 6: Theory & Simulator Sessions** — Tracked separately from practical driving hours
- **Module 7: Learner's Licence Practice Tests** — Timed MCQs, scoring, explanations, question bank management, and readiness disclaimer
- **Module 8: RTO Management** — 30-day wait & 6-month LL validity checks, test scheduling, Pass/Fail & retest workflows
- **Module 9: Vehicle & Fleet Management** — Maintenance, fuel logs, instructor breakdown reports blocking unsafe vehicles, and traffic fines
- **Module 10: Financial Management** — Separate school vs. government/RTO fee accounting, GST settings, duplicate reference protection, and Owner-only refund approval
- **Module 11: Instructor Compensation** — Hourly payouts from completed teaching hours (Owner-only authorization)
- **Module 12: Reports & Analytics** — Owner-only charts, date filters, CSV/Excel & print-to-PDF export
- **Module 13: Notifications** — In-app alerts + optional email queue flag
- **Module 14: Customer Support Tickets**
- **Module 15: Compliance & Document Expiry Alerts** — Owner & Staff only (no automated external emails)
- **Module 16: System Settings** — Owner-only, audited
- **Module 17: CSV Import & Export** — Owner-only with duplicate detection
- **Module 18: Security & Audit Logs** — `scrypt` password hashing, HMAC-SHA256 JWT in memory, RBAC on every endpoint, magic-byte file upload checks, and immutable Owner-only audit trail
- **Module 19: Eligibility** — DOB age calculation & vehicle-category warnings
- **Module 20: Role-Specific Dashboards** — Live server-backed data
- **Module 21: Responsive Web UI** — Desktop, tablet, and mobile friendly
- **Module 22: Localhost & LAN Ready** — Listens on `0.0.0.0:3000`
- **Built-in User Manual** — In-app page + downloadable PDF (`docs/FirstGear_User_Manual.pdf`)

---

## Quick Start

### Windows PowerShell / Terminal

```powershell
npm install --legacy-peer-deps
npm run dev
```

*(Uses `--legacy-peer-deps` to avoid peer-dependency conflicts with Vite 8 / TypeScript 7. `react-is` is included for Recharts bundling.)*

- **Public Website & App**: `http://localhost:3000`
- **Login / First-Time Owner Setup**: `http://localhost:3000/login`

Set up the first **Owner** account directly at `/login`, or copy `.env.example` to `.env` and configure `INITIAL_OWNER_EMAIL`, `INITIAL_OWNER_NAME`, and `INITIAL_OWNER_PASSWORD`.

### Windows Batch Shortcuts (`scripts/`)

- `scripts\setup_windows.bat` — Guided Windows setup
- `scripts\start_firstgear.bat` — Start FirstGear
- `scripts\stop_firstgear.bat` — Stop running FirstGear processes
- `scripts\start_backend.bat` / `scripts\start_frontend.bat` — Start optional FastAPI kit / frontend separately

---

## Useful Commands & Checks

```powershell
npm run lint                  # TypeScript type-check (tsc --noEmit)
npm run build                 # Production Vite build (dist/)
npm run preview               # Preview built frontend
node tests/workflow_test.mjs  # End-to-end API workflow tests (with server running, e.g. PORT=3100)
```

### Optional FastAPI + PostgreSQL Kit (`backend/`)
Copy `backend/.env.example` to `backend/.env` and note the variable names:
- `DATABASE_URL`
- `JWT_SECRET`
- `ACCESS_TOKEN_EXPIRE_MINUTES`
- `INITIAL_OWNER_NAME`, `INITIAL_OWNER_EMAIL`, `INITIAL_OWNER_PASSWORD`
- `CORS_ALLOWED_ORIGINS`

---

## Documentation

- [`docs/USER_MANUAL.md`](./docs/USER_MANUAL.md) — Complete user manual ([PDF version](./docs/FirstGear_User_Manual.pdf))
- [`docs/WINDOWS_INSTALL.md`](./docs/WINDOWS_INSTALL.md) — Windows installation, LAN Wi-Fi access, and firewall configuration
- [`docs/DATA_CLEANUP_RESET.md`](./docs/DATA_CLEANUP_RESET.md) — Manual cleanup/reset procedures and reset prompt
- [`database/schema.sql`](./database/schema.sql) — Normalized PostgreSQL DDL schema
