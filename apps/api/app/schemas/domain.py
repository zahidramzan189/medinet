"""Schemas for pharmacies, medicines, inventory, reservations and the rest of the domain."""
from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator

from app.models.base import StockReason
from app.schemas.common import ORMModel


# ---------- Pharmacies ----------
class PharmacyOut(ORMModel):
    id: int
    name: str
    license_number: str
    pharmacist_in_charge: str
    phone: str
    email: str | None
    address_line: str
    city: str
    province: str
    latitude: float
    longitude: float
    opening_hours: str | None
    is_24_hours: bool
    offers_delivery: bool
    status: str
    status_reason: str | None
    verified_at: datetime | None
    image_url: str | None
    is_sample_data: bool
    distance_km: float | None = None
    rating: float | None = None


class PharmacyUpdate(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=200)
    phone: str | None = Field(None, pattern=r"^\+?[0-9\- ]{7,20}$")
    email: str | None = None
    address_line: str | None = Field(None, max_length=255)
    city: str | None = None
    province: str | None = None
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    opening_hours: str | None = None
    is_24_hours: bool | None = None
    offers_delivery: bool | None = None


class PharmacyDecision(BaseModel):
    decision: str = Field(pattern="^(approve|reject|suspend|under_review)$")
    reason: str | None = Field(None, max_length=2000)


class DocumentOut(ORMModel):
    id: int
    doc_type: str
    original_name: str
    mime_type: str
    size_bytes: int
    review_status: str
    review_note: str | None
    created_at: datetime


class StaffCreate(BaseModel):
    email: str
    full_name: str = Field(min_length=2, max_length=150)
    staff_role: str = Field(pattern="^(pharmacist|assistant)$")
    can_manage_inventory: bool = True
    can_process_reservations: bool = True


class StaffOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: str
    staff_role: str
    can_manage_inventory: bool
    can_process_reservations: bool
    is_active: bool


# ---------- Medicines ----------
class ManufacturerOut(ORMModel):
    id: int
    name: str
    country: str | None


class CategoryOut(ORMModel):
    id: int
    name: str
    slug: str
    description: str | None
    icon: str | None


class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(pattern=r"^[a-z0-9-]{2,120}$")
    description: str | None = None
    icon: str | None = None


class IngredientOut(ORMModel):
    name: str
    amount: str | None


class MedicineOut(ORMModel):
    id: int
    brand_name: str
    generic_name: str
    strength: str
    dosage_form: str
    pack_size: str | None
    manufacturer: ManufacturerOut
    category: CategoryOut | None
    drap_registration_no: str | None
    requires_prescription: bool
    is_controlled: bool
    reference_price: float | None
    description: str | None
    image_url: str | None
    image_is_illustrative: bool
    is_verified: bool
    ingredients: list[IngredientOut] = []

    @classmethod
    def from_model(cls, m) -> "MedicineOut":
        return cls.model_validate(m)


class MedicineIn(BaseModel):
    brand_name: str = Field(min_length=1, max_length=200)
    generic_name: str = Field(min_length=1, max_length=255)
    strength: str = Field(min_length=1, max_length=100)
    dosage_form: str
    pack_size: str | None = None
    manufacturer_name: str = Field(min_length=2, max_length=200)
    category_id: int | None = None
    drap_registration_no: str | None = None
    requires_prescription: bool = False
    is_controlled: bool = False
    reference_price: float | None = Field(None, gt=0)
    description: str | None = None
    ingredients: list[IngredientOut] = Field(min_length=1)
    is_verified: bool = True


# ---------- Inventory ----------
class BatchIn(BaseModel):
    batch_number: str = Field(min_length=1, max_length=80)
    manufacture_date: date | None = None
    expiry_date: date
    quantity: int = Field(gt=0, le=1_000_000)
    cost_price: float | None = Field(None, gt=0)
    supplier: str | None = Field(None, max_length=200)

    @field_validator("expiry_date")
    @classmethod
    def not_expired(cls, v: date) -> date:
        if v <= date.today():
            raise ValueError("Cannot add a batch that is already expired")
        return v


class BatchOut(ORMModel):
    id: int
    batch_number: str
    manufacture_date: date | None
    expiry_date: date
    quantity: int
    cost_price: float | None
    supplier: str | None
    is_expired: bool = False
    days_to_expiry: int | None = None


class InventoryCreate(BaseModel):
    medicine_id: int
    price: float = Field(gt=0, le=1_000_000)
    low_stock_threshold: int = Field(10, ge=0, le=100_000)
    is_published: bool = True
    initial_batch: BatchIn


class InventoryUpdate(BaseModel):
    price: float | None = Field(None, gt=0, le=1_000_000)
    low_stock_threshold: int | None = Field(None, ge=0, le=100_000)
    is_published: bool | None = None


class StockAdjustment(BaseModel):
    batch_id: int
    change: int = Field(description="Positive to add units, negative to remove")
    reason: str
    note: str | None = Field(None, max_length=1000)

    @field_validator("change")
    @classmethod
    def non_zero(cls, v: int) -> int:
        if v == 0:
            raise ValueError("Change must be non-zero")
        return v

    @field_validator("reason")
    @classmethod
    def valid_reason(cls, v: str) -> str:
        allowed = {StockReason.PURCHASE, StockReason.SALE, StockReason.ADJUSTMENT, StockReason.DAMAGED, StockReason.RETURN, StockReason.EXPIRED}
        if v not in allowed:
            raise ValueError(f"Reason must be one of {sorted(allowed)}")
        return v


