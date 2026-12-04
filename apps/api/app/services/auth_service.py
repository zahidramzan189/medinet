"""Registration, login (with lockout + rate limit), refresh-token rotation, email verification, password reset."""
import logging
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import rate_limit
from app.core.config import settings
from app.core.security import (
    create_access_token,
    hash_password,
    hash_token,
    new_opaque_token,
    verify_password,
)
from app.models import (
    OneTimeToken,
    Pharmacy,
    PharmacyStaff,
    RefreshToken,
    Role,
    User,
    UserProfile,
)
from app.models.base import PharmacyStatus, RoleName
from app.schemas.auth import RegisterCustomer, RegisterPharmacy
from app.services.audit import audit
from app.services.email import EmailResult, send_email
from app.services.notifications import notify_role

log = logging.getLogger("medinet.auth")

# Precomputed hash so unknown-email logins take the same time as wrong-password logins.
_DUMMY_HASH = hash_password("timing-equaliser-Not-A-Real-Password-1")


def now() -> datetime:
    return datetime.now(UTC)


def _role(db: Session, name: str) -> Role:
    r = db.scalar(select(Role).where(Role.name == name))
    if r is None:
        raise HTTPException(500, f"Role '{name}' missing — run migrations")
    return r


def _create_user(db: Session, data: RegisterCustomer, role: str, status_: str = "pending_verification") -> User:
    if db.scalar(select(User.id).where(User.email == data.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(email=data.email.lower(), phone=data.phone, full_name=data.full_name.strip(),
                password_hash=hash_password(data.password), role_id=_role(db, role).id, status=status_)
    user.profile = UserProfile()
    db.add(user)
    db.flush()
    return user


def issue_one_time_token(db: Session, user: User, purpose: str, hours: int) -> str:
    raw = new_opaque_token()
    db.execute(update(OneTimeToken).where(OneTimeToken.user_id == user.id, OneTimeToken.purpose == purpose, OneTimeToken.used_at.is_(None)).values(used_at=now()))
    db.add(OneTimeToken(user_id=user.id, purpose=purpose, token_hash=hash_token(raw), expires_at=now() + timedelta(hours=hours), created_at=now()))
    return raw


def send_verification(db: Session, user: User) -> EmailResult:
    """Issue a fresh token, commit it, then send. The token is committed first so the link works
    even if the user clicks it before this request finishes."""
    raw = issue_one_time_token(db, user, "verify_email", 48)
    db.commit()
    link = f"{settings.FRONTEND_URL.rstrip('/')}/verify-email?token={raw}"
    return send_email(user.email, "Verify your MediNet email",
                      f"Hello {user.full_name},\n\nWelcome to MediNet. Please confirm this is your email address.\n\nThis link expires in 48 hours.",
                      ("Verify email", link))


def _conflict_message(db: Session, email: str, phone: str | None, license_number: str | None = None) -> str:
    """Say exactly which value is taken, so the form can point at the right field."""
    if db.scalar(select(User.id).where(User.email == email.lower()).limit(1)):
        return "Email already registered"
    if phone and db.scalar(select(User.id).where(User.phone == phone).limit(1)):
        return "Phone number already registered"
    if license_number and db.scalar(select(Pharmacy.id).where(Pharmacy.license_number == license_number).limit(1)):
        return "Licence number already registered"
    return "Email, phone or licence number already registered"


def register_customer(db: Session, data: RegisterCustomer, ip: str | None) -> tuple[User, EmailResult]:
    try:
        user = _create_user(db, data, RoleName.CUSTOMER)
        audit(db, user.id, "user.register", "user", user.id, {"role": "customer"}, ip)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, _conflict_message(db, data.email, data.phone))
    return user, send_verification(db, user)


def register_pharmacy(db: Session, data: RegisterPharmacy, ip: str | None) -> tuple[User, Pharmacy, EmailResult]:
    try:
        user = _create_user(db, data, RoleName.PHARMACIST)
        ph = Pharmacy(owner_id=user.id, name=data.pharmacy_name, license_number=data.license_number.strip().upper(),
                      drap_registration=data.drap_registration, pharmacist_in_charge=data.pharmacist_in_charge,
                      pharmacist_registration_no=data.pharmacist_registration_no, phone=data.pharmacy_phone,
                      email=data.email.lower(), address_line=data.address_line, city=data.city, province=data.province,
                      latitude=data.latitude, longitude=data.longitude, opening_hours=data.opening_hours,
                      offers_delivery=data.offers_delivery, status=PharmacyStatus.PENDING)
        db.add(ph)
        db.flush()
        db.add(PharmacyStaff(pharmacy_id=ph.id, user_id=user.id, staff_role="owner"))
        notify_role(db, RoleName.ADMIN, "approval", "New pharmacy registration", f"{ph.name} ({ph.city}) is awaiting verification.", f"/admin/pharmacies/{ph.id}")
        audit(db, user.id, "pharmacy.register", "pharmacy", ph.id, {"license": ph.license_number}, ip)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, _conflict_message(db, data.email, data.phone, data.license_number))
    return user, ph, send_verification(db, user)


