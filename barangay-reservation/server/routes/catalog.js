import { all, get, run } from '../db.js';
import { requireRole } from '../auth.js';
import { fail, text, number, oneOf, money } from '../util.js';
import { availableUnits, findConflicts } from '../rules.js';
import { isDate } from '../time.js';

const facility = (b) => [
  text(b.facility_name, 'Facility name', 100), text(b.category, 'Category', 60),
  number(b.capacity, 'Capacity', { min: 1, integer: true }), money(number(b.hourly_rate, 'Hourly rate')),
  money(number(b.security_deposit_rate, 'Security deposit')),
  oneOf(b.status, ['Available', 'Maintenance', 'Inactive'], 'Status'),
];
const item = (b) => [
  text(b.item_name, 'Item name', 100), number(b.total_quantity, 'Total quantity', { integer: true }),
  money(number(b.rental_rate_per_unit, 'Rental rate')), oneOf(b.status, ['Available', 'Maintenance'], 'Status'),
];

function crud(app, { path, table, key, parse, columns, beforeUpdate }) {
  const one = (id) => get(`SELECT * FROM ${table} WHERE ${key} = ?`, Number(id));
  app.get(path, requireRole(), (req, res) => res.json(all(`SELECT * FROM ${table} ORDER BY ${key}`)));
  app.post(path, requireRole('Admin'), (req, res) => {
    const r = run(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`, ...parse(req.body));
    res.status(201).json(one(r.lastInsertRowid));
  });
  app.put(`${path}/:id`, requireRole('Admin'), (req, res) => {
    if (!one(req.params.id)) throw fail(404, 'Record not found.');
    const values = parse(req.body);
    beforeUpdate?.(Number(req.params.id), req.body);
    run(`UPDATE ${table} SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE ${key} = ?`, ...values, Number(req.params.id));
    res.json(one(req.params.id));
  });
  app.delete(`${path}/:id`, requireRole('Admin'), (req, res) => {
    if (!run(`DELETE FROM ${table} WHERE ${key} = ?`, Number(req.params.id)).changes) throw fail(404, 'Record not found.');
    res.json({ ok: true });
  });
}

export default function catalogRoutes(app) {
  crud(app, { path: '/api/facilities', table: 'facilities', key: 'facility_id', parse: facility,
    columns: ['facility_name', 'category', 'capacity', 'hourly_rate', 'security_deposit_rate', 'status'] });
  crud(app, { path: '/api/equipment', table: 'equipment', key: 'equipment_id', parse: item,
    columns: ['item_name', 'total_quantity', 'rental_rate_per_unit', 'status'],
    beforeUpdate(id, body) {
      // Stock may not drop below what upcoming bookings already hold.
      const total = Number(body.total_quantity);
      const current = get('SELECT total_quantity t FROM equipment WHERE equipment_id = ?', id).t;
      const slots = all(`SELECT r.reservation_date d, r.start_time s, r.end_time e FROM reservation_equipment re
        JOIN reservations r USING (reservation_id) WHERE re.equipment_id = ? AND r.status IN ('Pending Payment','Confirmed')
        AND r.reservation_date >= date('now','+8 hours')`, id);
      const committed = Math.max(0, ...slots.map((x) => current - availableUnits(id, x.d, x.s, x.e)));
      if (total < committed) throw fail(409, `Active bookings already hold ${committed} unit(s).`);
    } });

  // Booked slots and free equipment for a date (no resident names exposed).
  app.get('/api/availability', requireRole(), (req, res) => {
    const { facility_id, date, start = '06:00', end = '22:00', exclude = 0 } = req.query;
    if (!isDate(date)) throw fail(400, 'Invalid date.');
    res.json({
      booked: findConflicts(Number(facility_id), date, '00:00', '23:59', Number(exclude))
        .map(({ start_time, end_time, status }) => ({ start_time, end_time, status })),
      equipment: Object.fromEntries(all('SELECT equipment_id id FROM equipment')
        .map(({ id }) => [id, availableUnits(id, date, start, end, Number(exclude))])),
    });
  });
}
