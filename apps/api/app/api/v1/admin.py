from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.utils import client_ip, inventory_out, paginate, reservation_out
from app.core.config import settings as app_settings
from app.core.database import get_db
from app.core.deps import require_roles
from app.core.security import hash_password, new_opaque_token
from app.models import (
    AuditLog,
    Complaint,
    Ingredient,
    Manufacturer,
    Medicine,
    MedicineBatch,
    MedicineCategory,
    MedicineIngredient,
    Pharmacy,
    PharmacyDocument,
    PharmacyInventory,
    Reservation,
    Role,
    SystemSetting,
    User,
    UserProfile,
)
from app.models.base import PharmacyStatus, RoleName
from app.models.base import ReservationStatus as RS
from app.schemas.auth import UserOut
from app.schemas.common import Message, Page
from app.schemas.domain import (
    AuditOut,
    BroadcastIn,
    CategoryIn,
    CategoryOut,
    ComplaintOut,
    ComplaintUpdate,
    DocumentOut,
    InventoryOut,
    MedicineIn,
    MedicineOut,
    PharmacyDecision,
    PharmacyOut,
    ReservationOut,
)
from app.services.audit import audit
from app.services.auth_service import issue_one_time_token
from app.services.email import is_configured as smtp_configured
from app.services.email import queue_email, send_email
from app.services.notifications import notify, notify_role
from app.services.search_service import invalidate_index
from app.services.visibility import live_pharmacy

router = APIRouter(prefix="/admin", tags=["admin"])
Admin = Depends(require_roles(RoleName.ADMIN))


@router.get("/dashboard")
def dashboard(_: User = Admin, db: Session = Depends(get_db)):
    users_by_role = dict(db.execute(select(Role.name, func.count(User.id)).join(User).where(User.deleted_at.is_(None)).group_by(Role.name)).all())
    ph = dict(db.execute(select(Pharmacy.status, func.count()).where(Pharmacy.deleted_at.is_(None)).group_by(Pharmacy.status)).all())
    listings = db.scalar(select(func.count(PharmacyInventory.id)).join(Pharmacy).where(live_pharmacy(), PharmacyInventory.is_published.is_(True))) or 0
    in_stock = db.scalar(select(func.count(PharmacyInventory.id)).join(Pharmacy).where(live_pharmacy(), PharmacyInventory.is_published.is_(True),
                                                                                      PharmacyInventory.quantity_on_hand > PharmacyInventory.reserved_quantity)) or 0
    low = db.scalar(select(func.count(PharmacyInventory.id)).where(PharmacyInventory.quantity_on_hand - PharmacyInventory.reserved_quantity <= PharmacyInventory.low_stock_threshold)) or 0
    expiring = db.scalar(select(func.count(MedicineBatch.id)).where(MedicineBatch.quantity > 0, MedicineBatch.expiry_date > date.today(),
                                                                     MedicineBatch.expiry_date <= date.today() + timedelta(days=60))) or 0
    activity = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(10)).all()
    return {
        "total_users": sum(users_by_role.values()), "users_by_role": users_by_role,
        "total_pharmacies": sum(ph.values()), "pharmacies_by_status": ph,
        "pending_approvals": ph.get(PharmacyStatus.PENDING, 0) + ph.get(PharmacyStatus.UNDER_REVIEW, 0),
        "total_medicines": db.scalar(select(func.count(Medicine.id)).where(Medicine.deleted_at.is_(None))) or 0,
        "total_reservations": db.scalar(select(func.count(Reservation.id))) or 0,
        "network_availability": round(in_stock / listings, 3) if listings else None,
        "low_stock_alerts": low, "expiry_alerts": expiring,
        "recent_activity": [AuditOut.model_validate(a) for a in activity],
    }


# ---------- users ----------
@router.get("/users", response_model=Page[UserOut])
def users(_: User = Admin, db: Session = Depends(get_db), q: str | None = None, role: str | None = None, status: str | None = None,
          page: int = Query(1, ge=1), page_size: int = Query(25, le=100)):
    stmt = select(User).join(Role).where(User.deleted_at.is_(None))
    if q:
        stmt = stmt.where(or_(User.email.ilike(f"%{q}%"), User.full_name.ilike(f"%{q}%")))
    if role:
        stmt = stmt.where(Role.name == role)
    if status:
        stmt = stmt.where(User.status == status)
    items, total = paginate(db, stmt.order_by(User.created_at.desc()), page, page_size)
    return Page(items=[UserOut.from_user(u) for u in items], total=total, page=page, page_size=page_size)


