-- Barangay Facility Reservation System (SQLite)
-- 7 relational tables, constraints, indexes, triggers and views.
-- Columns marked [ext] extend the base specification (see README).
-- Timestamps are Philippine time (UTC+8) as 'YYYY-MM-DD HH:MM:SS'.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  user_id              INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name           TEXT NOT NULL CHECK (length(trim(first_name)) > 0),
  last_name            TEXT NOT NULL CHECK (length(trim(last_name)) > 0),
  email                TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash        TEXT NOT NULL,
  role                 TEXT NOT NULL CHECK (role IN ('Resident','Staff','Admin')),
  is_verified_resident BOOLEAN NOT NULL DEFAULT 0 CHECK (is_verified_resident IN (0,1)),
  residency_doc_url    TEXT,
  verification_status  TEXT NOT NULL DEFAULT 'Pending'
                       CHECK (verification_status IN ('Pending','Verified','Rejected')),
  created_at           TEXT NOT NULL DEFAULT (datetime('now','+8 hours')),
  CHECK (is_verified_resident = 0 OR verification_status = 'Verified')
);

CREATE TABLE IF NOT EXISTS facilities (
  facility_id           INTEGER PRIMARY KEY AUTOINCREMENT,
  facility_name         TEXT NOT NULL UNIQUE,
  category              TEXT NOT NULL,
  capacity              INTEGER NOT NULL CHECK (capacity > 0),
  hourly_rate           NUMERIC(10,2) NOT NULL CHECK (hourly_rate >= 0),
  security_deposit_rate NUMERIC(10,2) NOT NULL CHECK (security_deposit_rate >= 0),
  status                TEXT NOT NULL DEFAULT 'Available'
                        CHECK (status IN ('Available','Maintenance','Inactive'))
);

CREATE TABLE IF NOT EXISTS equipment (
  equipment_id         INTEGER PRIMARY KEY AUTOINCREMENT,
  item_name            TEXT NOT NULL UNIQUE,
  total_quantity       INTEGER NOT NULL CHECK (total_quantity >= 0),
  rental_rate_per_unit NUMERIC(10,2) NOT NULL CHECK (rental_rate_per_unit >= 0),
  status               TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available','Maintenance'))
);

CREATE TABLE IF NOT EXISTS reservations (
  reservation_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  facility_id      INTEGER NOT NULL REFERENCES facilities(facility_id) ON DELETE RESTRICT,
  date_booked      TEXT NOT NULL,
  reservation_date TEXT NOT NULL CHECK (reservation_date = date(reservation_date)),
  start_time       TEXT NOT NULL CHECK (start_time GLOB '[0-2][0-9]:[0-5][0-9]'),
  end_time         TEXT NOT NULL CHECK (end_time GLOB '[0-2][0-9]:[0-5][0-9]'),
  payment_deadline TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'Pending Payment'
                   CHECK (status IN ('Pending Payment','Confirmed','Completed','Cancelled')),
  created_at       TEXT NOT NULL DEFAULT (datetime('now','+8 hours')),
  -- [ext] price snapshot, so later rate changes never rewrite past bookings
  hourly_rate      NUMERIC(10,2) NOT NULL CHECK (hourly_rate >= 0),
  discount_rate    NUMERIC(4,2)  NOT NULL DEFAULT 0 CHECK (discount_rate IN (0, 0.20)),
  deposit_amount   NUMERIC(10,2) NOT NULL CHECK (deposit_amount >= 0),
  cancel_reason    TEXT,
  CHECK (end_time > start_time)
);

CREATE TABLE IF NOT EXISTS reservation_equipment (
  res_equip_id    INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id  INTEGER NOT NULL REFERENCES reservations(reservation_id) ON DELETE CASCADE,
  equipment_id    INTEGER NOT NULL REFERENCES equipment(equipment_id) ON DELETE RESTRICT,
  quantity_rented INTEGER NOT NULL CHECK (quantity_rented > 0),
  unit_price      NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  subtotal        NUMERIC(10,2) NOT NULL,
  returned_quantity INTEGER CHECK (returned_quantity BETWEEN 0 AND quantity_rented), -- [ext]
  returned_at       TEXT,                                                            -- [ext]
  UNIQUE (reservation_id, equipment_id),
  CHECK (abs(subtotal - quantity_rented * unit_price) < 0.005)
);

