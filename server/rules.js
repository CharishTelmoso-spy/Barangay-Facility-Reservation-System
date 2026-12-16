// The five business rules, kept in one place.
import {
  findMany, findOne, insertDocument, lockEquipment, lockSchedule, lockUser,
  nextId, updateMany, updateOne, withTransaction,
} from './db.js';
import { fail, money, number, oneOf } from './util.js';
import { nowPH, todayPH, addDays, isDate, paymentDeadline } from './time.js';

export const RESIDENT_DISCOUNT = 0.20;
export const OPEN_TIME = '05:00';
export const CLOSE_TIME = '22:00';
export const MIN_LEAD_DAYS = 4;
const ACTIVE = ['Pending Payment', 'Confirmed'];

export async function summary(id) {
  const r = await findOne('reservations', { reservation_id: Number(id) });
  if (!r) throw fail(404, 'Reservation not found.');
  const user = await findOne('users', { user_id: r.user_id });
  const facility = await findOne('facilities', { facility_id: r.facility_id });
  const payment = await findOne('payments', { reservation_id: r.reservation_id });
  const inspection = await findOne('inspections', { reservation_id: r.reservation_id });
  const equipmentRows = await findMany('reservation_equipment', { reservation_id: r.reservation_id }, { sort: { equipment_id: 1 } });
  const equipment = [];
  for (const line of equipmentRows) {
    const item = await findOne('equipment', { equipment_id: line.equipment_id });
    const { _id, ...fields } = line;
    equipment.push({ ...fields, item_name: item?.item_name });
  }
  const hours = (Date.parse(`2000-01-01T${r.end_time}`) - Date.parse(`2000-01-01T${r.start_time}`)) / 3600e3;
  const equipment_fee = money(equipment.reduce((sum, item) => sum + item.subtotal, 0));
  const facility_fee = money(hours * r.hourly_rate * (1 - r.discount_rate));
  const rental_total = money(facility_fee + equipment_fee);
  const deposit = payment?.security_deposit_amount ?? r.deposit_amount;
  const refundable_amount = inspection ? money(Math.max(0, deposit - inspection.penalty_fee)) : null;
  const balance_due = inspection ? money(Math.max(0, inspection.penalty_fee - deposit)) : null;
  const inspector = inspection && await findOne('users', { user_id: inspection.inspected_by });
  const { _id, ...reservation } = r;
  return {
    ...reservation,
    hours,
    equipment_fee,
    facility_fee,
    rental_total,
    total_due: money(rental_total + r.deposit_amount),
    resident_name: user ? `${user.first_name} ${user.last_name}` : '',
    resident_email: user?.email,
    facility_name: facility?.facility_name ?? '',
    or_number: payment?.or_number ?? null,
    amount_paid: payment?.amount_paid ?? 0,
    security_deposit_amount: payment?.security_deposit_amount ?? 0,
    payment_type: payment?.payment_type ?? 'Cash (In-Person)',
    payment_status: payment?.payment_status ?? 'Pending',
    payment_date: payment?.payment_date ?? null,
    inspection_id: inspection?.inspection_id ?? null,
    inspection_date: inspection?.inspection_date ?? null,
    damage_description: inspection?.damage_description ?? null,
    penalty_fee: inspection?.penalty_fee ?? null,
    deposit_refund_status: inspection?.deposit_refund_status ?? null,
    refunded_at: inspection?.refunded_at ?? null,
    inspector_name: inspector ? `${inspector.first_name} ${inspector.last_name}` : null,
    refundable_amount,
    balance_due,
    equipment,
  };
}

export async function summaries(filter = {}, sort = { reservation_date: -1, start_time: 1 }) {
  const rows = await findMany('reservations', filter, { sort });
  return Promise.all(rows.map((r) => summary(r.reservation_id)));
}

