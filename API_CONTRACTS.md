# FirstGear API Contracts (`/api/v1`)

All backend endpoints are versioned under `/api/v1` and return consistent JSON envelopes using `snake_case` field names and ISO-8601 UTC timestamps.

---

## 1. Standard Response Envelopes

### Success Response
```json
{
  "success": true,
  "data": {},
  "message": "Optional human-readable message.",
  "meta": {
    "timestamp": "2026-12-18T12:00:00+00:00"
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Invalid email address or password.",
    "details": null
  },
  "meta": {
    "timestamp": "2026-12-18T12:00:00+00:00"
  }
}
```

### Validation Error (`422 Unprocessable Entity`)
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "One or more request fields failed validation.",
    "details": [
      {
        "field": "email",
        "message": "value is not a valid email address"
      }
    ]
  },
  "meta": {
    "timestamp": "2026-12-18T12:00:00+00:00"
  }
}
```

---

## 2. Standard Pagination Format

Query parameters:
- `page` (integer, default `1`, min `1`)
- `page_size` (integer, default `20`, min `1`, max `100`)

Response `data` shape:
```json
{
  "page": 1,
  "page_size": 20,
  "total": 42,
  "items": []
}
```

---

## 3. HTTP Status Code Conventions

| Status | Meaning |
| --- | --- |
| `200 OK` | Request succeeded |
| `201 Created` | Resource created |
| `400 Bad Request` | Malformed request or domain error |
| `401 Unauthorized` | Missing, invalid, expired, or revoked Bearer token |
| `403 Forbidden` | Authenticated, but role lacks required permission |
| `404 Not Found` | Endpoint or entity not found |
| `409 Conflict` | Duplicate resource (e.g., email already exists) |
| `422 Unprocessable Entity` | Request payload validation failed |
| `500 Internal Server Error` | Unexpected server failure |
| `503 Service Unavailable` | Dependent service (e.g. PostgreSQL) unavailable |

---

## 4. Health-Check Endpoints

### `GET /api/v1/health`
Verifies API availability (no auth required).

**200 OK**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "FirstGear API",
    "version": "1.0.0",
    "environment": "development"
  },
  "message": "API service is reachable.",
  "meta": { "timestamp": "2026-12-18T12:00:00+00:00" }
}
```

### `GET /api/v1/health/db`
Executes `SELECT 1` against PostgreSQL (no auth required).

- **200 OK** when PostgreSQL is connected (`status: "connected"`).
- **503 Service Unavailable** when PostgreSQL is unreachable (`status: "unavailable"`). In AI Studio preview mode, returns `mode: "preview_memory_adapter"` honestly stating PostgreSQL is not provisioned.

---

## 5. Authentication Endpoints

Protected endpoints require header:
```http
Authorization: Bearer <access_token>
```

### `GET /api/v1/auth/setup-status`
Returns whether the database has zero Admin/Owner accounts and whether one-time web bootstrap is enabled.

**200 OK**
```json
{
  "success": true,
  "data": {
    "requires_initial_admin": true,
    "setup_enabled": true
  },
  "meta": { "timestamp": "2026-12-18T12:00:00+00:00" }
}
```

### `POST /api/v1/auth/setup-admin`
One-time initial Admin/Owner creation (only permitted when zero `admin_owner` users exist and `ALLOW_FIRST_RUN_ADMIN_SETUP=true`).

**Request**
```json
{
  "full_name": "School Owner",
  "email": "owner@drivingschool.com",
  "password": "StrongPassword!123"
}
```
Returns `201 Created` with `UserRead`, or `409 Conflict` (`ADMIN_ALREADY_EXISTS`) once locked.

### `POST /api/v1/auth/login`
Authenticates email + password and issues a signed JWT access token.

**Request**
```json
{
  "email": "owner@drivingschool.com",
  "password": "StrongPassword!123"
}
```

**200 OK**
```json
{
  "success": true,
  "data": {
    "access_token": "<jwt>",
    "token_type": "bearer",
    "expires_in": 3600,
    "user": {
      "id": "b6d9f9f6-3f31-428d-8e2f-892ef0d38b1e",
      "email": "owner@drivingschool.com",
      "full_name": "School Owner",
      "role": "admin_owner",
      "role_label": "Admin / Owner",
      "permissions": ["admin:access", "instructor:access", "learner_parent:access", "office_staff:access", "system:health_read", "users:create", "users:read"],
      "is_active": true,
      "last_login_at": "2026-12-18T12:00:00+00:00",
      "created_at": "2026-12-18T11:55:00+00:00",
      "updated_at": "2026-12-18T12:00:00+00:00"
    }
  },
  "message": "Signed in successfully.",
  "meta": { "timestamp": "2026-12-18T12:00:00+00:00" }
}
```

Errors: `401 INVALID_CREDENTIALS`, `403 ACCOUNT_DISABLED`, `422 VALIDATION_ERROR`.

### `GET /api/v1/auth/me`
Returns the current authenticated user's profile (`UserRead`).

Errors: `401 AUTH_REQUIRED`, `401 TOKEN_EXPIRED`, `401 INVALID_TOKEN`, `401 TOKEN_REVOKED`.

### `POST /api/v1/auth/logout`
Revokes the caller's token `jti` on the server (`revoked_tokens` table in PostgreSQL).

**200 OK**
```json
{
  "success": true,
  "data": { "revoked": true },
  "message": "Signed out and token invalidated.",
  "meta": { "timestamp": "2026-12-18T12:00:00+00:00" }
}
```

---

## 6. Module Foundation & RBAC Endpoints

| Endpoint | Allowed Roles | Description |
| --- | --- | --- |
| `GET /api/v1/admin/overview` | `admin_owner` | Developer 1 foundation check |
| `GET /api/v1/admin/users` | `admin_owner` | Paginated user directory (`page`, `page_size`, `role`, `search`) |
| `POST /api/v1/admin/users` | `admin_owner` | Provision account for any of the four roles |
| `GET /api/v1/office-staff/overview` | `admin_owner`, `office_staff` | Developer 2 foundation check |
| `GET /api/v1/instructor/overview` | `admin_owner`, `instructor` | Developer 3 foundation check |
| `GET /api/v1/learner-parent/overview` | `admin_owner`, `learner_parent` | Developer 4 foundation check |

---

## 7. Frontend Integration Convention

- Import the shared Axios client from `frontend/src/services/apiClient.ts` (`VITE_API_BASE_URL`).
- Request interceptor automatically attaches `Authorization: Bearer <token>` from `authTokenStore`.
- Response interceptor normalizes all failures into `NormalizedApiError` (`{ status, code, message, details, isNetworkError }`) and triggers automatic sign-out on `401` responses from protected routes.
- Never store JWT access tokens in `localStorage` or `sessionStorage`.
