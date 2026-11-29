.PHONY: up down logs migrate seed admin test-api test-ml test-e2e assets backup

up:        ## Build and start the full stack
	docker compose up --build -d
down:
	docker compose down
logs:
	docker compose logs -f api worker web
migrate:   ## Apply database migrations
	docker compose exec api alembic upgrade head
seed:      ## Load clearly-labelled DEVELOPMENT sample data (refuses in production)
	docker compose exec -e DEV_SEED_PASSWORD="$(DEV_SEED_PASSWORD)" api python -m scripts.seed
admin:     ## Create the first administrator interactively
	docker compose exec api python -m scripts.create_admin --email "$(EMAIL)" --name "$(NAME)"
test-ml:   ## ML unit tests (no database needed)
	cd apps/api && pytest tests/test_ml.py -q
test-api:  ## Full backend suite against a throwaway database
	docker compose exec -e TEST_DATABASE_URL=postgresql+psycopg://$${POSTGRES_USER}:$${POSTGRES_PASSWORD}@db:5432/medinet_test api sh -c "python scripts/create_test_db.py && pytest -q"
test-e2e:
	cd apps/web && npx playwright install --with-deps chromium && npm run test:e2e
assets:    ## Regenerate the SVG illustration library
	python3 scripts/generate_assets.py
backup:    ## Dump the database to ./backups
	mkdir -p backups && docker compose exec -T db pg_dump -U $${POSTGRES_USER:-medinet} -Fc $${POSTGRES_DB:-medinet} > backups/medinet-$$(date +%Y%m%d-%H%M).dump
