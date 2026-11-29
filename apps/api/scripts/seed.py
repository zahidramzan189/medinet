"""DEVELOPMENT SEED DATA — not real pharmacy availability.

    DEV_SEED_PASSWORD='Choose-Your-Own-1' python -m scripts.seed

* Refuses to run when ENVIRONMENT=production.
* All seeded pharmacies have is_sample_data=True and names prefixed "[Sample]"; the UI shows a
  "Sample data" badge on them. Coordinates are approximate city locations, not real businesses.
* Every seeded account uses the password YOU supply in DEV_SEED_PASSWORD (no default exists).
* Generates 120 days of synthetic search/reservation/sale history so the demand model and
  anomaly detector have something to learn from in development.
"""
import os
import random
import sys
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import (
    Ingredient,
    Manufacturer,
    Medicine,
    MedicineBatch,
    MedicineCategory,
    MedicineIngredient,
    Pharmacy,
    PharmacyInventory,
    PharmacyStaff,
    Reservation,
    ReservationEvent,
    ReservationItem,
    Role,
    SearchHistory,
    StockTransaction,
    User,
    UserProfile,
)
from app.models.base import PharmacyStatus, StockReason

random.seed(2026)

CATEGORIES = [
    ("Pain & Fever", "pain-fever"), ("Antibiotics", "antibiotics"), ("Gastrointestinal", "gastro"), ("Respiratory", "respiratory"),
    ("Diabetes", "diabetes"), ("Cardiovascular", "cardio"), ("Allergy", "allergy"), ("Vitamins & Supplements", "vitamins"),
    ("Dermatology", "dermatology"), ("Children's Health", "children"),
]

