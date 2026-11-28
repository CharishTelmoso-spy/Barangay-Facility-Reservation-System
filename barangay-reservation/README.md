# Barangay Facility Reservation System
IT104 Advanced Database Systems · React + Tailwind CSS · Node.js + Express · SQLite

## Run it
Requires **Node.js 22.13 or newer** (SQLite is built into Node, so there is no database server to install).

```bash
npm install
npm start          # http://localhost:3000  (creates and seeds data/barangay.db)
npm test           # API tests for the business rules
npm run build      # only after editing files in client/
npm run reset-db   # stop the server first, then run this and start again
```

## First login (empty system)
Email `admin@barangay.ph`, password `ChangeMe123`. Use **Change password** right away.
Then add facilities and equipment, add Staff under **Residents & Users**, and let residents register.

## Sample data (for demonstrations)
Stop the server, then:
```bash
npm run sample-data   # ERASES the database and loads demo records
npm start
```
`npm run reset-db` ERASES everything and returns to the empty system.

| Role | Email (password `demo123`) | Note |
|---|---|---|
| Resident | juan@demo.ph | verified |
| Staff | maria@demo.ph | |
| Admin | admin@demo.ph | |
| Resident | ana@demo.ph | residency awaiting review |
| Resident | pedro@demo.ph | no document yet |

Settings (environment variables): `PORT`, `AUTH_SECRET` (random per start if unset), `EXPIRY_INTERVAL_MS` (default 60000),
`DEMO_MODE=true|false` (default: on only when sample accounts exist), `DB_PATH`, `UPLOAD_DIR`.

## 5-minute defense script (needs sample data)
1. **Resident:** reserve the Function Hall. Point out the 20% discount, deposit and payment deadline.
2. Try the same slot again to show **schedule conflict detection**.
3. **Admin > Reservations:** *Record payment* with `OR-2026-4412`. Status becomes Confirmed.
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
| 3 | Cash + unique OR number confirms | `recordPayment()` | `UNIQUE(or_number)`, `CHECK` on paid rows |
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
- Full DDL: `database/schema.sql`. Sample JOIN, CTE and window queries: `database/queries.sql`.
- `reservation_equipment` resolves the many-to-many between reservations and equipment.
- Totals and refundable amounts are derived in a view, not stored.
- Prices (`hourly_rate`, `discount_rate`, `deposit_amount`, `unit_price`, `subtotal`) are historical snapshots,
  so editing a rate does not change old bookings. `subtotal` is deliberate controlled redundancy, guarded by a `CHECK`.
- **Columns added to the 7-table specification:** `reservations.hourly_rate, discount_rate, deposit_amount, cancel_reason`;
  `reservation_equipment.returned_quantity, returned_at`; `inspections.refunded_at`.

## Assumptions (change if your instructor's spec differs)
- Open 06:00–22:00, half-hour steps, minimum 1 hour, book 4 to 365 days ahead (so payment is due before the event).
- Equipment is a flat fee per unit per booking; the discount does not apply to it.
- Discount and prices are fixed when the booking is made. Rescheduling keeps them and the original deadline.
- `amount_paid` is rental fees only; the deposit is in `security_deposit_amount`.
- Penalties above the deposit are shown as "Collect separately"; collecting them is not recorded.
- Missing items do not reduce stock automatically; the Admin edits the quantity.
- Confirmed (paid) bookings cannot be cancelled; paid-booking refunds are out of scope.
- Reports include paid bookings by event date; retained penalties count once the refund is processed.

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
