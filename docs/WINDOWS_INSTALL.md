# FirstGear Windows 10 / 11 Local Hosting Guide

1. **Install Python (optional for FastAPI/PostgreSQL backend)**
   Download Python 3.11+ from https://www.python.org/downloads/windows/ and check **Add Python to PATH**.

2. **Install Node.js LTS**
   Download Node.js 20 or 22 LTS from https://nodejs.org/ and complete the installer.

3. **Install PostgreSQL (for `/backend` + `/database/schema.sql`)**
   Download PostgreSQL 15+ from https://www.postgresql.org/download/windows/. Note the password you set for `postgres` and keep port `5432`.

4. **Create the PostgreSQL Database**
   Open **SQL Shell (psql)** or pgAdmin and run:
   ```sql
   CREATE DATABASE firstgear;
   \c firstgear
   \i database/schema.sql
   ```

5. **Configure Environment Variables**
   Copy `.env.example` to `.env` in the project root (and `backend/.env.example` to `backend/.env` if running FastAPI). Replace placeholder passwords and generate a random `JWT_SECRET`. Never commit `.env` to Git.

6. **Install Backend Dependencies (optional FastAPI)**
   ```bat
   python -m venv backend\.venv
   backend\.venv\Scripts\pip install -r backend\requirements.txt
   ```

7. **Install Frontend / Unified Server Dependencies**
   Run `npm install` or double-click `scripts\setup_windows.bat`.

8. **Run Database Migrations**
   For the PostgreSQL schema, apply `database/schema.sql` (and configure Alembic migrations in `backend/` when extending tables). For the unified Node/Express runtime (`server.ts`), the persisted store initializes automatically at `data/firstgear_db.json`.

9. **Create the First Owner Account**
   Either set `INITIAL_OWNER_EMAIL` and `INITIAL_OWNER_PASSWORD` (min 8 chars) in `.env` before starting, **or** open `http://localhost:3000/login` on first launch and complete the one-time **First-Run Owner Setup** form. No default admin password is ever hardcoded.

10. **Start the Application**
    Double-click `scripts\start_firstgear.bat` (or run `npm run dev` in a terminal).

11. **Access via Localhost**
    Open `http://localhost:3000` in Chrome, Edge, or Firefox.

12. **Access from Other Devices on the Same Wi-Fi / LAN**
    On the host Windows PC, run `ipconfig` and note your **IPv4 Address** (for example `192.168.1.25`).
    From phones, tablets, or office PCs on the same Wi-Fi/LAN, open:
    `http://192.168.1.25:3000`
    Add `http://192.168.1.25:3000` to `CORS_ALLOWED_ORIGINS` in `.env`.

13. **Configure Windows Firewall**
    Open **PowerShell as Administrator** and allow TCP port `3000` on your Private network only:
    ```powershell
    New-NetFirewallRule -DisplayName "FirstGear Local LAN" -Direction Inbound -Protocol TCP -LocalPort 3000 -Profile Private -Action Allow
    ```

14. **Stop the Application**
    Double-click `scripts\stop_firstgear.bat` (or press `Ctrl+C` in the server window).

15. **Troubleshooting**
    - *Port 3000 already in use*: run `scripts\stop_firstgear.bat` and retry.
    - *Phone cannot connect over Wi-Fi*: verify both devices share the same network (not Guest Wi-Fi), network profile is set to **Private**, and the Firewall rule allows port `3000`.
    - *Email notifications queued in-app only*: configure `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM_EMAIL` in `.env`.
    - *Online payments require staff verification*: configure `PAYMENT_GATEWAY_PROVIDER`, `PAYMENT_GATEWAY_KEY_ID`, and `PAYMENT_GATEWAY_KEY_SECRET` and wire your gateway webhook handler.