def authenticate(db: Session, email: str, password: str, ip: str | None, expected_role: str | None = None) -> User:
    email = email.lower()
    ip_key = f"rl:login:ip:{ip}"
    acct_key = f"rl:login:acct:{email}"
    if rate_limit.is_limited(ip_key, settings.LOGIN_MAX_ATTEMPTS * 4, settings.LOGIN_WINDOW_SECONDS) or \
       rate_limit.is_limited(acct_key, settings.LOGIN_MAX_ATTEMPTS, settings.LOGIN_WINDOW_SECONDS):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many login attempts. Try again later.")

    user = db.scalar(select(User).where(User.email == email, User.deleted_at.is_(None)))
    bad = HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    if user is None:
        verify_password(password, _DUMMY_HASH)
        raise bad
    if user.locked_until and user.locked_until > now():
        raise HTTPException(status.HTTP_423_LOCKED, "Account temporarily locked after failed attempts")
    if not verify_password(password, user.password_hash):
        user.failed_login_count += 1
        if user.failed_login_count >= settings.LOGIN_MAX_ATTEMPTS:
            user.locked_until = now() + timedelta(minutes=15)
            user.failed_login_count = 0
        audit(db, user.id, "auth.login_failed", "user", user.id, None, ip)
        db.commit()
        raise bad
    if user.status in ("suspended", "deactivated"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Account is {user.status}")
    if expected_role and user.role_name != expected_role:
        raise bad  # do not reveal that the account exists under another role
    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now()
    rate_limit.reset(acct_key)
    audit(db, user.id, "auth.login", "user", user.id, None, ip)
    return user


REFRESH_REUSE_GRACE_S = 30


def create_session(db: Session, user: User, remember: bool, user_agent: str | None, ip: str | None, family_id: str | None = None) -> tuple[str, str, int]:
    raw = new_opaque_token()
    days = settings.REFRESH_TOKEN_DAYS_REMEMBER if remember else settings.REFRESH_TOKEN_DAYS
    db.add(RefreshToken(user_id=user.id, token_hash=hash_token(raw), family_id=family_id or uuid.uuid4().hex,
                        expires_at=now() + timedelta(days=days), created_at=now(),
                        user_agent=(user_agent or "")[:255], ip_address=ip))
    db.commit()
    return create_access_token(user.id, user.role_name), raw, days * 86400


def rotate_refresh(db: Session, raw: str, user_agent: str | None, ip: str | None) -> tuple[User, str, str, int]:
    tok = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw)).with_for_update().execution_options(populate_existing=True).execution_options(populate_existing=True))
    if tok is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid session")
    if tok.revoked_at is not None:
        # Two tabs (or React's double effects in dev) can refresh with the same cookie a moment apart. If this token
        # was *rotated* (a live successor exists in the family) within the grace window, it's a benign race: issue
        # another token in the same family instead of treating it as theft. A logged-out token has no successor.
        successor = db.scalar(select(RefreshToken).where(
            RefreshToken.family_id == tok.family_id, RefreshToken.revoked_at.is_(None),
            RefreshToken.created_at >= tok.revoked_at - timedelta(seconds=1)).limit(1))
        if successor is not None and now() - tok.revoked_at <= timedelta(seconds=REFRESH_REUSE_GRACE_S):
            user = db.get(User, tok.user_id)
            if user is None or user.deleted_at or user.status in ("suspended", "deactivated"):
                raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account unavailable")
            remember = (tok.expires_at - tok.created_at).days > settings.REFRESH_TOKEN_DAYS
            access, new_raw, max_age = create_session(db, user, remember, user_agent, ip, family_id=tok.family_id)
            return user, access, new_raw, max_age
        # Reuse outside the grace window → likely theft. Revoke the entire family.
        db.execute(update(RefreshToken).where(RefreshToken.family_id == tok.family_id, RefreshToken.revoked_at.is_(None)).values(revoked_at=now()))
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session revoked")
    if tok.expires_at < now():
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired")
    user = db.get(User, tok.user_id)
    if user is None or user.deleted_at or user.status in ("suspended", "deactivated"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account unavailable")
    tok.revoked_at = now()
    remember = (tok.expires_at - tok.created_at).days > settings.REFRESH_TOKEN_DAYS
    access, new_raw, max_age = create_session(db, user, remember, user_agent, ip, family_id=tok.family_id)
    return user, access, new_raw, max_age


def revoke_refresh(db: Session, raw: str | None) -> None:
    if not raw:
        return
    db.execute(update(RefreshToken).where(RefreshToken.token_hash == hash_token(raw), RefreshToken.revoked_at.is_(None)).values(revoked_at=now()))
    db.commit()


def consume_one_time_token(db: Session, raw: str, purpose: str) -> User:
    t = db.scalar(select(OneTimeToken).where(OneTimeToken.token_hash == hash_token(raw), OneTimeToken.purpose == purpose).with_for_update().execution_options(populate_existing=True).execution_options(populate_existing=True))
    if t is None or t.used_at is not None or t.expires_at < now():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link is invalid or has expired")
    t.used_at = now()
    user = db.get(User, t.user_id)
    if user is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link is invalid or has expired")
    return user


def verify_email(db: Session, raw: str) -> User:
    user = consume_one_time_token(db, raw, "verify_email")
    user.email_verified = True
    if user.status == "pending_verification":
        user.status = "active"
    audit(db, user.id, "auth.email_verified", "user", user.id)
    db.commit()
    return user


def request_password_reset(db: Session, email: str) -> None:
    """Always succeeds from the caller's perspective (no account enumeration).
    Every early exit is logged so a missing email can be traced in the server logs."""
    email = email.strip().lower()
    if rate_limit.is_limited(f"rl:reset:{email}", 5, 3600):
        log.warning("Password reset NOT sent to %s: rate limit (5 per hour) reached", email)
        return
    user = db.scalar(select(User).where(User.email == email, User.deleted_at.is_(None)))
    if user is None:
        log.warning("Password reset NOT sent to %s: no active account with this email", email)
        return
    raw = issue_one_time_token(db, user, "reset_password", 1)
    db.commit()
    link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw}"
    res = send_email(user.email, "Reset your MediNet password",
                     f"Hello {user.full_name},\n\nWe received a request to reset your password. This link expires in 1 hour.\n\nIf you didn't request it, you can ignore this email.",
                     ("Reset password", link))
    if res.sent:
        log.info("Password reset email accepted by the email service for %s", email)
    else:
        log.error("Password reset email FAILED for %s: %s", email, res.error)
        if res.dev_link:
            log.warning("DEV reset link for %s: %s", email, res.dev_link)


def reset_password(db: Session, raw: str, new_password: str) -> None:
    user = consume_one_time_token(db, raw, "reset_password")
    user.password_hash = hash_password(new_password)
    user.failed_login_count = 0
    user.locked_until = None
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)).values(revoked_at=now()))
    audit(db, user.id, "auth.password_reset", "user", user.id)
    db.commit()