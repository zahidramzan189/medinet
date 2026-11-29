# Deployment, backup & recovery

## Production checklist
1. Set `ENVIRONMENT=production`, a fresh 64-character `JWT_SECRET`, a strong `POSTGRES_PASSWORD`, `COOKIE_SECURE=true`, and real `CORS_ORIGINS` and `FRONTEND_URL`.
2. Serve the web and API under **one site** behind a TLS reverse proxy (e.g. `medinet.pk` and `api.medinet.pk`), so the `SameSite=Lax` refresh cookie works. Forward `X-Forwarded-For`; uvicorn runs with `--proxy-headers`.
3. Build the web image with the public API URL: `docker compose build --build-arg NEXT_PUBLIC_API_URL=https://api.example.com web`.
4. In the API image, leave `INSTALL_DEV` at its default (`false`).
5. Configure SMTP. Without it, users can't verify email or reset passwords.
6. Freeze the baseline migration. Run `alembic revision --autogenerate` against an empty database and replace `0001_baseline_schema.py` with the explicit DDL it generates. After that, every schema change is a new reviewed revision.
7. Create the first admin interactively: `docker compose exec api python -m scripts.create_admin --email … --name …`. **Never run `scripts.seed` in production** (it refuses anyway).
8. Check the medicine catalog against the DRAP register. Seeded medicines are for development only.
9. Monitor `GET /health` (database plus integration status) and the Celery worker logs.

## Commands
| Task | Command |
|---|---|
| Start / rebuild | `docker compose up --build -d` |
| Migrations | `docker compose exec api alembic upgrade head` |
| New migration | `docker compose exec api alembic revision --autogenerate -m "describe change"` |
| Logs | `docker compose logs -f api worker` |
| Production build (web) | `cd apps/web && npm ci && npm run build && npm start` |
| Production API | `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4 --proxy-headers` |

## Backups
* **Database.** Take nightly `pg_dump -Fc` (`make backup`) to off-site, encrypted storage, and keep 30 dailies plus 12 monthlies. For point-in-time recovery, enable WAL archiving (e.g. pgBackRest or a managed Postgres).
* **Uploads volume.** It holds licences and prescriptions, so treat it as sensitive. Back it up nightly with encryption and restrict access.
* **Models volume** can be regenerated (`POST /api/v1/ai/models/demand/train`). Backing it up is optional.

## Recovery drill (do this quarterly)
1. `docker compose up -d db` on a clean host.
2. `pg_restore -U medinet -d medinet --clean --if-exists backup.dump`
3. Restore the uploads volume, start `api` and `worker`, and confirm `/health` reports `"database": true`.
4. Sign in as admin, open the audit log and check the latest entries match the backup time.
