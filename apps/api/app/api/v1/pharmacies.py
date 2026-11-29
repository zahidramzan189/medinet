from datetime import date, timedelta

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
)
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.utils import client_ip, inventory_out, save_upload
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user, get_staff_pharmacy, require_roles
from app.core.security import hash_password, new_opaque_token
from app.models import (
    MedicineBatch,
    Pharmacy,
    PharmacyDocument,
    PharmacyInventory,
    PharmacyStaff,
    Reservation,
    Review,
    Role,
    StockTransaction,
    User,
    UserProfile,
)
from app.models.base import PharmacyStatus, RoleName
from app.models.base import ReservationStatus as RS
from app.schemas.common import Message
from app.schemas.domain import (
    DocumentOut,
    InventoryOut,
    PharmacyOut,
    PharmacyUpdate,
    StaffCreate,
    StaffOut,
)
from app.services.audit import audit
from app.services.auth_service import issue_one_time_token
from app.services.email import queue_email
from app.services.search_service import haversine_km
from app.services.visibility import live_pharmacy

router = APIRouter(prefix="/pharmacies", tags=["pharmacies"])
Pharmacist = Depends(require_roles(RoleName.PHARMACIST))


def _ratings(db: Session, ids: list[int]) -> dict[int, float]:
    if not ids:
        return {}
    rows = db.execute(select(Review.pharmacy_id, func.avg(Review.rating)).where(Review.pharmacy_id.in_(ids), Review.is_visible.is_(True)).group_by(Review.pharmacy_id)).all()
    return {pid: round(float(avg), 2) for pid, avg in rows}


# ---------------- Public ----------------
@router.get("", response_model=list[PharmacyOut])
def list_pharmacies(
    db: Session = Depends(get_db), q: str | None = None, city: str | None = None,
    lat: float | None = Query(None, ge=-90, le=90), lng: float | None = Query(None, ge=-180, le=180),
    radius_km: float = Query(25, gt=0, le=500), delivery: bool | None = None, open_24h: bool | None = None, limit: int = Query(50, le=200),
):
    stmt = select(Pharmacy).where(live_pharmacy(), Pharmacy.deleted_at.is_(None))
    if q:
        stmt = stmt.where(or_(Pharmacy.name.ilike(f"%{q}%"), Pharmacy.address_line.ilike(f"%{q}%")))
    if city:
        stmt = stmt.where(func.lower(Pharmacy.city) == city.lower())
    if delivery is not None:
        stmt = stmt.where(Pharmacy.offers_delivery.is_(delivery))
    if open_24h:
        stmt = stmt.where(Pharmacy.is_24_hours.is_(True))
    if lat is not None and lng is not None:
        dlat = radius_km / 111.0
        stmt = stmt.where(Pharmacy.latitude.between(lat - dlat, lat + dlat))
    rows = db.scalars(stmt.limit(1000)).all()
    ratings = _ratings(db, [p.id for p in rows])
    out = []
    for p in rows:
        po = PharmacyOut.model_validate(p)
        po.rating = ratings.get(p.id)
        if lat is not None and lng is not None:
            po.distance_km = round(haversine_km(lat, lng, p.latitude, p.longitude), 2)
            if po.distance_km > radius_km:
                continue
        out.append(po)
    out.sort(key=lambda p: (p.distance_km if p.distance_km is not None else 0, p.name))
    return out[:limit]


@router.get("/featured", response_model=list[PharmacyOut])
def featured(db: Session = Depends(get_db)):
    rows = db.execute(select(Pharmacy, func.avg(Review.rating).label("r")).outerjoin(Review, Review.pharmacy_id == Pharmacy.id)
                      .where(live_pharmacy(), Pharmacy.deleted_at.is_(None))
                      .group_by(Pharmacy.id).order_by(func.avg(Review.rating).desc().nulls_last()).limit(6)).all()
    out = []
    for p, r in rows:
        po = PharmacyOut.model_validate(p)
        po.rating = round(float(r), 2) if r is not None else None
        out.append(po)
    return out


@router.get("/{pharmacy_id}", response_model=PharmacyOut)
def get_pharmacy(pharmacy_id: int, db: Session = Depends(get_db)):
    p = db.get(Pharmacy, pharmacy_id)
    if p is None or not p.is_approved or p.deleted_at is not None or (p.is_sample_data and not settings.SHOW_SAMPLE_DATA):
        raise HTTPException(404, "Pharmacy not found")
    po = PharmacyOut.model_validate(p)
    po.rating = _ratings(db, [p.id]).get(p.id)
    return po


