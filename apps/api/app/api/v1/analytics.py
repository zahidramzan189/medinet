"""Network analytics for admins and analysts; pharmacy analytics for pharmacists."""
from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Date, case, cast, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_staff_pharmacy, require_roles
from app.models import (
    Medicine,
    Pharmacy,
    PharmacyInventory,
    Reservation,
    ReservationItem,
    SearchHistory,
    StockTransaction,
    User,
)
from app.models.base import ReservationStatus as RS
from app.models.base import RoleName
from app.services.visibility import live_pharmacy

router = APIRouter(prefix="/analytics", tags=["analytics"])
Network = Depends(require_roles(RoleName.ADMIN, RoleName.ANALYST))


def _since(days: int):
    return func.now() - timedelta(days=days)


@router.get("/demand-trends")
def demand_trends(_: User = Network, db: Session = Depends(get_db), days: int = Query(30, le=365), city: str | None = None):
    s = select(cast(SearchHistory.created_at, Date).label("d"), func.count()).where(SearchHistory.created_at >= _since(days))
    if city:
        s = s.where(func.lower(SearchHistory.city) == city.lower())
    searches = dict(db.execute(s.group_by("d")).all())
    r = (select(cast(Reservation.created_at, Date).label("d"), func.coalesce(func.sum(ReservationItem.quantity), 0))
         .join(ReservationItem).join(Pharmacy, Pharmacy.id == Reservation.pharmacy_id).where(Reservation.created_at >= _since(days)))
    if city:
        r = r.where(func.lower(Pharmacy.city) == city.lower())
    reserved = dict(db.execute(r.group_by("d")).all())
    out, d0 = [], date.today() - timedelta(days=days - 1)
    for i in range(days):
        d = d0 + timedelta(days=i)
        out.append({"date": d.isoformat(), "searches": int(searches.get(d, 0)), "reserved_units": int(reserved.get(d, 0))})
    return out


@router.get("/top-medicines")
def top_medicines(_: User = Network, db: Session = Depends(get_db), days: int = Query(30, le=365), limit: int = Query(10, le=50)):
    rows = db.execute(select(Medicine.id, Medicine.brand_name, Medicine.strength, func.count(SearchHistory.id).label("searches"))
                      .join(SearchHistory, SearchHistory.matched_medicine_id == Medicine.id).where(SearchHistory.created_at >= _since(days))
                      .group_by(Medicine.id).order_by(func.count(SearchHistory.id).desc()).limit(limit)).all()
    return [{"medicine_id": r.id, "name": f"{r.brand_name} {r.strength}", "searches": r.searches} for r in rows]


@router.get("/regional-availability")
def regional_availability(_: User = Network, db: Session = Depends(get_db), medicine_id: int | None = None):
    avail = PharmacyInventory.quantity_on_hand - PharmacyInventory.reserved_quantity
    stmt = (select(Pharmacy.city, func.count(func.distinct(Pharmacy.id)).label("pharmacies"),
                   func.count(PharmacyInventory.id).label("listings"),
                   func.sum(case((avail > 0, 1), else_=0)).label("in_stock"),
                   func.sum(case((avail <= 0, 1), else_=0)).label("out_of_stock"),
                   func.coalesce(func.sum(avail), 0).label("units"))
            .join(PharmacyInventory, PharmacyInventory.pharmacy_id == Pharmacy.id)
            .where(live_pharmacy(), PharmacyInventory.is_published.is_(True)))
    if medicine_id:
        stmt = stmt.where(PharmacyInventory.medicine_id == medicine_id)
    rows = db.execute(stmt.group_by(Pharmacy.city).order_by(Pharmacy.city)).all()
    return [{"city": r.city, "pharmacies": r.pharmacies, "listings": r.listings, "in_stock": int(r.in_stock or 0), "out_of_stock": int(r.out_of_stock or 0),
             "availability_rate": round(int(r.in_stock or 0) / r.listings, 3) if r.listings else None, "units": int(r.units)} for r in rows]


