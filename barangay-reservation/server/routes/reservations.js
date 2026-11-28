import { requireRole } from '../auth.js';
import * as rules from '../rules.js';
import { all, run } from '../db.js';
import { fail, text } from '../util.js';
import { isDate, todayPH, nowPH } from '../time.js';

export default function reservationRoutes(app, { demo }) {
  app.get('/api/reservations', requireRole(), (req, res) => {
    res.json(req.user.role === 'Resident'
      ? rules.summaries('WHERE user_id = ?', req.user.user_id)
      : rules.summaries());
  });
  app.get('/api/reservations/:id', requireRole(), (req, res) => {
    const r = rules.summary(Number(req.params.id));
    if (req.user.role === 'Resident' && r.user_id !== req.user.user_id) throw fail(403, 'This is not your reservation.');
    res.json(r);
  });
  app.post('/api/reservations', requireRole('Resident'), (req, res) =>
    res.status(201).json(rules.createReservation(req.user, req.body)));
  app.put('/api/reservations/:id', requireRole('Resident'), (req, res) =>
    res.json(rules.reschedule(req.user, Number(req.params.id), req.body)));
  app.post('/api/reservations/:id/cancel', requireRole('Resident', 'Admin'), (req, res) => {
    const reason = req.user.role === 'Admin' ? `Rejected by admin: ${text(req.body.reason, 'Reason')}` : 'Cancelled by resident.';
    res.json(rules.cancel(req.user, Number(req.params.id), reason));
  });
  // Deletion is limited to cancelled records; their equipment and payment rows cascade.
  app.delete('/api/reservations/:id', requireRole('Admin'), (req, res) => {
    if (rules.summary(Number(req.params.id)).status !== 'Cancelled') throw fail(409, 'Only cancelled reservations can be deleted.');
    run('DELETE FROM reservations WHERE reservation_id = ?', Number(req.params.id));
    res.json({ ok: true });
  });
  app.post('/api/reservations/:id/payment', requireRole('Admin'), (req, res) =>
    res.json(rules.recordPayment(Number(req.params.id), req.body)));

  app.post('/api/admin/expire', requireRole('Admin'), (req, res) => {
    const cancelled = rules.expireOverdue();
    res.json({ cancelled, checked_at: nowPH() });
  });
  if (demo) {
    app.post('/api/demo/reservations/:id/make-overdue', requireRole('Admin'), (req, res) => {
      const { changes } = run(`UPDATE reservations SET payment_deadline = datetime('now','+8 hours','-1 minute')
        WHERE reservation_id = ? AND status = 'Pending Payment'`, Number(req.params.id));
      if (!changes) throw fail(409, 'Only unpaid reservations can be made overdue.');
      res.json(rules.summary(Number(req.params.id)));
    });
  }

  app.get('/api/schedule', requireRole('Staff', 'Admin'), (req, res) => {
    const date = req.query.date || todayPH();
    if (!isDate(date)) throw fail(400, 'Invalid date.');
    res.json(all(`SELECT reservation_id FROM reservations WHERE reservation_date = ? AND status <> 'Cancelled'
      ORDER BY start_time`, date).map((r) => rules.summary(r.reservation_id)));
  });
  app.post('/api/reservations/:id/returns', requireRole('Staff'), (req, res) =>
    res.json(rules.logReturns(Number(req.params.id), req.body.returns)));
  app.post('/api/inspections', requireRole('Staff'), (req, res) =>
    res.status(201).json(rules.submitInspection(req.user, req.body)));
  app.post('/api/inspections/:id/refund', requireRole('Admin'), (req, res) =>
    res.json(rules.processRefund(req.params.id)));
}
