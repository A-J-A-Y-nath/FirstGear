# FirstGear — Scheduling, Availability, Instructor & Vehicle Management Module

Branch: `feature/scheduling-fleet`  
Backend module: `backend/app/modules/scheduling_fleet/`  
Frontend module: `frontend/src/modules/scheduling_fleet/`  
Migration: `backend/alembic/versions/0003_scheduling_fleet.py`

> **Verification Note:** This module has been implemented against the repository's shared contracts (`ApiResponse`, `GUID`, `TimestampMixin`, `apiClient`, `require_roles`). It must be run and verified against the real PostgreSQL 18 database (`alembic upgrade head` + `pytest`) before opening a Pull Request into `develop`.

---

## 1. Database Schema & Relationships

| Table | Purpose | Key Constraints |
| --- | --- | --- |
| `learner_scheduling_preferences` | 1:1 preferences per learner (`day_pattern`, `preferred_time_ranges`, `preferred_lessons_per_week`, `preferred_start_date`, `preferred_instructor_id`, `woman_instructor_preferred`, `home_pickup_required`, `pickup_location`) | Unique `learner_id`, FK to `learners.id` |
| `learner_availability_rules` | Recurring weekly availability (`day_of_week`, `start_time`, `end_time`, `preset_label`), stored independently from overrides | `0 <= day_of_week <= 6`, `start_time < end_time` |
| `learner_availability_overrides` | Date-specific overrides (`unavailable` or `available` with optional custom time ranges) | Time pair check constraint |
| `instructor_profiles` | Instructor details, `qualified_categories` JSON, `is_woman`, `employment_status`, `weekly_holiday_days`, `max_daily_lessons`, `supports_home_pickup` | Unique `employee_code` & `user_id` |
| `instructor_shifts` | Recurring weekly working shifts | `0 <= day_of_week <= 6`, `start_time < end_time` |
| `instructor_leaves` | Approved/pending leave and temporary unavailability (full-day or partial-day) | `start_date <= end_date` |
| `vehicles` | Fleet directory with registration, category, fuel, transmission, status, insurance/PUC/registration/service dates | Unique `registration_number` |
| `vehicle_maintenance_records` | Scheduled servicing, repairs, inspections, and costs | FK to `vehicles.id` |
| `vehicle_fuel_logs` | Fuel liters, cost, odometer, and station | `liters > 0`, `cost_inr >= 0` |
| `vehicle_breakdown_reports` | Breakdown logs triggering replacement proposals | FK to `vehicles.id` |
| `breakdown_reassignment_proposals` | Proposed vehicle swaps for future confirmed bookings after breakdown | FK to `vehicle_breakdown_reports.id`, `lesson_bookings.id` |
| `lesson_bookings` | Confirmed/completed/cancelled/rescheduled lessons (`car`, `scooter`, `theory`, `simulator`, `refresher`) | **PostgreSQL GiST exclusion constraints** (see below) |
| `lesson_booking_history` | Immutable audit trail of creation, cancellation, reschedule, breakdown, reassignment events | FK to `lesson_bookings.id` |
| `booking_change_requests` | Learner change/reschedule/cancel requests (e.g. from availability conflicts) | FK to `lesson_bookings.id` |

### PostgreSQL Concurrency & Conflict Protection

On PostgreSQL, `0003_scheduling_fleet.py` enables `btree_gist` and creates three `EXCLUDE USING gist` constraints on `lesson_bookings` for `status = 'confirmed'`:
1. `ex_lesson_bookings_no_instructor_overlap`: `(instructor_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)`
2. `ex_lesson_bookings_no_vehicle_overlap`: `(vehicle_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)` (when `vehicle_id IS NOT NULL`)
3. `ex_lesson_bookings_no_learner_overlap`: `(learner_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)`

In addition, `services.create_booking` and `services.reschedule_booking` acquire `SELECT ... FOR UPDATE` row locks on the learner, instructor, and vehicle rows in a consistent order inside the transaction.

---

## 2. Shared Service Integration Contracts

- **Lesson Credits (`integrations.py` -> `LessonCreditServiceContract`)**:  
  No independent credit ledger table is created. `SharedEnrollmentCreditAdapter` reads `enrollments.allocated_lesson_credits` minus confirmed/completed/no-show bookings and late-cancelled consumed bookings, returning structured `CreditTransactionResult` references.
