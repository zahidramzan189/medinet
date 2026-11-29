"""Medicine search across approved pharmacy inventories."""
import math
import threading
import time
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.ml.search_matcher import CatalogRecord, MedicineSearchIndex
from app.ml.text import normalize
from app.models import Medicine, Pharmacy, PharmacyInventory, SearchHistory
from app.schemas.domain import (
    MedicineOut,
    PharmacyOut,
    SearchOffer,
    SearchResponse,
    SearchResult,
)
from app.services.visibility import live_pharmacy

_INDEX: MedicineSearchIndex | None = None
_INDEX_KEY: tuple | None = None
_INDEX_AT = 0.0
_LOCK = threading.Lock()
INDEX_TTL = 300


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def catalog_records(db: Session) -> list[CatalogRecord]:
    meds = db.scalars(select(Medicine).where(Medicine.deleted_at.is_(None), Medicine.is_verified.is_(True))).unique().all()
    return [CatalogRecord(id=m.id, brand_name=m.brand_name, generic_name=m.generic_name, strength=m.strength, dosage_form=m.dosage_form,
                          manufacturer=m.manufacturer.name, category=m.category.name if m.category else None,
                          ingredients=[mi.ingredient.name for mi in m.ingredients], is_verified=m.is_verified) for m in meds]


def get_index(db: Session) -> MedicineSearchIndex:
    """Cached index, rebuilt when the catalog changes (count + max(updated_at)) or after TTL."""
    global _INDEX, _INDEX_KEY, _INDEX_AT
    key = tuple(db.execute(select(func.count(Medicine.id), func.max(Medicine.updated_at)).where(Medicine.deleted_at.is_(None))).one())
    with _LOCK:
        if _INDEX is None or key != _INDEX_KEY or time.time() - _INDEX_AT > INDEX_TTL:
            _INDEX = MedicineSearchIndex(catalog_records(db))
            _INDEX_KEY, _INDEX_AT = key, time.time()
        return _INDEX


def invalidate_index() -> None:
    global _INDEX
    with _LOCK:
        _INDEX = None


def search(
    db: Session, q: str, *, user_id: int | None = None, lat: float | None = None, lng: float | None = None,
    city: str | None = None, category_id: int | None = None, dosage_form: str | None = None, strength: str | None = None,
    min_price: float | None = None, max_price: float | None = None, max_distance_km: float | None = None,
    in_stock_only: bool = True, sort: str = "relevance", limit: int = 20,
) -> SearchResponse:
    index = get_index(db)
    matches = index.search(q, limit=limit * 2)
    did_you_mean = index.did_you_mean(q) if not matches or matches[0].score < 0.7 else None
    med_ids = [m.id for m in matches]
    meds = {m.id: m for m in db.scalars(select(Medicine).where(Medicine.id.in_(med_ids))).unique().all()} if med_ids else {}

    inv_q = (select(PharmacyInventory).join(Pharmacy)
             .where(PharmacyInventory.medicine_id.in_(med_ids or [-1]), PharmacyInventory.is_published.is_(True),
                    live_pharmacy(), Pharmacy.deleted_at.is_(None)))
    if city:
        inv_q = inv_q.where(func.lower(Pharmacy.city) == city.lower())
    if min_price is not None:
        inv_q = inv_q.where(PharmacyInventory.price >= min_price)
    if max_price is not None:
        inv_q = inv_q.where(PharmacyInventory.price <= max_price)
    offers_by_med: dict[int, list[SearchOffer]] = {}
    for inv in db.scalars(inv_q).unique().all():
        if in_stock_only and inv.available_quantity <= 0:
            continue
        dist = round(haversine_km(lat, lng, inv.pharmacy.latitude, inv.pharmacy.longitude), 2) if lat is not None and lng is not None else None
        if max_distance_km is not None and dist is not None and dist > max_distance_km:
            continue
        p = PharmacyOut.model_validate(inv.pharmacy)
        p.distance_km = dist
        offers_by_med.setdefault(inv.medicine_id, []).append(SearchOffer(
            inventory_id=inv.id, pharmacy=p, price=float(inv.price), available_quantity=inv.available_quantity,
            stock_status=inv.stock_status, last_stock_update_at=inv.last_stock_update_at, distance_km=dist))

    results: list[SearchResult] = []
    for m in matches:
        med = meds.get(m.id)
        if med is None:
            continue
        if category_id and med.category_id != category_id:
            continue
        if dosage_form and med.dosage_form != dosage_form:
            continue
        if strength and normalize(strength) != normalize(med.strength):
            continue
        offers = offers_by_med.get(m.id, [])
        if sort == "price":
            offers.sort(key=lambda o: o.price)
        elif sort == "stock":
            offers.sort(key=lambda o: -o.available_quantity)
        else:  # nearest by default when location given
            offers.sort(key=lambda o: (o.distance_km if o.distance_km is not None else 1e9, o.price))
        results.append(SearchResult(medicine=MedicineOut.model_validate(med), match_score=m.score, match_reason=m.reason,
                                    offers=offers, min_price=min((o.price for o in offers), default=None),
                                    pharmacies_in_stock=sum(1 for o in offers if o.available_quantity > 0)))
    if sort == "price":
        results.sort(key=lambda r: (r.min_price is None, r.min_price or 0))
    elif sort == "nearest":
        results.sort(key=lambda r: min((o.distance_km for o in r.offers if o.distance_km is not None), default=1e9))
    elif sort == "stock":
        results.sort(key=lambda r: -sum(o.available_quantity for o in r.offers))
    results = results[:limit]

    # Log once: the same signed-in user repeating the same search within a minute (page re-renders, a location
    # arriving a moment later, React dev double effects) is one search, not several.
    nq = normalize(q)[:255]
    recent_dup = user_id is not None and db.scalar(select(SearchHistory.id).where(
        SearchHistory.user_id == user_id, SearchHistory.normalized_query == nq,
        SearchHistory.created_at >= datetime.now(UTC) - timedelta(seconds=60)).limit(1)) is not None
    if not recent_dup:
        db.add(SearchHistory(user_id=user_id, query=q[:255], normalized_query=nq,
                           matched_medicine_id=results[0].medicine.id if results else None, results_count=len(results),
                           city=city, latitude=round(lat, 3) if lat is not None else None, longitude=round(lng, 3) if lng is not None else None,
                           created_at=datetime.now(UTC)))
    db.commit()
    return SearchResponse(query=q, normalized_query=normalize(q), did_you_mean=did_you_mean, results=results, total=len(results))