CREATE TABLE IF NOT EXISTS payments (
  payment_id              INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id          INTEGER NOT NULL UNIQUE REFERENCES reservations(reservation_id) ON DELETE CASCADE,
  or_number               TEXT UNIQUE,
  amount_paid             NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),  -- rental fees only
  security_deposit_amount NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (security_deposit_amount >= 0),
  payment_type            TEXT NOT NULL DEFAULT 'Cash (In-Person)'
                          CHECK (payment_type IN ('Cash (In-Person)','PayPal (Online)')),
  payment_status          TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending','Paid')),
  payment_date            TEXT,
  CHECK (payment_status = 'Pending' OR (payment_date IS NOT NULL)),
  CHECK (payment_type <> 'Cash (In-Person)' OR payment_status = 'Pending' OR or_number IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS inspections (
  inspection_id         INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id        INTEGER NOT NULL UNIQUE REFERENCES reservations(reservation_id) ON DELETE RESTRICT,
  inspected_by          INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  inspection_date       TEXT NOT NULL,
  damage_description    TEXT NOT NULL DEFAULT '',
  penalty_fee           NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (penalty_fee >= 0),
  deposit_refund_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (deposit_refund_status IN ('Pending','Fully Refunded','Partially Refunded','Forfeited')),
  refunded_at           TEXT, -- [ext]
  CHECK (penalty_fee = 0 OR length(trim(damage_description)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_res_slot     ON reservations(facility_id, reservation_date, status);
CREATE INDEX IF NOT EXISTS idx_res_user     ON reservations(user_id);
CREATE INDEX IF NOT EXISTS idx_res_deadline ON reservations(status, payment_deadline);
CREATE INDEX IF NOT EXISTS idx_re_equipment ON reservation_equipment(equipment_id);

-- RULE 1: no overlapping active bookings for one facility (database-level guarantee).
CREATE TRIGGER IF NOT EXISTS trg_no_overlap_insert
BEFORE INSERT ON reservations
WHEN NEW.status IN ('Pending Payment','Confirmed')
BEGIN
  SELECT RAISE(ABORT, 'SCHEDULE_CONFLICT') WHERE EXISTS (
    SELECT 1 FROM reservations r
    WHERE r.facility_id = NEW.facility_id AND r.reservation_date = NEW.reservation_date
      AND r.status IN ('Pending Payment','Confirmed')
      AND r.start_time < NEW.end_time AND r.end_time > NEW.start_time);
END;

CREATE TRIGGER IF NOT EXISTS trg_no_overlap_update
BEFORE UPDATE OF facility_id, reservation_date, start_time, end_time, status ON reservations
WHEN NEW.status IN ('Pending Payment','Confirmed')
BEGIN
  SELECT RAISE(ABORT, 'SCHEDULE_CONFLICT') WHERE EXISTS (
    SELECT 1 FROM reservations r
    WHERE r.reservation_id <> OLD.reservation_id
      AND r.facility_id = NEW.facility_id AND r.reservation_date = NEW.reservation_date
      AND r.status IN ('Pending Payment','Confirmed')
      AND r.start_time < NEW.end_time AND r.end_time > NEW.start_time);
END;

-- One row per reservation with every derived amount (nothing derived is stored).
DROP VIEW IF EXISTS v_reservation_summary;
CREATE VIEW v_reservation_summary AS
WITH base AS (
  SELECT r.*,
    (strftime('%s','2000-01-01 '||r.end_time) - strftime('%s','2000-01-01 '||r.start_time)) / 3600.0 AS hours,
    COALESCE((SELECT SUM(subtotal) FROM reservation_equipment e WHERE e.reservation_id = r.reservation_id), 0) AS equipment_fee
  FROM reservations r
), priced AS (
  SELECT base.*, ROUND(hours * hourly_rate * (1 - discount_rate), 2) AS facility_fee FROM base
)
SELECT p.*,
  ROUND(facility_fee + equipment_fee, 2)                  AS rental_total,
  ROUND(facility_fee + equipment_fee + deposit_amount, 2) AS total_due,
  u.first_name || ' ' || u.last_name AS resident_name, u.email AS resident_email,
  f.facility_name,
  pay.or_number, pay.amount_paid, pay.security_deposit_amount, pay.payment_type, pay.payment_status, pay.payment_date,
  i.inspection_id, i.inspection_date, i.damage_description, i.penalty_fee,
  i.deposit_refund_status, i.refunded_at,
  s.first_name || ' ' || s.last_name AS inspector_name,
  -- RULE 4: refundable = deposit - penalty (never below zero)
CASE WHEN i.inspection_id IS NULL THEN NULL
   ELSE ROUND(CASE WHEN IFNULL(pay.security_deposit_amount - i.penalty_fee, 0) < 0 THEN 0 ELSE IFNULL(pay.security_deposit_amount - i.penalty_fee, 0) END, 2) END AS refundable_amount,
CASE WHEN i.inspection_id IS NULL THEN NULL
   ELSE ROUND(CASE WHEN IFNULL(i.penalty_fee - pay.security_deposit_amount, 0) < 0 THEN 0 ELSE IFNULL(i.penalty_fee - pay.security_deposit_amount, 0) END, 2) END AS balance_due
FROM priced p
JOIN users u      ON u.user_id = p.user_id
JOIN facilities f ON f.facility_id = p.facility_id
LEFT JOIN payments pay  ON pay.reservation_id = p.reservation_id
LEFT JOIN inspections i ON i.reservation_id = p.reservation_id
LEFT JOIN users s       ON s.user_id = i.inspected_by;
