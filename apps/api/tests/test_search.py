API = "/api/v1"


def test_search_brand_with_strength(client, world):
    r = client.get(f"{API}/search", params={"q": "Panadol 500mg", "lat": 31.52, "lng": 74.35}).json()
    top = r["results"][0]
    assert top["medicine"]["brand_name"] == "Panadol"
    offer = top["offers"][0]
    assert offer["pharmacy"]["name"] == "Test Pharmacy" and offer["price"] == 40 and offer["available_quantity"] == 10
    assert offer["distance_km"] is not None and offer["pharmacy"]["status"] == "approved"


def test_search_typo_and_generic(client, world):
    assert client.get(f"{API}/search", params={"q": "panadool"}).json()["results"][0]["medicine"]["id"] == world["panadol"].id
    ids = [x["medicine"]["id"] for x in client.get(f"{API}/search", params={"q": "acetaminophen"}).json()["results"]]
    assert world["panadol"].id in ids


def test_unapproved_pharmacy_inventory_hidden(client, db, world):
    world["pharmacy"].status = "suspended"
    db.add(world["pharmacy"])
    db.commit()
    r = client.get(f"{API}/search", params={"q": "panadol"}).json()
    assert all(len(x["offers"]) == 0 for x in r["results"])


def test_search_is_logged(client, db, world):
    from sqlalchemy import func, select

    from app.models import SearchHistory
    client.get(f"{API}/search", params={"q": "amoxil"})
    assert db.scalar(select(func.count(SearchHistory.id))) == 1


def test_price_filter_and_sort(client, world):
    r = client.get(f"{API}/search", params={"q": "panadol", "max_price": 10}).json()
    assert all(not x["offers"] for x in r["results"])


def test_alternatives_endpoint_requires_pharmacist_note(client, world):
    r = client.get(f"{API}/medicines/{world['panadol'].id}/alternatives").json()
    assert "pharmacist" in r["disclaimer"].lower()


def test_sample_pharmacies_hidden_from_customers(client, db, world):
    world["pharmacy"].is_sample_data = True
    db.add(world["pharmacy"])
    db.commit()
    r = client.get(f"{API}/search", params={"q": "panadol"}).json()
    assert all(len(x["offers"]) == 0 for x in r["results"])
    assert all(p["id"] != world["pharmacy"].id for p in client.get(f"{API}/pharmacies").json())
    assert client.get(f"{API}/pharmacies/{world['pharmacy'].id}").status_code == 404


def test_repeated_search_logged_once_per_user(client, db, world, make_user, login):
    from sqlalchemy import func, select

    from app.models import SearchHistory
    u = make_user()
    h = login(u)
    for _ in range(3):
        client.get(f"{API}/search", params={"q": "panadol"}, headers=h)
    assert db.scalar(select(func.count(SearchHistory.id)).where(SearchHistory.user_id == u.id)) == 1
