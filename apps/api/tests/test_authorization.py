import pytest

API = "/api/v1"


@pytest.mark.parametrize("path", ["/admin/dashboard", "/admin/users", "/admin/audit-logs", "/ai/anomalies"])
def test_customer_cannot_access_admin(client, make_user, login, path):
    h = login(make_user("customer"))
    assert client.get(API + path, headers=h).status_code == 403


def test_unauthenticated_gets_401(client):
    assert client.get(f"{API}/inventory").status_code == 401
    assert client.get(f"{API}/reservations/mine").status_code == 401


def test_customer_cannot_manage_inventory(client, make_user, login, world):
    h = login(make_user("customer"))
    assert client.get(f"{API}/inventory", headers=h).status_code == 403
    assert client.post(f"{API}/inventory/{world['inv_panadol'].id}/adjust", headers=h,
                       json={"batch_id": 1, "change": 5, "reason": "purchase_received"}).status_code == 403


def test_pharmacist_cannot_touch_other_pharmacy(client, db, make_user, login, world):
    from app.models import Pharmacy, PharmacyStaff
    other = make_user("pharmacist")
    p2 = Pharmacy(owner_id=other.id, name="Other", license_number="LIC-2", pharmacist_in_charge="O", pharmacist_registration_no="R-2",
                  phone="+92 300 7654321", address_line="X", city="Lahore", province="Punjab", latitude=31.5, longitude=74.3, status="approved")
    db.add(p2)
    db.flush()
    db.add(PharmacyStaff(pharmacy_id=p2.id, user_id=other.id, staff_role="owner"))
    db.commit()
    h = login(other)
    assert client.get(f"{API}/inventory/{world['inv_panadol'].id}", headers=h).status_code == 404
    assert client.patch(f"{API}/inventory/{world['inv_panadol'].id}", headers=h, json={"price": 1}).status_code == 404


def test_analyst_can_read_analytics_but_not_admin(client, make_user, login):
    h = login(make_user("analyst"))
    assert client.get(f"{API}/analytics/demand-trends", headers=h).status_code == 200
    assert client.get(f"{API}/admin/users", headers=h).status_code == 403


def test_courier_sees_only_own_deliveries(client, make_user, login):
    h = login(make_user("delivery"))
    assert client.get(f"{API}/deliveries/mine", headers=h).status_code == 200
    assert client.get(f"{API}/inventory", headers=h).status_code == 403
