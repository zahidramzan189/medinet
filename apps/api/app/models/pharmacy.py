from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import PharmacyStatus, SoftDeleteMixin, TimestampMixin, sql_in


class Pharmacy(TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "pharmacies"
    __table_args__ = (
        CheckConstraint(f"status IN {sql_in(PharmacyStatus.ALL)}", name="ck_pharmacies_status"),
        CheckConstraint("latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180", name="ck_pharmacies_coords"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    license_number: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    drap_registration: Mapped[str | None] = mapped_column(String(100))
    pharmacist_in_charge: Mapped[str] = mapped_column(String(150), nullable=False)
    pharmacist_registration_no: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[str] = mapped_column(String(32), nullable=False)
    email: Mapped[str | None] = mapped_column(String(255))
    address_line: Mapped[str] = mapped_column(String(255), nullable=False)
    city: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    province: Mapped[str] = mapped_column(String(100), nullable=False)
    latitude: Mapped[float] = mapped_column(nullable=False)
    longitude: Mapped[float] = mapped_column(nullable=False)
    opening_hours: Mapped[str | None] = mapped_column(String(255))
    is_24_hours: Mapped[bool] = mapped_column(Boolean, default=False)
    offers_delivery: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(20), default=PharmacyStatus.PENDING, index=True, nullable=False)
    status_reason: Mapped[str | None] = mapped_column(Text)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    verified_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    image_url: Mapped[str | None] = mapped_column(String(500))
    is_sample_data: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    documents: Mapped[list["PharmacyDocument"]] = relationship(back_populates="pharmacy", cascade="all, delete-orphan")
    staff: Mapped[list["PharmacyStaff"]] = relationship(back_populates="pharmacy", cascade="all, delete-orphan")

    @property
    def is_approved(self) -> bool:
        return self.status == PharmacyStatus.APPROVED and self.deleted_at is None


class PharmacyDocument(TimestampMixin, Base):
    __tablename__ = "pharmacy_documents"
    __table_args__ = (
        CheckConstraint("doc_type IN ('drug_sale_license','pharmacist_registration','cnic','ntn','other')", name="ck_pdoc_type"),
        CheckConstraint("review_status IN ('pending','accepted','rejected')", name="ck_pdoc_review"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    pharmacy_id: Mapped[int] = mapped_column(ForeignKey("pharmacies.id", ondelete="CASCADE"), index=True, nullable=False)
    doc_type: Mapped[str] = mapped_column(String(40), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    review_status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    review_note: Mapped[str | None] = mapped_column(Text)

    pharmacy: Mapped[Pharmacy] = relationship(back_populates="documents")


class PharmacyStaff(TimestampMixin, Base):
    __tablename__ = "pharmacy_staff"
    __table_args__ = (
        UniqueConstraint("pharmacy_id", "user_id", name="uq_staff_pharmacy_user"),
        CheckConstraint("staff_role IN ('owner','pharmacist','assistant')", name="ck_staff_role"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    pharmacy_id: Mapped[int] = mapped_column(ForeignKey("pharmacies.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    staff_role: Mapped[str] = mapped_column(String(20), nullable=False)
    can_manage_inventory: Mapped[bool] = mapped_column(Boolean, default=True)
    can_process_reservations: Mapped[bool] = mapped_column(Boolean, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    pharmacy: Mapped[Pharmacy] = relationship(back_populates="staff")
