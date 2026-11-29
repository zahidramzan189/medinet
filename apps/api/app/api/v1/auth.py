from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.api.utils import client_ip
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import hash_password, verify_password
from app.models import User, UserProfile
from app.schemas.auth import (
    ChangePasswordRequest,
    EmailStatusOut,
    ForgotPasswordRequest,
    LoginRequest,
    ProfileUpdate,
    RegisterCustomer,
    RegisterOut,
    RegisterPharmacy,
    ResendVerificationPublic,
    ResetPasswordRequest,
    TokenResponse,
    UserOut,
    VerifyEmailRequest,
)
from app.schemas.common import Message
from app.services import auth_service
from app.services.audit import audit

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_refresh(response: Response, raw: str, max_age: int) -> None:
    response.set_cookie(settings.REFRESH_COOKIE_NAME, raw, max_age=max_age, httponly=True, secure=settings.COOKIE_SECURE,
                        samesite=settings.COOKIE_SAMESITE, path=f"{settings.API_V1_PREFIX}/auth")


def _token_response(user: User, access: str) -> TokenResponse:
    return TokenResponse(access_token=access, expires_in=settings.ACCESS_TOKEN_MINUTES * 60, user=UserOut.from_user(user))


def _register_out(user: User, res) -> RegisterOut:
    base = UserOut.from_user(user).model_dump()
    return RegisterOut(**base, email_sent=res.sent, email_notice=res.notice,
                       dev_verify_url=None if settings.is_production else res.dev_link)


def _email_status(res, ok_msg: str = "Verification email sent") -> EmailStatusOut:
    return EmailStatusOut(message=ok_msg if res.sent else res.notice, email_sent=res.sent,
                          dev_verify_url=None if settings.is_production else res.dev_link)


@router.post("/register/customer", response_model=RegisterOut, status_code=201)
def register_customer(data: RegisterCustomer, request: Request, db: Session = Depends(get_db)):
    user, res = auth_service.register_customer(db, data, client_ip(request))
    return _register_out(user, res)


@router.post("/register/pharmacy", response_model=RegisterOut, status_code=201)
def register_pharmacy(data: RegisterPharmacy, request: Request, db: Session = Depends(get_db)):
    user, _, res = auth_service.register_pharmacy(db, data, client_ip(request))
    return _register_out(user, res)


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    user = auth_service.authenticate(db, data.email, data.password, client_ip(request), data.expected_role)
    access, raw, max_age = auth_service.create_session(db, user, data.remember_me, request.headers.get("user-agent"), client_ip(request))
    _set_refresh(response, raw, max_age)
    return _token_response(user, access)


@router.post("/refresh", response_model=TokenResponse)
def refresh(request: Request, response: Response, db: Session = Depends(get_db),
            token: str | None = Cookie(None, alias=settings.REFRESH_COOKIE_NAME)):
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "No session")
    user, access, raw, max_age = auth_service.rotate_refresh(db, token, request.headers.get("user-agent"), client_ip(request))
    _set_refresh(response, raw, max_age)
    return _token_response(user, access)


@router.post("/logout", response_model=Message)
def logout(response: Response, db: Session = Depends(get_db), token: str | None = Cookie(None, alias=settings.REFRESH_COOKIE_NAME)):
    auth_service.revoke_refresh(db, token)
    response.delete_cookie(settings.REFRESH_COOKIE_NAME, path=f"{settings.API_V1_PREFIX}/auth")
    return Message(message="Logged out")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return UserOut.from_user(user)


@router.patch("/me", response_model=UserOut)
def update_me(data: ProfileUpdate, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    payload = data.model_dump(exclude_unset=True)
    if "full_name" in payload:
        user.full_name = payload.pop("full_name")
    if "phone" in payload:
        user.phone = payload.pop("phone")
    if user.profile is None:
        user.profile = UserProfile()
    for k, v in payload.items():
        setattr(user.profile, k, v)
    user.profile_completed = bool(user.full_name and (user.profile.city or user.profile.latitude is not None))
    audit(db, user.id, "user.profile_update", "user", user.id, {"fields": list(data.model_dump(exclude_unset=True))}, client_ip(request))
    db.commit()
    db.refresh(user)
    return UserOut.from_user(user)


@router.post("/verify-email", response_model=Message)
def verify_email(data: VerifyEmailRequest, db: Session = Depends(get_db)):
    auth_service.verify_email(db, data.token)
    return Message(message="Email verified")


@router.post("/resend-verification", response_model=EmailStatusOut)
def resend_verification(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.email_verified:
        return EmailStatusOut(message="Your email is already verified", email_sent=False)
    from app.core import rate_limit
    if rate_limit.is_limited(f"rl:verify:{user.id}", 5, 3600):
        raise HTTPException(429, "Too many requests — please wait a few minutes before requesting another email")
    res = auth_service.send_verification(db, user)
    if not res.sent and not res.dev_link:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, res.notice)
    return _email_status(res)


@router.post("/resend-verification/public", response_model=EmailStatusOut)
def resend_verification_public(data: ResendVerificationPublic, db: Session = Depends(get_db)):
    """For users who are not signed in. Same response whether or not the account exists (no enumeration)."""
    from sqlalchemy import select

    from app.core import rate_limit
    generic = EmailStatusOut(message="If an unverified account exists for that email, a new verification link has been sent.", email_sent=True)
    if rate_limit.is_limited(f"rl:verify:pub:{data.email.lower()}", 5, 3600):
        raise HTTPException(429, "Too many requests — please wait a few minutes")
    user = db.scalar(select(User).where(User.email == data.email.lower(), User.deleted_at.is_(None)))
    if user is None or user.email_verified:
        return generic
    res = auth_service.send_verification(db, user)
    if res.dev_link and not settings.is_production:
        return _email_status(res)
    return generic


@router.post("/forgot-password", response_model=Message)
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    auth_service.request_password_reset(db, data.email)
    return Message(message="If an account exists for that email, a reset link has been sent.")


@router.post("/reset-password", response_model=Message)
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    auth_service.reset_password(db, data.token, data.new_password)
    return Message(message="Password updated. Please sign in.")


@router.post("/change-password", response_model=Message)
def change_password(data: ChangePasswordRequest, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    user.password_hash = hash_password(data.new_password)
    audit(db, user.id, "auth.password_change", "user", user.id, None, client_ip(request))
    db.commit()
    return Message(message="Password changed")
