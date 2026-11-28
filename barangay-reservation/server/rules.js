// The five business rules, kept in one place.
import { all, get, run, tx } from './db.js';
import { fail, money, number } from './util.js';
import { nowPH, todayPH, addDays, isDate, paymentDeadline } from './time.js';

export const RESIDENT_DISCOUNT = 0.20;
export const OPEN_TIME = '06:00';
export const CLOSE_TIME = '22:00';
export const MIN_LEAD_DAYS = 4; // the event must fall after the 3-day payment window
const ACTIVE = "('Pending Payment','Confirmed')";

export const summary = (id) => {
  const r = get('SELECT * FROM v_reservation_summary WHERE reservation_id = ?', id);
  if (!r) throw fail(404, 'Reservation not found.');
  r.equipment = all(`SELECT re.*, e.item_name FROM reservation_equipment re
    JOIN equipment e USING (equipment_id) WHERE reservation_id = ? ORDER BY e.item_name`, id);
  return r;
};
export const summaries = (where = '', ...params) =>
  all(`SELECT reservation_id FROM reservations ${where} ORDER BY reservation_date DESC, start_time`, ...params)
    .map((r) => summary(r.reservation_id));

/** RULE 2: cancel unpaid bookings past their deadline. Cancelled rows no longer block the slot. */
export function expireOverdue() {
  return tx(() => {
    const now = nowPH();
    const ids = all(`SELECT reservation_id FROM reservations
      WHERE status = 'Pending Payment' AND payment_deadline < ?`, now).map((r) => r.reservation_id);
    for (const id of ids) {
      run(`UPDATE reservations SET status = 'Cancelled', cancel_reason = ? WHERE reservation_id = ?`,
        `Auto-cancelled: unpaid by the payment deadline (checked ${now}).`, id);
    }
    return ids;
  });
}

function checkSchedule({ reservation_date, start_time, end_time }) {
  if (!isDate(reservation_date)) throw fail(400, 'Choose a valid reservation date.');
  const slot = /^([01]\d|2[0-3]):(00|30)$/;
  if (!slot.test(start_time) || !slot.test(end_time)) throw fail(400, 'Times must be on the hour or half hour.');
  if (start_time < OPEN_TIME || end_time > CLOSE_TIME) throw fail(400, `Facilities are open ${OPEN_TIME} to ${CLOSE_TIME}.`);
  if (end_time <= start_time) throw fail(400, 'End time must be after start time.');
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  if (mins(end_time) - mins(start_time) < 60) throw fail(400, 'Minimum booking is 1 hour.');
  const earliest = addDays(todayPH(), MIN_LEAD_DAYS);
  if (reservation_date < earliest) throw fail(400, `Book at least ${MIN_LEAD_DAYS} days ahead (earliest: ${earliest}).`);
  if (reservation_date > addDays(todayPH(), 365)) throw fail(400, 'Bookings open up to one year ahead.');
}

/** RULE 1: overlap means existing.start < new.end AND existing.end > new.start. */
export function findConflicts(facilityId, date, start, end, excludeId = 0) {
  return all(`SELECT reservation_id, start_time, end_time, status FROM reservations
    WHERE facility_id = ? AND reservation_date = ? AND status IN ${ACTIVE}
      AND start_time < ? AND end_time > ? AND reservation_id <> ?`, facilityId, date, end, start, excludeId);
}
function assertFree(facilityId, s, excludeId) {
  const [c] = findConflicts(facilityId, s.reservation_date, s.start_time, s.end_time, excludeId);
  if (c) throw fail(409, `Schedule conflict: this facility is already booked ${c.start_time} to ${c.end_time} on ${s.reservation_date} (${c.status}).`);
}

/** Units of an item still free during a time window, across all facilities. */
export function availableUnits(equipmentId, date, start, end, excludeId = 0) {
  const item = get('SELECT total_quantity FROM equipment WHERE equipment_id = ?', equipmentId);
  const rows = all(`SELECT r.start_time s, r.end_time e, re.quantity_rented q
    FROM reservation_equipment re JOIN reservations r USING (reservation_id)
    WHERE re.equipment_id = ? AND r.reservation_date = ? AND r.status IN ${ACTIVE}
      AND r.start_time < ? AND r.end_time > ? AND r.reservation_id <> ?`, equipmentId, date, end, start, excludeId);
  // Peak simultaneous use: demand only rises at a booking's start, so check those instants.
  const peak = Math.max(0, ...rows.map((a) => {
    const t = a.s > start ? a.s : start;
    return rows.filter((b) => b.s <= t && b.e > t).reduce((n, b) => n + b.q, 0);
  }));
  return Math.max((item?.total_quantity ?? 0) - peak, 0);
}

