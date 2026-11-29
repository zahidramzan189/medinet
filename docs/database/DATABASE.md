# Database design

PostgreSQL 16, managed by SQLAlchemy 2 models (`apps/api/app/models`) and Alembic (`apps/api/alembic`).

![ER diagram](er-diagram.png)

Source: [`er-diagram.mmd`](er-diagram.mmd) (Mermaid). Vector version: [`er-diagram.svg`](er-diagram.svg).

## Tables

| Table | Model file | CHECK | UNIQUE | FKs | Indexes |
|---|---|---|---|---|---|
| `pharmacy_inventory` | inventory.py | 4 | 1 | 2 | 3 |
| `medicine_batches` | inventory.py | 2 | 1 | 1 | 2 |
| `stock_transactions` | inventory.py | 2 | 0 | 6 | 4 |
| `manufacturers` | medicine.py | 0 | 1 | 0 | 0 |
| `medicine_categories` | medicine.py | 0 | 2 | 1 | 0 |
| `ingredients` | medicine.py | 0 | 1 | 0 | 0 |
| `medicines` | medicine.py | 1 | 1 | 2 | 5 |
| `medicine_ingredients` | medicine.py | 0 | 1 | 2 | 2 |
| `notifications` | misc.py | 0 | 0 | 1 | 1 |
| `favorites` | misc.py | 1 | 2 | 3 | 1 |
| `reviews` | misc.py | 1 | 1 | 3 | 2 |
| `complaints` | misc.py | 2 | 0 | 4 | 2 |
| `search_history` | misc.py | 0 | 0 | 2 | 4 |
| `delivery_assignments` | misc.py | 1 | 1 | 3 | 2 |
| `audit_logs` | misc.py | 0 | 0 | 1 | 3 |
| `demand_predictions` | misc.py | 0 | 1 | 1 | 2 |
| `ml_model_metadata` | misc.py | 0 | 1 | 0 | 0 |
| `anomaly_flags` | misc.py | 1 | 0 | 4 | 2 |
| `system_settings` | misc.py | 0 | 0 | 1 | 0 |
| `pharmacies` | pharmacy.py | 2 | 1 | 2 | 4 |
| `pharmacy_documents` | pharmacy.py | 2 | 0 | 1 | 1 |
| `pharmacy_staff` | pharmacy.py | 1 | 1 | 2 | 2 |
| `reservations` | reservation.py | 2 | 1 | 4 | 3 |
| `reservation_items` | reservation.py | 2 | 0 | 3 | 3 |
| `reservation_events` | reservation.py | 0 | 0 | 2 | 1 |
| `roles` | user.py | 1 | 1 | 0 | 0 |
| `users` | user.py | 1 | 2 | 1 | 2 |
| `user_profiles` | user.py | 0 | 1 | 1 | 1 |
| `refresh_tokens` | user.py | 0 | 1 | 1 | 2 |
| `one_time_tokens` | user.py | 1 | 1 | 1 | 1 |

All requested tables exist. The names differ slightly in two places: `ingredients` plus the join table `medicine_ingredients`, and the extras `refresh_tokens`, `one_time_tokens`, `reservation_events`, `anomaly_flags` and `system_settings`.

## Design rules
* **Normalisation.** Medicines are a central, admin-verified catalog. Pharmacies hold `pharmacy_inventory` rows (one per pharmacy and medicine), and quantities live in `medicine_batches` with expiry dates.
* **Integrity in the database.** Quantities can't go negative, reserved can't exceed on-hand, price must be positive, batch manufacture date must come before expiry, and enum-like columns (status, reason, role, dosage form) are restricted by `CHECK`. A favorite targets exactly one thing (medicine XOR pharmacy), and ratings are 1–5.
* **Uniqueness.** Unique on user email and phone, pharmacy licence number, medicine identity (brand + strength + form + manufacturer), inventory (pharmacy + medicine), batch number per inventory, one review per reservation, and one delivery per reservation.
* **Ledger.** `stock_transactions` is append-only, with `previous_quantity`, `new_quantity`, `change`, `reason`, user, batch and reservation.
* **Soft deletion.** `users`, `pharmacies` and `medicines` have `deleted_at`, so history (reservations, ledger) stays intact.
* **Timestamps.** `created_at` and `updated_at` are server-defaulted, timezone-aware (`timestamptz`).
* **Transactions.** Each API request runs in one session; services commit once per business operation. Stock holds use `SELECT … FOR UPDATE` in ascending-id order.
* **Hot-path indexes.** (medicine_id, is_published) for search; (pharmacy_id, status) and (customer_id, status) for reservation queues; expires_at for the expiry job; (user_id, read_at) for unread notifications; created_at on search history and the ledger for analytics; expiry_date on batches.

## Migrations
```bash
alembic upgrade head                       # apply
alembic revision --autogenerate -m "..."   # new change (review the generated file!)
alembic downgrade -1                       # roll back one
```
`0001_baseline` builds the schema from model metadata and seeds the five roles. Before the first production deploy, freeze it into explicit DDL (see DEPLOYMENT.md).
