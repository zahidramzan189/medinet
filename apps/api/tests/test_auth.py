from tests.conftest import PASSWORD

API = "/api/v1"


def test_register_customer_and_login(client):
    r = client.post(f"{API}/auth/register/customer", json={"full_name": "Ali Haider", "email": "ali@test.local", "password": PASSWORD})
    assert r.status_code == 201
    assert r.json()["role"] == "customer" and r.json()["email_verified"] is False
    r = client.post(f"{API}/auth/login", json={"email": "ali@test.local", "password": PASSWORD})
    assert r.status_code == 200
    assert "medinet_refresh" in r.cookies
    tok = r.json()["access_token"]
    me = client.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {tok}"})
    assert me.json()["email"] == "ali@test.local"


def test_duplicate_email_rejected(client):
    body = {"full_name": "A B", "email": "dup@test.local", "password": PASSWORD}
    assert client.post(f"{API}/auth/register/customer", json=body).status_code == 201
    assert client.post(f"{API}/auth/register/customer", json=body).status_code == 409


def test_weak_password_rejected(client):
    r = client.post(f"{API}/auth/register/customer", json={"full_name": "A B", "email": "w@test.local", "password": "short"})
    assert r.status_code == 422


def test_password_is_hashed_with_argon2(db, make_user):
    u = make_user()
    assert u.password_hash.startswith("$argon2") and PASSWORD not in u.password_hash


def test_wrong_password_and_lockout(client, make_user):
    u = make_user()
    for _ in range(5):
        assert client.post(f"{API}/auth/login", json={"email": u.email, "password": "Wrong-Password-1"}).status_code in (401, 429)
    r = client.post(f"{API}/auth/login", json={"email": u.email, "password": PASSWORD})
    assert r.status_code in (423, 429)


def test_admin_login_rejects_non_admin(client, make_user):
    u = make_user("customer")
    r = client.post(f"{API}/auth/login", json={"email": u.email, "password": PASSWORD, "expected_role": "admin"})
    assert r.status_code == 401


def test_refresh_rotation_and_reuse_detection(client, make_user, monkeypatch):
    from app.services import auth_service
    monkeypatch.setattr(auth_service, "REFRESH_REUSE_GRACE_S", -1)  # no grace: any replay is theft
    u = make_user()
    client.post(f"{API}/auth/login", json={"email": u.email, "password": PASSWORD})
    old = client.cookies.get("medinet_refresh")
    r1 = client.post(f"{API}/auth/refresh")
    assert r1.status_code == 200
    new = client.cookies.get("medinet_refresh")
    assert new and new != old
    # Replaying the old token outside the grace window revokes the whole family
    client.cookies.clear()
    client.cookies.set("medinet_refresh", old)
    assert client.post(f"{API}/auth/refresh").status_code == 401
    client.cookies.clear()
    client.cookies.set("medinet_refresh", new)
    assert client.post(f"{API}/auth/refresh").status_code == 401


def test_concurrent_refresh_within_grace_keeps_session(client, make_user):
    """Two tabs refreshing with the same cookie a moment apart must not log the user out."""
    u = make_user()
    client.post(f"{API}/auth/login", json={"email": u.email, "password": PASSWORD})
    old = client.cookies.get("medinet_refresh")
    assert client.post(f"{API}/auth/refresh").status_code == 200
    new = client.cookies.get("medinet_refresh")
    client.cookies.clear()
    client.cookies.set("medinet_refresh", old)  # second tab, still holding the old cookie
    r = client.post(f"{API}/auth/refresh")
    assert r.status_code == 200 and r.json()["user"]["email"] == u.email
    client.cookies.clear()
    client.cookies.set("medinet_refresh", new)  # first tab's token is still valid
    assert client.post(f"{API}/auth/refresh").status_code == 200


def test_logout_revokes_refresh(client, make_user):
    u = make_user()
    client.post(f"{API}/auth/login", json={"email": u.email, "password": PASSWORD})
    tok = client.cookies.get("medinet_refresh")
    client.post(f"{API}/auth/logout")
    client.cookies.clear()
    client.cookies.set("medinet_refresh", tok)
    assert client.post(f"{API}/auth/refresh").status_code == 401


def test_email_verification_flow(client, db):
    from sqlalchemy import select

    from app.models import User
    from app.services.auth_service import issue_one_time_token
    client.post(f"{API}/auth/register/customer", json={"full_name": "V U", "email": "v@test.local", "password": PASSWORD})
    u = db.scalar(select(User).where(User.email == "v@test.local"))
    raw = issue_one_time_token(db, u, "verify_email", 1)
    db.commit()
    assert client.post(f"{API}/auth/verify-email", json={"token": raw}).status_code == 200
    db.refresh(u)
    assert u.email_verified and u.status == "active"
    assert client.post(f"{API}/auth/verify-email", json={"token": raw}).status_code == 400  # single use


def test_password_reset_flow(client, db, make_user):
    from app.services.auth_service import issue_one_time_token
    u = make_user()
    assert client.post(f"{API}/auth/forgot-password", json={"email": "nobody@test.local"}).status_code == 200  # no enumeration
    raw = issue_one_time_token(db, u, "reset_password", 1)
    db.commit()
    assert client.post(f"{API}/auth/reset-password", json={"token": raw, "new_password": "Brand-New-Pass-9"}).status_code == 200
    assert client.post(f"{API}/auth/login", json={"email": u.email, "password": "Brand-New-Pass-9"}).status_code == 200


def test_suspended_user_cannot_login(client, db, make_user):
    u = make_user()
    u.status = "suspended"
    db.commit()
    assert client.post(f"{API}/auth/login", json={"email": u.email, "password": PASSWORD}).status_code == 403


def test_register_reports_email_status_and_dev_link_verifies(client):
    """Without SMTP the API must NOT claim the email was sent; in dev it returns a working link instead."""
    r = client.post(f"{API}/auth/register/customer", json={"full_name": "Sara Khan", "email": "sara@test.local", "password": PASSWORD})
    assert r.status_code == 201
    body = r.json()
    assert body["email_sent"] is False
    assert body["dev_verify_url"] and "token=" in body["dev_verify_url"]
    token = body["dev_verify_url"].split("token=")[1]
    assert client.post(f"{API}/auth/verify-email", json={"token": token}).status_code == 200
    tok = client.post(f"{API}/auth/login", json={"email": "sara@test.local", "password": PASSWORD}).json()["access_token"]
    assert client.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {tok}"}).json()["email_verified"] is True


def test_public_resend_does_not_enumerate(client):
    r = client.post(f"{API}/auth/resend-verification/public", json={"email": "nobody@test.local"})
    assert r.status_code == 200 and r.json()["dev_verify_url"] is None


def test_chat_never_errors(client):
    for msg in ["hello", "find panadol", "pharmacies near me", "what dose for my child", "asdfgh qwerty zxcv"]:
        r = client.post(f"{API}/ai/chat", json={"message": msg, "lat": 31.52, "lng": 74.35})
        assert r.status_code == 200, (msg, r.text)
        assert r.json()["reply"]


def test_duplicate_registration_names_the_taken_field(client):
    body = {"full_name": "Dup User", "email": "dup@test.local", "password": PASSWORD}
    assert client.post(f"{API}/auth/register/customer", json=body).status_code == 201
    r = client.post(f"{API}/auth/register/customer", json={**body, "email": "DUP@test.local"})
    assert r.status_code == 409 and r.json()["detail"] == "An account with this email already exists"
