# MediNet REST API — endpoint reference

Generated from `apps/api/app/api/v1/*.py`. Interactive OpenAPI docs: `http://localhost:8000/docs` (Swagger) and `/redoc`; schema at `/api/v1/openapi.json`.

Authentication: `Authorization: Bearer <access_token>` (15 min). Refresh via `POST /api/v1/auth/refresh` with the httpOnly `medinet_refresh` cookie (rotated on every use; reuse revokes the session family).

Errors: JSON `{"detail": str}`; validation errors return 422 with `errors: [{field, message}]`. Lists are paginated: `?page=&page_size=` → `{items,total,page,page_size}`.


## /admin

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/admin/dashboard` | admin | dashboard |
| GET | `/api/v1/admin/users` | admin | users |
| POST | `/api/v1/admin/users/{user_id}/status` | admin | set user status |
| POST | `/api/v1/admin/users/{user_id}/verify-email` | admin | Support action: mark an email verified after confirming identity out-of-band. Audited. |
| POST | `/api/v1/admin/users/staff` | admin | create staff account |
| GET | `/api/v1/admin/pharmacies` | admin | pharmacies |
| GET | `/api/v1/admin/pharmacies/{pharmacy_id}` | admin | pharmacy detail |
| POST | `/api/v1/admin/pharmacies/{pharmacy_id}/decision` | admin | decide |
| POST | `/api/v1/admin/documents/{doc_id}/review` | admin | review document |
| GET | `/api/v1/admin/medicines` | admin | admin medicines |
| POST | `/api/v1/admin/medicines` | admin | create medicine |
| PUT | `/api/v1/admin/medicines/{medicine_id}` | admin | update medicine |
| DELETE | `/api/v1/admin/medicines/{medicine_id}` | admin | delete medicine |
| POST | `/api/v1/admin/categories` | admin | create category |
| PUT | `/api/v1/admin/categories/{cat_id}` | admin | update category |
| DELETE | `/api/v1/admin/categories/{cat_id}` | admin | delete category |
| GET | `/api/v1/admin/inventory` | admin | inventory monitor |
| GET | `/api/v1/admin/reservations` | admin | reservations monitor |
| GET | `/api/v1/admin/reservations/summary` | admin | reservations summary |
| GET | `/api/v1/admin/complaints` | admin | complaints |
| PATCH | `/api/v1/admin/complaints/{complaint_id}` | admin | update complaint |
| POST | `/api/v1/admin/notifications/broadcast` | admin | broadcast |
| GET | `/api/v1/admin/audit-logs` | admin | audit logs |
| GET | `/api/v1/admin/settings` | admin | get settings |
| PUT | `/api/v1/admin/settings` | admin | put settings |

## /ai

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/v1/ai/chat` | public (user optional) | chat |
| GET | `/api/v1/ai/models` | admin, analyst | models |
| POST | `/api/v1/ai/models/demand/train` | admin | train demand |
| GET | `/api/v1/ai/predictions` | admin, analyst | predictions |
| GET | `/api/v1/ai/anomalies` | admin | anomalies |
| POST | `/api/v1/ai/anomalies/scan` | admin | scan |
| POST | `/api/v1/ai/anomalies/{flag_id}/review` | admin | review |
| GET | `/api/v1/ai/anomalies/pharmacy-names` | admin | pharmacy names |

## /analytics

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/analytics/demand-trends` | admin, analyst | demand trends |
| GET | `/api/v1/analytics/top-medicines` | admin, analyst | top medicines |
| GET | `/api/v1/analytics/regional-availability` | admin, analyst | regional availability |
| GET | `/api/v1/analytics/shortages` | admin, analyst | Medicines people search for that few approved pharmacies have in stock. Ratio of demand to supply. |
| GET | `/api/v1/analytics/shortage-trend` | admin, analyst | shortage trend |
| GET | `/api/v1/analytics/pharmacy` | pharmacist | pharmacy analytics |

## /auth

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/v1/auth/register/customer` | customer | register customer |
| POST | `/api/v1/auth/register/pharmacy` | public | register pharmacy |
| POST | `/api/v1/auth/login` | public | login |
| POST | `/api/v1/auth/refresh` | public | refresh |
| POST | `/api/v1/auth/logout` | public | logout |
| GET | `/api/v1/auth/me` | any signed-in user | me |
| PATCH | `/api/v1/auth/me` | any signed-in user | update me |
| POST | `/api/v1/auth/verify-email` | public | verify email |
| POST | `/api/v1/auth/resend-verification` | any signed-in user | resend verification |
| POST | `/api/v1/auth/forgot-password` | public | forgot password |
| POST | `/api/v1/auth/reset-password` | public | reset password |
| POST | `/api/v1/auth/change-password` | any signed-in user | change password |