@router.post("/users/{user_id}/status", response_model=UserOut)
def set_user_status(user_id: int, request: Request, status: str = Query(..., pattern="^(active|suspended|deactivated)$"), admin: User = Admin, db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "User not found")
    if u.id == admin.id:
        raise HTTPException(400, "You cannot change your own status")
    u.status = status
    audit(db, admin.id, "admin.user_status", "user", u.id, {"status": status}, client_ip(request))
    db.commit()
    return UserOut.from_user(u)


@router.post("/users/{user_id}/verify-email", response_model=UserOut)
def manual_verify(user_id: int, request: Request, admin: User = Admin, db: Session = Depends(get_db)):
    """Support action: mark an email verified after confirming identity out-of-band. Audited."""
    u = db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "User not found")
    u.email_verified = True
    if u.status == "pending_verification":
        u.status = "active"
    audit(db, admin.id, "admin.manual_email_verify", "user", u.id, None, client_ip(request))
    db.commit()
    return UserOut.from_user(u)


@router.post("/users/staff", response_model=UserOut, status_code=201)
def create_staff_account(request: Request, email: str = Query(...), full_name: str = Query(..., min_length=2),
                         role: str = Query(..., pattern="^(delivery|analyst|admin)$"), admin: User = Admin, db: Session = Depends(get_db)):
    r = db.scalar(select(Role).where(Role.name == role))
    u = User(email=email.lower(), full_name=full_name, password_hash=hash_password(new_opaque_token()), role_id=r.id, status="active", email_verified=True)
    u.profile = UserProfile()
    db.add(u)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email already exists")
    raw = issue_one_time_token(db, u, "reset_password", 72)
    from app.core.config import settings
    queue_email(u.email, "Your MediNet account", f"An administrator created a {role} account for you. Set your password: {settings.FRONTEND_URL}/reset-password?token={raw}")
    audit(db, admin.id, "admin.create_account", "user", u.id, {"role": role}, client_ip(request))
    db.commit()
    return UserOut.from_user(u)


# ---------- pharmacies ----------
@router.get("/pharmacies", response_model=Page[PharmacyOut])
def pharmacies(_: User = Admin, db: Session = Depends(get_db), status: str | None = None, q: str | None = None,
               page: int = Query(1, ge=1), page_size: int = Query(25, le=100)):
    stmt = select(Pharmacy).where(Pharmacy.deleted_at.is_(None))
    if status == "pending":
        stmt = stmt.where(Pharmacy.status.in_([PharmacyStatus.PENDING, PharmacyStatus.UNDER_REVIEW]))
    elif status:
        stmt = stmt.where(Pharmacy.status == status)
    if q:
        stmt = stmt.where(or_(Pharmacy.name.ilike(f"%{q}%"), Pharmacy.license_number.ilike(f"%{q}%"), Pharmacy.city.ilike(f"%{q}%")))
    items, total = paginate(db, stmt.order_by(Pharmacy.created_at.desc()), page, page_size)
    return Page(items=[PharmacyOut.model_validate(p) for p in items], total=total, page=page, page_size=page_size)


@router.get("/pharmacies/{pharmacy_id}")
def pharmacy_detail(pharmacy_id: int, _: User = Admin, db: Session = Depends(get_db)):
    p = db.get(Pharmacy, pharmacy_id)
    if p is None:
        raise HTTPException(404, "Not found")
    owner = db.get(User, p.owner_id)
    docs = db.scalars(select(PharmacyDocument).where(PharmacyDocument.pharmacy_id == p.id)).all()
    return {"pharmacy": PharmacyOut.model_validate(p), "owner": UserOut.from_user(owner) if owner else None,
            "drap_registration": p.drap_registration, "pharmacist_registration_no": p.pharmacist_registration_no,
            "documents": [DocumentOut.model_validate(d) for d in docs],
            "inventory_items": db.scalar(select(func.count(PharmacyInventory.id)).where(PharmacyInventory.pharmacy_id == p.id)) or 0}


