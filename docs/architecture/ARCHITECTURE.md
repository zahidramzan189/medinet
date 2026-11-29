# Architecture

```
 Browser ──HTTPS──▶ Next.js (web:3000) ──fetch + Bearer──▶ FastAPI (api:8000) ──▶ PostgreSQL
    │                     static/SSR shell                     │   │                  ▲
    └──── OpenStreetMap tiles (Leaflet)                        │   └──▶ Redis ◀── Celery worker+beat
                                                               └──▶ SMTP / LLM (optional, env-configured)
```

* **Web** is a client-rendered App Router app. Every page loads its data from the API through TanStack Query. It contains no business data and no secrets; the only public variable is `NEXT_PUBLIC_API_URL`.
* **API** is stateless. It is organized as routers (`api/v1`), then services (business rules and transactions), then SQLAlchemy models.
* **Worker** runs scheduled jobs: reservation expiry (every 5 min), expired-batch zeroing (daily), stock and expiry alerts (daily), anomaly scan (daily), and demand-model training (weekly). Email is sent asynchronously.

## Role-based access

| Role | Area | Server enforcement |
|---|---|---|
| customer | `/customer/*` | `require_roles("customer")`; reservations are filtered by `customer_id` |
| pharmacist | `/pharmacy/*` | `require_roles("pharmacist")` plus `get_staff_pharmacy()`, which checks active membership and per-staff inventory/reservation permissions |
| admin | `/admin/*` | `require_roles("admin")`; admin sign-in passes `expected_role=admin` |
| delivery | `/delivery/*` | `require_roles("delivery")`; deliveries are filtered by `courier_id` |
| analyst | `/analyst/*` | `require_roles("admin","analyst")` on analytics and predictions only |

`DashboardShell` redirects users who hit the wrong area, but that is only for convenience. **Every authorization decision is made on the server**, and the tests in `tests/test_authorization.py` check it.

## Key flows

### Authentication
* Passwords are hashed with Argon2id. Unknown-email logins run a dummy hash so their timing matches a wrong password.
* Login is rate-limited per IP and per account. Accounts lock for 15 minutes after 5 failures.
* The access token is a 15-minute JWT held **in memory only**. The refresh token is an opaque random value, stored server-side as a SHA-256 hash, and sent in an `httpOnly`, `SameSite=Lax`, `Secure` (in production) cookie scoped to `/api/v1/auth`.
* The refresh token is **rotated on every use**. Replaying a rotated token revokes the whole token family, which catches token theft.
* Email verification and password reset use single-use, hashed, expiring tokens. A password reset revokes all sessions. The forgot-password endpoint never reveals whether an account exists.

### Reservations and stock integrity
* `available = quantity_on_hand − reserved_quantity`. `quantity_on_hand` is always the sum of **non-expired** batch quantities.
* A **pending** reservation is only a request. **Confirming** it locks the affected `pharmacy_inventory` rows with `SELECT … FOR UPDATE`, in ascending id order so locks can't deadlock. It then re-checks availability and increments `reserved_quantity`.
* A DB `CHECK (reserved_quantity <= quantity_on_hand)` backs this up. `test_concurrent_confirmations_never_oversell` races two confirmations for the last units.
* **Collect** releases the hold and deducts stock FEFO (first-expiry-first-out) across batches. Each batch movement writes a ledger row linked to the reservation.
* Prescription-only items can't be collected or dispatched until a pharmacist records verification.
* **Expire, cancel or reject** release held units. Expiry runs in the worker using `SKIP LOCKED`.

### Inventory ledger
Every quantity change writes a `stock_transactions` row with the user, pharmacy, medicine, batch, previous quantity, new quantity, change, reason, note, timestamp and (if any) reservation. Prices and listing changes are recorded in `audit_logs`.

### Search
`MedicineSearchIndex` (`app/ml/search_matcher.py`) works as follows:
* It normalizes queries: `500MG` → `500 mg`, `panadol500` → `panadol 500`, and synonyms like `acetaminophen` → `paracetamol`.
* It scores matches with character 2–4-gram TF-IDF cosine similarity across brand, generic, ingredient, manufacturer and category fields, blended with a token-level fuzzy ratio, plus exact, prefix and strength boosts.
* It indexes **verified catalog entries only**. Offers come only from **approved** pharmacies' **published** inventory.
* The index is cached in-process and rebuilt when the catalog changes (count + max updated_at) or after 5 minutes.

## AI/ML

| Feature | Approach | Honesty guard |
|---|---|---|
| Intelligent search | TF-IDF char n-grams + fuzzy + synonyms | unverified products never indexed; "did you mean" only from catalog vocabulary |
| Demand prediction | HistGradientBoosting on lag 1/7/14, rolling 7/28, search signal, calendar; chronological 14-day hold-out vs seasonal-naive; P10/P90 intervals from hold-out residuals | returns `insufficient_data` (no forecast) with < ML_MIN_TRAINING_DAYS + 14 days or < 30 demand events; UI warns if the model loses to the baseline |
| Anomaly detection | Transparent rules (unexplained large increase, large write-off, ≥4 manual adjustments in 24 h, implausible shelf life, reused batch numbers) + IsolationForest when ≥ 60 transactions | flags are worded neutrally and go to an admin review queue (dismiss/escalate with a note) |
| Alternative finder | identical canonical ingredient set + strength + form = "same formulation"; same ingredients otherwise = "not interchangeable" | never crosses ingredients; always `requires_pharmacist_verification` with a disclaimer |
| Assistant | TF-IDF + logistic-regression intents; regex safety gate for emergencies (→ 1122) and medical advice (→ refuse) | optional LLM only rephrases approved answers; it is never used for safety intents; falls back to rules |

## Security controls

| Control | Where |
|---|---|
| SQL injection | SQLAlchemy parameterized queries only (the only f-string SQL is the test TRUNCATE of known table names) |
| XSS | React escaping; strict CSP headers (`next.config.mjs`); no `dangerouslySetInnerHTML` |
| CSRF | Bearer tokens aren't sent automatically. The cookie-authenticated `/auth/refresh` and `/auth/logout` check `Origin` (`CSRFOriginMiddleware`); `SameSite=Lax` |
| CORS | explicit allow-list from `CORS_ORIGINS` |
| Rate limiting | global per-IP limit/minute (Redis) + login, reset, contact and chat limits |
| Uploads | magic-byte type detection (PDF/PNG/JPEG only), size cap, random filenames, stored outside the web root, served only to authorized users |
| Secrets | environment only; `JWT_SECRET` min length 32 enforced; nothing secret in the web bundle |
| Headers | nosniff, frame DENY, referrer policy, permissions policy, HSTS in production |
| Audit | `audit_logs` for auth events, approvals, document reviews, inventory edits, reservations, admin actions, ML runs |
| Least privilege | containers run as non-root; Postgres bound to 127.0.0.1 in compose |
