import re
from datetime import date

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.common import ORMModel

PASSWORD_RULE = "At least 10 characters with an uppercase letter, a lowercase letter and a digit"


def _check_password(v: str) -> str:
    if len(v) < 10 or not re.search(r"[A-Z]", v) or not re.search(r"[a-z]", v) or not re.search(r"\d", v):
        raise ValueError(PASSWORD_RULE)
    return v


class RegisterCustomer(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str | None = Field(None, pattern=r"^\+?[0-9\- ]{7,20}$")
    password: str

    _pw = field_validator("password")(_check_password)


class RegisterPharmacy(RegisterCustomer):
    pharmacy_name: str = Field(min_length=2, max_length=200)
    license_number: str = Field(min_length=3, max_length=100)
    drap_registration: str | None = None
    pharmacist_in_charge: str = Field(min_length=2, max_length=150)
    pharmacist_registration_no: str = Field(min_length=3, max_length=100)
    pharmacy_phone: str = Field(pattern=r"^\+?[0-9\- ]{7,20}$")
    address_line: str = Field(min_length=5, max_length=255)
    city: str = Field(min_length=2, max_length=100)
    province: str = Field(min_length=2, max_length=100)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    opening_hours: str | None = None
    offers_delivery: bool = False


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)
    remember_me: bool = False
    expected_role: str | None = None  # admin login page sends "admin"


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: "UserOut"


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20)
    new_password: str

    _pw = field_validator("new_password")(_check_password)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

    _pw = field_validator("new_password")(_check_password)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=20)


class ProfileOut(ORMModel):
    date_of_birth: date | None = None
    gender: str | None = None
    address_line: str | None = None
    city: str | None = None
    province: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    avatar_url: str | None = None
    notification_email: bool = True
    notification_sms: bool = False


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=150)
    phone: str | None = Field(None, pattern=r"^\+?[0-9\- ]{7,20}$")
    date_of_birth: date | None = None
    gender: str | None = Field(None, max_length=20)
    address_line: str | None = Field(None, max_length=255)
    city: str | None = Field(None, max_length=100)
    province: str | None = Field(None, max_length=100)
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    notification_email: bool | None = None
    notification_sms: bool | None = None


class UserOut(ORMModel):
    id: int
    email: str
    full_name: str
    phone: str | None
    role: str
    status: str
    email_verified: bool
    profile_completed: bool
    profile: ProfileOut | None = None

    @classmethod
    def from_user(cls, u) -> "UserOut":
        return cls(
            id=u.id, email=u.email, full_name=u.full_name, phone=u.phone, role=u.role_name, status=u.status,
            email_verified=u.email_verified, profile_completed=u.profile_completed,
            profile=ProfileOut.model_validate(u.profile) if u.profile else None,
        )


class RegisterOut(UserOut):
    """UserOut plus the real outcome of the verification email."""
    email_sent: bool = False
    email_notice: str = ""
    dev_verify_url: str | None = None  # only in development when SMTP is not configured


class EmailStatusOut(BaseModel):
    message: str
    email_sent: bool
    dev_verify_url: str | None = None


class ResendVerificationPublic(BaseModel):
    email: EmailStr


TokenResponse.model_rebuild()