/** RULE 2: cancel unpaid bookings at their deadline. Cancelled rows no longer block a slot. */
export function expireOverdue() {
  return withTransaction(async () => {
    const now = nowPH();
    const overdue = await findMany('reservations', { status: 'Pending Payment', payment_deadline: { $lte: now } });
    if (!overdue.length) return [];
    const ids = overdue.map((r) => r.reservation_id);
    await updateMany('reservations', { reservation_id: { $in: ids }, status: 'Pending Payment' }, {
      $set: { status: 'Cancelled', cancel_reason: `Auto-cancelled: unpaid by the payment deadline (checked ${now}).` },
    });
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
export async function findConflicts(facilityId, date, start, end, excludeId = 0) {
  return findMany('reservations', {
    facility_id: facilityId,
    reservation_date: date,
    status: { $in: ACTIVE },
    start_time: { $lt: end },
    end_time: { $gt: start },
    reservation_id: { $ne: excludeId },
  }, { sort: { start_time: 1 } });
}

async function assertFree(facilityId, s, excludeId) {
  const [conflict] = await findConflicts(facilityId, s.reservation_date, s.start_time, s.end_time, excludeId);
  if (conflict) throw fail(409, `Schedule conflict: this facility is already booked ${conflict.start_time} to ${conflict.end_time} on ${s.reservation_date} (${conflict.status}).`);
}

/** Units of an item still free during a time window, across all facilities. */
export async function availableUnits(equipmentId, date, start, end, excludeId = 0) {
  const item = await findOne('equipment', { equipment_id: equipmentId });
  if (!item) return 0;
  const bookings = await findMany('reservations', {
    reservation_date: date,
    status: { $in: ACTIVE },
    start_time: { $lt: end },
    end_time: { $gt: start },
    reservation_id: { $ne: excludeId },
  });
  if (!bookings.length) return item.total_quantity;
  const ids = bookings.map((r) => r.reservation_id);
  const lines = await findMany('reservation_equipment', {
    equipment_id: equipmentId,
    reservation_id: { $in: ids },
  });
  const rows = lines.map((line) => {
    const r = bookings.find((booking) => booking.reservation_id === line.reservation_id);
    return { s: r.start_time, e: r.end_time, q: line.quantity_rented };
  });
  const peak = Math.max(0, ...rows.map((row) => {
    const t = row.s > start ? row.s : start;
    return rows.filter((other) => other.s <= t && other.e > t).reduce((sum, other) => sum + other.q, 0);
  }));
  return Math.max(item.total_quantity - peak, 0);
}

async function priceItems(items, s, excludeId = 0) {
  if (!Array.isArray(items)) throw fail(400, 'Equipment list is invalid.');
  const seen = new Set();
  const priced = [];
  for (const i of items.filter((item) => Number(item.quantity) !== 0)) {
    const qty = number(i.quantity, 'Equipment quantity', { min: 1, integer: true });
    const item = await findOne('equipment', { equipment_id: Number(i.equipment_id) });
    if (!item || item.status !== 'Available') throw fail(400, 'A selected equipment item is not available.');
    if (seen.has(item.equipment_id)) throw fail(400, `${item.item_name} is listed twice.`);
    seen.add(item.equipment_id);
    const free = await availableUnits(item.equipment_id, s.reservation_date, s.start_time, s.end_time, excludeId);
    if (qty > free) throw fail(409, `Only ${free} unit(s) of ${item.item_name} are free for that schedule.`);
    priced.push({ equipment_id: item.equipment_id, item_name: item.item_name, quantity: qty,
      unit_price: item.rental_rate_per_unit, subtotal: money(qty * item.rental_rate_per_unit) });
  }
  return priced;
}

async function bookableFacility(id) {
  const facility = await findOne('facilities', { facility_id: Number(id) });
  if (!facility) throw fail(404, 'Facility not found.');
  if (facility.status !== 'Available') throw fail(409, `${facility.facility_name} is not open for booking (${facility.status}).`);
  return facility;
}

export async function createReservation(user, body) {
  await expireOverdue();
  return withTransaction(async () => {
    await lockUser(user.user_id);
    const facility = await bookableFacility(body.facility_id);
    await lockSchedule(facility.facility_id);
    checkSchedule(body);
    await assertFree(facility.facility_id, body);
    const equipment = body.equipment ?? [];
    await lockEquipment(equipment.filter((i) => Number(i.quantity) > 0).map((i) => Number(i.equipment_id)));
    const items = await priceItems(equipment, body);
    const booked = nowPH();
    const discount = user.is_verified_resident ? RESIDENT_DISCOUNT : 0;
    const payment_type = body.payment_type
      ? oneOf(body.payment_type, ['Cash (In-Person)'], 'Payment type')
      : 'Cash (In-Person)';
    const id = await nextId('reservations');
    await insertDocument('reservations', 'reservation_id', {
      reservation_id: id,
      user_id: user.user_id,
      facility_id: facility.facility_id,
      date_booked: booked,
      reservation_date: body.reservation_date,
      start_time: body.start_time,
      end_time: body.end_time,
      payment_deadline: paymentDeadline(booked),
      status: 'Pending Payment',
      created_at: booked,
      hourly_rate: facility.hourly_rate,
      discount_rate: discount,
      deposit_amount: facility.security_deposit_rate,
      cancel_reason: null,
    });
    for (const item of items) {
      await insertDocument('reservation_equipment', 'res_equip_id', {
        reservation_id: id, equipment_id: item.equipment_id, quantity_rented: item.quantity,
        unit_price: item.unit_price, subtotal: item.subtotal, returned_quantity: null, returned_at: null,
      });
    }
    const payment_id = await nextId('payments');
    await insertDocument('payments', 'payment_id', {
      payment_id, reservation_id: id, or_number: null, amount_paid: 0,
      security_deposit_amount: facility.security_deposit_rate, payment_type,
      payment_status: 'Pending', payment_date: null,
    });
    return summary(id);
  });
}

/** Move an unpaid booking. The deadline and price snapshot stay as they were. */
export async function reschedule(user, id, body) {
  await expireOverdue();
  return withTransaction(async () => {
    const r = await summary(id);
    if (r.user_id !== user.user_id) throw fail(403, 'This is not your reservation.');
    if (r.status !== 'Pending Payment') throw fail(409, 'Only unpaid reservations can be rescheduled.');
    await lockSchedule(r.facility_id);
    await lockEquipment(r.equipment.map((item) => item.equipment_id));
    checkSchedule(body);
    await bookableFacility(r.facility_id);
    await assertFree(r.facility_id, body, r.reservation_id);
    for (const item of r.equipment) {
      const free = await availableUnits(item.equipment_id, body.reservation_date, body.start_time, body.end_time, r.reservation_id);
      if (item.quantity_rented > free) throw fail(409, `Only ${free} unit(s) of ${item.item_name} are free for the new schedule.`);
    }
    await updateOne('reservations', { reservation_id: r.reservation_id }, {
      $set: { reservation_date: body.reservation_date, start_time: body.start_time, end_time: body.end_time },
    });
    return summary(id);
  });
}

export async function cancel(user, id, reason) {
  return withTransaction(async () => {
    const r = await summary(id);
    if (user.role === 'Resident' && r.user_id !== user.user_id) throw fail(403, 'This is not your reservation.');
    if (r.status !== 'Pending Payment') throw fail(409, 'Only unpaid reservations can be cancelled.');
    await lockSchedule(r.facility_id);
    await updateOne('reservations', { reservation_id: r.reservation_id }, {
      $set: { status: 'Cancelled', cancel_reason: reason },
    });
    return summary(id);
  });
}

/** RULE 3: confirm with an over-the-counter cash payment and receipt number. */
export async function recordPayment(id, body) {
  await expireOverdue();
  return withTransaction(async () => {
    const r = await summary(id);
    if (r.status !== 'Pending Payment') throw fail(409, `Cannot record payment: reservation is ${r.status}.`);
    const receiptNumber = String(body.or_number ?? '').trim();
    if (!/^OR No\. \d{4}-\d{5}$/.test(receiptNumber)) throw fail(400, 'Enter the OR number in the format OR No. 2026-00482.');
    if (await findOne('payments', { or_number: receiptNumber })) throw fail(409, `${receiptNumber} is already recorded on another payment.`);
    const received = number(body.cash_received, 'Cash received');
    if (received < r.total_due) throw fail(400, `Cash received is short. Total due is PHP ${r.total_due.toFixed(2)}.`);
    await updateOne('payments', { reservation_id: r.reservation_id }, { $set: {
      or_number: receiptNumber, amount_paid: r.rental_total, security_deposit_amount: r.deposit_amount,
      payment_status: 'Paid', payment_date: nowPH(),
    } });
    await updateOne('reservations', { reservation_id: r.reservation_id }, { $set: { status: 'Confirmed' } });
    return { ...await summary(id), change: money(received - r.total_due) };
  });
}

const ended = (r) => `${r.reservation_date} ${r.end_time}:00` <= nowPH();
const started = (r) => `${r.reservation_date} ${r.start_time}:00` <= nowPH();

export async function logReturns(id, returns) {
  return withTransaction(async () => {
    const r = await summary(id);
    if (r.status !== 'Confirmed') throw fail(409, 'Returns can only be logged for confirmed, uninspected bookings.');
    if (!started(r)) throw fail(409, 'The event has not started yet.');
    if (!Array.isArray(returns) || !returns.length) throw fail(400, 'Nothing to log.');
    for (const item of returns) {
      const line = r.equipment.find((entry) => entry.res_equip_id === Number(item.res_equip_id));
      if (!line) throw fail(400, 'That equipment line is not part of this reservation.');
      const qty = number(item.returned_quantity, `Returned ${line.item_name}`, { max: line.quantity_rented, integer: true });
      await updateOne('reservation_equipment', { res_equip_id: line.res_equip_id }, {
        $set: { returned_quantity: qty, returned_at: nowPH() },
      });
    }
    return summary(id);
  });
}

/** RULE 4 (part 1): staff files the report; the refundable amount comes from the summary. */
export async function submitInspection(staff, body) {
  return withTransaction(async () => {
    const r = await summary(Number(body.reservation_id));
    if (r.status !== 'Confirmed') throw fail(409, 'Only confirmed bookings without a report can be inspected.');
    if (!ended(r)) throw fail(409, 'Inspect after the event has ended.');
    if (r.equipment.some((item) => item.returned_quantity === null)) throw fail(409, 'Log all equipment returns first.');
    const penalty = money(number(body.penalty_fee, 'Penalty fee'));
    const notes = String(body.damage_description ?? '').trim().slice(0, 1000);
    const missing = r.equipment.some((item) => item.returned_quantity < item.quantity_rented);
    if ((penalty > 0 || missing) && !notes) throw fail(400, 'Describe the damaged or missing items.');
    const inspection_id = await nextId('inspections');
    await insertDocument('inspections', 'inspection_id', {
      inspection_id, reservation_id: r.reservation_id, inspected_by: staff.user_id,
      inspection_date: nowPH(), damage_description: notes, penalty_fee: penalty,
      deposit_refund_status: 'Pending', refunded_at: null,
    });
    await updateOne('reservations', { reservation_id: r.reservation_id }, { $set: { status: 'Completed' } });
    return summary(r.reservation_id);
  });
}

/** RULE 4 (part 2): admin records the cash refund or deduction. */
export async function processRefund(inspectionId) {
  return withTransaction(async () => {
    const inspection = await findOne('inspections', { inspection_id: Number(inspectionId) });
    if (!inspection) throw fail(404, 'Inspection not found.');
    if (inspection.deposit_refund_status !== 'Pending') throw fail(409, 'This deposit has already been processed.');
    const r = await summary(inspection.reservation_id);
    const status = r.refundable_amount <= 0 ? 'Forfeited' : inspection.penalty_fee > 0 ? 'Partially Refunded' : 'Fully Refunded';
    await updateOne('inspections', { inspection_id: inspection.inspection_id }, {
      $set: { deposit_refund_status: status, refunded_at: nowPH() },
    });
    return summary(inspection.reservation_id);
  });
}

