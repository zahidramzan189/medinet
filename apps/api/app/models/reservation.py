from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import ReservationStatus, TimestampMixin, sql_in
from app.models.pharmacy import Pharmacy


class Reservation(TimestampMixin, Base):
    __tablename__ = "reservations"
    __table_args__ = (
        CheckConstraint(f"status IN {sql_in(ReservationStatus.ALL)}", name="ck_reservation_status"),
        CheckConstraint("fulfilment IN ('pickup','delivery')", name="ck_reservation_fulfilment"),
        Index("ix_reservations_pharmacy_status", "pharmacy_id", "status"),
        Index("ix_reservations_customer_status", "customer_id", "status"),
        Index("ix_reservations_expires", "expires_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    pharmacy_id: Mapped[int] = mapped_column(ForeignKey("pharmacies.id", ondelete="RESTRICT"), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default=ReservationStatus.PENDING, nullable=False)
    fulfilment: Mapped[str] = mapped_column(String(16), default="pickup", nullable=False)
    delivery_address: Mapped[str | None] = mapped_column(String(255))
    customer_note: Mapped[str | None] = mapped_column(Text)
    pharmacist_note: Mapped[str | None] = mapped_column(Text)
    requires_prescription: Mapped[bool] = mapped_column(default=False, nullable=False)
    prescription_file: Mapped[str | None] = mapped_column(String(500))
    prescription_verified_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    prescription_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    processed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    total_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0, nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ready_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    collected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    pharmacy: Mapped[Pharmacy] = relationship(lazy="joined")
    items: Mapped[list["ReservationItem"]] = relationship(back_populates="reservation", cascade="all, delete-orphan", lazy="selectin")
    events: Mapped[list["ReservationEvent"]] = relationship(
        back_populates="reservation", cascade="all, delete-orphan", order_by="ReservationEvent.created_at", lazy="selectin"
    )


class ReservationItem(Base):
    __tablename__ = "reservation_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_resitem_qty_pos"),
        CheckConstraint("unit_price > 0", name="ck_resitem_price_pos"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    reservation_id: Mapped[int] = mapped_column(ForeignKey("reservations.id", ondelete="CASCADE"), index=True, nullable=False)
    inventory_id: Mapped[int] = mapped_column(ForeignKey("pharmacy_inventory.id", ondelete="RESTRICT"), index=True, nullable=False)
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id", ondelete="RESTRICT"), index=True, nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)
    medicine_name: Mapped[str] = mapped_column(String(255), nullable=False)  # snapshot

    reservation: Mapped[Reservation] = relationship(back_populates="items")


class ReservationEvent(Base):
    """Status timeline for tracking pages."""

    __tablename__ = "reservation_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    reservation_id: Mapped[int] = mapped_column(ForeignKey("reservations.id", ondelete="CASCADE"), index=True, nullable=False)
    from_status: Mapped[str | None] = mapped_column(String(32))
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    reservation: Mapped[Reservation] = relationship(back_populates="events")