class InventoryOut(BaseModel):
    id: int
    pharmacy_id: int
    medicine: MedicineOut
    quantity_on_hand: int
    reserved_quantity: int
    available_quantity: int
    stock_status: str
    price: float
    low_stock_threshold: int
    is_published: bool
    last_stock_update_at: datetime
    nearest_expiry: date | None = None
    batches: list[BatchOut] = []


class StockTransactionOut(ORMModel):
    id: int
    user_id: int | None
    pharmacy_id: int
    medicine_id: int
    inventory_id: int
    batch_id: int | None
    reservation_id: int | None
    previous_quantity: int
    new_quantity: int
    change: int
    reason: str
    note: str | None
    created_at: datetime
    medicine_name: str | None = None
    user_name: str | None = None


# ---------- Search ----------
class SearchOffer(BaseModel):
    inventory_id: int
    pharmacy: PharmacyOut
    price: float
    available_quantity: int
    stock_status: str
    last_stock_update_at: datetime
    distance_km: float | None


class SearchResult(BaseModel):
    medicine: MedicineOut
    match_score: float
    match_reason: str
    offers: list[SearchOffer]
    min_price: float | None
    pharmacies_in_stock: int


class SearchResponse(BaseModel):
    query: str
    normalized_query: str
    did_you_mean: str | None
    results: list[SearchResult]
    total: int


# ---------- Reservations ----------
class ReservationItemIn(BaseModel):
    inventory_id: int
    quantity: int = Field(gt=0, le=100)


class ReservationCreate(BaseModel):
    pharmacy_id: int
    items: list[ReservationItemIn] = Field(min_length=1, max_length=20)
    fulfilment: str = Field("pickup", pattern="^(pickup|delivery)$")
    delivery_address: str | None = Field(None, max_length=255)
    customer_note: str | None = Field(None, max_length=1000)


class ReservationItemOut(ORMModel):
    id: int
    inventory_id: int
    medicine_id: int
    medicine_name: str
    quantity: int
    unit_price: float


class ReservationEventOut(ORMModel):
    from_status: str | None
    to_status: str
    note: str | None
    created_at: datetime


class ReservationOut(ORMModel):
    id: int
    code: str
    customer_id: int
    customer_name: str | None = None
    pharmacy: PharmacyOut
    status: str
    fulfilment: str
    delivery_address: str | None
    customer_note: str | None
    pharmacist_note: str | None
    requires_prescription: bool
    prescription_uploaded: bool = False
    prescription_verified_at: datetime | None
    total_amount: float
    expires_at: datetime | None
    confirmed_at: datetime | None
    ready_at: datetime | None
    collected_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime
    items: list[ReservationItemOut]
    events: list[ReservationEventOut]


class ReservationAction(BaseModel):
    action: str = Field(pattern="^(confirm|reject|ready|collect|cancel|verify_prescription)$")
    note: str | None = Field(None, max_length=1000)


# ---------- Misc ----------
class NotificationOut(ORMModel):
    id: int
    kind: str
    title: str
    body: str
    link: str | None
    read_at: datetime | None
    created_at: datetime


class BroadcastIn(BaseModel):
    role: str | None = None
    title: str = Field(min_length=2, max_length=200)
    body: str = Field(min_length=2, max_length=2000)


class ComplaintIn(BaseModel):
    category: str = Field(pattern="^(pharmacy|reservation|pricing|platform|feedback|other)$")
    subject: str = Field(min_length=3, max_length=200)
    message: str = Field(min_length=5, max_length=5000)
    pharmacy_id: int | None = None
    reservation_id: int | None = None


class ComplaintOut(ORMModel):
    id: int
    user_id: int
    pharmacy_id: int | None
    reservation_id: int | None
    category: str
    subject: str
    message: str
    status: str
    admin_response: str | None
    created_at: datetime


class ComplaintUpdate(BaseModel):
    status: str = Field(pattern="^(open|in_progress|resolved|closed)$")
    admin_response: str | None = Field(None, max_length=5000)


class ReviewIn(BaseModel):
    reservation_id: int
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(None, max_length=2000)


class FavoriteIn(BaseModel):
    medicine_id: int | None = None
    pharmacy_id: int | None = None


class DeliveryOut(ORMModel):
    id: int
    reservation_id: int
    reservation_code: str | None = None
    courier_id: int
    status: str
    dropoff_address: str
    notes: str | None
    picked_up_at: datetime | None
    delivered_at: datetime | None
    failure_reason: str | None
    created_at: datetime
    pharmacy_name: str | None = None
    pharmacy_address: str | None = None
    customer_name: str | None = None


class DeliveryAssign(BaseModel):
    reservation_id: int
    courier_id: int
    notes: str | None = None


class DeliveryStatusUpdate(BaseModel):
    status: str = Field(pattern="^(picked_up|in_transit|delivered|failed)$")
    failure_reason: str | None = Field(None, max_length=1000)


class AuditOut(ORMModel):
    id: int
    actor_id: int | None
    action: str
    entity_type: str
    entity_id: str | None
    details: dict | None
    ip_address: str | None
    created_at: datetime


class AnomalyOut(ORMModel):
    id: int
    pharmacy_id: int
    medicine_id: int | None
    stock_transaction_id: int | None
    rule: str
    score: float
    explanation: str
    review_status: str
    review_note: str | None
    created_at: datetime


class AnomalyReview(BaseModel):
    review_status: str = Field(pattern="^(dismissed|confirmed)$")
    review_note: str | None = Field(None, max_length=2000)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)


class ChatOut(BaseModel):
    reply: str
    intent: str
    suggestions: list[str] = []
    links: list[dict] = []
    cards: list[dict] = []  # live medicine / pharmacy / reservation results
    source: str  # "rules" | "llm"