@router.post("/pharmacies/{pharmacy_id}/decision", response_model=PharmacyOut)
def decide(pharmacy_id: int, data: PharmacyDecision, request: Request, admin: User = Admin, db: Session = Depends(get_db)):
    p = db.get(Pharmacy, pharmacy_id)
    if p is None:
        raise HTTPException(404, "Not found")
    if data.decision == "approve":
        accepted = {d.doc_type for d in db.scalars(select(PharmacyDocument).where(PharmacyDocument.pharmacy_id == p.id, PharmacyDocument.review_status == "accepted")).all()}
        missing = {"drug_sale_license", "pharmacist_registration"} - accepted
        if missing and not p.is_sample_data:
            raise HTTPException(409, f"Accept required documents first: {', '.join(sorted(missing))}")
        p.status, p.verified_at, p.verified_by_id = PharmacyStatus.APPROVED, datetime.now(UTC), admin.id
    elif data.decision in ("reject", "suspend"):
        if not data.reason:
            raise HTTPException(400, "A reason is required")
        p.status = PharmacyStatus.REJECTED if data.decision == "reject" else PharmacyStatus.SUSPENDED
    else:
        p.status = PharmacyStatus.UNDER_REVIEW
    p.status_reason = data.reason
    notify(db, p.owner_id, "approval", f"Pharmacy {p.status.replace('_', ' ')}", data.reason or f"{p.name} is now {p.status}.", "/pharmacy/registration-status")
    audit(db, admin.id, f"pharmacy.{data.decision}", "pharmacy", p.id, {"reason": data.reason}, client_ip(request))
    db.commit()
    owner = db.get(User, p.owner_id)
    if owner is not None:
        verdict = {"approved": "has been approved and is now live on MediNet",
                   "rejected": "was not approved", "suspended": "has been suspended",
                   "under_review": "is now under review"}.get(p.status, f"is now {p.status}")
        body = f"Hello {owner.full_name},\n\nYour pharmacy {p.name} {verdict}."
        if data.reason:
            body += f"\n\nReason / note from the MediNet team: {data.reason}"
        queue_email(owner.email, f"MediNet: {p.name} {p.status.replace('_', ' ')}", body,
                    ("Open your pharmacy dashboard", f"{app_settings.FRONTEND_URL.rstrip('/')}/pharmacy/registration-status"))
    return PharmacyOut.model_validate(p)


@router.post("/documents/{doc_id}/review", response_model=DocumentOut)
def review_document(doc_id: int, request: Request, review_status: str = Query(..., pattern="^(accepted|rejected)$"), note: str | None = None,
                    admin: User = Admin, db: Session = Depends(get_db)):
    d = db.get(PharmacyDocument, doc_id)
    if d is None:
        raise HTTPException(404, "Not found")
    d.review_status, d.review_note = review_status, note
    audit(db, admin.id, "pharmacy.document_review", "pharmacy_document", d.id, {"status": review_status}, client_ip(request))
    db.commit()
    return d


# ---------- catalog ----------
def _upsert_medicine(db: Session, m: Medicine, data: MedicineIn) -> Medicine:
    man = db.scalar(select(Manufacturer).where(func.lower(Manufacturer.name) == data.manufacturer_name.lower()))
    if man is None:
        man = Manufacturer(name=data.manufacturer_name)
        db.add(man)
        db.flush()
    for k in ("brand_name", "generic_name", "strength", "dosage_form", "pack_size", "category_id", "drap_registration_no",
              "requires_prescription", "is_controlled", "reference_price", "description", "is_verified"):
        setattr(m, k, getattr(data, k))
    m.manufacturer_id = man.id
    m.ingredients.clear()
    db.flush()
    for ing in data.ingredients:
        i = db.scalar(select(Ingredient).where(func.lower(Ingredient.name) == ing.name.lower()))
        if i is None:
            i = Ingredient(name=ing.name)
            db.add(i)
            db.flush()
        m.ingredients.append(MedicineIngredient(ingredient_id=i.id, amount=ing.amount))
    return m


@router.get("/medicines", response_model=Page[MedicineOut])
def admin_medicines(_: User = Admin, db: Session = Depends(get_db), q: str | None = None, verified: bool | None = None,
                    page: int = Query(1, ge=1), page_size: int = Query(25, le=100)):
    stmt = select(Medicine).where(Medicine.deleted_at.is_(None))
    if q:
        stmt = stmt.where(or_(Medicine.brand_name.ilike(f"%{q}%"), Medicine.generic_name.ilike(f"%{q}%")))
    if verified is not None:
        stmt = stmt.where(Medicine.is_verified.is_(verified))
    items, total = paginate(db, stmt.order_by(Medicine.brand_name), page, page_size)
    return Page(items=[MedicineOut.model_validate(m) for m in items], total=total, page=page, page_size=page_size)


