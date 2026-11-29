"""Integration-test fixtures. API tests need a real PostgreSQL (row locks, CHECK constraints).

    export TEST_DATABASE_URL=postgresql+psycopg://medinet:medinet@localhost:5432/medinet_test
    pytest

ML tests (tests/test_ml.py) need no database and always run.
"""
import os
import uuid
from datetime import date, timedelta

import pytest

os.environ.setdefault("ENVIRONMENT", "test")
os.environ["SMTP_HOST"] = ""  # tests never send real email, even if .env configures SMTP
os.environ.setdefault("JWT_SECRET", "test-secret-" + "x" * 40)
os.environ.setdefault("COOKIE_SECURE", "false")
os.environ.setdefault("UPLOAD_DIR", "/tmp/medinet-test-uploads")
os.environ.setdefault("ML_MODEL_DIR", "/tmp/medinet-test-models")
os.environ["REDIS_URL"] = "redis://127.0.0.1:1/15"  # force the in-process limiter so tests are isolated
if os.environ.get("TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]

PASSWORD = "Test-Password-123"


def _needs_db():
    if not os.environ.get("TEST_DATABASE_URL"):
        pytest.skip("TEST_DATABASE_URL not set — skipping database integration tests")


@pytest.fixture(scope="session")
def engine():
    _needs_db()
    from sqlalchemy import text

    from app.core.database import engine as eng
    from app.models import Base

    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)
    with eng.begin() as c:
        for r in ("customer", "pharmacist", "admin", "delivery", "analyst"):
            c.execute(text("INSERT INTO roles (name) VALUES (:n)"), {"n": r})
    yield eng
    Base.metadata.drop_all(eng)


@pytest.fixture(autouse=True)
def _clean(request):
    yield
    if not os.environ.get("TEST_DATABASE_URL") or not {"db", "client", "engine"} & set(request.fixturenames):
        return
    engine = request.getfixturevalue("engine")
    from sqlalchemy import text

    from app.core import rate_limit
    from app.models import Base
    tables = ", ".join(t.name for t in reversed(Base.metadata.sorted_tables) if t.name != "roles")
    with engine.begin() as c:
        c.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    rate_limit._local.clear()


@pytest.fixture
def db(engine):
    from app.core.database import SessionLocal
    s = SessionLocal()
    yield s
    s.close()


@pytest.fixture
def client(engine):
    from fastapi.testclient import TestClient

    from app.main import app
    return TestClient(app)


@pytest.fixture
def make_user(db):
    from sqlalchemy import select

    from app.core.security import hash_password
    from app.models import Role, User, UserProfile

    def _make(role="customer", email=None, verified=True):
        rid = db.scalar(select(Role.id).where(Role.name == role))
        u = User(email=email or f"{role}-{uuid.uuid4().hex[:8]}@test.local", full_name=f"Test {role}", password_hash=hash_password(PASSWORD),
                 role_id=rid, status="active" if verified else "pending_verification", email_verified=verified)
        u.profile = UserProfile(city="Lahore")
        db.add(u)
        db.commit()
        return u
    return _make


@pytest.fixture
def login(client):
    def _login(user, **kw):
        r = client.post("/api/v1/auth/login", json={"email": user.email, "password": PASSWORD, **kw})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}
    return _login


@pytest.fixture
def world(db, make_user):
    """An approved pharmacy with a pharmacist, two catalog medicines and stocked inventory."""
    from app.models import (
        Ingredient,
        Manufacturer,
        Medicine,
        MedicineIngredient,
        Pharmacy,
        PharmacyStaff,
    )
    from app.schemas.domain import BatchIn, InventoryCreate
    from app.services import inventory_service

    pharmacist = make_user("pharmacist")
    man = Manufacturer(name="GSK Pakistan")
    para = Ingredient(name="Paracetamol")
    amox = Ingredient(name="Amoxicillin")
    db.add_all([man, para, amox])
    db.flush()
    panadol = Medicine(brand_name="Panadol", generic_name="Paracetamol", strength="500mg", dosage_form="tablet", manufacturer_id=man.id, is_verified=True)
    panadol.ingredients.append(MedicineIngredient(ingredient_id=para.id))
    amoxil = Medicine(brand_name="Amoxil", generic_name="Amoxicillin", strength="500mg", dosage_form="capsule", manufacturer_id=man.id,
                      is_verified=True, requires_prescription=True)
    amoxil.ingredients.append(MedicineIngredient(ingredient_id=amox.id))
    db.add_all([panadol, amoxil])
    ph = Pharmacy(owner_id=pharmacist.id, name="Test Pharmacy", license_number="LIC-1", pharmacist_in_charge="P", pharmacist_registration_no="R-1",
                  phone="+92 300 1234567", address_line="Main Blvd", city="Lahore", province="Punjab", latitude=31.52, longitude=74.35, status="approved")
    db.add(ph)
    db.flush()
    db.add(PharmacyStaff(pharmacy_id=ph.id, user_id=pharmacist.id, staff_role="owner"))
    db.commit()
    exp = date.today() + timedelta(days=200)
    inv_p = inventory_service.create_inventory(db, ph, InventoryCreate(medicine_id=panadol.id, price=40, initial_batch=BatchIn(batch_number="P1", expiry_date=exp, quantity=10)), pharmacist.id)
    inv_a = inventory_service.create_inventory(db, ph, InventoryCreate(medicine_id=amoxil.id, price=210, initial_batch=BatchIn(batch_number="A1", expiry_date=exp, quantity=5)), pharmacist.id)
    from app.services.search_service import invalidate_index
    invalidate_index()
    return {"pharmacist": pharmacist, "pharmacy": ph, "panadol": panadol, "amoxil": amoxil, "inv_panadol": inv_p, "inv_amoxil": inv_a}


try:  # Let the ML suite run on machines without the web stack installed.
    import fastapi  # noqa: F401
    import sqlalchemy  # noqa: F401
    collect_ignore: list[str] = []
except ImportError:
    collect_ignore = ["test_auth.py", "test_authorization.py", "test_pharmacy_inventory.py", "test_reservations.py", "test_search.py"]
