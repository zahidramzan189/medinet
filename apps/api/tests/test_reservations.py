import threading

from sqlalchemy import select

API = "/api/v1"


def _reserve(client, h, world, inv_key="inv_panadol", qty=2):
    return client.post(f"{API}/reservations", headers=h, json={"pharmacy_id": world["pharmacy"].id, "items": [{"inventory_id": world[inv_key].id, "quantity": qty}]})


def test_full_reservation_lifecycle_updates_inventory(client, db, make_user, login, world):
    from app.models import Notification, PharmacyInventory, StockTransaction
    ch, ph = login(make_user("customer")), login(world["pharmacist"])
    r = _reserve(client, ch, world, qty=3)
    assert r.status_code == 201
    res = r.json()
    assert res["status"] == "pending" and res["total_amount"] == 120
    assert db.scalar(select(Notification).where(Notification.user_id == world["pharmacist"].id))  # pharmacy notified

    inv = db.get(PharmacyInventory, world["inv_panadol"].id)
    assert inv.reserved_quantity == 0  # pending does not hold

    for action, expected in (("confirm", "confirmed"), ("ready", "ready_for_collection"), ("collect", "collected")):
        r = client.post(f"{API}/reservations/{res['id']}/actions", headers=ph, json={"action": action})
        assert r.status_code == 200, r.text
        assert r.json()["status"] == expected
        db.expire_all()
        inv = db.get(PharmacyInventory, world["inv_panadol"].id)
        if action in ("confirm", "ready"):
            assert inv.reserved_quantity == 3 and inv.quantity_on_hand == 10
    assert inv.reserved_quantity == 0 and inv.quantity_on_hand == 7
    tx = db.scalars(select(StockTransaction).where(StockTransaction.reservation_id == res["id"])).all()
    assert sum(t.change for t in tx) == -3 and all(t.reason == "reservation_collected" for t in tx)
    events = client.get(f"{API}/reservations/{res['id']}", headers=ch).json()["events"]
    assert [e["to_status"] for e in events] == ["pending", "confirmed", "ready_for_collection", "collected"]


def test_cannot_reserve_more_than_available(client, make_user, login, world):
    assert _reserve(client, login(make_user("customer")), world, qty=11).status_code == 409


def test_unverified_customer_cannot_reserve(client, make_user, login, world):
    assert _reserve(client, login(make_user("customer", verified=False)), world).status_code == 403


def test_customer_cannot_confirm_own_reservation(client, make_user, login, world):
    ch = login(make_user("customer"))
    rid = _reserve(client, ch, world).json()["id"]
    assert client.post(f"{API}/reservations/{rid}/actions", headers=ch, json={"action": "confirm"}).status_code == 403


def test_cancel_releases_held_stock(client, db, make_user, login, world):
    from app.models import PharmacyInventory
    ch, ph = login(make_user("customer")), login(world["pharmacist"])
    rid = _reserve(client, ch, world, qty=4).json()["id"]
    client.post(f"{API}/reservations/{rid}/actions", headers=ph, json={"action": "confirm"})
    assert client.post(f"{API}/reservations/{rid}/actions", headers=ch, json={"action": "cancel"}).json()["status"] == "cancelled"
    db.expire_all()
    assert db.get(PharmacyInventory, world["inv_panadol"].id).reserved_quantity == 0


def test_prescription_required_before_collection(client, make_user, login, world):
    ch, ph = login(make_user("customer")), login(world["pharmacist"])
    res = _reserve(client, ch, world, inv_key="inv_amoxil", qty=1).json()
    assert res["requires_prescription"] is True
    for a in ("confirm", "ready"):
        client.post(f"{API}/reservations/{res['id']}/actions", headers=ph, json={"action": a})
    assert client.post(f"{API}/reservations/{res['id']}/actions", headers=ph, json={"action": "collect"}).status_code == 409
    client.post(f"{API}/reservations/{res['id']}/prescription", headers=ch, files={"file": ("rx.png", b"\x89PNG\r\n\x1a\n" + b"0" * 32, "image/png")})
    assert client.post(f"{API}/reservations/{res['id']}/actions", headers=ph, json={"action": "verify_prescription"}).status_code == 200
    assert client.post(f"{API}/reservations/{res['id']}/actions", headers=ph, json={"action": "collect"}).json()["status"] == "collected"


def test_expiry_job_releases_stock(db, client, make_user, login, world):
    from datetime import UTC, datetime, timedelta

    from app.models import PharmacyInventory, Reservation
    from app.services import reservation_service
    ch, ph = login(make_user("customer")), login(world["pharmacist"])
    rid = _reserve(client, ch, world, qty=5).json()["id"]
    client.post(f"{API}/reservations/{rid}/actions", headers=ph, json={"action": "confirm"})
    r = db.get(Reservation, rid)
    r.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.commit()
    assert reservation_service.expire_due(db) == 1
    db.expire_all()
    assert db.get(Reservation, rid).status == "expired"
    assert db.get(PharmacyInventory, world["inv_panadol"].id).reserved_quantity == 0


def test_concurrent_confirmations_never_oversell(db, make_user, world):
    """Two pending reservations want the last units; parallel confirmations must not both succeed."""
    from fastapi import HTTPException

    from app.core.database import SessionLocal
    from app.models import PharmacyInventory, User
    from app.schemas.domain import ReservationCreate, ReservationItemIn
    from app.services import reservation_service

    c1, c2 = make_user("customer"), make_user("customer")
    body = ReservationCreate(pharmacy_id=world["pharmacy"].id, items=[ReservationItemIn(inventory_id=world["inv_panadol"].id, quantity=7)])
    r1 = reservation_service.create(db, c1, body)
    r2 = reservation_service.create(db, c2, body)
    results, barrier = [], threading.Barrier(2)

    def confirm(rid):
        s = SessionLocal()
        try:
            actor = s.get(User, world["pharmacist"].id)
            barrier.wait()
            reservation_service.transition(s, rid, "confirm", actor, as_pharmacy=True)
            results.append("ok")
        except HTTPException as e:
            results.append(e.status_code)
        finally:
            s.close()

    ts = [threading.Thread(target=confirm, args=(rid,)) for rid in (r1.id, r2.id)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(map(str, results)) == ["409", "ok"]
    db.expire_all()
    inv = db.get(PharmacyInventory, world["inv_panadol"].id)
    assert inv.reserved_quantity == 7 and inv.reserved_quantity <= inv.quantity_on_hand