## /deliveries

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/deliveries/couriers` | admin, pharmacist | couriers |
| POST | `/api/v1/deliveries` | admin, pharmacist | assign |
| GET | `/api/v1/deliveries/mine` | delivery | mine |
| GET | `/api/v1/deliveries/mine/stats` | delivery | stats |
| GET | `/api/v1/deliveries/{delivery_id}` | any signed-in user | get one |
| POST | `/api/v1/deliveries/{delivery_id}/status` | delivery | update status |

## /inventory

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/inventory` | pharmacist | list inventory |
| POST | `/api/v1/inventory` | pharmacist | create item |
| GET | `/api/v1/inventory/alerts` | pharmacist | alerts |
| GET | `/api/v1/inventory/transactions` | pharmacist | transactions |
| GET | `/api/v1/inventory/{inventory_id}` | pharmacist | get item |
| PATCH | `/api/v1/inventory/{inventory_id}` | pharmacist | update item |
| POST | `/api/v1/inventory/{inventory_id}/batches` | pharmacist | add batch |
| POST | `/api/v1/inventory/{inventory_id}/adjust` | pharmacist | adjust |

## /medicines

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/medicines` | public | list medicines |
| GET | `/api/v1/medicines/categories` | public | categories |
| GET | `/api/v1/medicines/manufacturers` | public | manufacturers |
| GET | `/api/v1/medicines/dosage-forms` | public | dosage forms |
| GET | `/api/v1/medicines/{medicine_id}` | public | get medicine |
| GET | `/api/v1/medicines/{medicine_id}/availability` | public | Price comparison / availability across approved pharmacies — real inventory only. |
| GET | `/api/v1/medicines/{medicine_id}/alternatives` | public | alternatives |

## /notifications

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/notifications` | any signed-in user | list notifications |
| GET | `/api/v1/notifications/unread-count` | any signed-in user | unread count |
| POST | `/api/v1/notifications/{notification_id}/read` | any signed-in user | mark read |
| POST | `/api/v1/notifications/read-all` | any signed-in user | mark all |

## /pharmacies

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/pharmacies` | public | list pharmacies |
| GET | `/api/v1/pharmacies/featured` | public | featured |
| GET | `/api/v1/pharmacies/{pharmacy_id}` | public | get pharmacy |
| GET | `/api/v1/pharmacies/{pharmacy_id}/inventory` | public | public inventory |
| GET | `/api/v1/pharmacies/{pharmacy_id}/reviews` | pharmacist | reviews |
| GET | `/api/v1/pharmacies/me/profile` | pharmacist | my pharmacy |
| PATCH | `/api/v1/pharmacies/me/profile` | pharmacist | update my pharmacy |
| GET | `/api/v1/pharmacies/me/documents` | pharmacist | my documents |
| POST | `/api/v1/pharmacies/me/documents` | pharmacist | upload document |
| GET | `/api/v1/pharmacies/documents/{doc_id}/file` | any signed-in user | download document |
| GET | `/api/v1/pharmacies/me/dashboard` | pharmacist | dashboard |
| GET | `/api/v1/pharmacies/me/staff` | pharmacist | list staff |
| POST | `/api/v1/pharmacies/me/staff` | pharmacist | add staff |
| DELETE | `/api/v1/pharmacies/me/staff/{staff_id}` | pharmacist | remove staff |

## /reservations

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/v1/reservations` | customer | create |
| GET | `/api/v1/reservations/mine` | customer | mine |
| GET | `/api/v1/reservations/pharmacy` | pharmacist | pharmacy queue |
| GET | `/api/v1/reservations/{reservation_id}` | any signed-in user | get one |
| POST | `/api/v1/reservations/{reservation_id}/actions` | any signed-in user | act |
| POST | `/api/v1/reservations/{reservation_id}/prescription` | customer | upload prescription |
| GET | `/api/v1/reservations/{reservation_id}/prescription` | any signed-in user | get prescription |

## /search

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/search` | public (user optional) | search |
| GET | `/api/v1/search/suggest` | public | suggest |
| GET | `/api/v1/search/popular` | public | popular |
| GET | `/api/v1/search/stats` | public | Live platform counts for the landing page (never hardcoded). |
| GET | `/api/v1/search/testimonials` | public | Real customer reviews (4-5 stars, with a comment). Empty until customers leave reviews. |

## /users

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/users/me/dashboard` | customer | dashboard |
| GET | `/api/v1/users/me/favorites` | customer | favorites |
| POST | `/api/v1/users/me/favorites` | customer | add favorite |
| DELETE | `/api/v1/users/me/favorites` | customer | remove favorite |
| GET | `/api/v1/users/me/search-history` | customer | search history |
| DELETE | `/api/v1/users/me/search-history` | customer | clear history |
| POST | `/api/v1/users/me/complaints` | any signed-in user | create complaint |
| GET | `/api/v1/users/me/complaints` | any signed-in user | my complaints |
| POST | `/api/v1/users/me/reviews` | customer | review |
| DELETE | `/api/v1/users/me` | any signed-in user | deactivate |
| POST | `/api/v1/users/contact` | public | Public contact form: rate-limited, forwarded to the support inbox and recorded in the audit log. |
