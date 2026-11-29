from sqlalchemy.orm import Session

from app.models import AuditLog


def audit(db: Session, actor_id: int | None, action: str, entity_type: str, entity_id=None, details: dict | None = None, ip: str | None = None) -> None:
    """Adds an audit row to the current transaction (committed with the business change)."""
    db.add(AuditLog(actor_id=actor_id, action=action, entity_type=entity_type,
                    entity_id=str(entity_id) if entity_id is not None else None, details=details, ip_address=ip))
