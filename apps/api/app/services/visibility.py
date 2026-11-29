"""Which pharmacies are visible to customers, search, the assistant and public statistics."""
from sqlalchemy import and_, true

from app.core.config import settings
from app.models import Pharmacy
from app.models.base import PharmacyStatus


def live_pharmacy():
    """Approved pharmacies only, and never development sample data unless SHOW_SAMPLE_DATA=true."""
    cond = and_(Pharmacy.status == PharmacyStatus.APPROVED, Pharmacy.deleted_at.is_(None))
    return and_(cond, Pharmacy.is_sample_data.is_(False)) if not settings.SHOW_SAMPLE_DATA else and_(cond, true())
