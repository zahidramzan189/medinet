from datetime import date, timedelta

from tests.conftest import PASSWORD

API = "/api/v1"
PH_BODY = {
    "full_name": "Owner One", "email": "owner@test.local", "password": PASSWORD, "pharmacy_name": "Care Pharmacy", "license_number": "dsl-123",
    "pharmacist_in_charge": "Owner One", "pharmacist_registration_no": "PCP-1", "pharmacy_phone": "+92 300 1112223",
    "address_line": "12 Mall Road", "city": "Lahore", "province": "Punjab", "latitude": 31.55, "longitude": 74.34,
}
PDF = b"%PDF-1.4\n%test\n"


def test_pharmacy_registration_and_admin_approval(client, db, make_user, login):
    assert client.post(f"{API}/auth/register/pharmacy", json=PH_BODY).status_code == 201
    from sqlalchemy import select

    from app.models import Pharmacy, User
    owner = db.scalar(select(User).where(User.email == "owner@test.local"))
    owner.email_verified, owner.status = True, "active"
    db.commit()
    h = login(owner)
    me = client.get(f"{API}/pharmacies/me/profile", headers=h).json()
    assert me["status"] == "pending" and me["license_number"] == "DSL-123"

    # Not public until approved
    assert client.get(f"{API}/pharmacies/{me['id']}").status_code == 404

    for dt in ("drug_sale_license", "pharmacist_registration"):
        r = client.post(f"{API}/pharmacies/me/documents", headers=h, data={"doc_type": dt}, files={"file": ("l.pdf", PDF, "application/pdf")})
        assert r.status_code == 201
    # A disguised executable is refused regardless of declared type
    r = client.post(f"{API}/pharmacies/me/documents", headers=h, data={"doc_type": "other"}, files={"file": ("x.pdf", b"MZ\x90\x00", "application/pdf")})
    assert r.status_code == 415

    admin = make_user("admin")
    ah = login(admin)
    assert client.post(f"{API}/admin/pharmacies/{me['id']}/decision", headers=ah, json={"decision": "approve"}).status_code == 409  # docs not accepted
    detail = client.get(f"{API}/admin/pharmacies/{me['id']}", headers=ah).json()
    for d in detail["documents"]:
        assert client.post(f"{API}/admin/documents/{d['id']}/review?review_status=accepted", headers=ah).status_code == 200
    r = client.post(f"{API}/admin/pharmacies/{me['id']}/decision", headers=ah, json={"decision": "approve"})
    assert r.status_code == 200 and r.json()["status"] == "approved"
    assert client.get(f"{API}/pharmacies/{me['id']}").status_code == 200
    assert db.get(Pharmacy, me["id"]).verified_by_id == admin.id


def test_add_batch_adjust_and_ledger(client, db, login, world):
    h = login(world["pharmacist"])
    inv_id = world["inv_panadol"].id
    exp = (date.today() + timedelta(days=90)).isoformat()
    r = client.post(f"{API}/inventory/{inv_id}/batches", headers=h, json={"batch_number": "P2", "expiry_date": exp, "quantity": 15})
    assert r.status_code == 201 and r.json()["quantity_on_hand"] == 25
    batch_id = next(b["id"] for b in r.json()["batches"] if b["batch_number"] == "P2")
    r = client.post(f"{API}/inventory/{inv_id}/adjust", headers=h, json={"batch_id": batch_id, "change": -3, "reason": "damaged", "note": "broken strip"})
    assert r.status_code == 200 and r.json()["quantity_on_hand"] == 22
    # Over-removal refused
    assert client.post(f"{API}/inventory/{inv_id}/adjust", headers=h, json={"batch_id": batch_id, "change": -100, "reason": "damaged"}).status_code == 400
    tx = client.get(f"{API}/inventory/transactions?inventory_id={inv_id}", headers=h).json()["items"]
    reasons = [t["reason"] for t in tx]
    assert reasons[:2] == ["damaged", "purchase_received"] and "initial_stock" in reasons
    for t in tx:
        assert t["new_quantity"] - t["previous_quantity"] == t["change"]
        assert t["user_id"] == world["pharmacist"].id and t["pharmacy_id"] == world["pharmacy"].id and t["medicine_id"] == world["panadol"].id


def test_expired_batches_excluded_from_stock(db, world):
    from app.models import MedicineBatch, PharmacyInventory
    from app.services import inventory_service
    inv = db.get(PharmacyInventory, world["inv_panadol"].id)
    db.add(MedicineBatch(inventory_id=inv.id, batch_number="OLD", expiry_date=date.today() - timedelta(days=1),
                         manufacture_date=date.today() - timedelta(days=700), quantity=50))
    db.commit()
    assert inventory_service.sellable_quantity(db, inv.id) == 10
    inventory_service.process_expired_batches(db)
    db.refresh(inv)
    assert inv.quantity_on_hand == 10


def test_cannot_add_expired_batch(client, login, world):
    h = login(world["pharmacist"])
    r = client.post(f"{API}/inventory/{world['inv_panadol'].id}/batches", headers=h,
                    json={"batch_number": "X", "expiry_date": (date.today() - timedelta(days=1)).isoformat(), "quantity": 5})
    assert r.status_code == 422


def test_low_stock_and_expiry_alerts(client, login, world):
    h = login(world["pharmacist"])
    a = client.get(f"{API}/inventory/alerts?days=365", headers=h).json()
    assert any(i["id"] == world["inv_amoxil"].id for i in a["low_stock"])  # 5 <= threshold 10
    assert len(a["expiring"]) == 2
