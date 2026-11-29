from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import SoftDeleteMixin, TimestampMixin


class Manufacturer(TimestampMixin, Base):
    __tablename__ = "manufacturers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    country: Mapped[str | None] = mapped_column(String(100))
    website: Mapped[str | None] = mapped_column(String(255))


class MedicineCategory(TimestampMixin, Base):
    __tablename__ = "medicine_categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    icon: Mapped[str | None] = mapped_column(String(255))
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("medicine_categories.id", ondelete="SET NULL"))


class Ingredient(TimestampMixin, Base):
    __tablename__ = "ingredients"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    synonyms: Mapped[str | None] = mapped_column(Text)  # comma-separated, e.g. "acetaminophen"


class Medicine(TimestampMixin, SoftDeleteMixin, Base):
    """Admin-curated, verified catalog entry. Pharmacies stock catalog items; they cannot invent products."""

    __tablename__ = "medicines"
    __table_args__ = (
        UniqueConstraint("brand_name", "strength", "dosage_form", "manufacturer_id", name="uq_medicine_identity"),
        CheckConstraint(
            "dosage_form IN ('tablet','capsule','syrup','suspension','injection','cream','ointment','drops','inhaler','sachet','gel','other')",
            name="ck_medicine_dosage_form",
        ),
        Index("ix_medicines_brand_lower", "brand_name"),
        Index("ix_medicines_generic", "generic_name"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    brand_name: Mapped[str] = mapped_column(String(200), nullable=False)
    generic_name: Mapped[str] = mapped_column(String(255), nullable=False)
    strength: Mapped[str] = mapped_column(String(100), nullable=False)
    dosage_form: Mapped[str] = mapped_column(String(30), nullable=False)
    pack_size: Mapped[str | None] = mapped_column(String(100))
    manufacturer_id: Mapped[int] = mapped_column(ForeignKey("manufacturers.id", ondelete="RESTRICT"), index=True, nullable=False)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("medicine_categories.id", ondelete="SET NULL"), index=True)
    drap_registration_no: Mapped[str | None] = mapped_column(String(100), index=True)
    requires_prescription: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_controlled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    reference_price: Mapped[float | None] = mapped_column(Numeric(10, 2))
    description: Mapped[str | None] = mapped_column(Text)
    image_url: Mapped[str | None] = mapped_column(String(500))
    image_is_illustrative: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    manufacturer: Mapped[Manufacturer] = relationship(lazy="joined")
    category: Mapped[MedicineCategory | None] = relationship(lazy="joined")
    ingredients: Mapped[list["MedicineIngredient"]] = relationship(back_populates="medicine", cascade="all, delete-orphan", lazy="selectin")


class MedicineIngredient(Base):
    __tablename__ = "medicine_ingredients"
    __table_args__ = (UniqueConstraint("medicine_id", "ingredient_id", name="uq_med_ingredient"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id", ondelete="CASCADE"), index=True, nullable=False)
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredients.id", ondelete="RESTRICT"), index=True, nullable=False)
    amount: Mapped[str | None] = mapped_column(String(60))  # "500 mg"

    medicine: Mapped[Medicine] = relationship(back_populates="ingredients")
    ingredient: Mapped[Ingredient] = relationship(lazy="joined")

    @property
    def name(self) -> str:
        return self.ingredient.name
