# FirstGear Project Structure & Developer Workflow

This document defines the monorepo boundaries, shared interfaces, naming conventions, database rules, Alembic migration workflow, and Git collaboration model for the four FirstGear developers.

---

## 1. Monorepo Directory Layout

```text
/
├── backend/                     # Python FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL
│   ├── alembic/                 # Database schema migrations
│   │   ├── env.py               # Reads DATABASE_URL from app settings & model_registry
│   │   └── versions/
│   │       └── 0001_initial_users_and_tokens.py
│   ├── app/
│   │   ├── core/                # Shared config, security, roles, exceptions, pagination
│   │   ├── db/                  # SQLAlchemy Base, GUID/Timestamp mixins, session, model_registry
│   │   ├── models/              # Shared ORM models (User, RevokedToken)
│   │   ├── schemas/             # Shared Pydantic envelopes & auth/user schemas
│   │   ├── services/            # Shared auth & user services
│   │   ├── api/
│   │   │   ├── deps.py          # Reusable get_current_user, require_roles, require_permission
│   │   │   └── v1/
│   │   │       ├── router.py    # Central router registry
│   │   │       ├── health.py    # /health, /health/db
│   │   │       └── auth.py      # /auth/login, /auth/me, /auth/logout, /auth/setup-*
│   │   ├── modules/             # Independent developer-owned backend modules
│   │   │   ├── admin/           # Developer 1
│   │   │   ├── office_staff/    # Developer 2
│   │   │   ├── instructor/      # Developer 3
│   │   │   └── learner_parent/  # Developer 4 (ONE shared role)
│   │   ├── scripts/
│   │   │   └── seed_admin.py    # Env-driven CLI admin account initializer
│   │   ├── utils/
│   │   │   └── datetime.py      # UTC timezone-aware helpers
│   │   └── main.py              # FastAPI app factory
│   ├── tests/                   # pytest test suite (health, auth, RBAC)
│   ├── .env.example
│   ├── alembic.ini
│   ├── pyproject.toml
│   └── requirements.txt
│
├── frontend/                    # React + Vite + Tailwind CSS v4 + Axios + React Router
│   ├── src/
│   │   ├── auth/                # AuthContext, useAuth, ProtectedRoute, RoleGuard
│   │   ├── components/ui/       # Centralized reusable UI component library
│   │   ├── config/              # env.ts, roles.ts, navigation.ts
│   │   ├── hooks/               # Shared hooks (useSidebar, useHealthStatus)
│   │   ├── layouts/             # AppShell, Sidebar, TopHeader
│   │   ├── modules/             # Independent developer-owned frontend modules
│   │   │   ├── admin/           # Developer 1
│   │   │   ├── office_staff/    # Developer 2
│   │   │   ├── instructor/      # Developer 3
│   │   │   └── learner_parent/  # Developer 4 (ONE shared role)
│   │   ├── pages/               # Shared pages (Login, Account, Unauthorized, NotFound, Placeholder)
│   │   ├── routes/
│   │   │   └── AppRoutes.tsx    # Central protected route registry
│   │   ├── services/            # Centralized Axios instance & shared API services
│   │   ├── types/               # Shared TypeScript interfaces (api, auth, navigation)
│   │   ├── utils/               # cn, format (UTC -> local), in-memory token store
│   │   ├── index.css            # Centralized FirstGear Tailwind v4 theme tokens
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── src/                         # Thin root preview entry mounting frontend/src (no duplication)
├── server.ts                    # Express + Vite preview adapter matching /api/v1 contracts
├── package.json                 # Root preview runner & build scripts
├── API_CONTRACTS.md
├── PROJECT_STRUCTURE.md
└── README.md
```

---

## 2. Module Ownership Matrix

| Developer | Module | Role Code | Frontend Path | Backend Path |
| --- | --- | --- | --- | --- |
| **Developer 1** | Admin / Owner | `admin_owner` | `frontend/src/modules/admin/` | `backend/app/modules/admin/` |
| **Developer 2** | Office Staff | `office_staff` | `frontend/src/modules/office_staff/` | `backend/app/modules/office_staff/` |
| **Developer 3** | Instructor | `instructor` | `frontend/src/modules/instructor/` | `backend/app/modules/instructor/` |
| **Developer 4** | Learner / Parent | `learner_parent` | `frontend/src/modules/learner_parent/` | `backend/app/modules/learner_parent/` |

> **Important**: Learner and Parent share **one** role (`learner_parent`), **one** account, **one** authentication flow, **one** permission set, and **one** dashboard.

---

## 3. Shared Files — Change Carefully (PR Review Required)