- **Notifications (`integrations.py` -> `NotificationServiceContract`)**:  
  Emits structured notification events (`lesson_confirmed`, `vehicle_breakdown`, `vehicle_reassigned`) to affected learners and instructors.

---

## 3. API Contracts (`/api/v1/scheduling`)

### Learner Availability & Preferences
- `GET /learners/me/availability` (`learner_parent`)
- `PUT /learners/me/availability` (`learner_parent`) — never auto-modifies confirmed bookings; returns `conflicting_bookings`
- `GET /learners/{learner_id}/availability`
- `PUT /learners/{learner_id}/availability`
- `POST /learners/{learner_id}/availability/overrides`
- `DELETE /learners/{learner_id}/availability/overrides/{override_id}`

### Instructors, Shifts & Leave
- `GET /instructors` (optional `?category=car`)
- `POST /instructors` (`admin_owner`, `office_staff`)
- `GET /instructors/{instructor_id}`
- `PATCH /instructors/{instructor_id}` (`admin_owner`, `office_staff`)
- `PUT /instructors/{instructor_id}/shifts` (`admin_owner`, `office_staff`)
- `POST /instructors/{instructor_id}/leaves` (`admin_owner`, `office_staff`, `instructor`)
- `DELETE /instructors/{instructor_id}/leaves/{leave_id}` (`admin_owner`, `office_staff`)

### Vehicles, Maintenance, Fuel & Breakdowns
- `GET /vehicles` (`?category=&status=`)
- `POST /vehicles` (`admin_owner`, `office_staff`)
- `GET /vehicles/reminders` (`?days_ahead=30`)
- `GET /vehicles/{vehicle_id}`
- `PATCH /vehicles/{vehicle_id}` (`admin_owner`, `office_staff`)
- `GET / POST /vehicles/{vehicle_id}/maintenance`
- `GET / POST /vehicles/{vehicle_id}/fuel-logs`
- `GET /breakdowns`
- `POST /vehicles/{vehicle_id}/breakdowns` — marks vehicle `breakdown`, flags affected future bookings, proposes replacements, notifies users
- `POST /breakdowns/proposals/{proposal_id}/approve` (`admin_owner`, `office_staff`)
- `POST /breakdowns/{report_id}/resolve` (`admin_owner`, `office_staff`)

### Bookings, Suggestions & Change Requests
- `GET /bookings` (`date_from`, `date_to`, `learner_id`, `instructor_id`, `vehicle_id`, `lesson_type`, `status`)
- `POST /bookings/validate` — evaluates all 11 mandatory constraints
- `POST /bookings` — creates confirmed lesson with row locking & exclusion constraints
- `GET /bookings/{booking_id}`
- `POST /bookings/{booking_id}/cancel` — enforces the 3-hour cancellation rule (`>3h` restore, `<3h` consume, `school_initiated` waived)
- `POST /bookings/{booking_id}/reschedule` (`admin_owner`, `office_staff`)
- `GET /bookings/{booking_id}/history`
- `POST /suggestions` — returns ranked candidate slots for staff review (never auto-confirms)
- `GET / POST /change-requests` and `PATCH /change-requests/{request_id}`

---

## 4. Automatic Scheduling Suggestion Algorithm

1. Loads learner preferences (`preferred_instructor_id`, `woman_instructor_preferred`, `preferred_time_ranges`, `home_pickup_required`).
2. Filters active instructors qualified for the lesson category and active vehicles in `available`/`booked` status.
3. Steps through the requested date window in 30-minute increments inside school operating hours (`06:00–20:00`).
4. Runs `validate_booking_constraints` for every candidate `(date, time, instructor, vehicle)` tuple.
5. Ranks valid slots:
   - Base score: `50`
   - Preferred instructor match: `+30`
   - Woman instructor preference match: `+20`
   - Preferred time range match: `+15`
   - Instructor workload balance: up to `+10` (`max(0, 10 - day_load * 2)`)
   - Earlier date preference: up to `+5`
6. Returns top `max_suggestions` candidates for explicit review and confirmation.

---

## 5. Collaboration & Git Checklist

```powershell
# Check Alembic heads (merge if another developer added a sibling migration)
.\.venv\Scripts\python.exe -m alembic heads

# Apply migrations & verify tests against database
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m pytest tests/test_scheduling_fleet.py

# Frontend checks
cd ..\frontend
npm run lint
npm run build
```