@router.get("/{pharmacy_id}/inventory", response_model=list[InventoryOut])
def public_inventory(pharmacy_id: int, db: Session = Depends(get_db), q: str | None = None):
    p = db.get(Pharmacy, pharmacy_id)
    if p is None or not p.is_approved or p.deleted_at is not None or (p.is_sample_data and not settings.SHOW_SAMPLE_DATA):
        raise HTTPException(404, "Pharmacy not found")
    stmt = select(PharmacyInventory).where(PharmacyInventory.pharmacy_id == pharmacy_id, PharmacyInventory.is_published.is_(True))
    rows = db.scalars(stmt).unique().all()
    if q:
        ql = q.lower()
        rows = [r for r in rows if ql in r.medicine.brand_name.lower() or ql in r.medicine.generic_name.lower()]
    return [inventory_out(r) for r in rows]


@router.get("/{pharmacy_id}/reviews")
def reviews(pharmacy_id: int, db: Session = Depends(get_db)):
    rows = db.execute(select(Review, User.full_name).join(User, User.id == Review.user_id)
                      .where(Review.pharmacy_id == pharmacy_id, Review.is_visible.is_(True)).order_by(Review.created_at.desc()).limit(50)).all()
    return [{"id": r.id, "rating": r.rating, "comment": r.comment, "author": name.split(" ")[0], "created_at": r.created_at} for r, name in rows]


# ---------------- Pharmacist: own pharmacy ----------------
@router.get("/me/profile", response_model=PharmacyOut)
def my_pharmacy(user: User = Pharmacist, db: Session = Depends(get_db)):
    return PharmacyOut.model_validate(get_staff_pharmacy(db, user))


@router.patch("/me/profile", response_model=PharmacyOut)
def update_my_pharmacy(data: PharmacyUpdate, request: Request, user: User = Pharmacist, db: Session = Depends(get_db)):
    p = get_staff_pharmacy(db, user)
    staff = db.scalar(select(PharmacyStaff).where(PharmacyStaff.pharmacy_id == p.id, PharmacyStaff.user_id == user.id))
    if staff.staff_role != "owner":
        raise HTTPException(403, "Only the owner can edit pharmacy details")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    audit(db, user.id, "pharmacy.update", "pharmacy", p.id, data.model_dump(exclude_unset=True), client_ip(request))
    db.commit()
    return PharmacyOut.model_validate(p)


@router.get("/me/documents", response_model=list[DocumentOut])
def my_documents(user: User = Pharmacist, db: Session = Depends(get_db)):
    p = get_staff_pharmacy(db, user)
    return db.scalars(select(PharmacyDocument).where(PharmacyDocument.pharmacy_id == p.id).order_by(PharmacyDocument.created_at.desc())).all()


@router.post("/me/documents", response_model=DocumentOut, status_code=201)
async def upload_document(request: Request, doc_type: str = Form(..., pattern="^(drug_sale_license|pharmacist_registration|cnic|ntn|other)$"),
                          file: UploadFile = File(...), user: User = Pharmacist, db: Session = Depends(get_db)):
    p = get_staff_pharmacy(db, user)
    meta = await save_upload(file, f"pharmacy_{p.id}")
    doc = PharmacyDocument(pharmacy_id=p.id, doc_type=doc_type, file_path=meta["path"], original_name=meta["original"],
                           mime_type=meta["mime"], size_bytes=meta["size"], sha256=meta["sha256"])
    db.add(doc)
    if p.status in (PharmacyStatus.PENDING, PharmacyStatus.REJECTED):
        p.status = PharmacyStatus.UNDER_REVIEW
    audit(db, user.id, "pharmacy.document_upload", "pharmacy", p.id, {"doc_type": doc_type}, client_ip(request))
    db.commit()
    return doc


