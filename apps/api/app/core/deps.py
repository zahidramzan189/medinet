"""Auth dependencies — every protected route authorizes on the server."""
from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_token
from app.models import Pharmacy, PharmacyStaff, User

bearer = HTTPBearer(auto_error=False)


def _unauthorized(detail: str = "Not authenticated") -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail=detail, headers={"WWW-Authenticate": "Bearer"})


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)
) -> User:
    if creds is None:
        raise _unauthorized()
    try:
        payload = decode_token(creds.credentials)
    except jwt.ExpiredSignatureError:
        raise _unauthorized("Token expired")
    except jwt.PyJWTError:
        raise _unauthorized("Invalid token")
    if payload.get("type") != "access":
        raise _unauthorized("Invalid token type")
    user = db.get(User, int(payload["sub"]))
    if user is None or user.deleted_at is not None:
        raise _unauthorized("User not found")
    if user.status in ("suspended", "deactivated"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is not active")
    return user


def get_optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)
) -> User | None:
    if creds is None:
        return None
    try:
        return get_current_user(creds, db)
    except HTTPException:
        return None


def require_roles(*roles: str) -> Callable[..., User]:
    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role_name not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have permission for this action")
        return user

    return checker


def get_staff_pharmacy(db: Session, user: User, pharmacy_id: int | None = None, *, need: str | None = None) -> Pharmacy:
    """Resolve the pharmacy the current pharmacist works at (or the requested one), enforcing membership."""
    q = select(PharmacyStaff).where(PharmacyStaff.user_id == user.id, PharmacyStaff.is_active.is_(True))
    if pharmacy_id is not None:
        q = q.where(PharmacyStaff.pharmacy_id == pharmacy_id)
    staff = db.scalars(q.order_by(PharmacyStaff.id)).first()
    if staff is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You are not a member of this pharmacy")
    if need == "inventory" and not staff.can_manage_inventory:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Inventory permission required")
    if need == "reservations" and not staff.can_process_reservations:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Reservation permission required")
    pharmacy = db.get(Pharmacy, staff.pharmacy_id)
    if pharmacy is None or pharmacy.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pharmacy not found")
    return pharmacy