function priceItems(items, s, excludeId = 0) {
  if (!Array.isArray(items)) throw fail(400, 'Equipment list is invalid.');
  const seen = new Set();
  return items.filter((i) => Number(i.quantity) !== 0).map((i) => {
    const qty = number(i.quantity, 'Equipment quantity', { min: 1, integer: true });
    const item = get('SELECT * FROM equipment WHERE equipment_id = ?', Number(i.equipment_id));
    if (!item || item.status !== 'Available') throw fail(400, 'A selected equipment item is not available.');
    if (seen.has(item.equipment_id)) throw fail(400, `${item.item_name} is listed twice.`);
    seen.add(item.equipment_id);
    const free = availableUnits(item.equipment_id, s.reservation_date, s.start_time, s.end_time, excludeId);
    if (qty > free) throw fail(409, `Only ${free} unit(s) of ${item.item_name} are free for that schedule.`);
    return { equipment_id: item.equipment_id, item_name: item.item_name, quantity: qty,
      unit_price: item.rental_rate_per_unit, subtotal: money(qty * item.rental_rate_per_unit) };
  });
}

function bookableFacility(id) {
  const f = get('SELECT * FROM facilities WHERE facility_id = ?', Number(id));
  if (!f) throw fail(404, 'Facility not found.');
  if (f.status !== 'Available') throw fail(409, `${f.facility_name} is not open for booking (${f.status}).`);
  return f;
}

export function createReservation(user, body) {
  expireOverdue(); // free any stale holds first
  return tx(() => {
    const facility = bookableFacility(body.facility_id);
    checkSchedule(body);
    assertFree(facility.facility_id, body);
    const items = priceItems(body.equipment ?? [], body);
    const booked = nowPH();
    const discount = user.is_verified_resident ? RESIDENT_DISCOUNT : 0; // RULE 5 (server decides)
    const id = Number(run(`INSERT INTO reservations (user_id, facility_id, date_booked, reservation_date,
        start_time, end_time, payment_deadline, status, created_at, hourly_rate, discount_rate, deposit_amount)
      VALUES (?,?,?,?,?,?,?,'Pending Payment',?,?,?,?)`,
      user.user_id, facility.facility_id, booked, body.reservation_date, body.start_time, body.end_time,
      paymentDeadline(booked), booked, facility.hourly_rate, discount, facility.security_deposit_rate).lastInsertRowid);
    for (const i of items) {
      run(`INSERT INTO reservation_equipment (reservation_id, equipment_id, quantity_rented, unit_price, subtotal)
        VALUES (?,?,?,?,?)`, id, i.equipment_id, i.quantity, i.unit_price, i.subtotal);
    }
    run(`INSERT INTO payments (reservation_id, security_deposit_amount) VALUES (?,?)`, id, facility.security_deposit_rate);
    return summary(id);
  });
}

/** Move an unpaid booking. The deadline and price snapshot stay as they were. */
export function reschedule(user, id, body) {
  expireOverdue();
  return tx(() => {
    const r = summary(id);
    if (r.user_id !== user.user_id) throw fail(403, 'This is not your reservation.');
    if (r.status !== 'Pending Payment') throw fail(409, 'Only unpaid reservations can be rescheduled.');
    checkSchedule(body);
    bookableFacility(r.facility_id);
    assertFree(r.facility_id, body, r.reservation_id);
    for (const e of r.equipment) {
      const free = availableUnits(e.equipment_id, body.reservation_date, body.start_time, body.end_time, r.reservation_id);
      if (e.quantity_rented > free) throw fail(409, `Only ${free} unit(s) of ${e.item_name} are free for the new schedule.`);
    }
    run(`UPDATE reservations SET reservation_date = ?, start_time = ?, end_time = ? WHERE reservation_id = ?`,
      body.reservation_date, body.start_time, body.end_time, r.reservation_id);
    return summary(id);
  });
}

export function cancel(user, id, reason) {
  return tx(() => {
    const r = summary(id);
    if (user.role === 'Resident' && r.user_id !== user.user_id) throw fail(403, 'This is not your reservation.');
    if (r.status !== 'Pending Payment') throw fail(409, 'Only unpaid reservations can be cancelled.');
    run(`UPDATE reservations SET status = 'Cancelled', cancel_reason = ? WHERE reservation_id = ?`, reason, r.reservation_id);
    return summary(id);
  });
}