@router.get("/documents/{doc_id}/file")
def download_document(doc_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc = db.get(PharmacyDocument, doc_id)
    if doc is None:
        raise HTTPException(404, "Not found")
    if user.role_name != RoleName.ADMIN:
        get_staff_pharmacy(db, user, doc.pharmacy_id)
    return FileResponse(doc.file_path, media_type=doc.mime_type, filename=doc.original_name)


@router.get("/me/dashboard")
def dashboard(user: User = Pharmacist, db: Session = Depends(get_db)):
    p = get_staff_pharmacy(db, user)
    invs = db.scalars(select(PharmacyInventory).where(PharmacyInventory.pharmacy_id == p.id)).unique().all()
    soon = date.today() + timedelta(days=60)
    expiring = db.scalar(select(func.count(MedicineBatch.id)).join(PharmacyInventory)
                         .where(PharmacyInventory.pharmacy_id == p.id, MedicineBatch.quantity > 0,
                                MedicineBatch.expiry_date > date.today(), MedicineBatch.expiry_date <= soon)) or 0
    res_counts = dict(db.execute(select(Reservation.status, func.count()).where(Reservation.pharmacy_id == p.id).group_by(Reservation.status)).all())
    trend = db.execute(select(func.date_trunc("day", StockTransaction.created_at).label("d"),
                              func.sum(func.greatest(StockTransaction.change, 0)), func.sum(func.least(StockTransaction.change, 0)))
                       .where(StockTransaction.pharmacy_id == p.id, StockTransaction.created_at >= func.now() - timedelta(days=30))
                       .group_by("d").order_by("d")).all()
    recent = db.scalars(select(StockTransaction).where(StockTransaction.pharmacy_id == p.id).order_by(StockTransaction.created_at.desc()).limit(8)).all()
    names = {i.medicine_id: f"{i.medicine.brand_name} {i.medicine.strength}" for i in invs}
    return {
        "pharmacy": PharmacyOut.model_validate(p),
        "total_items": len(invs),
        "total_units": sum(i.quantity_on_hand for i in invs),
        "available_items": sum(1 for i in invs if i.available_quantity > 0),
        "low_stock": sum(1 for i in invs if i.stock_status == "low_stock"),
        "out_of_stock": sum(1 for i in invs if i.stock_status == "out_of_stock"),
        "expiring_batches": expiring,
        "inventory_value": round(sum(float(i.price) * i.quantity_on_hand for i in invs), 2),
        "reservations": {s: res_counts.get(s, 0) for s in RS.ALL},
        "inventory_trend": [{"date": d.date().isoformat(), "in": int(a or 0), "out": int(-(b or 0))} for d, a, b in trend],
        "recent_activity": [{"id": t.id, "medicine": names.get(t.medicine_id, f"#{t.medicine_id}"), "change": t.change, "reason": t.reason,
                             "created_at": t.created_at} for t in recent],
    }


# ---------------- Staff ----------------
@router.get("/me/staff", response_model=list[StaffOut])
def list_staff(user: User = Pharmacist, db: Session = Depends(get_db)):
    p = get_staff_pharmacy(db, user)
    rows = db.execute(select(PharmacyStaff, User).join(User, User.id == PharmacyStaff.user_id).where(PharmacyStaff.pharmacy_id == p.id)).all()
    return [StaffOut(id=s.id, user_id=u.id, full_name=u.full_name, email=u.email, staff_role=s.staff_role, can_manage_inventory=s.can_manage_inventory,
                     can_process_reservations=s.can_process_reservations, is_active=s.is_active) for s, u in rows]


@router.post("/me/staff", response_model=StaffOut, status_code=201)
def add_staff(data: StaffCreate, request: Request, user: User = Pharmacist, db: Session = Depends(get_db)):
    p = get_staff_pharmacy(db, user)
    me = db.scalar(select(PharmacyStaff).where(PharmacyStaff.pharmacy_id == p.id, PharmacyStaff.user_id == user.id))
    if me.staff_role != "owner":
        raise HTTPException(403, "Only the owner can manage staff")
    email = data.email.lower()
    member = db.scalar(select(User).where(User.email == email))
    if member is None:
        role = db.scalar(select(Role).where(Role.name == RoleName.PHARMACIST))
        member = User(email=email, full_name=data.full_name, password_hash=hash_password(new_opaque_token()), role_id=role.id, status="pending_verification")
        member.profile = UserProfile()
        db.add(member)
        db.flush()
        raw = issue_one_time_token(db, member, "reset_password", 72)
        from app.core.config import settings
        queue_email(email, f"You've been added to {p.name} on MediNet",
                    f"Set your password to activate your staff account: {settings.FRONTEND_URL}/reset-password?token={raw}")
    elif member.role_name != RoleName.PHARMACIST:
        raise HTTPException(409, "That email belongs to a non-pharmacy account")
    if db.scalar(select(PharmacyStaff).where(PharmacyStaff.pharmacy_id == p.id, PharmacyStaff.user_id == member.id)):
        raise HTTPException(409, "Already a staff member")
    s = PharmacyStaff(pharmacy_id=p.id, user_id=member.id, staff_role=data.staff_role, can_manage_inventory=data.can_manage_inventory,
                      can_process_reservations=data.can_process_reservations)
    db.add(s)
    audit(db, user.id, "pharmacy.staff_add", "pharmacy", p.id, {"user": member.id}, client_ip(request))
    db.commit()
    return StaffOut(id=s.id, user_id=member.id, full_name=member.full_name, email=member.email, staff_role=s.staff_role,
                    can_manage_inventory=s.can_manage_inventory, can_process_reservations=s.can_process_reservations, is_active=True)


@router.delete("/me/staff/{staff_id}", response_model=Message)
def remove_staff(staff_id: int, request: Request, user: User = Pharmacist, db: Session = Depends(get_db)):
    p = get_staff_pharmacy(db, user)
    me = db.scalar(select(PharmacyStaff).where(PharmacyStaff.pharmacy_id == p.id, PharmacyStaff.user_id == user.id))
    s = db.get(PharmacyStaff, staff_id)
    if me.staff_role != "owner" or s is None or s.pharmacy_id != p.id or s.staff_role == "owner":
        raise HTTPException(403, "Not allowed")
    s.is_active = False
    audit(db, user.id, "pharmacy.staff_remove", "pharmacy", p.id, {"staff": staff_id}, client_ip(request))
    db.commit()
    return Message(message="Staff member deactivated")
