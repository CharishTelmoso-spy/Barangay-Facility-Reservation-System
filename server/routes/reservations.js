import { deleteMany, deleteOne, findMany, findOne, updateOne, withTransaction } from '../db.js';
import { requireRole } from '../auth.js';
import * as rules from '../rules.js';
import { asyncRoute, fail, text } from '../util.js';
import { isDate, todayPH, nowPH } from '../time.js';

export default function reservationRoutes(app, { demo }) {
  app.get('/api/reservations', requireRole(), asyncRoute(async (req, res) => {
    await rules.expireOverdue();
    const filter = req.user.role === 'Resident' ? { user_id: req.user.user_id } : {};
    res.json(await rules.summaries(filter));
  }));
  app.get('/api/reservations/:id', requireRole(), asyncRoute(async (req, res) => {
    const reservation = await rules.summary(Number(req.params.id));
    if (req.user.role === 'Resident' && reservation.user_id !== req.user.user_id) {
      throw fail(403, 'This is not your reservation.');
    }
    res.json(reservation);
  }));
  app.post('/api/reservations', requireRole('Resident'), asyncRoute(async (req, res) =>
    res.status(201).json(await rules.createReservation(req.user, req.body))));
  app.put('/api/reservations/:id', requireRole('Resident'), asyncRoute(async (req, res) =>
    res.json(await rules.reschedule(req.user, Number(req.params.id), req.body))));
  app.post('/api/reservations/:id/cancel', requireRole('Resident', 'Admin'), asyncRoute(async (req, res) => {
    const reason = req.user.role === 'Admin' ? `Rejected by admin: ${text(req.body.reason, 'Reason')}` : 'Cancelled by resident.';
    res.json(await rules.cancel(req.user, Number(req.params.id), reason));
  }));
  app.delete('/api/reservations/:id', requireRole('Admin'), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if ((await rules.summary(id)).status !== 'Cancelled') throw fail(409, 'Only cancelled reservations can be deleted.');
    await withTransaction(async () => {
      if (await findOne('inspections', { reservation_id: id })) {
        throw fail(409, 'Cannot delete: an inspection refers to this reservation.');
      }
      await deleteMany('reservation_equipment', { reservation_id: id });
      await deleteOne('payments', { reservation_id: id });
      await deleteOne('reservations', { reservation_id: id });
    });
    res.json({ ok: true });
  }));
  app.post('/api/reservations/:id/payment', requireRole('Admin'), asyncRoute(async (req, res) =>
    res.json(await rules.recordPayment(Number(req.params.id), req.body))));

  app.post('/api/admin/expire', requireRole('Admin'), asyncRoute(async (req, res) => {
    const cancelled = await rules.expireOverdue();
    res.json({ cancelled, checked_at: nowPH() });
  }));
  if (demo) {
    app.post('/api/demo/reservations/:id/make-overdue', requireRole('Admin'), asyncRoute(async (req, res) => {
      const deadline = new Date(Date.now() - 60_000 + 8 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
      const result = await updateOne('reservations', {
        reservation_id: Number(req.params.id), status: 'Pending Payment',
      }, { $set: { payment_deadline: deadline } });
      if (!result.matchedCount) throw fail(409, 'Only unpaid reservations can be made overdue.');
      res.json(await rules.summary(Number(req.params.id)));
    }));
  }

  app.get('/api/schedule', requireRole('Staff', 'Admin'), asyncRoute(async (req, res) => {
    const date = req.query.date || todayPH();
    if (!isDate(date)) throw fail(400, 'Invalid date.');
    const bookings = await findMany('reservations', {
      reservation_date: date, status: { $ne: 'Cancelled' },
    }, { sort: { start_time: 1 } });
    res.json(await Promise.all(bookings.map((r) => rules.summary(r.reservation_id))));
  }));
  app.post('/api/reservations/:id/returns', requireRole('Staff'), asyncRoute(async (req, res) =>
    res.json(await rules.logReturns(Number(req.params.id), req.body.returns))));
  app.post('/api/inspections', requireRole('Staff'), asyncRoute(async (req, res) =>
    res.status(201).json(await rules.submitInspection(req.user, req.body))));
  app.post('/api/inspections/:id/refund', requireRole('Admin'), asyncRoute(async (req, res) =>
    res.json(await rules.processRefund(req.params.id))));
}