# brand, generic, strength, form, manufacturer, category slug, ingredients, Rx, ref price (PKR)
MEDICINES = [
    ("Panadol", "Paracetamol", "500mg", "tablet", "GSK Pakistan", "pain-fever", ["Paracetamol"], False, 40),
    ("Panadol Extra", "Paracetamol + Caffeine", "500mg/65mg", "tablet", "GSK Pakistan", "pain-fever", ["Paracetamol", "Caffeine"], False, 55),
    ("Calpol", "Paracetamol", "120mg/5ml", "syrup", "GSK Pakistan", "children", ["Paracetamol"], False, 120),
    ("Febrol", "Paracetamol", "500mg", "tablet", "Highnoon Laboratories", "pain-fever", ["Paracetamol"], False, 30),
    ("Brufen", "Ibuprofen", "400mg", "tablet", "Abbott Laboratories", "pain-fever", ["Ibuprofen"], False, 85),
    ("Disprin", "Aspirin", "300mg", "tablet", "Reckitt Benckiser", "pain-fever", ["Aspirin"], False, 25),
    ("Ponstan", "Mefenamic acid", "250mg", "capsule", "Pfizer Pakistan", "pain-fever", ["Mefenamic acid"], False, 70),
    ("Augmentin", "Amoxicillin + Clavulanic acid", "625mg", "tablet", "GSK Pakistan", "antibiotics", ["Amoxicillin", "Clavulanic acid"], True, 520),
    ("Amoxil", "Amoxicillin", "500mg", "capsule", "GSK Pakistan", "antibiotics", ["Amoxicillin"], True, 210),
    ("Velosef", "Cefradine", "500mg", "capsule", "GSK Pakistan", "antibiotics", ["Cefradine"], True, 330),
    ("Flagyl", "Metronidazole", "400mg", "tablet", "Sanofi Pakistan", "antibiotics", ["Metronidazole"], True, 60),
    ("Ciproxin", "Ciprofloxacin", "500mg", "tablet", "Bayer Pakistan", "antibiotics", ["Ciprofloxacin"], True, 290),
    ("Risek", "Omeprazole", "20mg", "capsule", "Getz Pharma", "gastro", ["Omeprazole"], False, 260),
    ("Motilium", "Domperidone", "10mg", "tablet", "Janssen", "gastro", ["Domperidone"], False, 150),
    ("Gravinate", "Dimenhydrinate", "50mg", "tablet", "Searle Pakistan", "gastro", ["Dimenhydrinate"], False, 45),
    ("ORS Sachet", "Oral rehydration salts", "20.5g", "sachet", "Searle Pakistan", "gastro", ["Oral rehydration salts"], False, 30),
    ("Ventolin", "Salbutamol", "100mcg", "inhaler", "GSK Pakistan", "respiratory", ["Salbutamol"], True, 450),
    ("Hydryllin", "Aminophylline + Diphenhydramine", "120ml", "syrup", "Searle Pakistan", "respiratory", ["Aminophylline", "Diphenhydramine"], False, 140),
    ("Arinac", "Ibuprofen + Pseudoephedrine", "200mg/30mg", "tablet", "Abbott Laboratories", "respiratory", ["Ibuprofen", "Pseudoephedrine"], False, 90),
    ("Glucophage", "Metformin", "500mg", "tablet", "Merck Pakistan", "diabetes", ["Metformin"], True, 180),
    ("Getryl", "Glimepiride", "2mg", "tablet", "Getz Pharma", "diabetes", ["Glimepiride"], True, 240),
    ("Concor", "Bisoprolol", "5mg", "tablet", "Merck Pakistan", "cardio", ["Bisoprolol"], True, 310),
    ("Norvasc", "Amlodipine", "5mg", "tablet", "Pfizer Pakistan", "cardio", ["Amlodipine"], True, 350),
    ("Loprin", "Aspirin", "75mg", "tablet", "Highnoon Laboratories", "cardio", ["Aspirin"], False, 60),
    ("Softin", "Loratadine", "10mg", "tablet", "Getz Pharma", "allergy", ["Loratadine"], False, 120),
    ("Rigix", "Cetirizine", "10mg", "tablet", "Sami Pharmaceuticals", "allergy", ["Cetirizine"], False, 95),
    ("Surbex Z", "Multivitamin + Zinc", "1 tablet", "tablet", "Abbott Laboratories", "vitamins", ["Multivitamin", "Zinc"], False, 380),
    ("CaC-1000 Plus", "Calcium + Vitamin C", "1000mg", "tablet", "Bayer Pakistan", "vitamins", ["Calcium carbonate", "Ascorbic acid"], False, 300),
    ("Polyfax", "Polymyxin B + Bacitracin", "20g", "ointment", "GSK Pakistan", "dermatology", ["Polymyxin B", "Bacitracin"], False, 210),
    ("Betnovate", "Betamethasone", "0.1%", "cream", "GSK Pakistan", "dermatology", ["Betamethasone"], True, 160),
]

CITIES = {
    "Lahore": ("Punjab", 31.5204, 74.3587), "Bahawalpur": ("Punjab", 29.3956, 71.6836),
    "Karachi": ("Sindh", 24.8607, 67.0011), "Islamabad": ("Islamabad Capital Territory", 33.6844, 73.0479),
}
AREAS = {
    "Lahore": ["Gulberg III", "Model Town", "DHA Phase 5", "Johar Town", "Liberty Market"],
    "Bahawalpur": ["Model Town A", "Satellite Town", "Farid Gate", "Baghdad-ul-Jadeed"],
    "Karachi": ["Clifton Block 5", "Gulshan-e-Iqbal", "PECHS", "North Nazimabad"],
    "Islamabad": ["F-7 Markaz", "G-9", "Blue Area", "I-8 Markaz"],
}