@router.post("/medicines", response_model=MedicineOut, status_code=201)
def create_medicine(data: MedicineIn, request: Request, admin: User = Admin, db: Session = Depends(get_db)):
    m = Medicine()
    db.add(m)
    _upsert_medicine(db, m, data)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "This medicine already exists in the catalog")
    audit(db, admin.id, "catalog.create", "medicine", m.id, {"brand": m.brand_name}, client_ip(request))
    db.commit()
    invalidate_index()
    db.refresh(m)
    return MedicineOut.model_validate(m)


@router.put("/medicines/{medicine_id}", response_model=MedicineOut)
def update_medicine(medicine_id: int, data: MedicineIn, request: Request, admin: User = Admin, db: Session = Depends(get_db)):
    m = db.get(Medicine, medicine_id)
    if m is None or m.deleted_at:
        raise HTTPException(404, "Not found")
    _upsert_medicine(db, m, data)
    audit(db, admin.id, "catalog.update", "medicine", m.id, None, client_ip(request))
    db.commit()
    invalidate_index()
    db.refresh(m)
    return MedicineOut.model_validate(m)


@router.delete("/medicines/{medicine_id}", response_model=Message)
def delete_medicine(medicine_id: int, request: Request, admin: User = Admin, db: Session = Depends(get_db)):
    m = db.get(Medicine, medicine_id)
    if m is None:
        raise HTTPException(404, "Not found")
    m.deleted_at = datetime.now(UTC)
    audit(db, admin.id, "catalog.delete", "medicine", m.id, None, client_ip(request))
    db.commit()
    invalidate_index()
    return Message(message="Medicine archived")


@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(data: CategoryIn, admin: User = Admin, db: Session = Depends(get_db)):
    c = MedicineCategory(**data.model_dump())
    db.add(c)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Category exists")
    return c


@router.put("/categories/{cat_id}", response_model=CategoryOut)
def update_category(cat_id: int, data: CategoryIn, admin: User = Admin, db: Session = Depends(get_db)):
    c = db.get(MedicineCategory, cat_id)
    if c is None:
        raise HTTPException(404, "Not found")
    for k, v in data.model_dump().items():
        setattr(c, k, v)
    db.commit()
    return c


@router.delete("/categories/{cat_id}", response_model=Message)
def delete_category(cat_id: int, admin: User = Admin, db: Session = Depends(get_db)):
    c = db.get(MedicineCategory, cat_id)
    if c is None:
        raise HTTPException(404, "Not found")
    db.delete(c)
    db.commit()
    return Message(message="Deleted")


# ---------- monitoring ----------
@router.get("/inventory", response_model=Page[InventoryOut])
def inventory_monitor(_: User = Admin, db: Session = Depends(get_db), pharmacy_id: int | None = None, status: str | None = None,
                      page: int = Query(1, ge=1), page_size: int = Query(50, le=200)):
    stmt = select(PharmacyInventory)
    if pharmacy_id:
        stmt = stmt.where(PharmacyInventory.pharmacy_id == pharmacy_id)
    if status == "low_stock":
        stmt = stmt.where(PharmacyInventory.quantity_on_hand - PharmacyInventory.reserved_quantity <= PharmacyInventory.low_stock_threshold)
    items, total = paginate(db, stmt.order_by(PharmacyInventory.last_stock_update_at.desc()), page, page_size)
    return Page(items=[inventory_out(i) for i in items], total=total, page=page, page_size=page_size)


@router.get("/reservations", response_model=Page[ReservationOut])
def reservations_monitor(_: User = Admin, db: Session = Depends(get_db), status: str | None = None, pharmacy_id: int | None = None,
                         page: int = Query(1, ge=1), page_size: int = Query(25, le=100)):
    stmt = select(Reservation)
    if status:
        stmt = stmt.where(Reservation.status == status)
    if pharmacy_id:
        stmt = stmt.where(Reservation.pharmacy_id == pharmacy_id)
    items, total = paginate(db, stmt.order_by(Reservation.created_at.desc()), page, page_size)
    return Page(items=[reservation_out(db, r) for r in items], total=total, page=page, page_size=page_size)


