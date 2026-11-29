"""Baseline schema: all MediNet tables, constraints and indexes, plus role seed rows.

Revision ID: 0001_baseline
Revises:
Create Date: 2026-11-09

NOTE: this baseline builds the schema from the SQLAlchemy metadata as it existed at
the time of writing. Every *subsequent* schema change must be a new revision created
with `alembic revision --autogenerate -m "..."` and reviewed before committing.
Before the first production deploy, regenerate this file as explicit op.create_table
calls (`alembic revision --autogenerate` against an empty DB) to freeze it.
"""
import sqlalchemy as sa
from alembic import op

from app.models import Base

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None

ROLES = [
    ("customer", "Customer / patient"),
    ("pharmacist", "Pharmacy owner or pharmacist"),
    ("admin", "Super administrator"),
    ("delivery", "Delivery personnel"),
    ("analyst", "Network analyst"),
]


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)
    roles = sa.table("roles", sa.column("name", sa.String), sa.column("description", sa.String))
    op.bulk_insert(roles, [{"name": n, "description": d} for n, d in ROLES])


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind())
