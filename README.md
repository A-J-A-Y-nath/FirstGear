# FirstGear – Driving School Management System

Complete web-based driving school operations platform with public website, role-based portals (**Owner / Super Admin**, **Office Staff**, **Instructor**, **Learner / Parent**), scheduling conflict prevention, lesson progress tracking, theory/simulator sessions, practice tests, RTO coordination, fleet maintenance/breakdowns, itemized billing separating school fees from government/RTO charges, hourly instructor payouts, Owner-only analytics, compliance alerts, support tickets, CSV import/export, and immutable audit logs.

## Architecture & Runtime Note

- **Live Preview / Unified Server**: React 19 + TypeScript + Vite + Tailwind CSS served by an Express REST API (`/api/v1/*`) in `server.ts` with an atomic persisted database at `data/firstgear_db.json` and protected uploads in `data/uploads/`.
- **Windows PostgreSQL + FastAPI Kit**: Included in `database/schema.sql` (normalized PostgreSQL DDL) and `backend/app/main.py` (`requirements.txt`, `.env.example`) for teams deploying against a local PostgreSQL 14+ instance on Windows 10/11.
- **No Backup Management Module**: Intentionally omitted per requirements (no backup dashboards or automated backup schedules).
- **No SMS/WhatsApp or Fake Government Integration**: Notifications are in-app (with SMTP email queueing when configured); RTO status is manually tracked.

## Initial Courses Seeded

1. **Two-Wheeler** — ₹3,500 (10 scooter lessons × 30 min + road-sign class)
2. **Car Learner** — ₹7,500 (20 car lessons × 45 min + home pickup + theory + 4 simulator sessions)
3. **Car + Licence** — ₹10,500 (Car Learner + licence application assistance + RTO test booking assistance + school car for test)
4. **Refresher** — ₹700 per 1-hour lesson
*(Plus editable `Trial Lesson` and `Extra Lesson` templates. Production starts with zero fake learners, payments, or enquiries.)*

## Implemented Modules

- Public Website (Home, About, Training & Courses, Services, Why Choose Us, How It Works, Contact Us, Login, Signup) with preserved course selection across auth
- Module 1: Enquiry & CRM (manual follow-ups, overdue/pending filters, direct conversion)
- Module 2: Learner Registration & Admission (Staff approval/rejection reason, protected docs, digital agreement)
- Module 3: Course Management (Owner-only pricing & package CRUD)
- Module 4: Lesson Scheduling (6 AM–8 PM, overlap & vehicle safety checks, expiring holds, 3-hr cancellation rule, day-before reminders)
- Module 5: Lesson Management & Progress (10 skills, 4 performance levels, single-time credit deduction, audited corrections)
- Module 6: Theory & Simulator Sessions (separate from practical hours)
- Module 7: Learner's Licence Practice Tests (timed MCQs, scoring, explanations, bank management, readiness disclaimer)
- Module 8: RTO Management (30-day wait & 6-month LL validity checks, test scheduling, Pass/Fail & retest)
- Module 9: Vehicle & Fleet Management (maintenance, fuel, instructor breakdown reports blocking unsafe vehicles, traffic fines)
- Module 10: Financial Management (separate school vs government/RTO fee accounting, GST settings, duplicate ref protection, Owner-only refund approval)
- Module 11: Instructor Compensation (hourly payouts from completed teaching hours, Owner-only authorization)
- Module 12: Reports & Analytics (Owner-only charts, date filters, CSV/Excel & print-to-PDF export)
- Module 13: Notifications (in-app + email queue flag)
- Module 14: Customer Support Tickets
- Module 15: Compliance & Document Expiry Alerts (Owner & Staff only, no auto emails)
- Module 16: System Settings (Owner-only, audited)
- Module 17: CSV Import & Export (Owner-only, duplicate detection)
- Module 18: Security & Audit Logs (scrypt password hashing, HMAC-SHA256 JWT in memory, RBAC on every endpoint, magic-byte file upload checks, immutable Owner-only audit trail)
- Module 19: Eligibility (DOB age calculation & category warnings)
- Module 20: Role-Specific Dashboards (live server data)
- Module 21: Responsive online-only web UI
- Module 22: Localhost & LAN ready (`0.0.0.0:3000`)

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000/login` to initialize the first **Owner** account (or set `INITIAL_OWNER_EMAIL` and `INITIAL_OWNER_PASSWORD` in `.env`).

## Running End-to-End API Workflow Tests

With the server running on a test port (e.g. `PORT=3100`), execute:

```bash
node tests/workflow_test.mjs
```

See `docs/WINDOWS_INSTALL.md` for Windows installation, LAN Wi-Fi access, and firewall configuration.
See `docs/DATA_CLEANUP_RESET.md` for manual cleanup/reset procedures and the ready-to-copy future deletion prompt.
