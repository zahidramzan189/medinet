# MediNet — Medicine Availability Network

MediNet shows patients which **verified pharmacy** has a medicine in stock right now. They can compare prices and distance, then reserve units for pickup or delivery. Pharmacies manage batch-level inventory, and pharmacists confirm reservations and check prescriptions. Administrators verify pharmacies, and analysts watch demand and shortages across the network.

> **Status:** read [`docs/STATUS.md`](docs/STATUS.md) before you demo or deploy. It lists what was run and verified and what has been written but not yet run end-to-end.

## Stack

| Layer | Technology |
|---|---|
| Web | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion, Lucide, Recharts, React Hook Form + Zod, TanStack Query, Leaflet + OpenStreetMap |
| API | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PyJWT, Argon2id (pwdlib) |
| Data | PostgreSQL 16, Redis 7 (rate limits, Celery broker) |
| Jobs | Celery worker + beat (reservation expiry, expired-batch removal, stock/expiry alerts, anomaly scan, weekly model training) |
| AI/ML | scikit-learn, pandas, NumPy: TF-IDF char n-gram search, HistGradientBoosting demand forecast, IsolationForest + rules anomaly detection, logistic-regression intent chatbot |
| Tests | Pytest (unit + PostgreSQL integration incl. concurrency), Playwright (E2E) |
| Ops | Docker, Docker Compose, Makefile |

## Quick start (Docker)

```bash
cp .env.example .env              # then edit every CHANGE_ME value
docker compose up --build -d      # db, redis, api (runs migrations), worker, web
make admin EMAIL=you@example.com NAME="Your Name"     # prompts for a password; there is no default admin
DEV_SEED_PASSWORD='Choose-A-Dev-Pass-1' make seed      # optional, clearly labelled sample data
```

* Web: <http://localhost:3000> · API docs: <http://localhost:8000/docs> · Health: <http://localhost:8000/health>
* **Real product: don't run `scripts.seed`.** If you already did, remove the sample pharmacies and accounts with `python -m scripts.purge_sample_data` (try `--dry-run` first).
* If `SMTP_HOST` is not set, no real email is sent: the verification link is shown on screen after registering (development only) and printed in the API log. To send real emails with Gmail, see **CHANGES.md → Gmail setup**, then use Admin → Settings → *Send test email*.
* Open the site at **http://localhost:3000** (not the LAN IP) so the browser allows GPS location. Browsers only allow GPS on https or localhost.
* Seeded accounts: `customer1@dev.medinet.local` … `customer5@`, `pharmacy1@` … `pharmacy17@`, `courier1@`, `analyst1@`. They all use your `DEV_SEED_PASSWORD`. Seeded pharmacies are named `[Sample] …` and carry a **Sample data** badge everywhere.

## Local development without Docker

```bash
# API
cd apps/api && python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
export JWT_SECRET=$(python -c "import secrets;print(secrets.token_urlsafe(48))") COOKIE_SECURE=false \
       DATABASE_URL=postgresql+psycopg://medinet:medinet@localhost:5432/medinet UPLOAD_DIR=./.data/uploads ML_MODEL_DIR=./.data/models
alembic upgrade head
uvicorn app.main:app --reload
celery -A app.workers.celery_app.celery worker --beat -l info     # separate terminal

# Web
cd apps/web && npm install && npm run dev
```

## Tests

```bash
make test-ml                      # 29 ML tests, no DB needed
make test-api                     # full pytest suite against a throwaway Postgres DB (auth, RBAC, inventory, reservations, concurrency, search)
cd apps/web && npm run typecheck && npm run lint && npm run build
E2E_ADMIN_EMAIL=… E2E_ADMIN_PASSWORD=… make test-e2e   # needs the stack running
```

## Repository layout

```
apps/api/      FastAPI service: app/{api/v1,core,models,schemas,services,ml,workers,middleware}, alembic/, tests/, scripts/
apps/web/      Next.js app: app/ (87 routes), components/, features/, hooks/, lib/, types/, public/assets/, e2e/
infrastructure/docker/   Dockerfiles
docs/          architecture/, database/ (ER diagram), api/ (endpoint reference), STATUS.md, ASSETS.md
scripts/       generate_assets.py (original SVG illustration library)
```

## Documentation

* [Architecture & security](docs/architecture/ARCHITECTURE.md)
* [Database design + ER diagram](docs/database/DATABASE.md)
* [API endpoint reference](docs/api/ENDPOINTS.md) (live OpenAPI at `/docs`)
* [Deployment, backup & recovery](docs/architecture/DEPLOYMENT.md)
* [Visual asset manifest](docs/ASSETS.md)
* [Feature status checklist](docs/STATUS.md)

## Important notices

* **Not medical advice.** The assistant and the alternatives finder never diagnose, prescribe or recommend dosing. Substitutions always need a pharmacist.
* **Regulation.** Before running this in Pakistan, review the Drug Act 1976, DRAP rules, provincial drug rules and PECA 2016 with qualified counsel. The privacy policy and terms pages are templates.
* **Catalog data.** The seed catalog is for development only. Check every entry against the DRAP drug register before production.
