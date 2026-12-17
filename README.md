# Barangay Facility Reservation System
IT104 Advanced Database Systems · React + Tailwind CSS · Node.js + Express · MongoDB Atlas

## Set up MongoDB Atlas
1. Create an Atlas cluster and database user, then allow your computer's IP under **Network Access**.
2. Copy `.env.example` to `.env` and set `MONGODB_URI` to the connection string shown by Atlas. Set a long, private `AUTH_SECRET` too. Never commit or share `.env`.
3. Install dependencies and migrate the current local SQLite records:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm install
npm run migrate:atlas
npm start          # http://localhost:3000
npm run build      # after editing files in client/
```

The migration reads `data/barangay.db` (or `SQLITE_PATH`) and imports its records into an **empty** Atlas database. Stop the app before migrating. It refuses to overwrite a non-empty Atlas database. Keep a backup of the SQLite file until you verify the imported records. Uploaded residency proofs stay in the local `uploads/` folder and must be copied with the app.

To start with a new, empty Atlas database instead, skip `npm run migrate:atlas`. The app creates its first Admin account on startup.

## First login (empty system)
Email `admin@barangay.ph`, password `ChangeMe123`. Use **Change password** right away.
Then add facilities and equipment, add Staff under **Residents & Users**, and let residents register.

## Sample data (for demonstrations)
Use only with an empty Atlas database:
```bash
npm run sample-data   # loads demo records without deleting existing data
```

| Role | Email (password `demo123`) | Note |
|---|---|---|
| Resident | juan@demo.ph | verified |
| Staff | maria@demo.ph | |
| Admin | admin@demo.ph | |
| Resident | ana@demo.ph | residency awaiting review |
| Resident | pedro@demo.ph | no document yet |

Settings (environment variables): `PORT`, `AUTH_SECRET`, `EXPIRY_INTERVAL_MS` (default 60000),
`DEMO_MODE=true|false` (default: on only when sample accounts exist), `MONGODB_URI`, `MONGODB_DB`,
`UPLOAD_DIR`, `UPLOAD_STORAGE=local|atlas`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`.
`npm test` runs Atlas API integration tests when `MONGODB_TEST_URI` points to a dedicated test cluster. The test database name must start with `barangay_test_`; tests drop that database when finished.

## Deploy publicly with GitHub and Render

The app is a Node/Express server, so GitHub Pages cannot host the full site. This repository includes a Render Blueprint (`render.yaml`) to deploy the server while serving the built React app from the same origin.

1. Keep `.env`, `atlas-credentials.env`, `data/`, and `uploads/` out of Git. The ignore rules exclude these local secrets and files.
2. In Atlas, create a **new empty production database** and a database user with read/write access to that database. Do not connect a public deployment to the existing demo database without reviewing its users and changing demo credentials.
3. In Render, choose **New → Blueprint**, connect this public repository, and apply `render.yaml`.
4. In Render's service environment, provide `MONGODB_URI` for the Atlas cluster and a unique `INITIAL_ADMIN_PASSWORD` of at least 12 characters. The Blueprint uses the new database name `barangay_reservation_production` and generates `AUTH_SECRET`. Keep all credentials in Render environment settings, never in GitHub.
5. Allow Render's outbound IP addresses in Atlas Network Access, then wait for the Render health check at `/api/config` to pass. The initial Admin email is `admin@barangay.ph`; use the password set in Render.

Production mode disables demo login shortcuts, requires a stable `AUTH_SECRET`, and refuses to create the initial Admin without the configured secure password. Residency proofs are stored in Atlas GridFS (`UPLOAD_STORAGE=atlas`), so they survive Render restarts without a persistent Render disk. The new production database starts empty; local SQLite records, demo users, and local uploaded files are not deployed.

## 5-minute defense script (needs sample data)
1. **Resident:** reserve the Function Hall. Point out the 20% discount, deposit and payment deadline.
2. Try the same slot again to show **schedule conflict detection**.
3. **Admin > Reservations:** *Record payment* with the receipt number, e.g. `No. 2026-0001`. Status becomes Confirmed.
4. On another pending booking click *Make overdue (demo)*, then **Check Expired Bookings**.
   (The automatic check runs every minute and may cancel it first.)
5. **Staff > Returns & Inspections:** on RES-0004 log returns with one item short, then submit a penalty.
6. **Admin > Deposit Refunds:** record the refund. Then open **Reports** and export CSV.
7. **Admin > Residents & Users:** approve Ana Reyes.