@router.get("/reservations/summary")
def reservations_summary(_: User = Admin, db: Session = Depends(get_db)):
    counts = dict(db.execute(select(Reservation.status, func.count()).group_by(Reservation.status)).all())
    return {s: counts.get(s, 0) for s in RS.ALL}


# ---------- complaints ----------
@router.get("/complaints", response_model=list[ComplaintOut])
def complaints(_: User = Admin, db: Session = Depends(get_db), status: str | None = None):
    stmt = select(Complaint)
    if status:
        stmt = stmt.where(Complaint.status == status)
    return db.scalars(stmt.order_by(Complaint.created_at.desc()).limit(300)).all()


@router.patch("/complaints/{complaint_id}", response_model=ComplaintOut)
def update_complaint(complaint_id: int, data: ComplaintUpdate, admin: User = Admin, db: Session = Depends(get_db)):
    c = db.get(Complaint, complaint_id)
    if c is None:
        raise HTTPException(404, "Not found")
    c.status, c.handled_by_id = data.status, admin.id
    if data.admin_response:
        c.admin_response = data.admin_response
        notify(db, c.user_id, "support", f"Update on: {c.subject}", data.admin_response, "/customer/support")
    db.commit()
    return c


# ---------- notifications / audit / settings ----------
@router.post("/notifications/broadcast")
def broadcast(data: BroadcastIn, request: Request, admin: User = Admin, db: Session = Depends(get_db)):
    roles = [data.role] if data.role else list(RoleName.ALL)
    n = sum(notify_role(db, r, "system", data.title, data.body) for r in roles)
    audit(db, admin.id, "admin.broadcast", "notification", None, {"roles": roles, "recipients": n}, client_ip(request))
    db.commit()
    return {"recipients": n}


@router.get("/audit-logs", response_model=Page[AuditOut])
def audit_logs(_: User = Admin, db: Session = Depends(get_db), action: str | None = None, entity_type: str | None = None, actor_id: int | None = None,
               page: int = Query(1, ge=1), page_size: int = Query(50, le=200)):
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action.ilike(f"{action}%"))
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    if actor_id:
        stmt = stmt.where(AuditLog.actor_id == actor_id)
    items, total = paginate(db, stmt.order_by(AuditLog.created_at.desc()), page, page_size)
    return Page(items=items, total=total, page=page, page_size=page_size)


DEFAULT_SETTINGS = {
    "reservation_hold_hours": 24, "low_stock_default_threshold": 10, "expiry_alert_days": 60,
    "maintenance_mode": False, "allow_delivery": True, "support_email": "support@medinet.local",
}


@router.get("/email/status")
def email_status(_: User = Admin):
    return {"configured": smtp_configured(), "host": app_settings.SMTP_HOST, "port": app_settings.SMTP_PORT,
            "user": app_settings.SMTP_USER, "from": app_settings.SMTP_FROM, "delivery": app_settings.EMAIL_DELIVERY}


@router.post("/email/test")
def email_test(admin: User = Admin, to: str | None = Query(None, max_length=254)):
    """Send a real test email and return the exact outcome — the quickest way to debug SMTP settings."""
    res = send_email(to or admin.email, "MediNet test email",
                     "This is a test email from your MediNet server. If you can read this, email delivery works.",
                     ("Open MediNet", app_settings.FRONTEND_URL))
    return {"sent": res.sent, "message": "Test email sent" if res.sent else res.notice, "configured": smtp_configured()}


@router.get("/settings")
def get_settings(_: User = Admin, db: Session = Depends(get_db)):
    stored = {s.key: s.value.get("v") for s in db.scalars(select(SystemSetting)).all()}
    return DEFAULT_SETTINGS | stored


@router.put("/settings")
def put_settings(values: dict, request: Request, admin: User = Admin, db: Session = Depends(get_db)):
    unknown = set(values) - set(DEFAULT_SETTINGS)
    if unknown:
        raise HTTPException(400, f"Unknown settings: {sorted(unknown)}")
    for k, v in values.items():
        if type(v) is not type(DEFAULT_SETTINGS[k]):
            raise HTTPException(400, f"{k} must be {type(DEFAULT_SETTINGS[k]).__name__}")
        s = db.get(SystemSetting, k) or SystemSetting(key=k, value={})
        s.value, s.updated_by_id = {"v": v}, admin.id
        db.add(s)
    audit(db, admin.id, "admin.settings", "system", None, values, client_ip(request))
    db.commit()
    return get_settings(admin, db)
