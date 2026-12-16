import {
  countDocuments, deleteOne, findMany, findOne, insertDocument, lockEquipment, lockSchedule,
  publicDocument, updateOne, withTransaction,
} from '../db.js';
import { requireRole } from '../auth.js';
import { asyncRoute, fail, text, number, oneOf, money } from '../util.js';
import { availableUnits, findConflicts } from '../rules.js';
import { isDate, todayPH } from '../time.js';

const facility = (body) => ({
  facility_name: text(body.facility_name, 'Facility name', 100),
  category: text(body.category, 'Category', 60),
  capacity: number(body.capacity, 'Capacity', { min: 1, integer: true }),
  hourly_rate: money(number(body.hourly_rate, 'Hourly rate')),
  security_deposit_rate: money(number(body.security_deposit_rate, 'Security deposit')),
  status: oneOf(body.status, ['Available', 'Maintenance', 'Inactive'], 'Status'),
});
const item = (body) => ({
  item_name: text(body.item_name, 'Item name', 100),
  total_quantity: number(body.total_quantity, 'Total quantity', { integer: true }),
  rental_rate_per_unit: money(number(body.rental_rate_per_unit, 'Rental rate')),
  status: oneOf(body.status, ['Available', 'Maintenance'], 'Status'),
});

function crud(app, { path, collection, key, parse, beforeUpdate, beforeDelete }) {
  const one = (id) => findOne(collection, { [key]: Number(id) });
  app.get(path, requireRole(), asyncRoute(async (req, res) => {
    res.json((await findMany(collection, {}, { sort: { [key]: 1 } })).map(publicDocument));
  }));
  app.post(path, requireRole('Admin'), asyncRoute(async (req, res) => {
    const record = await insertDocument(collection, key, parse(req.body));
    res.status(201).json(publicDocument(record));
  }));
  app.put(`${path}/:id`, requireRole('Admin'), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    await withTransaction(async () => {
      if (!await one(id)) throw fail(404, 'Record not found.');
      const values = parse(req.body);
      await beforeUpdate?.(id, req.body);
      await updateOne(collection, { [key]: id }, { $set: values });
    });
    res.json(publicDocument(await one(id)));
  }));
  app.delete(`${path}/:id`, requireRole('Admin'), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    await withTransaction(async () => {
      if (!await one(id)) throw fail(404, 'Record not found.');
      await beforeDelete?.(id);
      const result = await deleteOne(collection, { [key]: id });
      if (!result.deletedCount) throw fail(404, 'Record not found.');
    });
    res.json({ ok: true });
  }));
}

export default function catalogRoutes(app) {
  crud(app, { path: '/api/facilities', collection: 'facilities', key: 'facility_id', parse: facility,
    beforeUpdate: lockSchedule,
    async beforeDelete(id) {
      await lockSchedule(id);
      if (await countDocuments('reservations', { facility_id: id })) {
        throw fail(409, 'Cannot delete: reservations refer to this facility. Set it to Inactive instead.');
      }
    } });
  crud(app, { path: '/api/equipment', collection: 'equipment', key: 'equipment_id', parse: item,
    async beforeUpdate(id, body) {
      await lockEquipment([id]);
      const current = await findOne('equipment', { equipment_id: id });
      const total = Number(body.total_quantity);
      const reservations = await findMany('reservations', {
        status: { $in: ['Pending Payment', 'Confirmed'] },
        reservation_date: { $gte: todayPH() },
      });
      const lines = await findMany('reservation_equipment', {
        equipment_id: id,
        reservation_id: { $in: reservations.map((r) => r.reservation_id) },
      });
      const commitments = [];
      for (const line of lines) {
        const reservation = reservations.find((r) => r.reservation_id === line.reservation_id);
        commitments.push(current.total_quantity - await availableUnits(id, reservation.reservation_date,
          reservation.start_time, reservation.end_time));
      }
      const committed = Math.max(0, ...commitments);
      if (total < committed) throw fail(409, `Active bookings already hold ${committed} unit(s).`);
    },
    async beforeDelete(id) {
      await lockEquipment([id]);
      if (await countDocuments('reservation_equipment', { equipment_id: id })) {
        throw fail(409, 'Cannot delete: reservations refer to this equipment. Set it to Maintenance instead.');
      }
    } });

  // Booked slots and free equipment for a date (no resident names exposed).
  app.get('/api/availability', requireRole(), asyncRoute(async (req, res) => {
    const { facility_id, date, start = '05:00', end = '22:00', exclude = 0 } = req.query;
    if (!isDate(date)) throw fail(400, 'Invalid date.');
    const [booked, equipment] = await Promise.all([
      findConflicts(Number(facility_id), date, '00:00', '23:59', Number(exclude)),
      findMany('equipment', {}, { sort: { equipment_id: 1 } }),
    ]);
    const free = await Promise.all(equipment.map(async (entry) => [
      entry.equipment_id,
      await availableUnits(entry.equipment_id, date, start, end, Number(exclude)),
    ]));
    res.json({
      booked: booked.map(({ start_time, end_time, status }) => ({ start_time, end_time, status })),
      equipment: Object.fromEntries(free),
    });
  }));
}