Do **not** modify these files casually on feature branches. Never introduce competing auth, DB sessions, Axios instances, layouts, or UI primitives.

**Backend shared files:**
- `backend/app/core/config.py`, `security.py`, `roles.py`, `exceptions.py`, `pagination.py`
- `backend/app/db/base.py`, `session.py`
- `backend/app/db/model_registry.py` *(only add import lines for new module models)*
- `backend/app/api/deps.py`
- `backend/app/api/v1/router.py` *(only register a new top-level module router)*
- `backend/app/main.py`

**Frontend shared files:**
- `frontend/src/services/apiClient.ts`
- `frontend/src/auth/*`
- `frontend/src/layouts/*`
- `frontend/src/components/ui/*`
- `frontend/src/index.css` *(centralized FirstGear palette & typography tokens)*
- `frontend/src/config/roles.ts`, `navigation.ts` *(update via coordinated PR when adding routes)*
- `frontend/src/routes/AppRoutes.tsx` *(register new module pages inside your RoleGuard)*

---

## 4. Naming & Coding Conventions

| Area | Convention |
| --- | --- |
| Python files, functions, variables | `snake_case` |
| Database tables & columns | `snake_case` (plural table names, e.g. `users`, `revoked_tokens`) |
| API JSON fields | `snake_case` (e.g. `full_name`, `created_at`, `page_size`) |
| React components & files | `PascalCase` (e.g. `AdminDashboardPage.tsx`) |
| JS/TS variables, hooks, functions | `camelCase` (`useAuth`, `formatUtcDateTime`) |
| Primary keys | UUID v4 via `UUIDPrimaryKeyMixin` (`GUID()` type) |
| Timestamps | Timezone-aware UTC (`DateTime(timezone=True)`), `created_at` & `updated_at` on all applicable entities. Convert to local time only in the frontend UI. |
| Foreign keys | `<referenced_table_singular>_id` (e.g. `user_id`) |

---

## 5. Brand Design System Tokens

All modules must use the official FirstGear monochromatic purple cascade defined in `frontend/src/index.css`:

| Token Name | Hex | Usage |
| --- | --- | --- |
| Deep Royal Mulberry | `#48235C` | Sidebar background, dark anchor panels, primary brand identity |
| Regency Violet | `#6E3481` | Primary buttons, active nav states, focus rings, key links |
| Wisteria Orchid | `#A569BD` | Charts, highlights, hover borders, secondary icons |
| Lilac Mist | `#E8DDF0` | Hairline borders, dividers, subtle supporting surfaces |
| Pastel Lavender | `#F6ECFA` | Soft background wash, secondary button surfaces, notices |

Use crisp white (`#FFFFFF`) cards on the `#FAF7FC` canvas for readable contrast. Do not wrap every element in purple backgrounds.

---

## 6. Alembic Migration Workflow

1. Add or edit SQLAlchemy models inside `backend/app/modules/<your_module>/models.py`.
2. Import the new model class in `backend/app/db/model_registry.py`.
3. Pull the latest `develop` (or `main`) branch before creating a migration.
4. Generate a migration:
   ```bash
   cd backend
   alembic revision --autogenerate -m "add_<module>_<description>"
   ```
5. Review the generated file in `backend/alembic/versions/` manually (confirm UUID types, indexes, FKs, UTC timestamps, and `downgrade()`).
6. Apply and test upgrade + downgrade locally:
   ```bash
   alembic upgrade head
   alembic downgrade -1
   alembic upgrade head
   ```
7. **Never** edit an already-merged migration file. If two developers create parallel migrations, rebase and update `down_revision` (or create a merge revision via `alembic merge`).

---

## 7. Git Branching & Pull-Request Workflow

- **`main`**: Protected stable integration branch. Never commit unfinished work directly to `main`.
- **`develop`**: Shared integration branch for testing combined modules before promoting to `main`.
- **Feature branches**: Create independent branches per developer/module:
  - Developer 1: `git checkout -b feat/admin-<topic>`
  - Developer 2: `git checkout -b feat/office-staff-<topic>`
  - Developer 3: `git checkout -b feat/instructor-<topic>`
  - Developer 4: `git checkout -b feat/learner-parent-<topic>`

### Recommended PR Checklist
1. Changes stay inside your assigned `modules/<role>/` directory (shared file edits called out explicitly).
2. Reuses shared `apiClient`, `require_roles`, `ApiResponse`, pagination, and UI components.
3. Database changes include a reviewed Alembic migration.
4. `pytest` (backend) and `npm run lint && npm run build` (frontend) pass.
5. PR reviewed by at least one other developer before merging into `develop` / `main`.
