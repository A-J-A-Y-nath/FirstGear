# Student & Enrollment Management Module

Backend module path: `backend/app/modules/student_enrollment/`  
Frontend module path: `frontend/src/modules/student_enrollment/`  
API prefix: `/api/v1`  
Git branch: `feature/student-enrollment`

---

## Sub-Modules

1. **Enquiry & CRM Management** — Leads, sources (`call`, `whatsapp`, `walk_in`, `other`), lifecycle statuses (`new`, `contacted`, `trial_scheduled`, `trial_completed`, `converted`, `lost`), follow-up history, overdue indicators, trial lessons, and duplicate-safe **Convert to Enrollment** workflow.
2. **Learner Registration** — Unique learner IDs (`FG-YYYY-NNNN`), full profile & emergency/pickup/licence metadata, linked 1:1 to a single unified `learner_parent` account.
3. **Course Management** — Configurable database-backed courses (never hardcoded in React) seeded with FirstGear's initial four offerings (`two_wheeler`, `car_learner`, `car_licence`, `refresher`).
4. **Course Enrollment** — Locked fee snapshot, separate `govt_fee_estimate_inr`, initial payment metadata, and documented handoffs to shared **Finance** and **Lesson Credit** interfaces (`interfaces.py`).
5. **Learner Document Management** — Configurable document types (`document_type_configs`), metadata in PostgreSQL (`learner_documents`), binaries stored securely on disk using UUID filenames (`DOCUMENT_STORAGE_DIR`), SHA-256 checksums, review statuses (`pending`, `uploaded`, `verified`, `rejected`), and protected downloads.

---

## Seed Default Courses & Document Types

```powershell
cd E:\FirstGear\backend
.\.venv\Scripts\python.exe -m app.modules.student_enrollment.seed
```

---

## API Endpoints & Permissions

| Endpoint | Method | Allowed Roles | Description |
| --- | --- | --- | --- |
| `/api/v1/student-enrollment/staff-options` | `GET` | `admin_owner`, `office_staff` | Minimal staff/instructor options for dropdowns |
| `/api/v1/courses` | `GET` | Authenticated | Paginated course catalog (`include_inactive` for admin/staff) |
| `/api/v1/courses/{course_id}` | `GET` | Authenticated | Course detail |
| `/api/v1/courses` | `POST` | `admin_owner` | Create course |
| `/api/v1/courses/{course_id}` | `PATCH` | `admin_owner` | Update course pricing, duration, count, services |
| `/api/v1/courses/{course_id}/toggle-active` | `POST` | `admin_owner` | Activate/deactivate course |
| `/api/v1/enquiries/summary` | `GET` | `admin_owner`, `office_staff` | Counts by status + overdue follow-up count |
| `/api/v1/enquiries` | `GET` | `admin_owner`, `office_staff` | Searchable, filterable, paginated enquiries |
| `/api/v1/enquiries` | `POST` | `admin_owner`, `office_staff` | Create enquiry |
| `/api/v1/enquiries/{enquiry_id}` | `GET` | `admin_owner`, `office_staff` | Detail with follow-ups & trial lessons |
| `/api/v1/enquiries/{enquiry_id}` | `PATCH` | `admin_owner`, `office_staff` | Update enquiry details/status/follow-up date |
| `/api/v1/enquiries/{enquiry_id}/follow-ups` | `POST` | `admin_owner`, `office_staff` | Log contact history & next follow-up |
| `/api/v1/enquiries/{enquiry_id}/trials` | `POST` | `admin_owner`, `office_staff` | Schedule trial lesson |
| `/api/v1/enquiries/{enquiry_id}/trials/{trial_id}` | `PATCH` | `admin_owner`, `office_staff` | Update trial outcome & feedback |
| `/api/v1/enquiries/{enquiry_id}/convert` | `POST` | `admin_owner`, `office_staff` | Convert enquiry → Learner + optional Enrollment (reuses existing learner if already converted) |
| `/api/v1/learners` | `GET` | `admin_owner`, `office_staff`, `instructor` (scoped) | Instructors see **only assigned learners** via restricted `LearnerInstructorRead` |
| `/api/v1/learners/me` | `GET` | `learner_parent`, `admin_owner` | Caller's own linked learner profile |
| `/api/v1/learners/me` | `PATCH` | `learner_parent` | Update permitted self-service fields only |
| `/api/v1/learners` | `POST` | `admin_owner`, `office_staff` | Register learner (optional account creation/linking) |
| `/api/v1/learners/{learner_id}` | `GET` | `admin_owner`, `office_staff`, assigned `instructor`, owning `learner_parent` | Learner detail (restricted schema for instructors) |
| `/api/v1/learners/{learner_id}` | `PATCH` | `admin_owner`, `office_staff` | Update full learner profile |
| `/api/v1/enrollments` | `GET` | Authenticated (scoped) | Staff see all; learners see own; instructors see assigned |
| `/api/v1/enrollments` | `POST` | `admin_owner`, `office_staff` | Enroll learner & invoke Finance/Credit interfaces |
| `/api/v1/enrollments/{enrollment_id}` | `GET` | Authorized per role | Enrollment detail |
| `/api/v1/enrollments/{enrollment_id}` | `PATCH` | `admin_owner`, `office_staff` | Update status, instructor, finance ref, notes |
| `/api/v1/document-types` | `GET` | Authenticated | Configurable document type catalog |
| `/api/v1/document-types` | `POST`, `PATCH` | `admin_owner` | Add/edit/activate/deactivate document types |
| `/api/v1/documents` | `GET` | `admin_owner`, `office_staff` | Paginated document verification queue |
| `/api/v1/learners/{learner_id}/documents` | `GET`, `POST` | `admin_owner`, `office_staff`, owning `learner_parent` | List or upload private documents (instructors denied) |
| `/api/v1/documents/{document_id}/download` | `GET` | `admin_owner`, `office_staff`, owning `learner_parent` | Protected private download (instructors denied) |
| `/api/v1/documents/{document_id}/status` | `PATCH` | `admin_owner`, `office_staff` | Verify or reject (reason required) document |

---

## Integration Contracts (`interfaces.py`)

- **Finance Billing Adapter (`FinanceBillingAdapter`)**: Receives enrollment charge snapshot (`course_fee_inr`, `govt_fee_estimate_inr`, `discount_inr`, `initial_payment_*`) and returns `FinanceSyncResult(invoice_ref, sync_status)`. Currently wired to `PendingFinanceBillingAdapter` (`FIN-PENDING-...`, `pending_integration`).
- **Lesson Credit Adapter (`LessonCreditServiceAdapter`)**: Receives `(enrollment_id, learner_id, course_code, lesson_count, lesson_duration_minutes)` and returns `CreditAllocationResult(allocated_credits, allocation_ref)`. Currently wired to `PendingLessonCreditServiceAdapter` (`CRD-PENDING-...`). No independent credit balance/deduction system lives here.

## Environment Variables (Optional)

- `DOCUMENT_STORAGE_DIR`: Absolute path for private document storage (defaults to `<backend>/storage/documents`). Add `backend/storage/` to `.gitignore` so uploaded documents are never committed.