/** RULE 3: confirm with an over-the-counter cash payment and Official Receipt number. */
export function recordPayment(id, body) {
  expireOverdue();
  return tx(() => {
    const r = summary(id);
    if (r.status !== 'Pending Payment') throw fail(409, `Cannot record payment: reservation is ${r.status}.`);
    const or = String(body.or_number ?? '').trim().toUpperCase();
    if (!/^OR-\d{4}-\d{4,8}$/.test(or)) throw fail(400, 'Enter the OR number in the format OR-2026-4412.');
    if (get('SELECT 1 FROM payments WHERE or_number = ?', or)) throw fail(409, `${or} is already recorded on another payment.`);
    const received = number(body.cash_received, 'Cash received');
    if (received < r.total_due) throw fail(400, `Cash received is short. Total due is PHP ${r.total_due.toFixed(2)}.`);
    run(`UPDATE payments SET or_number = ?, amount_paid = ?, security_deposit_amount = ?,
      payment_status = 'Paid', payment_date = ? WHERE reservation_id = ?`,
      or, r.rental_total, r.deposit_amount, nowPH(), r.reservation_id);
    run(`UPDATE reservations SET status = 'Confirmed' WHERE reservation_id = ?`, r.reservation_id);
    return { ...summary(id), change: money(received - r.total_due) };
  });
}

const ended = (r) => `${r.reservation_date} ${r.end_time}:00` <= nowPH();
const started = (r) => `${r.reservation_date} ${r.start_time}:00` <= nowPH();

export function logReturns(id, returns) {
  return tx(() => {
    const r = summary(id);
    if (r.status !== 'Confirmed') throw fail(409, 'Returns can only be logged for confirmed, uninspected bookings.');
    if (!started(r)) throw fail(409, 'The event has not started yet.');
    if (!Array.isArray(returns) || !returns.length) throw fail(400, 'Nothing to log.');
    for (const item of returns) {
      const line = r.equipment.find((e) => e.res_equip_id === Number(item.res_equip_id));
      if (!line) throw fail(400, 'That equipment line is not part of this reservation.');
      const qty = number(item.returned_quantity, `Returned ${line.item_name}`, { max: line.quantity_rented, integer: true });
      run('UPDATE reservation_equipment SET returned_quantity = ?, returned_at = ? WHERE res_equip_id = ?',
        qty, nowPH(), line.res_equip_id);
    }
    return summary(id);
  });
}

/** RULE 4 (part 1): staff files the report; the refundable amount comes from the view. */
export function submitInspection(staff, body) {
  return tx(() => {
    const r = summary(Number(body.reservation_id));
    if (r.status !== 'Confirmed') throw fail(409, 'Only confirmed bookings without a report can be inspected.');
    if (!ended(r)) throw fail(409, 'Inspect after the event has ended.');
    if (r.equipment.some((e) => e.returned_quantity === null)) throw fail(409, 'Log all equipment returns first.');
    const penalty = money(number(body.penalty_fee, 'Penalty fee'));
    const notes = String(body.damage_description ?? '').trim().slice(0, 1000);
    const missing = r.equipment.some((e) => e.returned_quantity < e.quantity_rented);
    if ((penalty > 0 || missing) && !notes) throw fail(400, 'Describe the damaged or missing items.');
    run(`INSERT INTO inspections (reservation_id, inspected_by, inspection_date, damage_description, penalty_fee)
      VALUES (?,?,?,?,?)`, r.reservation_id, staff.user_id, nowPH(), notes, penalty);
    run(`UPDATE reservations SET status = 'Completed' WHERE reservation_id = ?`, r.reservation_id);
    return summary(r.reservation_id);
  });
}

/** RULE 4 (part 2): admin records the cash refund or deduction. */
export function processRefund(inspectionId) {
  return tx(() => {
    const i = get('SELECT * FROM inspections WHERE inspection_id = ?', Number(inspectionId));
    if (!i) throw fail(404, 'Inspection not found.');
    if (i.deposit_refund_status !== 'Pending') throw fail(409, 'This deposit has already been processed.');
    const r = summary(i.reservation_id);
    const status = r.refundable_amount <= 0 ? 'Forfeited' : i.penalty_fee > 0 ? 'Partially Refunded' : 'Fully Refunded';
    run('UPDATE inspections SET deposit_refund_status = ?, refunded_at = ? WHERE inspection_id = ?',
      status, nowPH(), i.inspection_id);
    return summary(i.reservation_id);
  });
}
