from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import StockReason, TimestampMixin, sql_in
from app.models.medicine import Medicine
from app.models.pharmacy import Pharmacy


class PharmacyInventory(TimestampMixin, Base):
    """One row per (pharmacy, medicine). Quantities are derived from non-expired batches.

    quantity_on_hand  = sum of non-expired batch quantities
    reserved_quantity = units held by confirmed / ready reservations
    available         = quantity_on_hand - reserved_quantity
    """

    __tablename__ = "pharmacy_inventory"
    __table_args__ = (
        UniqueConstraint("pharmacy_id", "medicine_id", name="uq_inventory_pharmacy_medicine"),
        CheckConstraint("quantity_on_hand >= 0", name="ck_inv_qoh_nonneg"),
        CheckConstraint("reserved_quantity >= 0", name="ck_inv_reserved_nonneg"),
        CheckConstraint("reserved_quantity <= quantity_on_hand", name="ck_inv_reserved_le_qoh"),
        CheckConstraint("price > 0", name="ck_inv_price_pos"),
        Index("ix_inventory_medicine_available", "medicine_id", "is_published"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    pharmacy_id: Mapped[int] = mapped_column(ForeignKey("pharmacies.id", ondelete="CASCADE"), index=True, nullable=False)
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id", ondelete="RESTRICT"), index=True, nullable=False)
    quantity_on_hand: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    reserved_quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    price: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)
    low_stock_threshold: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    is_published: Mapped[bool] = mapped_column(default=True, nullable=False)
    last_stock_update_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    pharmacy: Mapped[Pharmacy] = relationship(lazy="joined")
    medicine: Mapped[Medicine] = relationship(lazy="joined")
    batches: Mapped[list["MedicineBatch"]] = relationship(back_populates="inventory", cascade="all, delete-orphan")

    @property
    def available_quantity(self) -> int:
        return max(0, self.quantity_on_hand - self.reserved_quantity)

    @property
    def stock_status(self) -> str:
        avail = self.available_quantity
        if avail <= 0:
            return "out_of_stock"
        if avail <= self.low_stock_threshold:
            return "low_stock"
        return "in_stock"


class MedicineBatch(TimestampMixin, Base):
    __tablename__ = "medicine_batches"
    __table_args__ = (
        UniqueConstraint("inventory_id", "batch_number", name="uq_batch_inventory_number"),
        CheckConstraint("quantity >= 0", name="ck_batch_qty_nonneg"),
        CheckConstraint("manufacture_date IS NULL OR manufacture_date < expiry_date", name="ck_batch_dates"),
        Index("ix_batches_expiry", "expiry_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    inventory_id: Mapped[int] = mapped_column(ForeignKey("pharmacy_inventory.id", ondelete="CASCADE"), index=True, nullable=False)
    batch_number: Mapped[str] = mapped_column(String(80), nullable=False)
    manufacture_date: Mapped[date | None] = mapped_column(Date)
    expiry_date: Mapped[date] = mapped_column(Date, nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    cost_price: Mapped[float | None] = mapped_column(Numeric(10, 2))
    supplier: Mapped[str | None] = mapped_column(String(200))

    inventory: Mapped[PharmacyInventory] = relationship(back_populates="batches")


class StockTransaction(Base):
    """Append-only ledger. Every quantity change writes exactly one row."""

    __tablename__ = "stock_transactions"
    __table_args__ = (
        CheckConstraint(f"reason IN {sql_in(StockReason.ALL)}", name="ck_stocktx_reason"),
        CheckConstraint("new_quantity >= 0 AND previous_quantity >= 0", name="ck_stocktx_nonneg"),
        Index("ix_stocktx_pharmacy_time", "pharmacy_id", "created_at"),
        Index("ix_stocktx_medicine_time", "medicine_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    pharmacy_id: Mapped[int] = mapped_column(ForeignKey("pharmacies.id", ondelete="CASCADE"), nullable=False)
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id", ondelete="RESTRICT"), nullable=False)
    inventory_id: Mapped[int] = mapped_column(ForeignKey("pharmacy_inventory.id", ondelete="CASCADE"), index=True, nullable=False)
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("medicine_batches.id", ondelete="SET NULL"))
    reservation_id: Mapped[int | None] = mapped_column(ForeignKey("reservations.id", ondelete="SET NULL"))
    previous_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    new_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    change: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(40), nullable=False)
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
