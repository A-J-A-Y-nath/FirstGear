# FirstGear — Official User Manual & Operations Guide

**Version:** 1.0  
**Updated:** December 2026  
**Audience:** Owner / Super Admin, Office Staff, Instructors, and Learners / Parents  
**PDF File:** `docs/FirstGear_User_Manual.pdf` (also downloadable inside the app at `/api/v1/manual/pdf`)

## Table of Contents

- [1. Getting Started & First-Run Setup](#getting-started)
- [2. User Roles & Permissions Matrix](#roles-permissions)
- [3. Public Website, Enquiries & CRM](#public-enquiries)
- [4. Learner Registration, Documents & Eligibility](#learners-admissions)
- [5. Courses, Enrollments & Automatic Invoicing](#courses-enrollments)
- [6. Lesson Scheduling & Conflict Prevention](#scheduling)
- [7. Lessons, Skill Progress & Theory / Simulator](#progress-theory)
- [8. Practice Tests & RTO Management](#practice-rto)
- [9. Vehicles & Fleet Management](#fleet)
- [10. Finance: Invoices, Payments, Refunds & Payouts](#finance-payouts)
- [11. Reports, Compliance, Users, Imports & Settings](#reports-admin)
- [12. Notifications, Support Tickets & Account](#notifications-support)
- [13. Troubleshooting, FAQ & Quick Reference](#troubleshooting-faq)

---

## 1. Getting Started & First-Run Setup

*Overview of FirstGear, public pages vs. the authenticated portal, and how to initialize the first Owner account.*
**Roles:** All Roles | **Route:** `/login`

FirstGear is a complete web-based driving school management platform designed around four strictly separated roles: Owner / Super Admin, Office Staff, Instructor, and Learner / Parent.

The public website is accessible without signing in and covers Home, About Us, Training & Courses, Services, Why Choose Us, How It Works, Contact Us, Sign In, and Learner Signup. Course selections made on the public website are preserved when a learner signs up or signs in.

Authentication sessions keep access tokens strictly in browser memory (never in localStorage or sessionStorage) and every API endpoint validates role permissions on the server.

### Step-by-Step Procedure

1. Start the application using npm run dev (or open the hosted FirstGear URL) and go to http://localhost:3000.
2. Open Sign In (/login). On a brand-new installation with no Owner account yet, the first-run setup screen lets you create the primary Owner / Super Admin account once. After that, public Owner setup locks permanently.
3. Sign in as Owner, then open Staff & Instructors (/app/users) to create Office Staff and Instructor accounts. Learners and Parents register themselves through Learner Signup (/signup).
4. Open System Settings (/app/settings) to confirm school name, address, phone, operating hours (default 6:00 AM to 8:00 PM), lesson durations, GST configuration, invoice prefix (default FG), and cancellation rules.

> **Important Account Rules:** Only the Owner can create Office Staff and Instructor accounts. Learners and Parents can register publicly, but their admission remains Pending until Office Staff or the Owner approves it.

---

## 2. User Roles & Permissions Matrix

*Exact access boundaries enforced across both the navigation menu and server-side API endpoints.*
**Roles:** Owner, Staff, Instructor, Learner

Every account belongs to exactly one of the four roles. Unauthorized requests are blocked by the server (HTTP 403 Forbidden), even if someone tries to open a restricted URL directly.

| Module / Action | Owner | Office Staff | Instructor | Learner |
| --- | --- | --- | --- | --- |
| Public Website & Course Browsing | Yes | Yes | Yes | Yes |
| Enquiries & CRM Follow-ups | Full | Full | No | Submit via Contact |
| Learner Approvals & Documents | Full | Full | View Assigned | Own Profile & Docs |
| Course Creation & Pricing | Full | View Only | No | Browse & Request |
| Enrollments & Lesson Credits | Full | Activate & Add Extra | No | Request & View Own |
| Lesson Scheduling | Full | Full | View & Manage Own | Request & View Own |
| Attendance & Skill Progress | Full | View & Audit | Record Assigned | View Own Progress |
| Theory & Simulator Sessions | Full | Full | Assigned Sessions | View Own |
| Practice Tests (MCQ) | Full + Bank Edit | View & Bank Edit | No | Take Tests & History |
| RTO Records & Test Dates | Full | Full | View Relevant | Track Own Status |
| Vehicles, Maintenance & Fines | Full | Full | View & Report Issues | No |
| Invoices & Payments | Full + Refunds | Create & Verify | No | View Own & Submit Ref |
| Refund Approval | Approve / Reject | Request Only | No | No |
| Instructor Payouts | Calculate & Authorize | No | View Own | No |
| Reports & Analytics | Full (Owner Only) | No | No | No |
| Compliance & Expiry Alerts | Full | Full | No | No |
| Support Tickets | Full | Full | Own Tickets | Own Tickets |
| Staff / Users, CSV, Audit, Settings | Full (Owner Only) | No | No | No |

---

## 3. Public Website, Enquiries & CRM

*Capturing walk-in, phone, and website leads, logging manual follow-ups, and converting enquiries directly into learners.*
**Roles:** Owner, Office Staff | **Route:** `/app/enquiries`

Visitors who submit the Contact Us form or explore courses automatically feed into the Enquiries & CRM workspace. Office Staff and the Owner can also log walk-in or phone enquiries manually.

FirstGear uses manual follow-up tracking (no automated SMS or WhatsApp blasts). Use the Pending and Overdue filters each morning to contact prospective learners on time.

### Step-by-Step Procedure

1. Open Enquiries & CRM (/app/enquiries) from the left sidebar.
2. Click New Enquiry to record a lead name, phone, email, preferred course, source, and next follow-up date.
3. Click Follow Up on any open enquiry to log call notes, update status, and schedule the next follow-up date.
4. When the learner is ready to join, click Convert to Learner. Enter their date of birth and temporary password to create their Learner account, Learner profile, and initial active course enrollment in one step.

---

## 4. Learner Registration, Documents & Eligibility

*Separating public account signup from course admission, verifying documents securely, and reviewing age eligibility.*
**Roles:** Owner, Office Staff, Instructor (View), Learner (Own) | **Route:** `/app/learners`

Account registration and course admission are intentionally separate. A newly registered learner starts with registration status Pending until Office Staff or the Owner reviews their profile and documents.

FirstGear calculates learner age from date of birth (DOB) and displays category eligibility warnings based on system defaults: 16 years for gearless two-wheelers, 18 years for geared two-wheelers, and 18 years for cars.

When a learner is approved and meets the minimum age requirements, both their Registration Status and Age & Eligibility indicators reflect Approved automatically. Underage learners display clear warnings for manual review.

### Step-by-Step Procedure

1. Learners sign up at /signup, complete their profile (DOB, address, emergency contact), accept the digital enrollment agreement, and upload identity/address/LL documents (PDF, JPG, or PNG).
2. Office Staff or Owner opens Learners & Admissions (/app/learners) and clicks Review on the learner row.
3. Download and inspect uploaded documents, then click Verify or Reject on each file. File uploads are validated server-side by MIME type and file signature (magic bytes).
4. Update Registration Status to Approved (or Rejected with a clear rejection reason) and save. Confirm Learner’s Licence (LL) number, issue date, and expiry date when available.

- Allowed document formats: PDF, JPEG, and PNG (protected downloads require an authenticated session).
- Digital enrollment agreements record version (v1.0) and acceptance timestamp.
- Instructors can view assigned learner details for teaching and safety, without access to financial records.

---

## 5. Courses, Enrollments & Automatic Invoicing

*Managing course packages, approving enrollment requests, tracking lesson credits, and launching payment immediately after approval.*
**Roles:** Owner (Manage Pricing), Office Staff (Activate), Learner (Request & Pay) | **Route:** `/app/courses`

Only the Owner can create, edit, activate, deactivate, or reprice courses. Four core packages are seeded by default, alongside editable Trial Lesson (Rs. 400) and Extra Lesson templates.

When a learner submits an enrollment request, its status starts as Requested. Once Office Staff or the Owner clicks Activate, FirstGear switches the enrollment to Active, unlocks lesson credits, notifies the learner, and automatically creates a single itemized Unpaid invoice if one does not already exist.

### Step-by-Step Procedure

1. Learner opens Courses & Pricing (/app/courses), clicks Request Enrollment on a course, accepts the agreement, and submits. Status shows Requested.
2. Office Staff or Owner locates the row in Enrollments & Lesson Credits and clicks Activate.
3. FirstGear changes status to Active and automatically generates one itemized invoice (e.g., FG-2026-1001) covering the school course fee plus GST if enabled. Re-activating or adding extra lessons never creates duplicate invoices.
4. The Payment column immediately displays the invoice status (Unpaid, Partially Paid, or Paid), invoice number, and remaining balance.
5. Learners click Pay Now and Staff/Owner click Record Payment to jump directly to Invoices & Payments (/app/finance) with the payment modal opened automatically. Once paid, the button changes to View Receipt.
6. For any older Active enrollment created before auto-invoicing, Staff/Owner can click Generate Invoice directly on that row.

| Course Package | Code | Default Fee | Included Training |
| --- | --- | --- | --- |
| Two-Wheeler | TW-BASIC | Rs. 3,500 | 10 scooter lessons (30 min) + 1 road-sign class |
| Car Learner | CAR-LRN | Rs. 7,500 | 20 car lessons (45 min) + home pickup + theory + 4 sim |
| Car + Licence | CAR-LIC | Rs. 10,500 | Car Learner + licence & RTO test assistance + test car |
| Refresher | REF-1HR | Rs. 700 / lesson | 1-hour practical session for licensed drivers |

> **Extra Lessons:** Use +1 Extra Lesson on an Active enrollment to grant additional training credits when a learner needs extra practice before their RTO test.

---

## 6. Lesson Scheduling & Conflict Prevention

*Operating-hour enforcement, instructor/vehicle double-booking checks, vehicle safety locks, expiring holds, and cancellation rules.*
**Roles:** Owner, Office Staff, Instructor, Learner | **Route:** `/app/scheduling`

Lessons operate within configured school hours (default 6:00 AM to 8:00 PM) on active working days. The server rejects overlapping bookings for the same instructor, learner, or vehicle.

Vehicles marked Under Maintenance, Out of Service, or flagged with an active Instructor breakdown report are automatically blocked from new bookings until cleared by Staff or the Owner.

### Step-by-Step Procedure

1. Open Lesson Scheduling (/app/scheduling).
2. Click Request Lesson (Learner) or Schedule Lesson (Staff/Owner), choose the enrollment, date, start time, instructor, vehicle, and optional pickup location.
3. Review any conflict warning displayed by the server and pick an open slot if needed.
4. Office Staff or Owner approves pending requests. Unconfirmed holds expire automatically after the configured hold window (default 120 minutes).
5. Cancellations made less than 3 hours before the lesson start time follow the late-cancellation policy configured in System Settings.

---

## 7. Lessons, Skill Progress & Theory / Simulator

*Recording attendance, evaluating 10 core driving skills, atomic credit deduction, and separating theory/simulator hours from road hours.*
**Roles:** Owner, Office Staff, Instructor, Learner (View Own) | **Route:** `/app/progress`

Instructors record lesson attendance and completion from Lessons & Progress (/app/progress). Practical lesson credit deduction happens atomically exactly once per completed lesson, preventing accidental double-deductions.

Theory classes and driving simulator sessions are tracked separately in Theory & Simulator (/app/theory-simulator) so they never consume practical on-road lesson credits.

- Ten assessed driving skills cover vehicle controls, steering, clutch/brake balance, lane discipline, traffic signs, junctions, reversing, parking, hill starts, and hazard awareness.
- Four performance levels: Needs Practice, Developing, Proficient, and Test Ready.
- Every manual correction to attendance or completed lesson counts is captured in the Owner-only Audit Logs.

---

## 8. Practice Tests & RTO Management

*Timed Learner’s Licence MCQ preparation and manual tracking of official RTO test readiness, dates, attempts, and results.*
**Roles:** Owner, Office Staff, Instructor (RTO View), Learner | **Route:** `/app/practice-tests`

Learners can take timed multiple-choice practice tests covering road signs, traffic rules, and safe driving at Practice Tests (/app/practice-tests). Results display scores, correct answers, and explanations immediately. Practice tests include a readiness disclaimer confirming they are study aids and not an official government examination.

RTO Management (/app/rto) tracks each learner’s application status manually (FirstGear does not claim direct integration with government portals). When a course includes licence assistance, an RTO record is initialized automatically upon enrollment.

- Minimum LL waiting period check: default 30 days between Learner’s Licence issue date and permanent driving test eligibility.
- LL validity check: default 6 months from issue date; expired or expiring licences are flagged clearly.
- Track attempt numbers, scheduled test date, Pass / Fail / Pending results, remarks, and recommended extra lessons for retests.

---

## 9. Vehicles & Fleet Management

*Managing vehicles, service/insurance/PUC expiry dates, fuel logs, traffic fines, and instructor breakdown safety locks.*
**Roles:** Owner, Office Staff, Instructor | **Route:** `/app/fleet`

Keep every scooter and dual-control car registered in Vehicles & Fleet (/app/fleet) with registration number, category (TWO_WHEELER or CAR), status, insurance expiry, fitness/RC expiry, PUC expiry, and next service date.

### Step-by-Step Procedure

1. Owner or Staff adds vehicles and updates maintenance logs, fuel expenses, and traffic fines.
2. Instructors who encounter a mechanical or safety issue open Vehicles & Fleet and click Report Breakdown. Describe the issue and submit.
3. Reporting a breakdown immediately flags the vehicle and blocks new lesson bookings until Office Staff or the Owner resolves the issue and restores the vehicle to Active.

---

## 10. Finance: Invoices, Payments, Refunds & Payouts

*Itemized billing separating school revenue from government/RTO pass-through fees, duplicate reference protection, refund approval, and instructor payouts.*
**Roles:** Owner (Full), Office Staff (Invoices/Payments), Instructor (Own Payouts), Learner (Own) | **Route:** `/app/finance`

FirstGear enforces strict separation between school training revenue and official government / RTO pass-through fees. Government/RTO line items are NEVER taxed with GST and are excluded from school revenue totals in Owner reports.

Payments include duplicate transaction reference protection: submitting an already-recorded UTR or receipt reference is rejected automatically by the server.

### Step-by-Step Procedure

1. Auto-generated invoices appear immediately when an enrollment is activated. To add RTO pass-through fees or ad-hoc charges, Staff or Owner clicks Generate Invoice on /app/finance and fills in School Fee Amount and Government / RTO Fee separately.
2. Learners open Invoices & Payments (/app/finance) — or click Pay Now from their enrollment row — and submit their payment amount and unique transaction reference (status: Pending Verification).
3. Office Staff or Owner verifies submitted payments from the invoice receipt view (or records UPI, Cash, Card, Bank Transfer, or Online Gateway payments directly).
4. For refunds, Office Staff can submit a Refund Request with a reason. Only the Owner can click Approve or Reject on refund requests.
5. Open Instructor Payouts (/app/payouts) as Owner to calculate hourly compensation from completed teaching hours and authorize payouts. Instructors can view only their own payout history.

> **Printing Official Receipts:** Click Receipt on any invoice row to inspect line items, GST breakdown, payment history, and use Print Receipt to save or print a clean copy.

---

## 11. Reports, Compliance, Users, Imports & Settings

*Owner-only business analytics, document expiry monitoring, CSV bulk imports/exports, immutable audit trail, and school configuration.*
**Roles:** Owner (Full), Office Staff (Compliance Only) | **Route:** `/app/reports`

Reports & Analytics (/app/reports) is restricted exclusively to the Owner role. View revenue breakdowns (School Revenue, Government/RTO Collected, Refunds, Net School Revenue), enrollment trends, lesson completion rates, and date-range filters. Export reports to CSV/Excel or use Print / PDF.

Compliance & Alerts (/app/compliance) surfaces expiring learner licences, vehicle insurance, PUC certificates, fitness dates, and instructor documents for Owner and Staff review (no automated emails are sent).

- Staff & Instructors (/app/users): Owner creates Staff and Instructor accounts, configures hourly payout rates, specializations, and shifts.
- Import & Export (/app/imports): Owner imports CSV data with built-in duplicate detection and exports school records safely.
- Audit Logs (/app/audit-logs): Immutable chronological record of logins, user creation, approvals, enrollments, invoices, payments, refunds, payouts, settings, and lesson edits.
- System Settings (/app/settings): Owner configures school branding, hours, lesson durations, age rules, LL wait/validity limits, cancellation window, GST percentage, and invoice prefix.

---

## 12. Notifications, Support Tickets & Account

*In-app alerts with unread badges, complaint/support ticket tracking, and password/profile management.*
**Roles:** All Roles | **Route:** `/app/notifications`

- Notifications (/app/notifications): Shows alerts for enrollment approvals, generated invoices, payment updates, lesson confirmations, RTO updates, and completed courses. Unread count appears beside the bell icon and sidebar link.
- Support Tickets (/app/support): Any user can submit a complaint, billing query, or scheduling ticket and attach supporting files. Office Staff and the Owner reply, update status, and resolve tickets.
- My Account (/app/account): View your profile details and update your password securely (minimum 8 characters, stored using scrypt hashing).

---

## 13. Troubleshooting, FAQ & Quick Reference

*Common operational questions, hosting tips, and data safety reminders for daily driving school operations.*
**Roles:** All Roles

| Question / Issue | Resolution |
| --- | --- |
| Approved learner still shows Pending eligibility | Refresh once after saving; eligible learners (16+ gearless, 18+ geared/car) update to Approved automatically when Registration Status is Approved. |
| No invoice appears for an older Active enrollment | Open Courses & Pricing (/app/courses) as Staff/Owner and click Generate Invoice on that row. New activations create one invoice automatically. |
| Payment rejected as duplicate reference | Every payment requires a unique receipt/UTR reference. Verify whether the payment was already logged under Invoices & Payments. |
| Vehicle missing from booking slots | Check Vehicles & Fleet (/app/fleet). Vehicles under maintenance or with an open breakdown report are locked until cleared by Staff or Owner. |
| Staff cannot see Reports, Audit Logs, or Refunds | By design, business reports, audit logs, pricing edits, user creation, CSV imports, settings, and refund approvals are restricted strictly to the Owner role. |
| Data storage & Windows local hosting | Live preview stores records atomically in data/firstgear_db.json with uploads in data/uploads/. For Windows 10/11 PostgreSQL + FastAPI setup, see docs/WINDOWS_INSTALL.md and scripts/*.bat. |
| Access from office phones/tablets on Wi-Fi | The server binds to 0.0.0.0:3000 so authorized devices on the same LAN can connect using http://<PC-IP>:3000 once allowed through Windows Firewall. |
| Backup Management module missing? | Intentionally omitted per project specification. Standard OS/file-level copies of data/ can be taken by your administrator when needed. |