@router.get("/shortages")
def shortages(_: User = Network, db: Session = Depends(get_db), days: int = Query(14, le=90), limit: int = Query(20, le=100)):
    """Medicines people search for that few approved pharmacies have in stock. Ratio of demand to supply."""
    demand = dict(db.execute(select(SearchHistory.matched_medicine_id, func.count()).where(SearchHistory.created_at >= _since(days), SearchHistory.matched_medicine_id.is_not(None))
                             .group_by(SearchHistory.matched_medicine_id)).all())
    zero_results = db.scalar(select(func.count()).where(SearchHistory.created_at >= _since(days), SearchHistory.results_count == 0).select_from(SearchHistory)) or 0
    supply = dict(db.execute(select(PharmacyInventory.medicine_id, func.count()).join(Pharmacy)
                             .where(live_pharmacy(), PharmacyInventory.quantity_on_hand > PharmacyInventory.reserved_quantity)
                             .group_by(PharmacyInventory.medicine_id)).all())
    meds = {m.id: m for m in db.scalars(select(Medicine).where(Medicine.id.in_(list(demand) or [-1]))).unique().all()}
    rows = []
    for mid, n in demand.items():
        s = supply.get(mid, 0)
        if mid in meds:
            rows.append({"medicine_id": mid, "name": f"{meds[mid].brand_name} {meds[mid].strength}", "searches": n, "pharmacies_in_stock": s,
                         "shortage_index": round(n / (s + 1), 2)})
    rows.sort(key=lambda r: -r["shortage_index"])
    return {"window_days": days, "zero_result_searches": zero_results, "items": rows[:limit]}


@router.get("/shortage-trend")
def shortage_trend(_: User = Network, db: Session = Depends(get_db), days: int = Query(30, le=180)):
    rows = db.execute(select(cast(SearchHistory.created_at, Date).label("d"), func.count().label("total"),
                             func.sum(case((SearchHistory.results_count == 0, 1), else_=0)).label("zero"))
                      .where(SearchHistory.created_at >= _since(days)).group_by("d").order_by("d")).all()
    return [{"date": r.d.isoformat(), "searches": r.total, "unfulfilled": int(r.zero or 0), "unfulfilled_rate": round(int(r.zero or 0) / r.total, 3)} for r in rows]


@router.get("/pharmacy")
def pharmacy_analytics(user: User = Depends(require_roles(RoleName.PHARMACIST)), db: Session = Depends(get_db), days: int = Query(30, le=365)):
    p = get_staff_pharmacy(db, user)
    movement = db.execute(select(cast(StockTransaction.created_at, Date).label("d"), StockTransaction.reason, func.sum(StockTransaction.change))
                          .where(StockTransaction.pharmacy_id == p.id, StockTransaction.created_at >= _since(days)).group_by("d", StockTransaction.reason).order_by("d")).all()
    by_day: dict[str, dict] = {}
    for d, reason, total in movement:
        by_day.setdefault(d.isoformat(), {"date": d.isoformat()})[reason] = int(total)
    top = db.execute(select(ReservationItem.medicine_name, func.sum(ReservationItem.quantity).label("units"), func.sum(ReservationItem.quantity * ReservationItem.unit_price).label("value"))
                     .join(Reservation).where(Reservation.pharmacy_id == p.id, Reservation.status == RS.COLLECTED, Reservation.created_at >= _since(days))
                     .group_by(ReservationItem.medicine_name).order_by(func.sum(ReservationItem.quantity).desc()).limit(10)).all()
    statuses = dict(db.execute(select(Reservation.status, func.count()).where(Reservation.pharmacy_id == p.id, Reservation.created_at >= _since(days)).group_by(Reservation.status)).all())
    handled = sum(statuses.get(s, 0) for s in (RS.CONFIRMED, RS.READY, RS.COLLECTED, RS.REJECTED))
    return {
        "stock_movement": list(by_day.values()),
        "top_collected": [{"name": n, "units": int(u), "value": float(v)} for n, u, v in top],
        "reservation_status": statuses,
        "acceptance_rate": round((handled - statuses.get(RS.REJECTED, 0)) / handled, 3) if handled else None,
        "collected_value": round(sum(float(v) for _, _, v in top), 2),
    }
