from datetime import datetime

from sqlalchemy import DateTime, func
from sqlalchemy.orm import Mapped, mapped_column


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class SoftDeleteMixin:
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)


class RoleName:
    CUSTOMER = "customer"
    PHARMACIST = "pharmacist"
    ADMIN = "admin"
    DELIVERY = "delivery"
    ANALYST = "analyst"
    ALL = (CUSTOMER, PHARMACIST, ADMIN, DELIVERY, ANALYST)


class ReservationStatus:
    PENDING = "pending"
    CONFIRMED = "confirmed"
    REJECTED = "rejected"
    CANCELLED = "cancelled"
    READY = "ready_for_collection"
    COLLECTED = "collected"
    EXPIRED = "expired"
    ALL = (PENDING, CONFIRMED, REJECTED, CANCELLED, READY, COLLECTED, EXPIRED)
    # States in which units are held against inventory.reserved_quantity
    HOLDING = (CONFIRMED, READY)
    TERMINAL = (REJECTED, CANCELLED, COLLECTED, EXPIRED)


class PharmacyStatus:
    PENDING = "pending"
    UNDER_REVIEW = "under_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    SUSPENDED = "suspended"
    ALL = (PENDING, UNDER_REVIEW, APPROVED, REJECTED, SUSPENDED)


class StockReason:
    INITIAL = "initial_stock"
    PURCHASE = "purchase_received"
    SALE = "sale"
    RESERVATION_COLLECTED = "reservation_collected"
    ADJUSTMENT = "manual_adjustment"
    DAMAGED = "damaged"
    EXPIRED = "expired_removal"
    RETURN = "customer_return"
    ALL = (INITIAL, PURCHASE, SALE, RESERVATION_COLLECTED, ADJUSTMENT, DAMAGED, EXPIRED, RETURN)


class DeliveryStatus:
    ASSIGNED = "assigned"
    PICKED_UP = "picked_up"
    IN_TRANSIT = "in_transit"
    DELIVERED = "delivered"
    FAILED = "failed"
    ALL = (ASSIGNED, PICKED_UP, IN_TRANSIT, DELIVERED, FAILED)


def sql_in(values) -> str:
    return "(" + ",".join(f"'{v}'" for v in values) + ")"
