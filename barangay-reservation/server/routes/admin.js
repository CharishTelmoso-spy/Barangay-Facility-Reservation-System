import { all, get, run } from '../db.js';
import { requireRole, publicUser } from '../auth.js';
import { fail, oneOf } from '../util.js';
import { isDate } from '../time.js';
import { newUser } from './auth.js';

export default function adminRoutes(app) {
  app.get('/api/users', requireRole('Admin'), (req, res) =>
    res.json(all('SELECT * FROM users ORDER BY role, last_name').map(publicUser)));
  app.post('/api/users', requireRole('Admin'), (req, res) =>
    res.status(201).json(newUser(req.body, oneOf(req.body.role, ['Resident', 'Staff', 'Admin'], 'Role'))));
  app.delete('/api/users/:id', requireRole('Admin'), (req, res) => {
    if (Number(req.params.id) === req.user.user_id) throw fail(409, 'You cannot delete your own account.');
    if (!run('DELETE FROM users WHERE user_id = ?', Number(req.params.id)).changes) throw fail(404, 'User not found.');
    res.json({ ok: true });
  });

  app.put('/api/users/:id/verification', requireRole('Admin'), (req, res) => {
    const status = oneOf(req.body.status, ['Verified', 'Rejected'], 'Status');
    const user = get("SELECT * FROM users WHERE user_id = ? AND role = 'Resident'", Number(req.params.id));
    if (!user) throw fail(404, 'Resident not found.');
    if (status === 'Verified' && !user.residency_doc_url) throw fail(409, 'No proof of residency has been uploaded.');
    run('UPDATE users SET verification_status = ?, is_verified_resident = ? WHERE user_id = ?',
      status, status === 'Verified' ? 1 : 0, user.user_id);
    res.json(publicUser(get('SELECT * FROM users WHERE user_id = ?', user.user_id)));
  });

  app.get('/api/reports', requireRole('Admin'), (req, res) => {
    const from = req.query.from || '0000-01-01';
    const to = req.query.to || '9999-12-31';
    if ((req.query.from && !isDate(from)) || (req.query.to && !isDate(to)) || from > to) throw fail(400, 'Invalid date range.');
    const facilities = all(`SELECT f.facility_id, f.facility_name,
        COUNT(v.reservation_id) AS bookings,
        COALESCE(SUM(v.hours),0) AS hours,
        ROUND(COALESCE(SUM(v.amount_paid - v.equipment_fee),0),2) AS facility_earnings,
        ROUND(COALESCE(SUM(v.equipment_fee),0),2) AS equipment_earnings,
        ROUND(COALESCE(SUM(CASE WHEN v.deposit_refund_status <> 'Pending'
              THEN MIN(v.penalty_fee, v.security_deposit_amount) ELSE 0 END),0),2) AS penalties_retained
      FROM facilities f
      LEFT JOIN v_reservation_summary v ON v.facility_id = f.facility_id AND v.payment_status = 'Paid'
        AND v.reservation_date BETWEEN ? AND ?
      GROUP BY f.facility_id ORDER BY facility_earnings DESC, f.facility_name`, from, to)
      .map((f) => ({ ...f, total: Math.round((f.facility_earnings + f.equipment_earnings + f.penalties_retained) * 100) / 100 }));
    const equipment = all(`SELECT e.item_name, COALESCE(SUM(x.quantity_rented),0) AS units, ROUND(COALESCE(SUM(x.subtotal),0),2) AS earnings
      FROM equipment e LEFT JOIN (
        SELECT re.* FROM reservation_equipment re JOIN v_reservation_summary v USING (reservation_id)
        WHERE v.payment_status = 'Paid' AND v.reservation_date BETWEEN ? AND ?) x USING (equipment_id)
      GROUP BY e.equipment_id ORDER BY earnings DESC`, from, to);
    const deposits = get(`SELECT
        ROUND(COALESCE(SUM(CASE WHEN COALESCE(deposit_refund_status,'Pending') = 'Pending' THEN security_deposit_amount END),0),2) AS held,
        ROUND(COALESCE(SUM(CASE WHEN deposit_refund_status <> 'Pending' THEN refundable_amount END),0),2) AS refunded
      FROM v_reservation_summary WHERE payment_status = 'Paid' AND reservation_date BETWEEN ? AND ?`, from, to);
    res.json({ facilities, equipment, deposits });
  });
}
