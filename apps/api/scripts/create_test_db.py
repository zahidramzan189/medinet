"""Create the medinet_test database next to the main one (used by `make test-api`)."""
import os

import psycopg

url = os.environ["TEST_DATABASE_URL"].replace("postgresql+psycopg://", "postgresql://")
base, name = url.rsplit("/", 1)
with psycopg.connect(f"{base}/postgres", autocommit=True) as c:
    if not c.execute("SELECT 1 FROM pg_database WHERE datname=%s", (name,)).fetchone():
        c.execute(f'CREATE DATABASE "{name}"')
        print(f"Created {name}")
