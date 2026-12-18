import { countDocuments, deleteOne, findMany, findOne, lockUser, updateOne, withTransaction } from '../db.js';
import { requireRole, publicUser } from '../auth.js';
import { asyncRoute, fail, oneOf } from '../util.js';
import { isDate } from '../time.js';
import { newUser } from './auth.js';

const inRange = (date, from, to) => date >= from && date <= to;
const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export default function adminRoutes(app) {
  app.get('/api/users', requireRole('Admin'), asyncRoute(async (req, res) => {
    const users = await findMany('users', {}, { sort: { role: 1, last_name: 1 } });
    res.json(users.map(publicUser));
  }));
  app.post('/api/users', requireRole('Admin'), asyncRoute(async (req, res) =>
    res.status(201).json(await newUser(req.body, oneOf(req.body.role, ['Resident', 'Staff', 'Admin'], 'Role')))));
  app.delete('/api/users/:id', requireRole('Admin'), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.user_id) throw fail(409, 'You cannot delete your own account.');
    await withTransaction(async () => {
      if (!await findOne('users', { user_id: id })) throw fail(404, 'User not found.');
      await lockUser(id);
      if (await countDocuments('reservations', { user_id: id })
        || await countDocuments('inspections', { inspected_by: id })) {
        throw fail(409, 'Cannot delete: reservations refer to this user.');
      }
      await deleteOne('users', { user_id: id });
    });
    res.json({ ok: true });
  }));

  app.put('/api/users/:id/verification', requireRole('Admin'), asyncRoute(async (req, res) => {
    const status = oneOf(req.body.status, ['Verified', 'Rejected'], 'Status');
    const user = await findOne('users', { user_id: Number(req.params.id), role: 'Resident' });
    if (!user) throw fail(404, 'Resident not found.');
    if (status === 'Verified' && !user.residency_doc_url) {
      throw fail(409, 'Cannot approve without proof of residency. Ask the resident to upload a document first.');
    }
    await updateOne('users', { user_id: user.user_id }, { $set: {
      verification_status: status, is_verified_resident: status === 'Verified' ? 1 : 0,
    } });
    res.json(publicUser(await findOne('users', { user_id: user.user_id })));
  }));

  app.get('/api/reports', requireRole('Admin'), asyncRoute(async (req, res) => {
    const from = req.query.from || '0000-01-01';
    const to = req.query.to || '9999-12-31';
    if ((req.query.from && !isDate(from)) || (req.query.to && !isDate(to)) || from > to) {
      throw fail(400, 'Invalid date range.');
    }

    const [facilities, reservations, payments, inspections, equipmentRows, equipment] = await Promise.all([
      findMany('facilities'),
      findMany('reservations'),
      findMany('payments', { payment_status: 'Paid' }),
      findMany('inspections'),
      findMany('reservation_equipment'),
      findMany('equipment'),
    ]);
    const paid = reservations.filter((r) => inRange(r.reservation_date, from, to)
      && payments.some((p) => p.reservation_id === r.reservation_id));
    const paymentByReservation = new Map(payments.map((p) => [p.reservation_id, p]));
    const inspectionByReservation = new Map(inspections.map((i) => [i.reservation_id, i]));
    const linesByReservation = new Map();
    for (const line of equipmentRows) {
      const lines = linesByReservation.get(line.reservation_id) || [];
      lines.push(line);
      linesByReservation.set(line.reservation_id, lines);
    }

    const facilityReports = facilities.map((facility) => {
      const rows = paid.filter((r) => r.facility_id === facility.facility_id);
      let hours = 0;
      let facility_earnings = 0;
      let equipment_earnings = 0;
      let penalties_retained = 0;
      for (const reservation of rows) {
        const lines = linesByReservation.get(reservation.reservation_id) || [];
        const equipmentFee = lines.reduce((sum, line) => sum + line.subtotal, 0);
        const payment = paymentByReservation.get(reservation.reservation_id);
        const inspection = inspectionByReservation.get(reservation.reservation_id);
        hours += (Date.parse(`2000-01-01T${reservation.end_time}`) - Date.parse(`2000-01-01T${reservation.start_time}`)) / 3600e3;
        equipment_earnings += equipmentFee;
        facility_earnings += payment.amount_paid - equipmentFee;
        if (inspection && inspection.deposit_refund_status !== 'Pending') {
          penalties_retained += Math.min(inspection.penalty_fee, payment.security_deposit_amount);
        }
      }
      facility_earnings = round(facility_earnings);
      equipment_earnings = round(equipment_earnings);
      penalties_retained = round(penalties_retained);
      return {
        facility_id: facility.facility_id,
        facility_name: facility.facility_name,
        bookings: rows.length,
        hours: round(hours),
        facility_earnings,
        equipment_earnings,
        penalties_retained,
        total: round(facility_earnings + equipment_earnings + penalties_retained),
      };
    }).sort((a, b) => b.facility_earnings - a.facility_earnings || a.facility_name.localeCompare(b.facility_name));

    const itemReports = equipment.map((item) => {
      const lines = equipmentRows.filter((line) => line.equipment_id === item.equipment_id
        && paid.some((reservation) => reservation.reservation_id === line.reservation_id));
      return {
        item_name: item.item_name,
        units: lines.reduce((sum, line) => sum + line.quantity_rented, 0),
        earnings: round(lines.reduce((sum, line) => sum + line.subtotal, 0)),
      };
    }).sort((a, b) => b.earnings - a.earnings || a.item_name.localeCompare(b.item_name));

    let held = 0;
    let refunded = 0;
    for (const reservation of paid) {
      const payment = paymentByReservation.get(reservation.reservation_id);
      const inspection = inspectionByReservation.get(reservation.reservation_id);
      if (!inspection || inspection.deposit_refund_status === 'Pending') held += payment.security_deposit_amount;
      else refunded += Math.max(0, payment.security_deposit_amount - inspection.penalty_fee);
    }
    res.json({ facilities: facilityReports, equipment: itemReports, deposits: { held: round(held), refunded: round(refunded) } });
  }));
}
