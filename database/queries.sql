-- Sample advanced queries for the IT104 defense.
-- Run:  sqlite3 data/barangay.db < database/queries.sql

-- 1. Facility usage and rental earnings (JOIN + GROUP BY)
SELECT f.facility_name,
       COUNT(v.reservation_id)             AS paid_bookings,
       COALESCE(SUM(v.hours), 0)           AS hours_used,
       COALESCE(SUM(v.amount_paid), 0)     AS rental_earnings
FROM facilities f
LEFT JOIN v_reservation_summary v
       ON v.facility_id = f.facility_id AND v.payment_status = 'Paid'
GROUP BY f.facility_id
ORDER BY rental_earnings DESC;

-- 2. Rank residents by spending (window function)
SELECT resident_name, SUM(amount_paid) AS total_spent,
       RANK() OVER (ORDER BY SUM(amount_paid) DESC) AS spending_rank
FROM v_reservation_summary WHERE payment_status = 'Paid'
GROUP BY user_id;

-- 3. Monthly earnings with running total (CTE + window)
WITH monthly AS (
  SELECT strftime('%Y-%m', payment_date) AS month, SUM(amount_paid) AS earnings
  FROM payments WHERE payment_status = 'Paid' GROUP BY month
)
SELECT month, earnings, SUM(earnings) OVER (ORDER BY month) AS running_total FROM monthly;

-- 4. Equipment never rented (anti-join)
SELECT e.item_name FROM equipment e
WHERE NOT EXISTS (SELECT 1 FROM reservation_equipment re WHERE re.equipment_id = e.equipment_id);

-- 5. Integrity check: this must return zero rows
SELECT a.reservation_id, b.reservation_id
FROM reservations a JOIN reservations b
  ON a.facility_id = b.facility_id AND a.reservation_date = b.reservation_date
 AND a.reservation_id < b.reservation_id
 AND a.start_time < b.end_time AND a.end_time > b.start_time
WHERE a.status IN ('Pending Payment','Confirmed') AND b.status IN ('Pending Payment','Confirmed');
