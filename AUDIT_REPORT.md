# MediNet audit report (51 findings)

Rebuilt on 2026-11-29 from the numbered fix plan, because the original read-only audit output was not saved.
Each finding is re-checked against the code before it is fixed, in the phase listed. The Status column is
updated as phases are committed on branch `fix/audit-51`.

| # | Area | Finding | Phase | Status |
|---|------|---------|-------|--------|
| 1 | Web deps | `next` 15.1.3 / React 19.0 have published security advisories; types and eslint-config-next out of date | 1 | Fixed |
| 2 | Secrets | `.env.example` contained a real Postgres password and JWT secret (also in git history) | 1 | Fixed in tree – history rewrite + rotation needs owner |
| 3 | Auth | Refresh cookie is set by the API domain → third-party cookie on Render, so refresh/login breaks in browsers | 2 | Open |
| 4 | Storage | Licences/prescriptions written to local disk; Render free disk is temporary, files vanish on redeploy | 3 | Open |
| 5 | Jobs | Periodic jobs only run under Celery beat; Render free has no worker/Redis, so they never run | 4 | Open |
| 6 | Stock | Available stock includes expired batches until the nightly job runs (search, availability, reserve, confirm) | 4 | Open |
| 7 | Deliveries | Delivered order does not mark reservation collected; reservations with active delivery can expire | 4 | Open |
| 8 | Migrations | Baseline migration 0001 uses `metadata.create_all`, so it changes whenever models change | 3 | Open |
| 9 | Config | No production startup guard against localhost FRONTEND_URL, `.local` emails, weak JWT secret, insecure cookies | 2 | Open |
| 10 | Web config | API URL falls back to same host `:8000` outside dev; CSP connect-src not derived from real API origin | 2 | Open |
| 11 | Rate limit | Client IP wrong behind Render proxy (all users share proxy IP, or spoofable X-Forwarded-For) | 2 | Open |
| 12 | Data | Purge script misses seeded search history / reservations / stock transactions and "Development catalog entry" text; seed can run in production | 5 | Open |
| 13 | Resources | Worker count and DB pool too large for 512 MB / Neon free; no sslmode / pre-ping guidance | 2 | Open |
| 14 | Stock | `collect` does not re-check stock under lock → 500 / negative stock | 4 | Open |
| 15 | Reservations | Customer can cancel after a courier is assigned | 4 | Open |
| 16 | Deliveries | Cannot re-assign courier after a failed/cancelled delivery (unique row conflict) | 4 | Open |
| 17 | AI chat | Chat rate limit not keyed by client IP | 9 | Open |
| 18 | Auth | Changing password does not revoke other refresh tokens | 6 | Open |
| 19 | Email | No per-IP / global daily limits on register, resend-verification, forgot-password emails | 6 | Open |
| 20 | Pharmacy | Update accepts null for required fields; approved pharmacy can change identity data without re-review | 6 | Open |
| 21 | Admin | Admin settings (maintenance_mode, allow_delivery, low_stock_default_threshold, expiry_alert_days, support_email) are stored but not used | 5 | Open |
| 22 | Contact | Contact page/form use a hard-coded email, not SUPPORT_EMAIL | 5 | Open |
| 23 | Landing | Invented pharmacy names, prices, "14 verified pharmacies"; "Popular" chips without data | 5 | Open |
| 24 | Web state | Query cache not cleared on login / logout / cross-tab logout (data leaks between accounts) | 7 | Open |
| 25 | Inventory UI | Batch/expiry/stock pages and CSV only use the first page of inventory | 7 | Open |
| 26 | ML | Model training runs inside the request; unused model file; old predictions never deleted | 9 | Open |
| 27 | Tests | `.local` email domains in tests/seed/e2e (rejected by email validation) | 8 | Open |
| 28 | Staff | Staff invite activates account without invitee acceptance; invite token does not verify email | 6 | Open |
| 29 | Deploy | Services do not bind `$PORT`; standalone output not started correctly; no render.yaml / migration step | 2 | Open |
| 30 | Auth | Hard 15-minute account lock enables lock-out DoS | 6 | Open |
| 31 | Auth | Cookie-auth endpoints (/auth/refresh, /auth/logout) lack Origin/Referer check | 6 | Open |
| 32 | Config | BREVO_API_KEY not in Settings / .env.example / docs | 8 | Open |
| 33 | Admin | Admin email card does not show active provider (Brevo vs SMTP) | 8 | Open |
| 34 | Users | Duplicate phone causes 500 instead of 409 | 9 | Open |
| 35 | API | `page_size` / `days` query params accept 0 or negatives | 9 | Open |
| 36 | API | Plain `str` for emails/enums; IntegrityError not caught | 9 | Open |
| 37 | Visibility | Live/visible pharmacy filter not applied to testimonials, reviews, reservation creation | 5 | Open |
| 38 | Search logs | Chat-triggered searches logged; anonymous search logging unbounded | 5 | Open |
| 39 | Web state | Related query keys not invalidated after mutations | 7 | Open |
| 40 | Web UX | Pages lack error states / retry / "server waking up" message | 7 | Open |
| 41 | Documents | Downloads bypass the shared API client (no refresh); blob URLs not revoked | 7 | Open |
| 42 | Navigation | Dead ends: notifications for delivery/analyst, `/analyst/profile`, pharmacist help link | 7 | Open |
| 43 | Reviews | "Rate pharmacy" still shown after reviewing | 7 | Open |
| 44 | Dates | Expiry compared with UTC vs local dates inconsistently | 7 | Open |
| 45 | Ops | `/health` exposes too much; emails logged in clear | 9 | Open |
| 46 | Tooling | Makefile does not load env correctly | 8 | Open |
| 47 | Tests | e2e test out of sync with register flow | 8 | Open |
| 48 | Config | Frontend URL / expiry window hard-coded in places | 9 | Open |
| 49 | Repo | Dead code; `tsconfig.tsbuildinfo` committed | 9 | Open |
| 50 | Tests | No tests for deliveries, admin, notifications, analytics, AI chat; tests not run through migrations | 8 | Open |
| 51 | Perf | Alternatives catalog recomputed per request; no longitude bounding box; inventory filtered/paginated in Python | 9 | Open |
