"""Remove the development sample data created by scripts/seed.py, so MediNet only shows real pharmacies.

    python -m scripts.purge_sample_data --dry-run   # show what would change
    python -m scripts.purge_sample_data             # do it

What it does:
* Every pharmacy flagged is_sample_data (the "[Sample] … Pharmacy" entries) is removed from the network:
  soft-deleted, suspended, and all its stock unpublished. Records are kept for the audit trail.
* Every seeded account (…@dev.medinet.local) is deactivated and soft-deleted, so it can't sign in.
* Your own accounts, real pharmacies, the medicine catalogue and categories are NOT touched.
Even before running this, sample pharmacies are hidden from customers unless SHOW_SAMPLE_DATA=true.
"""
import argparse
import sys
from datetime import UTC, datetime

from sqlalchemy import select, update

from app.core.database import SessionLocal
from app.models import Pharmacy, PharmacyInventory, User
from app.models.base import PharmacyStatus

SAMPLE_EMAIL_DOMAIN = "@dev.medinet.local"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true", help="only report what would change")
    args = ap.parse_args()
    now = datetime.now(UTC)
    with SessionLocal() as db:
        pharmacies = db.scalars(select(Pharmacy).where(Pharmacy.is_sample_data.is_(True), Pharmacy.deleted_at.is_(None))).all()
        users = db.scalars(select(User).where(User.email.like(f"%{SAMPLE_EMAIL_DOMAIN}"), User.deleted_at.is_(None))).all()
        print(f"Sample pharmacies to remove: {len(pharmacies)}")
        for p in pharmacies[:10]:
            print(f"  - #{p.id} {p.name} ({p.city})")
        if len(pharmacies) > 10:
            print(f"  … and {len(pharmacies) - 10} more")
        print(f"Sample accounts to deactivate: {len(users)}")
        if args.dry_run:
            print("Dry run — nothing changed.")
            return 0
        ids = [p.id for p in pharmacies]
        if ids:
            db.execute(update(PharmacyInventory).where(PharmacyInventory.pharmacy_id.in_(ids)).values(is_published=False))
        for p in pharmacies:
            p.deleted_at, p.status = now, PharmacyStatus.SUSPENDED
        for u in users:
            u.deleted_at, u.status = now, "deactivated"
        db.commit()
        print("Done. Sample data is no longer visible anywhere in MediNet.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
