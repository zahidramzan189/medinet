# Feature status & verification report

The build environment **could not install packages** (pip and npm registries were unreachable), so FastAPI, SQLAlchemy, Next.js and the other libraries couldn't be installed there. This report separates what was **executed** in that environment from what was **written but not executed**. Nothing in the second group should be called "working" until you have run it.

## Verified in the build environment
| Check | Result |
|---|---|
| AI/ML unit tests (`tests/test_ml.py`): search typos, synonyms, verified-only, alternatives, demand train/forecast and insufficient-data guard, anomaly rules + IsolationForest, chatbot intents + medical-advice refusal + emergency | **29/29 pass** |
| Python lint (ruff: undefined names, unused imports, bug patterns) across `app/`, `scripts/`, `tests/`, `alembic/` | **clean** |
| Python byte-compilation of every backend file | **clean** |
| TypeScript parse of all 120+ frontend files | **clean** |
| TypeScript check of internal imports, exports and component props (third-party packages stubbed) | **clean** |
| Pydantic reusable password validator pattern (incl. inheritance) | **verified** |
| SVG asset library generated; every referenced asset path exists; renders inspected visually | **43 assets, 0 missing** |
| ER diagram rendered from Mermaid source | **PNG + SVG produced** |

## Written, needs running on your machine
| Item | How to verify |
|---|---|
| API integration tests: auth, rotation/reuse detection, lockout, RBAC, registration → approval, uploads (magic bytes), inventory ledger, expiry exclusion, reservation lifecycle, prescription gate, expiry job, **concurrent oversell race**, search | `make test-api` |
| Alembic baseline migration + role seed | `docker compose up` (the api container runs `alembic upgrade head`) |
| Seed script, create-admin script | `make seed`, `make admin` |
| Next.js production build, ESLint, full typecheck | `cd apps/web && npm install && npm run typecheck && npm run lint && npm run build` |
| Playwright E2E (public pages + full customer/pharmacy/admin workflow) | `make test-e2e` |
| Docker images and compose startup | `docker compose up --build` |
| Celery schedules, SMTP delivery, optional LLM | watch `docker compose logs worker api` |

If a step fails, it will most likely be a dependency-version detail, such as a library API that changed between versions. The code targets the pinned versions in `requirements.txt` and `package.json`.

## Feature checklist
| Area | Status |
|---|---|
| 5 roles, server-side RBAC, per-staff pharmacy permissions | Implemented |
| Auth: Argon2id, JWT access + rotating httpOnly refresh, remember-me, logout, email verification, reset, lockout, rate limits, admin-only login, profile setup | Implemented |
| Pages: 7 public + public search, 8 auth, 20 customer, 21 pharmacy, 19 admin, 6 delivery, 5 analyst (87 routes) | Implemented |
| Medicine search (brand/generic/ingredient/category/manufacturer, typos, strength) with filters (form, strength, price, distance, stock) and sorts (nearest, price, stock) | Implemented |
| Map: Leaflet/OSM, opt-in geolocation, manual city fallback, distances, popups, OSM directions | Implemented |
| Reservations: 7 statuses, transactional holds, FEFO deduction, expiry + release, prescription verification, delivery dispatch | Implemented |
| Inventory: batches, expiry exclusion, adjustments with reasons, append-only ledger, low-stock and expiry alerts, CSV reports | Implemented |
| Pharmacy verification: document upload, admin review, approval gate on visibility | Implemented |
| AI: search, demand forecast (with honest insufficient-data state and baseline comparison), anomaly review queue, alternatives with pharmacist disclaimer, assistant with safety gate and optional LLM | Implemented |
| Notifications (in-app + email via Celery), broadcast, unread badge | Implemented |
| Docker Compose (db, redis, api, worker, web), env template, Makefile, backup guidance | Implemented |
| Docs: README, architecture/security, deployment/backup, DB + ER, API reference, assets | Implemented |

## Known limitations / next steps
1. **Freeze the migration.** `0001_baseline` creates tables from model metadata. Generate explicit DDL before the first production deploy (see DEPLOYMENT.md).
2. **Photorealistic 3D renders were not possible.** The illustration library is original stylised vector art. The reference design image wasn't attached to the request, so the visual identity follows the written brief (navy, electric blue, cyan, glassmorphism). Once you share the image, the design can be aligned to it.
3. **SMS** is a stored preference only; no SMS gateway is integrated. JazzCash/Easypaisa payments are out of scope (customers pay at the pharmacy).
4. **Admin settings.** The reservation hold hours setting takes effect at runtime. The low-stock default and expiry-alert window currently come from environment variables in the worker.
5. **Search.** The search index is in-process. If you run multiple API replicas, each builds its own copy, which is fine at this scale. For a very large catalog, move it to PostgreSQL `pg_trgm` or a search engine.
6. **Regulatory review.** Privacy and terms pages are templates. Pharmacy and prescription rules need legal review for each province.
