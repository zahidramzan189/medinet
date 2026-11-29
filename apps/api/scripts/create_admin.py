"""Create the initial Super Administrator.

    python -m scripts.create_admin --email admin@example.com --name "Site Admin"

The password is read interactively (or from MEDINET_ADMIN_PASSWORD for automated dev setups).
Refuses to run if an admin already exists unless --allow-additional is passed.
There is no built-in or default admin password anywhere in this codebase.
"""
import argparse
import getpass
import os
import sys

from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import Role, User, UserProfile
from app.schemas.auth import _check_password


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--email", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--allow-additional", action="store_true")
    a = ap.parse_args()

    pw = os.environ.get("MEDINET_ADMIN_PASSWORD")
    if pw and settings.is_production:
        print("Refusing to read the admin password from the environment in production; run interactively.", file=sys.stderr)
        return 2
    if not pw:
        pw = getpass.getpass("New admin password: ")
        if pw != getpass.getpass("Repeat password: "):
            print("Passwords do not match", file=sys.stderr)
            return 1
    try:
        _check_password(pw)
    except ValueError as e:
        print(e, file=sys.stderr)
        return 1

    with SessionLocal() as db:
        role = db.scalar(select(Role).where(Role.name == "admin"))
        if role is None:
            print("Roles missing — run `alembic upgrade head` first.", file=sys.stderr)
            return 1
        if db.scalar(select(User.id).where(User.role_id == role.id)) and not a.allow_additional:
            print("An administrator already exists. Use --allow-additional to add another.", file=sys.stderr)
            return 1
        if db.scalar(select(User.id).where(User.email == a.email.lower())):
            print("That email is already registered.", file=sys.stderr)
            return 1
        u = User(email=a.email.lower(), full_name=a.name, password_hash=hash_password(pw), role_id=role.id, status="active",
                 email_verified=True, profile_completed=True)
        u.profile = UserProfile()
        db.add(u)
        db.commit()
        print(f"Administrator {u.email} created (id={u.id}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
