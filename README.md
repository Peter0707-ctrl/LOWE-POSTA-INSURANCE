# LIPCAMS — LÖWE Parcel & Cargo Insurance Management System

Full-stack web application for the proposed **LÖWE Insurance Agency × Tanzania Posts Corporation (POSTA)** parcel & cargo insurance integration.

## Stack
- **Backend:** Python 3.12 · FastAPI · SQLAlchemy 2.0 · SQLite (PostgreSQL-ready via `DATABASE_URL`) · JWT RBAC + TOTP MFA · ReportLab & QRCode (2-Page PDF Policy Certificates & Printable A6 Parcel/Cargo QR Stickers)
- **Frontend:** React + TypeScript (Vite) · English & Swahili (`EN / SW`) · Palette `#183B56` / `#246B9E` / `#F3F5F7` / `#FFFFFF` · Fonts `Fredoka`, `Inter`, `Ubuntu` · Smartphone QR Handover & POSTA Assisted Counter Handover (for non-smartphone customers)

## Quick Start (Windows PowerShell)

### 1. Run Backend API (http://127.0.0.1:8000 | Swagger Docs: http://127.0.0.1:8000/docs)
```powershell
cd "c:\LIPCAMS postal\backend"
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Run Frontend App (http://localhost:5173)
```powershell
cd "c:\LIPCAMS postal\frontend"
npm run dev
```

### 3. Run Acceptance Tests (Spec Section 10)
```powershell
cd "c:\LIPCAMS postal\backend"
.\.venv\Scripts\pytest.exe -v
```

## Demo Accounts (Password: `Password123!`)
- `posta_officer` (`posta_branch`) — Register shipments, calculate quotes, track status, notify claims
- `posta_admin` (`posta_admin`) — POSTA operations admin & POSTA staff user management
- `lowe_underwriter` (`underwriter`) — Delegated authority limit TZS 5,000,000; Risk D/E requires referral
- `lowe_senior_uw` (`senior_underwriter`) — Senior delegated authority & referral approvals + Maker-Checker checker
- `lowe_finance` (`finance`) — Payment recording, reconciliation & gated certificate issuance
- `lowe_claims` (`claims_officer`) — Claims assessment, reserves, document evidence & settlement
- `lowe_auditor` (`auditor`) — Immutable audit trail & reconciled reports/CSV export
- `lowe_admin` (`lowe_admin`) — LÖWE / LIPCAMS Admin (manages LÖWE staff, tariffs, authority & Maker-Checker)
- `super_admin` (`super_admin`) — System Super Admin (full visibility & control across all portals, users, roles & duties)

Set `ENABLE_DEMO_QUICK_LOGIN=false` in `backend/.env` before production deployment to disable the pitch-mode role switcher.