def main() -> int:
    if settings.is_production:
        print("Refusing to seed sample data in production.", file=sys.stderr)
        return 2
    pw = os.environ.get("DEV_SEED_PASSWORD")
    if not pw:
        print("Set DEV_SEED_PASSWORD to the password all development accounts should use.", file=sys.stderr)
        return 1
    hashed = hash_password(pw)
    now = datetime.now(UTC)

    with SessionLocal() as db:
        if db.scalar(select(Pharmacy.id).where(Pharmacy.is_sample_data.is_(True))):
            print("Sample data already present; skipping.")
            return 0
        roles = {r.name: r.id for r in db.scalars(select(Role)).all()}

        def user(email, name, role, city=None):
            u = User(email=email, full_name=name, password_hash=hashed, role_id=roles[role], status="active", email_verified=True, profile_completed=True)
            u.profile = UserProfile(city=city)
            db.add(u)
            return u

        cats = {}
        for name, slug in CATEGORIES:
            c = MedicineCategory(name=name, slug=slug, icon=f"/assets/categories/{slug}.svg")
            db.add(c)
            cats[slug] = c
        db.flush()
        mans, ings, meds = {}, {}, []
        for brand, generic, strength, form, man, cat, ingr, rx, price in MEDICINES:
            if man not in mans:
                mans[man] = Manufacturer(name=man, country="Pakistan")
                db.add(mans[man])
                db.flush()
            m = Medicine(brand_name=brand, generic_name=generic, strength=strength, dosage_form=form, manufacturer_id=mans[man].id,
                         category_id=cats[cat].id, requires_prescription=rx, reference_price=price, is_verified=True,
                         image_url=f"/assets/medicines/{form}.svg", image_is_illustrative=True,
                         description=f"{generic} {strength} {form}. Development catalog entry — verify against the DRAP register before production use.")
            for i in ingr:
                if i not in ings:
                    ings[i] = Ingredient(name=i)
                    db.add(ings[i])
                    db.flush()
                m.ingredients.append(MedicineIngredient(ingredient_id=ings[i].id))
            db.add(m)
            meds.append(m)
        db.flush()

        customers = [user(f"customer{i}@dev.medinet.local", n, "customer", c) for i, (n, c) in enumerate(
            [("Ayesha Khan", "Lahore"), ("Bilal Ahmed", "Bahawalpur"), ("Sana Malik", "Karachi"), ("Usman Tariq", "Islamabad"), ("Hira Javed", "Lahore")], 1)]
        user("courier1@dev.medinet.local", "Imran Courier", "delivery", "Lahore")
        user("analyst1@dev.medinet.local", "Nadia Analyst", "analyst")
        db.flush()

        pharmacies, n = [], 0
        for city, (prov, lat, lng) in CITIES.items():
            for area in AREAS[city]:
                n += 1
                owner = user(f"pharmacy{n}@dev.medinet.local", f"Pharmacist {n}", "pharmacist", city)
                db.flush()
                st = PharmacyStatus.APPROVED if n % 7 else PharmacyStatus.PENDING
                p = Pharmacy(owner_id=owner.id, name=f"[Sample] {area} Pharmacy", license_number=f"DEV-DSL-{n:04d}", pharmacist_in_charge=owner.full_name,
                             pharmacist_registration_no=f"DEV-PCP-{n:05d}", phone=f"+92 300 000{n:04d}", address_line=f"Shop {n}, {area}", city=city, province=prov,
                             latitude=lat + random.uniform(-0.04, 0.04), longitude=lng + random.uniform(-0.04, 0.04), opening_hours="09:00–23:00",
                             is_24_hours=(n % 5 == 0), offers_delivery=(n % 3 == 0), status=st, is_sample_data=True,
                             verified_at=now if st == PharmacyStatus.APPROVED else None, image_url=f"/assets/pharmacy/storefront-{(n % 3) + 1}.svg")
                db.add(p)
                db.flush()
                db.add(PharmacyStaff(pharmacy_id=p.id, user_id=owner.id, staff_role="owner"))
                pharmacies.append((p, owner))

        invs = []
        for p, owner in pharmacies:
            for m in random.sample(meds, k=random.randint(14, 24)):
                price = round(float(m.reference_price) * random.uniform(0.9, 1.12), 0)
                inv = PharmacyInventory(pharmacy_id=p.id, medicine_id=m.id, price=price, low_stock_threshold=10)
                db.add(inv)
                db.flush()
                total = 0
                for b in range(random.randint(1, 3)):
                    qty = random.choice([0, 5, 12, 25, 40, 80, 120]) if b == 0 else random.randint(10, 60)
                    exp = date.today() + timedelta(days=random.choice([20, 45, 120, 300, 540]))
                    db.add(MedicineBatch(inventory_id=inv.id, batch_number=f"DEV{p.id:03d}{m.id:03d}{b}", manufacture_date=exp - timedelta(days=720),
                                         expiry_date=exp, quantity=qty, cost_price=round(price * 0.8, 2), supplier="Development distributor"))
                    total += qty
                inv.quantity_on_hand = total
                db.add(StockTransaction(user_id=owner.id, pharmacy_id=p.id, medicine_id=m.id, inventory_id=inv.id, previous_quantity=0,
                                        new_quantity=total, change=total, reason=StockReason.INITIAL, note="Development seed",
                                        created_at=now - timedelta(days=120)))
                invs.append((inv, p, owner))
        db.flush()

        # 120 days of synthetic history for ML development
        popular = meds[:12]
        for d in range(120, 0, -1):
            day = now - timedelta(days=d)
            seasonal = 1.4 if day.month in (12, 1, 2) else 1.0
            for city in CITIES:
                for m in popular:
                    for _ in range(int(random.gauss(4 * seasonal, 1.5)) if m.category_id in (cats["pain-fever"].id, cats["respiratory"].id) else random.randint(0, 3)):
                        db.add(SearchHistory(user_id=random.choice(customers).id, query=m.brand_name.lower(), normalized_query=m.brand_name.lower(),
                                             matched_medicine_id=m.id, results_count=random.randint(1, 6), city=city,
                                             created_at=day + timedelta(minutes=random.randint(0, 1400))))
            for inv, p, owner in random.sample(invs, k=8):
                q = random.randint(1, 4)
                db.add(StockTransaction(user_id=owner.id, pharmacy_id=p.id, medicine_id=inv.medicine_id, inventory_id=inv.id,
                                        previous_quantity=q + 50, new_quantity=50, change=-q, reason=StockReason.SALE, note="Development seed",
                                        created_at=day + timedelta(hours=random.randint(9, 22))))

        # A few reservations in various states (only from approved pharmacies, held stock consistent)
        approved = [(i, p) for i, p, _ in invs if p.status == PharmacyStatus.APPROVED and i.quantity_on_hand >= 5]
        for k, (inv, p) in enumerate(random.sample(approved, 6)):
            c = customers[k % len(customers)]
            status = ["pending", "confirmed", "ready_for_collection", "collected", "cancelled", "pending"][k]
            r = Reservation(code=f"MN-DEV{k:04d}", customer_id=c.id, pharmacy_id=p.id, status=status, total_amount=float(inv.price) * 2,
                            expires_at=now + timedelta(hours=24), customer_note="Development sample reservation")
            r.items.append(ReservationItem(inventory_id=inv.id, medicine_id=inv.medicine_id, quantity=2, unit_price=inv.price, medicine_name="Sample item"))
            db.add(r)
            db.flush()
            db.add(ReservationEvent(reservation_id=r.id, from_status=None, to_status=status, note="Seeded", created_at=now))
            if status in ("confirmed", "ready_for_collection"):
                inv.reserved_quantity += 2
        db.commit()
        print(f"Seeded {len(meds)} medicines, {len(pharmacies)} sample pharmacies, {len(invs)} inventory rows.")
        print("Accounts: customer1..5@, pharmacy1..N@, courier1@, analyst1@ — all @dev.medinet.local, password = DEV_SEED_PASSWORD.")
        print("Create the admin separately: python -m scripts.create_admin --email ... --name ...")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
