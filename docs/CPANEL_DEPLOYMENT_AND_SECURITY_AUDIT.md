# LIPCAMS — cPanel Deployment Guide, Security & Architecture Audit

## 1. Security Audit Summary (Defense-in-Depth Hardening)

| Area | Status | Implemented Protection |
| :--- | :---: | :--- |
| **Hidden API Docs & Schema** | Hardened | `/docs`, `/redoc`, and `/openapi.json` are disabled completely when `ENVIRONMENT=production` (returns `404`). |
| **Zero Internal Error Leaks** | Hardened | Global `Exception`, `HTTPException`, and `RequestValidationError` handlers mask all stack traces, SQL, Pydantic internals, gateway errors, and HTTP details behind calm user messages. |
| **Server & Header Masking** | Hardened | `Server`, `X-Powered-By`, `Via`, and ASP headers stripped in both FastAPI middleware and Apache `.htaccess`; `ServerSignature Off`. |
| **OWASP Response Headers** | Hardened | Strict `CSP` (`script-src 'self'` — inline script removed via `fonts-init.js`), `HSTS` (prod), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `COOP`, `CORP`, `Permissions-Policy`. |
| **AzamPay Secrets & Callbacks** | Hardened | All AzamPay credentials reside strictly in server-side `.env`. Callback endpoint verifies HMAC-SHA256 `X-Signature` before reconciling any payment. |
| **Rate Limiting & Memory Safety** | Hardened | Sliding-window limiter with stale-bucket pruning + hard cap (`10,000` buckets) prevents rotating-IP OOM DoS. |
| **Session & Account Security** | Strong | Server-tracked sessions, 15-min idle timeout, bcrypt hashing, TOTP MFA, 5-attempt lockout, invisible bot honeypot, admin-only provisioning. |
| **Upload & File Safety** | Hardened | Magic-byte binary checks (no spoofed SVG/HTML), strict directory containment on `/api/v1/media/{filename}`, CSV formula-injection neutralization. |
| **Database & CORS** | Hardened | Production CORS restricts strictly to `CORS_ORIGINS`; SQLAlchemy connection pooling (`pool_pre_ping`, `pool_recycle=1800`) ready for MySQL/PostgreSQL; SQLite uses `WAL` mode + `foreign_keys=ON`. |

### Remaining Recommended Production Operations (Hosting Level)
- Move `backend/data/lipcams.db` to **cPanel MySQL** (recommended if concurrent branch traffic grows) using `DATABASE_URL=mysql+pymysql://...` in `.env`.
- Run automated **daily encrypted backups** of both MySQL/SQLite and `backend/data/` (uploaded photos & certificates).
- Keep **`ENABLE_DEMO_QUICK_LOGIN=false`** and rotate `SECRET_KEY`, `POSTA_DEMO_API_KEY`, `POSTA_WEBHOOK_SECRET`, and `AZAMPAY_*` credentials before live launch.

---

## 2. Software Engineering Audit (Scalability & Maintainability)

- **Clean Separation of Concerns:** `core/` (config, security, deps, middleware) → `models/` (SQLAlchemy ORM) → `schemas/` (Pydantic DTOs) → `services/` (underwriting, certificates, payments, notifications, audit, sequences) → `routers/` (HTTP boundary).
- **Maintainability:** Bilingual i18n dictionary (`en`/`sw`), centralized RBAC matrix (`rbac.ts`), reusable UI components (`NotificationProvider`, `PaginationBar`, `CertificateModal`, `HandoverQrModal`, `NetworkStatusBanner`), and automated acceptance test suite (`pytest`).
- **Scalability Notes:**
  - *Current sweet spot:* cPanel single-node MySQL + Phusion Passenger handles regional pilot and early nationwide volume smoothly.
  - *High-scale growth path:* Replace in-memory `SlidingWindowRateLimiter` with **Redis**, move PDF/SMS dispatch to a background worker queue (**Celery/RQ**), store photos/PDFs in S3-compatible object storage (e.g., Cloudflare R2), and introduce formal **Alembic** migration revisions (currently using safe additive SQLite startup migrations).
- **Performance (Low Bandwidth):** Route-based code splitting (`17.7 KB` gzipped core shell), client-side photo compression (`~120 KB` JPEG before upload), server gzip + immutable asset caching, non-blocking external font loader, and `GET` auto-retry.

---

## 3. Step-by-Step cPanel Deployment Guide

### Option A: Single-Domain cPanel Setup (Recommended)
1. **Upload Backend:**
   - Upload `backend/` to `/home/<cpaneluser>/lipcams/backend` (outside `public_html/`).
   - Copy `.env.production.example` to `.env` inside `lipcams/backend/` and fill in:
     - `ENVIRONMENT=production`
     - `ENABLE_DEMO_QUICK_LOGIN=false`
     - Fresh 64-char `SECRET_KEY`
     - `DATABASE_URL` (MySQL `mysql+pymysql://...` or SQLite)
     - `CORS_ORIGINS=https://yourdomain.co.tz`
     - `PUBLIC_VERIFY_BASE_URL`, `PUBLIC_HANDOVER_BASE_URL`, `PUBLIC_ESERVICE_BASE_URL`
     - `AZAMPAY_*` credentials when activating live mobile money.
2. **Setup Python App in cPanel:**
   - Go to **cPanel → Setup Python App → Create Application**.
   - **Python version:** `3.11` or `3.12`.
   - **Application root:** `lipcams/backend`.
   - **Application URL:** `yourdomain.co.tz/api` *(or root `/` if FastAPI serves `frontend/dist` directly)*.
   - **Application startup file:** `passenger_wsgi.py`.
   - **Application Entry point:** `application`.
   - Click **Run Pip Install** on `requirements.txt` (includes `a2wsgi` and `pymysql`).
   - Restart the Python App.
3. **Upload Frontend (`public_html/`):**
   - Run `npm run build` locally inside `frontend/`.
   - Upload the contents of `frontend/dist/` (including `.htaccess` and `fonts-init.js`) into `public_html/`.
4. **SSL & Final Verification:**
   - Enable **AutoSSL / Let's Encrypt** in cPanel so HTTPS is active.
   - Verify:
     - `https://yourdomain.co.tz/` loads cleanly with zero console errors.
     - `https://yourdomain.co.tz/api/health` returns `{"status":"ok"}`.
     - `https://yourdomain.co.tz/docs` returns `404` (hidden in production).
     - `https://yourdomain.co.tz/e-service` and `/terms` load directly on refresh.
     - No `X-Powered-By` or `Server` version headers appear in DevTools Network tab.
