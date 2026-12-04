import argparse
import csv
import os
import re
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import func, select  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

import app.models  # noqa: E402,F401
from app.models.medicine import Ingredient, Manufacturer, Medicine, MedicineCategory, MedicineIngredient  # noqa: E402

ALLOWED_FORMS = {"tablet", "capsule", "syrup", "suspension", "injection", "cream", "ointment",
                 "drops", "inhaler", "sachet", "gel", "other"}
YES = {"yes", "y", "true", "1", "rx"}


def get_session():
    import app.core.database as database
    if hasattr(database, "SessionLocal"):
        return database.SessionLocal()
    engine = getattr(database, "engine", None)
    if engine is None:
        from sqlalchemy import create_engine
        from app.core.config import settings
        engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)
    return sessionmaker(bind=engine)()


def slugify(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:120]


def get_or_create(db, model, name, **extra):
    obj = db.scalar(select(model).where(func.lower(model.name) == name.lower()))
    if obj is None:
        obj = model(name=name, **extra)
        db.add(obj)
        db.flush()
    return obj


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv_file")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--unverified", action="store_true")
    args = ap.parse_args()
    with open(args.csv_file, newline="", encoding="utf-8-sig") as fh:
        rows = list(csv.DictReader(fh))
    db = get_session()
    added = skipped = errors = 0
    try:
        for n, row in enumerate(rows, start=2):
            row = {k.strip(): (v or "").strip() for k, v in row.items() if k}
            brand, generic, strength = row.get("brand_name"), row.get("generic_name"), row.get("strength")
            form = row.get("dosage_form", "").lower()
            maker, cat = row.get("manufacturer"), row.get("category")
            if not (brand and generic and strength and form and maker):
                print(f"  ! line {n}: missing required value, skipped"); errors += 1; continue
            if form not in ALLOWED_FORMS:
                print(f"  ! line {n}: dosage_form '{form}' not allowed"); errors += 1; continue
            manufacturer = get_or_create(db, Manufacturer, maker, country="Pakistan")
            category = get_or_create(db, MedicineCategory, cat, slug=slugify(cat)) if cat else None
            exists = db.scalar(select(Medicine).where(
                func.lower(Medicine.brand_name) == brand.lower(), func.lower(Medicine.strength) == strength.lower(),
                Medicine.dosage_form == form, Medicine.manufacturer_id == manufacturer.id))
            if exists:
                print(f"  = {brand} {strength} {form} already in catalog, skipped"); skipped += 1; continue
            med = Medicine(brand_name=brand, generic_name=generic, strength=strength, dosage_form=form,
                           pack_size=row.get("pack_size") or None, manufacturer_id=manufacturer.id,
                           category_id=category.id if category else None,
                           requires_prescription=row.get("requires_prescription", "").lower() in YES,
                           description=row.get("description") or None, is_verified=not args.unverified)
            db.add(med)
            db.flush()
            for part in [p.strip() for p in generic.split("+") if p.strip()]:
                ing = get_or_create(db, Ingredient, part)
                db.add(MedicineIngredient(medicine_id=med.id, ingredient_id=ing.id))
            print(f"  + {brand} {strength} {form}  ({maker})"); added += 1
        if args.dry_run:
            db.rollback(); print(f"\nDRY RUN - nothing saved. Would add {added}, skip {skipped}, errors {errors}.")
        else:
            db.commit(); print(f"\nDone. Added {added}, skipped {skipped}, errors {errors}.")
    except Exception:
        db.rollback(); raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
