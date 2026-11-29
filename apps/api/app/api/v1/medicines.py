from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.utils import paginate
from app.core.database import get_db
from app.ml.alternatives import find_alternatives
from app.models import (
    Manufacturer,
    Medicine,
    MedicineCategory,
    Pharmacy,
    PharmacyInventory,
)
from app.schemas.common import Page
from app.schemas.domain import (
    CategoryOut,
    ManufacturerOut,
    MedicineOut,
    PharmacyOut,
    SearchOffer,
)
from app.services.search_service import catalog_records, haversine_km
from app.services.visibility import live_pharmacy

router = APIRouter(prefix="/medicines", tags=["medicines"])


@router.get("", response_model=Page[MedicineOut])
def list_medicines(db: Session = Depends(get_db), q: str | None = None, category_id: int | None = None, dosage_form: str | None = None,
                   prescription: bool | None = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100)):
    stmt = select(Medicine).where(Medicine.deleted_at.is_(None), Medicine.is_verified.is_(True))
    if q:
        stmt = stmt.where(or_(Medicine.brand_name.ilike(f"%{q}%"), Medicine.generic_name.ilike(f"%{q}%")))
    if category_id:
        stmt = stmt.where(Medicine.category_id == category_id)
    if dosage_form:
        stmt = stmt.where(Medicine.dosage_form == dosage_form)
    if prescription is not None:
        stmt = stmt.where(Medicine.requires_prescription.is_(prescription))
    items, total = paginate(db, stmt.order_by(Medicine.brand_name), page, page_size)
    return Page(items=[MedicineOut.model_validate(m) for m in items], total=total, page=page, page_size=page_size)


@router.get("/categories", response_model=list[CategoryOut])
def categories(db: Session = Depends(get_db)):
    return db.scalars(select(MedicineCategory).order_by(MedicineCategory.name)).all()


@router.get("/manufacturers", response_model=list[ManufacturerOut])
def manufacturers(db: Session = Depends(get_db)):
    return db.scalars(select(Manufacturer).order_by(Manufacturer.name)).all()


@router.get("/dosage-forms", response_model=list[str])
def dosage_forms(db: Session = Depends(get_db)):
    return sorted(db.scalars(select(Medicine.dosage_form).distinct()).all())


@router.get("/{medicine_id}", response_model=MedicineOut)
def get_medicine(medicine_id: int, db: Session = Depends(get_db)):
    m = db.get(Medicine, medicine_id)
    if m is None or m.deleted_at is not None or not m.is_verified:
        raise HTTPException(404, "Medicine not found")
    return MedicineOut.model_validate(m)


@router.get("/{medicine_id}/availability", response_model=list[SearchOffer])
def availability(medicine_id: int, db: Session = Depends(get_db), lat: float | None = None, lng: float | None = None,
                 sort: str = Query("price", pattern="^(price|nearest|stock)$"), include_out_of_stock: bool = False):
    """Price comparison / availability across approved pharmacies — real inventory only."""
    rows = db.scalars(select(PharmacyInventory).join(Pharmacy).where(
        PharmacyInventory.medicine_id == medicine_id, PharmacyInventory.is_published.is_(True),
        live_pharmacy(), Pharmacy.deleted_at.is_(None))).unique().all()
    out = []
    for inv in rows:
        if not include_out_of_stock and inv.available_quantity <= 0:
            continue
        dist = round(haversine_km(lat, lng, inv.pharmacy.latitude, inv.pharmacy.longitude), 2) if lat is not None and lng is not None else None
        p = PharmacyOut.model_validate(inv.pharmacy)
        p.distance_km = dist
        out.append(SearchOffer(inventory_id=inv.id, pharmacy=p, price=float(inv.price), available_quantity=inv.available_quantity,
                               stock_status=inv.stock_status, last_stock_update_at=inv.last_stock_update_at, distance_km=dist))
    key = {"price": lambda o: o.price, "stock": lambda o: -o.available_quantity, "nearest": lambda o: o.distance_km if o.distance_km is not None else 1e9}[sort]
    return sorted(out, key=key)


@router.get("/{medicine_id}/alternatives")
def alternatives(medicine_id: int, db: Session = Depends(get_db)):
    catalog = catalog_records(db)
    target = next((r for r in catalog if r.id == medicine_id), None)
    if target is None:
        raise HTTPException(404, "Medicine not found")
    res = find_alternatives(target, catalog)
    ids = [a["id"] for a in res["same_formulation"] + res["related"]]
    meds = {m.id: MedicineOut.model_validate(m) for m in db.scalars(select(Medicine).where(Medicine.id.in_(ids or [-1]))).unique().all()}
    stock = dict(db.execute(select(PharmacyInventory.medicine_id, func.count()).join(Pharmacy)
                            .where(PharmacyInventory.medicine_id.in_(ids or [-1]), live_pharmacy(),
                                   PharmacyInventory.quantity_on_hand > PharmacyInventory.reserved_quantity)
                            .group_by(PharmacyInventory.medicine_id)).all())
    for group in ("same_formulation", "related"):
        for a in res[group]:
            a["medicine"] = meds.get(a["id"])
            a["pharmacies_in_stock"] = stock.get(a["id"], 0)
    return res
