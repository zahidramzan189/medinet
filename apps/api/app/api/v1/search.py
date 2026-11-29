from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_optional_user
from app.models import Medicine, Pharmacy, Reservation, Review, SearchHistory, User
from app.models.base import ReservationStatus
from app.schemas.domain import SearchResponse
from app.services import search_service
from app.services.visibility import live_pharmacy

router = APIRouter(prefix="/search", tags=["search"])


@router.get("", response_model=SearchResponse)
def search(
    q: str = Query(..., min_length=1, max_length=120),
    lat: float | None = Query(None, ge=-90, le=90), lng: float | None = Query(None, ge=-180, le=180),
    city: str | None = None, category_id: int | None = None, dosage_form: str | None = None, strength: str | None = None,
    min_price: float | None = Query(None, ge=0), max_price: float | None = Query(None, ge=0),
    max_distance_km: float | None = Query(None, gt=0, le=500), in_stock_only: bool = True,
    sort: str = Query("relevance", pattern="^(relevance|nearest|price|stock)$"), limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db), user: User | None = Depends(get_optional_user),
):
    return search_service.search(db, q, user_id=user.id if user else None, lat=lat, lng=lng, city=city, category_id=category_id,
                                 dosage_form=dosage_form, strength=strength, min_price=min_price, max_price=max_price,
                                 max_distance_km=max_distance_km, in_stock_only=in_stock_only, sort=sort, limit=limit)


@router.get("/suggest")
def suggest(q: str = Query(..., min_length=1, max_length=60), db: Session = Depends(get_db)):
    idx = search_service.get_index(db)
    ids = [m.id for m in idx.search(q, limit=8)]
    meds = {m.id: m for m in db.scalars(select(Medicine).where(Medicine.id.in_(ids or [-1]))).unique().all()}
    return [{"id": i, "label": f"{meds[i].brand_name} {meds[i].strength}", "generic": meds[i].generic_name, "form": meds[i].dosage_form}
            for i in ids if i in meds]


@router.get("/popular")
def popular(db: Session = Depends(get_db), days: int = Query(30, le=365)):
    rows = db.execute(select(Medicine.id, Medicine.brand_name, Medicine.strength, func.count(SearchHistory.id).label("n"))
                      .join(SearchHistory, SearchHistory.matched_medicine_id == Medicine.id)
                      .where(SearchHistory.created_at >= func.now() - timedelta(days=days))
                      .group_by(Medicine.id).order_by(func.count(SearchHistory.id).desc()).limit(8)).all()
    return [{"id": r.id, "label": f"{r.brand_name} {r.strength}", "searches": r.n} for r in rows]


@router.get("/stats")
def public_stats(db: Session = Depends(get_db)):
    """Live platform counts for the landing page (never hardcoded)."""
    approved = live_pharmacy()
    return {
        "verified_pharmacies": db.scalar(select(func.count(Pharmacy.id)).where(approved, Pharmacy.deleted_at.is_(None))) or 0,
        "cities": db.scalar(select(func.count(func.distinct(Pharmacy.city))).where(approved)) or 0,
        "medicines": db.scalar(select(func.count(Medicine.id)).where(Medicine.is_verified.is_(True), Medicine.deleted_at.is_(None))) or 0,
        "reservations_fulfilled": db.scalar(select(func.count(Reservation.id)).where(Reservation.status == ReservationStatus.COLLECTED)) or 0,
        "includes_sample_data": bool(db.scalar(select(Pharmacy.id).where(approved, Pharmacy.is_sample_data.is_(True)).limit(1))),
    }


@router.get("/testimonials")
def testimonials(db: Session = Depends(get_db)):
    """Real customer reviews (4-5 stars, with a comment). Empty until customers leave reviews."""
    rows = db.execute(select(Review, User.full_name, Pharmacy.name).join(User, User.id == Review.user_id).join(Pharmacy, Pharmacy.id == Review.pharmacy_id)
                      .where(Review.is_visible.is_(True), Review.rating >= 4, Review.comment.is_not(None)).order_by(Review.created_at.desc()).limit(6)).all()
    return [{"rating": r.rating, "comment": r.comment, "author": n.split(" ")[0], "pharmacy": p} for r, n, p in rows]