## Business rules and where they are enforced
| # | Rule | Application | Database |
|---|---|---|---|
| 1 | No overlapping bookings (`start < other_end AND end > other_start`) | `server/rules.js` inside `BEGIN IMMEDIATE` | triggers `trg_no_overlap_insert/update` |
| 2 | Deadline = booking date + 3 days, 17:00; auto-cancel | `time.js`, `expireOverdue()` at startup, every minute, before booking and payment, and by button | index `idx_res_deadline` |
| 3 | Cash + unique `No. YYYY-####` official receipt number confirms | `recordPayment()` | `UNIQUE(or_number)`, `CHECK` on paid rows |
| 4 | Refundable = deposit − penalty (minimum 0) | `submitInspection()`, `processRefund()` | view `v_reservation_summary` |
| 5 | 20% off facility rate for verified residents | `createReservation()` (server side) | `CHECK` on `discount_rate` and verification flag |

## ERD
```mermaid
erDiagram
  users ||--o{ reservations : makes
  facilities ||--o{ reservations : "is booked in"
  reservations ||--o{ reservation_equipment : includes
  equipment ||--o{ reservation_equipment : "is rented as"
  reservations ||--o| payments : "paid by"
  reservations ||--o| inspections : "inspected in"
  users ||--o{ inspections : performs
```

## Database notes (for the paper)
- MongoDB collections mirror the original entities: `users`, `facilities`, `equipment`, `reservations`,
  `reservation_equipment`, `payments` and `inspections`. Numeric IDs and references are preserved by the migration.
- Indexes are created at startup in `server/db.js`; multi-document writes use Atlas transactions.
- Totals and refundable amounts are derived by `server/rules.js`, not stored.
- Prices (`hourly_rate`, `discount_rate`, `deposit_amount`, `unit_price`, `subtotal`) are historical snapshots,
  so editing a rate does not change old bookings. `subtotal` is deliberate controlled redundancy.
- The SQL schema and query files remain as the source SQLite format for the one-time Atlas migration.
- **Fields added to the 7-collection specification:** `reservations.hourly_rate, discount_rate, deposit_amount, cancel_reason`;
  `reservation_equipment.returned_quantity, returned_at`; `inspections.refunded_at`.

## Assumptions (change if your instructor's spec differs)
- Open 05:00–22:00, half-hour steps; resident start times are 05:00–21:00 and end times are 06:00–22:00, with a minimum 1-hour booking. Book 4 to 365 days ahead (so payment is due before the event).
- Equipment is a flat fee per unit per booking; the discount does not apply to it.
- Discount and prices are fixed when the booking is made. Rescheduling keeps them and the original deadline.
- `amount_paid` is rental fees only; the deposit is in `security_deposit_amount`.
- Penalties above the deposit are shown as "Collect separately"; collecting them is not recorded.
- Missing items do not reduce stock automatically; the Admin edits the quantity.
- Confirmed (paid) bookings cannot be cancelled; paid-booking refunds are out of scope.
- Reports include paid bookings by event date; retained penalties count once the refund is processed.
- Payments are manual only: residents pay at the Barangay Hall; an Admin records the payment with the official `No. YYYY-####` receipt number and cash received.

## API
| Method and path | Role |
|---|---|
| POST `/api/auth/login`, `/api/auth/register` | public |
| GET `/api/me`; POST `/api/me/residency` | any; Resident |
| GET `/api/facilities`, `/api/equipment`, `/api/availability` | any |
| POST, PUT, DELETE `/api/facilities`, `/api/equipment` | Admin |
| GET `/api/reservations[/:id]` | any (Residents see their own) |
| POST, PUT `/api/reservations` | Resident |
| POST `/api/reservations/:id/cancel` | Resident, Admin |
| DELETE `/api/reservations/:id` (cancelled only) | Admin |
| POST `/api/reservations/:id/payment`, `/api/admin/expire`, `/api/inspections/:id/refund` | Admin |
| GET `/api/schedule` | Staff, Admin |
| POST `/api/reservations/:id/returns`, `/api/inspections` | Staff |
| GET, POST, DELETE `/api/users`; PUT `/api/users/:id/verification`; GET `/api/reports` | Admin |
| GET `/api/users/:id/residency` | owner, Admin |

This is a class project: before real use, add HTTPS, login rate limiting and change the demo passwords.
